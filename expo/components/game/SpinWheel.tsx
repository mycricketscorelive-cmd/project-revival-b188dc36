import { View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import Svg, { Circle, G, Path, Text as SvgText } from "react-native-svg";

import { useThemeColors } from "@/lib/theme";

/** Degrees the wheel must be turned so that prize `index` of `count` sits under the pointer at the top. */
export const restAngle = (index: number, count: number) => 360 - (index + 0.5) * (360 / count);

/** The prize wheel: one slice per prize, turned by `turn` (degrees), with a fixed pointer at the top. */
export function SpinWheel({ prizes, turn, size }: { prizes: number[]; turn: SharedValue<number>; size: number }) {
  const c = useThemeColors();
  const r = size / 2;
  const slice = 360 / prizes.length;
  const at = (deg: number, radius: number) => {
    const a = (deg * Math.PI) / 180;
    return { x: r + radius * Math.sin(a), y: r - radius * Math.cos(a) };
  };
  const fills = [c.cardBack, c.secondary, c.primary];
  const style = useAnimatedStyle(() => ({ width: size, height: size, transform: [{ rotate: `${turn.value}deg` }] }));

  return (
    <View style={{ width: size, height: size + 14 }} accessible accessibilityLabel={`Prize wheel: ${prizes.join(", ")} coins`}>
      <View style={{ position: "absolute", top: 14 }}>
        <Animated.View style={style}>
          <Svg width={size} height={size}>
            <Circle cx={r} cy={r} r={r - 1} fill={c.railDeep} />
            {prizes.map((prize, i) => {
              const a = at(i * slice, r - 9);
              const b = at((i + 1) * slice, r - 9);
              const fill = fills[i % fills.length]!;
              const label = at((i + 0.5) * slice, r * 0.66);
              return (
                <G key={prize}>
                  <Path d={`M ${r} ${r} L ${a.x} ${a.y} A ${r - 9} ${r - 9} 0 0 1 ${b.x} ${b.y} Z`} fill={fill} stroke={c.railDeep} strokeWidth={2} />
                  <SvgText
                    x={label.x}
                    y={label.y}
                    fill={fill === c.primary ? c.primaryForeground : c.foreground}
                    fontSize={size * 0.085}
                    fontWeight="800"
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
              const peg = at(i * slice, r - 5);
              return <Circle key={`peg-${prize}`} cx={peg.x} cy={peg.y} r={3} fill={c.foreground} />;
            })}
            <Circle cx={r} cy={r} r={size * 0.1} fill={c.primary} stroke={c.foreground} strokeWidth={3} />
          </Svg>
        </Animated.View>
      </View>
      <Svg width={34} height={34} style={{ position: "absolute", top: 0, left: r - 17 }}>
        <Path d="M 3 2 L 31 2 L 17 32 Z" fill={c.foreground} stroke={c.railDeep} strokeWidth={2} />
      </Svg>
    </View>
  );
}
