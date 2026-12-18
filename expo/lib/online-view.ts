// Turns the server's view of a city table into the match shape the table screen draws, with the player in seat 0.
import type { GetTableOutput } from "./api.gen";
import { cityById, friendsConfig, friendsMode } from "./game/cities";
import type { Match, R6Choice, Seat } from "./game/match";
import { type Mode, type Outcome, SPECIALS, type SpecialId } from "./game/rules";
import { practiceMode } from "./store";

export type OnlineTable = GetTableOutput;
type Game = NonNullable<OnlineTable["game"]>;
type WireOutcome = NonNullable<Game["result"]>["outcome"];

const PHASES = ["toss", "turn", "result", "r6pick", "over"];
const TYPES = ["skip", "bet", "squeeze", "risk"];
const TIERS = ["FULL", "THIRD", "HALF"];

function outcome(o: WireOutcome): Outcome {
  return {
    ...o,
    // A kind this build does not know is shown as a skip rather than breaking the table.
    type: (TYPES.includes(o.type) ? o.type : "skip") as Outcome["type"],
    tier: o.tier && TIERS.includes(o.tier) ? (o.tier as Outcome["tier"]) : undefined,
    specials: o.specials.filter((id): id is SpecialId => id in SPECIALS),
  };
}

/** The rules a table plays by: its city's, or the setup its host chose. */
export const modeFor = (table: Pick<OnlineTable, "city" | "friends">): Mode =>
  table.friends ? friendsMode(friendsConfig(table.friends)) : (cityById(table.city) ?? practiceMode("all"));

/** How each seat's player looks, in the same rotated order as the match. */
export function facesOf(game: Game): { look: Record<string, string | undefined> | null; photo: string | null }[] {
  const n = game.seats.length;
  const out: { look: Record<string, string | undefined> | null; photo: string | null }[] = [];
  game.seats.forEach((s, i) => (out[(i - game.you + n) % n] = { look: s.look ?? null, photo: s.photo ?? null }));
  return out;
}

export function toMatch(game: Game, mode: Mode): Match {
  const n = game.seats.length;
  const rot = (i: number) => (i - game.you + n) % n;
  const seats: Seat[] = [];
  game.seats.forEach((s, i) => {
    seats[rot(i)] = {
      name: s.name,
      isBot: false,
      stack: s.stack,
      start: s.start,
      lossStreak: 0,
      toss: s.toss,
      hand: s.hand ?? undefined,
      last: s.last ? outcome(s.last) : undefined,
    };
  });
  const r6Seats: NonNullable<Match["r6"]>["seats"] = [];
  game.showdown?.seats.forEach((r, i) => {
    const choice: R6Choice | undefined = r.choice === null ? undefined : typeof r.choice === "number" ? r.choice : "none";
    r6Seats[rot(i)] = {
      a: r.a ?? 0,
      b: r.b ?? 0,
      c: r.c ?? 0,
      choice,
      d: r.d ?? undefined,
      least: r.least ?? undefined,
      won: r.won ?? undefined,
      payout: r.payout ?? undefined,
    };
  });
  return {
    mode,
    difficulty: "medium",
    online: true,
    seats,
    pot: game.pot,
    sidePot: game.sidePot,
    round: game.round,
    tossWinner: rot(game.tossWinner),
    order: game.order.map(rot),
    turn: game.turn,
    deck: [],
    phase: (PHASES.includes(game.phase) ? game.phase : "over") as Match["phase"],
    result: game.result ? { seat: rot(game.result.seat), outcome: outcome(game.result.outcome) } : undefined,
    r6: game.showdown ? { finalPot: game.showdown.finalPot, phase2: game.showdown.phase2, seats: r6Seats } : undefined,
    ending: game.ending ?? undefined,
  };
}

/** Which seats have left, in the same rotated order. */
export function goneSeats(game: Game): boolean[] {
  const n = game.seats.length;
  const out: boolean[] = [];
  game.seats.forEach((s, i) => (out[(i - game.you + n) % n] = s.gone));
  return out;
}

/** The showdown path the player has locked, or null while they are still choosing. */
export function lockedPick(game: Game): R6Choice | null {
  const mine = game.showdown?.seats[game.you];
  if (game.phase !== "r6pick" || !mine?.picked) return null;
  return typeof mine.choice === "number" ? mine.choice : "none";
}
