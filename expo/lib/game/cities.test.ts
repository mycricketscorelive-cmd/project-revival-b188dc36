import { expect, test } from "bun:test";

import { cleanCode, friendsConfig, friendsMode } from "./cities";

test("a friends table keeps the host's rules, ante and seats when they are allowed", () => {
  expect(friendsConfig({ ruleset: "classic", ante: 100, seats: 6 })).toEqual({ ruleset: "classic", ante: 100, seats: 6 });
});

test("a setup outside the allowed range falls back to the usual table", () => {
  expect(friendsConfig({ ruleset: "wild", ante: 7, seats: 40 })).toEqual({ ruleset: "all", ante: 25, seats: 6 });
  expect(friendsConfig(null)).toEqual({ ruleset: "all", ante: 25, seats: 4 });
});

test("the ante sets the pot cap at forty antes and no table fee is taken", () => {
  const mode = friendsMode({ ruleset: "all", ante: 50, seats: 4 });
  expect(mode.potCap).toBe(2000);
  expect(mode.fee).toBe(0);
});

test("a typed invite code is tidied to six letters and digits", () => {
  expect(cleanCode(" ab-c2 3xyz ")).toBe("ABC23X");
});
