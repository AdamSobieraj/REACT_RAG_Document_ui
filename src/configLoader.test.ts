import { describe, expect, it } from 'vitest'
import { deepMerge, loadConfig, type DeepPartial } from './configLoader'
import type { AppConfig } from './schemas/config'

describe('loadConfig', () => {
  it('returns the full default config when given no overrides (typed access)', () => {
    const config = loadConfig()
    expect(config.agent).toEqual({ pollIntervalMs: 2000, minQueryLength: 3, userId: 'anonymous' })
    expect(config.health).toEqual({ pollIntervalMs: 30000 })
    expect(config.storage).toEqual({ conversationKey: 'iso-insight.conversation.v1' })
  })

  it('deep-merges a partial override, keeping the untouched defaults', () => {
    const config = loadConfig({ agent: { pollIntervalMs: 5000 } })
    expect(config.agent.pollIntervalMs).toBe(5000)
    // Siblings in the same branch survive the partial override…
    expect(config.agent.minQueryLength).toBe(3)
    expect(config.agent.userId).toBe('anonymous')
    // …as do the untouched top-level branches.
    expect(config.health.pollIntervalMs).toBe(30000)
    expect(config.storage.conversationKey).toBe('iso-insight.conversation.v1')
  })

  it('lets the override win across several branches at once', () => {
    const config = loadConfig({
      agent: { pollIntervalMs: 1000, minQueryLength: 5 },
      health: { pollIntervalMs: 60000 },
    })
    expect(config.agent.pollIntervalMs).toBe(1000)
    expect(config.agent.minQueryLength).toBe(5)
    expect(config.agent.userId).toBe('anonymous')
    expect(config.health.pollIntervalMs).toBe(60000)
  })

  it('ignores undefined values so they never clobber a default', () => {
    const config = loadConfig({ agent: { pollIntervalMs: undefined } })
    expect(config.agent.pollIntervalMs).toBe(2000)
  })

  it('fails fast on an invalid override (a non-positive cadence)', () => {
    expect(() => loadConfig({ agent: { pollIntervalMs: 0 } })).toThrow()
    expect(() => loadConfig({ health: { pollIntervalMs: -1 } })).toThrow()
  })

  it('fails fast on a wrong type (a non-string storage key)', () => {
    // Cast only to defeat the type check — the point is that runtime zod
    // validation rejects a malformed value, it does not rely on TypeScript.
    expect(() =>
      loadConfig({ storage: { conversationKey: 42 } } as unknown as DeepPartial<AppConfig>),
    ).toThrow()
  })
})

describe('deepMerge', () => {
  it('creates a new branch under an existing object without discarding it', () => {
    const merged = deepMerge({ a: { x: 1, y: 2 }, b: 3 } as const, { a: { z: 9 } }) as Record<
      string,
      unknown
    >
    expect(merged).toEqual({ a: { x: 1, y: 2, z: 9 }, b: 3 })
  })

  it('returns the override for non-object targets', () => {
    expect(deepMerge(1, 2)).toBe(2)
    expect(deepMerge({ a: 1 }, undefined)).toBeUndefined()
  })
})
