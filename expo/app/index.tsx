import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Coins } from "@/components/game/Coins";
import { SegmentedControl, Stepper, useNow } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, getMe, joinCity, listCities, updateMe, type GetMeOutput } from "@/lib/api.gen";
import { CITIES, seatCost } from "@/lib/game/cities";
import { createMatch, type Difficulty } from "@/lib/game/match";
import { MAIN_ROUNDS, type Ruleset } from "@/lib/game/rules";
import { impact, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { isBackendAvailable } from "@/lib/lovable-api";
import { nameProblem } from "@/lib/name";
import { readyCount } from "@/lib/rewards";
import {
  BOT_NAMES,
  BOT_STACK,
  getState,
  practiceMode,
  saveMatch,
  update,
  useStore,
} from "@/lib/store";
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

export default function Tables() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const s = useStore();
  const now = useNow("minute").getTime();

  const mode = practiceMode(s.ruleset);
  const open = s.match && s.match.phase !== "over" ? s.match : null;
  const canSit = s.green >= mode.ante;
  const ready = readyCount(s.rewards, now);

  const sit = () => {
    if (!open) {
      if (!canSit || !s.loaded) return;
      const players = [
        { name: s.profile.name || "You", isBot: false, stack: s.green },
        ...BOT_NAMES.slice(0, s.seats - 1).map((name) => ({ name, isBot: true, stack: BOT_STACK })),
      ];
      saveMatch(createMatch(mode, s.difficulty, players, Math.random));
    }
    impact();
    router.push("/table");
  };

  const { session } = useSession();
  const [me, setMe] = useState<GetMeOutput | null>(null);
  const [seated, setSeated] = useState<Record<string, number>>({});
  const [onlineFailed, setOnlineFailed] = useState(false);
  const [joining, setJoining] = useState<string | null>(null);
  const signedIn = !!session;
  const backend = isBackendAvailable();

  const loadOnline = useCallback(async () => {
    if (!signedIn || !backend) {
      setMe(null);
      return;
    }
    try {
      const [mine, list] = await Promise.all([getMe(), listCities()]);
      setMe(mine);
      setSeated(Object.fromEntries(list.cities.map((city) => [city.id, city.players])));
      setOnlineFailed(false);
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
      setOnlineFailed(true);
    }
  }, [signedIn, backend]);

  // Coins and seats change at the tables, so read them again whenever this screen comes back.
  useFocusEffect(
    useCallback(() => {
      loadOnline();
    }, [loadOnline]),
  );

  const sitOnline = async (cityId: string) => {
    if (joining) return;
    if (!signedIn) {
      router.push("/sign-in");
      return;
    }
    setJoining(cityId);
    try {
      const { tableId } = await joinCity({ city: cityId });
      impact();
      router.push({ pathname: "/online", params: { id: tableId } });
    } catch (e) {
      toast.show({
        message: e instanceof ApiError && e.status === 409 ? "You do not have enough online coins for a seat there." : "Could not reach the tables. Try again.",
      });
    } finally {
      setJoining(null);
    }
  };

  const leave = () => {
    const kept = s.match;
    update({ match: null });
    toast.show({ message: "Left the table", action: { label: "Undo", onPress: () => update({ match: kept }) } });
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space.group }}>
        <View style={{ height: insets.top + 372 }}>
          <Image
            source={require("../assets/pot.jpg")}
            style={{ position: "absolute", left: 0, right: 0, top: insets.top + 40, height: 332 }}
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
            <Coins amount={s.green} size={22} />
          </View>
          <View style={[StyleSheet.absoluteFill, { justifyContent: "flex-end" }]} pointerEvents="none">
            <View style={readable} className="px-margin">
              <RNText
                style={{ fontFamily: font.display, fontSize: 56, lineHeight: 62, letterSpacing: -0.5 }}
                className="text-foreground"
              >
                PRACTICE VAULT
              </RNText>
              <Text className="text-[17px] text-muted-foreground">
                {open
                  ? open.phase === "r6pick"
                    ? `Your showdown is waiting, ${open.pot + open.sidePot} in the pot`
                    : `Your seat is held: round ${Math.max(1, open.round)} of ${MAIN_ROUNDS}, ${open.pot} in the pot`
                  : `Ante ${mode.ante} Green Coins, pot cap ${mode.potCap.toLocaleString()}`}
              </Text>
            </View>
          </View>
        </View>

        <View style={readable} className="px-margin">
          {open ? undefined : (
            <View className="mt-inset gap-item">
              <SegmentedControl<Ruleset>
                options={[
                  { label: "All conditions", value: "all" },
                  { label: "Classic", value: "classic" },
                ]}
                value={s.ruleset}
                onChange={(ruleset) => (tick(), update({ ruleset }))}
              />
              <SegmentedControl<Difficulty>
                options={[
                  { label: "Easy", value: "easy" },
                  { label: "Medium", value: "medium" },
                  { label: "Hard", value: "hard" },
                ]}
                value={s.difficulty}
                onChange={(difficulty) => (tick(), update({ difficulty }))}
              />
              <Stepper
                label="Seats"
                detail={s.seats === 2 ? "You and 1 opponent" : `You and ${s.seats - 1} opponents`}
                value={s.seats}
                min={2}
                max={10}
                onChange={(seats) => update({ seats })}
              />
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !open && !canSit }}
            onPress={sit}
            className={`mt-inset min-h-[56px] flex-row items-center justify-center rounded-control bg-primary active:opacity-80 ${!open && !canSit ? "opacity-40" : ""}`}
          >
            <RNText style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 1 }} className="text-primary-foreground">
              {open ? "BACK TO THE TABLE" : `TAKE A SEAT · ${mode.ante}`}
            </RNText>
          </Pressable>
          {open ? (
            <Pressable accessibilityRole="button" onPress={leave} className="min-h-[44px] items-center justify-center active:opacity-60">
              <Text className="text-[15px] text-muted-foreground">Leave this table</Text>
            </Pressable>
          ) : canSit ? undefined : (
            <Text className="mt-stack text-[15px] text-muted-foreground">
              A seat costs {mode.ante}. Your rewards below will get you back in.
            </Text>
          )}

          <View className="mt-group">
            {(
              [
                ["Rewards", ready > 0 ? `${ready} ready to claim` : "Hourly coins, chest, streak and spins", "/rewards"],
                ["How payouts work", "", "/rules"],
                ["Ask about the rules", "Any rule explained with an example", "/ask"],
                [s.profile.name || "Your profile", "Name, seat colour and settings", "/profile"],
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

          <View className="mt-group flex-row items-center justify-between">
            <Text className="text-[22px] font-bold">City tables</Text>
            {me ? <Coins amount={me.coins} size={17} /> : undefined}
          </View>
          <Text className="mt-inline text-[15px] text-muted-foreground">
            {!backend
              ? "City tables are not available here."
              : !signedIn
                ? "Real players only. Sign in to take a seat."
                : onlineFailed
                  ? "The city tables could not be reached."
                  : me?.tableId
                    ? "You have a seat waiting for you."
                    : "Real players only. A match starts when two are seated."}
          </Text>
          {backend && signedIn && onlineFailed ? (
            <Pressable accessibilityRole="button" onPress={loadOnline} className="min-h-[44px] justify-center active:opacity-60">
              <Text className="text-[15px] font-semibold text-primary">Try again</Text>
            </Pressable>
          ) : undefined}
          {me?.tableId ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: "/online", params: { id: me.tableId ?? "" } })}
              className="mt-item min-h-[52px] items-center justify-center rounded-control bg-primary/15 active:opacity-80"
            >
              <Text className="text-[17px] font-semibold text-primary">Back to your city table</Text>
            </Pressable>
          ) : undefined}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mt-item"
          contentContainerStyle={{ paddingHorizontal: space.margin, gap: space.item }}
        >
          {CITIES.map((city) => {
            const short = !!me && me.coins < seatCost(city);
            const count = seated[city.id] ?? 0;
            return (
              <Pressable
                key={city.id}
                accessibilityRole="button"
                accessibilityLabel={`${city.name}, ${city.kind}, ante ${city.ante}`}
                accessibilityState={{ disabled: !backend || short, busy: joining === city.id }}
                disabled={!backend || short || joining !== null}
                onPress={() => sitOnline(city.id)}
                className={`w-[168px] rounded-card bg-card p-inset active:opacity-80 ${!backend || short ? "opacity-50" : ""}`}
              >
                <RNText style={{ fontFamily: font.display, fontSize: 28, lineHeight: 34 }} className="text-foreground">
                  {city.name.toUpperCase()}
                </RNText>
                <Text className="text-[13px] text-muted-foreground">{city.kind}</Text>
                <Text className="mt-item text-[15px]">Ante {city.ante}</Text>
                <Text className="text-[13px] text-muted-foreground">Pot cap {city.potCap.toLocaleString()}</Text>
                <Text className={`mt-item text-[13px] ${count > 0 ? "text-primary" : "text-muted-foreground"}`}>
                  {joining === city.id
                    ? "Taking a seat"
                    : short
                      ? `Needs ${seatCost(city)} coins`
                      : !signedIn
                        ? "Sign in to sit"
                        : count === 0
                          ? "Nobody seated yet"
                          : count === 1
                            ? "1 player seated"
                            : `${count} players seated`}
                </Text>
              </Pressable>
            );
          })}
          <View className="w-[168px] rounded-card bg-card p-inset opacity-50">
            <RNText style={{ fontFamily: font.display, fontSize: 28, lineHeight: 34 }} className="text-foreground">
              CHENNAI
            </RNText>
            <Text className="text-[13px] text-muted-foreground">Friends, by invite</Text>
            <Text className="mt-item text-[15px]">Host sets the ante</Text>
            <Text className="text-[13px] text-muted-foreground">2 to 10 seats</Text>
            <Text className="mt-item text-[13px] text-muted-foreground">Not open yet</Text>
          </View>
        </ScrollView>
      </ScrollView>
    </View>
  );
}
