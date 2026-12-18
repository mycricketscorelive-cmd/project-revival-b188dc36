import { Stack } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Coins } from "@/components/game/Coins";
import { Countdown, useNow } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import {
  CHEST,
  CHEST_MS,
  DAILY,
  dailyStatus,
  HOUR_MS,
  HOURLY,
  readyAt,
  rollWeek,
  SPIN_PRIZES,
  spinsLeft,
  WEEKLY_TIERS,
  weeklyAmount,
} from "@/lib/rewards";
import { claimReward, type RewardKind, useStore } from "@/lib/store";
import { space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

function ClaimButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="min-h-[44px] min-w-[88px] items-center justify-center rounded-control bg-primary px-inset active:opacity-80"
    >
      <Text className="font-semibold text-primary-foreground">{label}</Text>
    </Pressable>
  );
}

function Row({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <View className="min-h-[68px] flex-row items-center gap-item">
      <View className="flex-1">
        <Text className="text-[17px] font-semibold">{title}</Text>
        {children}
      </View>
      {action}
    </View>
  );
}

export default function RewardsScreen() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const toast = useToast();
  const s = useStore();
  const now = useNow("second").getTime();
  const [prize, setPrize] = useState<number | null>(null);

  const r = rollWeek(s.rewards, now);
  const hourlyAt = readyAt(r.lastHourly, HOUR_MS);
  const chestAt = readyAt(r.lastChest, CHEST_MS);
  const daily = dailyStatus(r, now);
  const spins = spinsLeft(r, now);
  const lastWeekCoins = r.lastWeek && !r.lastWeek.claimed ? weeklyAmount(r.lastWeek.matches) : 0;
  const nextTier = WEEKLY_TIERS.find((t) => r.week.matches < t.matches);

  const claim = (kind: RewardKind) => {
    const coins = claimReward(kind);
    if (coins === null) return;
    success();
    if (kind === "spin") setPrize(coins);
    toast.show({ message: `${coins} Green Coins added` });
  };

  const wait = (at: number) => (
    <View className="flex-row items-baseline gap-inline">
      <Text className="text-[15px] text-muted-foreground">Ready in</Text>
      <Countdown to={new Date(at)} size={15} color={c.mutedForeground} />
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: "Rewards" }} />
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.group }]}
      >
        <View className="mt-inset items-center">
          <Text className="text-[13px] text-muted-foreground">Your Green Coins</Text>
          <Coins amount={s.green} size={56} />
        </View>

        <View className="mt-group">
          <Row title="Hourly coins" action={hourlyAt <= now ? <ClaimButton label={`+${HOURLY}`} onPress={() => claim("hourly")} /> : undefined}>
            {hourlyAt <= now ? <Text className="text-[15px] text-muted-foreground">Ready now</Text> : wait(hourlyAt)}
          </Row>
          <View className="h-hairline bg-border" />
          <Row title="Vault chest" action={chestAt <= now ? <ClaimButton label={`+${CHEST}`} onPress={() => claim("chest")} /> : undefined}>
            {chestAt <= now ? <Text className="text-[15px] text-muted-foreground">Coins and one extra spin, every 5 hours</Text> : wait(chestAt)}
          </Row>
        </View>

        <Text className="mt-group text-[22px] font-bold">Daily streak</Text>
        <Text className="mt-inline text-[15px] text-muted-foreground">
          {daily.ready ? `Day ${daily.day} is ready. Miss a day and it starts again.` : `Day ${daily.day} claimed. Come back tomorrow.`}
        </Text>
        <View className="mt-item flex-row gap-inline">
          {DAILY.map((amount, i) => {
            const day = i + 1;
            const done = daily.ready ? day < daily.day : day <= daily.day;
            const next = daily.ready && day === daily.day;
            return (
              <View
                key={day}
                accessible
                accessibilityLabel={`Day ${day}, ${amount} coins${done ? ", claimed" : ""}`}
                className={cn("min-h-[56px] flex-1 items-center justify-center rounded-control", next ? "bg-primary" : done ? "bg-primary/15" : "bg-secondary")}
              >
                <Text className={cn("text-[13px]", next ? "text-primary-foreground" : "text-muted-foreground")}>Day {day}</Text>
                <Text className={cn("text-[15px] font-semibold", next ? "text-primary-foreground" : done ? "text-primary" : "text-foreground")}>
                  {amount}
                </Text>
              </View>
            );
          })}
        </View>
        {daily.ready ? (
          <View className="mt-item">
            <ClaimButton label={`Claim day ${daily.day} · +${daily.amount}`} onPress={() => claim("daily")} />
          </View>
        ) : undefined}

        <Text className="mt-group text-[22px] font-bold">Spin</Text>
        <Text className="mt-inline text-[15px] text-muted-foreground">
          {spins > 0 ? (spins === 1 ? "1 spin left" : `${spins} spins left`) : "One free spin each day. Vault chests add more."}
        </Text>
        <View className="mt-item flex-row gap-inline">
          {SPIN_PRIZES.map((p) => (
            <View
              key={p}
              className={cn("min-h-[44px] flex-1 items-center justify-center rounded-control", p === prize ? "bg-primary" : "bg-secondary")}
            >
              <Text className={cn("text-[15px] font-semibold", p === prize ? "text-primary-foreground" : "text-foreground")}>{p}</Text>
            </View>
          ))}
        </View>
        {spins > 0 ? (
          <View className="mt-item">
            <ClaimButton label="Spin" onPress={() => claim("spin")} />
          </View>
        ) : undefined}

        <Text className="mt-group text-[22px] font-bold">Weekly loyalty</Text>
        <Row
          title={r.week.matches === 1 ? "1 match this week" : `${r.week.matches} matches this week`}
          action={lastWeekCoins > 0 ? <ClaimButton label={`+${lastWeekCoins.toLocaleString()}`} onPress={() => claim("weekly")} /> : undefined}
        >
          <Text className="text-[15px] text-muted-foreground">
            {lastWeekCoins > 0
              ? `Last week's ${r.lastWeek!.matches} matches earned this`
              : nextTier
                ? `${nextTier.matches - r.week.matches} more for ${nextTier.amount.toLocaleString()} coins on Monday`
                : "Top reward earned, paid on Monday"}
          </Text>
        </Row>
      </ScrollView>
    </>
  );
}
