import { useEffect } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { type CoinKind, CoinMark } from "@/components/game/Coins";

function Flying({ angle, reach, delay, kind }: { angle: number; reach: number; delay: number; kind: CoinKind }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [delay, p]);
  const style = useAnimatedStyle(() => ({
    position: "absolute" as const,
    opacity: p.value <= 0 ? 0 : 1 - p.value * p.value,
    transform: [
      { translateX: Math.sin(angle) * reach * p.value },
      // Thrown up and out, then falling.
      { translateY: -Math.cos(angle) * reach * p.value + 90 * p.value * p.value },
      { rotate: `${p.value * 360}deg` },
      { scale: 0.7 + p.value * 0.6 },
    ],
  }));
  return (
    <Animated.View style={style}>
      <CoinMark kind={kind} size={22} />
    </Animated.View>
  );
}

/** Coins thrown out from a point when something is won. Mount it with a new key for each win. */
export function CoinBurst({ count = 18, reach = 150, kind = "practice" }: { count?: number; reach?: number; kind?: CoinKind }) {
  return (
    <View pointerEvents="none" accessible={false} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
      {Array.from({ length: count }, (_, i) => (
        <Flying key={i} angle={(2 * Math.PI * i) / count + (i % 2) * 0.2} reach={reach * (0.6 + (i % 3) * 0.2)} delay={(i % 5) * 50} kind={kind} />
      ))}
    </View>
  );
}
