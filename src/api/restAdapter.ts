import type { Logger } from "../logger.js";
import type { HttpClient } from "./http.js";
import type { Action, GameAdapter, GameState, RoundInfo } from "./types.js";
import {
  DEFAULT_ENDPOINT_ACTION,
  DEFAULT_ENDPOINT_ROUNDS,
  DEFAULT_ENDPOINT_STATE,
} from "../constants.js";

export interface RestAdapterEndpoints {
  rounds: string;
  state: string;
  action: string;
}

export interface RestAdapterOptions {
  http: HttpClient;
  logger: Logger;
  endpoints?: Partial<RestAdapterEndpoints>;
}

export class RestAdapter implements GameAdapter {
  readonly name = "rest";

  private readonly http: HttpClient;
  private readonly logger: Logger;
  private readonly endpoints: RestAdapterEndpoints;

  constructor(options: RestAdapterOptions) {
    this.http = options.http;
    this.logger = options.logger;
    this.endpoints = {
      rounds: DEFAULT_ENDPOINT_ROUNDS,
      state: DEFAULT_ENDPOINT_STATE,
      action: DEFAULT_ENDPOINT_ACTION,
      ...options.endpoints,
    };
    this.logger.warn("RestAdapter использует шаблонные пути эндпоинтов", { endpoints: this.endpoints });
  }

  async getRounds(signal?: AbortSignal): Promise<RoundInfo[]> {
    const data = await this.http.get<{ rounds?: unknown[] }>(this.endpoints.rounds, { signal });
    const items = Array.isArray(data?.rounds) ? data.rounds : [];
    return items.map((item) => toRoundInfo(item));
  }

  async getState(signal?: AbortSignal): Promise<GameState> {
    return this.http.get<GameState>(this.endpoints.state, { signal });
  }

  async sendAction(action: Action, signal?: AbortSignal): Promise<void> {
    await this.http.post<unknown>(this.endpoints.action, action, { signal });
  }
}

function toRoundInfo(item: unknown): RoundInfo {
  const record = (item ?? {}) as Record<string, unknown>;
  const duration = typeof record.duration === "number" ? record.duration : undefined;
  return {
    name: String(record.name ?? "round"),
    startAt: parseDate(record.startAt),
    endAt: parseDate(record.endAt),
    status: String(record.status ?? "pending"),
    durationMs: duration !== undefined ? duration * 1000 : undefined,
    raw: item,
  };
}

function parseDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}
