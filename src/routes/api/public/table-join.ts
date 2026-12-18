import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/table-join")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "joinCity",
        summary: "Seats the caller at a waiting table in a city, or returns the table they already sit at.",
        input: z.object({ city: z.string().min(1).max(40) }),
        output: z.object({ tableId: z.uuid() }),
        handler: async ({ input, userId }) => {
          const { joinCity } = await import("@/lib/online-tables.server");
          return { tableId: await joinCity(userId, input.city) };
        },
      }),
    ),
  },
});
