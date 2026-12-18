// Runs the city tables. The match state holds every player's hidden tiles and the deck, so no player can read the
// table rows: this module is the only reader and writer, through the admin client, and every entry point takes a
// user id the route has already verified. Each caller gets back only what their seat may see.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";

import {
  cityById,
  CODE_CHARS,
  CODE_LENGTH,
  type FriendsConfig,
  friendsConfig,
  friendsMode,
  FRIENDS_CITY,
  GATHER_MS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  seatCost,
  STALE_MS,
} from "../../expo/lib/game/cities";
import type { R6Choice } from "../../expo/lib/game/match";
import {
  advance,
  type Face,
  finalDeltas,
  type GameView,
  leaveSeat,
  type OnlineState,
  playerAct,
  playerPick,
  seatNet,
  startOnline,
  viewFor,
} from "../../expo/lib/game/online";
import type { Action, Mode } from "../../expo/lib/game/rules";

import { apiError } from "./api-route";
import { faceOf, removePhotos } from "./faces.server";

export type TableOp =
  | { kind: "view" }
  | { kind: "act"; action: Action }
  | { kind: "pick"; choice: R6Choice }
  | { kind: "leave" }
  /** The host of a friends table deals everyone in. */
  | { kind: "start" };

export interface TableResult {
  id: string;
  city: string;
  status: string;
  now: number;
  waiting: { players: string[]; startsAt: number | null; since: number; faces: Face[] } | null;
  friends: { code: string; host: boolean; seats: number; ruleset: string; ante: number } | null;
  game: GameView | null;
  notice: string | null;
}

const rng = () => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 4294967296;
const displayName = (name: string) => name.trim() || "Player";

async function save(
  id: string,
  version: number,
  status: string,
  state: unknown,
  deltas: Record<string, number> = {},
  release: string[] = [],
): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc("save_online_table", {
    p_id: id,
    p_version: version,
    p_status: status,
    p_state: state as Json,
    p_deltas: deltas,
    p_release: release,
  });
  if (error) throw error;
  return data === true;
}

const NO_TABLE = "00000000-0000-0000-0000-000000000000";

/** The rules and size of a table: a city's, or the setup its host chose. */
function setupOf(table: { city: string; config: Json | null }): { mode: Mode; max: number; friends: FriendsConfig | null } | null {
  if (table.city === FRIENDS_CITY) {
    const cfg = friendsConfig(table.config);
    return { mode: friendsMode(cfg), max: cfg.seats, friends: cfg };
  }
  const city = cityById(table.city);
  return city ? { mode: city, max: MAX_PLAYERS, friends: null } : null;
}

async function coinsOf(userId: string): Promise<number> {
  const { data, error } = await supabaseAdmin.from("profiles").select("coins").eq("id", userId).maybeSingle();
  if (error) throw error;
  return data?.coins ?? 0;
}

async function seatedAt(userId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from("online_table_players")
    .select("table_id")
    .eq("user_id", userId)
    .eq("active", true)
    .maybeSingle();
  if (error) throw error;
  return data?.table_id ?? null;
}

/** Opens a friends table and seats its host. Nothing is charged until the match is dealt. */
export async function createFriends(userId: string, raw: unknown): Promise<{ tableId: string; code: string }> {
  const cfg = friendsConfig(raw);
  if (await seatedAt(userId)) throw apiError(409, "You are already seated at a table. Leave it first.");
  if ((await coinsOf(userId)) < cfg.ante) throw apiError(409, `You need ${cfg.ante} coins to open this table.`);
  for (let attempt = 0; attempt < 5; attempt++) {
    const picks = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));
    const code = Array.from(picks, (n) => CODE_CHARS[n % CODE_CHARS.length]).join("");
    const { data, error } = await supabaseAdmin.rpc("create_friends_table", { p_user: userId, p_code: code, p_config: cfg as unknown as Json });
    if (error) throw error;
    if (data) return { tableId: data, code };
  }
  throw apiError(409, "Could not open a table. Try again.");
}

/** Seats the caller at the friends table with this code. */
export async function joinFriends(userId: string, code: string): Promise<string> {
  const already = await seatedAt(userId);
  if (!already) {
    const { data: table, error: tableError } = await supabaseAdmin
      .from("online_tables")
      .select("config")
      .eq("code", code)
      .eq("status", "waiting")
      .maybeSingle();
    if (tableError) throw tableError;
    if (!table) throw apiError(404, "No table is open with that code. Check it with your friend.");
    const cfg = friendsConfig(table.config);
    if ((await coinsOf(userId)) < cfg.ante) throw apiError(409, `A seat at this table costs ${cfg.ante} coins.`);
  }
  const { data, error } = await supabaseAdmin.rpc("join_friends_table", {
    p_user: userId,
    p_code: code,
    p_stale_seconds: Math.round(STALE_MS / 1000),
  });
  if (error) throw error;
  if (!data) throw apiError(404, "No table is open with that code. Check it with your friend.");
  if (data === NO_TABLE) throw apiError(409, "That table is full.");
  return data;
}

