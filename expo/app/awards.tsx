import { Redirect, Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { ScrollView, Text as RNText, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LobbyBackdrop } from "@/components/game/LobbyBackdrop";
import { Text } from "@/components/ui/Text";
import { readable, useColumns } from "@/lib/layout";
import { BADGES, levelFor, rankFor, RANKS, XP } from "@/lib/progress";
import { useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, space, useThemeColors } from "@/lib/theme";

/** Level, rank and badges: what the player has earned at the tables. */
export default function Awards() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const s = useStore();
  const { session, loading } = useSession();
  const { columns } = useColumns(150);
  const cols = Math.min(4, Math.max(2, columns));

  if (!loading && !session) return <Redirect href="/sign-in" />;

  const lv = levelFor(s.stats.xp);
  const rank = rankFor(lv.level);
  const nextRank = RANKS[RANKS.indexOf(rank) + 1];
  const figures: [string, number][] = [
    ["Matches", s.stats.matches],
    ["Won", s.stats.wins],
    ["Bets landed", s.stats.betsWon],
    ["Specials", s.stats.specials],
  ];

  return (
    <View className="flex-1 bg-background">
      <LobbyBackdrop dim />
      <Stack.Screen options={{ headerShown: true, title: "Level and badges", headerBackTitle: "Lobby" }} />
      <ScrollView
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingBottom: insets.bottom + space.group }]}
      >
        <View className="mt-inset flex-row items-center gap-inset rounded-card bg-card p-inset">
          <View className="h-[84px] w-[84px] items-center justify-center rounded-full border-4 border-primary bg-secondary">
            <Text className="text-[12px] text-muted-foreground">LEVEL</Text>
            <RNText allowFontScaling={false} style={{ fontFamily: font.display, fontSize: 40, lineHeight: 44 }} className="text-primary">
              {lv.level}
            </RNText>
          </View>
          <View className="flex-1">
            <RNText style={{ fontFamily: font.display, fontSize: 28, lineHeight: 34 }} className="text-foreground">
              {rank.toUpperCase()}
            </RNText>
            <View className="mt-stack h-[8px] overflow-hidden rounded-full bg-secondary">
              <View style={{ width: `${Math.round((lv.into / lv.need) * 100)}%` }} className="h-[8px] rounded-full bg-primary" />
            </View>
            <Text className="mt-inline text-[13px] text-muted-foreground">
              {lv.into} of {lv.need} to level {lv.level + 1}
              {nextRank ? ` · next rank ${nextRank}` : ""}
            </Text>
          </View>
        </View>
        <Text className="mt-item text-[13px] text-muted-foreground">
          A finished match earns {XP.match}, a winning one {XP.win} more, each bet you land {XP.bet} and each special {XP.special}.
        </Text>

        <View className="mt-inset flex-row gap-stack">
          {figures.map(([label, value]) => (
            <View key={label} className="min-h-[64px] flex-1 items-center justify-center rounded-control bg-card px-inline">
              <RNText allowFontScaling={false} style={{ fontFamily: font.displayBold, fontSize: 24, lineHeight: 28 }} className="text-foreground">
                {value.toLocaleString()}
              </RNText>
              <Text numberOfLines={1} className="text-[12px] text-muted-foreground">
                {label}
              </Text>
            </View>
          ))}
        </View>

        <Text className="mt-group text-[22px] font-bold">Badges</Text>
        <View className="mt-item flex-row flex-wrap" style={{ marginHorizontal: -4 }}>
          {BADGES.map((b, i) => {
            const earned = b.earned(s.stats);
            const [done, need] = b.progress(s.stats);
            return (
              <Animated.View key={b.id} entering={FadeInDown.delay(i * 35).duration(220)} style={{ width: `${100 / cols}%`, padding: 4 }}>
                <View
                  accessible
                  accessibilityLabel={`${b.name}. ${b.how}. ${earned ? "Earned" : `${done} of ${need}`}`}
                  className={`min-h-[150px] items-center gap-inline rounded-card p-item ${earned ? "bg-card" : "bg-card/50"}`}
                >
                  <View className={`h-[52px] w-[52px] items-center justify-center rounded-full ${earned ? "bg-primary" : "bg-secondary"}`}>
                    <SymbolView {...symbolProps(earned ? (`${b.icon}.fill` as typeof b.icon) : b.icon)} size={26} tintColor={earned ? c.primaryForeground : c.mutedForeground} />
                  </View>
                  <Text className={`text-center text-[15px] font-semibold ${earned ? "" : "text-muted-foreground"}`}>{b.name}</Text>
                  <Text className="text-center text-[12px] text-muted-foreground">{b.how}</Text>
                  <Text className={`text-[12px] font-semibold ${earned ? "text-primary" : "text-muted-foreground"}`}>
                    {earned ? "EARNED" : `${done.toLocaleString()} / ${need.toLocaleString()}`}
                  </Text>
                </View>
              </Animated.View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
