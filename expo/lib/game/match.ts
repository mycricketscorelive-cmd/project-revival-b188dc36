import {
  type Action,
  BUCKETS,
  bucketOf,
  bucketPayouts,
  equalShare,
  leastCount,
  legalActions,
  MAIN_ROUNDS,
  MIN_PLAYABLE_POT,
  type Mode,
  type Outcome,
  type Rng,
  roundOrder,
  settle,
  shuffledDeck,
  SPECIALS,
} from "./rules";

export type Difficulty = "easy" | "medium" | "hard";

export interface Seat {
  name: string;
  isBot: boolean;
  stack: number;
  /** Stack before the ante, to work out what the match was worth. */
  start: number;
  lossStreak: number;
  toss: number;
  hand?: [number, number];
  last?: Outcome | undefined;
}

export type R6Choice = number | "none";
export interface R6Seat {
  a: number;
  b: number;
  c: number;
  choice?: R6Choice | undefined;
  d?: number;
  least?: number;
  won?: boolean;
  payout?: number | undefined;
}

export interface Match {
  mode: Mode;
  difficulty: Difficulty;
  seats: Seat[];
  pot: number;
  sidePot: number;
  round: number;
  tossWinner: number;
  order: number[];
  turn: number;
  deck: number[];
  phase: "toss" | "turn" | "result" | "r6pick" | "over";
  result?: { seat: number; outcome: Outcome } | undefined;
  /** Online tables name every seat in the ending; practice says "You". */
  online?: boolean;
  r6?: { finalPot: number; seats: R6Seat[]; phase2: boolean };
  /** Seats whose player has left an online table: they take no share of what is left in the pot. */
  out?: number[];
  /** One line saying how the match ended. */
  ending?: string;
  recorded?: boolean;
}

export function createMatch(
  mode: Mode,
  difficulty: Difficulty,
  players: { name: string; isBot: boolean; stack: number; lossStreak?: number }[],
  rng: Rng,
): Match {
  const tossDeck = shuffledDeck(rng);
  const seats: Seat[] = players.map((p) => ({
    ...p,
    start: p.stack,
    stack: p.stack - mode.ante - mode.fee,
    // Comeback King streaks stay alive while a player keeps their seat.
    lossStreak: p.lossStreak ?? 0,
    toss: tossDeck.pop()!,
  }));
  const tossWinner = seats.reduce((best, s, i) => (s.toss > seats[best]!.toss ? i : best), 0);
  return {
    mode,
    difficulty,
    seats,
    pot: mode.ante * seats.length,
    sidePot: 0,
    round: 0,
    tossWinner,
    order: [],
    turn: 0,
    deck: [],
    phase: "toss",
  };
}

function beginRound(m: Match, round: number, rng: Rng): Match {
  const deck = shuffledDeck(rng);
  const seats = m.seats.map((s) => {
    const x = deck.pop()!;
    const y = deck.pop()!;
    return { ...s, hand: [Math.min(x, y), Math.max(x, y)] as [number, number], last: undefined };
  });
  return {
    ...m,
    seats,
    deck,
    round,
    order: roundOrder(seats.length, m.tossWinner, round, rng),
    turn: 0,
    phase: "turn",
    result: undefined,
  };
}

export const currentSeat = (m: Match) => m.order[m.turn]!;

export function legalFor(m: Match, seat: number) {
  const [low, high] = m.seats[seat]!.hand!;
  return legalActions({ mode: m.mode, pot: m.pot, balance: m.seats[seat]!.stack, low, high });
}

/** The seat whose turn it is acts; the number is drawn from the round's deck. */
export function act(m: Match, action: Action): Match {
  const idx = currentSeat(m);
  const seat = m.seats[idx]!;
  const [low, high] = seat.hand!;
  const deck = m.deck.slice();
  const d = action.type === "skip" ? 0 : deck.pop()!;
  const outcome = settle(
    { mode: m.mode, pot: m.pot, sidePot: m.sidePot, low, high, lossStreak: seat.lossStreak, isBot: seat.isBot },
    action,
    d,
  );
  const lossStreak = outcome.type === "skip" ? seat.lossStreak : outcome.won ? 0 : seat.lossStreak + 1;
  const seats = m.seats.map((s, i) =>
    i === idx ? { ...s, stack: s.stack + outcome.net, lossStreak, last: outcome } : s,
  );
  return {
    ...m,
    seats,
    deck,
    pot: m.pot + outcome.potDelta,
    sidePot: m.sidePot + outcome.sideDelta,
    phase: "result",
    result: { seat: idx, outcome },
  };
}

