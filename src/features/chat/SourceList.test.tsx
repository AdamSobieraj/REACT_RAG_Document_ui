import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { SourceOut } from '../../schemas/api'
import { STRINGS } from '../../shared/i18n/strings'
import SourceList from './SourceList'

// vitest runs without globals, so testing-library's auto-cleanup never runs —
// clean up explicitly or containers accumulate between tests (same pattern as
// useAgentQuery.test.tsx).
afterEach(() => {
  cleanup()
})

const JIRA: SourceOut = {
  source_type: 'jira',
  source_id: 'ISO-123',
  title: 'ISO-123: Ujednolicenie raportów',
  url: 'https://jira.example.com/browse/ISO-123',
  section: 'Akceptacja',
  quote: 'Zgodność z ISO 9001:2015 potwierdzona.',
  score: 0.92,
}

describe('SourceList', () => {
  it('renders nothing when the answer has no sources', () => {
    const { container } = render(<SourceList sources={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the plural label, the type chip, the link, section and quote', () => {
    render(<SourceList sources={[JIRA, { source_id: 's-2' }]} />)

    expect(screen.getByText(STRINGS.sourcesLabel(2))).toBeInTheDocument()
    // Open contract: the raw type value is shown verbatim as a chip.
    expect(screen.getByText('jira')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'ISO-123: Ujednolicenie raportów' })
    expect(link).toHaveAttribute('href', 'https://jira.example.com/browse/ISO-123')
    expect(link).toHaveAttribute('target', '_blank')
    expect(screen.getByText('Akceptacja')).toBeInTheDocument()
    expect(screen.getByText('Zgodność z ISO 9001:2015 potwierdzona.')).toBeInTheDocument()
  })

  it('labels a single source with the singular form', () => {
    render(<SourceList sources={[JIRA]} />)
    expect(screen.getByText(STRINGS.sourcesLabel(1))).toBeInTheDocument()
  })

  it('falls back to the source id and a plain label when there is no url', () => {
    render(<SourceList sources={[{ source_id: 'DOC-7' }]} />)

    expect(screen.getByText('DOC-7')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('never renders a non-http(s) url as a link (untrusted document content)', () => {
    render(
      <SourceList
        sources={[
          { source_id: 's-js', url: 'javascript:alert(1)' },
          { source_id: 's-data', url: 'data:text/html;base64,PHNjcmlwdD4=' },
          { source_id: 's-rel', url: '/relative/path' },
        ]}
      />,
    )

    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    // Each disallowed url degrades to its plain-text label.
    expect(screen.getByText('javascript:alert(1)')).toBeInTheDocument()
    expect(screen.getByText('data:text/html;base64,PHNjcmlwdD4=')).toBeInTheDocument()
    expect(screen.getByText('/relative/path')).toBeInTheDocument()
  })
})
