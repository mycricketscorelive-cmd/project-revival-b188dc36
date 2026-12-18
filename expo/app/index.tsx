import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Coins } from "@/components/game/Coins";
import { useNow } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { getMe, updateMe, type GetMeOutput } from "@/lib/api.gen";
import { MAIN_ROUNDS } from "@/lib/game/rules";
import { impact } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { isBackendAvailable } from "@/lib/lovable-api";
import { nameProblem } from "@/lib/name";
import { readyCount } from "@/lib/rewards";
import { getState, update, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, space, useThemeColors } from "@/lib/theme";

function when(at: number, now: number) {
  const mins = Math.max(0, Math.round((now - at) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} hr ago`;
  return `${Math.round(mins / 1440)} d ago`;
}

/** The lobby: the first screen after sign-in, where the player picks a mode. */
export default function Lobby() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const router = useRouter();
  const s = useStore();
  const now = useNow("minute").getTime();
  const { session, loading } = useSession();
  const [me, setMe] = useState<GetMeOutput | null>(null);
  const signedIn = !!session;
  const backend = isBackendAvailable();

  const open = s.match && s.match.phase !== "over" ? s.match : null;
  const ready = readyCount(s.rewards, now);

  const loadOnline = useCallback(async () => {
    if (!signedIn || !backend) {
      setMe(null);
      return;
    }
    try {
      const mine = await getMe();
      setMe(mine);
      // A new account takes the name and seat colour already chosen on this phone.
      const local = getState().profile;
      // A seat colour the account already has (restored from an earlier home of the game) is never replaced.
      if (mine.name === "" && local.name !== "" && nameProblem(local.name) === null) {
        const saved = await updateMe({ name: local.name, ...(mine.avatar === 0 ? { avatar: local.avatar } : {}) });
        setMe({ ...mine, ...saved });
      } else if (mine.name !== "" && local.name === "") {
        // A phone with no name yet takes the account's name and seat colour, so the profile screen shows them.
        update({ profile: { name: mine.name, avatar: mine.avatar } });
      }
    } catch {
      // The city tables screen reports a server that cannot be reached; the lobby stays usable.
    }
  }, [signedIn, backend]);

  // Coins and seats change at the tables, so read them again whenever this screen comes back.
  useFocusEffect(
    useCallback(() => {
      loadOnline();
    }, [loadOnline]),
  );

  if (loading) return <View className="flex-1 bg-background" />;
  if (!session) return <Redirect href="/sign-in" />;

  const go = (href: "/practice" | "/cities") => {
    impact();
    router.push(href);
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space.group }}>
        <View style={{ height: insets.top + 300 }}>
          <Image
            source={require("../assets/pot.jpg")}
            style={{ position: "absolute", left: 0, right: 0, top: insets.top + 40, height: 260 }}
            contentFit="cover"
            contentPosition="top"
            transition={200}
            accessibilityLabel="A brass pot of coins and ivory tiles on green baize"
          />
          <LinearGradient
            colors={[c.background, `${c.background}00`]}
            style={{ position: "absolute", left: 0, right: 0, top: insets.top + 40, height: 56 }}
          />
          <LinearGradient
            colors={[`${c.background}00`, c.background]}
            style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 150 }}
          />
          <View style={[readable, { paddingTop: insets.top + space.stack }]} className="flex-row items-center justify-between px-margin">
            <RNText style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 2 }} className="text-primary">
              VAULT 40
            </RNText>
            <Text className="text-[15px] text-muted-foreground">{s.profile.name || me?.name || ""}</Text>
          </View>
          <View style={[StyleSheet.absoluteFill, { justifyContent: "flex-end" }]} pointerEvents="none">
            <View style={readable} className="px-margin">
              <RNText
                style={{ fontFamily: font.display, fontSize: 56, lineHeight: 62, letterSpacing: -0.5 }}
                className="text-foreground"
              >
                LOBBY
              </RNText>
              <Text className="text-[17px] text-muted-foreground">Choose how you want to play.</Text>
            </View>
          </View>
        </View>

        <View style={readable} className="gap-item px-margin pt-inset">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Play with AI"
            onPress={() => go("/practice")}
            className="flex-row items-center gap-item rounded-card bg-primary p-inset active:opacity-80"
          >
            <View className="flex-1">
              <RNText style={{ fontFamily: font.display, fontSize: 28, lineHeight: 34, letterSpacing: 0.5 }} className="text-primary-foreground">
                PLAY WITH AI
              </RNText>
              <Text className="text-[15px] text-primary-foreground">
                {open
                  ? open.phase === "r6pick"
                    ? "Your showdown is waiting"
                    : `Your seat is held, round ${Math.max(1, open.round)} of ${MAIN_ROUNDS}`
                  : "Computer opponents, easy to hard"}
              </Text>
            </View>
            <Coins amount={s.green} size={17} className="text-primary-foreground" />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="City tables"
            onPress={() => go("/cities")}
            className="flex-row items-center gap-item rounded-card bg-card p-inset active:opacity-80"
          >
            <View className="flex-1">
              <RNText style={{ fontFamily: font.display, fontSize: 28, lineHeight: 34, letterSpacing: 0.5 }} className="text-foreground">
                CITY TABLES
              </RNText>
              <Text className="text-[15px] text-muted-foreground">
                {me?.tableId ? "You have a seat waiting" : "Real players in Hyderabad, Mumbai and Delhi"}
              </Text>
            </View>
            {me ? <Coins amount={me.coins} size={17} /> : undefined}
          </Pressable>
        </View>

        <View style={readable} className="px-margin">
          <View className="mt-group">
            {(
              [
                ["Rewards", ready > 0 ? `${ready} ready to claim` : "Hourly coins, chest, streak and spins", "/rewards"],
                ["How payouts work", "", "/rules"],
                ["Ask about the rules", "Any rule explained with an example", "/ask"],
                ["Your profile", "Name, seat colour and sign out", "/profile"],
              ] as const
            ).map(([label, detail, href], i) => (
              <Pressable
                key={href}
                accessibilityRole="button"
                onPress={() => router.push(href)}
                className={`min-h-[60px] flex-row items-center gap-item active:opacity-60 ${i > 0 ? "border-t-hairline border-border" : ""}`}
              >
                <View className="flex-1">
                  <Text className="text-[17px] font-semibold">{label}</Text>
                  {detail ? (
                    <Text className={`text-[15px] ${href === "/rewards" && ready > 0 ? "text-primary" : "text-muted-foreground"}`}>{detail}</Text>
                  ) : undefined}
                </View>
                <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
              </Pressable>
            ))}
          </View>

          <Text className="mt-group text-[22px] font-bold">Last matches</Text>
          {s.history.length === 0 ? (
            <Text className="mt-item text-[15px] text-muted-foreground">
              Each match you finish is kept here with what you won or lost.
            </Text>
          ) : (
            <View className="mt-stack">
              {s.history.slice(0, 5).map((h, i) => (
                <View key={h.at} className={`min-h-[60px] flex-row items-center gap-item ${i > 0 ? "border-t-hairline border-border" : ""}`}>
                  <View className="flex-1">
                    <Text className="text-[17px]">{h.table}</Text>
                    <Text className="text-[13px] text-muted-foreground">{when(h.at, now)}</Text>
                  </View>
                  <Coins amount={h.net} signed size={22} className={h.net > 0 ? "text-primary" : h.net < 0 ? "text-destructive" : ""} />
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
