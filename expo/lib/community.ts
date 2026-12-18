import { supabase } from "@/integrations/supabase/client";
import { getState, update } from "@/lib/store";

export type ChatChannelType = "global" | "country" | "language" | "clan" | "team";

export interface ClanItem {
  id: string;
  tag: string;
  name: string;
  description: string;
  country: string;
  language: string;
  emblem: string;
  leaderId: string | null;
  memberCount: number;
}

export interface ClanMemberItem {
  clanId: string;
  userId: string;
  displayName: string;
  role: string;
  joinedAt: string;
}

export interface ChatMessageItem {
  id: number;
  channelType: ChatChannelType;
  channelKey: string;
  userId: string;
  senderName: string;
  senderAvatar: number;
  senderClanTag: string | null;
  body: string;
  createdAt: string;
}

// Narrow dynamic helper for newly added RLS tables not yet reflected in generated DB types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as unknown as {
  from(table: string): any;
  auth: typeof supabase.auth;
  channel(name: string): any;
  removeChannel(ch: unknown): Promise<unknown>;
};

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user?.id) throw new Error("Sign in to use community features.");
  return data.user.id;
}

export async function syncProfilePreferences(): Promise<{ country: string; language: string } | null> {
  const { data } = await supabase.auth.getUser();
  if (!data.user?.id) return null;
  const { data: row, error } = await sb
    .from("profiles")
    .select("country, language")
    .eq("id", data.user.id)
    .maybeSingle();
  if (error || !row) return null;
  const country = typeof row.country === "string" && row.country ? row.country : getState().country;
  const language = typeof row.language === "string" && row.language ? row.language : getState().language;
  update({ country, language });
  return { country, language };
}

export async function saveProfilePreferences(prefs: { country?: string; language?: string; matchLanguage?: string }): Promise<void> {
  const patch: Record<string, string> = {};
  if (prefs.country) patch["country"] = prefs.country;
  if (prefs.language) patch["language"] = prefs.language;
  update({
    ...(prefs.country ? { country: prefs.country } : {}),
    ...(prefs.language ? { language: prefs.language } : {}),
    ...(prefs.matchLanguage ? { matchLanguage: prefs.matchLanguage } : prefs.language ? { matchLanguage: prefs.language } : {}),
  });
  const { data } = await supabase.auth.getUser();
  if (!data.user?.id || Object.keys(patch).length === 0) return;
  const { error } = await sb.from("profiles").update(patch).eq("id", data.user.id);
  if (error) throw new Error(error.message);
}

export async function listClans(search = ""): Promise<ClanItem[]> {
  let query = sb
    .from("clans")
    .select("id, tag, name, description, country, language, emblem, leader_id")
    .order("created_at", { ascending: false })
    .limit(40);
  const q = search.trim();
  if (q) {
    const escaped = q.replace(/[%_]/g, "");
    query = query.or(`name.ilike.%${escaped}%,tag.ilike.%${escaped}%`);
  }
  const { data: clans, error } = await query;
  if (error) throw new Error(error.message);

  const { data: members } = await sb.from("clan_members").select("clan_id");
  const counts = new Map<string, number>();
  for (const m of (members ?? []) as { clan_id: string }[]) {
    counts.set(m.clan_id, (counts.get(m.clan_id) ?? 0) + 1);
  }

  return ((clans ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row["id"]),
    tag: String(row["tag"]),
    name: String(row["name"]),
    description: String(row["description"] ?? ""),
    country: String(row["country"] ?? "GLOBAL"),
    language: String(row["language"] ?? "en"),
    emblem: String(row["emblem"] ?? "shield"),
    leaderId: row["leader_id"] ? String(row["leader_id"]) : null,
    memberCount: counts.get(String(row["id"])) ?? 0,
  }));
}

export async function fetchMyClan(): Promise<{ clan: ClanItem; role: string; members: ClanMemberItem[] } | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user?.id) return null;
  const { data: membership, error } = await sb
    .from("clan_members")
    .select("clan_id, role")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (error || !membership) {
    if (getState().clan !== null) update({ clan: null });
    return null;
  }

  const clanId = String(membership.clan_id);
  const [{ data: clanRow }, { data: memberRows }] = await Promise.all([
    sb.from("clans").select("id, tag, name, description, country, language, emblem, leader_id").eq("id", clanId).maybeSingle(),
    sb.from("clan_members").select("clan_id, user_id, display_name, role, joined_at").eq("clan_id", clanId).order("joined_at", { ascending: true }),
  ]);
  if (!clanRow) return null;

  const members: ClanMemberItem[] = ((memberRows ?? []) as Array<Record<string, unknown>>).map((r) => ({
    clanId: String(r["clan_id"]),
    userId: String(r["user_id"]),
    displayName: String(r["display_name"] ?? "Player"),
    role: String(r["role"] ?? "member"),
    joinedAt: String(r["joined_at"] ?? ""),
  }));

  const clan: ClanItem = {
    id: String(clanRow.id),
    tag: String(clanRow.tag),
    name: String(clanRow.name),
    description: String(clanRow.description ?? ""),
    country: String(clanRow.country ?? "GLOBAL"),
    language: String(clanRow.language ?? "en"),
    emblem: String(clanRow.emblem ?? "shield"),
    leaderId: clanRow.leader_id ? String(clanRow.leader_id) : null,
    memberCount: members.length,
  };
  update({ clan: { id: clan.id, tag: clan.tag, name: clan.name, role: String(membership.role) } });
  return { clan, role: String(membership.role), members };
}

