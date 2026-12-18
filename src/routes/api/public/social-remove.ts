import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { PlayerCard, PlayerRef } from "@/lib/api-schemas/social";

export const Route = createFileRoute("/api/public/social-remove")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "removeFriend",
        summary: "Ends a friendship, or takes back a request the caller sent.",
        input: PlayerRef,
        output: z.object({ relation: PlayerCard.shape.relation }),
        handler: async ({ input, userId }) => {
          const { removeFriend } = await import("@/lib/social.server");
          return { relation: await removeFriend(userId, input.playerId) };
        },
      }),
    ),
  },
});
