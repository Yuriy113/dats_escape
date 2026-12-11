export type LogLevel = "debug" | "info" | "warn" | "error";

const ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export interface LogContext {
  [key: string]: unknown;
}

export interface Logger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
  child(bindings: LogContext): Logger;
}

export function createLogger(level: LogLevel = "info", bindings: LogContext = {}): Logger {
  const min = ORDER[level];

  const write = (lvl: LogLevel, message: string, context?: LogContext): void => {
    if (ORDER[lvl] < min) return;
    const entry = {
      time: new Date().toISOString(),
      level: lvl,
      ...bindings,
      ...context,
      message,
    };
    const line = `${JSON.stringify(entry)}\n`;
    if (lvl === "error" || lvl === "warn") process.stderr.write(line);
    else process.stdout.write(line);
  };

  return {
    debug: (message, context) => write("debug", message, context),
    info: (message, context) => write("info", message, context),
    warn: (message, context) => write("warn", message, context),
    error: (message, context) => write("error", message, context),
    child: (childBindings) => createLogger(level, { ...bindings, ...childBindings }),
  };
}
