import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { Table } from "@/lib/api-schemas/table";

export const Route = createFileRoute("/api/public/table")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getTable",
        summary: "The caller's view of their table; also keeps their seat while they wait.",
        input: z.object({ id: z.uuid() }),
        output: Table,
        handler: async ({ input, userId }) => {
          const { runTable } = await import("@/lib/online-tables.server");
          return runTable(input.id, userId, { kind: "view" });
        },
      }),
    ),
  },
});
