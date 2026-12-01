import { afterEach, describe, expect, it, vi } from 'vitest'
import { randomId } from './randomId'

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('randomId', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns a v4-shaped id', () => {
    expect(randomId()).toMatch(V4)
  })

  it('returns unique ids', () => {
    const ids = new Set(Array.from({ length: 200 }, () => randomId()))
    expect(ids.size).toBe(200)
  })

  it('falls back to the Math.random v4 when crypto.randomUUID is unavailable', () => {
    // A non-secure http origin: globalThis.crypto has no randomUUID.
    vi.stubGlobal('crypto', {})
    expect(randomId()).toMatch(V4)
  })
})
