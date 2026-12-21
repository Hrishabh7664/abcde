import { z } from "zod";
import { id, page } from "./feed";
import { flair } from "./flair";
export const gameKey = z.enum([
  "chess",
  "2d_tanks",
  "slither",
  "paperio",
  "minimilitia",
]);
export const code = z.string().regex(/^[A-Z0-9]{6}$/);
export const createRoom = z
  .object({
    gameKey,
    visibility: z.enum(["PUBLIC", "PRIVATE"]),
    capacity: z.number().int().min(0).max(40),
    settings: z.object({}).strict().optional(),
  })
  .strict();
export const roomKey = z.object({ roomId: id }).strict();
export const join = z.union([roomKey, z.object({ code }).strict()]);
export const ready = roomKey.extend({ ready: z.boolean() });
export const square = z.string().regex(/^[a-h][1-8]$/);
export const intent = roomKey.extend({
  intent: z
    .object({
      from: square,
      to: square,
      promotion: z.enum(["q", "r", "b", "n"]).optional(),
    })
    .strict(),
});
export const roomsQuery = page.extend({
  gameKey: gameKey.optional(),
  visibility: z.literal("PUBLIC").default("PUBLIC"),
});
export const matchesQuery = page.extend({ gameId: id.optional() });
export const game = z.object({
  id,
  key: gameKey,
  name: z.string(),
  minPlayers: z.number(),
  maxPlayers: z.number(),
  modes: z.array(z.string()),
  available: z.boolean(),
  comingSoon: z.boolean(),
  activePlayerCount: z.number().int(),
});
export const games = game.array();
export const member = z.object({
  userId: id,
  name: z.string(),
  avatarUrl: z.string().nullable(),
  badges: flair.array(),
  ready: z.boolean(),
  joinedAt: z.string().datetime(),
});
export const room = z.object({
  id,
  gameId: id,
  gameKey,
  gameName: z.string(),
  hostId: id,
  hostName: z.string(),
  visibility: z.enum(["PUBLIC", "PRIVATE"]),
  capacity: z.number(),
  status: z.enum(["WAITING", "IN_PROGRESS", "CLOSED"]),
  code: code.nullable(),
  settings: z.unknown(),
  createdAt: z.string().datetime(),
  members: member.array(),
  playerCount: z.number().int(),
  matchId: id.nullable(),
  autoStart: z.boolean(),
  isCompetitionMatch: z.boolean(),
  competitionId: id.nullable(),
  competitionRound: z.number().nullable(),
  competitionSlot: z.number().nullable(),
  competitionStatus: z.enum(["OPEN", "STARTED", "COMPLETED"]).nullable(),
  interrupted: z.boolean(),
  outcome: z
    .object({
      status: z.enum(["COMPLETED", "ABANDONED"]),
      winnerUserId: id.nullable(),
      reason: z.string().nullable(),
      participants: z.array(
        z.object({
          userId: id,
          result: z.enum(["WIN", "LOSE", "DRAW"]).nullable(),
          score: z.number().int(),
        }),
      ),
    })
    .nullable(),
});
export const roomCreated = z.object({
  roomId: id,
  gameKey,
  code: code.nullable(),
});
export const quickResult = roomCreated.extend({ isNew: z.boolean() });
export const roomList = z.object({
  data: room.array(),
  nextCursor: id.nullable(),
});
export const matchStatus = z.enum([
  "WAITING",
  "IN_PROGRESS",
  "COMPLETED",
  "ABANDONED",
]);
export const history = z.object({
  data: z.array(
    z.object({
      id,
      roomId: id,
      gameId: id,
      gameName: z.string(),
      result: z.enum(["WIN", "LOSE", "DRAW"]).nullable(),
      status: matchStatus,
      score: z.number().int(),
      opponents: z.array(z.string()),
      startedAt: z.string().datetime(),
      endedAt: z.string().datetime().nullable(),
    }),
  ),
  nextCursor: id.nullable(),
});
export const presence = z.array(
  z.object({
    userId: id,
    name: z.string(),
    gameName: z.string(),
    roomId: id.optional(),
  }),
);
const lobbyGameStats = z.object({
  playing: z.number().int().nonnegative(),
  rooms: z.number().int().nonnegative(),
});
export const lobbyStats = z.object({
  onlineUsers: z.number().int().nonnegative().nullable(),
  games: z.object({
    chess: lobbyGameStats,
    "2d_tanks": lobbyGameStats,
    slither: lobbyGameStats,
    paperio: lobbyGameStats,
    minimilitia: lobbyGameStats,
  }),
});
export const complete = z
  .object({
    matchId: id,
    winnerUserId: id.optional(),
    winnerTeam: z.string().max(80).optional(),
    draws: id.array().optional(),
    scores: z.record(id, z.number().min(0).max(1000000)),
    stats: z.record(id, z.unknown()).optional(),
    reason: z.enum(["checkmate", "draw", "forfeit", "abandoned"]).optional(),
  })
  .strict();
export const completed = z.object({
  matchId: id,
  status: z.literal("COMPLETED"),
});
export const matchState = z.object({
  roomId: id,
  matchId: id,
  state: z.object({
    fen: z.string(),
    turn: z.enum(["w", "b"]),
    lastMove: z.object({ from: square, to: square }).nullable(),
    check: z.boolean(),
    players: z
      .array(z.object({ userId: id, color: z.enum(["w", "b"]) }))
      .length(2),
    legalMoves: z.array(
      z.object({ from: square, to: square, promotion: z.string().optional() }),
    ),
    history: z.string().array(),
  }),
});
export const result = z.object({
  roomId: id,
  matchId: id,
  result: z.object({
    winners: id.array(),
    losers: id.array(),
    draws: id.array(),
    scores: z.record(id, z.number()),
    stats: z.record(z.unknown()),
  }),
  reason: z.string(),
});
export const leaveResult = z.object({
  roomId: id,
  closed: z.boolean(),
  room: room.nullable(),
});
export const offline = z.object({ roomId: id, userId: id }).strict();
export type Room = z.infer<typeof room>;
export type CreateRoom = z.infer<typeof createRoom>;
export type RoomsQuery = z.infer<typeof roomsQuery>;
export type MatchesQuery = z.infer<typeof matchesQuery>;
export type Complete = z.infer<typeof complete>;
export type MatchState = z.infer<typeof matchState>;
export type Result = z.infer<typeof result>;
