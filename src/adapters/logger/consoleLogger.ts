// Minimal console-backed Logger. No-op in production (console.* is lint-banned
// in production code paths outside adapters — this is the sanctioned wrapper).
// Callers must only pass opaque identifiers (task_id / status), never query
// text, answers, sources or PII.
import type { Logger } from '../../ports/logger'

export function createConsoleLogger(env: string): Logger {
  const enabled = env !== 'production'
  const emit =
    (level: 'debug' | 'info' | 'warn' | 'error') =>
    (message: string, meta?: Record<string, unknown>): void => {
      if (!enabled) return
      const write = console[level]
      if (meta !== undefined) write.call(console, message, meta)
      else write.call(console, message)
    }
  return {
    debug: emit('debug'),
    info: emit('info'),
    warn: emit('warn'),
    error: emit('error'),
  }
}
