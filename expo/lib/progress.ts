// Levels and badges: pure functions over a small record of what the player has done, so `bun test` can run them.
import type { SFSymbol } from "expo-symbols";

export interface Stats {
  matches: number;
  /** Matches left with more coins than the player sat down with. */
  wins: number;
  betsWon: number;
  specials: number;
  /** Times a special emptied the whole pot into the player's stack. */
  potsTaken: number;
  bestWin: number;
  bestStreak: number;
  xp: number;
}

export const newStats = (): Stats => ({ matches: 0, wins: 0, betsWon: 0, specials: 0, potsTaken: 0, bestWin: 0, bestStreak: 0, xp: 0 });

/** Experience for each thing a player does at a table. */
export const XP = { match: 20, win: 30, bet: 5, special: 50 } as const;

/** A bet of the player's own has been settled. */
export function afterHand(s: Stats, o: { type: string; won: boolean; specials: readonly unknown[] }): Stats {
  if (o.type === "skip" || !o.won) return s;
  return {
    ...s,
    betsWon: s.betsWon + 1,
    specials: s.specials + o.specials.length,
    potsTaken: s.potsTaken + (o.specials.length > 0 ? 1 : 0),
    xp: s.xp + XP.bet + XP.special * o.specials.length,
  };
}

/** A match has been played to the finish; `net` is what it was worth to the player. */
export function afterMatch(s: Stats, net: number): Stats {
  return {
    ...s,
    matches: s.matches + 1,
    wins: s.wins + (net > 0 ? 1 : 0),
    bestWin: Math.max(s.bestWin, net),
    xp: s.xp + XP.match + (net > 0 ? XP.win : 0),
  };
}

/** Level 1 needs 100 experience to pass, level 2 needs 200, and so on. */
export function levelFor(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let into = Math.max(0, Math.floor(xp));
  while (into >= level * 100) {
    into -= level * 100;
    level += 1;
  }
  return { level, into, need: level * 100 };
}

export const RANKS = ["Newcomer", "Regular", "Card Reader", "Sharp", "Table Captain", "Vault Keeper", "Legend"];
export const rankFor = (level: number) => RANKS[Math.min(RANKS.length - 1, Math.floor((level - 1) / 3))]!;

export interface Badge {
  id: string;
  name: string;
  how: string;
  icon: SFSymbol;
  earned: (s: Stats) => boolean;
  /** How far along the player is, as [done, needed]. */
  progress: (s: Stats) => [number, number];
}

const count = (read: (s: Stats) => number, goal: number) => ({
  earned: (s: Stats) => read(s) >= goal,
  progress: (s: Stats): [number, number] => [Math.min(read(s), goal), goal],
});

export const BADGES: Badge[] = [
  { id: "first", name: "First Seat", how: "Finish your first match", icon: "gamecontroller", ...count((s) => s.matches, 1) },
  { id: "regular", name: "Regular", how: "Finish 10 matches", icon: "calendar", ...count((s) => s.matches, 10) },
  { id: "veteran", name: "Table Veteran", how: "Finish 50 matches", icon: "shield", ...count((s) => s.matches, 50) },
  { id: "money", name: "In the Money", how: "Leave a table with more than you brought", icon: "banknote", ...count((s) => s.wins, 1) },
  { id: "hot", name: "Hot Hand", how: "Land 25 bets", icon: "flame", ...count((s) => s.betsWon, 25) },
  { id: "eye", name: "Sharp Eye", how: "Land 100 bets", icon: "eye", ...count((s) => s.betsWon, 100) },
  { id: "special", name: "Special Delivery", how: "Hit your first special", icon: "sparkles", ...count((s) => s.specials, 1) },
  { id: "breaker", name: "Vault Breaker", how: "Take the whole pot 5 times", icon: "lock.open", ...count((s) => s.potsTaken, 5) },
  { id: "roller", name: "High Roller", how: "Win 500 coins in one match", icon: "dice", ...count((s) => s.bestWin, 500) },
  { id: "week", name: "Seven Straight", how: "Claim the daily reward 7 days in a row", icon: "bolt", ...count((s) => s.bestStreak, 7) },
  { id: "l5", name: "Rising", how: "Reach level 5", icon: "star", ...count((s) => levelFor(s.xp).level, 5) },
  { id: "l10", name: "Champion", how: "Reach level 10", icon: "trophy", ...count((s) => levelFor(s.xp).level, 10) },
];

export const earnedBadges = (s: Stats) => BADGES.filter((b) => b.earned(s));
