import { LinearGradient } from "expo-linear-gradient";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { type SFSymbol, SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text as RNText, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/game/Avatar";
import { CharacterStage } from "@/components/game/CharacterStage";
import { Coins } from "@/components/game/Coins";
import { LobbyBackdrop } from "@/components/game/LobbyBackdrop";
import { PubgChatDrawer } from "@/components/game/PubgChatDrawer";
import { PubgEmoteGrid } from "@/components/game/PubgEmoteGrid";
import { PubgFriendsPanel } from "@/components/game/PubgFriendsPanel";
import { useNow } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { getMe, listFriends, updateMe, type GetMeOutput, type ListFriendsOutput } from "@/lib/api.gen";
import { fetchMyClan, syncProfilePreferences } from "@/lib/community";
import { EMOTE_CATALOG, normalizeEmote } from "@/lib/emotes";
import { figureFor } from "@/lib/figures";
import { impact } from "@/lib/haptics";
import { isBackendAvailable } from "@/lib/lovable-api";
import { nameProblem } from "@/lib/name";
import { languageLabel } from "@/lib/preferences";
import { useSocialCounts } from "@/lib/presence";
import { showPlayerId } from "@/lib/game/social";
import { earnedBadges, BADGES, levelFor, rankFor } from "@/lib/progress";
import { readyCount, spinsLeft } from "@/lib/rewards";
import { sound } from "@/lib/sound";
import { getState, update, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, useThemeColors } from "@/lib/theme";

type Href =
  | "/friends"
  | "/clan"
  | "/play"
  | "/spin"
  | "/rewards"
  | "/awards"
  | "/settings"
  | "/profile"
  | "/table"
  | "/avatar"
  | "/custom"
  | "/rules"
  | "/ask"
  | "/privacy";

const MODE_NAMES = {
  ai: { title: "PLAY WITH AI", detail: "AI opponents" },
  online: { title: "ONLINE", detail: "Real players" },
  custom: { title: "CUSTOM", detail: "Custom room" },
} as const;

/** One of the compact square buttons down the right edge of the hall. */
function SideButton({ icon, label, note, lit, onPress }: { icon: SFSymbol; label: string; note: string; lit?: boolean; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${note}`}
      onPress={onPress}
      style={{ borderColor: lit ? c.primary : c.goldDeep }}
      className="h-[50px] w-[60px] items-center justify-center rounded-control border bg-background/80 active:opacity-70"
    >
      <SymbolView {...symbolProps(icon)} size={20} tintColor={lit ? c.goldLight : c.foreground} />
      <RNText maxFontSizeMultiplier={1.1} style={{ fontFamily: font.displayBold, fontSize: 11, lineHeight: 13, letterSpacing: 0.4 }} className={lit ? "text-primary" : "text-foreground"}>
        {label}
      </RNText>
      {lit ? <View style={{ position: "absolute", right: -3, top: -3, width: 10, height: 10, borderRadius: 10 }} className="border border-background bg-destructive" /> : undefined}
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
  const [friends, setFriends] = useState<ListFriendsOutput["friends"]>([]);
  const [emotesOpen, setEmotesOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [unreachable, setUnreachable] = useState(false);
  const signedIn = !!session;
  const backend = isBackendAvailable();
  const signUpName: unknown = session?.user.user_metadata?.["name"];

  const loadOnline = useCallback(async () => {
    const t0 = Date.now();
    if (signedIn) {
      syncProfilePreferences()
        .then(() => setPingMs(Math.max(4, Date.now() - t0)))
        .catch(() => {});
      fetchMyClan().catch(() => {});
    }
    if (!signedIn || !backend) {
      setMe(null);
      setFriends([]);
      return;
    }
    try {
      let mine = await getMe();
      setPingMs(Math.max(4, Date.now() - t0));
      // A new account takes the display name chosen when it was created.
      if (mine.name === "" && typeof signUpName === "string" && nameProblem(signUpName) === null) {
        try {
          mine = { ...mine, ...(await updateMe({ name: signUpName })) };
        } catch {
          // A taken display name or transient conflict does not make the lobby unreachable.
        }
      }
      setMe(mine);
      setUnreachable(false);
      listFriends()
        .then((res) => {
          setFriends(res.friends);
          const currentSquad = getState().squadIds;
          const pruned = currentSquad.filter((id) => res.friends.some((f) => f.playerId === id));
          if (pruned.length !== currentSquad.length) update({ squadIds: pruned });
        })
        .catch(() => {});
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

  const toggleSquadMember = (playerId: string) => {
    impact();
    sound.tap();
    const prev = getState().squadIds;
    const next = prev.includes(playerId)
      ? prev.filter((id) => id !== playerId)
      : prev.length >= 3
        ? [...prev.slice(1), playerId]
        : [...prev, playerId];
    update({ squadIds: next });
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <LobbyBackdrop dim disco />
        <View className="items-center gap-item px-margin">
          <RNText style={{ fontFamily: font.display, fontSize: 44, letterSpacing: 3 }} className="text-primary">
            VAULT 40
          </RNText>
          <ActivityIndicator size="small" color={c.primary} />
        </View>
      </View>
    );
  }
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

  const barHeight = 46 + insets.bottom;
  const top = insets.top + 8;
  const left = insets.left + 12;
  const right = insets.right + 12;
  const leftWidth = wide ? 236 : 168;
  // Keep the bottom floor open; hero sits cleanly between left utilities and right social/feature columns.
  const figureHeight = wide ? win.height - barHeight - insets.top - 50 : Math.min(win.height - barHeight - top - 210, (win.width - 40) * 1.46);
  const figureWidth = (figureHeight * 2) / 3;
  const mateHeight = Math.round(figureHeight * 0.72);
  const mateWidth = Math.round((mateHeight * 2) / 3);
  const stock = figureFor(s.profile.look, name);
  const settled = !!me || unreachable || !backend;
  const squadMembers = friends.filter((f) => s.squadIds.includes(f.playerId));

  const openPanel = (panel: "emotes" | "friends" | "chat") => {
    impact();
    sound.tap();
    setEmotesOpen((prev) => (panel === "emotes" ? !prev : false));
    setFriendsOpen((prev) => (panel === "friends" ? !prev : false));
    setChatOpen((prev) => (panel === "chat" ? !prev : false));
  };

  const anyDrawerOpen = emotesOpen || friendsOpen || chatOpen;
  const closeAllDrawers = () => {
    setEmotesOpen(false);
    setFriendsOpen(false);
    setChatOpen(false);
  };

  return (
    <View className="flex-1 bg-background">
      <LobbyBackdrop />

      {/* Joined friends standing beside the player in PUBG-style lobby formation. */}
      {squadMembers.slice(0, 3).map((mate, idx) => {
        const offsets = [-1, 1, -2];
        const slot = offsets[idx] ?? 1;
        const mateLeft = (win.width - mateWidth) / 2 + slot * (figureWidth * 0.62);
        const mateFigure = figureFor(mate.look, mate.name);
        return (
          <View
            key={mate.playerId}
            pointerEvents="none"
            style={{ position: "absolute", bottom: barHeight + 50, left: mateLeft, width: mateWidth, height: mateHeight, alignItems: "center" }}
          >
            <CharacterStage
              source={mateFigure.source}
              figureId={mateFigure.id}
              width={mateWidth}
              height={mateHeight}
              emote={normalizeEmote(s.emote) === "idle" ? "victory" : s.emote}
              prop="none"
              interactive={false}
            />
            <View style={{ borderColor: c.goldDeep, marginTop: -10 }} className="flex-row items-center gap-inline rounded-control border bg-background/85 px-stack py-[3px]">
              <Avatar name={mate.name} look={mate.look} photo={mate.photo} hue={mate.hue} size={20} />
              <RNText maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ fontFamily: font.displayBold, fontSize: 12, maxWidth: 88 }} className="text-foreground">
                {mate.name}
              </RNText>
            </View>
          </View>
        );
      })}

      {/* The player's interactive 360° character standing in the center of the lobby floor. */}
      <View
        style={{ position: "absolute", bottom: barHeight + 44, left: (win.width - figureWidth) / 2, width: figureWidth, height: figureHeight }}
      >
        <View
          pointerEvents="none"
          style={{ position: "absolute", bottom: -figureWidth * 0.045, left: figureWidth * 0.12, right: figureWidth * 0.12, height: figureWidth * 0.16, borderRadius: figureWidth, backgroundColor: c.shadow, opacity: 0.55 }}
        />
        {s.profile.figureUrl || settled ? (
          <CharacterStage
            source={s.profile.figureUrl ? { uri: s.profile.figureUrl } : stock.source}
            figureId={stock.id}
            width={figureWidth}
            height={figureHeight}
            emote={s.emote}
            prop={s.prop}
            interactive
            onPress={() => go("/avatar")}
          />
        ) : undefined}
        <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: -26, alignItems: "center" }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${name}, your character. Customize look and moves`}
            onPress={() => go("/avatar")}
            style={{ borderColor: c.goldDeep }}
            className="flex-row items-center gap-stack rounded-control border bg-background/85 px-item py-inline active:opacity-80"
          >
            <Avatar name={name} look={s.profile.look} photo={s.profile.photoUrl} hue={s.profile.avatar} size={28} level={lv.level} />
            <View>
              <RNText maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ fontFamily: font.displayBold, fontSize: 16, lineHeight: 19, maxWidth: 150 }} className="text-foreground">
                {name}
              </RNText>
              <RNText maxFontSizeMultiplier={1.2} style={{ fontSize: 11, lineHeight: 13 }} className="text-primary">
                {rankFor(lv.level)}
                {s.profile.playerId ? ` · ID ${showPlayerId(s.profile.playerId)}` : ""}
              </RNText>
            </View>
          </Pressable>
        </View>
      </View>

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
            {mode ? `${mode.detail} · ${languageLabel(s.matchLanguage)}` : `AI, Online or Custom · ${languageLabel(s.matchLanguage)}`}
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

        {/* Screen-left social stack (player's right): Friends, Clan, & Squad */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Friends, ${social.online} online`}
          onPress={() => go("/friends")}
          style={{ borderColor: c.goldDeep }}
          className="flex-row items-center justify-between rounded-control border bg-background/80 px-stack py-inline active:opacity-75"
        >
          <View className="flex-row items-center gap-[6px]">
            <SymbolView {...symbolProps("person.2.fill")} size={16} tintColor={c.primary} />
            <RNText maxFontSizeMultiplier={1.1} style={{ fontFamily: font.displayBold, fontSize: 14 }} className="text-foreground">
              FRIENDS
            </RNText>
          </View>
          {social.requests > 0 || social.online > 0 ? (
            <View
              style={{ backgroundColor: social.requests > 0 ? c.destructive : c.chip }}
              className="min-w-[20px] items-center justify-center rounded-full px-[5px] py-[1px]"
            >
              <RNText style={{ fontFamily: font.displayBold, fontSize: 11, color: social.requests > 0 ? c.destructiveForeground : c.foreground }}>
                {social.requests > 0 ? `${social.requests} REQ` : `${social.online} ON`}
              </RNText>
            </View>
          ) : (
            <SymbolView {...symbolProps("chevron.right")} size={14} tintColor={c.primary} />
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.clan ? `Clan [${s.clan.tag}] ${s.clan.name}` : "Join or create a Clan"}
          onPress={() => go("/clan")}
          style={{ borderColor: c.goldDeep }}
          className="flex-row items-center justify-between rounded-control border bg-background/80 px-stack py-inline active:opacity-75"
        >
          <View className="flex-1">
            <RNText maxFontSizeMultiplier={1.1} style={{ fontFamily: font.displayBold, fontSize: 10, letterSpacing: 0.6 }} className="text-muted-foreground">
              CLAN
            </RNText>
            <RNText maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ fontFamily: font.displayBold, fontSize: 13 }} className="text-primary">
              {s.clan ? `[${s.clan.tag}] ${s.clan.name}` : "+ JOIN A CLAN"}
            </RNText>
          </View>
          <SymbolView {...symbolProps("chevron.right")} size={14} tintColor={c.primary} />
        </Pressable>

        <View style={{ borderColor: c.goldDeep }} className="rounded-control border bg-background/80 px-stack py-inline">
          <View className="mb-[4px] flex-row items-center justify-between">
            <RNText maxFontSizeMultiplier={1.1} style={{ fontFamily: font.displayBold, fontSize: 12, letterSpacing: 0.6 }} className="text-primary">
              SQUAD {squadMembers.length + 1}/4
            </RNText>
            <Pressable accessibilityRole="button" onPress={() => openPanel("friends")} className="px-[4px]">
              <RNText style={{ fontFamily: font.displayBold, fontSize: 11 }} className="text-primary">
                + INVITE
              </RNText>
            </Pressable>
          </View>
          <View className="flex-row items-center gap-[6px]">
            <View style={{ width: 32, height: 32, borderRadius: 16, borderColor: c.primary }} className="items-center justify-center border bg-secondary">
              <Avatar name={name} look={s.profile.look} photo={s.profile.photoUrl} hue={s.profile.avatar} size={26} />
            </View>
            {[0, 1, 2].map((slot) => {
              const mate = squadMembers[slot];
              return mate ? (
                <Pressable
                  key={mate.playerId}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${mate.name} from lobby squad`}
                  onPress={() => toggleSquadMember(mate.playerId)}
                  style={{ width: 32, height: 32, borderRadius: 16, borderColor: c.primary }}
                  className="items-center justify-center border bg-secondary active:opacity-75"
                >
                  <Avatar name={mate.name} look={mate.look} photo={mate.photo} hue={mate.hue} size={26} />
                </Pressable>
              ) : (
                <Pressable
                  key={`empty-${slot}`}
                  accessibilityRole="button"
                  accessibilityLabel="Invite friend to squad"
                  onPress={() => openPanel("friends")}
                  style={{ width: 32, height: 32, borderRadius: 16, borderColor: c.goldDeep }}
                  className="items-center justify-center border border-dashed bg-background/60 active:opacity-75"
                >
                  <SymbolView {...symbolProps("plus")} size={14} tintColor={c.primary} />
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Lobby Chat stacked cleanly on the left */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Global, Country, Language, Clan and Team Chat"
          onPress={() => openPanel("chat")}
          style={{ borderColor: chatOpen ? c.primary : c.goldDeep }}
          className="rounded-control border bg-background/85 px-stack py-inline active:opacity-80"
        >
          <View className="flex-row items-center justify-between">
            <RNText maxFontSizeMultiplier={1.1} style={{ fontFamily: font.displayBold, fontSize: 12, letterSpacing: 0.8 }} className="text-primary">
              LOBBY CHAT
            </RNText>
            <RNText maxFontSizeMultiplier={1.1} style={{ fontSize: 10 }} className="text-muted-foreground">
              {s.country} · {languageLabel(s.language)}
            </RNText>
          </View>
          <View className="mt-[2px] flex-row items-center gap-[5px]">
            <SymbolView {...symbolProps("bubble")} size={13} tintColor={c.foreground} />
            <RNText numberOfLines={1} style={{ fontSize: 11 }} className="flex-1 text-foreground">
              Global, Country, Lang & Clan
            </RNText>
          </View>
        </Pressable>
      </View>

      {/* Screen-right side (player's left): Coins + Profile on top; Avatar/Rules/Ask/Gear beside single-column Spin/Rewards/Badges/Emotes */}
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

        {/* Single vertical column down the right edge: Spin, Rewards, Badges, Emotes, followed right below by Avatar, Rules, Ask AI, Gear */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={{ maxHeight: Math.max(220, win.height - barHeight - top - 76) }}
          contentContainerStyle={{ gap: 6, alignItems: "flex-end", paddingBottom: 4 }}
        >
          <SideButton icon="dice.fill" label="SPIN" note={spins > 0 ? (spins === 1 ? "1 spin ready" : `${spins} spins ready`) : "Back tomorrow"} lit={spins > 0} onPress={() => go("/spin")} />
          <SideButton icon="gift.fill" label="REWARDS" note={ready > 0 ? `${ready} to claim` : "Hourly and daily"} lit={ready > 0} onPress={() => go("/rewards")} />
          <SideButton icon="trophy.fill" label="BADGES" note={`${badges} of ${BADGES.length}`} onPress={() => go("/awards")} />
          <SideButton icon="person.fill" label="EMOTES" note="PUBG dance and pose emotes" lit={emotesOpen} onPress={() => openPanel("emotes")} />
          <SideButton icon="person.circle" label="AVATAR" note="Customize look, anime & photo" onPress={() => go("/avatar")} />
          <SideButton icon="doc.text" label="RULES" note="Payouts and conditions" onPress={() => go("/rules")} />
          <SideButton icon="questionmark.circle" label="ASK AI" note="Offline & online rules helper" onPress={() => go("/ask")} />
          <SideButton icon="gearshape.fill" label="GEAR" note="Sound, haptics & preferences" onPress={() => go("/settings")} />
        </ScrollView>
      </View>

      {/* Side-click backdrop placed above floor & character so tapping anywhere outside an open panel dismisses it cleanly */}
      {anyDrawerOpen ? (
        <Pressable
          accessibilityLabel="Close open panel"
          onPress={closeAllDrawers}
          style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: barHeight }}
        />
      ) : null}

      {/* Expandable Lobby Chat margined to the exact side lobby column width */}
      {chatOpen ? (
        <View
          style={{
            position: "absolute",
            left,
            bottom: barHeight + 10,
            width: wide ? leftWidth : Math.min(win.width - 24, 280),
            height: Math.min(350, Math.max(210, win.height - barHeight - top - 390)),
          }}
        >
          <PubgChatDrawer
            onClose={() => setChatOpen(false)}
            onJoinClanPress={() => {
              setChatOpen(false);
              go("/clan");
            }}
          />
        </View>
      ) : null}

      {/* Expandable Quick Friends Drawer aligned to the left social column */}
      {friendsOpen ? (
        <View
          style={{
            position: "absolute",
            left,
            bottom: barHeight + 10,
            width: wide ? Math.max(leftWidth, 280) : Math.min(win.width - 24, 320),
            height: Math.min(380, Math.max(230, win.height - barHeight - top - 320)),
            borderColor: c.goldDeep,
          }}
          className="overflow-hidden rounded-card border bg-background/95 p-item"
        >
          <View className="mb-stack flex-row items-center justify-between">
            <RNText style={{ fontFamily: font.displayBold, fontSize: 16, letterSpacing: 1 }} className="text-primary">
              LOBBY FRIENDS & SQUAD
            </RNText>
            <View className="flex-row items-center gap-stack">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open full Friends screen"
                onPress={() => {
                  setFriendsOpen(false);
                  go("/friends");
                }}
                className="rounded-control bg-secondary px-stack py-[2px] active:opacity-75"
              >
                <RNText style={{ fontFamily: font.displayBold, fontSize: 11 }} className="text-primary">
                  FULL VIEW
                </RNText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close friends drawer"
                onPress={() => setFriendsOpen(false)}
                className="px-stack py-[2px] active:opacity-70"
              >
                <SymbolView {...symbolProps("xmark")} size={18} tintColor={c.foreground} />
              </Pressable>
            </View>
          </View>
          <PubgFriendsPanel compact onFriendsSync={setFriends} />
        </View>
      ) : null}

      {/* Expandable PUBG-style crimson silhouette Emote Grid overlay */}
      {emotesOpen ? (
        <View
          style={{
            position: "absolute",
            right: wide ? right + 68 : right,
            bottom: barHeight + 14,
            width: Math.min(win.width - 24, 344),
            maxHeight: Math.max(220, win.height - barHeight - top - 210),
            borderColor: "#8c1a24",
          }}
          className="overflow-hidden rounded-card border bg-background/95 p-item"
        >
          <View className="mb-stack flex-row items-center justify-between">
            <RNText style={{ fontFamily: font.displayBold, fontSize: 16, letterSpacing: 1 }} className="text-primary">
              EMOTES ({EMOTE_CATALOG.length})
            </RNText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close emotes drawer"
              onPress={() => setEmotesOpen(false)}
              className="px-stack py-[2px] active:opacity-70"
            >
              <SymbolView {...symbolProps("xmark")} size={18} tintColor={c.foreground} />
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            <PubgEmoteGrid
              selected={s.emote}
              onSelect={(id) => {
                impact();
                sound.tap();
                update({ emote: id });
              }}
              layout="grid"
              tileSize={58}
            />
          </ScrollView>
        </View>
      ) : null}

      {/* Bottom bar: Ping, Secure Connection, Licensing, Trademarks, Conditions, & Responsible Play ONLY */}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: barHeight, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }}>
        <LinearGradient pointerEvents="none" colors={[`${c.shadow}00`, `${c.shadow}f0`]} style={{ position: "absolute", left: 0, right: 0, top: -22, bottom: 0 }} />
        <View style={{ borderTopColor: c.goldDeep, borderTopWidth: 1 }} className="flex-1 flex-row items-center justify-between bg-background/85 px-item">
          <View className="flex-row items-center gap-stack">
            <View className="flex-row items-center gap-[5px]">
              <View style={{ width: 8, height: 8, borderRadius: 8, backgroundColor: pingMs !== null ? "#22c55e" : "#eab308" }} />
              <RNText maxFontSizeMultiplier={1.1} style={{ fontSize: 11 }} className="font-semibold text-foreground">
                {pingMs !== null ? `Ping ${pingMs}ms` : "Local"}
              </RNText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Connection security and privacy"
              onPress={() => go("/privacy")}
              className="flex-row items-center gap-[4px] active:opacity-70"
            >
              <SymbolView {...symbolProps("lock")} size={12} tintColor={c.primary} />
              <RNText maxFontSizeMultiplier={1.1} style={{ fontSize: 11 }} className="text-primary">
                {me ? "Secure TLS · Online" : "Encrypted TLS"}
              </RNText>
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, alignItems: "center", paddingLeft: 12 }}>
            <Pressable accessibilityRole="button" onPress={() => go("/privacy")} className="active:opacity-70">
              <RNText maxFontSizeMultiplier={1.1} style={{ fontSize: 11 }} className="text-muted-foreground">
                Vault 40™ · Licensed Virtual Play
              </RNText>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => go("/rules")} className="active:opacity-70">
              <RNText maxFontSizeMultiplier={1.1} style={{ fontSize: 11 }} className="text-primary">
                Conditions & Rules
              </RNText>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => go("/privacy")} className="active:opacity-70">
              <RNText maxFontSizeMultiplier={1.1} style={{ fontSize: 11 }} className="text-foreground">
                Play Responsibly (18+ Coins for Play Only)
              </RNText>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => go("/privacy")} className="active:opacity-70">
              <RNText maxFontSizeMultiplier={1.1} style={{ fontSize: 11 }} className="text-muted-foreground">
                Privacy, Trademarks & Laws
              </RNText>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </View>
  );
}
