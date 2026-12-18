import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Share, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/game/Avatar";
import { Coins } from "@/components/game/Coins";
import { BigButton, TableView } from "@/components/game/TableView";
import { Countdown } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { actAtTable, ApiError, getTable, joinCity, leaveTable, pickAtTable, startFriendsTable } from "@/lib/api.gen";
import { ALONE_ASK_MS, cityById, MIN_PLAYERS, seatCost } from "@/lib/game/cities";
import { TIMING } from "@/lib/game/online";
import type { R6Choice } from "@/lib/game/match";
import type { Action } from "@/lib/game/rules";
import { impact, success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { facesOf, goneSeats, lockedPick, modeFor, type OnlineTable, toMatch } from "@/lib/online-view";
import { countCityMatch, countHand, useStore } from "@/lib/store";
import { font, space, useThemeColors } from "@/lib/theme";

const POLL_MS = 1000;

/** A city table: real players, run by the server. This screen only shows the player's view and sends their moves. */
export default function OnlineTableScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const s = useStore();
  const [table, setTable] = useState<OnlineTable | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  // How long the player has agreed to keep waiting alone.
  const [askAfter, setAskAfter] = useState(ALONE_ASK_MS);
  const [waited, setWaited] = useState(0);
  // The server's clock minus this phone's, so countdowns end when the server says.
  const skew = useRef(0);
  const seenResult = useRef("");

  const take = useCallback((next: OnlineTable) => {
    skew.current = next.now - Date.now();
    setFailed(false);
    setTable(next);
  }, []);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      take(await getTable({ id }));
    } catch {
      setFailed(true);
    }
  }, [id, take]);

  const live = table === null || table.status === "waiting" || table.status === "playing";

  // The table moves on the server; ask again every second while it is open.
  useEffect(() => {
    if (!live) return;
    let stopped = false;
    let t: ReturnType<typeof setTimeout> | undefined;
    const loop = async () => {
      await refresh();
      if (!stopped) t = setTimeout(loop, POLL_MS);
    };
    loop();
    return () => {
      stopped = true;
      clearTimeout(t);
    };
  }, [live, refresh]);

  const game = table?.game ?? null;

  // A tap you can feel when your own bet lands or misses.
  useEffect(() => {
    if (!game?.result || game.result.seat !== game.you) return;
    const key = `${game.round}-${game.turn}`;
    if (seenResult.current === key) return;
    seenResult.current = key;
    const o = game.result.outcome;
    countHand(o);
    if (o.type === "skip") tick();
    else if (o.won) success();
    else impact();
  }, [game]);

  // A match played to the finish counts towards the player's level, once.
  const finished = table?.status === "over" && game ? game.seats[game.you] : null;
  useEffect(() => {
    if (id && finished) countCityMatch(id, finished.stack - finished.start);
  }, [id, finished]);

  const waitingSince = table?.waiting?.since ?? null;
  useEffect(() => {
    if (waitingSince === null) return;
    const t = setInterval(() => setWaited(Date.now() + skew.current - waitingSince), 1000);
    return () => clearInterval(t);
  }, [waitingSince]);

  const send = async (call: () => Promise<OnlineTable>) => {
    if (busy) return;
    setBusy(true);
    try {
      take(await call());
    } catch (e) {
      toast.show({ message: e instanceof ApiError && e.status === 409 ? "That move was not accepted. The table has moved on." : "That did not reach the table. Try again." });
      refresh();
    } finally {
      setBusy(false);
    }
  };

  const act = (action: Action) => id && send(() => actAtTable({ id, action }));
  const pick = (choice: R6Choice) => id && send(() => pickAtTable({ id, bucket: choice === "none" ? -1 : choice }));
  const leave = async () => {
    if (!id) return;
    setConfirmLeave(false);
    await send(() => leaveTable({ id }));
    router.back();
  };

  const again = async () => {
    if (!table || busy) return;
    if (table.friends) {
      // A friends table is opened afresh by whoever hosts next.
      router.replace("/custom");
      return;
    }
    setBusy(true);
    try {
      const { tableId } = await joinCity({ city: table.city });
      router.replace({ pathname: "/online", params: { id: tableId } });
    } catch (e) {
      toast.show({
        message: e instanceof ApiError && e.status === 409 ? `You need ${seatCost(modeFor(table))} coins for a seat here.` : "Could not take a seat. Try again.",
      });
    } finally {
      setBusy(false);
    }
  };

  const city = table?.friends ? "Friends table" : table ? (cityById(table.city)?.name ?? "City table") : "City table";
  const start = () => id && send(() => startFriendsTable({ id }));
  const invite = async (code: string) => {
    try {
      await Share.share({ message: `Join my Vault 40 table. Open Play, choose Friends and enter the code ${code}.` });
    } catch {
      toast.show({ message: `Tell your friends the code ${code}` });
    }
  };

  if (table && game && (table.status === "playing" || table.status === "over")) {
    const mode = modeFor(table);
    const m = toMatch(game, mode);
    const locked = lockedPick(game);
    const yourTurn = game.phase === "turn" && game.order[game.turn] === game.you;
    const deadline =
      game.deadlineAt !== null && (yourTurn || (game.phase === "r6pick" && locked === null))
        ? new Date(game.deadlineAt - skew.current)
        : null;
    const stack = m.seats[0]?.stack ?? 0;
    const put = Math.max(0, (m.seats[0]?.start ?? 0) - stack);
    return (
      <>
        <TableView
          m={m}
          hue={s.profile.avatar}
          faces={facesOf(game)}
          coin="real"
          pace={{ result: TIMING.result, skip: TIMING.skipResult }}
          deadline={deadline}
          clock={game.deadlineAt !== null && game.phase === "turn" ? { endsAt: game.deadlineAt - skew.current, total: TIMING.turn } : null}
          hints={s.hints}
          onAct={act}
          onLock={pick}
          onTimeout={refresh}
          locked={locked}
          gone={goneSeats(game)}
          menu={[
            { label: "Payouts", icon: "questionmark.circle", onPress: () => router.push("/rules") },
            ...(table.status === "playing"
              ? [{ label: "Leave table", icon: "rectangle.portrait.and.arrow.right" as const, destructive: true, onPress: () => setConfirmLeave(true) }]
              : []),
          ]}
          footer={
            <View className="gap-stack">
              <BigButton label={table.friends ? "NEW FRIENDS TABLE" : `PLAY AGAIN · ${mode.ante}`} onPress={again} />
              <BigButton label="BACK TO TABLES" kind="quiet" onPress={() => router.back()} />
            </View>
          }
        />
        {confirmLeave ? (
          <View
            style={{ paddingBottom: insets.bottom + space.inset, borderTopColor: c.border }}
            className="absolute bottom-0 left-0 right-0 gap-item border-t-hairline bg-card px-margin pt-inset"
          >
            <Text className="text-[17px] font-semibold">Leave this match?</Text>
            <Text className="text-[15px] text-muted-foreground">
              {put > 0
                ? `The ${put.toLocaleString()} you have put into this match stays in the pot for the players who stay. `
                : "You are ahead, and you keep what you have won. "}
              You leave with {stack.toLocaleString()} coins, your seat is skipped for the rest of the match, and you cannot come back to it.
            </Text>
            <View className="flex-row gap-stack">
              <BigButton label="STAY" kind="quiet" className="flex-1" onPress={() => setConfirmLeave(false)} />
              <BigButton label="LEAVE" className="flex-1" onPress={leave} />
            </View>
          </View>
        ) : undefined}
      </>
    );
  }

  const waiting = table?.status === "waiting" ? table.waiting : null;
  const alone = !!waiting && waiting.players.length < MIN_PLAYERS;
  const asking = alone && waited >= askAfter;

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: city, headerBackTitle: "Tables" }} />
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { flexGrow: 1, paddingHorizontal: space.margin, paddingTop: space.item, paddingBottom: insets.bottom + space.inset }]}
      >
        {table === null ? (
          failed ? (
            <View className="mt-group gap-item">
              <Text className="text-[17px]">The table could not be reached.</Text>
              <BigButton label="TRY AGAIN" onPress={refresh} />
            </View>
          ) : (
            <View className="mt-group gap-item">
              <View className="h-[40px] w-[220px] rounded-control bg-muted" />
              <View className="h-[20px] w-[160px] rounded-control bg-muted" />
              <View className="mt-group h-[60px] rounded-control bg-muted" />
              <View className="h-[60px] rounded-control bg-muted" />
            </View>
          )
        ) : waiting ? (
          <View className="flex-1 justify-between gap-group">
            <View className="mt-inset">
              {table.friends ? (
                <View className="items-center gap-stack rounded-card bg-card p-inset">
                  <Text className="text-[13px] text-muted-foreground">INVITE CODE</Text>
                  <RNText selectable accessibilityLabel={`Invite code ${table.friends.code.split("").join(" ")}`} style={{ fontFamily: font.display, fontSize: 56, lineHeight: 62, letterSpacing: 8 }} className="text-primary">
                    {table.friends.code}
                  </RNText>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => invite(table.friends?.code ?? "")}
                    className="min-h-[44px] items-center justify-center rounded-control bg-primary/15 px-inset active:opacity-70"
                  >
                    <Text className="text-[15px] font-semibold text-primary">Share the code</Text>
                  </Pressable>
                  <Text className="text-center text-[13px] text-muted-foreground">
                    Friends open Play, choose Friends and type this code. {waiting.players.length} of {table.friends.seats} seated.
                  </Text>
                </View>
              ) : (
                <>
                  <RNText style={{ fontFamily: font.display, fontSize: 56, lineHeight: 62, letterSpacing: -0.5 }} className="text-foreground">
                    {waiting.startsAt !== null ? "STARTING" : "WAITING"}
                  </RNText>
                  {waiting.startsAt !== null ? (
                    <View className="flex-row items-baseline gap-inline">
                      <Text className="text-[17px] text-muted-foreground">The toss is in</Text>
                      <Countdown to={new Date(waiting.startsAt - skew.current)} size={17} color={c.mutedForeground} onEnd={refresh} />
                    </View>
                  ) : (
                    <Text className="text-[17px] text-muted-foreground">
                      {asking ? "Nobody else has sat down yet." : "The match starts when a second player sits down. Real players only."}
                    </Text>
                  )}
                </>
              )}
              <View className="mt-group">
                {waiting.players.map((name, i) => (
                  <View key={`${name}-${i}`} className={`min-h-[60px] flex-row items-center gap-item ${i > 0 ? "border-t-hairline border-border" : ""}`}>
                    <Avatar name={name} look={waiting.faces?.[i]?.look} photo={waiting.faces?.[i]?.photo} hue={(i + 2) % 6} size={44} />
                    <Text className="flex-1 text-[17px]">{name}</Text>
                    <Text className="text-[13px] text-muted-foreground">{table.friends && i === 0 ? "Host" : "Seated"}</Text>
                  </View>
                ))}
              </View>
              <View className="mt-group flex-row items-center gap-stack">
                <Text className="text-[15px] text-muted-foreground">Ante</Text>
                <Coins amount={modeFor(table).ante} size={17} kind="real" />
              </View>
              <Text className="mt-stack text-[13px] text-muted-foreground">
                Nothing is taken from your coins until the cards are dealt. Leaving now costs nothing.
              </Text>
            </View>
            <View className="gap-stack">
              {table.friends ? (
                table.friends.host ? (
                  waiting.players.length >= MIN_PLAYERS ? (
                    <BigButton label={`DEAL ${waiting.players.length} PLAYERS IN`} onPress={start} />
                  ) : (
                    <Text className="text-center text-[15px] text-muted-foreground">You can deal once a friend has sat down.</Text>
                  )
                ) : (
                  <Text className="text-center text-[15px] text-muted-foreground">Waiting for the host to deal.</Text>
                )
              ) : asking ? (
                <BigButton label="KEEP WAITING" onPress={() => setAskAfter(waited + ALONE_ASK_MS)} />
              ) : undefined}
              <BigButton label="LEAVE THE TABLE" kind={asking || table.friends ? "quiet" : "tinted"} onPress={leave} />
            </View>
          </View>
        ) : (
          <View className="mt-group gap-item">
            <Text className="text-[17px]">{table.notice ?? "You are no longer seated at this table."}</Text>
            <BigButton label="BACK TO TABLES" onPress={() => router.back()} />
          </View>
        )}
      </ScrollView>
    </>
  );
}
