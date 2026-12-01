import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BrokerDownError } from '../domain/errors'
import { STRINGS } from '../shared/i18n/strings'
import { renderWithApp } from '../test/context'
import App from './App'

// Without cleanup the second <App> would collide with the first one's
// id="question" label and its composer's accessible name would double up.
afterEach(() => {
  cleanup()
})

describe('App', () => {
  it('renders the chat shell with the live health pill', () => {
    // The smoke test does not exercise polling: keep the health and tool-status
    // requests pending forever so the pill stays "standby" and the panel
    // "loading" (no real network in jsdom); the other two transport calls are inert.
    renderWithApp(<App />, {
      context: {
        http: {
          submitQuery: vi.fn(),
          getTask: vi.fn(),
          getHealth: () => new Promise<never>(() => {}),
          getToolStatus: () => new Promise<never>(() => {}),
        },
      },
    })

    expect(screen.getByRole('heading', { level: 1, name: STRINGS.appTitle })).toBeInTheDocument()
    // The hint text also appears in the composer's label — scope to the <p>.
    expect(screen.getByText(STRINGS.emptyStateHint, { selector: 'p' })).toBeInTheDocument()
    // role="status" has no name from content — assert the label as text content.
    expect(screen.getByRole('status')).toHaveTextContent(STRINGS.healthStandby)
    expect(screen.getByRole('textbox', { name: STRINGS.composerPlaceholder })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: STRINGS.send })).toBeInTheDocument()
    // No task in flight yet — "Nowa rozmowa" is available.
    expect(screen.getByRole('button', { name: STRINGS.newConversation })).toBeEnabled()
  })

  it('shows the advisory banner when the submit fails with a BrokerDownError', async () => {
    renderWithApp(<App />, {
      context: {
        http: {
          submitQuery: vi.fn().mockRejectedValue(new BrokerDownError()),
          getTask: vi.fn(),
          // Health never resolves: while the broker is still "standby" the 503
          // is advisory and the banner stays up. (A resolved "ok" would mask
          // the banner — that has its own test below.)
          getHealth: () => new Promise<never>(() => {}),
          getToolStatus: () => new Promise<never>(() => {}),
        },
      },
    })

    const textarea = screen.getByRole('textbox', { name: STRINGS.composerPlaceholder })
    fireEvent.change(textarea, { target: { value: 'ISO' } })
    fireEvent.keyDown(textarea, { key: 'Enter' })

    await waitFor(() => expect(screen.getByText(STRINGS.brokerDownBanner)).toBeInTheDocument())
  })

  it('clears the broker banner once the health check reports the broker back', async () => {
    // Health resolves only AFTER the failed submit has shown the banner — a
    // deterministic order: banner up, then "ok" lands and masks it.
    let resolveHealth: (state: { status: 'ok' }) => void = () => {}
    const healthGate = new Promise<{ status: 'ok' }>((resolve) => {
      resolveHealth = resolve
    })
    renderWithApp(<App />, {
      context: {
        http: {
          submitQuery: vi.fn().mockRejectedValue(new BrokerDownError()),
          getTask: vi.fn(),
          getHealth: () => healthGate,
          getToolStatus: () => new Promise<never>(() => {}),
        },
      },
    })

    const textarea = screen.getByRole('textbox', { name: STRINGS.composerPlaceholder })
    fireEvent.change(textarea, { target: { value: 'ISO' } })
    fireEvent.keyDown(textarea, { key: 'Enter' })

    await waitFor(() => expect(screen.getByText(STRINGS.brokerDownBanner)).toBeInTheDocument())

    await act(async () => {
      resolveHealth({ status: 'ok' })
    })

    await waitFor(() =>
      expect(screen.queryByText(STRINGS.brokerDownBanner)).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('textbox', { name: STRINGS.composerPlaceholder })).toBeEnabled()
  })

  it('disables "Nowa rozmowa" while a task is in flight', async () => {
    renderWithApp(<App />, {
      context: {
        http: {
          submitQuery: vi.fn().mockResolvedValue({
            task_id: 't-1',
            thread_id: 'th-1',
            status: 'QUEUED',
            status_url: '/agent/tasks/t-1',
          }),
          // The task never settles — the composer and the reset stay locked.
          getTask: () => new Promise<never>(() => {}),
          getHealth: () => new Promise<never>(() => {}),
          getToolStatus: () => new Promise<never>(() => {}),
        },
      },
    })

    const textarea = screen.getByRole('textbox', { name: STRINGS.composerPlaceholder })
    fireEvent.change(textarea, { target: { value: 'ISO' } })
    fireEvent.keyDown(textarea, { key: 'Enter' })

    await waitFor(() =>
      expect(screen.getByRole('button', { name: STRINGS.newConversation })).toBeDisabled(),
    )
  })
})
