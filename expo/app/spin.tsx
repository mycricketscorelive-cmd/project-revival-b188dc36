import { Redirect, Stack } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text as RNText, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useSharedValue, withTiming, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Coins } from "@/components/game/Coins";
import { restAngle, SpinWheel } from "@/components/game/SpinWheel";
import { useNow } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { SPIN_PRIZES, spinsLeft } from "@/lib/rewards";
import { sound } from "@/lib/sound";
import { rollSpin, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { font, space } from "@/lib/theme";

const SPIN_MS = 4200;

/** The prize wheel: one free spin a day, and one more from each Vault chest. */
export default function Spin() {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const s = useStore();
  const now = useNow("minute").getTime();
  const { session, loading } = useSession();
  const turn = useSharedValue(0);
  const turned = useRef(0);
  const [spinning, setSpinning] = useState(false);
  const [prize, setPrize] = useState<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  if (!loading && !session) return <Redirect href="/sign-in" />;

  const spins = spinsLeft(s.rewards, now);
  const wide = win.width > win.height;
  const size = Math.round(Math.min(wide ? win.height - 150 : win.width - 56, 340));

  const spin = () => {
    if (spinning) return;
    const roll = rollSpin();
    if (!roll) return;
    setPrize(null);
    setSpinning(true);
    const target = Math.ceil(turned.current / 360) * 360 + 360 * 6 + restAngle(SPIN_PRIZES.indexOf(roll.coins), SPIN_PRIZES.length);
    turned.current = target;
    turn.value = withTiming(target, { duration: SPIN_MS, easing: Easing.out(Easing.cubic) });
    // The pegs click fast at first and slow as the wheel does.
    let at = 0;
    let gap = 70;
    while (at < SPIN_MS - 300) {
      timers.current.push(setTimeout(() => (sound.spinTick(), tick()), at));
      at += gap;
      gap *= 1.13;
    }
    timers.current.push(
      setTimeout(() => {
        roll.pay();
        setPrize(roll.coins);
        setSpinning(false);
        success();
        (roll.coins >= 250 ? sound.jackpot : sound.win)();
      }, SPIN_MS + 80),
    );
  };

  const side = (
    <View className="items-center gap-item">
      <View className="min-h-[76px] items-center justify-center">
        {prize !== null ? (
          <Animated.View key={`${prize}-${turned.current}`} entering={ZoomIn.springify().dampingRatio(0.7).duration(420)} style={{ alignItems: "center" }}>
            <Text className="text-[13px] text-muted-foreground">YOU WON</Text>
            <Coins amount={prize} signed size={44} className="text-primary" />
          </Animated.View>
        ) : (
          <Text className="text-center text-[17px] text-muted-foreground">
            {spinning ? "Round it goes" : spins > 0 ? (spins === 1 ? "1 spin ready" : `${spins} spins ready`) : "One free spin each day. Each Vault chest adds one more."}
          </Text>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: spinning || spins === 0 }}
        disabled={spinning || spins === 0}
        onPress={spin}
        style={{ minWidth: 220 }}
        className={`min-h-[64px] items-center justify-center rounded-hero border-2 border-foreground bg-primary px-group active:opacity-80 ${spinning || spins === 0 ? "opacity-40" : ""}`}
      >
        <RNText style={{ fontFamily: font.display, fontSize: 30, lineHeight: 36, letterSpacing: 3 }} className="text-primary-foreground">
          {spins === 0 && !spinning ? "NO SPINS LEFT" : "SPIN"}
        </RNText>
      </Pressable>
      <View className="flex-row items-center gap-stack">
        <Text className="text-[15px] text-muted-foreground">Your practice coins</Text>
        <Coins amount={s.green} size={17} />
      </View>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: "Spin the wheel", headerBackTitle: "Lobby" }} />
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          readable,
          { flexGrow: 1, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingTop: space.inset, paddingBottom: insets.bottom + space.group },
        ]}
      >
        <View className={wide ? "flex-1 flex-row items-center justify-center gap-group" : "flex-1 items-center gap-inset"}>
          <SpinWheel prizes={SPIN_PRIZES} turn={turn} size={size} />
          {side}
        </View>
      </ScrollView>
    </>
  );
}
