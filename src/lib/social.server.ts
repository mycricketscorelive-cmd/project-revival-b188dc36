// Friends and online status. Players cannot read each other's profiles or the friendships table: this module is the
// only reader and writer, through the admin client, always for a user id the route has verified, and it hands back
// only what one player may know about another (Player ID, name, face, status).
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import {
  cleanPlayerId,
  MAX_FRIENDS,
  MAX_PENDING,
  ONLINE_MS,
  type Presence,
  PRESENCE_ORDER,
  presenceOf,
  type Relation,
  SEARCH_LIMIT,
} from "../../expo/lib/game/social";

import { apiError } from "./api-route";
import { faceOf } from "./faces.server";

export interface PlayerCard {
  playerId: string;
  name: string;
  hue: number;
  look: Record<string, string> | null;
  photo: string | null;
  status: Presence;
  relation: Relation;
}

const CARD_COLUMNS = "id, player_id, name, avatar, look, photo_path, last_seen_at";
type ProfileRow = {
  id: string;
  player_id: string | null;
  name: string;
  avatar: number;
  look: unknown;
  photo_path: string | null;
  last_seen_at: string | null;
};
type Friendship = { requester_id: string; receiver_id: string; status: string };

const relationOf = (me: string, f: Friendship | undefined): Relation =>
  !f ? "none" : f.status === "accepted" ? "friends" : f.requester_id === me ? "sent" : "received";

/** Records that the player's app is open right now. */
export async function touch(userId: string): Promise<void> {
  const { error } = await supabaseAdmin.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", userId);
  if (error) throw error;
}

/** Which of these players hold a seat, and whether their table is being played. */
async function seatsOf(ids: string[]): Promise<Map<string, "waiting" | "playing">> {
  const out = new Map<string, "waiting" | "playing">();
  if (ids.length === 0) return out;
  const { data, error } = await supabaseAdmin.from("online_table_players").select("user_id, online_tables(status)").eq("active", true).in("user_id", ids);
  if (error) throw error;
  for (const row of data) out.set(row.user_id, row.online_tables?.status === "playing" ? "playing" : "waiting");
  return out;
}

async function cards(me: string, rows: ProfileRow[], relations: Map<string, Relation>): Promise<PlayerCard[]> {
  const seats = await seatsOf(rows.map((r) => r.id));
  const now = Date.now();
  const out = await Promise.all(
    rows
      .filter((r) => r.id !== me && r.player_id)
      .map(async (r) => {
        const relation = relations.get(r.id) ?? "none";
        const face = await faceOf(r);
        return {
          playerId: r.player_id ?? "",
          name: r.name.trim() || "Player",
          hue: r.avatar,
          look: face.look,
          photo: face.photo,
          // What a player is doing is their friends' business only.
          status: relation === "friends" ? presenceOf(r.last_seen_at ? Date.parse(r.last_seen_at) : null, now, seats.get(r.id) ?? null) : ("offline" as const),
          relation,
        };
      }),
  );
  return out.sort((a, b) => PRESENCE_ORDER[a.status] - PRESENCE_ORDER[b.status] || a.name.localeCompare(b.name));
}

async function friendshipsOf(userId: string): Promise<Friendship[]> {
  const { data, error } = await supabaseAdmin
    .from("friendships")
    .select("requester_id, receiver_id, status")
    .or(`requester_id.eq.${userId},receiver_id.eq.${userId}`)
    .limit(MAX_FRIENDS + MAX_PENDING * 2 + 50);
  if (error) throw error;
  return data;
}

const other = (me: string, f: Friendship) => (f.requester_id === me ? f.receiver_id : f.requester_id);

/** The player's friends, the requests waiting for their answer and the ones they sent. */
export async function listFriends(userId: string): Promise<{ friends: PlayerCard[]; received: PlayerCard[]; sent: PlayerCard[] }> {
  const all = await friendshipsOf(userId);
  if (all.length === 0) return { friends: [], received: [], sent: [] };
  const relations = new Map(all.map((f) => [other(userId, f), relationOf(userId, f)]));
  const { data, error } = await supabaseAdmin.from("profiles").select(CARD_COLUMNS).in("id", [...relations.keys()]);
  if (error) throw error;
  const list = await cards(userId, data, relations);
  return {
    friends: list.filter((p) => p.relation === "friends"),
    received: list.filter((p) => p.relation === "received"),
    sent: list.filter((p) => p.relation === "sent"),
  };
}

/** What the lobby shows without opening the friends screen. */
export async function socialCounts(userId: string): Promise<{ requests: number; online: number }> {
  const all = await friendshipsOf(userId);
  const requests = all.filter((f) => f.status === "pending" && f.receiver_id === userId).length;
  const friendIds = all.filter((f) => f.status === "accepted").map((f) => other(userId, f));
  if (friendIds.length === 0) return { requests, online: 0 };
  const { count, error } = await supabaseAdmin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .in("id", friendIds)
    .gt("last_seen_at", new Date(Date.now() - ONLINE_MS).toISOString());
  if (error) throw error;
  return { requests, online: count ?? 0 };
}

