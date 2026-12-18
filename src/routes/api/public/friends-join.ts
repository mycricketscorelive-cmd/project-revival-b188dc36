import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";

import { cleanCode } from "../../../../expo/lib/game/cities";

export const Route = createFileRoute("/api/public/friends-join")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "joinFriendsTable",
        summary: "Seats the caller at the friends table with this invite code.",
        input: z.object({ code: z.string().min(1).max(12) }),
        output: z.object({ tableId: z.uuid() }),
        handler: async ({ input, userId }) => {
          const { joinFriends } = await import("@/lib/online-tables.server");
          return { tableId: await joinFriends(userId, cleanCode(input.code)) };
        },
      }),
    ),
  },
});
