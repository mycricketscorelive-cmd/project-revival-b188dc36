import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text as RNText, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Toggle } from "@/components/native";
import { Coins } from "@/components/game/Coins";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { deleteAccount, getMe, updateMe } from "@/lib/api.gen";
import { tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { isBackendAvailable } from "@/lib/lovable-api";
import { nameProblem, newRewards } from "@/lib/rewards";
import { getState, START_GREEN, update, useStore } from "@/lib/store";
import { signOut, useSession } from "@/lib/supabase-auth";
import { avatarHues, font, space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

export default function Profile() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const toast = useToast();
  const s = useStore();
  const [name, setName] = useState(s.profile.name);
  const problem = name.trim() === "" ? null : nameProblem(name);

  const router = useRouter();
  const { session } = useSession();
  const backend = isBackendAvailable();
  const [coins, setCoins] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<"no" | "ask" | "busy">("no");

  useFocusEffect(
    useCallback(() => {
      if (!session || !backend) {
        setCoins(null);
        return;
      }
      getMe()
        .then((me) => setCoins(me.coins))
        .catch(() => setCoins(null));
    }, [session, backend]),
  );

  // The name and seat colour are shown at city tables too, so a signed-in player's copy follows.
  const sync = (patch: { name?: string; avatar?: number }) => {
    if (!session || !backend) return;
    updateMe(patch).catch(() => toast.show({ message: "Saved on this phone. It could not be saved to your online account." }));
  };

  const saveName = () => {
    if (problem) return;
    update({ profile: { ...s.profile, name: name.trim() } });
    sync({ name: name.trim() });
  };

  const removeAccount = async () => {
    setDeleting("busy");
    try {
      await deleteAccount();
      await signOut();
      setDeleting("no");
      toast.show({ message: "Your online account was deleted" });
    } catch {
      setDeleting("ask");
      toast.show({ message: "The account could not be deleted. Try again." });
    }
  };

  const reset = () => {
    const before = getState();
    update({ green: START_GREEN, match: null, history: [], rewards: newRewards(Date.now()) });
    toast.show({ message: "Practice progress reset", action: { label: "Undo", onPress: () => update(before) } });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ headerShown: true, title: "Profile" }} />
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.group }]}
      >
        <View className="mt-inset items-center">
          <View style={{ backgroundColor: avatarHues[s.profile.avatar] }} className="h-[96px] w-[96px] items-center justify-center rounded-full">
            <RNText style={{ fontFamily: font.display, fontSize: 56, lineHeight: 66 }} className="text-background">
              {(s.profile.name || "You")[0].toUpperCase()}
            </RNText>
          </View>
        </View>

        <Text className="mt-group text-[13px] text-muted-foreground">Display name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          onBlur={saveName}
          onSubmitEditing={saveName}
          placeholder="You"
          placeholderTextColor={c.mutedForeground}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          maxLength={32}
          accessibilityLabel="Display name"
          className="mt-stack min-h-[48px] rounded-control bg-secondary px-inset text-[17px] text-foreground"
        />
        <Text className={cn("mt-stack text-[13px]", problem ? "text-destructive" : "text-muted-foreground")}>
          {problem ?? "Shown at your seat. 3 to 24 characters."}
        </Text>

        <Text className="mt-group text-[13px] text-muted-foreground">Seat colour</Text>
        <View className="mt-stack flex-row justify-between">
          {avatarHues.map((hue, i) => (
            <Pressable
              key={hue}
              accessibilityRole="radio"
              accessibilityState={{ selected: i === s.profile.avatar }}
              accessibilityLabel={`Seat colour ${i + 1}`}
              onPress={() => (tick(), update({ profile: { ...s.profile, avatar: i } }), sync({ avatar: i }))}
              className={cn(
                "h-[48px] w-[48px] items-center justify-center rounded-full border-2 active:opacity-70",
                i === s.profile.avatar ? "border-foreground" : "border-transparent",
              )}
            >
              <View style={{ backgroundColor: hue }} className="h-[36px] w-[36px] rounded-full" />
            </Pressable>
          ))}
        </View>

        <View className="mt-group">
          <Toggle label="Haptics" detail="Taps you can feel on bets and wins" value={s.haptics} onChange={(haptics) => update({ haptics })} />
        </View>

        <Text className="mt-group text-[13px] text-muted-foreground">Online account</Text>
        {!backend ? (
          <Text className="mt-stack text-[15px] text-muted-foreground">City tables are not available here.</Text>
        ) : session ? (
          <View className="mt-stack">
            <View className="min-h-[52px] flex-row items-center gap-item">
              <Text numberOfLines={1} className="flex-1 text-[17px]">{session.user.email ?? "Signed in"}</Text>
              {coins !== null ? <Coins amount={coins} size={17} /> : undefined}
            </View>
            <Pressable accessibilityRole="button" onPress={() => signOut()} className="min-h-[48px] justify-center border-t-hairline border-border active:opacity-60">
              <Text className="text-[17px]">Sign out</Text>
            </Pressable>
            {deleting === "no" ? (
              <Pressable accessibilityRole="button" onPress={() => setDeleting("ask")} className="min-h-[48px] justify-center border-t-hairline border-border active:opacity-60">
                <Text className="text-[17px] text-destructive">Delete account</Text>
              </Pressable>
            ) : (
              <View className="gap-item border-t-hairline border-border py-item">
                <Text className="text-[15px] text-muted-foreground">
                  This removes your sign-in, your profile and your online coins for good. Practice progress on this phone stays.
                </Text>
                <View className="flex-row gap-stack">
                  <Pressable
                    accessibilityRole="button"
                    disabled={deleting === "busy"}
                    onPress={() => setDeleting("no")}
                    className="min-h-[48px] flex-1 items-center justify-center rounded-control bg-secondary active:opacity-80"
                  >
                    <Text className="text-[17px] font-semibold">Keep account</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={deleting === "busy"}
                    onPress={removeAccount}
                    className={cn("min-h-[48px] flex-1 items-center justify-center rounded-control bg-destructive active:opacity-80", deleting === "busy" && "opacity-50")}
                  >
                    <Text className="text-[17px] font-semibold text-destructive-foreground">Delete for good</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/sign-in")}
            className="mt-stack min-h-[52px] items-center justify-center rounded-control bg-primary/15 active:opacity-80"
          >
            <Text className="text-[17px] font-semibold text-primary">Sign in to play city tables</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="link" onPress={() => router.push("/privacy")} className="min-h-[44px] justify-center active:opacity-60">
          <Text className="text-[13px] text-muted-foreground">How your account data is used</Text>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={reset} className="mt-group min-h-[48px] justify-center active:opacity-60">
          <Text className="text-[17px] text-destructive">Reset practice progress</Text>
          <Text className="text-[13px] text-muted-foreground">Back to {START_GREEN.toLocaleString()} coins, with history and rewards cleared</Text>
        </Pressable>

        <Text className="mt-group text-[13px] text-muted-foreground">
          Coins are for play only. They cannot be cashed out or exchanged for anything.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
