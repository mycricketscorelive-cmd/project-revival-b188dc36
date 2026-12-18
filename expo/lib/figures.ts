// The characters that can stand in the lobby until a player has one painted from their own photo.
import { type LooseLook } from "./avatar";

export const FIGURES = [
  { id: "ace", label: "The Ace", source: require("../assets/figures/ace.webp") as number },
  { id: "queen", label: "The Queen", source: require("../assets/figures/queen.webp") as number },
  { id: "jack", label: "The Jack", source: require("../assets/figures/jack.webp") as number },
  { id: "lady", label: "The Lady", source: require("../assets/figures/lady.webp") as number },
] as const;

export type FigureId = (typeof FIGURES)[number]["id"];

/** The key a chosen figure is saved under, beside the parts of the player's character. */
export const STAND = "stand";

/** The figure the player chose; a player who has not chosen gets the same one every time, by their name. */
export function figureFor(look: LooseLook | null | undefined, name: string) {
  const chosen = FIGURES.find((f) => f.id === look?.[STAND]);
  if (chosen) return chosen;
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return FIGURES[h % FIGURES.length]!;
}
