import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GoogleButton } from "@/components/GoogleButton";
import { SegmentedControl } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { nameProblem } from "@/lib/name";
import { googleSignInAvailable, signInWithGoogle } from "@/lib/oauth";
import { supabase } from "@/integrations/supabase/client";
import { signIn, useSession } from "@/lib/supabase-auth";
import { font, space } from "@/lib/theme";

export default function SignIn() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { session } = useSession();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const [note, setNote] = useState<string | null>(null);

  // Signed in: on to the lobby.
  useEffect(() => {
    if (session) router.replace("/");
  }, [session, router]);

  // The verification step: the confirmation link opens in a browser, so the player comes back and continues here.
  const confirmed = async () => {
    setProblem(null);
    setNote(null);
    setBusy(true);
    try {
      await signIn(email.trim(), password);
    } catch {
      setProblem("That email is not confirmed yet. Open the link we sent, then try again.");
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
    if (error) setProblem("The email could not be sent again. Wait a minute and retry.");
    else setNote("Sent again. Check your inbox and spam folder.");
  };

  const google = async () => {
    setProblem(null);
    setBusy(true);
    const result = await signInWithGoogle();
    setBusy(false);
    if (result === "failed") setProblem("Google sign-in did not finish. Try again.");
  };

  const submit = async () => {
    const mail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(mail)) return setProblem("Enter your email address.");
    if (password.length < 8) return setProblem("Use a password of at least 8 characters.");
    if (mode === "up") {
      const bad = nameProblem(name);
      if (bad) return setProblem(`Display name: ${bad}`);
      if (again !== password) return setProblem("The two passwords are not the same.");
    }
    setProblem(null);
    setBusy(true);
    try {
      if (mode === "in") await signIn(mail, password);
      else {
        // The chosen name travels with the new account and is put on the profile at the first sign-in.
        const { error } = await supabase.auth.signUp({ email: mail, password, options: { data: { name: name.trim() } } });
        if (error) throw error;
        setSent(true);
      }
    } catch {
      setProblem(
        mode === "in"
          ? "That email and password did not match. If you just signed up, confirm your email first."
          : "That account could not be created. The email may already be in use, or the password is too easy to guess.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ headerShown: true, title: sent ? "Verify your email" : mode === "in" ? "Sign in" : "Create account", headerBackVisible: false, gestureEnabled: false }} />
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.group }]}
      >
        <RNText style={{ fontFamily: font.display, fontSize: 34, lineHeight: 40 }} className="mt-inset text-foreground">
          {sent ? "ONE MORE STEP" : mode === "in" ? "WELCOME BACK" : "JOIN THE TABLE"}
        </RNText>
        <Text className="mt-stack text-[17px] text-muted-foreground">
          {sent
            ? `We sent a link to ${email.trim()}. Open it to confirm your account, then come back here.`
            : mode === "in"
              ? "Sign in with the account you already have."
              : "New players start with 1,000 coins. We email you a link to confirm the account."}
        </Text>

        {sent ? (
          <View className="mt-group gap-item">
            {problem ? <Text className="text-[15px] text-destructive">{problem}</Text> : undefined}
            {note ? <Text className="text-[15px] text-muted-foreground">{note}</Text> : undefined}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={confirmed}
              className={`min-h-[56px] items-center justify-center rounded-control bg-primary active:opacity-80 ${busy ? "opacity-50" : ""}`}
            >
              <RNText style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 1 }} className="text-primary-foreground">
                I HAVE CONFIRMED
              </RNText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={resend}
              className="min-h-[52px] items-center justify-center rounded-control bg-secondary active:opacity-80"
            >
              <Text className="text-[17px] font-semibold">Send the email again</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => (setSent(false), setProblem(null), setNote(null), setMode("up"))}
              className="min-h-[44px] items-center justify-center active:opacity-60"
            >
              <Text className="text-[15px] text-muted-foreground">Use a different email</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View className="mt-inset">
              <SegmentedControl<"in" | "up">
                options={[
                  { label: "Sign in", value: "in" },
                  { label: "Create account", value: "up" },
                ]}
                value={mode}
                onChange={(next) => (setProblem(null), setMode(next))}
              />
            </View>
            <View className="mt-inset">
              <GoogleButton onPress={google} disabled={busy || !googleSignInAvailable()} />
              {googleSignInAvailable() ? undefined : (
                <Text className="mt-stack text-center text-[13px] text-muted-foreground">
                  Google sign-in works in the phone app only.
                </Text>
              )}
            </View>
            <Text className="mt-inset text-center text-[13px] text-muted-foreground">or with email</Text>
            <View className="mt-inset gap-item">
              {mode === "up" ? (
                <Input
                  value={name}
                  onChangeText={setName}
                  placeholder="Display name, shown at your seat"
                  autoCapitalize="words"
                  autoCorrect={false}
                  maxLength={24}
                  textContentType="nickname"
                  accessibilityLabel="Display name"
                  className="min-h-[48px] text-[17px]"
                />
              ) : undefined}
              <Input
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
              <Input
                value={password}
                onChangeText={setPassword}
                placeholder={mode === "in" ? "Password" : "Choose a password, 8 characters or more"}
                secureTextEntry
                textContentType={mode === "in" ? "password" : "newPassword"}
                autoComplete={mode === "in" ? "current-password" : "new-password"}
                autoCapitalize="none"
                onSubmitEditing={mode === "in" ? submit : undefined}
                returnKeyType={mode === "in" ? "go" : "next"}
                accessibilityLabel="Password"
                className="min-h-[48px] text-[17px]"
              />
              {mode === "up" ? (
                <Input
                  value={again}
                  onChangeText={setAgain}
                  placeholder="Repeat the password"
                  secureTextEntry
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
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={submit}
                className={`min-h-[56px] items-center justify-center rounded-control bg-primary active:opacity-80 ${busy ? "opacity-50" : ""}`}
              >
                <RNText style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 1 }} className="text-primary-foreground">
                  {mode === "in" ? "SIGN IN" : "CREATE ACCOUNT · 1,000 COINS"}
                </RNText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => (setProblem(null), setMode(mode === "in" ? "up" : "in"))}
                className="min-h-[44px] items-center justify-center active:opacity-60"
              >
                <Text className="text-[15px] text-muted-foreground">
                  {mode === "in" ? "New here? Create an account" : "Have an account? Sign in"}
                </Text>
              </Pressable>
            </View>
          </>
        )}

        <Pressable accessibilityRole="link" onPress={() => router.push("/privacy")} className="mt-inset min-h-[44px] justify-center active:opacity-60">
          <Text className="text-[13px] text-muted-foreground">How your account data is used</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
