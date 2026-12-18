import { describe, expect, test } from "bun:test";

import { CITIES, MIN_PLAYERS, seatCost } from "./cities";
import { advance, dueAt, finalDeltas, leaveSeat, type OnlineState, playerAct, playerPick, seatNet, startOnline, TIMING, viewFor } from "./online";
import type { Mode } from "./rules";

function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}

const mumbai = CITIES.find((c) => c.id === "mumbai") as Mode;
const start = (rng = seeded(7), n = 3) =>
  startOnline(
    mumbai,
    Array.from({ length: n }, (_, i) => ({ userId: `u${i}`, name: `Player ${i}`, stack: 1000 })),
    0,
    rng,
  );

/** Runs a table to its end with every seat idle. */
function runIdle(s: OnlineState, rng: () => number): OnlineState {
  let cur = s;
  let now = 0;
  while (cur.match.phase !== "over") {
    now = dueAt(cur) ?? now;
    cur = advance(cur, now, rng);
  }
  return cur;
}

describe("city tables", () => {
  test("a table needs at least two real players, and no seat is a computer player", () => {
    expect(MIN_PLAYERS).toBe(2);
    expect(start().match.seats.every((seat) => !seat.isBot)).toBe(true);
  });

  test("every player pays the ante when the match starts", () => {
    const s = start();
    expect(s.match.pot).toBe(mumbai.ante * 3);
    expect(s.match.seats.map((seat) => seat.stack)).toEqual([900, 900, 900]);
    expect(seatCost(mumbai)).toBe(100);
  });

  test("nothing moves before its time, and the toss deals round 1 when it is due", () => {
    const rng = seeded(3);
    const s = start(rng);
    expect(advance(s, TIMING.toss - 1, rng)).toBe(s);
    const dealt = advance(s, TIMING.toss, rng);
    expect(dealt.match.phase).toBe("turn");
    expect(dealt.match.round).toBe(1);
  });

  test("only the seat whose turn it is may act, and only with a legal stake", () => {
    const rng = seeded(11);
    const s = advance(start(rng), TIMING.toss, rng);
    const seat = s.match.order[s.match.turn] as number;
    const other = (seat + 1) % 3;
    expect(playerAct(s, other, { type: "skip" }, 5000)).toBe("It is not your turn.");
    expect(typeof playerAct(s, seat, { type: "bet", stake: 100000 }, 5000)).toBe("string");
    expect(typeof playerAct(s, seat, { type: "bet", stake: 4.5 }, 5000)).toBe("string");
    const skipped = playerAct(s, seat, { type: "skip" }, 5000) as OnlineState;
    expect(skipped.match.phase).toBe("result");
  });

  test("an idle seat is skipped after 30 seconds", () => {
    const rng = seeded(5);
    const s = advance(start(rng), TIMING.toss, rng);
    expect(advance(s, TIMING.toss + TIMING.turn - 1, rng).match.phase).toBe("turn");
    const after = advance(s, TIMING.toss + TIMING.turn, rng);
    expect(after.match.result?.outcome.type).toBe("skip");
  });

  test("a player sees their own tiles but not the deck or anyone else's unplayed tiles", () => {
    const rng = seeded(9);
    const s = advance(start(rng), TIMING.toss, rng);
    const view = viewFor(s, 1);
    expect(view.seats[1]?.hand).toEqual(s.match.seats[1]?.hand ?? null);
    expect(view.seats[0]?.hand).toBeNull();
    expect(view.seats[2]?.hand).toBeNull();
    expect(JSON.stringify(view)).not.toContain("deck");
  });

  test("with every seat idle the match still ends, and coins only move between players, the pot and the house", () => {
    const rng = seeded(21);
    const done = runIdle(start(rng), rng);
    expect(done.match.phase).toBe("over");
    const deltas = finalDeltas(done);
    expect(Object.keys(deltas).sort()).toEqual(["u0", "u1", "u2"]);
    // Nobody bet, so nobody can end below the ante they paid.
    Object.values(deltas).forEach((d) => expect(d).toBeGreaterThanOrEqual(-mumbai.ante));
  });

  test("a player who leaves is settled then and gets nothing more at the end", () => {
    const rng = seeded(13);
    const s = advance(start(rng), TIMING.toss, rng);
    const left = leaveSeat(s, 0);
    const done = runIdle(left, rng);
    expect(Object.keys(finalDeltas(done)).sort()).toEqual(["u1", "u2"]);
    expect(viewFor(done, 1).seats[0]?.gone).toBe(true);
  });

  test("when everyone else leaves, the last player takes the pot and the match ends", () => {
    const rng = seeded(13);
    const s = advance(start(rng, 2), TIMING.toss, rng);
    const done = leaveSeat(s, 0);
    expect(done.match.phase).toBe("over");
    expect(finalDeltas(done)).toEqual({ u1: mumbai.ante });
  });

  test("a showdown path can be locked once, and the showdown plays when everyone has locked", () => {
    const rng = seeded(21);
    let s = start(rng);
    let now = 0;
    while (s.match.phase !== "r6pick" && s.match.phase !== "over") {
      now = dueAt(s) ?? now;
      s = advance(s, now, rng);
    }
    if (s.match.phase !== "r6pick") return;
    const hidden = viewFor(s, 0).showdown;
    expect(hidden?.seats[0]?.a).not.toBeNull();
    expect(hidden?.seats[0]?.b).toBeNull();
    expect(hidden?.seats[1]?.a).toBeNull();
    s = playerPick(s, 0, "none", now + 10) as OnlineState;
    expect(playerPick(s, 0, 1, now + 20)).toBe("Your path is already locked.");
    expect(advance(s, now + 30, rng).match.phase).toBe("r6pick");
    s = playerPick(s, 1, 0, now + 40) as OnlineState;
    s = playerPick(s, 2, "none", now + 50) as OnlineState;
    expect(advance(s, now + 50, rng).match.phase).toBe("over");
  });
});

describe("what leaving costs", () => {
  const classic = { id: "t", name: "T", ruleset: "classic" as const, ante: 25, fee: 0, bonus: 25, potCap: 1000 };
  const seated = (n: number) => Array.from({ length: n }, (_, i) => ({ userId: `u${i}`, name: `P${i}`, stack: 1000 }));
  // A fixed sequence, so the same hands come out each run.
  const rngOf = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0), seed / 4294967296);

  test("a player who leaves gives up exactly what they had put in, and no more", () => {
    const s = startOnline(classic, seated(3), 0, rngOf(7));
    expect(seatNet(leaveSeat(s, 1), 1)).toBe(-25);
  });

  test("the last of a classic pot is shared only among players still seated", () => {
    let s = startOnline(classic, seated(3), 0, rngOf(11));
    s = leaveSeat(s, 2);
    // Everyone idles: every hand is skipped until the rounds run out and the pot is shared.
    s = advance(s, 60 * 60 * 1000, rngOf(3));
    expect(s.match.phase).toBe("over");
    const deltas = finalDeltas(s);
    expect(Object.keys(deltas).sort()).toEqual(["u0", "u1"]);
    // Three antes in the pot, two players left to share them: 75 / 2 rounds up to 38 each, less their own 25.
    expect(deltas["u0"]).toBe(13);
    expect(deltas["u1"]).toBe(13);
    expect(s.match.seats[2]?.stack).toBe(975);
  });
});
