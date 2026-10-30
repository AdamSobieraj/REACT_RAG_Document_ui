import type { AppConfig } from '../schemas/config'

// Read-only, typed view of the app configuration. A documented app-fit
// deviation from the standard's string-path config.get("…"): this config is a
// small (5-key) validated object, so features read typed fields directly
// (config.agent.pollIntervalMs) — same single-source guarantee, less machinery,
// and the type system catches typos that a string path would not.
export type ConfigReader = AppConfig