export async function joinClan(clanId: string, displayName: string): Promise<void> {
  const userId = await requireUserId();
  await sb.from("clan_members").delete().eq("user_id", userId);
  const { error } = await sb.from("clan_members").insert({
    clan_id: clanId,
    user_id: userId,
    display_name: displayName || "Player",
    role: "member",
  });
  if (error) throw new Error(error.message);
  await fetchMyClan();
}

export async function createClan(
  input: { tag: string; name: string; description: string; country: string; language: string },
  displayName: string,
): Promise<ClanItem> {
  const userId = await requireUserId();
  const tag = input.tag.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6);
  const name = input.name.trim().slice(0, 24);
  if (tag.length < 2) throw new Error("Clan tag must be 2 to 6 letters or numbers.");
  if (name.length < 3) throw new Error("Clan name must be at least 3 characters.");

  const { data: created, error } = await sb
    .from("clans")
    .insert({
      tag,
      name,
      description: input.description.trim().slice(0, 160),
      country: input.country || "GLOBAL",
      language: input.language || "en",
      emblem: "crown",
      leader_id: userId,
    })
    .select("id, tag, name, description, country, language, emblem, leader_id")
    .single();
  if (error) {
    if (error.code === "23505") throw new Error("That Clan name or tag is already taken.");
    throw new Error(error.message);
  }

  await sb.from("clan_members").delete().eq("user_id", userId);
  await sb.from("clan_members").insert({
    clan_id: created.id,
    user_id: userId,
    display_name: displayName || "Player",
    role: "leader",
  });
  await fetchMyClan();

  return {
    id: String(created.id),
    tag: String(created.tag),
    name: String(created.name),
    description: String(created.description ?? ""),
    country: String(created.country ?? "GLOBAL"),
    language: String(created.language ?? "en"),
    emblem: String(created.emblem ?? "crown"),
    leaderId: userId,
    memberCount: 1,
  };
}

export async function leaveClan(): Promise<void> {
  const userId = await requireUserId();
  const { error } = await sb.from("clan_members").delete().eq("user_id", userId);
  if (error) throw new Error(error.message);
  update({ clan: null });
}

export async function fetchChatMessages(channelType: ChatChannelType, channelKey: string): Promise<ChatMessageItem[]> {
  const { data, error } = await sb
    .from("chat_messages")
    .select("id, channel_type, channel_key, user_id, sender_name, sender_avatar, sender_clan_tag, body, created_at")
    .eq("channel_type", channelType)
    .eq("channel_key", channelKey)
    .order("created_at", { ascending: false })
    .limit(45);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Array<Record<string, unknown>>).reverse().map((r) => ({
    id: Number(r["id"]),
    channelType: String(r["channel_type"]) as ChatChannelType,
    channelKey: String(r["channel_key"]),
    userId: String(r["user_id"]),
    senderName: String(r["sender_name"] ?? "Player"),
    senderAvatar: Number(r["sender_avatar"] ?? 0),
    senderClanTag: r["sender_clan_tag"] ? String(r["sender_clan_tag"]) : null,
    body: String(r["body"]),
    createdAt: String(r["created_at"]),
  }));
}

export async function sendChatMessage(input: {
  channelType: ChatChannelType;
  channelKey: string;
  body: string;
  senderName: string;
  senderAvatar: number;
  senderClanTag: string | null;
}): Promise<ChatMessageItem> {
  const userId = await requireUserId();
  const clean = input.body.trim().slice(0, 280);
  if (!clean) throw new Error("Type a message first.");
  const { data, error } = await sb
    .from("chat_messages")
    .insert({
      channel_type: input.channelType,
      channel_key: input.channelKey,
      user_id: userId,
      sender_name: input.senderName || "Player",
      sender_avatar: input.senderAvatar,
      sender_clan_tag: input.senderClanTag,
      body: clean,
    })
    .select("id, channel_type, channel_key, user_id, sender_name, sender_avatar, sender_clan_tag, body, created_at")
    .single();
  if (error) throw new Error(error.message);
  return {
    id: Number(data.id),
    channelType: String(data.channel_type) as ChatChannelType,
    channelKey: String(data.channel_key),
    userId: String(data.user_id),
    senderName: String(data.sender_name ?? "Player"),
    senderAvatar: Number(data.sender_avatar ?? 0),
    senderClanTag: data.sender_clan_tag ? String(data.sender_clan_tag) : null,
    body: String(data.body),
    createdAt: String(data.created_at),
  };
}

export function subscribeToChatChannel(
  channelType: ChatChannelType,
  channelKey: string,
  onInsert: (msg: ChatMessageItem) => void,
): () => void {
  const channel = sb
    .channel(`chat:${channelType}:${channelKey}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "chat_messages",
        filter: `channel_type=eq.${channelType}`,
      },
      (payload: { new?: Record<string, unknown> }) => {
        const r = payload.new;
        if (!r || String(r["channel_key"]) !== channelKey) return;
        onInsert({
          id: Number(r["id"]),
          channelType,
          channelKey,
          userId: String(r["user_id"]),
          senderName: String(r["sender_name"] ?? "Player"),
          senderAvatar: Number(r["sender_avatar"] ?? 0),
          senderClanTag: r["sender_clan_tag"] ? String(r["sender_clan_tag"]) : null,
          body: String(r["body"]),
          createdAt: String(r["created_at"]),
        });
      },
    )
    .subscribe();

  return () => {
    sb.removeChannel(channel);
  };
}
