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

// Every style keeps the player's own face; what changes is the paint and the outfit.
const PAINTED =
  "hand-painted game character art in the style of a battle royale game's character portraits: semi-realistic digital painting " +
  "with visible brushwork, a strong warm key light, deep soft shadows and a crisp dark outline around the figure";
export const ART_STYLES = {
  game: { paint: PAINTED, outfit: "a worn olive combat helmet with a chin strap and an olive tactical vest over a field shirt", legs: "cargo trousers and boots" },
  casino: { paint: PAINTED, outfit: "a black tuxedo jacket, a white shirt and a gold bow tie", legs: "black trousers and polished shoes" },
  anime: {
    paint: "a modern anime character with crisp line art and soft cel shading",
    outfit: "a smart dark jacket with gold trim",
    legs: "slim trousers and boots",
  },
  // Kept for versions of the app that still offer it.
  real: { paint: "a polished, realistic studio portrait with flattering cinematic lighting", outfit: "a smart dark jacket", legs: "dark trousers and shoes" },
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

type Picture = ReturnType<typeof readImage>;

/**
 * Stores a picture as the player's own and removes the ones it replaces. The standing lobby character goes with
 * the picture it was painted from: a picture saved without one leaves the player with none.
 */
export async function savePhoto(userId: string, image: Picture, figure?: Picture | null): Promise<{ url: string; figureUrl: string | null }> {
  const stamp = Date.now();
  const path = `${userId}/${stamp}.${image.ext}`;
  const figurePath = figure ? `${userId}/${stamp}-figure.${figure.ext}` : null;
  const { data: before, error: readError } = await supabaseAdmin.from("profiles").select("photo_path, figure_path").eq("id", userId).maybeSingle();
  if (readError) throw readError;
  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(path, image.bytes, { contentType: image.type, upsert: true });
  if (error) throw error;
  let savedFigure: string | null = null;
  if (figure && figurePath) {
    const { error: figureError } = await supabaseAdmin.storage.from(BUCKET).upload(figurePath, figure.bytes, { contentType: figure.type, upsert: true });
    if (!figureError) savedFigure = figurePath;
  }
  const { error: saveError } = await supabaseAdmin
    .from("profiles")
    .update({ photo_path: path, figure_path: savedFigure, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (saveError) throw saveError;
  const old = [before?.photo_path, before?.figure_path].filter((p): p is string => !!p);
  if (old.length > 0) await supabaseAdmin.storage.from(BUCKET).remove(old);
  const url = await photoUrl(path);
  if (!url) throw apiError(500, "The picture was saved but could not be shown.");
  return { url, figureUrl: await photoUrl(savedFigure) };
}

export async function clearPhoto(userId: string): Promise<void> {
  const { data: before, error } = await supabaseAdmin.from("profiles").select("photo_path, figure_path").eq("id", userId).maybeSingle();
  if (error) throw error;
  const { error: saveError } = await supabaseAdmin
    .from("profiles")
    .update({ photo_path: null, figure_path: null, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (saveError) throw saveError;
  const old = [before?.photo_path, before?.figure_path].filter((p): p is string => !!p);
  if (old.length > 0) await supabaseAdmin.storage.from(BUCKET).remove(old);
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

// The likeness is the point of the feature, so it is spelled out and the model is told what not to improve.
const SAME =
  "This must be unmistakably the same person: keep their exact face shape, eyes, eyebrows, nose, mouth, skin tone, hairline, " +
  "hairstyle, facial hair, glasses and age. Do not beautify, slim or change their features.";

/**
 * Repaints the player's own photo as a game portrait, which becomes their picture, and as the full-length
 * character that stands in their lobby. Both are painted at once from the same photo.
 */
export async function makeArt(userId: string, image: Picture, style: ArtStyle): Promise<{ url: string; figureUrl: string | null; left: number }> {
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
  const look = ART_STYLES[style];
  const photo = () => new File([image.bytes], `photo.${image.ext}`, { type: image.type });
  const portrait = editImage({
    model: "openai/gpt-image-2.5-sunburst",
    image: photo(),
    prompt:
      `Repaint the person in this photo as ${look.paint}. ${SAME} Head and shoulders, facing the viewer, a slight confident smile. ` +
      `They wear ${look.outfit}. Backdrop: muted dark olive-brown, softly textured, with a vignette. Square. No text, no logo, no frame.`,
    size: "1024x1024",
    quality: "medium",
    output_format: "jpeg",
    output_compression: 80,
  });
  // The standing character is an extra: when it cannot be painted the portrait still counts.
  const standing = editImage({
    model: "openai/gpt-image-2.5-sunburst",
    image: photo(),
    prompt:
      `Paint the person in this photo as a full-body game character, as ${look.paint}. ${SAME} Full body from head to shoes, entirely in ` +
      "frame with a small margin above the head and below the feet, standing upright facing the viewer in a relaxed confident pose, " +
      `hands empty. They wear ${look.outfit}, ${look.legs}. No weapons. Transparent background, no floor, no shadow, no text.`,
    size: "1024x1536",
    quality: "low",
    background: "transparent",
    output_format: "webp",
    output_compression: 80,
  }).catch(() => null);

  let result: Awaited<typeof portrait>;
  try {
    result = await portrait;
  } catch (e) {
    await standing;
    await giveBack();
    throw e;
  }
  const b64 = result.data?.[0]?.b64_json;
  const figureB64 = (await standing)?.data?.[0]?.b64_json;
  if (!b64) {
    await giveBack();
    throw apiError(409, "That photo could not be turned into a portrait. Try a clear photo of your face.");
  }
  let figure: Picture | null = null;
  try {
    figure = figureB64 ? readImage(figureB64) : null;
  } catch {
    figure = null;
  }
  return { ...(await savePhoto(userId, readImage(b64), figure)), left: left - 1 };
}
