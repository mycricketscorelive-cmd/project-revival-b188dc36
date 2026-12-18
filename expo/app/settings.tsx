import { Redirect, Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LobbyBackdrop } from "@/components/game/LobbyBackdrop";
import { Toggle } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { impact } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { newStats } from "@/lib/progress";
import { newRewards } from "@/lib/rewards";
import { sound } from "@/lib/sound";
import { getState, START_GREEN, update, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

/** Game settings: what the table sounds and feels like, and how it helps. */
export default function Settings() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const s = useStore();
  const { session, loading } = useSession();

  if (!loading && !session) return <Redirect href="/sign-in" />;

  const reset = () => {
    const before = getState();
    update({ green: START_GREEN, match: null, history: [], rewards: newRewards(Date.now()), stats: newStats() });
    toast.show({ message: "Practice progress reset", action: { label: "Undo", onPress: () => update(before) } });
  };

  return (
    <View className="flex-1 bg-background">
      <LobbyBackdrop dim />
      <Stack.Screen options={{ headerShown: true, title: "Settings", headerBackTitle: "Lobby" }} />
      <ScrollView
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingBottom: insets.bottom + space.group }]}
      >
        <Text className="mt-inset text-[13px] text-muted-foreground">SOUND AND FEEL</Text>
        <View className="mt-stack gap-item">
          <Toggle
            label="Sound"
            detail="Cards, chips, wins and the wheel"
            value={s.sound}
            onChange={(on) => {
              update({ sound: on });
              if (on) sound.chip();
            }}
          />
          <Toggle
            label="Vibration"
            detail="Taps you can feel on bets and wins"
            value={s.haptics}
            onChange={(haptics) => {
              update({ haptics });
              if (haptics) impact();
            }}
          />
        </View>

        <Text className="mt-group text-[13px] text-muted-foreground">AT THE TABLE</Text>
        <View className="mt-stack gap-item">
          <Toggle label="Show my chance" detail="How likely your bet is to land, on your turn" value={s.hints} onChange={(hints) => update({ hints })} />
          <Toggle label="Quick computer turns" detail="Computer opponents act without a pause" value={s.fastBots} onChange={(fastBots) => update({ fastBots })} />
        </View>
        <Text className="mt-item text-[13px] text-muted-foreground">
          The table turns with your phone: hold it upright or on its side.
        </Text>

        <Text className="mt-group text-[13px] text-muted-foreground">HELP</Text>
        <View className="mt-stack">
          {(
            [
              ["How payouts work", "/rules"],
              ["Ask about the rules", "/ask"],
              ["How your account data is used", "/privacy"],
            ] as const
          ).map(([label, href], i) => (
            <Pressable
              key={href}
              accessibilityRole="button"
              onPress={() => router.push(href)}
              className={`min-h-[52px] flex-row items-center gap-item active:opacity-60 ${i > 0 ? "border-t-hairline border-border" : ""}`}
            >
              <Text className="flex-1 text-[17px]">{label}</Text>
              <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
            </Pressable>
          ))}
        </View>

        <Pressable accessibilityRole="button" onPress={reset} className="mt-group min-h-[48px] justify-center active:opacity-60">
          <Text className="text-[17px] text-destructive">Reset practice progress</Text>
          <Text className="text-[13px] text-muted-foreground">
            Back to {START_GREEN.toLocaleString()} practice coins and level 1, with history, rewards and badges cleared
          </Text>
        </Pressable>

        <Text className="mt-group text-[13px] text-muted-foreground">
          Coins are for play only. They cannot be cashed out or exchanged for anything.
        </Text>
      </ScrollView>
    </View>
  );
}
