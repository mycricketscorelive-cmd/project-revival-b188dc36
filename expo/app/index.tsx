import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { type SFSymbol, SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text as RNText, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/game/Avatar";
import { Coins } from "@/components/game/Coins";
import { useNow } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { getMe, updateMe, type GetMeOutput } from "@/lib/api.gen";
import { figureFor } from "@/lib/figures";
import { impact } from "@/lib/haptics";
import { isBackendAvailable } from "@/lib/lovable-api";
import { nameProblem } from "@/lib/name";
import { useSocialCounts } from "@/lib/presence";
import { showPlayerId } from "@/lib/game/social";
import { earnedBadges, BADGES, levelFor, rankFor } from "@/lib/progress";
import { readyCount, spinsLeft } from "@/lib/rewards";
import { sound } from "@/lib/sound";
import { getState, update, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, useThemeColors } from "@/lib/theme";

type Href = "/friends" | "/play" | "/spin" | "/rewards" | "/awards" | "/settings" | "/profile" | "/table" | "/avatar" | "/custom" | "/rules" | "/ask";

const MODE_NAMES = {
  ai: { title: "PLAY WITH AI", detail: "Computer opponents" },
  online: { title: "ONLINE", detail: "Real players" },
  custom: { title: "FRIENDS", detail: "Your own table" },
} as const;

const TABS: { label: string; href: Href }[] = [
  { label: "AVATAR", href: "/avatar" },
  { label: "FRIENDS", href: "/friends" },
  { label: "RULES", href: "/rules" },
  { label: "ASK", href: "/ask" },
];

/** One of the square buttons down the right edge of the hall. */
function SideButton({ icon, label, note, lit, onPress }: { icon: SFSymbol; label: string; note: string; lit?: boolean; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${note}`}
      onPress={onPress}
      style={{ borderColor: lit ? c.primary : c.goldDeep }}
      className="h-[58px] w-[58px] items-center justify-center rounded-control border bg-background/75 active:opacity-70"
    >
      <SymbolView {...symbolProps(icon)} size={24} tintColor={lit ? c.goldLight : c.foreground} />
      <RNText maxFontSizeMultiplier={1.2} style={{ fontFamily: font.displayBold, fontSize: 12, lineHeight: 15, letterSpacing: 0.5 }} className={lit ? "text-primary" : "text-foreground"}>
        {label}
      </RNText>
      {lit ? <View style={{ position: "absolute", right: -3, top: -3, width: 12, height: 12, borderRadius: 12 }} className="border border-background bg-destructive" /> : undefined}
    </Pressable>
  );
}

/**
 * The lobby is a hall, not a menu: the player's character stands in the middle of the casino floor, Play and the
 * chosen kind of table sit top left, coins and the profile top right, extras down the right edge and along the bottom.
 */
export default function Lobby() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const router = useRouter();
  const win = useWindowDimensions();
  const s = useStore();
  const now = useNow("minute").getTime();
  const { session, loading } = useSession();
  const social = useSocialCounts();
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
      // The character and the pictures always come from the account, so every phone shows the same face.
      const fresh = local.name === "" && mine.name !== "";
      const next = {
        name: fresh ? mine.name : local.name,
        avatar: fresh ? mine.avatar : local.avatar,
        look: mine.look ?? local.look ?? null,
        photoUrl: mine.photoUrl ?? null,
        figureUrl: mine.figureUrl ?? null,
        playerId: mine.playerId ?? local.playerId ?? null,
      };
      if (JSON.stringify(next) !== JSON.stringify({ look: null, photoUrl: null, figureUrl: null, playerId: null, ...local })) update({ profile: next });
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

  // A band of light crosses the Play button every few seconds, like a polished brass plate catching the lamps.
  const sweep = useSharedValue(0);
  useEffect(() => {
    sweep.value = withRepeat(withSequence(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 2400 }), withTiming(0, { duration: 0 })), -1);
  }, [sweep]);
  const sheen = useAnimatedStyle(() => ({
    position: "absolute" as const,
    top: -20,
    bottom: -20,
    width: 34,
    left: 0,
    backgroundColor: c.spot,
    opacity: 0.5,
    transform: [{ translateX: -60 + sweep.value * 320 }, { rotate: "18deg" }],
  }));

  // The character breathes: a slow, small rise and fall, so the hall does not look like a still picture.
  const breath = useSharedValue(0);
  useEffect(() => {
    breath.value = withRepeat(withSequence(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 2200, easing: Easing.inOut(Easing.sin) })), -1);
  }, [breath]);
  const breathing = useAnimatedStyle(() => ({ transform: [{ translateY: -breath.value * 3 }, { scale: 1 + breath.value * 0.008 }] }));

  if (loading) return <View className="flex-1 bg-background" />;
  if (!session) return <Redirect href="/sign-in" />;

  const name = s.profile.name || me?.name || "Player";
  const lv = levelFor(s.stats.xp);
  const ready = readyCount(s.rewards, now);
  const spins = spinsLeft(s.rewards, now);
  const badges = earnedBadges(s.stats).length;
  const open = s.match && s.match.phase !== "over";
  const wide = win.width > win.height;
  const mode = s.lastMode ? MODE_NAMES[s.lastMode] : null;

  const go = (href: Href) => {
    impact();
    sound.tap();
    router.push(href);
  };
  // Play goes straight to the kind of table chosen last; the card under it changes that choice.
  const play = () => {
    impact();
    sound.tap();
    if (s.lastMode === "custom") router.push("/custom");
    else if (s.lastMode) router.push({ pathname: "/cities", params: { mode: s.lastMode } });
    else router.push("/play");
  };

  const barHeight = 52 + insets.bottom;
  const top = insets.top + 8;
  const left = insets.left + 12;
  const right = insets.right + 12;
  const leftWidth = wide ? 200 : 158;
  // The character keeps the 2:3 shape of its artwork and stands on the floor just above the bottom bar.
  const figureHeight = wide ? win.height - barHeight - insets.top - 38 : Math.min(win.height - barHeight - top - 170, (win.width - 40) * 1.5);
  const figureWidth = (figureHeight * 2) / 3;
  const stock = figureFor(s.profile.look, name);
  const settled = !!me || unreachable || !backend;

  return (
    <View className="flex-1 bg-background">
      <Image
        // A new picture for each way of holding the phone; the key makes the swap happen at once on rotation.
        key={wide ? "wide" : "tall"}
        source={wide ? require("../assets/hall-wide.jpg") : require("../assets/hall-tall.jpg")}
        style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}
        contentFit="cover"
        contentPosition={wide ? "center" : "bottom"}
        transition={200}
        accessibilityLabel="A grand casino hall: marble floor, card tables, a roulette wheel and chandeliers"
      />
      <LinearGradient pointerEvents="none" colors={[`${c.shadow}b3`, `${c.shadow}00`]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: top + 150 }} />

      {/* The player's character, standing on the inlay in the floor. Tapping it opens the workshop. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, your character. Change it`}
        onPress={() => go("/avatar")}
        style={{ position: "absolute", bottom: barHeight + 34, left: (win.width - figureWidth) / 2, width: figureWidth, height: figureHeight }}
        className="active:opacity-90"
      >
        <View
          pointerEvents="none"
          style={{ position: "absolute", bottom: -figureWidth * 0.045, left: figureWidth * 0.12, right: figureWidth * 0.12, height: figureWidth * 0.16, borderRadius: figureWidth, backgroundColor: c.shadow, opacity: 0.55 }}
        />
        <Animated.View style={[{ width: figureWidth, height: figureHeight }, breathing]}>
          {/* Until the account has answered, a stand-in is not shown: the player's own character must not be swapped in after it. */}
          {s.profile.figureUrl || settled ? (
            <Image
              source={s.profile.figureUrl ? { uri: s.profile.figureUrl } : stock.source}
              style={{ width: figureWidth, height: figureHeight }}
              contentFit="contain"
              contentPosition="bottom"
              transition={200}
            />
          ) : undefined}
        </Animated.View>
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: -30, alignItems: "center" }}>
          <View style={{ borderColor: c.goldDeep }} className="flex-row items-center gap-stack rounded-control border bg-background/80 px-item py-inline">
            <View className="h-[20px] min-w-[20px] items-center justify-center rounded-full bg-primary px-[5px]">
              <RNText maxFontSizeMultiplier={1.2} style={{ fontFamily: font.displayBold, fontSize: 13, lineHeight: 16 }} className="text-primary-foreground">
                {lv.level}
              </RNText>
            </View>
            <View>
              <RNText maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ fontFamily: font.displayBold, fontSize: 16, lineHeight: 19, maxWidth: 150 }} className="text-foreground">
                {name}
              </RNText>
              <RNText maxFontSizeMultiplier={1.2} style={{ fontSize: 11, lineHeight: 13 }} className="text-primary">
                {rankFor(lv.level)}
                {s.profile.playerId ? ` · ID ${showPlayerId(s.profile.playerId)}` : ""}
              </RNText>
            </View>
          </View>
        </View>
      </Pressable>

      {/* Top left: Play, and under it the kind of table it starts. */}
      <View style={{ position: "absolute", top, left, width: leftWidth }} className="gap-stack">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={mode ? `Play: ${mode.title}` : "Play"}
          onPress={play}
          style={{ borderColor: c.goldLight }}
          className="min-h-[60px] items-center justify-center overflow-hidden rounded-control border-2 bg-primary active:opacity-80"
        >
          <LinearGradient colors={[c.goldLight, c.primary, c.goldDeep]} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
          <Animated.View pointerEvents="none" style={sheen} />
          <RNText maxFontSizeMultiplier={1.2} style={{ fontFamily: font.display, fontSize: 36, lineHeight: 42, letterSpacing: 3 }} className="text-primary-foreground">
            PLAY
          </RNText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={mode ? `Select mode. Now: ${mode.title}, ${mode.detail}` : "Select mode"}
          onPress={() => go("/play")}
          style={{ borderColor: c.primary }}
          className="min-h-[64px] justify-center rounded-control border bg-background/80 px-item py-stack active:opacity-70"
        >
          <RNText maxFontSizeMultiplier={1.2} style={{ fontFamily: font.displayBold, fontSize: 12, lineHeight: 14, letterSpacing: 0.5 }} className="text-primary">
            SELECT MODE ››
          </RNText>
          <RNText maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ fontFamily: font.display, fontSize: 22, lineHeight: 27, letterSpacing: 0.5 }} className="text-foreground">
            {mode ? mode.title : "CHOOSE A MODE"}
          </RNText>
          <RNText maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }} className="text-muted-foreground">
            {mode ? mode.detail : "AI, Online or Friends"}
          </RNText>
        </Pressable>
        {open ? (
          <Pressable accessibilityRole="button" onPress={() => go("/table")} className="min-h-[44px] justify-center rounded-control bg-background/80 px-item active:opacity-60">
            <Text className="text-[13px] font-semibold text-primary">Your seat is held. Back to the table</Text>
          </Pressable>
        ) : me?.tableId ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => (impact(), router.push({ pathname: "/online", params: { id: me.tableId ?? "" } }))}
            className="min-h-[44px] justify-center rounded-control bg-background/80 px-item active:opacity-60"
          >
            <Text className="text-[13px] font-semibold text-primary">Your online seat is waiting. Back to the table</Text>
          </Pressable>
        ) : undefined}
      </View>

      {/* Top right: both kinds of coins and the player's own picture. */}
      <View style={{ position: "absolute", top, right }} className="items-end gap-stack">
        <View className="flex-row items-center gap-stack">
          <View className={wide ? "flex-row gap-stack" : "items-end gap-inline"}>
            <View accessibilityLabel="Practice coins" className="min-h-[26px] flex-row items-center rounded-full bg-background/80 px-stack">
              <Coins amount={s.green} size={15} />
            </View>
            <View accessibilityLabel="Online coins" className="min-h-[26px] flex-row items-center rounded-full bg-background/80 px-stack">
              {me ? (
                <Coins amount={me.coins} size={15} kind="real" />
              ) : unreachable || !backend ? (
                <RNText maxFontSizeMultiplier={1.2} style={{ fontSize: 12 }} className="text-muted-foreground">
                  Online not reachable
                </RNText>
              ) : (
                <View className="h-[14px] w-[48px] rounded-control bg-muted" />
              )}
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Your profile: ${name}, level ${lv.level}`}
            onPress={() => go("/profile")}
            className="h-[58px] w-[58px] items-center justify-center active:opacity-70"
          >
            <Avatar name={name} look={s.profile.look} photo={s.profile.photoUrl} hue={s.profile.avatar} size={54} level={lv.level} />
          </Pressable>
        </View>
        <View className="gap-stack">
          <SideButton icon="dice.fill" label="SPIN" note={spins > 0 ? (spins === 1 ? "1 spin ready" : `${spins} spins ready`) : "Back tomorrow"} lit={spins > 0} onPress={() => go("/spin")} />
          <SideButton icon="gift.fill" label="REWARDS" note={ready > 0 ? `${ready} to claim` : "Hourly and daily"} lit={ready > 0} onPress={() => go("/rewards")} />
          <SideButton icon="trophy.fill" label="BADGES" note={`${badges} of ${BADGES.length}`} onPress={() => go("/awards")} />
        </View>
      </View>

      {/* Along the bottom: the rest of the game, and settings in the corner. */}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: barHeight, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }}>
        <LinearGradient pointerEvents="none" colors={[`${c.shadow}00`, `${c.shadow}e6`]} style={{ position: "absolute", left: 0, right: 0, top: -28, bottom: 0 }} />
        <View style={{ borderTopColor: c.goldDeep, borderTopWidth: 1 }} className="flex-1 flex-row items-center bg-background/70">
          {TABS.map((tab) => (
            <Pressable
              key={tab.label}
              accessibilityRole="button"
              accessibilityLabel={tab.href === "/friends" ? `FRIENDS, ${social.online} online${social.requests > 0 ? `, ${social.requests} waiting for your answer` : ""}` : tab.label}
              onPress={() => go(tab.href)}
              className="min-h-[48px] flex-1 items-center justify-center active:opacity-60"
            >
              <View>
                <RNText maxFontSizeMultiplier={1.2} style={{ fontFamily: font.displayBold, fontSize: wide ? 19 : 17, lineHeight: 22, letterSpacing: 1 }} className="text-foreground">
                  {tab.label}
                </RNText>
                {/* Friends: a red count of requests to answer, otherwise a green count of friends online. */}
                {tab.href === "/friends" && (social.requests > 0 || social.online > 0) ? (
                  <View
                    style={{ position: "absolute", right: -20, top: -8, minWidth: 18, height: 18, borderRadius: 18, backgroundColor: social.requests > 0 ? c.destructive : c.chip }}
                    className="items-center justify-center px-[4px]"
                  >
                    <RNText allowFontScaling={false} style={{ fontFamily: font.displayBold, fontSize: 12, lineHeight: 15, color: social.requests > 0 ? c.destructiveForeground : c.foreground }}>
                      {social.requests > 0 ? social.requests : social.online}
                    </RNText>
                  </View>
                ) : undefined}
              </View>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => go("/settings")} className="h-[48px] w-[56px] items-center justify-center active:opacity-60">
            <SymbolView {...symbolProps("gearshape.fill")} size={24} tintColor={c.foreground} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
