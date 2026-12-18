// Vault 40 rules: pure functions, no React Native imports, so `bun test` can run them.

export type Rng = () => number;
export type Ruleset = "classic" | "all";

export interface Mode {
  id: string;
  name: string;
  ruleset: Ruleset;
  ante: number;
  /** Paid to the house when a match starts. */
  fee: number;
  /** House bonus unit B for specials. */
  bonus: number;
  potCap: number;
}

export const POOL_MIN = 1;
export const POOL_MAX = 40;
export const MIN_BET = 4;
export const MIN_PLAYABLE_POT = 10;
export const MAIN_ROUNDS = 5;

const PRIMES = new Set([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37]);
export const isPrime = (n: number) => PRIMES.has(n);
const isEven = (n: number) => n % 2 === 0;

/** A fresh 1–40 deck, shuffled; draw with `pop()`. */
export function shuffledDeck(rng: Rng): number[] {
  const deck = Array.from({ length: POOL_MAX }, (_, i) => i + POOL_MIN);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return deck;
}

export const insideCount = (low: number, high: number) => high - low - 1;

export type Tier = "FULL" | "THIRD" | "HALF";
const TIER_PCT: Record<Tier, number> = { FULL: 100, THIRD: 75, HALF: 50 };

/** Profit tier of a number that landed strictly inside the pair. */
export function winTier(low: number, high: number, d: number): Tier {
  const sameType = isEven(low) === isEven(high);
  if (sameType) {
    if (isEven(d) !== isEven(low)) return "HALF";
    return isPrime(d) ? "FULL" : "THIRD";
  }
  return isPrime(d) ? "THIRD" : "HALF";
}

/** Loss insurance: 25% back, rounded up, never the whole stake. */
export const lossReturn = (stake: number) => Math.min(Math.ceil(stake * 0.25), stake - 1);

export type SpecialId = "centre" | "bothPrime" | "lucky7" | "comeback" | "crazy2" | "crazy39";
export const SPECIALS: Record<SpecialId, { name: string; mult: number }> = {
  centre: { name: "Perfect Centre", mult: 1 },
  bothPrime: { name: "Both-Prime", mult: 2 },
  lucky7: { name: "Lucky 7", mult: 2 },
  comeback: { name: "Comeback King", mult: 2 },
  crazy2: { name: "Crazy 2", mult: 10 },
  crazy39: { name: "Crazy 39", mult: 10 },
};

/** Specials a winning draw triggers. `lossStreak` is the seat's run of lost bets at this table. */
export function specialsFor(low: number, high: number, d: number, lossStreak: number, isBot: boolean): SpecialId[] {
  if (!(low < d && d < high)) return [];
  const out: SpecialId[] = [];
  if (d - low === high - d) out.push("centre");
  if (isPrime(low) && isPrime(high) && isPrime(d)) out.push("bothPrime");
  if (d === 7) out.push("lucky7");
  if (!isBot && lossStreak >= 5) out.push("comeback");
  if (d === 2) out.push("crazy2");
  if (d === 39) out.push("crazy39");
  return out;
}

export const RISK_MULT: Record<number, number> = { 2: 7, 3: 5, 4: 4, 5: 3 };
export const SQUEEZE_STEPS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
export const squeezeStake = (pot: number, stepPct: number) => Math.ceil((pot * stepPct) / 100);

export type Action =
  | { type: "skip" }
  | { type: "bet"; stake: number }
  | { type: "squeeze"; stepPct: number }
  | { type: "risk"; stake: number };

export interface Legal {
  inside: number;
  /** Chance the draw lands inside, out of the 38 numbers the player cannot see. */
  chance: number;
  canBet: boolean;
  canRisk: boolean;
  riskMult: number;
  squeezeSteps: number[];
  minStake: number;
  maxStake: number;
}

export function legalActions(ctx: { mode: Mode; pot: number; balance: number; low: number; high: number }): Legal {
  const inside = insideCount(ctx.low, ctx.high);
  const maxStake = Math.min(ctx.balance, ctx.pot);
  const canStake = maxStake >= MIN_BET && inside > 0;
  const all = ctx.mode.ruleset === "all";
  const squeeze = all && inside === 1;
  return {
    inside,
    chance: inside / 38,
    canBet: canStake && !squeeze,
    canRisk: all && canStake && inside >= 2 && inside <= 5,
    riskMult: RISK_MULT[inside] ?? 0,
    squeezeSteps:
      squeeze && ctx.pot >= MIN_PLAYABLE_POT
        ? SQUEEZE_STEPS.filter((p) => squeezeStake(ctx.pot, p) <= ctx.balance)
        : [],
    minStake: MIN_BET,
    maxStake,
  };
}

export interface Outcome {
  type: Action["type"];
  stake: number;
  drawn?: number;
  won: boolean;
  tier?: Tier;
  specials: SpecialId[];
  /** Coins handed back to the player after a miss. */
  returned: number;
  /** Change to the player's stack. */
  net: number;
  potDelta: number;
  sideDelta: number;
}

export interface SettleCtx {
  mode: Mode;
  pot: number;
  sidePot: number;
  low: number;
  high: number;
  lossStreak: number;
  isBot: boolean;
}

