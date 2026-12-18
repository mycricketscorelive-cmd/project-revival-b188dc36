import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers, apiPatch, withoutUndefined } from "@/lib/api-route";

import { nameProblem } from "../../../../expo/lib/name";

const Me = z.object({
  name: z.string(),
  avatar: z.number(),
  // Online coins. They change only when the server settles a match.
  coins: z.number(),
  // The table the player is seated at, if any.
  tableId: z.uuid().nullable(),
});

export const Route = createFileRoute("/api/public/me")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMe",
        output: Me,
        handler: async ({ supabase, userId }) => {
          const { data: profile, error } = await supabase
            .from("profiles")
            .select("name, avatar, coins")
            .eq("id", userId)
            .maybeSingle();
          if (error) throw error;
          if (!profile) throw apiError(404, "Profile not found");
          const { data: seat, error: seatError } = await supabase
            .from("online_table_players")
            .select("table_id")
            .eq("user_id", userId)
            .eq("active", true)
            .maybeSingle();
          if (seatError) throw seatError;
          return { ...profile, tableId: seat?.table_id ?? null };
        },
      }),
      apiPatch({
        name: "updateMe",
        input: z.object({ name: z.string().max(32).optional(), avatar: z.number().int().min(0).max(5).optional() }),
        output: z.object({ name: z.string(), avatar: z.number() }),
        handler: async ({ input, supabase, userId }) => {
          const name = input.name?.trim();
          if (name !== undefined && name !== "") {
            const problem = nameProblem(name);
            if (problem) throw apiError(400, problem);
          }
          const { data, error } = await supabase
            .from("profiles")
            .update({ ...withoutUndefined({ name, avatar: input.avatar }), updated_at: new Date().toISOString() })
            .eq("id", userId)
            .select("name, avatar")
            .single();
          if (error) throw error;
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
