import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/friends")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "createFriendsTable",
        summary: "Opens a table for the caller's friends and returns the code they join with. Nothing is charged until it is dealt.",
        input: z.object({ ruleset: z.string().max(20), ante: z.number().int().positive(), seats: z.number().int().min(2).max(6) }),
        output: z.object({ tableId: z.uuid(), code: z.string() }),
        handler: async ({ input, userId }) => {
          const { createFriends } = await import("@/lib/online-tables.server");
          return createFriends(userId, input);
        },
      }),
    ),
  },
});
