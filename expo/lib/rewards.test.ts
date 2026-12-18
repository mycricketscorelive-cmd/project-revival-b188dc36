import { describe, expect, test } from "bun:test";

import {
  claimChest, claimDaily, claimHourly, claimWeekly, countMatch, nameProblem, newRewards, spin, spinsLeft, weeklyAmount,
} from "./rewards";

const H = 3600000;
const D = 24 * H;
const t0 = 20000 * D + 9 * H; // some UTC morning
const fresh = newRewards(t0);

describe("reward faucets", () => {
  test("hourly gives 100 once an hour", () => {
    const a = claimHourly(fresh, t0)!;
    expect(a.coins).toBe(100);
    expect(claimHourly(a.rewards, t0 + H - 1)).toBeNull();
    expect(claimHourly(a.rewards, t0 + H)!.coins).toBe(100);
  });
  test("the vault chest gives 100 and a spin every 5 hours", () => {
    const a = claimChest(fresh, t0)!;
    expect(a.coins).toBe(100);
    expect(a.rewards.bonusSpins).toBe(1);
    expect(claimChest(a.rewards, t0 + 5 * H - 1)).toBeNull();
    expect(claimChest(a.rewards, t0 + 5 * H)).not.toBeNull();
  });
  test("the daily streak runs 100 to 750 over 7 days, once per UTC day", () => {
    let r = fresh;
    const got: number[] = [];
    for (let d = 0; d < 8; d++) {
      const c = claimDaily(r, t0 + d * D)!;
      got.push(c.coins);
      r = c.rewards;
      expect(claimDaily(r, t0 + d * D + H)).toBeNull();
    }
    expect(got[0]).toBe(100);
    expect(got[6]).toBe(750);
    expect(got[7]).toBe(100);
  });
  test("a missed day restarts the streak", () => {
    const a = claimDaily(claimDaily(fresh, t0)!.rewards, t0 + D)!;
    expect(a.rewards.streakDay).toBe(2);
    expect(claimDaily(a.rewards, t0 + 3 * D)!.rewards.streakDay).toBe(1);
  });
  test("one free spin a day, plus spins from chests", () => {
    const a = spin(fresh, t0, () => 0)!;
    expect(a.coins).toBe(25);
    expect(spin(a.rewards, t0, () => 0)).toBeNull();
    const withChest = claimChest(a.rewards, t0)!.rewards;
    expect(spinsLeft(withChest, t0)).toBe(1);
    expect(spinsLeft(spin(withChest, t0, () => 0.999)!.rewards, t0)).toBe(0);
    expect(spinsLeft(a.rewards, t0 + D)).toBe(1);
  });
  test("weekly loyalty pays 500 to 1,500 for last week's matches, once", () => {
    expect([4, 5, 15, 30].map(weeklyAmount)).toEqual([0, 500, 1000, 1500]);
    let r = fresh;
    for (let i = 0; i < 6; i++) r = countMatch(r, t0);
    expect(claimWeekly(r, t0)).toBeNull();
    const c = claimWeekly(r, t0 + 7 * D)!;
    expect(c.coins).toBe(500);
    expect(claimWeekly(c.rewards, t0 + 7 * D)).toBeNull();
  });
});

test("display names: 3 to 24 characters from the allowed set", () => {
  expect(nameProblem("Vamshi_K.9")).toBeNull();
  expect(nameProblem("Vamshi K")).not.toBeNull();
  expect(nameProblem("ab")).not.toBeNull();
  expect(nameProblem("a".repeat(21))).not.toBeNull();
  expect(nameProblem("bad#name")).not.toBeNull();
});
