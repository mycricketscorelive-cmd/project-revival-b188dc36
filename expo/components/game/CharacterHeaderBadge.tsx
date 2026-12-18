import { usePathname, useRouter } from "expo-router";
import { Pressable, Text as RNText } from "react-native";

import { Avatar } from "@/components/game/Avatar";
import { levelFor } from "@/lib/progress";
import { useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { font, useThemeColors } from "@/lib/theme";

/**
 * Keeps the player's character/avatar visible in front across sub-screens,
 * linking directly to the character workshop when tapped.
 */
export function CharacterHeaderBadge() {
  const router = useRouter();
  const pathname = usePathname();
  const c = useThemeColors();
  const s = useStore();
  const { session } = useSession();

  if (!session) return null;

  const name = s.profile.name || "Player";
  const lv = levelFor(s.stats.xp).level;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, open character workshop`}
      onPress={() => {
        if (pathname !== "/avatar") router.push("/avatar");
      }}
      style={{ borderColor: c.goldDeep }}
      className="mr-1 flex-row items-center gap-inline rounded-full border bg-background/80 px-[6px] py-[2px] active:opacity-70"
    >
      <Avatar name={name} look={s.profile.look} photo={s.profile.photoUrl} hue={s.profile.avatar} size={24} level={lv} />
      <RNText maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ fontFamily: font.displayBold, fontSize: 12, maxWidth: 80 }} className="text-foreground">
        {name}
      </RNText>
    </Pressable>
  );
}
