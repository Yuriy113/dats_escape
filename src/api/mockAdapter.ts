import type { Logger } from "../logger.js";
import type { Action, GameAdapter, GameState, RoundInfo } from "./types.js";
import {
  DEFAULT_MOCK_FIRST_ROUND_STARTS_IN_MS,
  DEFAULT_MOCK_GAP_MS,
  DEFAULT_MOCK_ROUND_DURATION_MS,
  DEFAULT_MOCK_TICK_DURATION_MS,
} from "../constants.js";

export interface MockAdapterOptions {
  roundDurationMs?: number;
  gapMs?: number;
  tickDurationMs?: number;
  firstRoundStartsInMs?: number;
  logger?: Logger;
}

export class MockAdapter implements GameAdapter {
  readonly name = "mock";

  private readonly roundDurationMs: number;
  private readonly gapMs: number;
  private readonly tickDurationMs: number;
  private readonly startEpoch: number;
  private readonly logger?: Logger;
  private sentActions = 0;

  constructor(options: MockAdapterOptions = {}) {
    this.roundDurationMs = options.roundDurationMs ?? DEFAULT_MOCK_ROUND_DURATION_MS;
    this.gapMs = options.gapMs ?? DEFAULT_MOCK_GAP_MS;
    this.tickDurationMs = options.tickDurationMs ?? DEFAULT_MOCK_TICK_DURATION_MS;
    this.startEpoch = Date.now() + (options.firstRoundStartsInMs ?? DEFAULT_MOCK_FIRST_ROUND_STARTS_IN_MS);
    this.logger = options.logger;
  }

  private get period(): number {
    return this.roundDurationMs + this.gapMs;
  }

  private makeRound(index: number, nowMs: number): RoundInfo {
    const startMs = this.startEpoch + index * this.period;
    const endMs = startMs + this.roundDurationMs;
    const status = nowMs < startMs ? "pending" : nowMs < endMs ? "active" : "finished";
    return {
      name: `mock-round-${index + 1}`,
      startAt: new Date(startMs),
      endAt: new Date(endMs),
      status,
      durationMs: this.roundDurationMs,
      raw: { index },
    };
  }

  async getRounds(signal?: AbortSignal): Promise<RoundInfo[]> {
    if (signal?.aborted) throw new Error("Запрос отменён");
    const nowMs = Date.now();
    const current = Math.max(0, Math.floor((nowMs - this.startEpoch) / this.period));
    const first = Math.max(0, current - 1);
    const rounds: RoundInfo[] = [];
    for (let i = first; i <= current + 3; i += 1) {
      rounds.push(this.makeRound(i, nowMs));
    }
    return rounds;
  }

  async getState(signal?: AbortSignal): Promise<GameState> {
    if (signal?.aborted) throw new Error("Запрос отменён");
    const nowMs = Date.now();
    const rounds = await this.getRounds(signal);
    const active = rounds.find(
      (round) => nowMs >= round.startAt.getTime() && nowMs < round.endAt.getTime(),
    );
    if (!active) {
      return { tick: 0, tickRemainMs: 0, active: false, phase: "between-rounds" };
    }
    const elapsed = nowMs - active.startAt.getTime();
    const tick = Math.floor(elapsed / this.tickDurationMs);
    const remain = this.tickDurationMs - (elapsed % this.tickDurationMs);
    return {
      tick,
      tickRemainMs: remain,
      active: true,
      round: active.name,
      sentActions: this.sentActions,
    };
  }

  async sendAction(action: Action, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) throw new Error("Запрос отменён");
    this.sentActions += 1;
    if (this.logger && this.sentActions % 10 === 1) {
      this.logger.debug("mock: действие отправлено", { count: this.sentActions, action });
    }
  }
}
