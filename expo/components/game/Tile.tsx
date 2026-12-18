import { Text, View } from "react-native";

import { font, radius } from "@/lib/theme";
import { cn } from "@/lib/utils";

const sizes = {
  lg: { w: 92, h: 108, type: 68, r: radius.card },
  md: { w: 56, h: 66, type: 40, r: radius.control },
  sm: { w: 36, h: 42, type: 24, r: 8 },
} as const;

type TileProps = {
  /** The number stamped on the tile; leave out for a face-down tile. */
  value?: number;
  size?: keyof typeof sizes;
  /** A drawn number: brass when it landed inside, dimmed ivory when it missed. */
  tone?: "ivory" | "brass" | "miss";
  label?: string;
};

/** A stamped ivory number tile, the thing every hand in Vault 40 is made of. */
export function Tile({ value, size = "lg", tone = "ivory", label }: TileProps) {
  const s = sizes[size];
  const faceDown = value === undefined;
  return (
    <View
      accessible
      accessibilityLabel={label ?? (faceDown ? "Face-down tile" : `Tile ${value}`)}
      style={{ width: s.w, height: s.h, borderRadius: s.r }}
      className={cn(
        "items-center justify-center",
        faceDown ? "border-hairline border-primary/50 bg-secondary" : tone === "brass" ? "bg-primary" : "bg-foreground",
        tone === "miss" && "opacity-60",
      )}
    >
      {faceDown ? (
        <View style={{ width: s.w * 0.28, height: s.w * 0.28, borderRadius: s.w }} className="bg-primary/40" />
      ) : (
        <Text
          allowFontScaling={false}
          style={{ fontFamily: font.display, fontSize: s.type, lineHeight: s.type * 1.18, letterSpacing: -1 }}
          className={tone === "brass" ? "text-primary-foreground" : "text-background"}
        >
          {value}
        </Text>
      )}
    </View>
  );
}
