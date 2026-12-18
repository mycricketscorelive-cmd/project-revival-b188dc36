import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { PlayerCard, PlayerRef } from "@/lib/api-schemas/social";

export const Route = createFileRoute("/api/public/social-request")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "sendFriendRequest",
        summary: "Asks a player to be friends. Asking someone who already asked the caller makes them friends.",
        input: PlayerRef,
        output: z.object({ relation: PlayerCard.shape.relation }),
        handler: async ({ input, userId }) => {
          const { requestFriend } = await import("@/lib/social.server");
          return { relation: await requestFriend(userId, input.playerId) };
        },
      }),
    ),
  },
});
