// Backend contract test: validates the LIVE GET /agent/health endpoint
// against the exact zod schemas the UI parses with.
//
// Runs only when CONTRACT_BACKEND_URL is set (a CI repository variable —
// see the `backend-contract` job in ci.yml). Without it the whole suite is
// skipped, so local runs and the default CI pipeline need no running
// backend; point the variable at any reachable API instance and the
// contract is checked on every push.
//
// Both schemas are real UI dependencies of that one endpoint:
//   HealthResponseSchema     - the advisory health pill (useHealth)
//   ToolStatusResponseSchema - the per-worker MCP panel (useToolStatus)
//
// The node types reference is deliberate: tsconfig restricts ambient types
// to vite/client (no Node globals in app code), but this test runs on the
// Node side of vitest and reads its own environment through process.env.

/// <reference types="node" />

import { describe, expect, it } from 'vitest'
import { HealthResponseSchema, ToolStatusResponseSchema } from './api'

const BACKEND_URL = process.env.CONTRACT_BACKEND_URL
const HAS_BACKEND = BACKEND_URL !== undefined && BACKEND_URL.length > 0

describe.runIf(HAS_BACKEND)('backend contract: GET /agent/health', () => {
  it('answers 200 with an application/json body both UI schemas accept', async () => {
    // The suite only runs when BACKEND_URL is set — the guard exists for the
    // type system, not as a runtime path.
    if (BACKEND_URL === undefined) return
    const base = BACKEND_URL.replace(/\/+$/, '')
    const response = await fetch(`${base}/agent/health`)

    expect(response.status).toBe(200)

    const contentType = response.headers.get('content-type') ?? ''
    expect(contentType).toContain('application/json')

    const body: unknown = await response.json()

    // If the backend changes the wire shape, parsing throws and this
    // failure shows exactly which schema rejected what.
    expect(HealthResponseSchema.parse(body)).toEqual(
      expect.objectContaining({
        status: expect.stringMatching(/^(ok|degraded)$/),
      }),
    )
    expect(() => ToolStatusResponseSchema.parse(body)).not.toThrow()
  }, 15_000)
})
