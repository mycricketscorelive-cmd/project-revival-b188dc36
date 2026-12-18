import { describe, expect, test } from "bun:test";

import { AWAY_MS, cleanPlayerId, ONLINE_MS, presenceOf, showPlayerId } from "./social";

describe("online status", () => {
  const now = 1_000_000_000;
  test("a player who never checked in is offline", () => {
    expect(presenceOf(null, now, null)).toBe("offline");
  });
  test("a recent check-in is online, and says where the player is", () => {
    expect(presenceOf(now - 5_000, now, null)).toBe("online");
    expect(presenceOf(now - 5_000, now, "waiting")).toBe("waiting");
    expect(presenceOf(now - ONLINE_MS, now, "playing")).toBe("playing");
  });
  test("a phone that goes quiet turns away, then offline, even with a seat held", () => {
    expect(presenceOf(now - ONLINE_MS - 1, now, "playing")).toBe("away");
    expect(presenceOf(now - AWAY_MS, now, null)).toBe("away");
    expect(presenceOf(now - AWAY_MS - 1, now, "playing")).toBe("offline");
  });
});

describe("player ids", () => {
  test("eight digits, however they are typed", () => {
    expect(cleanPlayerId("1234 5678")).toBe("12345678");
    expect(cleanPlayerId(" 1234-5678 ")).toBe("12345678");
  });
  test("anything else is not a player id", () => {
    expect(cleanPlayerId("1234567")).toBeNull();
    expect(cleanPlayerId("123456789")).toBeNull();
    expect(cleanPlayerId("meera123")).toBeNull();
  });
  test("shown in two groups of four", () => {
    expect(showPlayerId("12345678")).toBe("1234 5678");
  });
});
