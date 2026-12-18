import { Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, ScrollView, Text as RNText, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Coins } from "@/components/game/Coins";
import { Rail } from "@/components/game/Rail";
import { Tile } from "@/components/game/Tile";
import { Countdown, HeaderActions } from "@/components/native";
import type { HeaderMenuItem } from "@/components/native/types";
import { Text } from "@/components/ui/Text";
import { currentSeat, legalFor, type Match, type R6Choice } from "@/lib/game/match";
import { type Action, bucketOdds, BUCKETS, MAIN_ROUNDS, type Outcome, roundClockwise, SPECIALS, squeezeStake } from "@/lib/game/rules";
import { tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { font, space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function describe(o: Outcome, who: string): string {
  if (o.type === "skip") return `${who} skipped`;
  if (!o.won) return o.returned > 0 ? `${o.drawn} missed, ${o.returned} came back` : `${o.drawn} missed`;
  if (o.specials.length > 0) return `${o.specials.map((id) => SPECIALS[id].name).join(" + ")}: the whole pot`;
  if (o.type !== "bet") return `${o.drawn} landed inside`;
  return o.tier === "FULL"
    ? `${o.drawn} landed: same kind and prime`
    : o.tier === "THIRD"
      ? `${o.drawn} landed with a bonus`
      : `${o.drawn} landed inside`;
}

export function BigButton({
  label,
  onPress,
  kind = "primary",
  className,
}: {
  label: string;
  onPress: () => void;
  kind?: "primary" | "tinted" | "quiet";
  className?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className={cn(
        "min-h-[56px] items-center justify-center rounded-control px-item active:opacity-80",
        kind === "primary" ? "bg-primary" : kind === "tinted" ? "bg-primary/15" : "bg-secondary",
        className,
      )}
    >
      <RNText
        style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 1 }}
        className={kind === "primary" ? "text-primary-foreground" : kind === "tinted" ? "text-primary" : "text-foreground"}
      >
        {label}
      </RNText>
    </Pressable>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={cn(
        "min-h-[44px] min-w-[56px] items-center justify-center rounded-control px-item active:opacity-70",
        selected ? "bg-primary" : "bg-secondary",
      )}
    >
      <Text className={cn("text-[15px] font-semibold", selected ? "text-primary-foreground" : "text-foreground")}>{label}</Text>
    </Pressable>
  );
}

function Seats({ m, active, hue, gone }: { m: Match; active: number; hue: string; gone: boolean[] }) {
  return (
    <View className="flex-row flex-wrap justify-center gap-y-item">
      {m.seats.map((seat, i) => (
        <View key={i} style={{ width: `${100 / Math.min(m.seats.length, 5)}%` }} className="items-center gap-inline">
          <View
            style={i === 0 && i !== active ? { backgroundColor: hue } : undefined}
            className={cn(
              "h-[44px] w-[44px] items-center justify-center rounded-full",
              i === active ? "bg-primary" : "bg-secondary",
            )}
          >
            <RNText
              style={{ fontFamily: font.display, fontSize: 22 }}
              className={i === active ? "text-primary-foreground" : i === 0 ? "text-background" : "text-foreground"}
            >
              {seat.name[0].toUpperCase()}
            </RNText>
          </View>
          <Text numberOfLines={1} className={cn("text-[13px]", i === active ? "font-semibold text-foreground" : "text-muted-foreground")}>
            {seat.name}
          </Text>
          {gone[i] ? <Text className="text-[13px] text-muted-foreground">Left</Text> : <Coins amount={seat.stack} size={17} />}
        </View>
      ))}
    </View>
  );
}

export type TableMenuItem = HeaderMenuItem;

