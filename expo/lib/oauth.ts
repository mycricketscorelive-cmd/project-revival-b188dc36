// Google sign-in for the phone app, in one place.
//
// - Outside Lovable (EXPO_PUBLIC_API_URL is set): Supabase's own OAuth flow, through the system auth browser.
// - Inside Lovable: the project's managed Google sign-in, from the generated integrations/lovable module.
//
// To drop Lovable entirely after an export, delete the three lines marked LOVABLE below and expo/integrations/lovable,
// then remove @lovable.dev/cloud-auth-js from expo/package.json. MIGRATION.md has the full list.
import { createClient } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import { lovable, NativeSignInError } from "@/integrations/lovable"; // LOVABLE
import { supabase } from "@/integrations/supabase/client";

export type GoogleSignInResult = "signed-in" | "cancelled" | "failed";

// Static dot access, the one form Metro inlines at build time.
const STANDARD = Boolean(process.env.EXPO_PUBLIC_API_URL);

/** The standard flow returns through the app's own link, which a browser tab (Quick view, Expo web) cannot open. */
export function googleSignInAvailable(): boolean {
  return !STANDARD || Platform.OS !== "web";
}

export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  if (STANDARD) return signInWithSupabase();
  const result = await lovable.auth.signInWithOAuth("google"); // LOVABLE
  if (!result.error) return "signed-in"; // LOVABLE
  return result.error instanceof NativeSignInError && result.error.code === "cancelled" ? "cancelled" : "failed"; // LOVABLE
}

async function signInWithSupabase(): Promise<GoogleSignInResult> {
  if (Platform.OS === "web") return "failed";
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return "failed";

  // `<scheme>://oauth-callback`: add it to the Supabase project's redirect URLs. app/oauth-callback.tsx catches it on Android.
  const redirectTo = Linking.createURL("oauth-callback");
  // A sign-in-only client: PKCE puts a one-time code in the return link, never the tokens, and it keeps no session
  // of its own, so it never refreshes or revokes the player's.
  const pkce = createClient(url, key, {
    auth: {
      flowType: "pkce",
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: "google-signin-pkce",
    },
  });
  try {
    const { data, error } = await pkce.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error || !data.url) return "failed";

    const browser = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (browser.type !== "success") return "cancelled";

    // Never log the returned link.
    const query = browser.url.split("#")[0]?.split("?")[1] ?? "";
    const code = new URLSearchParams(query).get("code");
    if (!code) return "failed";
    const exchanged = await pkce.auth.exchangeCodeForSession(code);
    const session = exchanged.data.session;
    if (exchanged.error || !session) return "failed";

    const { error: sessionError } = await supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
    return sessionError ? "failed" : "signed-in";
  } catch {
    return "failed";
  }
}