/**
 * The table the player is seated at, if any. A match that has run on while the app was closed is brought up to
 * date first, so coins won or lost at it are in the balance before the lobby shows it.
 */
export async function currentSeat(userId: string): Promise<string | null> {
  const tableId = await seatedAt(userId);
  if (!tableId) return null;
  const { data: table, error } = await supabaseAdmin.from("online_tables").select("status").eq("id", tableId).maybeSingle();
  if (error) throw error;
  if (table?.status !== "playing") return tableId;
  try {
    const seen = await runTable(tableId, userId, { kind: "view" });
    return seen.status === "playing" ? tableId : null;
  } catch {
    return tableId;
  }
}

export async function joinCity(userId: string, cityId: string): Promise<string> {
  const city = cityById(cityId);
  if (!city) throw apiError(404, "That city has no tables.");
  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("coins")
    .eq("id", userId)
    .maybeSingle();
  if (profileError) throw profileError;
  const { data: seated, error: seatedError } = await supabaseAdmin
    .from("online_table_players")
    .select("table_id")
    .eq("user_id", userId)
    .eq("active", true)
    .maybeSingle();
  if (seatedError) throw seatedError;
  if (!seated && (profile?.coins ?? 0) < seatCost(city)) {
    throw apiError(409, `A seat in ${city.name} costs ${seatCost(city)} coins.`);
  }
  const { data, error } = await supabaseAdmin.rpc("join_city_table", {
    p_user: userId,
    p_city: city.id,
    p_max: MAX_PLAYERS,
    p_stale_seconds: Math.round(STALE_MS / 1000),
  });
  if (error) throw error;
  return data;
}

/** Brings a table up to date, applies the caller's move if there is one, and returns the caller's view. */
export async function runTable(tableId: string, userId: string, op: TableOp): Promise<TableResult> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const result = await runOnce(tableId, userId, op);
    if (result) return result;
  }
  throw apiError(409, "The table is busy. Try again.");
}

