import { Redirect, Stack, useRouter } from "expo-router";
import { type SFSymbol, SymbolView } from "expo-symbols";
import { Pressable, ScrollView, Text as RNText, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { impact } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { sound } from "@/lib/sound";
import { update } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, space, useThemeColors } from "@/lib/theme";

const MODES: { id: "ai" | "online" | "custom"; title: string; detail: string; icon: SFSymbol; href: "/custom" | { pathname: "/cities"; params: { mode: "ai" | "online" } } }[] = [
  { id: "ai", title: "PLAY WITH AI", detail: "Computer opponents at a city table", icon: "gamecontroller.fill", href: { pathname: "/cities", params: { mode: "ai" } } },
  { id: "online", title: "ONLINE", detail: "Real players at a city table", icon: "globe", href: { pathname: "/cities", params: { mode: "online" } } },
  { id: "custom", title: "FRIENDS", detail: "Your own table: pick the rules, share a code", icon: "person.3.fill", href: "/custom" },
];

/** After Play: which kind of table. */
export default function Play() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const router = useRouter();
  const { session, loading } = useSession();

  if (!loading && !session) return <Redirect href="/sign-in" />;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Play", headerBackTitle: "Lobby" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          readable,
          { paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingTop: space.inset, paddingBottom: insets.bottom + space.group, gap: space.item },
        ]}
      >
        <Text className="text-[17px] text-muted-foreground">Choose how you want to play.</Text>
        {MODES.map((mode, i) => (
          <Animated.View key={mode.id} entering={FadeInDown.delay(i * 70).duration(260)}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${mode.title}. ${mode.detail}`}
              onPress={() => (impact(), sound.tap(), update({ lastMode: mode.id }), router.push(mode.href))}
              className={`min-h-[104px] flex-row items-center gap-inset rounded-card p-inset active:opacity-80 ${i === 0 ? "bg-primary" : "bg-card"}`}
            >
              <View className={`h-[56px] w-[56px] items-center justify-center rounded-full ${i === 0 ? "bg-primary-foreground/15" : "bg-secondary"}`}>
                <SymbolView {...symbolProps(mode.icon)} size={28} tintColor={i === 0 ? c.primaryForeground : c.primary} />
              </View>
              <View className="flex-1">
                <RNText style={{ fontFamily: font.display, fontSize: 30, lineHeight: 36, letterSpacing: 0.5 }} className={i === 0 ? "text-primary-foreground" : "text-foreground"}>
                  {mode.title}
                </RNText>
                <Text className={`text-[15px] ${i === 0 ? "text-primary-foreground" : "text-muted-foreground"}`}>{mode.detail}</Text>
              </View>
              <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={i === 0 ? c.primaryForeground : c.mutedForeground} />
            </Pressable>
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );
}
