import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers, apiPatch, withoutUndefined } from "@/lib/api-route";

import { Look } from "@/lib/api-schemas/table";

import { nameProblem, sanitizeName } from "../../../../expo/lib/name";

const Me = z.object({
  name: z.string(),
  // The permanent number other players find this player by.
  playerId: z.string().optional(),
  avatar: z.number(),
  // Online coins. They change only when the server settles a match.
  coins: z.number(),
  // The table the player is seated at, if any.
  tableId: z.uuid().nullable(),
  // The character the player built, and a link to their picture when they have one.
  look: Look.nullable().optional(),
  photoUrl: z.string().nullable().optional(),
  // The player painted full length from their photo, standing in the lobby; a link that works for a day.
  figureUrl: z.string().nullable().optional(),
  // AI portraits the player can still make today.
  artLeft: z.number().optional(),
});

export const Route = createFileRoute("/api/public/me")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMe",
        output: Me,
        handler: async ({ supabase, userId }) => {
          // First, so a match that finished while the app was closed is already in the balance read below.
          const { currentSeat } = await import("@/lib/online-tables.server");
          const tableId = await currentSeat(userId);
          const { data: profile, error } = await supabase
            .from("profiles")
            .select("name, player_id, avatar, coins, look, photo_path, figure_path, art_day, art_count")
            .eq("id", userId)
            .maybeSingle();
          if (error) throw error;
          if (!profile) throw apiError(404, "Profile not found");
          const { artLeft, lookOf, photoUrl } = await import("@/lib/faces.server");
          return {
            name: profile.name,
            playerId: profile.player_id ?? undefined,
            avatar: profile.avatar,
            coins: profile.coins,
            tableId,
            look: lookOf(profile.look),
            photoUrl: await photoUrl(profile.photo_path),
            figureUrl: await photoUrl(profile.figure_path),
            artLeft: artLeft(profile),
          };
        },
      }),
      apiPatch({
        name: "updateMe",
        input: z.object({ name: z.string().max(32).optional(), avatar: z.number().int().min(0).max(5).optional(), look: Look.optional() }),
        output: z.object({ name: z.string(), avatar: z.number() }),
        handler: async ({ input, supabase, userId }) => {
          const name = input.name !== undefined ? sanitizeName(input.name) : undefined;
          if (name !== undefined && name !== "") {
            const problem = nameProblem(name);
            if (problem) throw apiError(400, problem);
          }
          if (input.look && Object.keys(input.look).length > 24) throw apiError(400, "That character has too many parts.");
          const { data, error } = await supabase
            .from("profiles")
            .update({ ...withoutUndefined({ name: name || undefined, avatar: input.avatar, look: input.look }), updated_at: new Date().toISOString() })
            .eq("id", userId)
            .select("name, avatar")
            .single();
          if (error) {
            if (error.code === "23505") throw apiError(409, "That display name is already taken. Choose another.");
            throw error;
          }
          return data;
        },
      }),
      apiDelete({
        name: "deleteAccount",
        output: z.object({ deleted: z.boolean() }),
        handler: async ({ userId }) => {
          // Removing the sign-in itself needs the admin client; it acts only on the verified caller.
          const { removePlayer } = await import("@/lib/online-tables.server");
          await removePlayer(userId);
          return { deleted: true };
        },
      }),
    ),
  },
});
