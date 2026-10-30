// Minimal structured logger — the only sanctioned alternative to a (lint-banned)
// console.* call outside adapters. Implementations MUST NOT log query text,
// answers, sources or PII — only opaque identifiers such as task_id / status.
export interface Logger {
  debug(message: string, meta?: Record<string, unknown>): void
  info(message: string, meta?: Record<string, unknown>): void
  warn(message: string, meta?: Record<string, unknown>): void
  error(message: string, meta?: Record<string, unknown>): void
}
