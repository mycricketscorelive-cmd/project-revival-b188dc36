import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/avatar-art")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "makeAvatarArt",
        summary: "Redraws the caller's own photo as a game-style portrait and makes it their picture. A few a day.",
        input: z.object({ image: z.string().min(100).max(900_000), style: z.string().max(20) }),
        output: z.object({ photoUrl: z.string(), left: z.number() }),
        handler: async ({ input, userId }) => {
          const { ART_STYLES, makeArt, readImage } = await import("@/lib/faces.server");
          if (!(input.style in ART_STYLES)) throw apiError(400, "Pick one of the portrait styles.");
          const made = await makeArt(userId, readImage(input.image), input.style as keyof typeof ART_STYLES);
          return { photoUrl: made.url, left: made.left };
        },
      }),
    ),
  },
});
