import defaultConfig from '../config/default.json'
import { AppConfigSchema, type AppConfig } from './schemas/config'

// A nested object whose leaves (and every intermediate branch) may be omitted.
export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K]
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Recursive deep merge: `override` wins key-by-key, creating branches as it
 * goes. `undefined` values are skipped so an absent override never clobbers a
 * base default. Pure — no DOM, env, or React, so it is trivially testable.
 */
export function deepMerge(base: unknown, override: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(override)) return override
  const result: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(override)) {
    if (value === undefined) continue
    const existing = base[key]
    result[key] = isPlainObject(existing) ? deepMerge(existing, value) : value
  }
  return result
}

/**
 * Compose the app config: `default` < `overrides`, then validate the result
 * with zod so a bad override fails fast (config.ts turns that into a startup
 * error screen). Returns a fully-typed config — features read it via fields.
 */
export function loadConfig(overrides: DeepPartial<AppConfig> = {}): AppConfig {
  return AppConfigSchema.parse(deepMerge(defaultConfig, overrides))
}
