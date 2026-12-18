import Constants from "expo-constants";
import { Stack, useRouter } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LobbyBackdrop } from "@/components/game/LobbyBackdrop";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";

const SECTIONS = [
  [
    "Connection & Security",
    "All player sessions, chat channels, clan actions, and table updates are protected over encrypted TLS/HTTPS connections with row-level database access controls.",
  ],
  [
    "Conditions & Fair Play",
    "Vault 40 is an entertainment strategy game. All tile draws are randomized per round with transparent odds and published payout tables. Abusive chat, automated bots, or tampering with sessions is prohibited.",
  ],
  [
    "Virtual Coins Only",
    "Practice Coins and Online Coins are virtual in-game counters only. They have zero cash value, cannot be purchased, traded, withdrawn, or redeemed for real-world currency or prizes.",
  ],
  [
    "Play Responsibly",
    "Play responsibly and take regular breaks. Vault 40 is intended for entertainment by eligible players (18+ where applicable). Manage sound, haptics, and practice resets anytime in Settings.",
  ],
  [
    "Licensing & Trademarks",
    "Vault 40™, its UI design, game assets, and client code are licensed for personal, non-commercial use inside the official app. All third-party SDKs and open-source libraries remain the property of their respective maintainers under MIT / Apache-2.0 licenses.",
  ],
  [
    "Privacy & Your Account Data",
    "We store only your email, display name, player ID, seat color, language/country preferences, clan membership, and match history. Other players never see your email. Delete account in Profile removes your sign-in, profile, and online coins immediately.",
  ],
] as const;

export default function Privacy() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useThemeColors();
  const version = Constants.expoConfig?.version ?? "1.0.0";

  return (
    <View className="flex-1 bg-background">
      <LobbyBackdrop dim />
      <Stack.Screen options={{ headerShown: true, title: "App Info, Terms & Privacy" }} />
      <ScrollView
        className="flex-1 bg-background/90"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.group, gap: space.stack }]}
      >
        <View style={{ borderColor: c.goldDeep }} className="mt-inset rounded-card border bg-card/95 p-item">
          <Text className="text-[15px] font-semibold text-primary">Vault 40™ · Version {version}</Text>
          <Text className="mt-[2px] text-[13px] text-muted-foreground">
            App governance, security status, licensing, trademarks, rules, and responsible play information.
          </Text>
        </View>

        {SECTIONS.map(([title, body]) => (
          <View key={title} className="rounded-card border border-border/70 bg-card/95 p-item">
            <Text className="text-[16px] font-semibold text-foreground">{title}</Text>
            <Text className="mt-[4px] text-[14px] text-muted-foreground">{body}</Text>
          </View>
        ))}

        <View className="mt-stack flex-row flex-wrap gap-stack">
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/rules")}
            className="min-h-[44px] flex-1 items-center justify-center rounded-control bg-secondary px-item active:opacity-80"
          >
            <Text className="text-[14px] font-semibold text-primary">Rules & Payouts</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/ask")}
            className="min-h-[44px] flex-1 items-center justify-center rounded-control bg-secondary px-item active:opacity-80"
          >
            <Text className="text-[14px] font-semibold text-primary">Ask AI</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/settings")}
            className="min-h-[44px] flex-1 items-center justify-center rounded-control bg-secondary px-item active:opacity-80"
          >
            <Text className="text-[14px] font-semibold text-foreground">Settings</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
