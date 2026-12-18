import { Text, View } from "react-native";
import Animated, { FlipInEasyY } from "react-native-reanimated";

import { font, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const sizes = {
  lg: { w: 84, h: 118, type: 60, corner: 17, r: 12 },
  md: { w: 56, h: 78, type: 38, corner: 13, r: 9 },
  sm: { w: 38, h: 53, type: 26, corner: 0, r: 7 },
  xs: { w: 24, h: 33, type: 16, corner: 0, r: 5 },
} as const;

type TileProps = {
  /** The number on the card; leave out for a face-down card. */
  value?: number;
  size?: keyof typeof sizes;
  /** A drawn number: brass when it landed inside, dimmed when it missed. */
  tone?: "ivory" | "brass" | "miss";
  label?: string;
  /** Turns over as it appears or changes face. */
  flip?: boolean;
};

/** A number card, 1 to 40: odd numbers in red, even in dark green, the way a deck has two colours. */
export function Tile({ value, size = "lg", tone = "ivory", label, flip = true }: TileProps) {
  const s = sizes[size];
  const c = useThemeColors();
  const faceDown = value === undefined;
  const ink = tone === "brass" ? c.primaryForeground : (value ?? 0) % 2 === 1 ? c.cardRed : c.background;
  const pip = Math.max(4, s.corner * 0.42);

  const corner = (flipped: boolean) => (
    <View
      style={[
        { position: "absolute", alignItems: "center" },
        flipped ? { right: 5, bottom: 4, transform: [{ rotate: "180deg" }] } : { left: 5, top: 4 },
      ]}
    >
      <Text allowFontScaling={false} style={{ fontFamily: font.displayBold, fontSize: s.corner, lineHeight: s.corner * 1.1, color: ink }}>
        {value}
      </Text>
      <View style={{ width: pip, height: pip, backgroundColor: ink, transform: [{ rotate: "45deg" }], marginTop: 2 }} />
    </View>
  );

  const face = faceDown ? (
    <View
      style={{ width: s.w, height: s.h, borderRadius: s.r, backgroundColor: c.cardBack, borderColor: c.foreground, borderWidth: size === "xs" ? 1 : 2 }}
      className="items-center justify-center"
    >
      <View
        style={{ position: "absolute", left: 3, right: 3, top: 3, bottom: 3, borderRadius: s.r - 3, borderColor: c.primary, borderWidth: 1, opacity: 0.7 }}
      />
      <View style={{ width: s.w * 0.3, height: s.w * 0.3, backgroundColor: c.primary, transform: [{ rotate: "45deg" }], opacity: 0.85 }} />
    </View>
  ) : (
    <View
      style={{ width: s.w, height: s.h, borderRadius: s.r, borderColor: tone === "brass" ? c.foreground : c.border, borderWidth: 1 }}
      className={cn("items-center justify-center", tone === "brass" ? "bg-primary" : "bg-foreground", tone === "miss" && "opacity-60")}
    >
      {s.corner > 0 ? corner(false) : undefined}
      <Text
        allowFontScaling={false}
        style={{ fontFamily: font.display, fontSize: s.type, lineHeight: s.type * 1.15, letterSpacing: -1, color: ink }}
      >
        {value}
      </Text>
      {s.corner > 0 ? corner(true) : undefined}
    </View>
  );

  return (
    <Animated.View
      key={faceDown ? "back" : `face-${value}`}
      entering={flip ? FlipInEasyY.duration(380) : undefined}
      accessible
      accessibilityLabel={label ?? (faceDown ? "Face-down card" : `Card ${value}`)}
      style={{ width: s.w, height: s.h }}
    >
      {face}
    </Animated.View>
  );
}
