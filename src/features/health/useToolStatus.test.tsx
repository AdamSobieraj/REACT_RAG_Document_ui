import { cleanup, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentHttp } from '../../ports/http'
import { renderWithHook } from '../../test/context'
import { useToolStatus } from './useToolStatus'

// The tool-status hook only calls http.getToolStatus; the other three port
// methods are inert vi.fn()s so the override is a full AgentHttp.
function renderToolStatus(getToolStatus: AgentHttp['getToolStatus']) {
  return renderWithHook(() => useToolStatus(), {
    context: {
      http: {
        submitQuery: vi.fn(),
        getTask: vi.fn(),
        getHealth: vi.fn(),
        getToolStatus,
      },
    },
  })
}

describe('useToolStatus', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('is "loading" while the first request is in flight', () => {
    const { result } = renderToolStatus(() => new Promise<never>(() => {}))

    expect(result.current).toEqual({ state: 'loading' })
  })

  it('maps a resolved body to the "available" view', async () => {
    const { result } = renderToolStatus(
      vi.fn().mockResolvedValue({ connected: ['search'], startup_errors: ['worker'] }),
    )

    await waitFor(() => expect(result.current.state).toBe('available'))
    expect(result.current).toEqual({
      state: 'available',
      connected: ['search'],
      startupErrors: ['worker'],
    })
  })

  it('defaults absent optional fields to empty arrays', async () => {
    const { result } = renderToolStatus(vi.fn().mockResolvedValue({}))

    await waitFor(() => expect(result.current.state).toBe('available'))
    expect(result.current).toEqual({ state: 'available', connected: [], startupErrors: [] })
  })

  it('maps a failed request to "unavailable"', async () => {
    const { result } = renderToolStatus(vi.fn().mockRejectedValue(new Error('404')))

    await waitFor(() => expect(result.current.state).toBe('unavailable'))
    expect(result.current).toEqual({ state: 'unavailable' })
  })
})
