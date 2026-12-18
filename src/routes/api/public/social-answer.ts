import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { PlayerCard, PlayerRef } from "@/lib/api-schemas/social";

export const Route = createFileRoute("/api/public/social-answer")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "answerFriendRequest",
        summary: "Accepts or declines a friend request that was sent to the caller.",
        input: PlayerRef.extend({ accept: z.boolean() }),
        output: z.object({ relation: PlayerCard.shape.relation }),
        handler: async ({ input, userId }) => {
          const { answerFriend } = await import("@/lib/social.server");
          return { relation: await answerFriend(userId, input.playerId, input.accept) };
        },
      }),
    ),
  },
});
