import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ChatMessage } from '../../domain/conversation'
import { STRINGS } from '../../shared/i18n/strings'
import MessageList from './MessageList'

// vitest runs without globals, so testing-library's auto-cleanup never runs —
// clean up explicitly or containers accumulate between tests (same pattern as
// useAgentQuery.test.tsx).
afterEach(() => {
  cleanup()
})

const MESSAGES: ChatMessage[] = [
  { id: 'u-1', role: 'user', text: 'Co to jest ISO 9001?' },
  {
    id: 'a-1',
    role: 'assistant',
    phase: 'failure',
    query: 'Co to jest ISO 9001?',
    result: null,
    error: 'Analiza przerwana.',
  },
]

describe('MessageList', () => {
  it('renders one bubble per message inside the aria-live region', () => {
    render(<MessageList messages={MESSAGES} onRetry={vi.fn()} />)

    const list = screen.getByRole('list')
    expect(list).toHaveAttribute('aria-live', 'polite')
    expect(screen.getByText('Co to jest ISO 9001?')).toBeInTheDocument()
    expect(screen.getByText('Analiza przerwana.')).toBeInTheDocument()
  })

  it('forwards a retry from a failed bubble to the onRetry callback', () => {
    const onRetry = vi.fn()

    render(<MessageList messages={MESSAGES} onRetry={onRetry} />)

    fireEvent.click(screen.getByRole('button', { name: STRINGS.retry }))
    expect(onRetry).toHaveBeenCalledWith(expect.objectContaining({ id: 'a-1', phase: 'failure' }))
  })

  it('renders an empty list without crashing', () => {
    render(<MessageList messages={[]} onRetry={vi.fn()} />)

    const list = screen.getByRole('list')
    expect(list).toHaveAttribute('aria-live', 'polite')
    expect(list).toBeEmptyDOMElement()
  })
})
