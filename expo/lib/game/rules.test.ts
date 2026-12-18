import { describe, expect, test } from "bun:test";

import { act, createMatch, next, resolveShowdown } from "./match";
import { bucketPayouts, equalShare, legalActions, type Mode, roundOrder, settle, shuffledDeck } from "./rules";

const all: Mode = { id: "t", name: "T", ruleset: "all", ante: 25, fee: 0, bonus: 25, potCap: 1000 };
const classic: Mode = { ...all, ruleset: "classic" };
const ctx = (low: number, high: number, mode = all, pot = 100) => ({
  mode, pot, sidePot: 0, low, high, lossStreak: 0, isBot: false,
});

describe("standard bet", () => {
  test("same-type pair, matching parity and prime pays 200%", () => {
    expect(settle(ctx(9, 21), { type: "bet", stake: 10 }, 13).net).toBe(10);
  });
  test("same-type pair, matching parity, not prime pays 175% rounded up", () => {
    const o = settle(ctx(9, 23), { type: "bet", stake: 10 }, 15);
    expect(o.net).toBe(8);
    expect(o.potDelta).toBe(-8);
  });
  test("same-type pair, opposite parity pays 150% even if prime", () => {
    expect(settle(ctx(10, 20, classic), { type: "bet", stake: 10 }, 13).net).toBe(5);
  });
  test("mixed pair: prime pays 175%, otherwise 150%", () => {
    expect(settle(ctx(4, 15), { type: "bet", stake: 10 }, 11).net).toBe(8);
    expect(settle(ctx(4, 15), { type: "bet", stake: 10 }, 6).net).toBe(5);
  });
  test("a miss returns 25% rounded up and the rest goes to the pot", () => {
    const o = settle(ctx(9, 21), { type: "bet", stake: 10 }, 30);
    expect(o.returned).toBe(3);
    expect(o.potDelta).toBe(7);
    expect(settle(ctx(9, 21), { type: "bet", stake: 4 }, 9).potDelta).toBe(3);
  });
  test("pot cap: the overflow goes to the showdown side pot", () => {
    const o = settle({ ...ctx(9, 21), pot: 998 }, { type: "bet", stake: 20 }, 30);
    expect(o.potDelta).toBe(2);
    expect(o.sideDelta).toBe(13);
  });
});

describe("specials", () => {
  test("3 & 11 drawing 7 pays the pot once plus the summed house bonuses", () => {
    const o = settle(ctx(3, 11), { type: "bet", stake: 10 }, 7);
    expect(o.specials).toEqual(["centre", "bothPrime", "lucky7"]);
    expect(o.net).toBe(100 + 5 * 25);
    expect(o.potDelta).toBe(-100);
  });
  test("classic tables have no specials", () => {
    const o = settle(ctx(3, 11, classic), { type: "bet", stake: 10 }, 7);
    expect(o.specials).toEqual([]);
    expect(o.net).toBe(10);
  });
  test("comeback king needs 5 straight losses and never goes to a bot", () => {
    const five = { ...ctx(10, 30), lossStreak: 5 };
    expect(settle(five, { type: "bet", stake: 10 }, 16).specials).toEqual(["comeback"]);
    expect(settle({ ...five, isBot: true }, { type: "bet", stake: 10 }, 16).specials).toEqual([]);
    expect(settle({ ...five, lossStreak: 4 }, { type: "bet", stake: 10 }, 16).specials).toEqual([]);
  });
});