/** Settles one turn. `d` is the drawn number (ignored for a skip). */
export function settle(ctx: SettleCtx, action: Action, d: number): Outcome {
  const base = { type: action.type, specials: [] as SpecialId[], returned: 0, potDelta: 0, sideDelta: 0 };
  if (action.type === "skip") return { ...base, stake: 0, won: false, net: 0 };

  const { mode, pot, sidePot, low, high } = ctx;
  const inside = low < d && d < high;
  const specials = mode.ruleset === "all" && inside ? specialsFor(low, high, d, ctx.lossStreak, ctx.isBot) : [];
  const bonus = specials.reduce((sum, id) => sum + SPECIALS[id].mult * mode.bonus, 0);
  // A special pays the whole pot once (side pot included) plus the house bonuses.
  const jackpot = specials.length > 0 ? pot + sidePot + bonus : 0;
  const emptied = specials.length > 0 ? { potDelta: -pot, sideDelta: -sidePot } : {};

  if (action.type === "bet") {
    const stake = action.stake;
    if (inside) {
      const tier = winTier(low, high, d);
      if (specials.length > 0) return { ...base, ...emptied, stake, drawn: d, won: true, tier, specials, net: jackpot };
      const profit = Math.ceil((stake * TIER_PCT[tier]) / 100);
      return { ...base, stake, drawn: d, won: true, tier, net: profit, potDelta: -profit };
    }
    const returned = lossReturn(stake);
    const toPot = stake - returned;
    const room = Math.max(0, mode.potCap - pot);
    const potDelta = Math.min(toPot, room);
    return { ...base, stake, drawn: d, won: false, returned, net: -toPot, potDelta, sideDelta: toPot - potDelta };
  }

  if (action.type === "squeeze") {
    const stake = squeezeStake(pot, action.stepPct);
    if (inside) {
      // Pays (1 + step/10) x stake in total; the house covers the profit.
      const profit = stake * (action.stepPct / 10);
      return { ...base, ...emptied, stake, drawn: d, won: true, specials, net: profit + jackpot };
    }
    return { ...base, stake, drawn: d, won: false, net: -stake };
  }

  const stake = action.stake;
  if (inside) {
    const mult = RISK_MULT[insideCount(low, high)] ?? 1;
    const profit = Math.ceil(stake * mult) - stake;
    return { ...base, ...emptied, stake, drawn: d, won: true, specials, net: profit + jackpot };
  }
  const returned = Math.ceil(stake * 0.5);
  return { ...base, stake, drawn: d, won: false, returned, net: -(stake - returned) };
}

/**
 * Seat order for a main round. Up to 5 seats: the starter moves one seat clockwise each round.
 * 6 to 10 seats: mirror alternation ("last goes first next"), then a mini-toss for round 5 among seats that have not started yet.
 */
export function roundOrder(seats: number, tossWinner: number, round: number, rng: Rng = Math.random): number[] {
  const run = (startRel: number, dir: 1 | -1) =>
    Array.from({ length: seats }, (_, i) => (tossWinner + startRel + dir * i + seats * 2) % seats);
  if (seats <= 5) return run(round - 1, 1);
  const half = Math.floor(seats / 2);
  if (round === 1) return run(0, 1);
  if (round === 2) return run(seats - 1, -1);
  if (round === 3) return run(half, 1);
  if (round === 4) return run(half - 1, -1);
  const started = new Set([0, seats - 1, half, half - 1]);
  const fresh = Array.from({ length: seats }, (_, i) => i).filter((i) => !started.has(i));
  return run(fresh[Math.floor(rng() * fresh.length)]!, 1);
}

/** Whether a main round runs clockwise. */
export const roundClockwise = (seats: number, round: number) => seats <= 5 || round % 2 === 1;

// Round 6: least-count showdown.
export const BUCKETS = [
  { label: "3–5", lo: 3, hi: 5, mult: 4 },
  { label: "6–10", lo: 6, hi: 10, mult: 2 },
  { label: "11–15", lo: 11, hi: 15, mult: 1.5 },
  { label: "16–19", lo: 16, hi: 19, mult: 1 },
] as const;

export const leastCount = (a: number, b: number, d: number) => Math.min(a + b, a + d, b + d);
export const bucketOf = (least: number) => BUCKETS.findIndex((b) => least >= b.lo && least <= b.hi);

/** Option A winners split the final pot equally, then the house multiplies each share by its bucket. */
export function bucketPayouts(finalPot: number, winnerBuckets: number[]): number[] {
  if (winnerBuckets.length === 0) return [];
  const share = Math.ceil(finalPot / winnerBuckets.length);
  return winnerBuckets.map((b) => Math.ceil(share * BUCKETS[b]!.mult));
}

/** Equal split, rounded up; the house absorbs the rounding. */
export const equalShare = (finalPot: number, winners: number) => (winners > 0 ? Math.ceil(finalPot / winners) : 0);

/** Chance of each bucket for a player who has seen close card `a`. */
export function bucketOdds(a: number): number[] {
  const hits = BUCKETS.map(() => 0);
  let total = 0;
  for (let b = POOL_MIN; b <= POOL_MAX; b++) {
    if (b === a) continue;
    for (let d = POOL_MIN; d <= POOL_MAX; d++) {
      if (d === a || d === b) continue;
      total++;
      const i = bucketOf(leastCount(a, b, d));
      if (i >= 0) hits[i]!++;
    }
  }
  return hits.map((h) => h / total);
}
