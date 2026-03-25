type Level = "info" | "warn" | "error" | "debug";

const COLORS: Record<Level, string> = {
  info: "\x1b[36m",
  warn: "\x1b[33m",
  error: "\x1b[31m",
  debug: "\x1b[90m",
};
const RESET = "\x1b[0m";

function log(level: Level, module: string, message: string, data?: unknown): void {
  if (level === "debug" && process.env.NODE_ENV === "production") return;
  const color = COLORS[level];
  const prefix = `${color}[${level.toUpperCase()}][${module}]${RESET}`;
  if (data !== undefined) {
    console.log(`${prefix} ${message}`, data);
  } else {
    console.log(`${prefix} ${message}`);
  }
}

export const logger = {
  info: (module: string, msg: string, data?: unknown) => log("info", module, msg, data),
  warn: (module: string, msg: string, data?: unknown) => log("warn", module, msg, data),
  error: (module: string, msg: string, data?: unknown) => log("error", module, msg, data),
  debug: (module: string, msg: string, data?: unknown) => log("debug", module, msg, data),
};