async function runOnce(tableId: string, userId: string, op: TableOp): Promise<TableResult | null> {
  const now = Date.now();
  const { data: table, error } = await supabaseAdmin
    .from("online_tables")
    .select("id, city, status, state, version, code, config")
    .eq("id", tableId)
    .maybeSingle();
  if (error) throw error;
  if (!table) throw apiError(404, "That table has closed.");
  const setup = setupOf(table);
  if (!setup) throw apiError(404, "That table has closed.");
  const city = setup.mode;
  const friendsInfo = (host: boolean) =>
    setup.friends && table.code ? { code: table.code, host, seats: setup.friends.seats, ruleset: setup.friends.ruleset, ante: setup.friends.ante } : null;
  const base = { id: table.id, city: table.city, now, waiting: null, game: null, notice: null, friends: friendsInfo(false) };

  if (table.status === "waiting") {
    const { data: rows, error: rowsError } = await supabaseAdmin
      .from("online_table_players")
      .select("user_id, joined_at, seen_at")
      .eq("table_id", tableId)
      .eq("active", true)
      .order("joined_at");
    if (rowsError) throw rowsError;
    const mine = rows.find((r) => r.user_id === userId);
    if (!mine) {
      if (op.kind !== "view" && op.kind !== "leave") throw apiError(404, "You are not seated at that table.");
      return { ...base, status: "left", notice: "Your seat was given up because the app was away too long." };
    }

    if (op.kind === "leave") {
      const { error: leaveError } = await supabaseAdmin
        .from("online_table_players")
        .delete()
        .eq("table_id", tableId)
        .eq("user_id", userId);
      if (leaveError) throw leaveError;
      if (rows.length === 1) await supabaseAdmin.from("online_tables").delete().eq("id", tableId).eq("status", "waiting");
      return { ...base, status: "left" };
    }
    if (op.kind !== "view" && op.kind !== "start") throw apiError(409, "The match has not started yet.");

    await supabaseAdmin
      .from("online_table_players")
      .update({ seen_at: new Date(now).toISOString() })
      .eq("table_id", tableId)
      .eq("user_id", userId);

    // Only players whose app is still checking in count towards starting.
    const fresh = rows.filter((r) => r.user_id === userId || now - Date.parse(r.seen_at) < STALE_MS);
    const { data: profiles, error: profilesError } = await supabaseAdmin
      .from("profiles")
      .select("id, name, coins, look, photo_path")
      .in(
        "id",
        fresh.map((r) => r.user_id),
      );
    if (profilesError) throw profilesError;
    const profileOf = (id: string) => profiles.find((p) => p.id === id);
    const waitingState = (table.state ?? {}) as { startsAt?: number };
    let startsAt = waitingState.startsAt ?? null;

    // The host of a friends table is whoever has been seated longest; if they go, the next player takes over.
    const host = fresh[0]?.user_id === userId;
    const deal = async (): Promise<TableResult | null | "short"> => {
      const able = fresh.filter((r) => (profileOf(r.user_id)?.coins ?? 0) >= seatCost(city));
      const unable = fresh.filter((r) => !able.includes(r)).map((r) => r.user_id);
      const absent = rows.filter((r) => !fresh.includes(r)).map((r) => r.user_id);
      if (able.length < MIN_PLAYERS) {
        // Nobody is charged for a table that could not start; seats that cannot pay or have gone quiet are freed.
        if (!(await save(tableId, table.version, "waiting", {}, {}, [...unable, ...absent]))) return null;
        if (unable.includes(userId)) {
          return { ...base, status: "left", notice: `A seat at this table costs ${seatCost(city)} coins.` };
        }
        return "short";
      }
      const players = await Promise.all(
        able.map(async (r) => ({
          userId: r.user_id,
          name: displayName(profileOf(r.user_id)?.name ?? ""),
          stack: profileOf(r.user_id)?.coins ?? 0,
          face: await faceOf(profileOf(r.user_id)),
        })),
      );
      await save(tableId, table.version, "playing", startOnline(city, players, now, rng), {}, [...unable, ...absent]);
      // Read it back through the playing path, so every caller sees the same thing.
      return null;
    };

    if (setup.friends) {
      // Friends tables wait for their host; they never start on a timer.
      if (op.kind === "start") {
        if (!host) throw apiError(409, "Only the host can start this table.");
        if (fresh.length < MIN_PLAYERS) throw apiError(409, "Wait for a friend to sit down first.");
        const dealt = await deal();
        if (dealt === "short") throw apiError(409, "Not enough players have the coins for this table.");
        return dealt;
      }
    } else if (fresh.length < MIN_PLAYERS) {
      if (startsAt !== null) {
        if (!(await save(tableId, table.version, "waiting", {}))) return null;
        startsAt = null;
      }
    } else if (startsAt === null) {
      startsAt = now + (fresh.length >= MAX_PLAYERS ? 0 : GATHER_MS);
      if (!(await save(tableId, table.version, "waiting", { startsAt }))) return null;
    } else if (now >= startsAt) {
      const dealt = await deal();
      if (dealt !== "short") return dealt;
      startsAt = null;
    }
    return {
      ...base,
      status: "waiting",
      waiting: {
        players: fresh.map((r) => displayName(profileOf(r.user_id)?.name ?? "")),
        startsAt,
        since: Date.parse(mine.joined_at),
        faces: await Promise.all(fresh.map((r) => faceOf(profileOf(r.user_id)))),
      },
      friends: friendsInfo(host),
    };
  }

  const stored = table.state as unknown as OnlineState;
  const seat = stored.users.indexOf(userId);
  if (seat < 0) throw apiError(404, "You are not seated at that table.");
  const wasOver = stored.match.phase === "over";
  const wasGone = stored.gone.includes(seat);

  let state = advance(stored, now, rng);
  let deltas: Record<string, number> = {};
  let release: string[] = [];
  // A host's "start" that arrives once the cards are dealt simply shows the table.
  if (op.kind === "act" || op.kind === "pick") {
    const moved =
      op.kind === "act" ? playerAct(state, seat, op.action, now) : playerPick(state, seat, op.choice, now);
    if (typeof moved === "string") throw apiError(409, moved);
    state = advance(moved, now, rng);
  } else if (op.kind === "leave" && !wasGone && state.match.phase !== "over") {
    // Leaving mid-match: the player keeps what their stack is worth now, and the seat is skipped from here on.
    deltas = { [userId]: seatNet(state, seat) };
    release = [userId];
    state = advance(leaveSeat(state, seat), now, rng);
  }

  const over = state.match.phase === "over";
  if (over && !wasOver) {
    // The match just ended: every player still seated gets their winnings or losses, and their seat is freed.
    const final = finalDeltas(state);
    deltas = { ...final, ...deltas };
    release = [...new Set([...release, ...Object.keys(final)])];
  }
  if (state !== stored) {
    if (!(await save(tableId, table.version, over ? "over" : "playing", state, deltas, release))) return null;
  }
  if (wasGone || op.kind === "leave") return { ...base, status: "left" };
  return { ...base, status: over ? "over" : "playing", game: viewFor(state, seat) };
}

/** Before an account is deleted: give up any seat, then remove the player's seat records. */
export async function removePlayer(userId: string): Promise<void> {
  const { data: seated, error } = await supabaseAdmin
    .from("online_table_players")
    .select("table_id")
    .eq("user_id", userId)
    .eq("active", true)
    .maybeSingle();
  if (error) throw error;
  if (seated) await runTable(seated.table_id, userId, { kind: "leave" });
  const { error: deleteError } = await supabaseAdmin.from("online_table_players").delete().eq("user_id", userId);
  if (deleteError) throw deleteError;
  await removePhotos(userId);
  const { error: userError } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (userError) throw userError;
}
