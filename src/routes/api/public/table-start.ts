import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { Table } from "@/lib/api-schemas/table";

export const Route = createFileRoute("/api/public/table-start")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "startFriendsTable",
        summary: "The host of a friends table deals everyone seated into the match.",
        input: z.object({ id: z.uuid() }),
        output: Table,
        handler: async ({ input, userId }) => {
          const { runTable } = await import("@/lib/online-tables.server");
          return runTable(input.id, userId, { kind: "start" });
        },
      }),
    ),
  },
});