describe("tight hands", () => {
  test("a gap of two offers only the squeeze on all-conditions tables", () => {
    const l = legalActions({ mode: all, pot: 100, balance: 30, low: 14, high: 16 });
    expect(l.canBet).toBe(false);
    expect(l.squeezeSteps).toEqual([10, 20, 30]);
  });
  test("squeeze win pays (1 + step/10) x stake plus Perfect Centre and Crazy 2", () => {
    const o = settle(ctx(1, 3), { type: "squeeze", stepPct: 50 }, 2);
    expect(o.stake).toBe(50);
    expect(o.net).toBe(250 + 100 + 11 * 25);
  });
  test("squeeze miss loses the whole stake to the house", () => {
    const o = settle(ctx(14, 16), { type: "squeeze", stepPct: 30 }, 22);
    expect(o.net).toBe(-30);
    expect(o.potDelta).toBe(0);
  });
  test("risk pays 7/5/4/3 x and gives half back on a miss", () => {
    expect(settle(ctx(20, 23), { type: "risk", stake: 10 }, 22).net).toBe(60);
    expect(settle(ctx(20, 24), { type: "risk", stake: 10 }, 21).net).toBe(40);
    expect(settle(ctx(20, 26), { type: "risk", stake: 10 }, 22).net).toBe(20);
    const miss = settle(ctx(20, 24), { type: "risk", stake: 5 }, 30);
    expect(miss.returned).toBe(3);
    expect(miss.net).toBe(-2);
    expect(miss.potDelta).toBe(0);
  });
  test("bets start at 4 coins and stop at the smaller of balance and pot", () => {
    expect(legalActions({ mode: all, pot: 100, balance: 3, low: 5, high: 30 }).canBet).toBe(false);
    expect(legalActions({ mode: all, pot: 60, balance: 500, low: 5, high: 30 }).maxStake).toBe(60);
  });
});

describe("table flow", () => {
  test("the starter moves one seat clockwise each round", () => {
    expect([1, 2, 3, 4, 5].map((r) => roundOrder(4, 2, r)[0])).toEqual([2, 3, 0, 1, 2]);
  });
  test("6 to 10 seats: round 2 mirrors round 1, round 4 mirrors round 3, five different starters", () => {
    const o = [1, 2, 3, 4, 5].map((r) => roundOrder(8, 3, r, () => 0));
    expect(o[0]).toEqual([3, 4, 5, 6, 7, 0, 1, 2]);
    expect(o[1]).toEqual(o[0].slice().reverse());
    expect(o[2][0]).toBe(7);
    expect(o[3]).toEqual(o[2].slice().reverse());
    expect(new Set(o.map((order) => order[0])).size).toBe(5);
    o.forEach((order) => expect(order.slice().sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]));
  });
  test("a comeback streak carries into the next match at the same table", () => {
    const m = createMatch(all, "easy", [{ name: "A", isBot: false, stack: 500, lossStreak: 5 }, { name: "B", isBot: true, stack: 500 }], Math.random);
    expect(m.seats[0].lossStreak).toBe(5);
  });
  test("a deck holds 1 to 40 once each", () => {
    expect(shuffledDeck(Math.random).sort((a, b) => a - b)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });
  test("showdown: winners split equally, then 4x / 2x / 1.5x / 1x", () => {
    expect(bucketPayouts(100, [0, 3])).toEqual([200, 50]);
    expect(bucketPayouts(100, [2, 2, 1])).toEqual([51, 51, 68]);
    expect(equalShare(100, 3)).toBe(34);
  });
  test("a pot under 10 goes straight to the showdown, and unlocked paths pay nobody twice", () => {
    const players = [0, 1].map((i) => ({ name: `P${i}`, isBot: i > 0, stack: 500 }));
    let m = next(createMatch(all, "easy", players, Math.random), Math.random);
    m = { ...m, pot: 11, seats: m.seats.map((s) => ({ ...s, hand: [10, 31] as [number, number] })), deck: [20] };
    m = next(act(m, { type: "bet", stake: 4 }), Math.random);
    expect(m.pot).toBe(9);
    expect(m.phase).toBe("r6pick");
    const done = resolveShowdown(m, ["none", "none"]);
    expect(done.phase).toBe("over");
    const paid = done.r6!.seats.reduce((sum, s) => sum + (s.payout ?? 0), 0);
    expect(paid === 0 || paid >= 9).toBe(true);
  });
});
