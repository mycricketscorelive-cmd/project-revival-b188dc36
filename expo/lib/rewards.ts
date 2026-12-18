// Reward faucets: pure functions over a small record, so the cooldown rules can be tested.
// Days and weeks are counted in UTC, as the game bible requires.

export type Rng = () => number;

export interface Rewards {
  lastHourly: number | null;
  lastChest: number | null;
  /** UTC day number of the last daily claim, and which day of the 7-day streak it was. */
  lastDaily: number | null;
  streakDay: number;
  /** UTC day the free spin was used. */
  spinDay: number | null;
  /** Extra spins, one from each Vault Chest. */
  bonusSpins: number;
  week: { id: number; matches: number };
  lastWeek: { matches: number; claimed: boolean } | null;
}

export const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
export const HOURLY = 100;
export const CHEST = 100;
export const CHEST_MS = 5 * HOUR_MS;
export const DAILY = [100, 150, 200, 300, 400, 500, 750];
export const WEEKLY_TIERS = [
  { matches: 5, amount: 500 },
  { matches: 15, amount: 1000 },
  { matches: 30, amount: 1500 },
];
export const SPIN_PRIZES = [25, 50, 75, 100, 150, 250, 500];
const SPIN_WEIGHTS = [30, 25, 18, 12, 8, 5, 2];

export const utcDay = (now: number) => Math.floor(now / DAY_MS);
/** Weeks start on Monday, UTC. */
export const weekId = (now: number) => Math.floor((utcDay(now) + 3) / 7);

export const newRewards = (now: number): Rewards => ({
  lastHourly: null,
  lastChest: null,
  lastDaily: null,
  streakDay: 0,
  spinDay: null,
  bonusSpins: 0,
  week: { id: weekId(now), matches: 0 },
  lastWeek: null,
});

type Claim = { rewards: Rewards; coins: number } | null;

/** When a cooldown reward can next be claimed; 0 means now. */
export const readyAt = (last: number | null, cooldown: number) => (last === null ? 0 : last + cooldown);

export function claimHourly(r: Rewards, now: number): Claim {
  if (readyAt(r.lastHourly, HOUR_MS) > now) return null;
  return { rewards: { ...r, lastHourly: now }, coins: HOURLY };
}

/** The Vault Chest: coins and one extra spin, every 5 hours. */
export function claimChest(r: Rewards, now: number): Claim {
  if (readyAt(r.lastChest, CHEST_MS) > now) return null;
  return { rewards: { ...r, lastChest: now, bonusSpins: r.bonusSpins + 1 }, coins: CHEST };
}

/** Which streak day is up next, and whether it can be claimed today. A missed day starts again from day 1. */
export function dailyStatus(r: Rewards, now: number): { ready: boolean; day: number; amount: number } {
  const today = utcDay(now);
  if (r.lastDaily === today) return { ready: false, day: r.streakDay, amount: DAILY[r.streakDay - 1] };
  const day = r.lastDaily === today - 1 ? (r.streakDay % 7) + 1 : 1;
  return { ready: true, day, amount: DAILY[day - 1] };
}

export function claimDaily(r: Rewards, now: number): Claim {
  const s = dailyStatus(r, now);
  if (!s.ready) return null;
  return { rewards: { ...r, lastDaily: utcDay(now), streakDay: s.day }, coins: s.amount };
}

/** Moves a finished week into `lastWeek` once a new one has begun. */
export function rollWeek(r: Rewards, now: number): Rewards {
  const id = weekId(now);
  if (r.week.id === id) return r;
  return {
    ...r,
    lastWeek: r.week.id === id - 1 ? { matches: r.week.matches, claimed: false } : null,
    week: { id, matches: 0 },
  };
}

export function countMatch(r: Rewards, now: number): Rewards {
  const rolled = rollWeek(r, now);
  return { ...rolled, week: { ...rolled.week, matches: rolled.week.matches + 1 } };
}

export const weeklyAmount = (matches: number) =>
  WEEKLY_TIERS.reduce((best, t) => (matches >= t.matches ? t.amount : best), 0);

/** Loyalty coins for the matches finished last week, claimed once. */
export function claimWeekly(r: Rewards, now: number): Claim {
  const rolled = rollWeek(r, now);
  if (!rolled.lastWeek || rolled.lastWeek.claimed) return null;
  const coins = weeklyAmount(rolled.lastWeek.matches);
  if (coins === 0) return null;
  return { rewards: { ...rolled, lastWeek: { ...rolled.lastWeek, claimed: true } }, coins };
}

export const spinsLeft = (r: Rewards, now: number) => (r.spinDay === utcDay(now) ? 0 : 1) + r.bonusSpins;

/** One free spin a day, then any spins earned from chests. */
export function spin(r: Rewards, now: number, rng: Rng): Claim {
  if (spinsLeft(r, now) === 0) return null;
  const rewards = r.spinDay === utcDay(now) ? { ...r, bonusSpins: r.bonusSpins - 1 } : { ...r, spinDay: utcDay(now) };
  let roll = rng() * SPIN_WEIGHTS.reduce((a, b) => a + b, 0);
  let i = 0;
  while (i < SPIN_WEIGHTS.length - 1 && roll >= SPIN_WEIGHTS[i]) roll -= SPIN_WEIGHTS[i++];
  return { rewards, coins: SPIN_PRIZES[i] };
}

/** How many rewards can be claimed right now. */
export function readyCount(r: Rewards, now: number): number {
  const rolled = rollWeek(r, now);
  return (
    (readyAt(r.lastHourly, HOUR_MS) <= now ? 1 : 0) +
    (readyAt(r.lastChest, CHEST_MS) <= now ? 1 : 0) +
    (dailyStatus(r, now).ready ? 1 : 0) +
    (spinsLeft(r, now) > 0 ? 1 : 0) +
    (rolled.lastWeek && !rolled.lastWeek.claimed && weeklyAmount(rolled.lastWeek.matches) > 0 ? 1 : 0)
  );
}

export { nameProblem } from "./name";
