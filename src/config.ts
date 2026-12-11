import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { LogLevel } from "./logger.js";
import {
  DEFAULT_API_BASE_URL,
  DEFAULT_API_KEY_HEADER,
  DEFAULT_API_KEY_IN_DRY_RUN,
  DEFAULT_DRY_RUN,
  DEFAULT_HTTP_RETRIES,
  DEFAULT_LOG_LEVEL,
  DEFAULT_REQUEST_TIMEOUT_MS,
  DEFAULT_ROUNDS_POLL_INTERVAL_MS,
  DEFAULT_STRATEGY,
  DEFAULT_TICK_INTERVAL_MS,
  DEFAULT_TICK_SAFETY_MARGIN_MS,
} from "./constants.js";

const LOG_LEVELS: LogLevel[] = ["debug", "info", "warn", "error"];

export interface Config {
  apiBaseUrl: string;
  apiKey: string;
  apiKeyHeader: string;
  roundsPollIntervalMs: number;
  tickIntervalMs: number;
  tickSafetyMarginMs: number;
  requestTimeoutMs: number;
  httpRetries: number;
  logLevel: LogLevel;
  dryRun: boolean;
  strategy: string;
}

function loadEnvFile(file: string): void {
  if (!existsSync(file)) return;
  const content = readFileSync(file, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    const quoted =
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")));
    if (quoted) value = value.slice(1, -1);
    if (!(key in process.env)) process.env[key] = value;
  }
}

function str(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === "" ? fallback : value;
}

function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(
      `Не задана переменная окружения ${name}. Скопируйте .env.example в .env и заполните.`,
    );
  }
  return value;
}

function int(name: string, fallback: number): number {
  const value = process.env[name];
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Переменная ${name} должна быть числом, получено: ${value}`);
  }
  return Math.trunc(parsed);
}

function bool(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

export function loadConfig(envPath = resolve(process.cwd(), ".env")): Config {
  loadEnvFile(envPath);

  const dryRun = bool("DRY_RUN", DEFAULT_DRY_RUN);
  const logLevel = str("LOG_LEVEL", DEFAULT_LOG_LEVEL) as LogLevel;
  if (!LOG_LEVELS.includes(logLevel)) {
    throw new Error(`Недопустимый LOG_LEVEL: ${logLevel}. Допустимо: ${LOG_LEVELS.join(", ")}`);
  }

  return {
    apiBaseUrl: str("API_BASE_URL", DEFAULT_API_BASE_URL),
    apiKey: dryRun ? str("API_KEY", DEFAULT_API_KEY_IN_DRY_RUN) : required("API_KEY"),
    apiKeyHeader: str("API_KEY_HEADER", DEFAULT_API_KEY_HEADER),
    roundsPollIntervalMs: int("ROUNDS_POLL_INTERVAL_MS", DEFAULT_ROUNDS_POLL_INTERVAL_MS),
    tickIntervalMs: int("TICK_INTERVAL_MS", DEFAULT_TICK_INTERVAL_MS),
    tickSafetyMarginMs: int("TICK_SAFETY_MARGIN_MS", DEFAULT_TICK_SAFETY_MARGIN_MS),
    requestTimeoutMs: int("REQUEST_TIMEOUT_MS", DEFAULT_REQUEST_TIMEOUT_MS),
    httpRetries: int("HTTP_RETRIES", DEFAULT_HTTP_RETRIES),
    logLevel,
    dryRun,
    strategy: str("STRATEGY", DEFAULT_STRATEGY),
  };
}
