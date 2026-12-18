import { Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { type ReactNode, useEffect, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, ScrollView, StyleSheet, Text as RNText, useWindowDimensions, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Coins } from "@/components/game/Coins";
import { Rail } from "@/components/game/Rail";
import { Tile } from "@/components/game/Tile";
import { Countdown, HeaderActions } from "@/components/native";
import type { HeaderMenuItem } from "@/components/native/types";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { Text } from "@/components/ui/Text";
import { currentSeat, legalFor, type Match, type R6Choice } from "@/lib/game/match";
import { type Action, bucketOdds, BUCKETS, MAIN_ROUNDS, type Outcome, SPECIALS, squeezeStake } from "@/lib/game/rules";
import { tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { sound } from "@/lib/sound";
import { symbolProps } from "@/lib/symbols";
import { font, space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** One key per hand in play, so a new hand turns its cards over afresh. */
const turnKeyOf = (m: Match) => `${m.round}-${m.turn}`;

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

type Point = { x: number; y: number };

/** Where each seat sits around the felt, the player at the bottom and the rest in turn around the rail. */
function seatPoints(n: number, w: number, h: number): Point[] {
  const rx = w / 2 - 36;
  const ry = h / 2 - 54;
  // Walk the oval in small steps so the seats are the same distance apart along the rail, whatever its shape.
  const steps = 360;
  const walk: (Point & { run: number })[] = [];
  let run = 0;
  for (let k = 0; k <= steps; k++) {
    const angle = Math.PI / 2 + (2 * Math.PI * k) / steps;
    const at = { x: w / 2 + rx * Math.cos(angle), y: h / 2 + ry * Math.sin(angle) };
    const before = walk[k - 1];
    if (before) run += Math.hypot(at.x - before.x, at.y - before.y);
    walk.push({ ...at, run });
  }
  return Array.from({ length: n }, (_, i) => {
    const want = (run * i) / n;
    const hit = walk.find((p) => p.run >= want) ?? walk[0]!;
    return { x: hit.x, y: hit.y };
  });
}

const AVATAR = 46;
const RING = 58;
/** The avatar's centre, measured from the seat's own anchor point. */
const AVATAR_LIFT = 18;

/** Something small that travels across the felt once: a dealt card or a coin. */
function Flight({ from, to, delay = 0, duration = 420, children }: { from: Point; to: Point; delay?: number; duration?: number; children: ReactNode }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withTiming(1, { duration, easing: Easing.out(Easing.cubic) }));
  }, [delay, duration, p]);
  const style = useAnimatedStyle(() => ({
    position: "absolute" as const,
    left: 0,
    top: 0,
    opacity: p.value <= 0 ? 0 : p.value > 0.85 ? (1 - p.value) / 0.15 : 1,
    transform: [
      { translateX: from.x + (to.x - from.x) * p.value },
      { translateY: from.y + (to.y - from.y) * p.value },
      { rotate: `${p.value * 180}deg` },
    ],
  }));
  return (
    <Animated.View pointerEvents="none" style={style}>
      {children}
    </Animated.View>
  );
}

function CoinChip() {
  const c = useThemeColors();
  return <View style={{ width: 16, height: 16, borderRadius: 16, marginLeft: -8, marginTop: -8, backgroundColor: c.chip, borderColor: c.foreground, borderWidth: 2 }} />;
}

/** The time a seat has left, drawn as a ring that empties around the player whose turn it is. */
function TimerRing({ endsAt, total }: { endsAt: number; total: number }) {
  const c = useThemeColors();
  const [left, setLeft] = useState(() => Math.max(0, endsAt - Date.now()));
  useEffect(() => {
    setLeft(Math.max(0, endsAt - Date.now()));
    const t = setInterval(() => setLeft(Math.max(0, endsAt - Date.now())), 100);
    return () => clearInterval(t);
  }, [endsAt]);
  const r = (RING - 6) / 2;
  const round = 2 * Math.PI * r;
  const share = Math.min(1, left / total);
  return (
    <Svg width={RING} height={RING} accessible={false}>
      <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={c.border} strokeWidth={4} fill="none" />
      <Circle
        cx={RING / 2}
        cy={RING / 2}
        r={r}
        stroke={share < 0.25 ? c.destructive : c.primary}
        strokeWidth={4}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={`${round} ${round}`}
        strokeDashoffset={round * (1 - share)}
        transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
      />
    </Svg>
  );
}

