// A city table run by the server: the same match rules as practice, with real players in every seat.
// Pure functions over a plain record, so `bun test` can run them and the server can store the record as JSON.
import { act, createMatch, currentSeat, legalFor, type Match, next, type R6Choice, resolveShowdown } from "./match";
import { type Action, BUCKETS, type Mode, type Outcome, type Rng } from "./rules";

export const TIMING = {
  /** The start toss stays up this long before round 1 is dealt. */
  toss: 3500,
  /** A player's time to act; an idle seat is skipped so a table never stalls. */
  turn: 30000,
  /** A seat whose player left is skipped quickly. */
  goneTurn: 800,
  result: 2400,
  skipResult: 1000,
  /** Time to lock a showdown path; an idle seat passes. */
  pick: 30000,
} as const;

/** How a seat's player looks: the character they built, or their picture. */
export interface Face {
  look: Record<string, string> | null;
  photo: string | null;
}

export interface OnlineState {
  /** One per seat; tables started before faces existed have none. */
  faces?: Face[];
  match: Match;
  /** The player in each seat. */
  users: string[];
  /** Seats whose player left; they were paid out when they left. */
  gone: number[];
  /** Showdown paths locked so far. */
  picks: (R6Choice | null)[];
  /** When the current phase began, in ms. */
  phaseAt: number;
}

export function startOnline(
  mode: Mode,
  players: { userId: string; name: string; stack: number; face?: Face }[],
  now: number,
  rng: Rng,
): OnlineState {
  const match = createMatch(
    mode,
    "medium",
    players.map((p) => ({ name: p.name, isBot: false, stack: p.stack })),
    rng,
  );
  return {
    match: { ...match, online: true },
    users: players.map((p) => p.userId),
    faces: players.map((p) => p.face ?? { look: null, photo: null }),
    gone: [],
    picks: players.map(() => null),
    phaseAt: now,
  };
}

const isGone = (s: OnlineState, seat: number) => s.gone.includes(seat);

/** When the table moves on by itself, or null once the match is over. */
export function dueAt(s: OnlineState): number | null {
  const m = s.match;
  if (m.phase === "toss") return s.phaseAt + TIMING.toss;
  if (m.phase === "turn") return s.phaseAt + (isGone(s, currentSeat(m)) ? TIMING.goneTurn : TIMING.turn);
  if (m.phase === "result") return s.phaseAt + (m.result?.outcome.type === "skip" ? TIMING.skipResult : TIMING.result);
  if (m.phase === "r6pick") {
    const allIn = s.users.every((_, i) => isGone(s, i) || s.picks[i] != null);
    return allIn ? s.phaseAt : s.phaseAt + TIMING.pick;
  }
  return null;
}

/** Plays everything that is due by `now`: the toss, idle seats, shown results and the showdown. */
export function advance(s: OnlineState, now: number, rng: Rng): OnlineState {
  let cur = s;
  for (let guard = 0; guard < 500; guard++) {
    const due = dueAt(cur);
    if (due === null || now < due) return cur;
    const m = cur.match;
    if (m.phase === "toss" || m.phase === "result") {
      const after = next(m, rng);
      cur = { ...cur, match: after, phaseAt: due, picks: after.phase === "r6pick" ? cur.users.map(() => null) : cur.picks };
    } else if (m.phase === "turn") {
      cur = { ...cur, match: act(m, { type: "skip" }), phaseAt: due };
    } else {
      // A seat that left sits the showdown out; an idle seat passes.
      const choices = cur.users.map((_, i) => (isGone(cur, i) ? undefined : (cur.picks[i] ?? "none")));
      cur = { ...cur, match: resolveShowdown(m, choices as R6Choice[]), phaseAt: due };
    }
  }
  return cur;
}

function actionProblem(m: Match, seat: number, action: Action): string | null {
  if (action.type === "skip") return null;
  const legal = legalFor(m, seat);
  if (action.type === "squeeze") return legal.squeezeSteps.includes(action.stepPct) ? null : "That squeeze is not open.";
  if (!Number.isInteger(action.stake) || action.stake < legal.minStake || action.stake > legal.maxStake) {
    return "That stake is not allowed.";
  }
  if (action.type === "bet") return legal.canBet ? null : "You cannot bet this hand.";
  return legal.canRisk ? null : "Risk is not open this hand.";
}

/** A player's move. Returns a sentence instead when the move is not allowed. */
export function playerAct(s: OnlineState, seat: number, action: Action, now: number): OnlineState | string {
  const m = s.match;
  if (m.phase !== "turn" || currentSeat(m) !== seat || isGone(s, seat)) return "It is not your turn.";
  const problem = actionProblem(m, seat, action);
  if (problem) return problem;
  return { ...s, match: act(m, action), phaseAt: now };
}

