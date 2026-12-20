export interface PlayerRef {
  userId: string;
  team?: string;
}
export interface MatchResult {
  winners: string[];
  losers: string[];
  draws: string[];
  scores: Record<string, number>;
  stats: Record<string, unknown>;
}
export interface TurnBasedEngine<S> {
  createState(players: PlayerRef[], settings?: unknown): S;
  applyIntent(
    state: S,
    userId: string,
    intent: unknown,
  ): { ok: true; state: S } | { ok: false; error: string };
  isTerminal(state: S): boolean;
  getResult(state: S): MatchResult;
}
export interface ContinuousEngine<S, I> {
  createState(players: PlayerRef[], settings: unknown): S;
  applyInput(state: S, userId: string, input: I): S;
  tick(state: S, dtMs: number): S;
  getSnapshot(state: S): unknown;
  isTerminal(state: S): boolean;
  getResult(state: S): MatchResult;
}
