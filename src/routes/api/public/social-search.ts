import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { PlayerCard } from "@/lib/api-schemas/social";

export const Route = createFileRoute("/api/public/social-search")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "searchPlayers",
        summary: "Finds players by Player ID, or by the start of their display name.",
        input: z.object({ q: z.string().max(40) }),
        output: z.object({ players: z.array(PlayerCard) }),
        handler: async ({ input, userId }) => {
          const { searchPlayers } = await import("@/lib/social.server");
          return { players: await searchPlayers(userId, input.q) };
        },
      }),
    ),
  },
});