function over(m: Match, ending: string, patch: Partial<Match> = {}): Match {
  return { ...m, ...patch, phase: "over", ending };
}

function showdownOrSplit(m: Match, rng: Rng): Match {
  const finalPot = m.pot + m.sidePot;
  if (m.mode.ruleset === "classic") {
    // Classic tables have no showdown: what is left in the pot is shared equally.
    const still = m.seats.map((_, i) => i).filter((i) => !m.out?.includes(i));
    const share = equalShare(finalPot, still.length);
    return over(m, `The last ${finalPot} in the pot was shared, ${share} each.`, {
      seats: m.seats.map((s, i) => (still.includes(i) ? { ...s, stack: s.stack + share } : s)),
      pot: 0,
      sidePot: 0,
    });
  }
  const deck = shuffledDeck(rng);
  const seats: R6Seat[] = m.seats.map(() => ({ a: deck.pop()!, b: deck.pop()!, c: deck.pop()! }));
  return { ...m, deck, phase: "r6pick", result: undefined, r6: { finalPot, seats, phase2: false } };
}

/** Moves on after a result has been shown. */
export function next(m: Match, rng: Rng): Match {
  if (m.phase === "toss") return beginRound(m, 1, rng);
  if (m.phase !== "result") return m;
  const res = m.result!;
  const finalPot = m.pot + m.sidePot;
  if (finalPot === 0) {
    const names = res.outcome.specials.map((id) => SPECIALS[id].name).join(" + ");
    const taker = m.seats[res.seat]!;
    const who = taker.isBot || m.online ? `${taker.name} took` : "You took";
    return over(m, names ? `${names}. ${who} the whole pot.` : "The pot was emptied.");
  }
  if (m.pot < MIN_PLAYABLE_POT) return showdownOrSplit(m, rng);
  if (m.turn + 1 < m.order.length) return { ...m, turn: m.turn + 1, phase: "turn", result: undefined };
  if (m.round >= MAIN_ROUNDS) return showdownOrSplit(m, rng);
  return beginRound(m, m.round + 1, rng);
}

/** Every seat has locked a path; plays Phase 1, then Phase 2 if nobody hit their bucket. */
export function resolveShowdown(m: Match, choices: R6Choice[]): Match {
  const r6 = m.r6!;
  const deck = m.deck.slice();
  let seats: R6Seat[] = r6.seats.map((s, i) => ({ ...s, choice: choices[i] }));

  seats = seats.map((s) => {
    if (s.choice === "none" || s.choice === undefined) return s;
    const d = deck.pop()!;
    const least = leastCount(s.a, s.b, d);
    return { ...s, d, least, won: bucketOf(least) === s.choice };
  });
  const aWinners = seats.map((s, i) => (s.won ? i : -1)).filter((i) => i >= 0);

  let phase2 = false;
  let ending: string;
  if (aWinners.length > 0) {
    const pays = bucketPayouts(r6.finalPot, aWinners.map((i) => seats[i]!.choice as number));
    aWinners.forEach((i, k) => (seats[i] = { ...seats[i]!, payout: pays[k] }));
    ending = `Showdown: ${aWinners.map((i) => `${m.seats[i]!.name} hit ${BUCKETS[seats[i]!.choice as number]!.label}`).join(", ")}.`;
  } else {
    phase2 = true;
    seats = seats.map((s) => {
      if (s.choice !== "none") return s;
      const d = deck.pop()!;
      return { ...s, d, won: Math.min(s.b, s.c) < d && d < Math.max(s.b, s.c) };
    });
    const bWinners = seats.map((s, i) => (s.won ? i : -1)).filter((i) => i >= 0);
    const share = equalShare(r6.finalPot, bWinners.length);
    bWinners.forEach((i) => (seats[i] = { ...seats[i]!, payout: share }));
    ending =
      bWinners.length > 0
        ? `Showdown: ${bWinners.map((i) => m.seats[i]!.name).join(", ")} landed the reserve swap.`
        : "Showdown: nobody landed it, so the pot went to the house.";
  }
  return over(m, ending, {
    deck,
    pot: 0,
    sidePot: 0,
    seats: m.seats.map((s, i) => ({ ...s, stack: s.stack + (seats[i]!.payout ?? 0) })),
    r6: { ...r6, seats, phase2 },
  });
}
