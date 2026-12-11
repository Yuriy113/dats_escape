import type { Logger } from "../logger.js";
import type { GameAdapter, RoundInfo } from "../api/types.js";

export interface RoundSchedulerOptions {
  adapter: GameAdapter;
  pollIntervalMs: number;
  logger: Logger;
  onRoundStart?: (round: RoundInfo) => void | Promise<void>;
  onRoundEnd?: (round: RoundInfo) => void | Promise<void>;
  onSchedule?: (rounds: RoundInfo[]) => void;
}

export class RoundScheduler {
  private readonly options: RoundSchedulerOptions;
  private readonly logger: Logger;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private controller = new AbortController();
  private stopped = true;
  private polling = false;
  private rounds: RoundInfo[] = [];
  private activeRound: RoundInfo | null = null;

  constructor(options: RoundSchedulerOptions) {
    this.options = options;
    this.logger = options.logger.child({ module: "scheduler" });
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.controller = new AbortController();
    this.logger.info("Планировщик расписания запущен", {
      pollIntervalMs: this.options.pollIntervalMs,
    });
    this.scheduleNext(0);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.controller.abort();
  }

  getRounds(): RoundInfo[] {
    return this.rounds;
  }

  getActiveRound(): RoundInfo | null {
    return this.activeRound;
  }

  private scheduleNext(delayMs: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      void this.tick();
    }, delayMs);
  }

  private async tick(): Promise<void> {
    if (this.stopped || this.polling) return;
    this.polling = true;
    try {
      await this.poll();
    } catch (error) {
      this.logger.error("Ошибка опроса расписания", {
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      this.polling = false;
      if (!this.stopped) this.scheduleNext(this.options.pollIntervalMs);
    }
  }

  private async poll(): Promise<void> {
    const rounds = await this.options.adapter.getRounds(this.controller.signal);
    this.rounds = rounds;
    this.options.onSchedule?.(rounds);

    const active = findActive(rounds, Date.now());
    if (active && this.activeRound?.name !== active.name) {
      if (this.activeRound) {
        const ended = this.activeRound;
        this.activeRound = null;
        this.logger.info("Раунд завершён", { round: ended.name });
        await this.options.onRoundEnd?.(ended);
      }
      this.activeRound = active;
      this.logger.info("Раунд активен", {
        round: active.name,
        endAt: active.endAt.toISOString(),
      });
      await this.options.onRoundStart?.(active);
    } else if (!active && this.activeRound) {
      const ended = this.activeRound;
      this.activeRound = null;
      this.logger.info("Раунд завершён", { round: ended.name });
      await this.options.onRoundEnd?.(ended);
    }
  }
}

function findActive(rounds: RoundInfo[], nowMs: number): RoundInfo | null {
  const match = rounds.find((round) => {
    const start = round.startAt.getTime();
    const end = round.endAt.getTime();
    const inWindow = nowMs >= start && nowMs < end;
    return inWindow && round.status !== "finished";
  });
  return match ?? null;
}
