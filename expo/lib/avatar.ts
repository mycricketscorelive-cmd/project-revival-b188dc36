// A player's character, built from the Avataaars artwork by Pablo Stanley (free for personal and commercial use),
// drawn through DiceBear. A look is a plain map of part to chosen value, so it can be saved and sent as is.
import * as avataaars from "@dicebear/avataaars";
import { createAvatar } from "@dicebear/core";

export type Look = Record<string, string>;
/** A look as it arrives from storage or the server: any part may be missing. */
export type LooseLook = Record<string, string | undefined>;

export interface Part {
  key: string;
  label: string;
  values: readonly string[];
  /** The values are colours (hex without #), shown as swatches. */
  color?: boolean;
  /** The part can be left off. */
  optional?: boolean;
}

export const NONE = "none";

export const PARTS: readonly Part[] = [
  { key: "skinColor", label: "Skin", color: true, values: ["ffdbb4", "edb98a", "f8d25c", "fd9841", "d08b5b", "ae5d29", "614335"] },
  {
    key: "top",
    label: "Hair",
    optional: true,
    values: [
      "shortFlat", "shortRound", "shortWaved", "shortCurly", "theCaesar", "theCaesarAndSidePart", "sides", "shavedSides", "frizzle",
      "shaggy", "shaggyMullet", "dreads01", "dreads02", "fro", "froBand", "bob", "bun", "curly", "curvy", "dreads", "frida",
      "longButNotTooLong", "miaWallace", "straight01", "straight02", "straightAndStrand", "bigHair", "hat", "turban", "hijab",
      "winterHat1", "winterHat02", "winterHat03", "winterHat04",
    ],
  },
  { key: "hairColor", label: "Hair colour", color: true, values: ["2c1b18", "4a312c", "724133", "a55728", "b58143", "d6b370", "c93305", "f59797", "ecdcbf", "e8e1e1"] },
  { key: "eyes", label: "Eyes", values: ["default", "happy", "wink", "squint", "side", "surprised", "closed", "hearts", "eyeRoll", "winkWacky"] },
  { key: "eyebrows", label: "Brows", values: ["defaultNatural", "default", "flatNatural", "raisedExcitedNatural", "raisedExcited", "upDownNatural", "upDown", "angryNatural", "angry", "unibrowNatural"] },
  { key: "mouth", label: "Mouth", values: ["smile", "default", "twinkle", "serious", "tongue", "grimace", "disbelief", "eating", "concerned"] },
  { key: "facialHair", label: "Beard", optional: true, values: ["beardLight", "beardMedium", "beardMajestic", "moustacheFancy", "moustacheMagnum"] },
  { key: "accessories", label: "Glasses", optional: true, values: ["prescription01", "prescription02", "round", "sunglasses", "wayfarers", "kurt", "eyepatch"] },
  { key: "clothing", label: "Outfit", values: ["blazerAndShirt", "blazerAndSweater", "collarAndSweater", "hoodie", "shirtCrewNeck", "shirtVNeck", "shirtScoopNeck", "overall", "graphicShirt"] },
  { key: "clothesColor", label: "Outfit colour", color: true, values: ["262e33", "3c4f5c", "25557c", "5199e4", "65c9ff", "a7ffc4", "ffffb1", "ffafb9", "ff488e", "ff5c5c", "e6e6e6", "ffffff"] },
];

export const defaultLook = (): Look => ({
  skinColor: "edb98a",
  top: "shortFlat",
  hairColor: "2c1b18",
  eyes: "default",
  eyebrows: "defaultNatural",
  mouth: "smile",
  facialHair: NONE,
  accessories: NONE,
  clothing: "blazerAndShirt",
  clothesColor: "262e33",
});

/** A look with every part valid: unknown or missing values fall back to the default. */
export function cleanLook(raw: LooseLook | null | undefined): Look {
  const base = defaultLook();
  for (const part of PARTS) {
    const v = raw?.[part.key];
    if (v !== undefined && (part.values.includes(v) || (part.optional && v === NONE))) base[part.key] = v;
  }
  return base;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The same look every time for the same name: how computer opponents get their faces. */
export function seededLook(name: string): Look {
  const look: Look = {};
  PARTS.forEach((part, i) => {
    const h = hash(`${name}:${part.key}:${i}`);
    look[part.key] = part.optional && h % 3 !== 0 ? NONE : part.values[h % part.values.length]!;
  });
  // Everyone at the tables keeps a pleasant face.
  look["mouth"] = ["smile", "default", "twinkle", "serious"][hash(name) % 4]!;
  look["eyes"] = ["default", "happy", "squint", "side"][hash(`${name}e`) % 4]!;
  if (look["top"] === NONE) look["top"] = PARTS[1]!.values[hash(`${name}t`) % 16]!;
  return look;
}

export function randomLook(rng: () => number = Math.random): Look {
  const look: Look = {};
  for (const part of PARTS) {
    look[part.key] = part.optional && rng() < 0.6 ? NONE : part.values[Math.floor(rng() * part.values.length)]!;
  }
  if (look["top"] === NONE) look["top"] = "shortFlat";
  return look;
}

const drawn = new Map<string, string>();

/** The character as SVG text. Each look is drawn once and remembered. */
export function lookSvg(raw: LooseLook | null | undefined): string {
  const look = cleanLook(raw);
  const key = PARTS.map((p) => look[p.key]).join("|");
  const hit = drawn.get(key);
  if (hit) return hit;
  const on = (k: string) => look[k] !== NONE;
  const options = {
    seed: key,
    skinColor: [look["skinColor"]],
    top: on("top") ? [look["top"]] : ["shortFlat"],
    topProbability: on("top") ? 100 : 0,
    hairColor: [look["hairColor"]],
    hatColor: [look["clothesColor"]],
    eyes: [look["eyes"]],
    eyebrows: [look["eyebrows"]],
    mouth: [look["mouth"]],
    facialHair: on("facialHair") ? [look["facialHair"]] : ["beardLight"],
    facialHairProbability: on("facialHair") ? 100 : 0,
    facialHairColor: [look["hairColor"]],
    accessories: on("accessories") ? [look["accessories"]] : ["round"],
    accessoriesProbability: on("accessories") ? 100 : 0,
    accessoriesColor: ["262e33"],
    clothing: [look["clothing"]],
    clothesColor: [look["clothesColor"]],
    clothingGraphic: ["diamond"],
  } as unknown as Partial<avataaars.Options>;
  // The artwork's descriptive header is not drawable; everything else is.
  const svg = createAvatar(avataaars, options).toString().replace(/<metadata[\s\S]*?<\/metadata>/, "");
  if (drawn.size > 400) drawn.clear();
  drawn.set(key, svg);
  return svg;
}
