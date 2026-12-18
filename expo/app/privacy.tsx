import { Stack } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

const SECTIONS = [
  [
    "Practice play",
    "Practice matches, your practice coins, rewards and settings are kept on this phone only. Nothing is sent anywhere.",
  ],
  [
    "City tables",
    "To play online you sign in. We keep your email address (or your Google account's email), your display name and seat colour, your online coin balance, and the matches you sat in.",
  ],
  [
    "What other players see",
    "Players at your table see your display name, your coins at the table and the moves you make. They never see your email.",
  ],
  [
    "Coins",
    "Coins are for play only. They cannot be bought, cashed out or exchanged for anything.",
  ],
  [
    "Deleting your account",
    "Profile, then Delete account removes your sign-in, your profile and your online coins straight away.",
  ],
] as const;

export default function Privacy() {
  const insets = useSafeAreaInsets();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: "Privacy" }} />
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.group }]}
      >
        {SECTIONS.map(([title, body]) => (
          <View key={title} className="mt-group gap-stack">
            <Text className="text-[17px] font-semibold">{title}</Text>
            <Text className="text-[15px] text-muted-foreground">{body}</Text>
          </View>
        ))}
      </ScrollView>
    </>
  );
}
