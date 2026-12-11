import { loadConfig } from "./config.js";
import type { Config } from "./config.js";
import { createLogger } from "./logger.js";
import type { Logger } from "./logger.js";
import { HttpClient } from "./api/http.js";
import { MockAdapter } from "./api/mockAdapter.js";
import { RestAdapter } from "./api/restAdapter.js";
import type { GameAdapter } from "./api/types.js";
import { createStrategy } from "./game/registry.js";
import { Orchestrator } from "./core/orchestrator.js";

function buildAdapter(config: Config, logger: Logger): GameAdapter {
  if (config.dryRun) {
    return new MockAdapter({ logger });
  }

  return new RestAdapter({
    logger,
    http: new HttpClient({
      baseUrl: config.apiBaseUrl,
      timeoutMs: config.requestTimeoutMs,
      retries: config.httpRetries,
      defaultHeaders: { [config.apiKeyHeader]: config.apiKey },
      logger,
    }),
  });
}

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logLevel, { app: "gameton-skeleton" });

  logger.info("Инициализация", {
    dryRun: config.dryRun,
    apiBaseUrl: config.apiBaseUrl,
    strategy: config.strategy,
    roundsPollIntervalMs: config.roundsPollIntervalMs,
    tickIntervalMs: config.tickIntervalMs,
  });

  const adapter = buildAdapter(config, logger);
  const strategy = createStrategy(config.strategy);
  logger.info("Адаптер и стратегия готовы", { adapter: adapter.name, strategy: strategy.name });

  const orchestrator = new Orchestrator({ config, logger, adapter, strategy });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.warn("Получен сигнал завершения", { signal });
    await orchestrator.stop();
    logger.info("Завершено");
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  orchestrator.start();
  logger.info("Бот запущен. Ctrl+C для остановки.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? (error.stack ?? error.message) : error);
  process.exit(1);
});
