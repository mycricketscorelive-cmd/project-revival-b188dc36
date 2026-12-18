import { expect, test } from "bun:test";

import { cleanLook, defaultLook, lookSvg, NONE, PARTS, randomLook, seededLook } from "./avatar";

test("a saved look with unknown parts falls back to the default for those parts only", () => {
  const look = cleanLook({ top: "bob", eyes: "lasers", extra: "x" });
  expect(look["top"]).toBe("bob");
  expect(look["eyes"]).toBe(defaultLook()["eyes"]);
  expect(look["extra"]).toBeUndefined();
});

test("a computer opponent always gets the same face for the same name", () => {
  expect(seededLook("Meera")).toEqual(seededLook("Meera"));
  expect(seededLook("Meera")).not.toEqual(seededLook("Arjun"));
});

test("every look draws, with and without the optional parts", () => {
  for (const look of [defaultLook(), randomLook(), seededLook("Kabir"), { ...defaultLook(), top: NONE, facialHair: "beardMajestic", accessories: "sunglasses" }]) {
    for (const part of PARTS) expect(cleanLook(look)[part.key]).toBeDefined();
    expect(lookSvg(look)).toStartWith("<svg");
  }
});
