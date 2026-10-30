import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { STRINGS } from '../shared/i18n/strings'
import { renderWithApp } from '../test/context'
import App from './App'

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
})