/** The brass ring that travels from seat to seat as the turn passes. */
function TurnRing({ at, clock }: { at: Point | undefined; clock: TableClock | null }) {
  const c = useThemeColors();
  const x = useSharedValue(at?.x ?? 0);
  const y = useSharedValue(at?.y ?? 0);
  const shown = useSharedValue(at ? 1 : 0);
  useEffect(() => {
    shown.value = withTiming(at ? 1 : 0, { duration: 180 });
    if (!at) return;
    x.value = withSpring(at.x, { damping: 16, stiffness: 140 });
    y.value = withSpring(at.y, { damping: 16, stiffness: 140 });
  }, [at?.x, at?.y, shown, x, y]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({
    position: "absolute" as const,
    left: 0,
    top: 0,
    width: RING,
    height: RING,
    opacity: shown.value,
    transform: [{ translateX: x.value - RING / 2 }, { translateY: y.value - AVATAR_LIFT - RING / 2 }],
  }));
  return (
    <Animated.View pointerEvents="none" style={style}>
      {clock ? (
        <TimerRing endsAt={clock.endsAt} total={clock.total} />
      ) : (
        <View style={{ width: RING, height: RING, borderRadius: RING, borderWidth: 4, borderColor: c.primary }} />
      )}
    </Animated.View>
  );
}

function SeatMark({ m, i, at, active, hue, gone, inward }: { m: Match; i: number; at: Point; active: boolean; hue: string; gone: boolean; inward: 1 | -1 }) {
  const c = useThemeColors();
  const seat = m.seats[i];
  // Another player's cards stay face down until their bet turns them over.
  const open = i === 0 || (seat.last !== undefined && seat.last.type !== "skip");
  const cards =
    m.phase === "toss" ? (
      <Tile value={seat.toss} size="xs" tone={i === m.tossWinner ? "brass" : "ivory"} />
    ) : seat.hand && (m.phase === "turn" || m.phase === "result") ? (
      <Animated.View key={`hand-${m.round}`} entering={FadeIn.delay(260 + i * 140).duration(160)} style={{ flexDirection: "row" }}>
        <View style={{ transform: [{ rotate: "-6deg" }] }}>
          <Tile value={open ? seat.hand[0] : undefined} size="xs" />
        </View>
        <View style={{ marginLeft: -10, transform: [{ rotate: "6deg" }] }}>
          <Tile value={open ? seat.hand[1] : undefined} size="xs" />
        </View>
      </Animated.View>
    ) : undefined;
  return (
    <View
      accessible
      accessibilityLabel={`${i === 0 ? "You" : seat.name}, ${gone ? "left the table" : `${seat.stack} coins`}${active ? ", playing now" : ""}`}
      style={{ position: "absolute", left: at.x - 38, top: at.y - AVATAR_LIFT - AVATAR / 2, width: 76, opacity: gone ? 0.45 : 1 }}
      className="items-center"
    >
      <View
        style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR, borderWidth: 2, borderColor: c.border, backgroundColor: i === 0 ? hue : c.secondary }}
        className="items-center justify-center"
      >
        <RNText allowFontScaling={false} style={{ fontFamily: font.display, fontSize: 24, lineHeight: 28 }} className={i === 0 ? "text-background" : "text-foreground"}>
          {(seat.name[0] ?? "P").toUpperCase()}
        </RNText>
      </View>
      {/* The seat's two cards lie beside it, on the side nearer the middle of the table. */}
      <View style={{ position: "absolute", top: (AVATAR - 33) / 2, ...(inward === 1 ? { left: 38 + AVATAR / 2 + 2 } : { right: 38 + AVATAR / 2 + 2 }) }}>{cards}</View>
      <View className={cn("mt-[-4px] items-center rounded-control px-[6px] py-[1px]", active ? "bg-primary" : "bg-background")}>
        <Text numberOfLines={1} className={cn("text-[12px] font-semibold", active ? "text-primary-foreground" : "text-foreground")}>
          {i === 0 ? "You" : seat.name}
        </Text>
        {gone ? (
          <Text className={cn("text-[12px]", active ? "text-primary-foreground" : "text-muted-foreground")}>Left</Text>
        ) : (
          <Coins amount={seat.stack} size={13} className={active ? "text-primary-foreground" : undefined} />
        )}
      </View>
    </View>
  );
}

