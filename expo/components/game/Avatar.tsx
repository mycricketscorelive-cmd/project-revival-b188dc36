import { Text, View } from "react-native";

import { avatarHues, font } from "@/lib/theme";

type AvatarProps = { name: string; hue?: number; size?: number; level?: number };

/** A player's mark: their initial on their seat colour, with their level on a small plate when given. */
export function Avatar({ name, hue = 0, size = 48, level }: AvatarProps) {
  const plate = Math.max(20, size * 0.4);
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{ width: size, height: size, borderRadius: size, backgroundColor: avatarHues[hue] ?? avatarHues[0] }}
        className="items-center justify-center border-2 border-primary"
      >
        <Text allowFontScaling={false} style={{ fontFamily: font.display, fontSize: size * 0.52, lineHeight: size * 0.62 }} className="text-background">
          {(name.trim()[0] ?? "P").toUpperCase()}
        </Text>
      </View>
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
