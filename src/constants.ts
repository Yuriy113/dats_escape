import type { LogLevel } from "./logger.js";

export const DEFAULT_API_BASE_URL = "https://games.datsteam.dev";
export const DEFAULT_API_KEY_HEADER = "X-Auth-Token";
export const DEFAULT_API_KEY_IN_DRY_RUN = "dry-run";

export const DEFAULT_ROUNDS_POLL_INTERVAL_MS = 5_000;
export const DEFAULT_TICK_INTERVAL_MS = 1_000;
export const DEFAULT_TICK_SAFETY_MARGIN_MS = 100;
export const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;
export const DEFAULT_HTTP_RETRIES = 3;

export const DEFAULT_MAX_CONSECUTIVE_ERRORS = 5;
export const DEFAULT_ERROR_RETRY_DELAY_MS = 500;

export const DEFAULT_LOG_LEVEL: LogLevel = "info";
export const DEFAULT_DRY_RUN = true;
export const DEFAULT_STRATEGY = "noop";

export const DEFAULT_ENDPOINT_ROUNDS = "/api/rounds";
export const DEFAULT_ENDPOINT_STATE = "/api/state";
export const DEFAULT_ENDPOINT_ACTION = "/api/action";

export const DEFAULT_MOCK_ROUND_DURATION_MS = 15_000;
export const DEFAULT_MOCK_GAP_MS = 5_000;
export const DEFAULT_MOCK_TICK_DURATION_MS = 1_000;
export const DEFAULT_MOCK_FIRST_ROUND_STARTS_IN_MS = 3_000;
