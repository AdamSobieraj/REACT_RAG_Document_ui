import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { QueryResult } from '../../schemas/api'
import { AUDIT_STATUS_LABELS, STRINGS } from '../../shared/i18n/strings'
import AnswerBlock from './AnswerBlock'

// vitest runs without globals, so testing-library's auto-cleanup never runs —
// clean up explicitly or containers accumulate between tests (same pattern as
// useAgentQuery.test.tsx).
afterEach(() => {
  cleanup()
})

const ANSWER_MD = [
  '## Zakres',
  '',
  'Wymagania obejmują **zarządzanie jakością**.',
  '',
  '```python',
  'def ok():',
  '    return True',
  '```',
  '',
  '| Kolumna A | Kolumna B |',
  '| --- | --- |',
  '| 1 | 2 |',
].join('\n')

function result(overrides: Partial<QueryResult> = {}): QueryResult {
  return {
    final_answer: ANSWER_MD,
    audit_status: 'ok',
    confidence: 0.87,
    sources: [
      {
        source_id: 's-1',
        title: 'ISO 9001:2015',
        url: 'https://iso.example.com/9001',
        section: '4 Zakres',
        quote: null,
        score: 0.9,
      },
    ],
    audit_log: [{ step: 'plan', status: 'done' }],
    thread_id: 'th-1',
    ...overrides,
  }
}

describe('AnswerBlock', () => {
  it('renders markdown: demoted heading, bold text, code block and a GFM table', () => {
    render(<AnswerBlock result={result()} />)

    // '## Zakres' must demote below the page's single <h1> — it renders as <h3>.
    const heading = screen.getByRole('heading', { name: 'Zakres' })
    expect(heading.tagName).toBe('H3')
    expect(screen.getByText('zarządzanie jakością')).toBeInTheDocument()
    expect(screen.getByText(/def ok/)).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Kolumna A' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: '2' })).toBeInTheDocument()
  })

  it('shows the confidence badge as a percentage, clamped to 0–100%', () => {
    const { rerender } = render(<AnswerBlock result={result({ confidence: 0.87 })} />)
    expect(screen.getByText(STRINGS.confidence(0.87))).toBeInTheDocument() // "Zaufanie: 87%"

    rerender(<AnswerBlock result={result({ confidence: 1.42 })} />)
    expect(screen.getByText(STRINGS.confidence(1.42))).toBeInTheDocument() // "Zaufanie: 100%"
  })

  it('maps known audit statuses to their Polish labels', () => {
    const { rerender } = render(<AnswerBlock result={result({ audit_status: 'low_confidence' })} />)
    expect(screen.getByText(AUDIT_STATUS_LABELS.low_confidence)).toBeInTheDocument()

    rerender(<AnswerBlock result={result({ audit_status: 'escalation_required' })} />)
    expect(screen.getByText(AUDIT_STATUS_LABELS.escalation_required)).toBeInTheDocument()
  })

  it('renders an unknown audit status as-is without crashing (open contract)', () => {
    render(<AnswerBlock result={result({ audit_status: 'custom_pipeline_state' })} />)
    expect(screen.getByText('custom_pipeline_state')).toBeInTheDocument()
  })

  it('keeps the audit log collapsed by default as read-only JSON', () => {
    render(<AnswerBlock result={result()} />)

    const summary = screen.getByText(STRINGS.auditLogPanel)
    const details = summary.closest('details')
    expect(details).not.toBeNull()
    expect(details?.hasAttribute('open')).toBe(false)
    // The raw JSON is present in the (hidden) panel and nothing is editable.
    expect(details?.textContent).toContain('"step": "plan"')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('renders the sources list below the answer', () => {
    render(<AnswerBlock result={result()} />)
    const link = screen.getByRole('link', { name: 'ISO 9001:2015' })
    expect(link).toHaveAttribute('href', 'https://iso.example.com/9001')
  })
})
