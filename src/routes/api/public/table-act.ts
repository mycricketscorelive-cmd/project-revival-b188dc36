import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { Table, TableAction } from "@/lib/api-schemas/table";

export const Route = createFileRoute("/api/public/table-act")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "actAtTable",
        input: z.object({ id: z.uuid(), action: TableAction }),
        output: Table,
        handler: async ({ input, userId }) => {
          const { runTable } = await import("@/lib/online-tables.server");
          return runTable(input.id, userId, { kind: "act", action: input.action });
        },
      }),
    ),
  },
});
