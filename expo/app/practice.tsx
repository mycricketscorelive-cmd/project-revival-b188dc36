import { Redirect, Stack, useRouter } from "expo-router";
import { Pressable, ScrollView, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Coins } from "@/components/game/Coins";
import { SegmentedControl, Stepper } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { createMatch, type Difficulty } from "@/lib/game/match";
import { MAIN_ROUNDS, type Ruleset } from "@/lib/game/rules";
import { impact, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { BOT_NAMES, BOT_STACK, practiceMode, saveMatch, update, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { font, space } from "@/lib/theme";

/** Play with AI: pick the rules, how sharp the opponents are and how many sit down, then take a seat. */
export default function Practice() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const s = useStore();
  const { session, loading } = useSession();

  const mode = practiceMode(s.ruleset);
  const open = s.match && s.match.phase !== "over" ? s.match : null;
  const canSit = s.green >= mode.ante;

  if (!loading && !session) return <Redirect href="/sign-in" />;

  const sit = () => {
    if (!open) {
      if (!canSit || !s.loaded) return;
      const players = [
        { name: s.profile.name || "You", isBot: false, stack: s.green },
        ...BOT_NAMES.slice(0, s.seats - 1).map((name) => ({ name, isBot: true, stack: BOT_STACK })),
      ];
      saveMatch(createMatch(mode, s.difficulty, players, Math.random));
    }
    impact();
    router.push("/table");
  };

  const leave = () => {
    const kept = s.match;
    update({ match: null });
    toast.show({ message: "Left the table", action: { label: "Undo", onPress: () => update({ match: kept }) } });
  };

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Play with AI", headerBackTitle: "Lobby" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingBottom: space.group }]}
      >
        <View className="mt-inset flex-row items-center justify-between">
          <Text className="text-[17px] text-muted-foreground">Your Green Coins</Text>
          <Coins amount={s.green} size={22} />
        </View>

        {open ? (
          <Text className="mt-group text-[17px]">
            {open.phase === "r6pick"
              ? `Your showdown is waiting, ${open.pot + open.sidePot} in the pot.`
              : `Your seat is held: round ${Math.max(1, open.round)} of ${MAIN_ROUNDS}, ${open.pot} in the pot.`}
          </Text>
        ) : (
          <>
            <Text className="mt-group text-[22px] font-bold">Rules</Text>
            <View className="mt-item">
              <SegmentedControl<Ruleset>
                options={[
                  { label: "All conditions", value: "all" },
                  { label: "Classic", value: "classic" },
                ]}
                value={s.ruleset}
                onChange={(ruleset) => (tick(), update({ ruleset }))}
              />
            </View>
            <Text className="mt-stack text-[15px] text-muted-foreground">
              Ante {mode.ante}, pot cap {mode.potCap.toLocaleString()}
            </Text>

            <Text className="mt-group text-[22px] font-bold">Opponents</Text>
            <View className="mt-item gap-item">
              <SegmentedControl<Difficulty>
                options={[
                  { label: "Easy", value: "easy" },
                  { label: "Medium", value: "medium" },
                  { label: "Hard", value: "hard" },
                ]}
                value={s.difficulty}
                onChange={(difficulty) => (tick(), update({ difficulty }))}
              />
              <Stepper
                label="Seats"
                detail={s.seats === 2 ? "You and 1 opponent" : `You and ${s.seats - 1} opponents`}
                value={s.seats}
                min={2}
                max={10}
                onChange={(seats) => update({ seats })}
              />
            </View>
            {canSit ? undefined : (
              <Text className="mt-inset text-[15px] text-muted-foreground">
                A seat costs {mode.ante}. Your rewards in the lobby will get you back in.
              </Text>
            )}
          </>
        )}
      </ScrollView>

      <View style={[readable, { paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.item }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !open && !canSit }}
          onPress={sit}
          className={`min-h-[56px] flex-row items-center justify-center rounded-control bg-primary active:opacity-80 ${!open && !canSit ? "opacity-40" : ""}`}
        >
          <RNText style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 1 }} className="text-primary-foreground">
            {open ? "BACK TO THE TABLE" : `TAKE A SEAT · ${mode.ante}`}
          </RNText>
        </Pressable>
        {open ? (
          <Pressable accessibilityRole="button" onPress={leave} className="min-h-[44px] items-center justify-center active:opacity-60">
            <Text className="text-[15px] text-muted-foreground">Leave this table</Text>
          </Pressable>
        ) : undefined}
      </View>
    </View>
  );
}
