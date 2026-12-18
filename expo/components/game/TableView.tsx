import { Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text as RNText, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, LinearGradient as SvgLinear, RadialGradient, Stop } from "react-native-svg";
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar, type FaceLike } from "@/components/game/Avatar";
import { Bulbs, useBeat } from "@/components/game/Bulbs";
import { type CoinKind, CoinKindContext, CoinMark, Coins } from "@/components/game/Coins";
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

/** The stake buttons: shares of the pot, in whole percentages. */
const POT_SHARES = [10, 25, 50, 75, 100] as const;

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
        "min-h-[52px] items-center justify-center rounded-control px-item active:opacity-80",
        kind === "primary" ? "border border-foreground/60 bg-primary" : kind === "tinted" ? "bg-primary/15" : "bg-secondary",
        className,
      )}
    >
      <RNText
        numberOfLines={1}
        style={{ fontFamily: font.display, fontSize: 21, letterSpacing: 1 }}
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
        "min-h-[44px] min-w-[44px] items-center justify-center rounded-control px-stack active:opacity-70",
        selected ? "bg-primary" : "bg-secondary",
      )}
    >
      <Text className={cn("text-[15px] font-semibold", selected ? "text-primary-foreground" : "text-foreground")}>{label}</Text>
    </Pressable>
  );
}

type Point = { x: number; y: number };

