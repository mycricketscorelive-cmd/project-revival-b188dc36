import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Text, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { type LooseLook, lookSvg } from "@/lib/avatar";
import { avatarHues, font, useThemeColors } from "@/lib/theme";

export type FaceLike = { look?: LooseLook | null | undefined; photo?: string | null | undefined };

type AvatarProps = {
  name: string;
  /** The character the player built. */
  look?: LooseLook | null | undefined;
  /** The player's picture; it is shown instead of the character. */
  photo?: string | null | undefined;
  hue?: number;
  size?: number;
  level?: number;
  /** A lit gold ring, for the seat that is playing. */
  lit?: boolean;
};

/** A player at a glance: their picture or their character in a gold ring, with their level on a plate when given. */
export function Avatar({ name, look, photo, hue = 0, size = 48, level, lit }: AvatarProps) {
  const c = useThemeColors();
  const plate = Math.max(20, size * 0.36);
  const rim = Math.max(2, Math.round(size / 22));
  const inner = size - rim * 2;
  const tint = avatarHues[hue] ?? avatarHues[0];
  return (
    <View style={{ width: size, height: size }}>
      <LinearGradient
        colors={lit ? [c.foreground, c.primary] : [c.primary, c.rail]}
        style={{ width: size, height: size, borderRadius: size, alignItems: "center", justifyContent: "center" }}
      >
        <View style={{ width: inner, height: inner, borderRadius: inner, overflow: "hidden", backgroundColor: tint }} className="items-center justify-center">
          {photo ? (
            <Image source={{ uri: photo }} style={{ width: inner, height: inner }} contentFit="cover" transition={150} accessibilityLabel={`${name}'s picture`} />
          ) : look ? (
            // The artwork is a half-length figure: drawn a little large and low, the face fills the ring.
            <View style={{ marginTop: inner * 0.1 }}>
              <SvgXml xml={lookSvg(look)} width={inner * 1.12} height={inner * 1.12} />
            </View>
          ) : (
            <Text allowFontScaling={false} style={{ fontFamily: font.display, fontSize: size * 0.5, lineHeight: size * 0.6 }} className="text-background">
              {(name.trim()[0] ?? "P").toUpperCase()}
            </Text>
          )}
        </View>
      </LinearGradient>
      {level !== undefined ? (
        <View
          style={{ position: "absolute", right: -4, bottom: -4, minWidth: plate, height: plate, borderRadius: plate }}
          className="items-center justify-center border-2 border-background bg-primary px-[4px]"
        >
          <Text allowFontScaling={false} style={{ fontFamily: font.displayBold, fontSize: plate * 0.6, lineHeight: plate * 0.72 }} className="text-primary-foreground">
            {level}
          </Text>
        </View>
      ) : undefined}
    </View>
  );
}
