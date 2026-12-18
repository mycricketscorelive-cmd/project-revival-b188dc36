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
        <LinearGradient id="vaultGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor={c.goldLight} />
          <Stop offset="60%" stopColor={c.primary} />
          <Stop offset="100%" stopColor={c.goldMid} />
        </LinearGradient>
      </Defs>
      <Circle cx={12} cy={12} r={11.6} fill={c.goldDeep} />
      <Circle cx={12} cy={12} r={10.8} fill="url(#vaultGold)" />
      <Circle cx={12} cy={12} r={8.2} fill="none" stroke={c.goldMid} strokeWidth={0.9} />
      {/* A vault's dial: the V of Vault 40. */}
      <Path d="M8 8.6 L12 16.2 L16 8.6" fill="none" stroke={c.goldDeep} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M4.4 9.4 A8.6 8.6 0 0 1 9.6 4.2" fill="none" stroke={c.foreground} strokeOpacity={0.8} strokeWidth={1.2} strokeLinecap="round" />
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
