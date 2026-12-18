import { expect, test } from "bun:test";

import { afterHand, afterMatch, BADGES, earnedBadges, levelFor, newStats, XP } from "./progress";

test("level 1 takes 100 experience, level 2 takes 200 more", () => {
  expect(levelFor(0)).toEqual({ level: 1, into: 0, need: 100 });
  expect(levelFor(99).level).toBe(1);
  expect(levelFor(100)).toEqual({ level: 2, into: 0, need: 200 });
  expect(levelFor(299).level).toBe(2);
  expect(levelFor(300).level).toBe(3);
});

test("a skipped or missed bet earns nothing", () => {
  const s = newStats();
  expect(afterHand(s, { type: "skip", won: false, specials: [] })).toBe(s);
  expect(afterHand(s, { type: "bet", won: false, specials: [] })).toBe(s);
});

test("a landed bet and a special both add experience", () => {
  const s = afterHand(newStats(), { type: "bet", won: true, specials: ["lucky7"] });
  expect(s.betsWon).toBe(1);
  expect(s.specials).toBe(1);
  expect(s.potsTaken).toBe(1);
  expect(s.xp).toBe(XP.bet + XP.special);
});

test("a finished match counts, and a winning one counts more", () => {
  const lost = afterMatch(newStats(), -40);
  expect(lost).toMatchObject({ matches: 1, wins: 0, bestWin: 0, xp: XP.match });
  const won = afterMatch(lost, 120);
  expect(won).toMatchObject({ matches: 2, wins: 1, bestWin: 120, xp: XP.match * 2 + XP.win });
});

test("badges unlock from what the player has done", () => {
  expect(earnedBadges(newStats())).toHaveLength(0);
  const ids = earnedBadges(afterMatch(newStats(), 600)).map((b) => b.id);
  expect(ids).toEqual(["first", "money", "roller"]);
  expect(BADGES.find((b) => b.id === "regular")!.progress(afterMatch(newStats(), 0))).toEqual([1, 10]);
});
