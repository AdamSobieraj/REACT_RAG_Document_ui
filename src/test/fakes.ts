// Fakes for the app's ports, used by feature tests instead of vi.mock. A fake is
// a real implementation of the port contract (an in-memory object / vi.fn()), so
// `instanceof` against the domain error classes still works when a fake rejects
// with one. Tests never mock a module or a port.

import { vi } from 'vitest'
import { loadConfig } from '../configLoader'
import type { AgentHttp } from '../ports/http'
import type { ConversationStorage } from '../ports/storage'
import type { Logger } from '../ports/logger'
import type { Conversation } from '../domain/conversation'
import type { AppContextValue } from '../shared/appContext'

// In-memory ConversationStorage. The default for feature tests that don't need
// the real localStorage round-trip; useAgentQuery.test.tsx overrides this with
// createLocalStorageConversationStorage because it asserts the raw store.
export function fakeStorage(): ConversationStorage {
  let stored: Conversation | null = null
  return {
    load: () => stored,
    save: (conversation) => {
      stored = conversation
    },
    // An in-memory fake has no sibling tab to sync with — no-op subscription.
    subscribe: () => () => {},
  }
}

// The four transport calls as vi.fn()s so a test can drive their resolution.
// Each is an AgentHttp-shaped object, not a vi.mock of the module.
export function fakeHttp(): AgentHttp {
  return {
    submitQuery: vi.fn(),
    getTask: vi.fn(),
    getHealth: vi.fn(),
    getToolStatus: vi.fn(),
  }
}

export function fakeLogger(): Logger {
  const noop = (): void => undefined
  return { debug: noop, info: noop, warn: noop, error: noop }
}

// A fully-wired test context. Pass a partial (or full) AppContextValue to
// override any port — e.g. a real jsdom-backed storage or a pre-armed fake http.
export function createTestContext(overrides: Partial<AppContextValue> = {}): AppContextValue {
  return {
    http: fakeHttp(),
    storage: fakeStorage(),
    config: loadConfig(),
    logger: fakeLogger(),
    ...overrides,
  }
}
