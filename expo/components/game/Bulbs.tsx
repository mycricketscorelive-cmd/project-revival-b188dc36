import { useEffect, useState } from "react";
import { View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { useThemeColors } from "@/lib/theme";

/** A beat that ticks while mounted, for lights that chase each other. */
export function useBeat(ms: number, on = true): number {
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setBeat((b) => (b + 1) % 1200), ms);
    return () => clearInterval(t);
  }, [ms, on]);
  return beat;
}

/** A ring of marquee bulbs around an oval; every other bulb is lit, and they swap on each beat. */
export function Bulbs({ width, height, rx, ry, count, beat, size = 3 }: { width: number; height: number; rx: number; ry: number; count: number; beat: number; size?: number }) {
  const c = useThemeColors();
  return (
    <View style={{ position: "absolute", left: 0, top: 0 }} pointerEvents="none" accessible={false}>
      <Svg width={width} height={height}>
        {Array.from({ length: count }, (_, i) => {
          const a = (2 * Math.PI * i) / count;
          const lit = (i + beat) % 2 === 0;
          return (
            <Circle
              key={i}
              cx={width / 2 + rx * Math.sin(a)}
              cy={height / 2 - ry * Math.cos(a)}
              r={lit ? size : size * 0.8}
              fill={lit ? c.goldLight : c.goldDeep}
              opacity={lit ? 1 : 0.7}
            />
          );
        })}
      </Svg>
    </View>
  );
}
