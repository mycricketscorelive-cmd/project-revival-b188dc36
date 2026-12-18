import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiHandlers, apiPost } from "@/lib/api-route";

// A picture travels as base64 text; the phone shrinks it first, so it stays well under the body limit.
const Picture = z.string().min(100).max(900_000);

export const Route = createFileRoute("/api/public/avatar-photo")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setAvatarPhoto",
        summary: "Makes a picture from the caller's phone their profile picture.",
        input: z.object({ image: Picture }),
        output: z.object({ photoUrl: z.string() }),
        handler: async ({ input, userId }) => {
          const { readImage, savePhoto } = await import("@/lib/faces.server");
          return { photoUrl: (await savePhoto(userId, readImage(input.image))).url };
        },
      }),
      apiDelete({
        name: "removeAvatarPhoto",
        output: z.object({ removed: z.boolean() }),
        handler: async ({ userId }) => {
          const { clearPhoto } = await import("@/lib/faces.server");
          await clearPhoto(userId);
          return { removed: true };
        },
      }),
    ),
  },
});
