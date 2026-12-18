import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { Table } from "@/lib/api-schemas/table";

export const Route = createFileRoute("/api/public/table-pick")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "pickAtTable",
        summary: "Locks the caller's showdown path: a bucket index from 0, or -1 for the pass.",
        input: z.object({ id: z.uuid(), bucket: z.number().int().min(-1).max(3) }),
        output: Table,
        handler: async ({ input, userId }) => {
          const { runTable } = await import("@/lib/online-tables.server");
          return runTable(input.id, userId, { kind: "pick", choice: input.bucket < 0 ? "none" : input.bucket });
        },
      }),
    ),
  },
});
