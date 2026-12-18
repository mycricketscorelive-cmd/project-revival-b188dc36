import { type Match, type R6Choice, legalFor } from "./match";
import { type Action, bucketOdds, BUCKETS, type Rng } from "./rules";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** A practice opponent's turn. Easy plays loose, Hard only bets when the odds pay. */
export function botAction(m: Match, seat: number, rng: Rng): Action {
  const legal = legalFor(m, seat);
  if (!legal.canBet) return { type: "skip" };
  const p = legal.chance;
  const threshold = m.difficulty === "easy" ? 0.3 : m.difficulty === "medium" ? 0.45 : 0.55;
  if (p < threshold) {
    if (m.difficulty === "easy" && legal.canRisk && rng() < 0.3) {
      return { type: "risk", stake: clamp(8, legal.minStake, legal.maxStake) };
    }
    return { type: "skip" };
  }
  const share =
    m.difficulty === "hard" ? clamp((p - 0.4) * 1.2, 0.1, 0.6) : m.difficulty === "medium" ? 0.25 : 0.15 + rng() * 0.3;
  return { type: "bet", stake: clamp(Math.round(legal.maxStake * share), legal.minStake, legal.maxStake) };
}

/** A practice opponent's showdown path after peeking at close card `a`. */
export function botShowdownChoice(m: Match, a: number, rng: Rng): R6Choice {
  const odds = bucketOdds(a);
  if (m.difficulty === "easy") {
    const pick = Math.floor(rng() * (BUCKETS.length + 1));
    return pick === BUCKETS.length ? "none" : pick;
  }
  let best = 0;
  odds.forEach((p, i) => {
    if (p * BUCKETS[i]!.mult > odds[best]! * BUCKETS[best]!.mult) best = i;
  });
  return odds[best]! >= (m.difficulty === "hard" ? 0.3 : 0.2) ? best : "none";
}
