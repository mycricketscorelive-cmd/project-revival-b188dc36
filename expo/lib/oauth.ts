// Google sign-in for the phone app and web, in one place.
//
// - Outside Lovable (EXPO_PUBLIC_API_URL is set): Supabase's own OAuth flow (redirect on web, system auth browser on native).
// - Inside Lovable: the project's managed Google sign-in, from the generated integrations/lovable module.
//
// To drop Lovable entirely after an export, delete the three lines marked LOVABLE below and expo/integrations/lovable,
// then remove @lovable.dev/cloud-auth-js from expo/package.json. MIGRATION.md has the full list.
import { createClient, type SupportedStorage } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import { lovable, NativeSignInError } from "@/integrations/lovable"; // LOVABLE
import { supabase } from "@/integrations/supabase/client";

export type GoogleSignInResult =
  | { status: "signed-in" | "cancelled" }
  | { status: "failed"; message?: string };

// Static dot access, the one form Metro inlines at build time.
const STANDARD = Boolean(process.env.EXPO_PUBLIC_API_URL);
const GOOGLE_AUTH_ENABLED = false;
const PKCE_STORAGE_KEY = "google-signin-pkce";

interface WebWindow {
  location: { origin: string; pathname: string; search: string; hash: string };
  history: { replaceState(data: unknown, unused: string, url: string): void };
  localStorage: SupportedStorage;
}

function webWindow(): WebWindow | null {
  if (Platform.OS !== "web") return null;
  const w = (globalThis as { window?: WebWindow }).window;
  return w && w.location && w.localStorage ? w : null;
}

function createPkceClient(url: string, key: string) {
  const win = webWindow();
  return createClient(url, key, {
    auth: {
      flowType: "pkce",
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: PKCE_STORAGE_KEY,
      ...(win ? { storage: win.localStorage } : {}),
    },
  });
}

async function isGoogleProviderEnabled(url: string, key: string): Promise<boolean | null> {
  try {
    const res = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/settings`, {
      headers: { apikey: key },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { external?: { google?: unknown } };
    return typeof data.external?.google === "boolean" ? data.external.google : null;
  } catch {
    return null;
  }
}

/** Temporarily disabled until Google OAuth is re-enabled. */
export function googleSignInAvailable(): boolean {
  return GOOGLE_AUTH_ENABLED;
}

export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  if (!GOOGLE_AUTH_ENABLED) {
    return { status: "failed", message: "Google sign-in is currently disabled. Please use email and password." };
  }
  if (STANDARD) return signInWithSupabase();
  const result = await lovable.auth.signInWithOAuth("google"); // LOVABLE
  if (!result.error) return { status: "signed-in" }; // LOVABLE
  return result.error instanceof NativeSignInError && result.error.code === "cancelled" // LOVABLE
    ? { status: "cancelled" } // LOVABLE
    : { status: "failed" }; // LOVABLE
}

async function completePkceExchange(
  pkce: ReturnType<typeof createPkceClient>,
  code: string,
): Promise<GoogleSignInResult> {
  const exchanged = await pkce.auth.exchangeCodeForSession(code);
  const session = exchanged.data.session;
  if (exchanged.error || !session) return { status: "failed", message: exchanged.error?.message };

  const { error } = await supabase.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
  return error ? { status: "failed", message: error.message } : { status: "signed-in" };
}

/**
 * Completes Supabase OAuth or email-verification redirects when returning to `/sign-in` on web
 * (handles both `?code=...` PKCE callbacks and `#access_token=...` hash tokens).
 * Returns null when there are no auth callback parameters in the URL.
 */
export async function finishWebGoogleSignIn(): Promise<GoogleSignInResult | null> {
  if (!STANDARD) return null;
  const win = webWindow();
  if (!win) return null;

  const queryParams = new URLSearchParams(win.location.search);
  const hashParams = new URLSearchParams(win.location.hash.replace(/^#/, ""));
  const code = queryParams.get("code");
  const accessToken = hashParams.get("access_token");
  const refreshToken = hashParams.get("refresh_token");
  const oauthError =
    queryParams.get("error_description") ??
    queryParams.get("error") ??
    hashParams.get("error_description") ??
    hashParams.get("error");

  if (!code && !accessToken && !oauthError) return null;

  // Remove one-time auth parameters from the browser URL before exchanging.
  win.history.replaceState({}, "", win.location.pathname);
  if (oauthError) return { status: "failed", message: oauthError };

  if (accessToken && refreshToken) {
    try {
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      return error ? { status: "failed", message: error.message } : { status: "signed-in" };
    } catch {
      return { status: "failed" };
    }
  }

  if (!code) return { status: "failed" };

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return { status: "failed", message: "Missing Supabase configuration." };

  try {
    const oauthResult = await completePkceExchange(createPkceClient(url, key), code);
    if (oauthResult.status === "signed-in") return oauthResult;

    // Fallback for email confirmation PKCE links initiated directly via `supabase.auth.signUp`.
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.session) return { status: "signed-in" };
    return oauthResult;
  } catch {
    return { status: "failed" };
  }
}

async function signInWithSupabase(): Promise<GoogleSignInResult> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return { status: "failed", message: "Missing Supabase configuration." };

  // Avoid navigating away to a raw 400 JSON page if Google provider is disabled in Supabase.
  const enabled = await isGoogleProviderEnabled(url, key);
  if (enabled === false) {
    return { status: "failed", message: "Unsupported provider: provider is not enabled" };
  }

  const pkce = createPkceClient(url, key);
  const win = webWindow();

  if (win) {
    try {
      const redirectTo = `${win.location.origin}/sign-in`;
      const { data, error } = await pkce.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });
      if (error || !data.url) return { status: "failed", message: error?.message };
      return { status: "signed-in" };
    } catch {
      return { status: "failed" };
    }
  }

  // `<scheme>://oauth-callback`: add it to the Supabase project's redirect URLs. app/oauth-callback.tsx catches it on Android.
  const redirectTo = Linking.createURL("oauth-callback");
  try {
    const { data, error } = await pkce.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error || !data.url) return { status: "failed", message: error?.message };

    const browser = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (browser.type !== "success") return { status: "cancelled" };

    // Never log the returned link.
    const query = browser.url.split("#")[0]?.split("?")[1] ?? "";
    const code = new URLSearchParams(query).get("code");
    if (!code) return { status: "failed" };
    return await completePkceExchange(pkce, code);
  } catch {
    return { status: "failed" };
  }
}
