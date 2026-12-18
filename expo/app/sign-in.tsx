import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text as RNText, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GoogleButton } from "@/components/GoogleButton";
import { LobbyBackdrop } from "@/components/game/LobbyBackdrop";
import { Input, PasswordInput } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useDeviceLayout } from "@/lib/layout";
import { NAME_MAX, nameProblem, sanitizeName } from "@/lib/name";
import { finishWebGoogleSignIn, googleSignInAvailable, signInWithGoogle } from "@/lib/oauth";
import { supabase } from "@/integrations/supabase/client";
import { signIn, useSession } from "@/lib/supabase-auth";
import { font, space, useThemeColors } from "@/lib/theme";

function authFields(err: unknown): { code: string; message: string } {
  if (!err || typeof err !== "object") return { code: "", message: "" };
  const record = err as { code?: unknown; message?: unknown };
  return {
    code: typeof record.code === "string" ? record.code : "",
    message: typeof record.message === "string" ? record.message : "",
  };
}

function describeSignUpError(err: unknown): string {
  const { code, message } = authFields(err);
  if (code === "user_already_exists" || code === "email_exists" || /already registered|already exists/i.test(message)) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (code === "weak_password" || /weak|easy to guess|password should|at least/i.test(message)) {
    return message || "Password is too weak. Use a stronger mix of letters, numbers, or symbols.";
  }
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || /rate limit|too many/i.test(message)) {
    return "Too many verification emails requested. Please wait a minute and try again.";
  }
  if (code === "email_address_invalid" || /invalid email|unable to validate email|is invalid/i.test(message)) {
    return "This email address was rejected as invalid or undeliverable. Please use a real email address.";
  }
  return message || "Account could not be created. Please try again.";
}

function describeSignInError(err: unknown): { message: string; unconfirmed: boolean } {
  const { code, message } = authFields(err);
  if (code === "email_not_confirmed" || /email not confirmed/i.test(message)) {
    return {
      message: "Email verification is required before signing in. Open the link we sent to your inbox.",
      unconfirmed: true,
    };
  }
  if (code === "invalid_credentials" || /invalid login credentials/i.test(message)) {
    return { message: "Incorrect email or password.", unconfirmed: false };
  }
  if (code === "over_request_rate_limit" || /rate limit|too many/i.test(message)) {
    return { message: "Too many sign-in attempts. Please wait a minute and try again.", unconfirmed: false };
  }
  return { message: message || "Could not sign in. Please try again.", unconfirmed: false };
}

function describeGoogleError(message?: string): string {
  if (!message) return "Google sign-in did not finish. Try again.";
  if (/provider is not enabled|unsupported provider/i.test(message)) {
    return "Google sign-in is not enabled in Supabase Authentication providers yet.";
  }
  return message;
}

