import { z } from "zod/v4";

import { Look } from "./table";

/** Another player as the phone may see them. Players are named by their Player ID, never by their account id. */
export const PlayerCard = z.object({
  playerId: z.string(),
  name: z.string(),
  // Seat colour, the character they built and a day-long link to their picture.
  hue: z.number(),
  look: Look.nullable(),
  photo: z.string().nullable(),
  status: z.enum(["online", "waiting", "playing", "away", "offline"]),
  relation: z.enum(["none", "sent", "received", "friends"]),
});

export const PlayerRef = z.object({ playerId: z.string().max(20) });
