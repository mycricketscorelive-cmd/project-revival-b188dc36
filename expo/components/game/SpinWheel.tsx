import { View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Stop, Text as SvgText } from "react-native-svg";

import { Bulbs, useBeat } from "@/components/game/Bulbs";
import { useThemeColors } from "@/lib/theme";

/** Degrees the wheel must be turned so that prize `index` of `count` sits under the pointer at the top. */
export const restAngle = (index: number, count: number) => 360 - (index + 0.5) * (360 / count);

/**
 * The prize wheel as a casino would hang it: a gold rim ringed with chasing bulbs, lacquered slices under a
 * shine, and a fixed gold pointer at the top. `turn` (degrees) turns the slices; the rim and its lights stay put.
 */
export function SpinWheel({ prizes, turn, size, spinning = false }: { prizes: number[]; turn: SharedValue<number>; size: number; spinning?: boolean }) {
  const c = useThemeColors();
  const beat = useBeat(spinning ? 110 : 520);
  const rim = Math.round(size * 0.075);
  const inner = size - rim * 2;
  const r = inner / 2;
  const slice = 360 / prizes.length;
  const at = (deg: number, radius: number) => {
    const a = (deg * Math.PI) / 180;
    return { x: r + radius * Math.sin(a), y: r - radius * Math.cos(a) };
  };
  const fills = [c.cardBack, c.felt, c.primary];
  const top = prizes.indexOf(Math.max(...prizes));
  const style = useAnimatedStyle(() => ({ width: inner, height: inner, transform: [{ rotate: `${turn.value}deg` }] }));

  return (
    <View style={{ width: size, height: size + 16 }} accessible accessibilityLabel={`Prize wheel: ${prizes.join(", ")} coins`}>
      <View style={{ position: "absolute", top: 16, width: size, height: size }}>
        <Svg width={size} height={size} style={{ position: "absolute" }}>
          <Defs>
            <LinearGradient id="rim" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={c.goldLight} />
              <Stop offset="0.5" stopColor={c.primary} />
              <Stop offset="1" stopColor={c.goldDeep} />
            </LinearGradient>
          </Defs>
          <Circle cx={size / 2} cy={size / 2 + 6} r={size / 2 - 2} fill={c.shadow} opacity={0.45} />
          <Circle cx={size / 2} cy={size / 2} r={size / 2 - 1} fill="url(#rim)" />
          <Circle cx={size / 2} cy={size / 2} r={size / 2 - rim + 3} fill={c.railDeep} />
        </Svg>
        <View style={{ position: "absolute", left: rim, top: rim }}>
          <Animated.View style={style}>
            <Svg width={inner} height={inner}>
              {prizes.map((prize, i) => {
                const a = at(i * slice, r);
                const b = at((i + 1) * slice, r);
                const fill = i === top ? c.goldLight : fills[i % fills.length]!;
                const label = at((i + 0.5) * slice, r * 0.66);
                const dark = fill === c.primary || fill === c.goldLight;
                return (
                  <G key={prize}>
                    <Path d={`M ${r} ${r} L ${a.x} ${a.y} A ${r} ${r} 0 0 1 ${b.x} ${b.y} Z`} fill={fill} stroke={c.goldDeep} strokeWidth={2} />
                    <SvgText
                      x={label.x}
                      y={label.y}
                      fill={dark ? c.primaryForeground : c.foreground}
                      fontSize={inner * 0.095}
                      fontWeight="900"
                      textAnchor="middle"
                      alignmentBaseline="middle"
                      transform={`rotate(${(i + 0.5) * slice} ${label.x} ${label.y})`}
                    >
                      {prize}
                    </SvgText>
                  </G>
                );
              })}
              {prizes.map((prize, i) => {
                const peg = at(i * slice, r - 7);
                return <Circle key={`peg-${prize}`} cx={peg.x} cy={peg.y} r={4} fill={c.goldLight} stroke={c.goldDeep} strokeWidth={1} />;
              })}
            </Svg>
          </Animated.View>
          {/* The shine and the hub do not turn with the slices. */}
          <Svg width={inner} height={inner} style={{ position: "absolute" }} pointerEvents="none">
            <Defs>
              <RadialGradient id="shine" cx="32%" cy="24%" r="70%">
                <Stop offset="0" stopColor={c.spot} stopOpacity={0.34} />
                <Stop offset="0.55" stopColor={c.spot} stopOpacity={0.04} />
                <Stop offset="1" stopColor={c.shadow} stopOpacity={0.3} />
              </RadialGradient>
              <RadialGradient id="hub" cx="40%" cy="35%" r="70%">
                <Stop offset="0" stopColor={c.goldLight} />
                <Stop offset="1" stopColor={c.goldDeep} />
              </RadialGradient>
            </Defs>
            <Circle cx={r} cy={r} r={r} fill="url(#shine)" />
            <Circle cx={r} cy={r} r={inner * 0.13} fill="url(#hub)" stroke={c.railDeep} strokeWidth={3} />
            <Circle cx={r} cy={r} r={inner * 0.045} fill={c.railDeep} />
          </Svg>
        </View>
        <Bulbs width={size} height={size} rx={size / 2 - rim / 2} ry={size / 2 - rim / 2} count={24} beat={beat} size={Math.max(3, rim * 0.26)} />
      </View>
      <Svg width={40} height={44} style={{ position: "absolute", top: 0, left: size / 2 - 20 }}>
        <Path d="M 4 3 L 36 3 L 20 42 Z" fill={c.goldLight} stroke={c.goldDeep} strokeWidth={3} strokeLinejoin="round" />
        <Circle cx={20} cy={13} r={5} fill={c.cardRed} />
      </Svg>
    </View>
  );
}
