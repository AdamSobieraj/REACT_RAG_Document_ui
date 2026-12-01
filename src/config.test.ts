// Tests for the VITE_* override branches in config.ts: valid values are
// applied, unparsable or empty values are dropped (the default.json value
// stands) so a typo in the environment never crashes startup.
//
// config.ts reads import.meta.env once, at module load — so each test stubs
// the variables, resets the module registry and dynamically re-imports the
// module to force the override map to be rebuilt from the stubbed env.

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

// Re-import config.ts from the (fresh) module registry so it reads the
// stubbed env at module load, exactly as the app does at startup.
async function loadConfig(): Promise<typeof import('./config').config> {
  vi.resetModules()
  const mod = await import('./config')
  return mod.config
}

describe('VITE_* environment overrides', () => {
  it('applies valid overrides and keeps the defaults for the rest', async () => {
    vi.stubEnv('VITE_AGENT_POLL_INTERVAL_MS', '750')
    vi.stubEnv('VITE_AGENT_MIN_QUERY_LENGTH', '5')
    vi.stubEnv('VITE_AGENT_USER_ID', 'qa-user')

    const config = await loadConfig()

    expect(config.agent.pollIntervalMs).toBe(750)
    expect(config.agent.minQueryLength).toBe(5)
    expect(config.agent.userId).toBe('qa-user')
    // Untouched keys fall back to config/default.json.
    expect(config.health.pollIntervalMs).toBe(30_000)
    expect(config.storage.conversationKey).toBe('iso-insight.conversation.v1')
  })

  it('drops unparsable numeric overrides — the default stands', async () => {
    vi.stubEnv('VITE_AGENT_POLL_INTERVAL_MS', '0')
    vi.stubEnv('VITE_AGENT_MIN_QUERY_LENGTH', 'not-a-number')

    const config = await loadConfig()

    expect(config.agent.pollIntervalMs).toBe(2_000)
    expect(config.agent.minQueryLength).toBe(3)
  })

  it('drops empty-string overrides — the default stands', async () => {
    vi.stubEnv('VITE_AGENT_USER_ID', '')
    vi.stubEnv('VITE_STORAGE_CONVERSATION_KEY', '')

    const config = await loadConfig()

    expect(config.agent.userId).toBe('anonymous')
    expect(config.storage.conversationKey).toBe('iso-insight.conversation.v1')
  })
})