/** Locks a showdown path. Once every seat has locked, the showdown plays on the next `advance`. */
export function playerPick(s: OnlineState, seat: number, choice: R6Choice, now: number): OnlineState | string {
  if (s.match.phase !== "r6pick" || isGone(s, seat)) return "The showdown is not open.";
  if (s.picks[seat] != null) return "Your path is already locked.";
  if (choice !== "none" && !(Number.isInteger(choice) && choice >= 0 && choice < BUCKETS.length)) return "Pick one of the paths.";
  const picks = s.picks.map((p, i) => (i === seat ? choice : p));
  const allIn = s.users.every((_, i) => isGone(s, i) || picks[i] != null);
  return { ...s, picks, phaseAt: allIn ? now : s.phaseAt };
}

/** What a seat's match was worth: its stack against what it sat down with. */
export const seatNet = (s: OnlineState, seat: number) => {
  const st = s.match.seats[seat];
  return st ? st.stack - st.start : 0;
};

/** The player leaves mid-match: they keep what their stack is worth now, and the seat is skipped from here on. */
export function leaveSeat(s: OnlineState, seat: number): OnlineState {
  if (isGone(s, seat) || s.match.phase === "over") return s;
  const gone = [...s.gone, seat];
  const left = s.users.map((_, i) => i).filter((i) => !gone.includes(i));
  const last = left[0];
  if (left.length !== 1 || last === undefined) return { ...s, gone, match: { ...s.match, out: gone } };
  // Nobody is left to play against: the last player takes what is in the pot and the match ends.
  const m = s.match;
  const won = m.pot + m.sidePot;
  return {
    ...s,
    gone,
    match: {
      ...m,
      seats: m.seats.map((st, i) => (i === last ? { ...st, stack: st.stack + won } : st)),
      pot: 0,
      sidePot: 0,
      phase: "over",
      result: undefined,
      ending: `Everyone else left the table. ${m.seats[last]?.name ?? "The last player"} took the ${won} in the pot.`,
    },
  };
}

/** Coins to add to each remaining player's balance when the match ends. */
export function finalDeltas(s: OnlineState): Record<string, number> {
  const out: Record<string, number> = {};
  s.users.forEach((userId, i) => {
    if (!isGone(s, i)) out[userId] = seatNet(s, i);
  });
  return out;
}

export interface SeatView {
  name: string;
  stack: number;
  start: number;
  toss: number;
  gone: boolean;
  hand: [number, number] | null;
  last: Outcome | null;
  look: Record<string, string> | null;
  photo: string | null;
}

export interface ShowdownSeatView {
  picked: boolean;
  a: number | null;
  b: number | null;
  c: number | null;
  choice: R6Choice | null;
  d: number | null;
  least: number | null;
  won: boolean | null;
  payout: number | null;
}

export interface GameView {
  phase: Match["phase"];
  round: number;
  pot: number;
  sidePot: number;
  tossWinner: number;
  order: number[];
  turn: number;
  /** The viewer's seat. */
  you: number;
  seats: SeatView[];
  result: { seat: number; outcome: Outcome } | null;
  showdown: { finalPot: number; phase2: boolean; seats: ShowdownSeatView[] } | null;
  ending: string | null;
  /** When the current turn or showdown pick runs out, in server ms. */
  deadlineAt: number | null;
}

/** What one seat is allowed to see: its own tiles, tiles a bet has turned over, and never the deck. */
export function viewFor(s: OnlineState, you: number): GameView {
  const m = s.match;
  const over = m.phase === "over";
  const waitingOnPlayer = m.phase === "turn" || m.phase === "r6pick";
  return {
    phase: m.phase,
    round: m.round,
    pot: m.pot,
    sidePot: m.sidePot,
    tossWinner: m.tossWinner,
    order: m.order,
    turn: m.turn,
    you,
    seats: m.seats.map((seat, i) => ({
      name: seat.name,
      stack: seat.stack,
      start: seat.start,
      toss: seat.toss,
      gone: isGone(s, i),
      hand: seat.hand && (i === you || (seat.last != null && seat.last.type !== "skip")) ? seat.hand : null,
      last: seat.last ?? null,
      look: s.faces?.[i]?.look ?? null,
      photo: s.faces?.[i]?.photo ?? null,
    })),
    result: m.result ?? null,
    showdown: m.r6
      ? {
          finalPot: m.r6.finalPot,
          phase2: m.r6.phase2,
          seats: m.r6.seats.map((r, i) => ({
            picked: over ? r.choice !== undefined : s.picks[i] != null,
            a: over || i === you ? r.a : null,
            b: over ? r.b : null,
            c: over ? r.c : null,
            choice: over ? (r.choice ?? null) : i === you ? (s.picks[i] ?? null) : null,
            d: over ? (r.d ?? null) : null,
            least: over ? (r.least ?? null) : null,
            won: over ? (r.won ?? null) : null,
            payout: over ? (r.payout ?? null) : null,
          })),
        }
      : null,
    ending: m.ending ?? null,
    deadlineAt: waitingOnPlayer ? dueAt(s) : null,
  };
}
