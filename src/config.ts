import { loadConfig } from './configLoader'
import type { AppConfig } from './schemas/config'

// The ONLY module that reads import.meta.env. Vite inlines VITE_* at build
// time, so anything read here is public by definition — never put a secret
// behind a VITE_ prefix (secrets belong to the backend). Env values override
// the default.json values; an unparsable value is dropped (the default stands)
// rather than crashing startup, so a typo degrades to the known-good default.
const env = import.meta.env as Record<string, string | undefined>

function positiveInt(value: string | undefined): number | undefined {
  if (value === undefined) return undefined
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

function nonEmptyString(value: string | undefined): string | undefined {
  return value !== undefined && value.length > 0 ? value : undefined
}

const overrides = {
  agent: {
    pollIntervalMs: positiveInt(env.VITE_AGENT_POLL_INTERVAL_MS),
    minQueryLength: positiveInt(env.VITE_AGENT_MIN_QUERY_LENGTH),
    userId: nonEmptyString(env.VITE_AGENT_USER_ID),
  },
  health: {
    pollIntervalMs: positiveInt(env.VITE_HEALTH_POLL_INTERVAL_MS),
  },
  storage: {
    conversationKey: nonEmptyString(env.VITE_STORAGE_CONVERSATION_KEY),
  },
}

export const config: AppConfig = loadConfig(overrides)
