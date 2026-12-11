import type { Logger } from "../logger.js";
import { DEFAULT_HTTP_RETRIES, DEFAULT_REQUEST_TIMEOUT_MS } from "../constants.js";
import { computeBackoff, sleep } from "../utils/time.js";

export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

export interface HttpClientOptions {
  baseUrl: string;
  logger: Logger;
  timeoutMs?: number;
  retries?: number;
  defaultHeaders?: Record<string, string>;
}

export interface RequestOptions {
  signal?: AbortSignal;
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
}

export class HttpClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly retries: number;
  private readonly defaultHeaders: Record<string, string>;
  private readonly logger: Logger;

  constructor(options: HttpClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
    this.retries = options.retries ?? DEFAULT_HTTP_RETRIES;
    this.defaultHeaders = options.defaultHeaders ?? {};
    this.logger = options.logger;
  }

  get<T>(path: string, options: RequestOptions = {}): Promise<T> {
    return this.request<T>("GET", path, undefined, options);
  }

  post<T>(path: string, body: unknown, options: RequestOptions = {}): Promise<T> {
    return this.request<T>("POST", path, body, options);
  }

  private async request<T>(
    method: string,
    path: string,
    body: unknown,
    options: RequestOptions,
  ): Promise<T> {
    const retries = options.retries ?? this.retries;
    const timeoutMs = options.timeoutMs ?? this.timeoutMs;
    const url = path.startsWith("http")
      ? path
      : this.baseUrl + (path.startsWith("/") ? path : `/${path}`);

    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      if (options.signal?.aborted) throw new Error("Запрос отменён");
      try {
        return await this.exec<T>(method, url, body, options, timeoutMs);
      } catch (error) {
        lastError = error;
        if (options.signal?.aborted) throw error;
        if (!isRetriable(error) || attempt === retries) throw error;
        const delay = computeBackoff(attempt + 1);
        this.logger.warn("HTTP-запрос не удался, повтор", {
          method,
          url,
          attempt: attempt + 1,
          retries,
          delay,
          error: error instanceof Error ? error.message : String(error),
        });
        await sleep(delay, options.signal);
      }
    }
    throw lastError;
  }

  private async exec<T>(
    method: string,
    url: string,
    body: unknown,
    options: RequestOptions,
    timeoutMs: number,
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`Таймаут ${timeoutMs}мс`)), timeoutMs);
    const signal = mergeSignals(controller.signal, options.signal);
    try {
      const response = await fetch(url, {
        method,
        headers: {
          "content-type": "application/json",
          ...this.defaultHeaders,
          ...options.headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
      const text = await response.text();
      const data = parseJson(text);
      if (!response.ok) {
        throw new ApiError(`HTTP ${response.status} ${response.statusText}`, response.status, data);
      }
      return data as T;
    } finally {
      clearTimeout(timer);
    }
  }
}

function mergeSignals(primary: AbortSignal, secondary?: AbortSignal): AbortSignal {
  if (!secondary || primary.aborted) return primary;
  const controller = new AbortController();
  const abort = (): void => controller.abort();
  primary.addEventListener("abort", abort, { once: true });
  secondary.addEventListener("abort", abort, { once: true });
  return controller.signal;
}

function parseJson(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function isRetriable(error: unknown): boolean {
  if (error instanceof ApiError) return error.status >= 500 || error.status === 429;
  return true;
}
