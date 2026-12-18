import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { PlayerCard } from "@/lib/api-schemas/social";

export const Route = createFileRoute("/api/public/social")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listFriends",
        summary: "The caller's friends with their online status, the requests waiting for the caller and the ones they sent.",
        output: z.object({ friends: z.array(PlayerCard), received: z.array(PlayerCard), sent: z.array(PlayerCard) }),
        handler: async ({ userId }) => {
          const { listFriends, touch } = await import("@/lib/social.server");
          await touch(userId);
          return listFriends(userId);
        },
      }),
    ),
  },
});
