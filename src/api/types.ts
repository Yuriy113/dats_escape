export interface RoundInfo {
  name: string;
  startAt: Date;
  endAt: Date;
  status: string;
  durationMs?: number;
  raw?: unknown;
}

export interface GameState {
  tick: number;
  tickRemainMs?: number;
  active?: boolean;
  [key: string]: unknown;
}

export interface Action {
  [key: string]: unknown;
}

export interface GameAdapter {
  readonly name: string;
  getRounds(signal?: AbortSignal): Promise<RoundInfo[]>;
  getState(signal?: AbortSignal): Promise<GameState>;
  sendAction(action: Action, signal?: AbortSignal): Promise<void>;
}