/** Where each seat sits around the table, the player nearest and the rest in turn around the rail. */
function seatPoints(n: number, w: number, h: number): Point[] {
  const rx = w / 2 - 38;
  const ry = h / 2 - 62;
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

const AVATAR = 52;
/** The avatar's centre, measured from the seat's own anchor point. */
const AVATAR_LIFT = 18;
/** Seats across the table are drawn smaller than the ones near the player, as they would look from the player's chair. */
const depth = (y: number, h: number) => 0.8 + 0.3 * clamp(y / Math.max(1, h), 0, 1);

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

function FlyingCoin({ kind }: { kind: CoinKind }) {
  return (
    <View style={{ marginLeft: -9, marginTop: -9 }}>
      <CoinMark kind={kind} size={18} />
    </View>
  );
}

/** The time a seat has left: a ring that empties around the player whose turn it is, with the seconds beside it. */
function TimerRing({ endsAt, total, size }: { endsAt: number; total: number; size: number }) {
  const c = useThemeColors();
  const [left, setLeft] = useState(() => Math.max(0, endsAt - Date.now()));
  useEffect(() => {
    setLeft(Math.max(0, endsAt - Date.now()));
    const t = setInterval(() => setLeft(Math.max(0, endsAt - Date.now())), 100);
    return () => clearInterval(t);
  }, [endsAt]);
  const r = (size - 6) / 2;
  const round = 2 * Math.PI * r;
  const share = Math.min(1, left / total);
  const low = share < 0.25;
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.railDeep} strokeWidth={5} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={low ? c.destructive : c.goldLight}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${round} ${round}`}
          strokeDashoffset={round * (1 - share)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View
        style={{ position: "absolute", right: -10, top: -8, minWidth: 26, height: 22, borderRadius: 11, backgroundColor: low ? c.destructive : c.primary }}
        className="items-center justify-center px-[4px]"
      >
        <RNText allowFontScaling={false} style={{ fontFamily: font.displayBold, fontSize: 14, lineHeight: 17, fontVariant: ["tabular-nums"], color: low ? c.destructiveForeground : c.primaryForeground }}>
          {Math.ceil(left / 1000)}
        </RNText>
      </View>
    </View>
  );
}

/** The lit ring that travels from seat to seat as the turn passes. */
function TurnRing({ at, size, clock }: { at: Point | undefined; size: number; clock: TableClock | null }) {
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
    width: size,
    height: size,
    opacity: shown.value,
    transform: [{ translateX: x.value - size / 2 }, { translateY: y.value - AVATAR_LIFT - size / 2 }],
  }));
  return (
    <Animated.View pointerEvents="none" style={style}>
      {clock ? (
        <TimerRing endsAt={clock.endsAt} total={clock.total} size={size} />
      ) : (
        <View style={{ width: size, height: size, borderRadius: size, borderWidth: 4, borderColor: c.goldLight }} />
      )}
    </Animated.View>
  );
}

function SeatMark({ m, i, at, scale, active, hue, face, gone, inward }: { m: Match; i: number; at: Point; scale: number; active: boolean; hue: number; face: FaceLike | undefined; gone: boolean; inward: 1 | -1 }) {
  const seat = m.seats[i];
  const size = Math.round(AVATAR * scale);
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
      style={{ position: "absolute", left: at.x - 42, top: at.y - AVATAR_LIFT - size / 2, width: 84, opacity: gone ? 0.45 : 1 }}
      className="items-center"
    >
      <Avatar name={seat.name} look={face?.look} photo={face?.photo} hue={i === 0 ? hue : (i + 2) % 6} size={size} lit={active} />
      {/* The seat's two cards lie beside it, on the side nearer the middle of the table. */}
      <View style={{ position: "absolute", top: (size - 33) / 2, ...(inward === 1 ? { left: 42 + size / 2 + 2 } : { right: 42 + size / 2 + 2 }) }}>{cards}</View>
      <View className={cn("mt-[5px] items-center rounded-control px-[6px] py-[1px]", active ? "bg-primary" : "bg-background/90")}>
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

/** The table as it looks from the player's chair: a lit felt oval in a thick wooden rail, standing off the floor. */
function TableArt({ w, h }: { w: number; h: number }) {
  const c = useThemeColors();
  const cx = w / 2;
  const cy = h / 2;
  const rx = w / 2 - 18;
  const ry = h / 2 - 42;
  return (
    <View style={{ position: "absolute", left: 0, top: 0 }} pointerEvents="none" accessible={false}>
      <Svg width={w} height={h}>
      <Defs>
        <RadialGradient id="felt" cx="50%" cy="40%" r="62%">
          <Stop offset="0" stopColor={c.feltLight} />
          <Stop offset="0.6" stopColor={c.felt} />
          <Stop offset="1" stopColor={c.feltDeep} />
        </RadialGradient>
        <SvgLinear id="wood" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.railLight} />
          <Stop offset="0.5" stopColor={c.rail} />
          <Stop offset="1" stopColor={c.railDeep} />
        </SvgLinear>
        <RadialGradient id="spot" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={c.spot} stopOpacity={0.22} />
          <Stop offset="1" stopColor={c.spot} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {/* The floor shadow and the side of the table give it its height. */}
      <Ellipse cx={cx} cy={cy + 30} rx={rx - 4} ry={ry - 2} fill={c.shadow} opacity={0.5} />
      <Ellipse cx={cx} cy={cy + 14} rx={rx} ry={ry} fill={c.railDeep} />
      <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="url(#wood)" />
      <Ellipse cx={cx} cy={cy} rx={rx - 12} ry={ry - 12} fill={c.goldDeep} />
      <Ellipse cx={cx} cy={cy} rx={rx - 14} ry={ry - 14} fill="url(#felt)" />
      <Ellipse cx={cx} cy={cy} rx={rx - 34} ry={ry - 34} fill="none" stroke={c.foreground} strokeOpacity={0.14} strokeWidth={1.5} />
      <Ellipse cx={cx} cy={cy - ry * 0.18} rx={rx * 0.7} ry={ry * 0.55} fill="url(#spot)" />
      </Svg>
    </View>
  );
}

/** The table with its seats, the pot and the cards in play in the middle, and everything that moves across it. */
function Felt({
  m,
  height,
  active,
  hue,
  faces,
  gone,
  clock,
  coin,
  children,
}: {
  m: Match;
  height: number;
  active: number;
  hue: number;
  faces: (FaceLike | undefined)[];
  gone: boolean[];
  clock: TableClock | null;
  coin: CoinKind;
  children: ReactNode;
}) {
  const [w, setW] = useState(0);
  const beat = useBeat(700);
  const points = w > 0 ? seatPoints(m.seats.length, w, height) : [];
  const centre = { x: w / 2, y: height / 2 };
  const outcome = m.phase === "result" ? m.result?.outcome : undefined;
  const bet = outcome && outcome.type !== "skip" ? outcome : undefined;
  const from = points[active];
  const big = !!bet && bet.won && (bet.specials.length > 0 || active === 0);
  return (
    <View style={{ height }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 ? <TableArt w={w} h={height} /> : undefined}
      {w > 0 ? <Bulbs width={w} height={height} rx={w / 2 - 24} ry={height / 2 - 48} count={Math.round((w + height) / 26)} beat={beat} size={2.6} /> : undefined}
      {/* On a short, wide table the pot and cards sit above the middle, clear of the player's own seat. */}
      <View style={[StyleSheet.absoluteFill, { paddingBottom: height < 380 ? 40 : 24 }]} className="items-center justify-center" pointerEvents="box-none">
        {children}
      </View>
      {points.map((at, i) => (
        <SeatMark
          key={i}
          m={m}
          i={i}
          at={at}
          scale={depth(at.y, height)}
          active={i === active}
          hue={hue}
          face={faces[i]}
          gone={!!gone[i]}
          inward={at.x > w / 2 + 4 ? -1 : 1}
        />
      ))}
      {w > 0 ? <TurnRing at={from} size={Math.round(AVATAR * (from ? depth(from.y, height) : 1)) + 12} clock={m.phase === "turn" ? clock : null} /> : undefined}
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
              <FlyingCoin kind={coin} />
            </Flight>
          ))}
          {bet.won
            ? [0, 1, 2, 3, 4, 5, 6].map((k) => (
                <Flight key={`out-${k}`} from={{ x: centre.x, y: centre.y - 50 }} to={{ x: from.x, y: from.y - AVATAR_LIFT }} delay={760 + k * 60} duration={480}>
                  <FlyingCoin kind={coin} />
                </Flight>
              ))
            : undefined}
          {/* A big win throws coins out across the whole table. */}
          {big
            ? Array.from({ length: 16 }, (_, k) => {
                const a = (2 * Math.PI * k) / 16;
                return (
                  <Flight
                    key={`burst-${k}`}
                    from={{ x: centre.x, y: centre.y - 40 }}
                    to={{ x: centre.x + Math.sin(a) * (w / 2 - 30), y: centre.y - 40 - Math.cos(a) * (height / 2 - 70) }}
                    delay={500 + (k % 4) * 60}
                    duration={900}
                  >
                    <FlyingCoin kind={coin} />
                  </Flight>
                );
              })
            : undefined}
        </View>
      ) : undefined}
    </View>
  );
}

/** A bar that runs down while a result is shown, so everyone sees when the next hand begins. */
function NextHand({ ms }: { ms: number }) {
  const p = useSharedValue(1);
  useEffect(() => {
    p.value = withTiming(0, { duration: ms, easing: Easing.linear });
  }, [ms, p]);
  const style = useAnimatedStyle(() => ({ width: `${p.value * 100}%` as `${number}%` }));
  return (
    <View accessible accessibilityLabel="Next hand coming" className="h-[4px] w-[160px] overflow-hidden rounded-full bg-secondary">
      <Animated.View style={style} className="h-[4px] rounded-full bg-primary" />
    </View>
  );
}

/** How long the seat whose turn it is has, for the ring around it. */
export type TableClock = { endsAt: number; total: number };

export type TableMenuItem = HeaderMenuItem;

export interface TableViewProps {
  /** The match as the player sees it; seat 0 is the player. */
  m: Match;
  /** The player's seat colour, as its number. */
  hue: number;
  /** How each seat's player looks, in seat order; seats without one show their initial. */
  faces?: (FaceLike | undefined)[];
  /** The coins this table plays for. */
  coin?: CoinKind;
  /** How long a result stays up before the next hand, in ms. */
  pace?: { result: number; skip: number };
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
export function TableView({
  m,
  hue,
  faces = [],
  coin = "practice",
  pace = { result: 2400, skip: 1000 },
  deadline,
  onAct,
  onLock,
  onTimeout,
  onDeal,
  clock = null,
  hints = true,
  locked = null,
  gone = [],
  menu,
  footer,
}: TableViewProps) {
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

  // A full table or a phone on its side leaves less room in the middle.
  const tight = wide || m.seats.length > 6;
  const cardSize = tight ? "sm" : "md";
  const cardBox = tight ? { width: 38, height: 53 } : { width: 56, height: 78 };
  const pot = (
    <View className="items-center">
      <View className="flex-row items-center gap-inline">
        <CoinMark kind={coin} size={14} />
        <Text className="text-[12px] text-foreground">
          {m.phase === "r6pick" ? "FINAL POT" : m.sidePot > 0 ? `POT · ${m.sidePot} HELD` : "POT"}
        </Text>
      </View>
      <RollingNumber
        value={m.phase === "r6pick" ? m.r6!.finalPot : m.pot}
        size={wide ? 32 : 40}
        fontFamily={font.display}
        color={c.goldLight}
        accessibilityLabel={`Pot ${m.pot} coins`}
      />
    </View>
  );

  if (m.phase === "toss") {
    const winner = m.seats[m.tossWinner];
    centre = (
      <View className={wide ? "flex-row items-center gap-inset" : "items-center gap-stack"}>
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
      <View className={wide ? "flex-row items-center gap-inset" : "items-center gap-stack"}>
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
    status = outcome ? (
      <Animated.View key={`out-${turnKey}`} entering={FadeInDown.duration(220)} style={{ alignItems: "center", gap: space.inline }}>
        <Text className="text-center text-[17px] font-semibold">{describe(outcome, active === 0 ? "You" : seat.name)}</Text>
        {outcome.net !== 0 ? (
          <Coins amount={outcome.net} signed size={20} className={outcome.net > 0 ? "text-primary" : "text-destructive"} />
        ) : undefined}
        <NextHand ms={outcome.type === "skip" ? pace.skip : pace.result} />
      </Animated.View>
    ) : (
      <View className="items-center gap-inline">
        <Text className="text-center text-[17px] font-semibold">
          {active === 0 ? "Your turn" : `${seat.name} is deciding`}
          <Text className="text-[13px] font-normal text-muted-foreground">{`  ·  hand ${m.turn + 1} of ${m.order.length}`}</Text>
        </Text>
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
        const stepper = (label: string, icon: "minus" | "plus", to: number) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => set(to)}
            className="h-[52px] w-[44px] items-center justify-center rounded-control bg-secondary active:opacity-70"
          >
            <SymbolView {...symbolProps(icon)} size={18} tintColor={c.foreground} />
          </Pressable>
        );
        controls = (
          <View className="gap-stack">
            <View className="flex-row gap-inline">
              {POT_SHARES.map((share) => {
                const v = clamp(Math.round((m.pot * share) / 100), legal.minStake, legal.maxStake);
                return (
                  <View key={share} className="flex-1" accessible accessibilityLabel={`${share} percent of the pot`}>
                    <Chip label={`${share}%`} selected={v === bet} onPress={() => set(v)} />
                  </View>
                );
              })}
              {legal.canRisk ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Risk ${bet} for ${legal.riskMult} times from the house; half comes back on a miss`}
                  onPress={() => play({ type: "risk", stake: bet })}
                  className="min-h-[44px] items-center justify-center rounded-control bg-primary/15 px-stack active:opacity-70"
                >
                  <Text className="text-[15px] font-semibold text-primary">RISK ×{legal.riskMult}</Text>
                </Pressable>
              ) : undefined}
            </View>
            <View className="flex-row gap-inline">
              <BigButton label="SKIP" kind="quiet" className="flex-1" onPress={() => play({ type: "skip" })} />
              {stepper("Lower stake", "minus", bet - fine)}
              <BigButton label={`BET ${bet}`} className="flex-[1.5]" onPress={() => play({ type: "bet", stake: bet })} />
              {stepper("Raise stake", "plus", bet + fine)}
            </View>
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
      <View className={wide ? "flex-row items-center gap-inset" : "items-center gap-stack"}>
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
    <View className="gap-stack">
      <View className="min-h-[44px] justify-center">{status}</View>
      {controls}
    </View>
  );
  const felt = (height: number) => (
    <Felt m={m} height={height} active={active} hue={hue} faces={faces} gone={gone} clock={clock} coin={coin}>
      {centre}
    </Felt>
  );
  // The table takes the screen; the player's hand and buttons get only the strip they need under it.
  const strip = m.phase === "r6pick" ? 390 : m.phase === "over" ? 330 : 196;
  const room = win.height - insets.top - insets.bottom - 64;

  return (
    <CoinKindContext.Provider value={coin}>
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
          paddingLeft: insets.left + (wide ? space.inset : 0),
          paddingRight: insets.right + (wide ? space.inset : 0),
          paddingBottom: insets.bottom + space.stack,
        }}
      >
        {wide ? (
          // Turned sideways: the table on the left, the player's hand and buttons in a narrow column on the right.
          <View className="flex-row gap-inset">
            <View className="flex-1">{felt(Math.max(300, room))}</View>
            <View style={{ width: Math.min(340, win.width * 0.38), paddingTop: space.stack }}>{panel}</View>
          </View>
        ) : (
          <View style={readable}>
            {felt(clamp(room - strip, 300, 720))}
            <View className="px-item">{panel}</View>
          </View>
        )}
      </ScrollView>
    </CoinKindContext.Provider>
  );
}