export default function SignIn() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { session } = useSession();
  const [mode, setMode] = useState<"in" | "up" | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [sent, setSent] = useState(false);

  const [note, setNote] = useState<string | null>(null);
  const layout = useDeviceLayout();
  const c = useThemeColors();

  // Signed in: on to the lobby.
  useEffect(() => {
    if (session) router.replace("/");
  }, [session, router]);

  // Finish Supabase OAuth PKCE redirect when returning to /sign-in?code=... on web.
  useEffect(() => {
    let active = true;
    finishWebGoogleSignIn().then((result) => {
      if (!active || !result || result.status !== "failed") return;
      setProblem(describeGoogleError(result.message));
    });
    return () => {
      active = false;
    };
  }, []);

  // The verification step: the confirmation link opens in a browser, so the player comes back and continues here.
  const confirmed = async () => {
    setProblem(null);
    setNote(null);
    setBusy(true);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      const detail = describeSignInError(err);
      setProblem(
        detail.unconfirmed
          ? "That email is not verified yet. Open the link we sent, then try again."
          : detail.message,
      );
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setProblem(null);
    setNote(null);
    setBusy(true);
    const { error } = await supabase.auth.resend({ type: "signup", email: email.trim() });
    setBusy(false);
    if (error) setProblem(describeSignUpError(error));
    else setNote("Verification email sent again. Check your inbox and spam folder.");
  };

  const google = async () => {
    setProblem(null);
    setNote(null);
    setUnconfirmed(false);
    setBusy(true);
    const result = await signInWithGoogle();
    setBusy(false);
    if (result.status === "failed") setProblem(describeGoogleError(result.message));
  };

  const submit = async () => {
    const mail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(mail)) return setProblem("Enter your email address.");
    if (password.length < 8) return setProblem("Use a password of at least 8 characters.");
    if (mode === "up") {
      const cleanName = sanitizeName(name);
      setName(cleanName);
      const bad = nameProblem(cleanName);
      if (bad) return setProblem(`Display name: ${bad}`);
      if (again !== password) return setProblem("The two passwords are not the same.");
    }
    setProblem(null);
    setNote(null);
    setUnconfirmed(false);
    setBusy(true);
    try {
      if (mode === "in") {
        await signIn(mail, password);
      } else {
        const origin =
          Platform.OS === "web" && typeof globalThis !== "undefined"
            ? (globalThis as { window?: { location?: { origin?: string } } }).window?.location?.origin
            : undefined;
        // The chosen name travels with the new account and is put on the profile at the first sign-in.
        const { data, error } = await supabase.auth.signUp({
          email: mail,
          password,
          options: {
            data: { name: name.trim() },
            ...(origin ? { emailRedirectTo: `${origin}/sign-in` } : {}),
          },
        });
        if (error) throw error;
        // With Confirm email enabled, Supabase returns an empty identities array if the email is already registered.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setProblem("An account with this email already exists. Try signing in instead.");
          return;
        }
        // When email verification is disabled in Supabase, `data.session` is returned immediately and `useSession()` enters the lobby.
        if (!data.session) {
          setSent(true);
        }
      }
    } catch (err) {
      if (mode === "in") {
        const detail = describeSignInError(err);
        setUnconfirmed(detail.unconfirmed);
        setProblem(detail.message);
      } else {
        setProblem(describeSignUpError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const headingText = sent ? "ONE MORE STEP" : mode === "in" ? "WELCOME BACK" : mode === "up" ? "JOIN THE TABLE" : "WELCOME";
  const subtitleText = sent
    ? `We sent a link to ${email.trim()}. Open it to confirm your account, then come back here.`
    : mode === "in"
      ? "Sign in with the account you already have."
      : mode === "up"
        ? "Create an account with your email and password."
        : "Sign in or create an account.";

  const containerStyle = [
    layout.cardStyle,
    {
      flexGrow: 1,
      justifyContent: "center" as const,
      paddingLeft: insets.left + layout.horizontalPadding,
      paddingRight: insets.right + layout.horizontalPadding,
      paddingTop: insets.top + space.group,
      paddingBottom: insets.bottom + space.group,
    },
  ];

  const panelStyle: ViewStyle = {
    backgroundColor: "rgba(6, 18, 13, 0.22)",
    borderColor: "rgba(226, 178, 63, 0.28)",
    ...(Platform.OS === "web" ? ({ backdropFilter: "blur(6px)" } as ViewStyle) : {}),
  };

  const primaryGlassStyle: ViewStyle = {
    backgroundColor: "rgba(226, 178, 63, 0.22)",
    borderColor: "rgba(226, 178, 63, 0.65)",
    borderWidth: 1,
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} className="bg-background" behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <LobbyBackdrop dim disco />
      <ScrollView
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={containerStyle}
      >
        <View style={panelStyle} className="rounded-card border p-inset">
          <RNText style={{ fontFamily: font.display, fontSize: 16, letterSpacing: 2 }} className="text-primary">
            VAULT 40
          </RNText>
          <RNText style={{ fontFamily: font.display, fontSize: layout.isCompact ? 30 : 34, lineHeight: layout.isCompact ? 36 : 40 }} className="mt-inline text-foreground">
            {headingText}
          </RNText>
          <Text className="mt-stack text-[17px] text-foreground/80">{subtitleText}</Text>

        {sent ? (
          <View className="mt-group gap-item">
            {problem ? <Text className="text-[15px] text-destructive">{problem}</Text> : undefined}
            {note ? <Text className="text-[15px] text-foreground/80">{note}</Text> : undefined}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={confirmed}
              style={primaryGlassStyle}
              className={`min-h-[56px] items-center justify-center rounded-control active:opacity-80 ${busy ? "opacity-50" : ""}`}
            >
              <RNText style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 1 }} className="text-primary">
                I HAVE CONFIRMED
              </RNText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={resend}
              className="min-h-[48px] items-center justify-center rounded-control border border-foreground/25 bg-transparent active:opacity-80"
            >
              <Text className="text-[16px] font-semibold text-foreground">Send the email again</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => (setSent(false), setProblem(null), setNote(null), setMode("up"))}
              className="min-h-[44px] items-center justify-center active:opacity-60"
            >
              <Text className="text-[15px] text-foreground/75">Use a different email</Text>
            </Pressable>
          </View>
        ) : mode === null ? (
          <View className="mt-group gap-item">
            {googleSignInAvailable() ? (
              <GoogleButton onPress={google} disabled={busy} translucent />
            ) : undefined}
            {problem ? <Text className="text-[15px] text-destructive">{problem}</Text> : undefined}
            <Pressable
              accessibilityRole="button"
              onPress={() => (setProblem(null), setMode("in"))}
              style={primaryGlassStyle}
              className="min-h-[56px] items-center justify-center rounded-control active:opacity-80"
            >
              <RNText style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 1 }} className="text-primary">
                SIGN IN WITH EMAIL
              </RNText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => (setProblem(null), setMode("up"))}
              className="min-h-[48px] items-center justify-center rounded-control border border-foreground/25 bg-transparent active:opacity-80"
            >
              <Text className="text-[17px] font-semibold text-foreground">Create an account</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View className="mt-inset flex-row border-b border-foreground/20" accessibilityRole="tablist">
              {(
                [
                  { label: "Sign in", value: "in" },
                  { label: "Create account", value: "up" },
                ] as const
              ).map((tab) => {
                const selected = mode === tab.value;
                return (
                  <Pressable
                    key={tab.value}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    onPress={() => (setProblem(null), setNote(null), setUnconfirmed(false), setMode(tab.value))}
                    style={selected ? { borderBottomColor: c.primary, borderBottomWidth: 2 } : undefined}
                    className="min-h-[44px] flex-1 items-center justify-center active:opacity-70"
                  >
                    <Text className={selected ? "text-[15px] font-semibold text-primary" : "text-[15px] text-foreground/70"}>
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View className="mt-inset gap-item">
              {mode === "up" ? (
                <Input
                  translucent
                  value={name}
                  onChangeText={(text) => setName(sanitizeName(text))}
                  placeholder="Unique display name (no spaces)"
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={NAME_MAX}
                  textContentType="nickname"
                  accessibilityLabel="Display name"
                  className="min-h-[48px] text-[17px]"
                />
              ) : undefined}
              <Input
                translucent
                value={email}
                onChangeText={setEmail}
                placeholder="Email"
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="Email"
                className="min-h-[48px] text-[17px]"
              />
              <PasswordInput
                translucent
                value={password}
                onChangeText={setPassword}
                placeholder={mode === "in" ? "Password" : "Choose a password, 8 characters or more"}
                textContentType={mode === "in" ? "password" : "newPassword"}
                autoComplete={mode === "in" ? "current-password" : "new-password"}
                autoCapitalize="none"
                onSubmitEditing={mode === "in" ? submit : undefined}
                returnKeyType={mode === "in" ? "go" : "next"}
                accessibilityLabel="Password"
                className="min-h-[48px] text-[17px]"
              />
              {mode === "up" ? (
                <PasswordInput
                  translucent
                  value={again}
                  onChangeText={setAgain}
                  placeholder="Repeat the password"
                  textContentType="newPassword"
                  autoComplete="new-password"
                  autoCapitalize="none"
                  onSubmitEditing={submit}
                  returnKeyType="go"
                  accessibilityLabel="Repeat password"
                  className="min-h-[48px] text-[17px]"
                />
              ) : undefined}
              {problem ? <Text className="text-[15px] text-destructive">{problem}</Text> : undefined}
              {note ? <Text className="text-[15px] text-foreground/80">{note}</Text> : undefined}
              {unconfirmed ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={resend}
                  className="min-h-[44px] items-center justify-center rounded-control border border-foreground/25 bg-transparent active:opacity-80"
                >
                  <Text className="text-[15px] font-semibold text-foreground">Resend verification email</Text>
                </Pressable>
              ) : undefined}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={submit}
                style={primaryGlassStyle}
                className={`min-h-[56px] items-center justify-center rounded-control active:opacity-80 ${busy ? "opacity-50" : ""}`}
              >
                <RNText style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 1 }} className="text-primary">
                  {mode === "in" ? "SIGN IN" : "CREATE ACCOUNT"}
                </RNText>
              </Pressable>
              {googleSignInAvailable() ? (
                <GoogleButton onPress={google} disabled={busy} translucent />
              ) : undefined}
              <Pressable
                accessibilityRole="button"
                onPress={() => (setProblem(null), setNote(null), setUnconfirmed(false), setMode(null))}
                className="min-h-[44px] items-center justify-center active:opacity-60"
              >
                <Text className="text-[15px] text-foreground/75">Other sign-in options</Text>
              </Pressable>
            </View>
          </>
        )}

        <Pressable accessibilityRole="link" onPress={() => router.push("/privacy")} className="mt-inset min-h-[44px] justify-center active:opacity-60">
          <Text className="text-[13px] text-foreground/75">How your account data is used</Text>
        </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
