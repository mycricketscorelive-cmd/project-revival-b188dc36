import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/rules-ask")({
  server: {
    handlers: apiHandlers(
      // Signed-in players only: each question is a paid model call.
      apiPost({
        name: "askRules",
        input: z.object({
          question: z.string().trim().min(1).max(500),
          // Earlier turns of this conversation, oldest first, so a follow-up question makes sense.
          history: z
            .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) }))
            .max(8)
            .optional(),
        }),
        output: z.object({ answer: z.string() }),
        handler: async ({ input }) => {
          const { answerRulesQuestion } = await import("@/lib/rules-guide.server");
          return { answer: await answerRulesQuestion(input.question, input.history ?? []) };
        },
      }),
    ),
  },
});
