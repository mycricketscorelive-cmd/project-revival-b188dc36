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
import { addGreen, countHand, saveMatch, useStore } from "@/lib/store";
import { seededLook } from "@/lib/avatar";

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
      t = setTimeout(() => saveMatch(act(m, botAction(m, currentSeat(m), Math.random))), s.fastBots ? 500 : 1800);
    } else if (m.phase === "result") {
      const skipped = m.result?.outcome.type === "skip";
      t = setTimeout(() => saveMatch(next(m, Math.random)), skipped ? (s.fastBots ? 600 : 1000) : s.fastBots ? 1500 : 2400);
    }
    return () => clearTimeout(t);
  }, [m, s.fastBots]);

  // An idle seat is skipped, and an idle showdown passes, so a table never stalls.
  useEffect(() => {
    if (!m) return;
    setTimer(m.phase === "turn" || m.phase === "r6pick" ? { key: turnKey, at: new Date(Date.now() + TURN_MS) } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnKey]);

  if (!m) return <Redirect href="/play" />;

  const play = (action: Action) => {
    const after = act(m, action);
    if (action.type === "skip") tick();
    else if (after.result?.outcome.won) success();
    else impact();
    if (after.result) countHand(after.result.outcome);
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
      stack: seat.isBot ? m.mode.ante * 24 : seat.stack,
      lossStreak: seat.lossStreak,
    }));
    saveMatch(next(createMatch(m.mode, m.difficulty, players, Math.random), Math.random));
    impact();
  };

  const canAgain = m.seats[0].stack >= m.mode.ante;

  return (
    <TableView
      m={m}
      hue={s.profile.avatar}
      faces={m.seats.map((seat, i) => (i === 0 ? { look: s.profile.look, photo: s.profile.photoUrl } : { look: seededLook(seat.name) }))}
      coin="practice"
      pace={s.fastBots ? { result: 1500, skip: 600 } : { result: 2400, skip: 1000 }}
      deadline={timer?.key === turnKey && (yourTurn || m.phase === "r6pick") ? timer.at : null}
      clock={timer?.key === turnKey ? { endsAt: timer.at.getTime(), total: TURN_MS } : null}
      hints={s.hints}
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
