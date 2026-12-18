// Runs the city tables. The match state holds every player's hidden tiles and the deck, so no player can read the
// table rows: this module is the only reader and writer, through the admin client, and every entry point takes a
// user id the route has already verified. Each caller gets back only what their seat may see.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";

import { cityById, GATHER_MS, MAX_PLAYERS, MIN_PLAYERS, seatCost, STALE_MS } from "../../expo/lib/game/cities";
import type { R6Choice } from "../../expo/lib/game/match";
import {
  advance,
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
import type { Action } from "../../expo/lib/game/rules";

import { apiError } from "./api-route";

export type TableOp =
  | { kind: "view" }
  | { kind: "act"; action: Action }
  | { kind: "pick"; choice: R6Choice }
  | { kind: "leave" };

export interface TableResult {
  id: string;
  city: string;
  status: string;
  now: number;
  waiting: { players: string[]; startsAt: number | null; since: number } | null;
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
    .select("id, city, status, state, version")
    .eq("id", tableId)
    .maybeSingle();
  if (error) throw error;
  if (!table) throw apiError(404, "That table has closed.");
  const city = cityById(table.city);
  if (!city) throw apiError(404, "That table has closed.");
  const base = { id: table.id, city: table.city, now, waiting: null, game: null, notice: null };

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
      if (op.kind === "act" || op.kind === "pick") throw apiError(404, "You are not seated at that table.");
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
    if (op.kind !== "view") throw apiError(409, "The match has not started yet.");

    await supabaseAdmin
      .from("online_table_players")
      .update({ seen_at: new Date(now).toISOString() })
      .eq("table_id", tableId)
      .eq("user_id", userId);

    // Only players whose app is still checking in count towards starting.
    const fresh = rows.filter((r) => r.user_id === userId || now - Date.parse(r.seen_at) < STALE_MS);
    const { data: profiles, error: profilesError } = await supabaseAdmin
      .from("profiles")
      .select("id, name, coins")
      .in(
        "id",
        fresh.map((r) => r.user_id),
      );
    if (profilesError) throw profilesError;
    const profileOf = (id: string) => profiles.find((p) => p.id === id);
    const waitingState = (table.state ?? {}) as { startsAt?: number };
    let startsAt = waitingState.startsAt ?? null;

    if (fresh.length < MIN_PLAYERS) {
      if (startsAt !== null) {
        if (!(await save(tableId, table.version, "waiting", {}))) return null;
        startsAt = null;
      }
    } else if (startsAt === null) {
      startsAt = now + (fresh.length >= MAX_PLAYERS ? 0 : GATHER_MS);
      if (!(await save(tableId, table.version, "waiting", { startsAt }))) return null;
    } else if (now >= startsAt) {
      const able = fresh.filter((r) => (profileOf(r.user_id)?.coins ?? 0) >= seatCost(city));
      const unable = fresh.filter((r) => !able.includes(r)).map((r) => r.user_id);
      const absent = rows.filter((r) => !fresh.includes(r)).map((r) => r.user_id);
      if (able.length < MIN_PLAYERS) {
        if (!(await save(tableId, table.version, "waiting", {}, {}, [...unable, ...absent]))) return null;
        if (unable.includes(userId)) {
          return { ...base, status: "left", notice: `A seat in ${city.name} costs ${seatCost(city)} coins.` };
        }
        startsAt = null;
      } else {
        const state = startOnline(
          city,
          able.map((r) => ({
            userId: r.user_id,
            name: displayName(profileOf(r.user_id)?.name ?? ""),
            stack: profileOf(r.user_id)?.coins ?? 0,
          })),
          now,
          rng,
        );
        if (!(await save(tableId, table.version, "playing", state, {}, [...unable, ...absent]))) return null;
        // Read it back through the playing path, so every caller sees the same thing.
        return null;
      }
    }
    return {
      ...base,
      status: "waiting",
      waiting: {
        players: fresh.map((r) => displayName(profileOf(r.user_id)?.name ?? "")),
        startsAt,
        since: Date.parse(mine.joined_at),
      },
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
  const { error: userError } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (userError) throw userError;
}
