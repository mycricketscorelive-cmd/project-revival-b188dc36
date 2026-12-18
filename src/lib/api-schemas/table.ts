// Schemas of the phone app's online-table operations. Installed builds depend on them: add fields, never rename.
import { z } from "zod/v4";

// Outcome kinds, tiers and specials travel as plain strings, so a newer server can add one without breaking a build.
export const Outcome = z.object({
  type: z.string(),
  stake: z.number(),
  drawn: z.number().optional(),
  won: z.boolean(),
  tier: z.string().optional(),
  specials: z.array(z.string()),
  returned: z.number(),
  net: z.number(),
  potDelta: z.number(),
  sideDelta: z.number(),
});

// A showdown path: a bucket index, or "none" for the pass.
export const ShowdownChoice = z.union([z.number().int(), z.string()]);

// A player's character: option name to chosen value. A build ignores the options it does not know.
export const Look = z.record(z.string().max(24), z.string().max(40));

export const Game = z.object({
  phase: z.string(),
  round: z.number(),
  pot: z.number(),
  sidePot: z.number(),
  tossWinner: z.number(),
  order: z.array(z.number()),
  turn: z.number(),
  you: z.number(),
  seats: z.array(
    z.object({
      name: z.string(),
      stack: z.number(),
      start: z.number(),
      toss: z.number(),
      gone: z.boolean(),
      hand: z.tuple([z.number(), z.number()]).nullable(),
      last: Outcome.nullable(),
      look: Look.nullable().optional(),
      // A link to the player's picture that works for a day.
      photo: z.string().nullable().optional(),
    }),
  ),
  result: z.object({ seat: z.number(), outcome: Outcome }).nullable(),
  showdown: z
    .object({
      finalPot: z.number(),
      phase2: z.boolean(),
      seats: z.array(
        z.object({
          picked: z.boolean(),
          a: z.number().nullable(),
          b: z.number().nullable(),
          c: z.number().nullable(),
          choice: ShowdownChoice.nullable(),
          d: z.number().nullable(),
          least: z.number().nullable(),
          won: z.boolean().nullable(),
          payout: z.number().nullable(),
        }),
      ),
    })
    .nullable(),
  ending: z.string().nullable(),
  deadlineAt: z.number().nullable(),
});

export const Table = z.object({
  id: z.uuid(),
  city: z.string(),
  // "waiting", "playing", "over", or "left" once the caller has given up the seat.
  status: z.string(),
  // The server's clock in ms, to line the phone's countdowns up with `deadlineAt`.
  now: z.number(),
  waiting: z
    .object({
      players: z.array(z.string()),
      // When the match starts, once two players are seated.
      startsAt: z.number().nullable(),
      // When the caller sat down.
      since: z.number(),
      // One per name in `players`.
      faces: z.array(z.object({ look: Look.nullable(), photo: z.string().nullable() })).optional(),
    })
    .nullable(),
  // Set at a friends table: its invite code and setup, and whether the caller is the host who starts it.
  friends: z
    .object({ code: z.string(), host: z.boolean(), seats: z.number(), ruleset: z.string(), ante: z.number() })
    .nullable()
    .optional(),
  game: Game.nullable(),
  // Why the caller is no longer seated, in a sentence for the player.
  notice: z.string().nullable(),
});

export const TableAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("skip") }),
  z.object({ type: z.literal("bet"), stake: z.number().int().positive() }),
  z.object({ type: z.literal("risk"), stake: z.number().int().positive() }),
  z.object({ type: z.literal("squeeze"), stepPct: z.number().int().positive() }),
]);
