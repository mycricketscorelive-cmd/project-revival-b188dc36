import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { useReduceMotion } from "@/lib/motion";
import { useThemeColors } from "@/lib/theme";

interface LightSpec {
  left: `${number}%`;
  top: `${number}%`;
  size: number;
  color: string;
  peak: number;
  onMs: number;
  offMs: number;
  delayMs: number;
}

const DISCO_LIGHTS: LightSpec[] = [
  { left: "-10%", top: "-8%", size: 320, color: "rgba(226, 178, 63, 0.85)", peak: 0.55, onMs: 520, offMs: 680, delayMs: 0 },
  { left: "58%", top: "-12%", size: 340, color: "rgba(217, 70, 239, 0.85)", peak: 0.5, onMs: 440, offMs: 760, delayMs: 260 },
  { left: "26%", top: "14%", size: 300, color: "rgba(244, 63, 94, 0.8)", peak: 0.45, onMs: 600, offMs: 820, delayMs: 520 },
  { left: "-12%", top: "54%", size: 330, color: "rgba(56, 189, 248, 0.85)", peak: 0.5, onMs: 480, offMs: 720, delayMs: 180 },
  { left: "54%", top: "50%", size: 350, color: "rgba(31, 169, 113, 0.85)", peak: 0.5, onMs: 560, offMs: 640, delayMs: 410 },
];

function DiscoSpot({ spec, reduced }: { spec: LightSpec; reduced: boolean }) {
  const opacity = useSharedValue(reduced ? spec.peak * 0.4 : 0.05);

  useEffect(() => {
    if (reduced) return;
    opacity.value = withDelay(
      spec.delayMs,
      withRepeat(
        withSequence(
          withTiming(spec.peak, { duration: spec.onMs, easing: Easing.out(Easing.quad) }),
          withTiming(0.04, { duration: spec.offMs, easing: Easing.in(Easing.quad) }),
        ),
        -1,
        false,
      ),
    );
  }, [opacity, reduced, spec.delayMs, spec.offMs, spec.onMs, spec.peak]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: spec.left,
          top: spec.top,
          width: spec.size,
          height: spec.size,
          borderRadius: spec.size,
          overflow: "hidden",
        },
        animatedStyle,
      ]}
    >
      <LinearGradient
        colors={[spec.color, "rgba(0,0,0,0)"]}
        start={{ x: 0.5, y: 0.5 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

function DiscoBeam({
  left,
  rotate,
  color,
  durationMs,
  delayMs,
  reduced,
}: {
  left: `${number}%`;
  rotate: string;
  color: string;
  durationMs: number;
  delayMs: number;
  reduced: boolean;
}) {
  const opacity = useSharedValue(reduced ? 0.16 : 0.02);

  useEffect(() => {
    if (reduced) return;
    opacity.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(0.36, { duration: durationMs, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.02, { duration: durationMs, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      ),
    );
  }, [delayMs, durationMs, opacity, reduced]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          top: -80,
          left,
          width: 190,
          height: 540,
          transform: [{ rotate }],
        },
        animatedStyle,
      ]}
    >
      <LinearGradient
        colors={[color, "rgba(0,0,0,0)"]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

/**
 * Full-bleed casino hall backdrop shared across loading, sign-in, and the lobby
 * so the game opens and transitions in one consistent visual theme.
 */
export function LobbyBackdrop({ dim = false, disco = false }: { dim?: boolean; disco?: boolean }) {
  const c = useThemeColors();
  const win = useWindowDimensions();
  const reduced = useReduceMotion();
  const wide = win.width > win.height;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image
        key={wide ? "wide" : "tall"}
        source={wide ? require("../../assets/hall-wide.jpg") : require("../../assets/hall-tall.jpg")}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition={wide ? "center" : "bottom"}
        transition={200}
        accessibilityLabel="A grand casino hall: marble floor, card tables, a roulette wheel and chandeliers"
      />
      {disco ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <DiscoBeam left="12%" rotate="-22deg" color="rgba(217, 70, 239, 0.55)" durationMs={720} delayMs={0} reduced={reduced} />
          <DiscoBeam left="46%" rotate="18deg" color="rgba(56, 189, 248, 0.55)" durationMs={640} delayMs={340} reduced={reduced} />
          <DiscoBeam left="68%" rotate="-14deg" color="rgba(226, 178, 63, 0.55)" durationMs={820} delayMs={160} reduced={reduced} />
          {DISCO_LIGHTS.map((spec, i) => (
            <DiscoSpot key={i} spec={spec} reduced={reduced} />
          ))}
        </View>
      ) : undefined}
      <LinearGradient
        colors={
          dim
            ? [`${c.shadow}99`, `${c.shadow}66`, `${c.shadow}b3`]
            : [`${c.shadow}b3`, `${c.shadow}00`]
        }
        style={dim ? StyleSheet.absoluteFill : { position: "absolute", left: 0, right: 0, top: 0, height: 180 }}
      />
    </View>
  );
}
