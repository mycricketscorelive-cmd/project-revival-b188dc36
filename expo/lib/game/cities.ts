// The public city tables. Pure data, shared by the phone and the server that runs the tables.
import type { Mode, Ruleset } from "./rules";

export interface City extends Mode {
  /** Shown under the city's name. */
  kind: string;
}

export const CITIES: City[] = [
  { id: "hyderabad", name: "Hyderabad", kind: "Classic", ruleset: "classic", ante: 25, fee: 0, bonus: 25, potCap: 1000 },
  { id: "mumbai", name: "Mumbai", kind: "All conditions", ruleset: "all", ante: 100, fee: 0, bonus: 100, potCap: 4000 },
  { id: "delhi", name: "Delhi", kind: "High-roller", ruleset: "all", ante: 250, fee: 0, bonus: 250, potCap: 10000 },
];

/** How a city's computer opponents play, and how many seats its table has against them. */
export const AI_TABLES: Record<string, { difficulty: "easy" | "medium" | "hard"; seats: number; label: string }> = {
  hyderabad: { difficulty: "easy", seats: 4, label: "Easy opponents, 4 seats" },
  mumbai: { difficulty: "medium", seats: 5, label: "Steady opponents, 5 seats" },
  delhi: { difficulty: "hard", seats: 6, label: "Sharp opponents, 6 seats" },
};

export const cityById = (id: string): City | undefined => CITIES.find((c) => c.id === id);

/** Coins a player needs to take a seat. */
export const seatCost = (mode: Mode) => mode.ante + mode.fee;

/** A city table starts only with real players: at least this many. */
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;
/** Once two are seated, the table holds the door this long for others. */
export const GATHER_MS = 8000;
/** A waiting player who stops checking in gives up the seat. */
export const STALE_MS = 20000;
/** A player waiting alone is asked whether to keep waiting or leave after this long. */
export const ALONE_ASK_MS = 60000;

/** Friends tables: opened by one player, joined by the others with its code. They are stored under this city id. */
export const FRIENDS_CITY = "friends";
export const FRIEND_ANTES = [10, 25, 50, 100, 250] as const;
export const FRIEND_SEATS = { min: 2, max: 6 } as const;
export interface FriendsConfig {
  ruleset: Ruleset;
  ante: number;
  /** How many players the host lets sit down. */
  seats: number;
}

/** Reads a stored or submitted setup, falling back to the usual table for anything out of range. */
export function friendsConfig(raw: unknown): FriendsConfig {
  const r = (raw ?? {}) as Record<string, unknown>;
  const ante = FRIEND_ANTES.find((a) => a === r["ante"]) ?? 25;
  const seats = Number.isInteger(r["seats"]) ? Math.max(FRIEND_SEATS.min, Math.min(FRIEND_SEATS.max, r["seats"] as number)) : 4;
  return { ruleset: r["ruleset"] === "classic" ? "classic" : "all", ante, seats };
}

/** The ante sets the bonus unit and the pot cap, in the same proportion as the city tables. */
export const friendsMode = (cfg: FriendsConfig): Mode => ({
  id: FRIENDS_CITY,
  name: cfg.ruleset === "all" ? "Friends · All conditions" : "Friends · Classic",
  ruleset: cfg.ruleset,
  ante: cfg.ante,
  fee: 0,
  bonus: cfg.ante,
  potCap: cfg.ante * 40,
});

/** Invite codes: six characters, without the ones that are easy to misread. */
export const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
export const cleanCode = (typed: string) => typed.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LENGTH);
