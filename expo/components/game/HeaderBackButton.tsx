import { usePathname, useRouter } from "expo-router";
import { Pressable, Text as RNText } from "react-native";

import { impact } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import { font, useThemeColors } from "@/lib/theme";

/**
 * Explicit text "Back" button (no arrow icon) for stack headers across Web, iOS, and Android.
 */
export function HeaderBackButton() {
  const router = useRouter();
  const pathname = usePathname();
  const c = useThemeColors();

  if (pathname === "/" || pathname === "/sign-in") return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back to previous screen"
      onPress={() => {
        impact();
        sound.tap();
        if (router.canGoBack()) router.back();
        else router.replace("/");
      }}
      style={{ borderColor: c.goldDeep }}
      className="ml-1 min-h-[34px] items-center justify-center rounded-control border bg-secondary/90 px-item py-[4px] active:opacity-75"
    >
      <RNText maxFontSizeMultiplier={1.1} style={{ fontFamily: font.displayBold, fontSize: 13, letterSpacing: 0.6 }} className="text-primary">
        Back
      </RNText>
    </Pressable>
  );
}
