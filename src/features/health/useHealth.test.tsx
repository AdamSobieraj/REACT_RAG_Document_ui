import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentHttp } from '../../ports/http'
import { renderWithApp } from '../../test/context'
import HealthPill from './HealthPill'
import { useHealth } from './useHealth'

function Pill() {
  return <HealthPill state={useHealth()} />
}

// The health slice only calls http.getHealth; the other three port methods are
// inert vi.fn()s so the override is a full AgentHttp (the context is partial
// per-port, not per-method).
function renderPill(getHealth: AgentHttp['getHealth']): void {
  renderWithApp(<Pill />, {
    context: {
      http: { submitQuery: vi.fn(), getTask: vi.fn(), getHealth, getToolStatus: vi.fn() },
    },
  })
}

describe('useHealth', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('shows "offline" when the backend is unreachable (network error)', async () => {
    renderPill(vi.fn().mockRejectedValue(new Error('network down')))

    expect(await screen.findByText('offline')).toBeInTheDocument()
  })

  it('shows "ok" when the backend answers 200', async () => {
    renderPill(vi.fn().mockResolvedValue({ status: 'ok' }))

    expect(await screen.findByText('ok')).toBeInTheDocument()
  })

  it('shows "degraded" when the backend answers 503', async () => {
    renderPill(vi.fn().mockResolvedValue({ status: 'degraded' }))

    expect(await screen.findByText('degraded')).toBeInTheDocument()
  })
})
