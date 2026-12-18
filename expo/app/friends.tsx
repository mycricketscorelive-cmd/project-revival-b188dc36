import { Redirect, Stack, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, SectionList, Share, Text as RNText, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/game/Avatar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { answerFriendRequest, ApiError, getMe, listFriends, type ListFriendsOutput, removeFriend, searchPlayers, sendFriendRequest } from "@/lib/api.gen";
import { cleanPlayerId, showPlayerId } from "@/lib/game/social";
import { impact, success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { isBackendAvailable } from "@/lib/lovable-api";
import { checkInNow } from "@/lib/presence";
import { sound } from "@/lib/sound";
import { update, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

type Player = ListFriendsOutput["friends"][number];

// A status this version of the app does not know yet is shown as busy, never hidden.
const STATUS: Record<string, string> = { online: "Online", waiting: "Waiting at a table", playing: "In a game", away: "Away", offline: "Offline" };
const statusText = (p: Player) => STATUS[p.status] ?? "Busy";

function SmallButton({ label, tone = "plain", busy, onPress }: { label: string; tone?: "gold" | "plain" | "danger"; busy?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!busy }}
      disabled={busy}
      onPress={onPress}
      className={cn("min-h-[44px] min-w-[72px] items-center justify-center rounded-control px-item active:opacity-70", tone === "gold" ? "bg-primary" : "bg-secondary", busy && "opacity-40")}
    >
      <Text className={cn("text-[15px] font-semibold", tone === "gold" ? "text-primary-foreground" : tone === "danger" ? "text-destructive" : "text-foreground")}>{label}</Text>
    </Pressable>
  );
}

/** Friends: your Player ID to hand out, a search for other players, requests to answer and who is online now. */
export default function Friends() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const toast = useToast();
  const s = useStore();
  const { session, loading } = useSession();
  const backend = isBackendAvailable();
  const [data, setData] = useState<ListFriendsOutput | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Player[] | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const asked = useRef(0);

  const load = useCallback(async () => {
    if (!backend) return;
    try {
      setData(await listFriends());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [backend]);

  // Friends come and go while the screen is open, so it is read again every few seconds.
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, 15_000);
      return () => clearInterval(timer);
    }, [load]),
  );

  // A phone that has not been to the lobby since Player IDs arrived asks for its own.
  const playerId = s.profile.playerId;
  useEffect(() => {
    if (playerId || !backend || !session || !s.loaded) return;
    getMe()
      .then((me) => (me.playerId ? update({ profile: { ...s.profile, playerId: me.playerId } }) : undefined))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerId, backend, session, s.loaded]);

  const q = query.trim();
  const searching = q.length >= 2;
  const search = useCallback(async (text: string) => {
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
  }, []);
  useEffect(() => {
    if (!searching) {
      asked.current++;
      setFound(null);
      setSearchFailed(false);
      return;
    }
    setFound(null);
    const timer = setTimeout(() => search(q), 350);
    return () => clearTimeout(timer);
  }, [q, searching, search]);

  if (!loading && !session) return <Redirect href="/sign-in" />;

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
        toast.show({ message: `You and ${p.name} are friends now.` });
      } else if (what === "add") {
        toast.show({ message: `Request sent to ${p.name}.` });
      }
      setRemoving(null);
      setFound((list) => (list ? list.map((x) => (x.playerId === p.playerId ? { ...x, relation: res.relation } : x)) : list));
      await load();
      checkInNow();
    } catch (e) {
      toast.show({ message: e instanceof ApiError && (e.status === 409 || e.status === 400 || e.status === 404) ? e.message : "That did not go through. Try again." });
      load();
    } finally {
      setBusy(null);
    }
  };

  const share = async () => {
    if (!playerId) return;
    tick();
    try {
      await Share.share({ message: `Add me on Vault 40. My Player ID is ${showPlayerId(playerId)}.` });
    } catch {
      toast.show({ message: `Your Player ID is ${showPlayerId(playerId)}.` });
    }
  };

  const dot = (p: Player) => (p.status === "online" ? c.chip : p.status === "waiting" || p.status === "playing" ? c.primary : p.status === "away" ? c.mutedForeground : c.border);

  const row = (p: Player) => (
    <View className="rounded-card bg-card px-item py-stack">
      <View className="flex-row items-center gap-item">
        <View>
          <Avatar name={p.name} look={p.look} photo={p.photo} hue={p.hue} size={48} />
          {p.relation === "friends" ? (
            <View style={{ position: "absolute", right: -2, bottom: -2, width: 14, height: 14, borderRadius: 14, backgroundColor: dot(p) }} className="border-2 border-card" />
          ) : undefined}
        </View>
        <View className="flex-1">
          <Text numberOfLines={1} className="text-[17px] font-semibold">
            {p.name}
          </Text>
          <Text numberOfLines={1} className="text-[13px] text-muted-foreground">
            {p.relation === "friends" ? `${statusText(p)} · ` : ""}ID {showPlayerId(p.playerId)}
          </Text>
        </View>
        {p.relation === "none" ? (
          <SmallButton label="Add" tone="gold" busy={busy === p.playerId} onPress={() => act(p, "add")} />
        ) : p.relation === "sent" ? (
          <SmallButton label="Cancel" busy={busy === p.playerId} onPress={() => act(p, "remove")} />
        ) : p.relation === "received" ? (
          <View className="flex-row gap-stack">
            <SmallButton label="Accept" tone="gold" busy={busy === p.playerId} onPress={() => act(p, "accept")} />
            <SmallButton label="Decline" busy={busy === p.playerId} onPress={() => act(p, "decline")} />
          </View>
        ) : p.relation === "friends" ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`More about ${p.name}`}
            onPress={() => (tick(), setRemoving(removing === p.playerId ? null : p.playerId))}
            className="h-[44px] w-[44px] items-center justify-center rounded-full active:opacity-60"
          >
            <SymbolView {...symbolProps("ellipsis")} size={20} tintColor={c.mutedForeground} />
          </Pressable>
        ) : undefined}
      </View>
      {/* Ending a friendship cannot be undone without asking again, so it takes a second tap. */}
      {p.relation === "friends" && removing === p.playerId ? (
        <View className="mt-stack flex-row items-center gap-stack">
          <Text className="flex-1 text-[13px] text-muted-foreground">Remove {p.name} from your friends?</Text>
          <SmallButton label="Remove" tone="danger" busy={busy === p.playerId} onPress={() => act(p, "remove")} />
          <SmallButton label="Keep" onPress={() => setRemoving(null)} />
        </View>
      ) : undefined}
    </View>
  );

  const online = data ? data.friends.filter((p) => p.status !== "offline").length : 0;
  const sections = searching
    ? [{ title: "Players found", data: found ?? [] }]
    : data
      ? [
          { title: "Requests for you", data: data.received },
          { title: data.friends.length > 0 ? `Friends · ${online} online` : "Friends", data: data.friends },
          { title: "Requests you sent", data: data.sent },
        ].filter((x) => x.data.length > 0)
      : [];

  const skeleton = (
    <View className="gap-stack">
      {[0, 1, 2].map((i) => (
        <View key={i} className="h-[64px] rounded-card bg-muted" />
      ))}
    </View>
  );

  const header = (
    <View className="gap-item pb-stack">
      <View style={{ borderColor: c.goldDeep }} className="flex-row items-center gap-item rounded-card border bg-card p-inset">
        <View className="flex-1">
          <Text className="text-[13px] text-muted-foreground">Your Player ID</Text>
          {playerId ? (
            <RNText selectable accessibilityLabel={`Your Player ID: ${showPlayerId(playerId)}`} style={{ fontFamily: font.display, fontSize: 34, lineHeight: 40, letterSpacing: 2 }} className="text-primary">
              {showPlayerId(playerId)}
            </RNText>
          ) : (
            <View className="mt-inline h-[36px] w-[170px] rounded-control bg-muted" />
          )}
          <Text className="text-[13px] text-muted-foreground">It never changes. Give it to a friend so they can find you.</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share your Player ID"
          disabled={!playerId}
          onPress={share}
          className={cn("h-[48px] w-[48px] items-center justify-center rounded-full bg-secondary active:opacity-70", !playerId && "opacity-40")}
        >
          <SymbolView {...symbolProps("square.and.arrow.up")} size={22} tintColor={c.foreground} />
        </Pressable>
      </View>
      <View className="min-h-[48px] flex-row items-center gap-stack rounded-control bg-secondary px-item">
        <SymbolView {...symbolProps("magnifyingglass")} size={18} tintColor={c.mutedForeground} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Find a player by ID or name"
          placeholderTextColor={c.mutedForeground}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          maxLength={40}
          accessibilityLabel="Find a player by ID or name"
          className="min-h-[48px] flex-1 text-[17px] text-foreground"
        />
        {query !== "" ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear the search" onPress={() => setQuery("")} className="h-[44px] w-[44px] items-center justify-center active:opacity-60">
            <SymbolView {...symbolProps("xmark.circle.fill")} size={20} tintColor={c.mutedForeground} />
          </Pressable>
        ) : undefined}
      </View>
      {!backend ? <Text className="text-[15px] text-muted-foreground">Friends are not available in this preview.</Text> : undefined}
    </View>
  );

  const empty = !backend ? undefined : searching ? (
    searchFailed ? (
      <View className="items-center gap-item py-inset">
        <Text className="text-center text-[15px] text-muted-foreground">The search could not be run.</Text>
        <SmallButton label="Try again" onPress={() => search(q)} />
      </View>
    ) : found === null ? (
      skeleton
    ) : (
      <Text className="py-inset text-center text-[15px] text-muted-foreground">
        {cleanPlayerId(q) ? "No player has that ID." : /^[\d\s-]+$/.test(q) ? "A Player ID has 8 digits." : `No player's name starts with "${q}".`}
      </Text>
    )
  ) : failed && !data ? (
    <View className="items-center gap-item py-inset">
      <Text className="text-center text-[15px] text-muted-foreground">Your friends could not be loaded.</Text>
      <SmallButton label="Try again" onPress={load} />
    </View>
  ) : !data ? (
    skeleton
  ) : (
    <View className="items-center gap-item py-inset">
      <SymbolView {...symbolProps("person.2.fill")} size={34} tintColor={c.mutedForeground} />
      <Text className="text-center text-[15px] text-muted-foreground">Friends you add show up here, with who is online. Search for a player above, or share your Player ID.</Text>
      <SmallButton label="Share my Player ID" tone="gold" onPress={share} />
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ headerShown: true, title: "Friends", headerBackTitle: "Lobby" }} />
      <SectionList
        className="flex-1 bg-background"
        sections={sections}
        keyExtractor={(p) => p.playerId}
        renderItem={({ item }) => row(item)}
        renderSectionHeader={({ section }) => <Text className="bg-background pb-stack pt-item text-[13px] font-semibold text-muted-foreground">{section.title}</Text>}
        ItemSeparatorComponent={() => <View style={{ height: space.stack }} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingTop: space.stack, paddingBottom: insets.bottom + space.group }]}
      />
    </KeyboardAvoidingView>
  );
}