/** The oval table: a wooden rail around green felt, seats on the rail, the pot and the cards in play in the middle. */
function Felt({
  m,
  height,
  active,
  hue,
  gone,
  clock,
  children,
}: {
  m: Match;
  height: number;
  active: number;
  hue: string;
  gone: boolean[];
  clock: TableClock | null;
  children: ReactNode;
}) {
  const c = useThemeColors();
  const [w, setW] = useState(0);
  const points = w > 0 ? seatPoints(m.seats.length, w, height) : [];
  const centre = { x: w / 2, y: height / 2 };
  const outcome = m.phase === "result" ? m.result?.outcome : undefined;
  const bet = outcome && outcome.type !== "skip" ? outcome : undefined;
  const from = points[active];
  return (
    <View style={{ height }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View
        style={{ position: "absolute", left: 22, right: 22, top: 26, bottom: 30, borderRadius: 999, backgroundColor: c.railDeep, padding: 4 }}
      >
        <View style={{ flex: 1, borderRadius: 999, backgroundColor: c.rail, padding: 9 }}>
          <LinearGradient colors={[c.felt, c.feltDeep]} style={{ flex: 1, borderRadius: 999, borderWidth: 1, borderColor: c.railDeep }} />
        </View>
      </View>
      <View style={StyleSheet.absoluteFill} className="items-center justify-center" pointerEvents="box-none">
        {children}
      </View>
      {points.map((at, i) => (
        <SeatMark key={i} m={m} i={i} at={at} active={i === active} hue={hue} gone={!!gone[i]} inward={at.x > w / 2 + 4 ? -1 : 1} />
      ))}
      {w > 0 ? <TurnRing at={points[active]} clock={m.phase === "turn" ? clock : null} /> : undefined}
      {w > 0 && m.round >= 1 && (m.phase === "turn" || m.phase === "result") ? (
        <View key={`deal-${m.round}`} style={StyleSheet.absoluteFill} pointerEvents="none">
          {points.flatMap((at, i) =>
            [0, 1].map((k) => (
              <Flight key={`${i}-${k}`} from={centre} to={{ x: at.x, y: at.y }} delay={i * 140 + k * 70} duration={360}>
                <View style={{ marginLeft: -12, marginTop: -16 }}>
                  <Tile size="xs" flip={false} />
                </View>
              </Flight>
            )),
          )}
        </View>
      ) : undefined}
      {w > 0 && bet && from ? (
        <View key={`chips-${m.round}-${m.turn}`} style={StyleSheet.absoluteFill} pointerEvents="none">
          {[0, 1, 2].map((k) => (
            <Flight key={`in-${k}`} from={{ x: from.x, y: from.y - AVATAR_LIFT }} to={{ x: centre.x, y: centre.y - 50 }} delay={k * 80} duration={420}>
              <CoinChip />
            </Flight>
          ))}
          {bet.won
            ? [0, 1, 2, 3, 4].map((k) => (
                <Flight key={`out-${k}`} from={{ x: centre.x, y: centre.y - 50 }} to={{ x: from.x, y: from.y - AVATAR_LIFT }} delay={760 + k * 70} duration={480}>
                  <CoinChip />
                </Flight>
              ))
            : undefined}
        </View>
      ) : undefined}
    </View>
  );
}

/** How long the seat whose turn it is has, for the ring around it. */
export type TableClock = { endsAt: number; total: number };

export type TableMenuItem = HeaderMenuItem;

export interface TableViewProps {
  /** The match as the player sees it; seat 0 is the player. */
  m: Match;
  /** The player's seat colour. */
  hue: string;
  /** When the player's turn or showdown pick runs out. */
  deadline: Date | null;
  /** The clock of whoever is playing now, the player or anyone else. */
  clock?: TableClock | null;
  /** Shows the chance of landing a bet on the player's turn. */
  hints?: boolean;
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
export function TableView({ m, hue, deadline, onAct, onLock, onTimeout, onDeal, clock = null, hints = true, locked = null, gone = [], menu, footer }: TableViewProps) {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const [stake, setStake] = useState(4);
  const [step, setStep] = useState(10);
  const [choice, setChoice] = useState<R6Choice>("none");

  const win = useWindowDimensions();
  // A phone on its side, or a tablet: room for the table and the controls side by side.
  const wide = win.width > win.height && win.width >= 560;

  const turnKey = `${m.round}-${m.turn}-${m.phase}`;
  const yourTurn = m.phase === "turn" && currentSeat(m) === 0;

  // The table is heard as well as seen: cards dealt, chips moved, a win or a miss.
  useEffect(() => {
    if (m.round >= 1 && (m.phase === "turn" || m.phase === "result")) sound.deal(Math.min(8, m.seats.length * 2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.round]);
  useEffect(() => {
    if (yourTurn) sound.yourTurn();
    const o = m.phase === "result" ? m.result?.outcome : undefined;
    if (o && o.type !== "skip") {
      if (m.result!.seat !== 0) sound.chip();
      else if (o.won) (o.specials.length > 0 ? sound.jackpot : sound.win)();
      else sound.miss();
    }
    if (m.phase === "over") (m.seats[0].stack > m.seats[0].start ? sound.win : sound.miss)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnKey]);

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

  // What lies in the middle of the felt, and what the player holds below it.
  let centre: React.ReactNode;
  let status: React.ReactNode;
  let controls: React.ReactNode;
  let rail: React.ReactNode;

  // A full table or a phone on its side leaves less room in the middle.
  const tight = wide || m.seats.length > 6;
  const cardSize = tight ? "sm" : "md";
  const cardBox = tight ? { width: 38, height: 53 } : { width: 56, height: 78 };
  const pot = (
    <View className="items-center">
      <Text className="text-[12px] text-muted-foreground">
        {m.phase === "r6pick" ? "FINAL POT" : m.sidePot > 0 ? `POT · ${m.sidePot} HELD` : "POT"}
      </Text>
      <RollingNumber
        value={m.phase === "r6pick" ? m.r6!.finalPot : m.pot}
        size={wide ? 32 : 40}
        fontFamily={font.display}
        color={c.primary}
        accessibilityLabel={`Pot ${m.pot} coins`}
      />
    </View>
  );

  if (m.phase === "toss") {
    const winner = m.seats[m.tossWinner];
    centre = (
      <View className="items-center gap-stack">
        {pot}
        <Tile value={winner.toss} size={cardSize} tone="brass" label={`Highest card, ${winner.toss}`} />
      </View>
    );
    status = (
      <Text className="text-center text-[17px] font-semibold">
        {m.tossWinner === 0 ? "You drew highest and start round 1" : `${winner.name} drew highest and starts round 1`}
      </Text>
    );
    controls = onDeal ? (
      <BigButton label="DEAL ROUND 1" onPress={onDeal} />
    ) : (
      <Text className="text-center text-[15px] text-muted-foreground">Dealing round 1</Text>
    );
  } else if (m.phase === "turn" || m.phase === "result") {
    const seat = m.seats[active];
    const outcome = m.phase === "result" ? m.result!.outcome : undefined;
    // Another player's cards stay face down until their bet turns them over.
    const shown = seat.hand !== undefined && (active === 0 || (outcome !== undefined && outcome.type !== "skip"));
    const [low, high] = seat.hand ?? [0, 0];
    const legal = legalFor(seat.hand ? m : { ...m, seats: m.seats.map((x, i) => (i === active ? { ...x, hand: [0, 0] as [number, number] } : x)) }, active);
    centre = (
      <View className="items-center gap-stack">
        {pot}
        <View className="flex-row items-center gap-stack">
          <Tile key={`low-${turnKeyOf(m)}`} value={shown ? low : undefined} size={cardSize} />
          {outcome?.drawn ? (
            <Animated.View key={`${turnKey}-${outcome.drawn}`} entering={ZoomIn.springify().dampingRatio(0.8).duration(400)}>
              <Tile value={outcome.drawn} size={cardSize} tone={outcome.won ? "brass" : "miss"} label={`Drawn ${outcome.drawn}`} />
            </Animated.View>
          ) : (
            <View style={cardBox}>
              {[4, 2, 0].map((lift) => (
                <View key={lift} style={{ position: "absolute", left: lift / 2, top: -lift }}>
                  <Tile size={cardSize} flip={false} label="The deck" />
                </View>
              ))}
            </View>
          )}
          <Tile key={`high-${turnKeyOf(m)}`} value={shown ? high : undefined} size={cardSize} />
        </View>
      </View>
    );
    rail = <Rail low={shown ? low : undefined} high={shown ? high : undefined} drawn={outcome?.drawn} />;
    status = outcome ? (
      <Animated.View key={`out-${turnKey}`} entering={FadeInDown.duration(220)} style={{ alignItems: "center", gap: space.inline }}>
        <Text className="text-center text-[17px] font-semibold">{describe(outcome, active === 0 ? "You" : seat.name)}</Text>
        {outcome.net !== 0 ? (
          <Coins amount={outcome.net} signed size={22} className={outcome.net > 0 ? "text-primary" : "text-destructive"} />
        ) : undefined}
      </Animated.View>
    ) : (
      <View className="items-center gap-inline">
        <Text className="text-center text-[17px] font-semibold">{active === 0 ? "Your turn" : `${seat.name} is deciding`}</Text>
        {yourTurn ? (
          <View className="flex-row items-baseline gap-stack">
            {hints ? (
              <Text className="text-[15px] text-primary">
                {Math.round(legal.chance * 100)}% · {legal.inside === 1 ? "1 number fits" : `${legal.inside} numbers fit`}
              </Text>
            ) : undefined}
            {deadline ? <Countdown to={deadline} size={15} color={c.mutedForeground} onEnd={onTimeout} /> : undefined}
          </View>
        ) : undefined}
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
    } else if (you.hand) {
      controls = (
        <View className="flex-row items-center gap-item">
          <Tile value={you.hand[0]} size="sm" flip={false} />
          <Tile value={you.hand[1]} size="sm" flip={false} />
          <Text className="flex-1 text-[15px] text-muted-foreground">
            {you.last ? describe(you.last, "You") : "Your cards this round"}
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
    centre = (
      <View className="items-center gap-stack">
        {pot}
        <View className="flex-row items-end justify-center gap-stack">
          <Tile value={mine.a} size={cardSize} label={`Your close card, ${mine.a}`} />
          <Tile size={cardSize} label="Second close card, face down" />
          <Tile size={cardSize} label="Reserve card, face down" />
        </View>
      </View>
    );
    status = (
      <View className="items-center gap-inline">
        <Text className="text-center text-[15px] text-muted-foreground">
          You have seen one close card. Call where your lowest pair total will land, or pass.
        </Text>
        {deadline && locked === null ? (
          <View className="flex-row items-baseline justify-center gap-inline">
            <Text className="text-[13px] text-muted-foreground">Passes for you in</Text>
            <Countdown to={deadline} size={13} color={c.mutedForeground} onEnd={onTimeout} />
          </View>
        ) : undefined}
      </View>
    );
    controls = (
      <View className="gap-item">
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
        {locked !== null ? (
          <Text className="text-center text-[15px] text-muted-foreground">Locked in. Waiting for the other players.</Text>
        ) : (
          <BigButton label="LOCK IN" onPress={() => lock()} />
        )}
      </View>
    );
  } else {
    const net = you.stack - you.start;
    centre = (
      <Animated.View entering={ZoomIn.springify().dampingRatio(0.8).duration(450)} style={{ alignItems: "center", gap: space.inline }}>
        <RNText style={{ fontFamily: font.display, fontSize: 15, letterSpacing: 3 }} className="text-primary">
          MATCH OVER
        </RNText>
        <Coins amount={you.stack} size={44} />
        <Coins amount={net} signed size={22} className={net > 0 ? "text-primary" : net < 0 ? "text-destructive" : ""} />
      </Animated.View>
    );
    status = <Text className="text-center text-[17px]">{m.ending}</Text>;
    controls = (
      <View className="gap-inset">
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
        {footer}
      </View>
    );
  }

  const panel = (
    <View className="gap-inset">
      <View className="min-h-[52px] justify-center">{status}</View>
      {rail}
      {controls}
    </View>
  );
  const felt = (height: number) => (
    <Felt m={m} height={height} active={active} hue={hue} gone={gone} clock={clock}>
      {centre}
    </Felt>
  );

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
        contentContainerStyle={{
          flexGrow: 1,
          paddingLeft: insets.left + (wide ? space.inset : space.stack),
          paddingRight: insets.right + (wide ? space.inset : space.stack),
          paddingBottom: insets.bottom + space.inset,
        }}
      >
        {wide ? (
          // Turned sideways: the table on the left, the player's hand and buttons on the right.
          <View className="flex-row gap-inset">
            <View className="flex-1">{felt(Math.max(320, win.height - 70))}</View>
            <View style={{ width: Math.min(380, win.width * 0.42), paddingTop: space.item }}>{panel}</View>
          </View>
        ) : (
          <View style={readable}>
            {felt(Math.min(440, Math.max(360, win.width * 1.08)))}
            <View className="px-item">{panel}</View>
          </View>
        )}
      </ScrollView>
    </>
  );
}
