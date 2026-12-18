import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/presence")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "checkIn",
        summary: "Tells the server the caller's app is open, and returns what the lobby shows about their friends.",
        // requests: friend requests waiting for the caller. online: friends whose app is open now.
        output: z.object({ requests: z.number(), online: z.number() }),
        handler: async ({ userId }) => {
          const { socialCounts, touch } = await import("@/lib/social.server");
          await touch(userId);
          return socialCounts(userId);
        },
      }),
    ),
  },
});