/** Finds players by Player ID, partial name, or lists recommended active players when query is empty. */
export async function searchPlayers(userId: string, query: string): Promise<PlayerCard[]> {
  const q = query.trim();
  const id = cleanPlayerId(q);
  const digitsOnly = q.replace(/[\s-]/g, "");
  let rows: ProfileRow[];
  if (id) {
    const { data, error } = await supabaseAdmin.from("profiles").select(CARD_COLUMNS).eq("player_id", id).limit(1);
    if (error) throw error;
    rows = data;
  } else if (q === "") {
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select(CARD_COLUMNS)
      .neq("id", userId)
      .not("player_id", "is", null)
      .order("last_seen_at", { ascending: false, nullsFirst: false })
      .limit(SEARCH_LIMIT);
    if (error) throw error;
    rows = data;
  } else if (/^\d{4,7}$/.test(digitsOnly)) {
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select(CARD_COLUMNS)
      .like("player_id", `${digitsOnly}%`)
      .neq("id", userId)
      .order("player_id")
      .limit(SEARCH_LIMIT);
    if (error) throw error;
    rows = data;
  } else {
    if (q.length < 2) return [];
    const escaped = q.replace(/[\\%_]/g, (ch) => `\\${ch}`);
    const pattern = `%${escaped}%`;
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select(CARD_COLUMNS)
      .ilike("name", pattern)
      .neq("id", userId)
      .order("last_seen_at", { ascending: false, nullsFirst: false })
      .limit(SEARCH_LIMIT);
    if (error) throw error;
    rows = data;
  }
  const found = rows.filter((r) => r.id !== userId);
  if (found.length === 0) return [];
  const all = await friendshipsOf(userId);
  const relations = new Map(all.map((f) => [other(userId, f), relationOf(userId, f)]));
  const result = await cards(userId, found, relations);
  return q === "" ? result.filter((p) => p.relation !== "friends") : result;
}

async function accountOf(playerId: string): Promise<string> {
  const id = cleanPlayerId(playerId);
  if (!id) throw apiError(400, "That is not a Player ID.");
  const { data, error } = await supabaseAdmin.from("profiles").select("id").eq("player_id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, "No player has that ID.");
  return data.id;
}

async function between(a: string, b: string): Promise<(Friendship & { id: string }) | null> {
  const { data, error } = await supabaseAdmin
    .from("friendships")
    .select("id, requester_id, receiver_id, status")
    .or(`and(requester_id.eq.${a},receiver_id.eq.${b}),and(requester_id.eq.${b},receiver_id.eq.${a})`)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function accept(id: string, userId: string): Promise<void> {
  const friends = (await friendshipsOf(userId)).filter((f) => f.status === "accepted").length;
  if (friends >= MAX_FRIENDS) throw apiError(409, `You already have ${MAX_FRIENDS} friends. Remove one first.`);
  // Only a request that is still waiting, and only by the player it was sent to.
  const { data, error } = await supabaseAdmin
    .from("friendships")
    .update({ status: "accepted", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("receiver_id", userId)
    .eq("status", "pending")
    .select("id");
  if (error) throw error;
  if (data.length === 0) throw apiError(409, "That request is no longer waiting.");
}

/** Asks another player to be friends. Asking someone who has already asked you makes you friends. */
export async function requestFriend(userId: string, playerId: string): Promise<Relation> {
  const target = await accountOf(playerId);
  if (target === userId) throw apiError(400, "That is your own Player ID.");
  const existing = await between(userId, target);
  if (existing) {
    if (existing.status === "accepted") return "friends";
    if (existing.requester_id === userId) return "sent";
    await accept(existing.id, userId);
    return "friends";
  }
  const mine = await friendshipsOf(userId);
  if (mine.filter((f) => f.status === "accepted").length >= MAX_FRIENDS) throw apiError(409, `You already have ${MAX_FRIENDS} friends. Remove one first.`);
  if (mine.filter((f) => f.status === "pending" && f.requester_id === userId).length >= MAX_PENDING) {
    throw apiError(409, "You have too many requests waiting for an answer. Cancel some first.");
  }
  const { error } = await supabaseAdmin.from("friendships").insert({ requester_id: userId, receiver_id: target });
  if (error) {
    // Both players asked at the same moment: the pair can hold one row, so read what is there now.
    if (error.code === "23505") {
      const now = await between(userId, target);
      if (now && now.status === "pending" && now.receiver_id === userId) {
        await accept(now.id, userId);
        return "friends";
      }
      return relationOf(userId, now ?? undefined);
    }
    throw error;
  }
  return "sent";
}

/** Answers a request that was sent to this player. */
export async function answerFriend(userId: string, playerId: string, yes: boolean): Promise<Relation> {
  const from = await accountOf(playerId);
  const existing = await between(userId, from);
  if (!existing || existing.status !== "pending" || existing.receiver_id !== userId) throw apiError(409, "That request is no longer waiting.");
  if (yes) {
    await accept(existing.id, userId);
    return "friends";
  }
  const { error } = await supabaseAdmin.from("friendships").delete().eq("id", existing.id).eq("receiver_id", userId).eq("status", "pending");
  if (error) throw error;
  return "none";
}

/** Ends a friendship, or takes back a request this player sent. */
export async function removeFriend(userId: string, playerId: string): Promise<Relation> {
  const target = await accountOf(playerId);
  const existing = await between(userId, target);
  if (!existing) return "none";
  // A request that is waiting for this player's answer is declined, not removed: that is answerFriend.
  if (existing.status === "pending" && existing.requester_id !== userId) throw apiError(409, "Answer that request instead.");
  const { error } = await supabaseAdmin.from("friendships").delete().eq("id", existing.id);
  if (error) throw error;
  return "none";
}
