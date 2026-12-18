import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Share, Text as RNText, TextInput, View } from "react-native";

import { Avatar } from "@/components/game/Avatar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  answerFriendRequest,
  ApiError,
  getMe,
  listFriends,
  type ListFriendsOutput,
  removeFriend,
  searchPlayers,
  sendFriendRequest,
} from "@/lib/api.gen";
import { copyText } from "@/lib/clipboard";
import { cleanPlayerId, showPlayerId } from "@/lib/game/social";
import { impact, success, tick } from "@/lib/haptics";
import { isBackendAvailable } from "@/lib/lovable-api";
import { checkInNow } from "@/lib/presence";
import { sound } from "@/lib/sound";
import { getState, update, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

type Player = ListFriendsOutput["friends"][number];
export type FriendsTab = "friends" | "add" | "requests";

const STATUS: Record<string, string> = {
  online: "Online",
  waiting: "In Lobby",
  playing: "In Match",
  away: "Away",
  offline: "Offline",
};
const statusText = (p: Player) => STATUS[p.status] ?? "Busy";

function SmallButton({
  label,
  tone = "plain",
  busy,
  onPress,
}: {
  label: string;
  tone?: "gold" | "plain" | "danger" | "emerald";
  busy?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!busy }}
      disabled={busy}
      onPress={onPress}
      className={cn(
        "min-h-[38px] min-w-[66px] items-center justify-center rounded-control px-item active:opacity-75",
        tone === "gold"
          ? "bg-primary"
          : tone === "emerald"
            ? "border border-primary/60 bg-chip/30"
            : tone === "danger"
              ? "bg-destructive/20"
              : "bg-secondary",
        busy && "opacity-40",
      )}
    >
      <Text
        className={cn(
          "text-[13px] font-semibold",
          tone === "gold"
            ? "text-primary-foreground"
            : tone === "danger"
              ? "text-destructive"
              : tone === "emerald"
                ? "text-primary"
                : "text-foreground",
        )}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Shared PUBG Mobile-style Friends & Squad panel used both on `/friends` and inside the Lobby side drawer.
 */
export function PubgFriendsPanel({
  initialTab = "friends",
  compact = false,
  onFriendsSync,
}: {
  initialTab?: FriendsTab;
  compact?: boolean;
  onFriendsSync?: (friends: Player[]) => void;
}) {
  const c = useThemeColors();
  const toast = useToast();
  const s = useStore();
  const { session } = useSession();
  const backend = isBackendAvailable();

  const [tab, setTab] = useState<FriendsTab>(initialTab);
  const [data, setData] = useState<ListFriendsOutput | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Player[] | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const asked = useRef(0);

  const load = useCallback(async () => {
    if (!backend || !session) return;
    try {
      const next = await listFriends();
      setData(next);
      setFailed(false);
      onFriendsSync?.(next.friends);
      // Drop removed friends cleanly from lobby squad slots.
      const currentSquad = getState().squadIds;
      const pruned = currentSquad.filter((id) => next.friends.some((f) => f.playerId === id));
      if (pruned.length !== currentSquad.length) update({ squadIds: pruned });
    } catch {
      setFailed(true);
    }
  }, [backend, onFriendsSync, session]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15_000);
    return () => clearInterval(timer);
  }, [load]);

  const playerId = s.profile.playerId;
  useEffect(() => {
    if (playerId || !backend || !session || !s.loaded) return;
    getMe()
      .then((me) => (me.playerId ? update({ profile: { ...s.profile, playerId: me.playerId } }) : undefined))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerId, backend, session, s.loaded]);

  const q = query.trim();
  const search = useCallback(
    async (text: string) => {
      if (!backend || !session) return;
      const mine = ++asked.current;
      try {
        const res = await searchPlayers({ q: text });
        if (mine !== asked.current) return;
        setFound(res.players);
        setSearchFailed(false);
      } catch {
        if (mine !== asked.current) return;
        setSearchFailed(true);
      }
    },
    [backend, session],
  );

  useEffect(() => {
    if (tab !== "add") return;
    setFound(null);
    setSearchFailed(false);
    // Load recommended active players when query is empty, or wait briefly while typing.
    if (q.length === 1 && !cleanPlayerId(q)) {
      setFound([]);
      return;
    }
    const timer = setTimeout(() => search(q), q === "" ? 40 : 300);
    return () => clearTimeout(timer);
  }, [q, search, tab]);

  const toggleSquad = (id: string, playerName: string) => {
    impact();
    sound.tap();
    const current = getState().squadIds;
    if (current.includes(id)) {
      update({ squadIds: current.filter((x) => x !== id) });
      toast.show({ message: `${playerName} left your lobby squad.` });
      return;
    }
    if (current.length >= 3) {
      update({ squadIds: [...current.slice(1), id] });
    } else {
      update({ squadIds: [...current, id] });
    }
    toast.show({ message: `${playerName} joined your lobby squad!` });
  };

  const act = async (p: Player, what: "add" | "accept" | "decline" | "remove") => {
    if (busy) return;
    setBusy(p.playerId);
    impact();
    try {
      const res =
        what === "add"
          ? await sendFriendRequest({ playerId: p.playerId })
          : what === "remove"
            ? await removeFriend({ playerId: p.playerId })
            : await answerFriendRequest({ playerId: p.playerId, accept: what === "accept" });

      if (res.relation === "friends") {
        success();
        sound.win();
        toast.show({ message: `You and ${p.name} are now Game Friends.` });
      } else if (what === "add") {
        toast.show({ message: `Friend request sent to ${p.name}.` });
      } else if (what === "remove") {
        const current = getState().squadIds;
        if (current.includes(p.playerId)) update({ squadIds: current.filter((x) => x !== p.playerId) });
      }
      setRemoving(null);
      setFound((list) => (list ? list.map((x) => (x.playerId === p.playerId ? { ...x, relation: res.relation } : x)) : list));
      await load();
      if (tab === "add" && q === "") search("");
      checkInNow();
    } catch (e) {
      toast.show({
        message:
          e instanceof ApiError && (e.status === 409 || e.status === 400 || e.status === 404)
            ? e.message
            : "Request failed. Check online server connection.",
      });
      load();
    } finally {
      setBusy(null);
    }
  };

  const answerAll = async (accept: boolean) => {
    const incoming = data?.received ?? [];
    if (incoming.length === 0 || busy) return;
    setBusy("bulk");
    impact();
    try {
      for (const req of incoming) {
        await answerFriendRequest({ playerId: req.playerId, accept }).catch(() => {});
      }
      if (accept) {
        success();
        sound.win();
        toast.show({ message: `Accepted ${incoming.length} friend request${incoming.length === 1 ? "" : "s"}.` });
      } else {
        toast.show({ message: "Cleared incoming requests." });
      }
      await load();
      checkInNow();
    } finally {
      setBusy(null);
    }
  };

  const copyId = async () => {
    if (!playerId) return;
    tick();
    const formatted = showPlayerId(playerId);
    const copied = await copyText(playerId);
    toast.show({ message: copied ? `Copied Player ID: ${formatted}` : `Player ID: ${formatted}` });
  };

  const shareId = async () => {
    if (!playerId) return;
    tick();
    try {
      await Share.share({ message: `Add me in Vault 40! My Character ID is ${showPlayerId(playerId)}.` });
    } catch {
      await copyId();
    }
  };

  const dot = (p: Player) =>
    p.status === "online"
      ? "#22c55e"
      : p.status === "waiting" || p.status === "playing"
        ? c.primary
        : p.status === "away"
          ? "#eab308"
          : c.border;

  const renderRow = (p: Player, context: "friends" | "add" | "requests") => {
    const inSquad = s.squadIds.includes(p.playerId);
    return (
      <View key={p.playerId} style={{ borderColor: c.border }} className="rounded-card border bg-card/85 px-item py-stack">
        <View className="flex-row items-center gap-stack">
          <View>
            <Avatar name={p.name} look={p.look} photo={p.photo} hue={p.hue} size={compact ? 40 : 46} />
            {p.relation === "friends" ? (
              <View
                style={{ position: "absolute", right: -2, bottom: -2, width: 13, height: 13, borderRadius: 13, backgroundColor: dot(p) }}
                className="border-2 border-card"
              />
            ) : undefined}
          </View>
          <View className="flex-1">
            <Text numberOfLines={1} className="text-[15px] font-semibold">
              {p.name}
            </Text>
            <Text numberOfLines={1} className="text-[12px] text-muted-foreground">
              {p.relation === "friends" ? `${statusText(p)} · ` : ""}ID {showPlayerId(p.playerId)}
            </Text>
          </View>

          {context === "friends" && p.relation === "friends" ? (
            <View className="flex-row items-center gap-inline">
              <SmallButton
                label={inSquad ? "In Lobby ✓" : "+ Lobby"}
                tone={inSquad ? "emerald" : "gold"}
                onPress={() => toggleSquad(p.playerId, p.name)}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`More options for ${p.name}`}
                onPress={() => (tick(), setRemoving(removing === p.playerId ? null : p.playerId))}
                className="h-[38px] w-[34px] items-center justify-center rounded-control active:opacity-60"
              >
                <SymbolView {...symbolProps("ellipsis")} size={18} tintColor={c.mutedForeground} />
              </Pressable>
            </View>
          ) : p.relation === "none" ? (
            <SmallButton label="+ Add" tone="gold" busy={busy === p.playerId} onPress={() => act(p, "add")} />
          ) : p.relation === "sent" ? (
            <SmallButton label="Cancel" busy={busy === p.playerId} onPress={() => act(p, "remove")} />
          ) : p.relation === "received" ? (
            <View className="flex-row gap-inline">
              <SmallButton label="Accept" tone="gold" busy={busy === p.playerId} onPress={() => act(p, "accept")} />
              <SmallButton label="Ignore" busy={busy === p.playerId} onPress={() => act(p, "decline")} />
            </View>
          ) : (
            <SmallButton label="Friends ✓" tone="emerald" onPress={() => setTab("friends")} />
          )}
        </View>

        {p.relation === "friends" && removing === p.playerId ? (
          <View className="mt-stack flex-row items-center gap-stack border-t-hairline border-border pt-stack">
            <Text className="flex-1 text-[12px] text-muted-foreground">Remove {p.name} from Game Friends?</Text>
            <SmallButton label="Remove" tone="danger" busy={busy === p.playerId} onPress={() => act(p, "remove")} />
            <SmallButton label="Keep" onPress={() => setRemoving(null)} />
          </View>
        ) : undefined}
      </View>
    );
  };

  const friends = data?.friends ?? [];
  const received = data?.received ?? [];
  const sent = data?.sent ?? [];
  const onlineCount = friends.filter((p) => p.status !== "offline").length;

  const tabs: { id: FriendsTab; label: string; count?: number }[] = [
    { id: "friends", label: `Friends (${friends.length})` },
    { id: "add", label: "Add Friends" },
    { id: "requests", label: "Requests", count: received.length },
  ];

  return (
    <View className="flex-1 gap-stack">
      {/* PUBG Character ID & Copy Card */}
      <View style={{ borderColor: c.goldDeep }} className="flex-row items-center justify-between gap-stack rounded-card border bg-card/85 px-item py-stack">
        <View className="flex-1">
          <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">Your Character ID</Text>
          {playerId ? (
            <RNText
              selectable
              style={{ fontFamily: font.display, fontSize: compact ? 24 : 30, lineHeight: compact ? 28 : 34, letterSpacing: 1.5 }}
              className="text-primary"
            >
              {showPlayerId(playerId)}
            </RNText>
          ) : (
            <Text className="text-[13px] text-muted-foreground">
              {failed || !backend ? "Connect SUPABASE_SERVICE_ROLE_KEY to assign ID" : "Loading ID..."}
            </Text>
          )}
        </View>
        <View className="flex-row gap-inline">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Copy Character ID"
            disabled={!playerId}
            onPress={copyId}
            style={{ borderColor: c.goldDeep }}
            className={cn("min-h-[38px] flex-row items-center gap-[5px] rounded-control border bg-secondary px-stack active:opacity-75", !playerId && "opacity-40")}
          >
            <SymbolView {...symbolProps("doc.text")} size={16} tintColor={c.primary} />
            <Text className="text-[13px] font-semibold">Copy</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share Character ID"
            disabled={!playerId}
            onPress={shareId}
            style={{ borderColor: c.goldDeep }}
            className={cn("min-h-[38px] w-[38px] items-center justify-center rounded-control border bg-secondary active:opacity-75", !playerId && "opacity-40")}
          >
            <SymbolView {...symbolProps("square.and.arrow.up")} size={17} tintColor={c.foreground} />
          </Pressable>
        </View>
      </View>

      {/* PUBG Classic Tabs: Game Friends | Add Friends | Requests */}
      <View className="flex-row gap-inline rounded-control bg-secondary/80 p-[3px]">
        {tabs.map((item) => {
          const active = tab === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                tick();
                setTab(item.id);
              }}
              className={cn(
                "min-h-[38px] flex-1 flex-row items-center justify-center gap-[5px] rounded-control px-inline active:opacity-80",
                active ? "bg-primary" : "bg-transparent",
              )}
            >
              <RNText
                maxFontSizeMultiplier={1.1}
                numberOfLines={1}
                style={{ fontFamily: font.displayBold, fontSize: 13 }}
                className={active ? "text-primary-foreground" : "text-foreground"}
              >
                {item.label}
              </RNText>
              {item.count && item.count > 0 ? (
                <View className="min-w-[18px] items-center justify-center rounded-full bg-destructive px-[4px] py-[1px]">
                  <RNText style={{ fontFamily: font.displayBold, fontSize: 11, color: c.destructiveForeground }}>
                    {item.count}
                  </RNText>
                </View>
              ) : undefined}
            </Pressable>
          );
        })}
      </View>

      {/* Tab Body */}
      <ScrollView className="flex-1" contentContainerStyle={{ gap: 8, paddingBottom: 16 }} keyboardShouldPersistTaps="handled">
        {failed ? (
          <View style={{ borderColor: c.border }} className="items-center gap-stack rounded-card border bg-card/85 p-item">
            <Text className="text-center text-[13px] text-muted-foreground">
              Online friends service is unreachable right now. Add `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` and restart `dev:local`.
            </Text>
            <SmallButton label="Retry" tone="gold" onPress={load} />
          </View>
        ) : undefined}

        {tab === "friends" ? (
          <>
            <View className="flex-row items-center justify-between px-[2px]">
              <Text className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
                Online {onlineCount} / {friends.length} · Lobby Squad {s.squadIds.length + 1}/4
              </Text>
            </View>
            {friends.length > 0 ? (
              friends.map((p) => renderRow(p, "friends"))
            ) : !failed ? (
              <View className="items-center gap-stack rounded-card border border-border/60 bg-card/75 p-inset">
                <SymbolView {...symbolProps("person.2.fill")} size={30} tintColor={c.mutedForeground} />
                <Text className="text-center text-[14px] text-muted-foreground">
                  No Game Friends added yet. Switch to Add Friends to find players by Name or Character ID.
                </Text>
                <SmallButton label="Find Players →" tone="gold" onPress={() => setTab("add")} />
              </View>
            ) : undefined}
          </>
        ) : undefined}

        {tab === "add" ? (
          <>
            <View className="min-h-[44px] flex-row items-center gap-stack rounded-control border border-border/70 bg-secondary/90 px-item">
              <SymbolView {...symbolProps("magnifyingglass")} size={17} tintColor={c.mutedForeground} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search by Name or 8-digit Character ID"
                placeholderTextColor={c.mutedForeground}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                maxLength={40}
                accessibilityLabel="Search players by Name or Character ID"
                className="min-h-[42px] flex-1 text-[15px] text-foreground"
              />
              {query !== "" ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery("")} className="p-inline">
                  <SymbolView {...symbolProps("xmark.circle.fill")} size={18} tintColor={c.mutedForeground} />
                </Pressable>
              ) : undefined}
            </View>

            <Text className="px-[2px] text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
              {q === "" ? "Recommended Players" : "Search Results"}
            </Text>

            {searchFailed ? (
              <View className="items-center gap-stack rounded-card bg-card/80 p-item">
                <Text className="text-[13px] text-muted-foreground">Could not search players right now.</Text>
                <SmallButton label="Try again" onPress={() => search(q)} />
              </View>
            ) : found === null ? (
              <View className="gap-stack">
                {[0, 1].map((i) => (
                  <View key={i} className="h-[58px] rounded-card bg-muted/60" />
                ))}
              </View>
            ) : found.length === 0 ? (
              <Text className="py-item text-center text-[14px] text-muted-foreground">
                {cleanPlayerId(q)
                  ? "No player found with that Character ID."
                  : q.length === 1
                    ? "Enter at least 2 characters or an 8-digit ID."
                    : "No players found."}
              </Text>
            ) : (
              found.map((p) => renderRow(p, "add"))
            )}
          </>
        ) : undefined}

        {tab === "requests" ? (
          <>
            <View className="flex-row items-center justify-between px-[2px]">
              <Text className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
                Incoming Requests ({received.length})
              </Text>
              {received.length > 1 ? (
                <View className="flex-row gap-inline">
                  <SmallButton label="Accept All" tone="gold" busy={busy === "bulk"} onPress={() => answerAll(true)} />
                  <SmallButton label="Ignore All" busy={busy === "bulk"} onPress={() => answerAll(false)} />
                </View>
              ) : undefined}
            </View>
            {received.length > 0 ? (
              received.map((p) => renderRow(p, "requests"))
            ) : (
              <Text className="rounded-card bg-card/70 p-item text-center text-[13px] text-muted-foreground">
                No pending friend requests right now.
              </Text>
            )}

            {sent.length > 0 ? (
              <>
                <Text className="mt-stack px-[2px] text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Sent Requests ({sent.length})
                </Text>
                {sent.map((p) => renderRow(p, "requests"))}
              </>
            ) : undefined}
          </>
        ) : undefined}
      </ScrollView>
    </View>
  );
}
