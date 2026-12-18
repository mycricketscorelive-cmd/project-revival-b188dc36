import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";

import { CITIES } from "../../../../expo/lib/game/cities";

export const Route = createFileRoute("/api/public/cities")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listCities",
        output: z.object({
          cities: z.array(
            z.object({
              id: z.string(),
              name: z.string(),
              kind: z.string(),
              ante: z.number(),
              fee: z.number(),
              potCap: z.number(),
              // Players seated in this city right now.
              players: z.number(),
            }),
          ),
        }),
        handler: async ({ supabase }) => {
          const { data, error } = await supabase.rpc("city_table_counts");
          if (error) throw error;
          return {
            cities: CITIES.map((c) => ({
              id: c.id,
              name: c.name,
              kind: c.kind,
              ante: c.ante,
              fee: c.fee,
              potCap: c.potCap,
              players: data.find((row) => row.city === c.id)?.players ?? 0,
            })),
          };
        },
      }),
    ),
  },
});
