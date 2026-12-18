import { Redirect, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { BigButton, TableView } from "@/components/game/TableView";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { botAction, botShowdownChoice } from "@/lib/game/bots";
import { act, createMatch, currentSeat, next, type R6Choice, resolveShowdown } from "@/lib/game/match";
import type { Action } from "@/lib/game/rules";
import { impact, success, tick } from "@/lib/haptics";
import { addGreen, BOT_STACK, saveMatch, useStore } from "@/lib/store";
import { avatarHues } from "@/lib/theme";

const TURN_MS = 45000;
const TIP = 5;

/** The practice table: computer opponents, played and kept on this phone. */
export default function Table() {
  const router = useRouter();
  const s = useStore();
  const m = s.match;
  const [timer, setTimer] = useState<{ key: string; at: Date } | null>(null);
  const toast = useToast();

  const turnKey = m ? `${m.round}-${m.turn}-${m.phase}` : "";
  const yourTurn = !!m && m.phase === "turn" && currentSeat(m) === 0;

  // Opponents play on their own, and every result stays up long enough to read.
  useEffect(() => {
    if (!m) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    if (m.phase === "turn" && m.seats[currentSeat(m)].isBot) {
      t = setTimeout(() => saveMatch(act(m, botAction(m, currentSeat(m), Math.random))), 1100);
    } else if (m.phase === "result") {
      t = setTimeout(() => saveMatch(next(m, Math.random)), m.result?.outcome.type === "skip" ? 900 : 2000);
    }
    return () => clearTimeout(t);
  }, [m]);

  // An idle seat is skipped, and an idle showdown passes, so a table never stalls.
  useEffect(() => {
    if (!m) return;
    setTimer(yourTurn || m.phase === "r6pick" ? { key: turnKey, at: new Date(Date.now() + TURN_MS) } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnKey]);

  if (!m) return <Redirect href="/practice" />;

  const play = (action: Action) => {
    const after = act(m, action);
    if (action.type === "skip") tick();
    else if (after.result?.outcome.won) success();
    else impact();
    saveMatch(after);
  };

  const lock = (picked: R6Choice) => {
    const choices = m.r6!.seats.map((seat, i) => (i === 0 ? picked : botShowdownChoice(m, seat.a, Math.random)));
    const done = resolveShowdown(m, choices);
    if (done.r6!.seats[0].won) success();
    else impact();
    saveMatch(done);
  };

  const tip = () => {
    if (!addGreen(-TIP)) {
      toast.show({ message: "Not enough coins to tip" });
      return;
    }
    impact();
    toast.show({ message: `Tipped the dealer ${TIP}`, action: { label: "Undo", onPress: () => addGreen(TIP) } });
  };

  const again = () => {
    const players = m.seats.map((seat) => ({
      name: seat.name,
      isBot: seat.isBot,
      stack: seat.isBot ? BOT_STACK : seat.stack,
      lossStreak: seat.lossStreak,
    }));
    saveMatch(next(createMatch(m.mode, m.difficulty, players, Math.random), Math.random));
    impact();
  };

  const canAgain = m.seats[0].stack >= m.mode.ante;

  return (
    <TableView
      m={m}
      hue={avatarHues[s.profile.avatar]}
      deadline={timer?.key === turnKey ? timer.at : null}
      onAct={play}
      onLock={lock}
      onTimeout={() => (m.phase === "r6pick" ? lock("none") : play({ type: "skip" }))}
      onDeal={() => (impact(), saveMatch(next(m, Math.random)))}
      menu={[
        { label: "Payouts", icon: "questionmark.circle", onPress: () => router.push("/rules") },
        { label: `Tip the dealer ${TIP}`, icon: "gift", onPress: tip },
      ]}
      footer={
        <View className="gap-stack">
          {canAgain ? (
            <BigButton label={`PLAY AGAIN · ${m.mode.ante}`} onPress={again} />
          ) : (
            <Text className="text-center text-[15px] text-muted-foreground">
              A seat costs {m.mode.ante}. Claim your hourly coins to play again.
            </Text>
          )}
          <BigButton label="BACK TO TABLES" kind={canAgain ? "quiet" : "primary"} onPress={() => router.back()} />
        </View>
      }
    />
  );
}
