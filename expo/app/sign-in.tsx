import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GoogleButton } from "@/components/GoogleButton";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { googleSignInAvailable, signInWithGoogle } from "@/lib/oauth";
import { signIn, signUp, useSession } from "@/lib/supabase-auth";
import { font, space } from "@/lib/theme";

export default function SignIn() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { session } = useSession();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // Signed in: go back to where the player came from.
  useEffect(() => {
    if (!session) return;
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [session, router]);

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
    setProblem(null);
    setBusy(true);
    try {
      if (mode === "in") await signIn(mail, password);
      else {
        await signUp(mail, password);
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
      <Stack.Screen options={{ headerShown: true, title: "Sign in" }} />
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.group }]}
      >
        <RNText style={{ fontFamily: font.display, fontSize: 34, lineHeight: 40 }} className="mt-inset text-foreground">
          CITY TABLES
        </RNText>
        <Text className="mt-stack text-[17px] text-muted-foreground">
          Sign in to sit with real players. Practice play stays open without an account.
        </Text>

        {sent ? (
          <View className="mt-group gap-item">
            <Text className="text-[17px] font-semibold">Check your email</Text>
            <Text className="text-[15px] text-muted-foreground">
              We sent a link to {email.trim()}. Open it to confirm your account, then sign in here.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => (setSent(false), setMode("in"))}
              className="min-h-[52px] items-center justify-center rounded-control bg-secondary active:opacity-80"
            >
              <Text className="text-[17px] font-semibold">Back to sign in</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View className="mt-group">
              <GoogleButton onPress={google} disabled={busy || !googleSignInAvailable()} />
              {googleSignInAvailable() ? undefined : (
                <Text className="mt-stack text-center text-[13px] text-muted-foreground">
                  Google sign-in works in the phone app only.
                </Text>
              )}
            </View>
            <Text className="mt-inset text-center text-[13px] text-muted-foreground">or with email</Text>
            <View className="mt-inset gap-item">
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
                placeholder="Password"
                secureTextEntry
                textContentType={mode === "in" ? "password" : "newPassword"}
                autoComplete={mode === "in" ? "current-password" : "new-password"}
                autoCapitalize="none"
                onSubmitEditing={submit}
                returnKeyType="go"
                accessibilityLabel="Password"
                className="min-h-[48px] text-[17px]"
              />
              {problem ? <Text className="text-[15px] text-destructive">{problem}</Text> : undefined}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={submit}
                className={`min-h-[56px] items-center justify-center rounded-control bg-primary active:opacity-80 ${busy ? "opacity-50" : ""}`}
              >
                <RNText style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 1 }} className="text-primary-foreground">
                  {mode === "in" ? "SIGN IN" : "CREATE ACCOUNT"}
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
