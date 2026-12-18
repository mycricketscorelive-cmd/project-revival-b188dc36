import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { type SFSymbol, SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Text as RNText, useWindowDimensions, View } from "react-native";
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/game/Avatar";
import { useBeat } from "@/components/game/Bulbs";
import { Coins } from "@/components/game/Coins";
import { useNow } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { getMe, updateMe, type GetMeOutput } from "@/lib/api.gen";
import { impact } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { isBackendAvailable } from "@/lib/lovable-api";
import { nameProblem } from "@/lib/name";
import { earnedBadges, BADGES, levelFor, rankFor } from "@/lib/progress";
import { readyCount, spinsLeft } from "@/lib/rewards";
import { sound } from "@/lib/sound";
import { getState, update, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, space, useThemeColors } from "@/lib/theme";

function Shortcut({ icon, label, note, lit, onPress }: { icon: SFSymbol; label: string; note: string; lit?: boolean; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${note}`}
      onPress={onPress}
      className="min-h-[92px] flex-1 items-center justify-center gap-inline rounded-card bg-card px-stack py-item active:opacity-70"
    >
      <SymbolView {...symbolProps(icon)} size={26} tintColor={lit ? c.primary : c.foreground} />
      <Text className="text-[15px] font-semibold">{label}</Text>
      <Text numberOfLines={1} className={`text-[12px] ${lit ? "text-primary" : "text-muted-foreground"}`}>
        {note}
      </Text>
    </Pressable>
  );
}

/** The lobby: who you are, one way in to play, and the wheel, rewards and badges underneath. */
export default function Lobby() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const router = useRouter();
  const win = useWindowDimensions();
  const s = useStore();
  const now = useNow("minute").getTime();
  const beat = useBeat(600);
  const { session, loading } = useSession();
  const [me, setMe] = useState<GetMeOutput | null>(null);
  const [unreachable, setUnreachable] = useState(false);
  const signedIn = !!session;
  const backend = isBackendAvailable();
  const signUpName: unknown = session?.user.user_metadata?.["name"];

  const loadOnline = useCallback(async () => {
    if (!signedIn || !backend) {
      setMe(null);
      return;
    }
    try {
      let mine = await getMe();
      // A new account takes the display name chosen when it was created.
      if (mine.name === "" && typeof signUpName === "string" && nameProblem(signUpName) === null) {
        mine = { ...mine, ...(await updateMe({ name: signUpName.trim() })) };
      }
      setMe(mine);
      setUnreachable(false);
      const local = getState().profile;
      // A phone that has just been signed in to has no name yet: it takes the account's name and seat colour.
      // The character and the picture always come from the account, so every phone shows the same face.
      const fresh = local.name === "" && mine.name !== "";
      const next = {
        name: fresh ? mine.name : local.name,
        avatar: fresh ? mine.avatar : local.avatar,
        look: mine.look ?? local.look ?? null,
        photoUrl: mine.photoUrl ?? null,
      };
      if (JSON.stringify(next) !== JSON.stringify({ look: null, photoUrl: null, ...local })) update({ profile: next });
    } catch {
      setUnreachable(true);
      // The table screens report a server that cannot be reached; the lobby stays usable.
    }
  }, [signedIn, backend, signUpName]);

  // Coins and seats change at the tables, so read them again whenever this screen comes back.
  useFocusEffect(
    useCallback(() => {
      if (s.loaded) loadOnline();
    }, [loadOnline, s.loaded]),
  );

  // A glow breathes behind the Play button, so the eye lands on it first; the button itself stays still under the thumb.
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(withTiming(1.06, { duration: 900, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) })),
      -1,
    );
  }, [pulse]);
  const breathing = useAnimatedStyle(() => ({
    position: "absolute" as const,
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 28,
    backgroundColor: c.primary,
    opacity: 0.55 - (pulse.value - 1) * 6,
    transform: [{ scaleX: pulse.value }, { scaleY: 1 + (pulse.value - 1) * 3 }],
  }));

  // A band of light crosses the Play button every few seconds, like a polished brass plate catching the lamps.
  const sweep = useSharedValue(0);
  useEffect(() => {
    sweep.value = withRepeat(withSequence(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 2200 }), withTiming(0, { duration: 0 })), -1);
  }, [sweep]);
  const sheen = useAnimatedStyle(() => ({
    position: "absolute" as const,
    top: -20,
    bottom: -20,
    width: 46,
    left: 0,
    backgroundColor: c.spot,
    opacity: 0.45,
    transform: [{ translateX: -80 + sweep.value * (win.width + 120) }, { rotate: "18deg" }],
  }));

  if (loading) return <View className="flex-1 bg-background" />;
  if (!session) return <Redirect href="/sign-in" />;

  const name = s.profile.name || me?.name || "Player";
  const lv = levelFor(s.stats.xp);
  const ready = readyCount(s.rewards, now);
  const spins = spinsLeft(s.rewards, now);
  const badges = earnedBadges(s.stats).length;
  const open = s.match && s.match.phase !== "over";
  const wide = win.width > win.height;

  const go = (href: "/play" | "/spin" | "/rewards" | "/awards" | "/settings" | "/profile" | "/table") => {
    impact();
    sound.tap();
    router.push(href);
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + space.stack,
          paddingBottom: insets.bottom + space.inset,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
      >
        <View style={readable} className="px-margin">
          <View className="flex-row items-center gap-item">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Your profile: ${name}, level ${lv.level}`}
              onPress={() => go("/profile")}
              className="min-h-[56px] flex-1 flex-row items-center gap-item active:opacity-70"
            >
              <Avatar name={name} look={s.profile.look} photo={s.profile.photoUrl} hue={s.profile.avatar} size={60} level={lv.level} />
              <View className="flex-1">
                <Text numberOfLines={1} className="text-[17px] font-semibold">
                  {name}
                </Text>
                <Text className="text-[13px] text-muted-foreground">
                  {rankFor(lv.level)} · Level {lv.level}
                </Text>
                <View className="mt-inline h-[5px] overflow-hidden rounded-full bg-secondary">
                  <View style={{ width: `${Math.round((lv.into / lv.need) * 100)}%` }} className="h-[5px] rounded-full bg-primary" />
                </View>
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Settings"
              onPress={() => go("/settings")}
              className="h-[48px] w-[48px] items-center justify-center rounded-full bg-card active:opacity-70"
            >
              <SymbolView {...symbolProps("gearshape.fill")} size={24} tintColor={c.foreground} />
            </Pressable>
          </View>

          <View className="mt-item flex-row gap-stack">
            <View className="min-h-[44px] flex-1 flex-row items-center justify-between rounded-control bg-card px-item">
              <Text className="text-[13px] text-muted-foreground">Practice</Text>
              <Coins amount={s.green} size={17} />
            </View>
            <View className="min-h-[44px] flex-1 flex-row items-center justify-between rounded-control bg-card px-item">
              <Text className="text-[13px] text-muted-foreground">Online</Text>
              {me ? (
                <Coins amount={me.coins} size={17} kind="real" />
              ) : unreachable || !backend ? (
                <Text className="text-[13px] text-muted-foreground">Not reachable</Text>
              ) : (
                <View className="h-[17px] w-[56px] rounded-control bg-muted" />
              )}
            </View>
          </View>

          <View className={wide ? "mt-inset flex-row items-center gap-group" : ""}>
            <View style={{ height: wide ? 170 : Math.max(250, win.height - 560) }} className={wide ? "flex-1 justify-center" : "mt-inset justify-end"}>
              <Image
                source={require("../assets/casino.jpg")}
                style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 20 }}
                contentFit="cover"
                contentPosition="center"
                transition={200}
                accessibilityLabel="A card table with cards, chips and gold coins in a casino hall under chandeliers"
              />
              <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 20, borderWidth: 2, borderColor: c.primary }} />
              {/* A row of marquee bulbs along the top of the hall. */}
              <View pointerEvents="none" accessible={false} style={{ position: "absolute", left: 14, right: 14, top: 10 }} className="flex-row justify-between">
                {Array.from({ length: 15 }, (_, i) => (
                  <View
                    key={i}
                    style={{ width: 7, height: 7, borderRadius: 7, backgroundColor: (i + beat) % 2 === 0 ? c.goldLight : c.goldDeep, opacity: (i + beat) % 2 === 0 ? 1 : 0.6 }}
                  />
                ))}
              </View>
              <LinearGradient
                colors={[`${c.background}00`, c.background]}
                style={{ position: "absolute", left: 2, right: 2, bottom: 2, height: wide ? 110 : 140, borderBottomLeftRadius: 18, borderBottomRightRadius: 18 }}
              />
              <Animated.View entering={FadeInDown.duration(380)} style={{ alignItems: "center" }}>
                <RNText style={{ fontFamily: font.display, fontSize: 64, lineHeight: 70, letterSpacing: 2, color: c.goldLight }}>
                  VAULT 40
                </RNText>
              </Animated.View>
            </View>

            <View className={wide ? "flex-1 gap-stack" : "mt-inset gap-stack"}>
              <View>
                <Animated.View pointerEvents="none" style={breathing} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Play"
                  onPress={() => go("/play")}
                  className="min-h-[84px] items-center justify-center overflow-hidden rounded-hero border-2 border-foreground bg-primary active:opacity-80"
                >
                  <LinearGradient colors={[c.goldLight, c.primary, c.goldDeep]} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
                  <Animated.View pointerEvents="none" style={sheen} />
                  <RNText style={{ fontFamily: font.display, fontSize: 44, lineHeight: 50, letterSpacing: 4 }} className="text-primary-foreground">
                    PLAY
                  </RNText>
                </Pressable>
              </View>
              {open ? (
                <Pressable accessibilityRole="button" onPress={() => go("/table")} className="min-h-[44px] items-center justify-center active:opacity-60">
                  <Text className="text-[15px] font-semibold text-primary">Your seat is held. Back to the table</Text>
                </Pressable>
              ) : me?.tableId ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => (impact(), router.push({ pathname: "/online", params: { id: me.tableId ?? "" } }))}
                  className="min-h-[44px] items-center justify-center active:opacity-60"
                >
                  <Text className="text-[15px] font-semibold text-primary">Your online seat is waiting. Back to the table</Text>
                </Pressable>
              ) : undefined}
            </View>
          </View>

          <View className="mt-inset flex-row gap-stack">
            <Shortcut icon="dice.fill" label="Spin" note={spins > 0 ? (spins === 1 ? "1 spin ready" : `${spins} spins ready`) : "Back tomorrow"} lit={spins > 0} onPress={() => go("/spin")} />
            <Shortcut icon="gift.fill" label="Rewards" note={ready > 0 ? `${ready} to claim` : "Hourly and daily"} lit={ready > 0} onPress={() => go("/rewards")} />
            <Shortcut icon="trophy.fill" label="Badges" note={`${badges} of ${BADGES.length}`} onPress={() => go("/awards")} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
