import { Redirect, Stack, useRouter } from "expo-router";
import { type SFSymbol, SymbolView } from "expo-symbols";
import { Pressable, ScrollView, Text as RNText, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LobbyBackdrop } from "@/components/game/LobbyBackdrop";
import { DropdownSelect } from "@/components/ui/DropdownSelect";
import { Text } from "@/components/ui/Text";
import { saveProfilePreferences } from "@/lib/community";
import { impact, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { COUNTRIES, countryLabel, languageLabel, LANGUAGES } from "@/lib/preferences";
import { sound } from "@/lib/sound";
import { update, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const MODES: {
  id: "ai" | "online" | "custom";
  title: string;
  detail: string;
  icon: SFSymbol;
  href: "/custom" | { pathname: "/cities"; params: { mode: "ai" | "online" } };
}[] = [
  {
    id: "ai",
    title: "PLAY WITH AI",
    detail: "Practice against AI opponents at a city table",
    icon: "gamecontroller.fill",
    href: { pathname: "/cities", params: { mode: "ai" } },
  },
  {
    id: "online",
    title: "ONLINE",
    detail: "Matchmake with live players by region & language",
    icon: "globe",
    href: { pathname: "/cities", params: { mode: "online" } },
  },
  {
    id: "custom",
    title: "CUSTOM",
    detail: "Custom room: set rules, seats & share an entry code",
    icon: "slider.horizontal.3",
    href: "/custom",
  },
];

/** PUBG-style Mode Selection & Matchmaking Preferences (AI, Online, or Custom Room). */
export default function Play() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const router = useRouter();
  const s = useStore();
  const { session, loading } = useSession();

  if (!loading && !session) return <Redirect href="/sign-in" />;

  return (
    <View className="flex-1 bg-background">
      <LobbyBackdrop dim />
      <Stack.Screen options={{ headerShown: true, title: "Select Mode", headerBackTitle: "Lobby" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          readable,
          {
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
            paddingTop: space.inset,
            paddingBottom: insets.bottom + space.group,
            gap: space.item,
          },
        ]}
      >
        {/* PUBG-Style Matchmaking Settings: Language, Region, Team Size */}
        <View style={{ borderColor: c.goldDeep }} className="gap-stack rounded-card border bg-card/90 p-item">
          <View className="flex-row items-center justify-between">
            <RNText style={{ fontFamily: font.displayBold, fontSize: 16, letterSpacing: 0.8 }} className="text-primary">
              MATCHMAKING PREFERENCES
            </RNText>
            <Text className="text-[12px] text-muted-foreground">
              {languageLabel(s.matchLanguage)} · {countryLabel(s.country)} · {s.seats}-Player
            </Text>
          </View>

          <View className="flex-row gap-stack">
            <View className="flex-1">
              <DropdownSelect
                label="Match Language"
                value={s.matchLanguage}
                options={LANGUAGES.map((l) => ({ value: l.code, label: l.label, sublabel: l.native }))}
                onChange={(code) => saveProfilePreferences({ matchLanguage: code }).catch(() => {})}
              />
            </View>
            <View className="flex-1">
              <DropdownSelect
                label="Server Region"
                value={s.country}
                options={COUNTRIES.map((r) => ({ value: r.code, label: r.label, sublabel: r.code }))}
                onChange={(code) => saveProfilePreferences({ country: code }).catch(() => {})}
              />
            </View>
          </View>

          <Text className="mt-inline text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">Squad / Table Size</Text>
          <View className="flex-row gap-stack">
            {(
              [
                [2, "Duo · 2P"],
                [3, "Trio · 3P"],
                [4, "Squad · 4P"],
              ] as const
            ).map(([count, label]) => {
              const active = s.seats === count;
              return (
                <Pressable
                  key={count}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  onPress={() => (tick(), update({ seats: count }))}
                  className={cn("min-h-[38px] flex-1 items-center justify-center rounded-control", active ? "bg-primary" : "bg-secondary")}
                >
                  <Text className={cn("text-[13px] font-semibold", active ? "text-primary-foreground" : "text-foreground")}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Text className="text-[15px] text-muted-foreground">Select a match mode.</Text>
        {MODES.map((mode, i) => (
          <Animated.View key={mode.id} entering={FadeInDown.delay(i * 60).duration(240)}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${mode.title}. ${mode.detail}`}
              onPress={() => (impact(), sound.tap(), update({ lastMode: mode.id }), router.push(mode.href))}
              style={{ borderColor: i === 0 ? c.goldLight : c.border }}
              className={`min-h-[96px] flex-row items-center gap-inset rounded-card border p-inset active:opacity-80 ${i === 0 ? "bg-primary" : "bg-card/90"}`}
            >
              <View className={`h-[52px] w-[52px] items-center justify-center rounded-full ${i === 0 ? "bg-primary-foreground/15" : "bg-secondary"}`}>
                <SymbolView {...symbolProps(mode.icon)} size={26} tintColor={i === 0 ? c.primaryForeground : c.primary} />
              </View>
              <View className="flex-1">
                <RNText style={{ fontFamily: font.display, fontSize: 28, lineHeight: 34, letterSpacing: 0.5 }} className={i === 0 ? "text-primary-foreground" : "text-foreground"}>
                  {mode.title}
                </RNText>
                <Text className={`text-[14px] ${i === 0 ? "text-primary-foreground" : "text-muted-foreground"}`}>{mode.detail}</Text>
              </View>
              <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={i === 0 ? c.primaryForeground : c.mutedForeground} />
            </Pressable>
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );
}