export interface TableViewProps {
  /** The match as the player sees it; seat 0 is the player. */
  m: Match;
  /** The player's seat colour. */
  hue: string;
  /** When the player's turn or showdown pick runs out. */
  deadline: Date | null;
  onAct: (action: Action) => void;
  onLock: (choice: R6Choice) => void;
  /** Runs when the countdown ends. */
  onTimeout: () => void;
  /** Deals round 1 from the toss; without it the table deals by itself. */
  onDeal?: () => void;
  /** The showdown path the player has locked, when the table waits for the others. */
  locked?: R6Choice | null;
  /** Seats whose player left the table. */
  gone?: boolean[];
  menu: TableMenuItem[];
  /** The buttons under a finished match. */
  footer: ReactNode;
}

/** The table itself: seats, pot, tiles and the player's controls. Practice and city tables both draw it. */
export function TableView({ m, hue, deadline, onAct, onLock, onTimeout, onDeal, locked = null, gone = [], menu, footer }: TableViewProps) {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const [stake, setStake] = useState(4);
  const [step, setStep] = useState(10);
  const [choice, setChoice] = useState<R6Choice>("none");

  const turnKey = `${m.round}-${m.turn}-${m.phase}`;
  const yourTurn = m.phase === "turn" && currentSeat(m) === 0;

  // Each new decision starts from a sensible default.
  useEffect(() => {
    if (yourTurn) {
      const legal = legalFor(m, 0);
      setStake(clamp(Math.round(m.pot / 4), legal.minStake, Math.max(legal.minStake, legal.maxStake)));
      setStep(legal.squeezeSteps[0] ?? 10);
    }
    if (m.phase === "r6pick") {
      const odds = bucketOdds(m.r6!.seats[0].a);
      let best = 0;
      odds.forEach((p, i) => {
        if (p * BUCKETS[i].mult > odds[best] * BUCKETS[best].mult) best = i;
      });
      // A long shot defaults to the pass, which is the likelier way to win.
      setChoice(odds[best] >= 0.25 ? best : "none");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnKey]);

  const play = onAct;
  const lock = (picked: R6Choice = choice) => onLock(picked);

  const active = m.phase === "result" ? m.result!.seat : m.phase === "turn" ? currentSeat(m) : -1;
  const title =
    m.phase === "over" ? "Match over" : m.phase === "r6pick" ? "Showdown" : m.phase === "toss" ? "Start toss" : `Round ${m.round} of ${MAIN_ROUNDS}`;
  const you = m.seats[0];

  let stage: React.ReactNode;
  let controls: React.ReactNode;

  if (m.phase === "toss") {
    const winner = m.seats[m.tossWinner];
    stage = (
      <View className="items-center gap-inset">
        <View className="flex-row flex-wrap justify-center gap-item">
          {m.seats.map((seat, i) => (
            <View key={i} className="items-center gap-stack">
              <Tile value={seat.toss} size="md" tone={i === m.tossWinner ? "brass" : "ivory"} />
              <Text className="text-[13px] text-muted-foreground">{seat.name}</Text>
            </View>
          ))}
        </View>
        <Text className="text-center text-[17px]">
          {m.tossWinner === 0 ? "You drew highest and start round 1" : `${winner.name} drew highest and starts round 1`}
        </Text>
      </View>
    );
    controls = onDeal ? (
      <BigButton label="DEAL ROUND 1" onPress={onDeal} />
    ) : (
      <Text className="text-center text-[15px] text-muted-foreground">Dealing round 1</Text>
    );
  } else if (m.phase === "turn" || m.phase === "result") {
    const seat = m.seats[active];
    const outcome = m.phase === "result" ? m.result!.outcome : undefined;
    // Another player's tiles stay face down until their bet turns them over.
    const shown = seat.hand !== undefined && (active === 0 || (outcome !== undefined && outcome.type !== "skip"));
    const [low, high] = seat.hand ?? [0, 0];
    const legal = legalFor(seat.hand ? m : { ...m, seats: m.seats.map((x, i) => (i === active ? { ...x, hand: [0, 0] as [number, number] } : x)) }, active);
    stage = (
      <View className="gap-inset">
        <View className="min-h-[108px] flex-row items-center justify-between">
          <Tile value={shown ? low : undefined} />
          <View className="flex-1 items-center">
            {outcome?.drawn ? (
              <Animated.View key={`${turnKey}-${outcome.drawn}`} entering={ZoomIn.springify().dampingRatio(0.8).duration(400)}>
                <Tile value={outcome.drawn} size="md" tone={outcome.won ? "brass" : "miss"} label={`Drawn ${outcome.drawn}`} />
              </Animated.View>
            ) : active === 0 ? (
              <>
                <RNText style={{ fontFamily: font.display, fontSize: 34, lineHeight: 40 }} className="text-primary">
                  {Math.round(legal.chance * 100)}%
                </RNText>
                <Text className="text-[13px] text-muted-foreground">{legal.inside === 1 ? "1 number fits" : `${legal.inside} numbers fit`}</Text>
              </>
            ) : (
              <Text className="text-[15px] text-muted-foreground">{outcome ? "" : "Deciding"}</Text>
            )}
          </View>
          <Tile value={shown ? high : undefined} />
        </View>
        <Rail low={shown ? low : undefined} high={shown ? high : undefined} drawn={outcome?.drawn} />
        <View className="min-h-[52px] items-center gap-inline">
          {outcome ? (
            <>
              <Text className="text-center text-[17px] font-semibold">{describe(outcome, active === 0 ? "You" : seat.name)}</Text>
              {outcome.net !== 0 ? (
                <Coins amount={outcome.net} signed size={22} className={outcome.net > 0 ? "text-primary" : "text-destructive"} />
              ) : undefined}
            </>
          ) : (
            <>
              <Text className="text-center text-[17px] font-semibold">{active === 0 ? "Your turn" : `${seat.name}'s turn`}</Text>
              {yourTurn && deadline ? (
                <View className="flex-row items-baseline gap-inline">
                  <Text className="text-[13px] text-muted-foreground">Skips for you in</Text>
                  <Countdown to={deadline} size={13} color={c.mutedForeground} onEnd={onTimeout} />
                </View>
              ) : undefined}
            </>
          )}
        </View>
      </View>
    );

    if (yourTurn) {
      const squeeze = m.mode.ruleset === "all" && legal.inside === 1;
      const fine = legal.maxStake > 40 ? 5 : 1;
      const bet = clamp(stake, legal.minStake, Math.max(legal.minStake, legal.maxStake));
      const set = (v: number) => (tick(), setStake(clamp(Math.round(v), legal.minStake, legal.maxStake)));
      if (squeeze && legal.squeezeSteps.length > 0) {
        const sq = squeezeStake(m.pot, step);
        controls = (
          <View className="gap-item">
            <Text className="text-[15px] text-muted-foreground">
              Squeeze: only {low + 1} wins. Stake {sq} to get {sq * (1 + step / 10)} back and the whole pot. A miss returns nothing.
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.stack }}>
              {legal.squeezeSteps.map((p) => (
                <Chip key={p} label={`${p}%`} selected={p === step} onPress={() => (tick(), setStep(p))} />
              ))}
            </ScrollView>
            <View className="flex-row gap-stack">
              <BigButton label="SKIP" kind="quiet" className="flex-1" onPress={() => play({ type: "skip" })} />
              <BigButton label={`SQUEEZE ${sq}`} className="flex-[1.6]" onPress={() => play({ type: "squeeze", stepPct: step })} />
            </View>
          </View>
        );
      } else if (!legal.canBet) {
        controls = (
          <View className="gap-item">
            <Text className="text-[15px] text-muted-foreground">
              {legal.inside === 0
                ? "Nothing fits between your tiles this round."
                : squeeze
                  ? "You need more coins to squeeze this hand."
                  : "You need at least 4 coins to bet."}
            </Text>
            <BigButton label="SKIP" kind="quiet" onPress={() => play({ type: "skip" })} />
          </View>
        );
      } else {
        controls = (
          <View className="gap-item">
            <View className="flex-row items-center justify-between">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Lower stake"
                onPress={() => set(bet - fine)}
                className="h-[48px] w-[48px] items-center justify-center rounded-full bg-secondary active:opacity-70"
              >
                <SymbolView {...symbolProps("minus")} size={20} tintColor={c.foreground} />
              </Pressable>
              <View className="items-center">
                <Text className="text-[13px] text-muted-foreground">Your stake</Text>
                <Coins amount={bet} size={34} />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Raise stake"
                onPress={() => set(bet + fine)}
                className="h-[48px] w-[48px] items-center justify-center rounded-full bg-secondary active:opacity-70"
              >
                <SymbolView {...symbolProps("plus")} size={20} tintColor={c.foreground} />
              </Pressable>
            </View>
            <View className="flex-row gap-stack">
              {(
                [
                  ["Min", legal.minStake],
                  ["¼ pot", m.pot / 4],
                  ["½ pot", m.pot / 2],
                  ["Max", legal.maxStake],
                ] as const
              ).map(([label, v]) => (
                <View key={label} className="flex-1">
                  <Chip label={label} selected={clamp(Math.round(v), legal.minStake, legal.maxStake) === bet} onPress={() => set(v)} />
                </View>
              ))}
            </View>
            <View className="flex-row gap-stack">
              <BigButton label="SKIP" kind="quiet" className="flex-1" onPress={() => play({ type: "skip" })} />
              {legal.canRisk ? (
                <BigButton label={`RISK ×${legal.riskMult}`} kind="tinted" className="flex-1" onPress={() => play({ type: "risk", stake: bet })} />
              ) : undefined}
              <BigButton label={`BET ${bet}`} className="flex-[1.4]" onPress={() => play({ type: "bet", stake: bet })} />
            </View>
            {legal.canRisk ? (
              <Text className="text-[13px] text-muted-foreground">
                Risk pays {legal.riskMult}× your stake from the house and returns half on a miss.
              </Text>
            ) : undefined}
          </View>
        );
      }
    } else if (active !== 0 && you.hand) {
      controls = (
        <View className="flex-row items-center gap-item">
          <Tile value={you.hand[0]} size="sm" />
          <Tile value={you.hand[1]} size="sm" />
          <Text className="flex-1 text-[15px] text-muted-foreground">
            {you.last ? describe(you.last, "You") : "Your tiles this round"}
          </Text>
        </View>
      );
    }
  } else if (m.phase === "r6pick") {
    const mine = m.r6!.seats[0];
    const odds = bucketOdds(mine.a);
    const options: { value: R6Choice; label: string; pays: string }[] = [
      ...BUCKETS.map((b, i) => ({ value: i as R6Choice, label: `Lowest total ${b.label}`, pays: `×${b.mult} · ${Math.round(odds[i] * 100)}%` })),
      { value: "none", label: "Pass and swap in the reserve", pays: "1 in 3" },
    ];
    stage = (
      <View className="gap-inset">
        <View className="flex-row items-end justify-center gap-item">
          <Tile value={mine.a} label={`Your close tile, ${mine.a}`} />
          <Tile size="md" label="Second close tile, face down" />
          <Tile size="md" label="Reserve tile, face down" />
        </View>
        <Text className="text-center text-[15px] text-muted-foreground">
          You have seen one close tile. Call where your lowest pair total will land, or pass.
        </Text>
        {deadline && locked === null ? (
          <View className="flex-row items-baseline justify-center gap-inline">
            <Text className="text-[13px] text-muted-foreground">Passes for you in</Text>
            <Countdown to={deadline} size={13} color={c.mutedForeground} onEnd={onTimeout} />
          </View>
        ) : undefined}
        <View>
          {options.map((o, i) => {
            const selected = o.value === (locked ?? choice);
            return (
              <Pressable
                key={o.label}
                accessibilityRole="radio"
                accessibilityState={{ selected, disabled: locked !== null }}
                disabled={locked !== null}
                onPress={() => (tick(), setChoice(o.value))}
                className={cn(
                  "min-h-[52px] flex-row items-center gap-item rounded-control px-item active:opacity-70",
                  selected ? "bg-primary" : i > 0 && options[i - 1].value !== choice ? "border-t-hairline border-border" : "",
                )}
              >
                <Text className={cn("flex-1 text-[17px]", selected ? "font-semibold text-primary-foreground" : "text-foreground")}>
                  {o.label}
                </Text>
                <Text className={cn("text-[15px]", selected ? "font-semibold text-primary-foreground" : "text-muted-foreground")}>
                  {o.pays}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
    controls =
      locked !== null ? (
        <Text className="text-center text-[15px] text-muted-foreground">Locked in. Waiting for the other players.</Text>
      ) : (
        <BigButton label="LOCK IN" onPress={() => lock()} />
      );
  } else {
    const net = you.stack - you.start;
    stage = (
      <View className="gap-inset">
        <RNText style={{ fontFamily: font.display, fontSize: 17, letterSpacing: 3 }} className="text-center text-primary">
          VAULT 40
        </RNText>
        <View className="items-center gap-inline">
          <Text className="text-[15px] text-muted-foreground">You leave the table with</Text>
          <Coins amount={you.stack} size={64} />
          <Coins amount={net} signed size={22} className={net > 0 ? "text-primary" : net < 0 ? "text-destructive" : ""} />
        </View>
        <Text className="text-center text-[17px]">{m.ending}</Text>
        {m.r6 ? (
          <View>
            {m.r6.seats.map((r, i) => (
              <View key={i} className={cn("min-h-[52px] flex-row items-center gap-item py-stack", i > 0 && "border-t-hairline border-border")}>
                <Text numberOfLines={1} className="w-[72px] text-[15px] font-semibold">{m.seats[i].name}</Text>
                <Text className="flex-1 text-[15px] text-muted-foreground">
                  {r.choice === undefined
                    ? "Left before the showdown"
                    : r.choice === "none"
                    ? r.d
                      ? `Swapped to ${Math.min(r.b, r.c)} and ${Math.max(r.b, r.c)}, drew ${r.d}`
                      : "Passed, not played"
                    : `Called ${BUCKETS[r.choice as number].label}: ${r.a}, ${r.b}, drew ${r.d}, lowest ${r.least}`}
                </Text>
                {r.payout ? <Coins amount={r.payout} signed size={17} className="text-primary" /> : undefined}
              </View>
            ))}
          </View>
        ) : undefined}
      </View>
    );
    controls = footer;
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title, headerBackTitle: "Tables" }} />
      <HeaderActions
        actions={[
          {
            icon: "ellipsis.circle",
            label: "More",
            menu,
          },
        ]}
      />
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          readable,
          { flexGrow: 1, paddingHorizontal: space.margin, paddingTop: space.item, paddingBottom: insets.bottom + space.inset },
        ]}
      >
        <View className="flex-1 justify-between gap-group">
          <View className="gap-group">
            <Seats m={m} active={active} hue={hue} gone={gone} />
            {m.phase === "over" ? undefined : (
              <View className="items-center">
                <Text className="text-[13px] text-muted-foreground">
                  {m.phase === "r6pick" ? "Final pot" : m.sidePot > 0
                      ? `Pot, plus ${m.sidePot} held for the showdown`
                      : m.seats.length > 5 && m.phase !== "toss"
                        ? `Pot · playing ${roundClockwise(m.seats.length, m.round) ? "clockwise" : "counter-clockwise"}`
                        : "Pot"}
                </Text>
                <RNText
                  accessibilityLabel={`Pot ${m.pot} coins`}
                  style={{ fontFamily: font.display, fontSize: 72, lineHeight: 84, letterSpacing: -1, fontVariant: ["tabular-nums"] }}
                  className="text-primary"
                >
                  {(m.phase === "r6pick" ? m.r6!.finalPot : m.pot).toLocaleString()}
                </RNText>
              </View>
            )}
            {stage}
          </View>
          {controls}
        </View>
      </ScrollView>
    </>
  );
}
