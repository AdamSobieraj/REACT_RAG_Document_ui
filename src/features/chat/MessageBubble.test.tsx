import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AssistantMessage } from '../../domain/conversation'
import type { QueryResult } from '../../schemas/api'
import { STRINGS } from '../../shared/i18n/strings'
import MessageBubble from './MessageBubble'

// vitest runs without globals, so testing-library's auto-cleanup never runs —
// clean up explicitly or containers accumulate between tests (same pattern as
// useAgentQuery.test.tsx).
afterEach(() => {
  cleanup()
})

function result(overrides: Partial<QueryResult> = {}): QueryResult {
  return {
    final_answer: 'Wymagania ISO 9001 dotyczą zarządzania jakością.',
    audit_status: 'ok',
    confidence: 0.91,
    sources: [],
    audit_log: [],
    thread_id: 'th-1',
    ...overrides,
  }
}

function assistant(overrides: Partial<AssistantMessage> = {}): AssistantMessage {
  return {
    id: 'a-1',
    role: 'assistant',
    phase: 'success',
    query: 'Co to jest ISO 9001?',
    result: null,
    error: null,
    ...overrides,
  }
}

describe('MessageBubble', () => {
  it('renders a user message as a bubble with its text', () => {
    render(
      <MessageBubble
        message={{ id: 'u-1', role: 'user', text: 'Co to jest ISO 9001?' }}
        onRetry={vi.fn()}
      />,
    )

    expect(screen.getByText('Co to jest ISO 9001?')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('renders a blocked system message with the amber tone', () => {
    render(
      <MessageBubble
        message={{
          id: 's-1',
          role: 'system',
          kind: 'blocked',
          text: 'Pytanie zawiera potencjalne dane osobowe.',
        }}
        onRetry={vi.fn()}
      />,
    )

    expect(screen.getByText('Pytanie zawiera potencjalne dane osobowe.').closest('li')).toHaveClass(
      'bg-amber-50',
    )
  })

  it('renders an error system message with the red tone', () => {
    render(
      <MessageBubble
        message={{ id: 's-2', role: 'system', kind: 'error', text: STRINGS.sendFailed }}
        onRetry={vi.fn()}
      />,
    )

    expect(screen.getByText(STRINGS.sendFailed).closest('li')).toHaveClass('bg-red-50')
  })

  it('renders the queued phase as the waiting hint', () => {
    render(<MessageBubble message={assistant({ phase: 'queued' })} onRetry={vi.fn()} />)

    expect(screen.getByText(STRINGS.queued)).toBeInTheDocument()
  })

  it('renders the running phase as the analyzing hint', () => {
    render(<MessageBubble message={assistant({ phase: 'running' })} onRetry={vi.fn()} />)

    expect(screen.getByText(STRINGS.analyzing)).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('renders a finished answer through AnswerBlock', () => {
    render(<MessageBubble message={assistant({ result: result() })} onRetry={vi.fn()} />)

    expect(screen.getByText('Wymagania ISO 9001 dotyczą zarządzania jakością.')).toBeInTheDocument()
  })

  it('renders a failure with the backend error and offers a retry', () => {
    const onRetry = vi.fn()
    const message = assistant({ phase: 'failure', error: 'Analiza przerwana.' })

    render(<MessageBubble message={message} onRetry={onRetry} />)

    expect(screen.getByText('Analiza przerwana.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: STRINGS.retry }))
    expect(onRetry).toHaveBeenCalledWith(message)
  })

  it('falls back to the generic failure text when the error is missing', () => {
    render(<MessageBubble message={assistant({ phase: 'failure' })} onRetry={vi.fn()} />)

    expect(screen.getByText(STRINGS.taskFailedFallback)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: STRINGS.retry })).toBeInTheDocument()
  })

  it('renders an out-of-contract success without a result as a failure, without a retry', () => {
    render(<MessageBubble message={assistant({ phase: 'success' })} onRetry={vi.fn()} />)

    expect(screen.getByText(STRINGS.taskFailedFallback)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: STRINGS.retry })).not.toBeInTheDocument()
  })
})
