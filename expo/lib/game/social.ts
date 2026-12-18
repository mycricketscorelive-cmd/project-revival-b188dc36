// Friends and online status: the rules both the phone and the server go by.

/** How often an open app tells the server it is there. */
export const PING_MS = 25_000;
/** A player who checked in this recently is online; two missed check-ins and a little slack. */
export const ONLINE_MS = 70_000;
/** After that they are away for a while, then offline. */
export const AWAY_MS = 5 * 60_000;

export const MAX_FRIENDS = 200;
/** Requests a player can have waiting for an answer at once. */
export const MAX_PENDING = 50;
export const SEARCH_LIMIT = 20;
export const PLAYER_ID_LENGTH = 8;

/** What a friend is doing right now. */
export type Presence = "online" | "waiting" | "playing" | "away" | "offline";
/** How two players stand: `sent` is a request the viewer made, `received` one waiting for the viewer's answer. */
export type Relation = "none" | "sent" | "received" | "friends";

/**
 * A player's status from the last time their app checked in. Status is never kept as a flag that could stay
 * switched on: a phone that goes quiet turns away, then offline, by itself.
 */
export function presenceOf(lastSeen: number | null, now: number, seat: "waiting" | "playing" | null): Presence {
  if (lastSeen === null) return "offline";
  const quiet = now - lastSeen;
  if (quiet <= ONLINE_MS) return seat ?? "online";
  return quiet <= AWAY_MS ? "away" : "offline";
}

/** Online first, then by name: the order friends are listed in. */
export const PRESENCE_ORDER: Record<Presence, number> = { online: 0, waiting: 1, playing: 2, away: 3, offline: 4 };

/** A Player ID as typed or pasted, with spaces and dashes dropped; null when it is not one. */
export function cleanPlayerId(text: string): string | null {
  const digits = text.replace(/[\s-]/g, "");
  return /^\d+$/.test(digits) && digits.length === PLAYER_ID_LENGTH ? digits : null;
}

/** A Player ID as shown: two groups of four. */
export function showPlayerId(id: string): string {
  return id.length === PLAYER_ID_LENGTH ? `${id.slice(0, 4)} ${id.slice(4)}` : id;
}
