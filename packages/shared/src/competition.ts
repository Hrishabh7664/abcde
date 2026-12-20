import { z } from "zod";
import { id, page } from "./feed";
import { gameKey } from "./gaming";
import { flair } from "./flair";
export const scope = z.enum(["COLLEGE", "FRIEND_GROUP"]);
export const format = z.enum(["SINGLE_ELIM", "ROUND_ROBIN"]);
export const status = z.enum(["OPEN", "STARTED", "COMPLETED"]);
export const input = z
  .object({
    gameKey,
    scope,
    format: format.optional(),
    participantIds: id.array().min(2),
  })
  .strict();
export const query = page.extend({
  status: status.optional(),
  tab: z.enum(["mine", "open", "completed"]).optional(),
});
export const search = z.object({
  q: z
    .string()
    .max(80)
    .refine((v) => !v.includes("@"), "Search by name or email local part")
    .default(""),
  scope: scope.default("COLLEGE"),
});
export const player = z.object({
  userId: id,
  name: z.string(),
  avatarUrl: z.string().nullable(),
  badges: flair.array(),
});
export const summary = z.object({
  id,
  gameKey,
  gameName: z.string(),
  scope,
  format,
  status,
  createdById: id,
  hostName: z.string(),
  createdAt: z.string().datetime(),
  participantCount: z.number().int(),
});
export const detail = summary.extend({
  matches: z.array(
    z.object({
      competitionMatchId: id,
      round: z.number(),
      slot: z.number(),
      isThirdPlace: z.boolean(),
      playerA: player.nullable(),
      playerB: player.nullable(),
      matchId: id.nullable(),
      matchStatus: z.enum(["WAITING", "PLAYING", "COMPLETED"]),
      winnerId: id.nullable(),
      roomId: id.nullable(),
      drawCount: z.number(),
      scoreA: z.number().nullable(),
      scoreB: z.number().nullable(),
      winnerNextMatchId: id.nullable(),
      loserNextMatchId: id.nullable(),
    }),
  ),
  placements: z.array(z.object({ userId: id, place: z.number(), player })),
});
export const list = z.object({
  data: summary.array(),
  nextCursor: id.nullable(),
});
export const created = z.object({ competitionId: id, matchIds: id.array() });
export const started = z.object({
  started: z.literal(true),
  matchIds: id.array(),
});
export const readyNotice = z.object({
  userId: id,
  competitionId: id,
  gameKey,
  matchId: id,
  roomId: id,
  opponentId: id,
  opponentName: z.string(),
});
export const changes = z.object({
  competitionId: id,
  matchReady: readyNotice.array(),
  completed: z.boolean(),
  recipients: id.array(),
});
export type Input = z.infer<typeof input>;
export type Query = z.infer<typeof query>;
export type Search = z.infer<typeof search>;
export type Detail = z.infer<typeof detail>;
export type Changes = z.infer<typeof changes>;
