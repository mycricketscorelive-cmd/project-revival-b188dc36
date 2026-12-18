// Players' pictures and characters. Pictures live in a private bucket that only this module touches, through the
// admin client and always for a user id the route has verified; other players get a link that works for a day.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import type { Face } from "../../expo/lib/game/online";

import { apiError } from "./api-route";

const BUCKET = "avatars";
const LINK_SECONDS = 86400;
/** AI portraits a player may make each day; every one is a paid model call. */
export const ART_PER_DAY = 3;
const MAX_BYTES = 3 << 20;

export const ART_STYLES = {
  anime: "a clean, modern anime character portrait with crisp line art and soft cel shading",
  game: "a stylised 3D game hero portrait, like a character from a modern mobile battle game, with detailed lighting",
  real: "a polished, realistic studio portrait with flattering cinematic lighting",
} as const;
export type ArtStyle = keyof typeof ART_STYLES;

const links = new Map<string, { url: string; until: number }>();

/** A link to a stored picture. Links are remembered while they have more than an hour left. */
export async function photoUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const hit = links.get(path);
  if (hit && hit.until > Date.now() + 3600_000) return hit.url;
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS);
  if (error || !data) return null;
  if (links.size > 2000) links.clear();
  links.set(path, { url: data.signedUrl, until: Date.now() + LINK_SECONDS * 1000 });
  return data.signedUrl;
}

/** A stored character, or null when the player has not built one. */
export function lookOf(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string") out[k] = v;
  return Object.keys(out).length > 0 ? out : null;
}

export async function faceOf(profile: { look?: unknown; photo_path?: string | null } | undefined): Promise<Face> {
  return { look: lookOf(profile?.look), photo: await photoUrl(profile?.photo_path) };
}

/** Reads a picture sent as base64 and checks it really is a JPEG, PNG or WebP of a sensible size. */
export function readImage(base64: string): { bytes: Uint8Array<ArrayBuffer>; type: "image/jpeg" | "image/png" | "image/webp"; ext: string } {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    const raw = atob(base64.replace(/^data:[^,]*,/, ""));
    bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  } catch {
    throw apiError(400, "That picture could not be read.");
  }
  if (bytes.length < 200 || bytes.length > MAX_BYTES) throw apiError(400, "That picture is too large. Choose a smaller one.");
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { bytes, type: "image/jpeg", ext: "jpg" };
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { bytes, type: "image/png", ext: "png" };
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) return { bytes, type: "image/webp", ext: "webp" };
  throw apiError(400, "That file is not a picture.");
}

/** Stores a picture as the player's own and removes the one it replaces. */
export async function savePhoto(userId: string, image: ReturnType<typeof readImage>): Promise<string> {
  const path = `${userId}/${Date.now()}.${image.ext}`;
  const { data: before, error: readError } = await supabaseAdmin.from("profiles").select("photo_path").eq("id", userId).maybeSingle();
  if (readError) throw readError;
  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(path, image.bytes, { contentType: image.type, upsert: true });
  if (error) throw error;
  const { error: saveError } = await supabaseAdmin
    .from("profiles")
    .update({ photo_path: path, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (saveError) throw saveError;
  if (before?.photo_path) await supabaseAdmin.storage.from(BUCKET).remove([before.photo_path]);
  const url = await photoUrl(path);
  if (!url) throw apiError(500, "The picture was saved but could not be shown.");
  return url;
}

export async function clearPhoto(userId: string): Promise<void> {
  const { data: before, error } = await supabaseAdmin.from("profiles").select("photo_path").eq("id", userId).maybeSingle();
  if (error) throw error;
  const { error: saveError } = await supabaseAdmin
    .from("profiles")
    .update({ photo_path: null, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (saveError) throw saveError;
  if (before?.photo_path) await supabaseAdmin.storage.from(BUCKET).remove([before.photo_path]);
}

/** Removes every picture a player has stored, before their account goes. */
export async function removePhotos(userId: string): Promise<void> {
  const { data } = await supabaseAdmin.storage.from(BUCKET).list(userId);
  if (data && data.length > 0) await supabaseAdmin.storage.from(BUCKET).remove(data.map((f) => `${userId}/${f.name}`));
}

const today = () => new Date().toISOString().slice(0, 10);

/** AI portraits the player can still make today. */
export function artLeft(profile: { art_day?: string | null; art_count?: number | null } | null | undefined): number {
  const used = profile?.art_day === today() ? (profile.art_count ?? 0) : 0;
  return Math.max(0, ART_PER_DAY - used);
}

/** Redraws the player's own photo in a game style and makes it their picture. */
export async function makeArt(userId: string, image: ReturnType<typeof readImage>, style: ArtStyle): Promise<{ url: string; left: number }> {
  const { data: profile, error } = await supabaseAdmin.from("profiles").select("art_day, art_count").eq("id", userId).maybeSingle();
  if (error) throw error;
  const left = artLeft(profile);
  if (left <= 0) throw apiError(409, `You have made your ${ART_PER_DAY} portraits for today. Come back tomorrow.`);
  // Counted before the model runs, so a second tap cannot slip past the day's allowance.
  const { error: countError } = await supabaseAdmin
    .from("profiles")
    .update({ art_day: today(), art_count: ART_PER_DAY - left + 1 })
    .eq("id", userId);
  if (countError) throw countError;

  // A portrait that was not made does not count against the day.
  const giveBack = () => supabaseAdmin.from("profiles").update({ art_count: ART_PER_DAY - left }).eq("id", userId);
  const { editImage } = await import("@lovable.dev/ai-gateway");
  let result: Awaited<ReturnType<typeof editImage<"openai/gpt-image-2.5-sunburst">>>;
  try {
    result = await editImage({
      model: "openai/gpt-image-2.5-sunburst",
      image: new File([image.bytes], `photo.${image.ext}`, { type: image.type }),
      prompt:
        `Redraw the person in this photo as ${ART_STYLES[style]}. Keep their likeness: face shape, skin tone, hair, ` +
        "glasses and facial hair if any. Head and shoulders, facing the viewer, centred, friendly confident expression. " +
        "Background: dark emerald green with a soft gold rim light. Square avatar. No text, no logos, no frame.",
      size: "1024x1024",
      quality: "low",
      output_format: "jpeg",
      output_compression: 80,
    });
  } catch (e) {
    await giveBack();
    throw e;
  }
  const b64 = result.data?.[0]?.b64_json;
  if (!b64) {
    await giveBack();
    throw apiError(409, "That photo could not be turned into a portrait. Try a clear photo of your face.");
  }
  return { url: await savePhoto(userId, readImage(b64)), left: left - 1 };
}
