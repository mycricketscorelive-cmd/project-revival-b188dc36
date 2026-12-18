import { Text, View } from "react-native";

import { font } from "@/lib/theme";
import { cn } from "@/lib/utils";

type CoinsProps = { amount: number; size?: number; signed?: boolean; className?: string };

/** An amount of Green Coins: a green coin mark, then the figure in the display face. */
export function Coins({ amount, size = 17, signed, className }: CoinsProps) {
  const text = `${signed && amount > 0 ? "+" : amount < 0 ? "−" : ""}${Math.abs(amount).toLocaleString()}`;
  return (
    <View className="flex-row items-center gap-inline" accessible accessibilityLabel={`${text} Green Coins`}>
      <View
        style={{ width: size * 0.62, height: size * 0.62, borderRadius: size }}
        className="border-2 border-emerald-300 bg-emerald-500"
      />
      <Text
        style={{ fontFamily: font.displayBold, fontSize: size, lineHeight: size * 1.2, fontVariant: ["tabular-nums"] }}
        className={cn("text-foreground", className)}
      >
        {text}
      </Text>
    </View>
  );
}
