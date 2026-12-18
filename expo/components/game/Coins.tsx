import { createContext, useContext } from "react";
import { Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Text as SvgText } from "react-native-svg";

import { font, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** Practice coins are won from computer opponents and rewards; online coins are the ones real players win from each other. */
export type CoinKind = "practice" | "real";

/** Which coins a table plays for, so every amount on it carries the right mark. */
export const CoinKindContext = createContext<CoinKind>("practice");

/** The mark of each currency: a green striped chip for practice, a gold vault coin for online play. */
export function CoinMark({ kind, size }: { kind: CoinKind; size: number }) {
  const c = useThemeColors();
  if (kind === "practice") {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
        <Circle cx={12} cy={12} r={11.5} fill={c.chipDeep} />
        <Circle cx={12} cy={12} r={10} fill={c.chip} />
        {/* The white edge stripes of a casino chip. */}
        <Circle cx={12} cy={12} r={9} fill="none" stroke={c.foreground} strokeWidth={2.4} strokeDasharray="4.7 4.72" />
        <Circle cx={12} cy={12} r={6.6} fill={c.chipDeep} />
        <SvgText x={12} y={15.4} fontSize={9.5} fontWeight="900" fill={c.foreground} textAnchor="middle">
          P
        </SvgText>
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Defs>
        <LinearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={c.goldLight} />
          <Stop offset="0.55" stopColor={c.primary} />
          <Stop offset="1" stopColor={c.goldDeep} />
        </LinearGradient>
      </Defs>
      <Circle cx={12} cy={12} r={11.5} fill={c.goldDeep} />
      <Circle cx={12} cy={12} r={10.4} fill="url(#gold)" />
      <Circle cx={12} cy={12} r={7.6} fill="none" stroke={c.goldDeep} strokeWidth={1} />
      {/* A vault's dial: the V of Vault 40. */}
      <Path d="M7.6 8.2 L12 16.6 L16.4 8.2" fill="none" stroke={c.goldDeep} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M5 9 A8 8 0 0 1 10 4.6" fill="none" stroke={c.foreground} strokeOpacity={0.7} strokeWidth={1.2} strokeLinecap="round" />
    </Svg>
  );
}

type CoinsProps = { amount: number; size?: number; signed?: boolean; className?: string; kind?: CoinKind };

/** An amount of coins: the currency's mark, then the figure in the display face. */
export function Coins({ amount, size = 17, signed, className, kind }: CoinsProps) {
  const at = useContext(CoinKindContext);
  const which = kind ?? at;
  const text = `${signed && amount > 0 ? "+" : amount < 0 ? "−" : ""}${Math.abs(amount).toLocaleString()}`;
  return (
    <View className="flex-row items-center gap-inline" accessible accessibilityLabel={`${text} ${which === "real" ? "online coins" : "practice coins"}`}>
      <CoinMark kind={which} size={Math.round(size * 0.92)} />
      <Text
        style={{ fontFamily: font.displayBold, fontSize: size, lineHeight: size * 1.2, fontVariant: ["tabular-nums"] }}
        className={cn("text-foreground", className)}
      >
        {text}
      </Text>
    </View>
  );
}
