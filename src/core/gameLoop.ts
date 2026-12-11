import type { Logger } from "../logger.js";
import type { Action, GameAdapter, GameState } from "../api/types.js";
import type { Strategy } from "../game/strategy.js";
import { DEFAULT_ERROR_RETRY_DELAY_MS, DEFAULT_MAX_CONSECUTIVE_ERRORS } from "../constants.js";
import { sleep } from "../utils/time.js";

export interface GameLoopHooks {
  onTickStart?: (state: GameState) => void | Promise<void>;
  onTickEnd?: (state: GameState, action: Action, elapsedMs: number) => void | Promise<void>;
  onError?: (error: unknown, consecutiveErrors: number) => void;
}

export interface GameLoopOptions {
  adapter: GameAdapter;
  strategy: Strategy;
  tickIntervalMs: number;
  safetyMarginMs: number;
  logger: Logger;
  maxConsecutiveErrors?: number;
  hooks?: GameLoopHooks;
}

export class GameLoop {
  private readonly options: GameLoopOptions;
  private readonly logger: Logger;
  private readonly controller = new AbortController();
  private stopped = false;

  constructor(options: GameLoopOptions) {
    this.options = options;
    this.logger = options.logger.child({ module: "gameLoop", strategy: options.strategy.name });
  }

  async run(): Promise<void> {
    const { adapter, strategy, tickIntervalMs, safetyMarginMs } = this.options;
    const maxErrors = this.options.maxConsecutiveErrors ?? DEFAULT_MAX_CONSECUTIVE_ERRORS;
    let consecutiveErrors = 0;
    let ticks = 0;

    this.logger.info("Игровой цикл запущен", { tickIntervalMs, safetyMarginMs });

    while (!this.stopped) {
      try {
        const tickStarted = Date.now();
        const state = await adapter.getState(this.controller.signal);
        if (state.active === false) {
          this.logger.info("Раунд не активен, игровой цикл завершается", { tick: state.tick });
          break;
        }

        await this.options.hooks?.onTickStart?.(state);

        const action = await strategy.decide(state, { signal: this.controller.signal });
        await adapter.sendAction(action, this.controller.signal);
        const elapsedMs = Date.now() - tickStarted;

        ticks += 1;
        consecutiveErrors = 0;
        await this.options.hooks?.onTickEnd?.(state, action, elapsedMs);

        const budget = state.tickRemainMs ?? tickIntervalMs;
        const remainingInTick = Math.max(0, budget - elapsedMs);
        const sleepMs = Math.max(remainingInTick + safetyMarginMs, 1);
        await sleep(sleepMs, this.controller.signal);
      } catch (error) {
        if (this.stopped || this.controller.signal.aborted) break;
        consecutiveErrors += 1;
        this.logger.warn("Ошибка тика", {
          error: error instanceof Error ? error.message : String(error),
          consecutiveErrors,
        });
        this.options.hooks?.onError?.(error, consecutiveErrors);
        if (consecutiveErrors >= maxErrors) {
          this.logger.error("Достигнут лимит ошибок подряд, цикл остановлен", { maxErrors });
          break;
        }
        await sleep(DEFAULT_ERROR_RETRY_DELAY_MS, this.controller.signal);
      }
    }

    this.logger.info("Игровой цикл остановлен", { ticks });
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.controller.abort();
  }
}
