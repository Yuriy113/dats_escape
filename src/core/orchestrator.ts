import type { Logger } from "../logger.js";
import type { Config } from "../config.js";
import type { GameAdapter } from "../api/types.js";
import type { Strategy } from "../game/strategy.js";
import { RoundScheduler } from "./scheduler.js";
import { GameLoop } from "./gameLoop.js";

export interface OrchestratorOptions {
  config: Config;
  logger: Logger;
  adapter: GameAdapter;
  strategy: Strategy;
}

export class Orchestrator {
  private readonly options: OrchestratorOptions;
  private readonly logger: Logger;
  private scheduler: RoundScheduler | null = null;
  private loop: GameLoop | null = null;

  constructor(options: OrchestratorOptions) {
    this.options = options;
    this.logger = options.logger.child({ module: "orchestrator" });
  }

  start(): void {
    if (this.scheduler) return;
    this.scheduler = new RoundScheduler({
      adapter: this.options.adapter,
      pollIntervalMs: this.options.config.roundsPollIntervalMs,
      logger: this.options.logger,
      onSchedule: (rounds) => {
        const activeCount = rounds.filter((round) => round.status === "active").length;
        this.logger.debug("Расписание обновлено", { rounds: rounds.length, active: activeCount });
      },
      onRoundStart: (round) => this.startRound(round.name),
      onRoundEnd: (round) => this.stopRound(round.name),
    });
    this.scheduler.start();
  }

  private startRound(name: string): void {
    this.stopRound();
    this.logger.info("Старт игрового цикла", { round: name });
    const loop = new GameLoop({
      adapter: this.options.adapter,
      strategy: this.options.strategy,
      tickIntervalMs: this.options.config.tickIntervalMs,
      safetyMarginMs: this.options.config.tickSafetyMarginMs,
      logger: this.options.logger,
    });
    this.loop = loop;
    loop.run().catch((error: unknown) => {
      this.logger.error("Игровой цикл завершился с ошибкой", {
        round: name,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }

  private stopRound(name?: string): void {
    if (!this.loop) return;
    this.loop.stop();
    this.loop = null;
    this.logger.info("Остановка игрового цикла", { round: name });
  }

  async stop(): Promise<void> {
    this.scheduler?.stop();
    this.scheduler = null;
    this.stopRound();
  }
}
