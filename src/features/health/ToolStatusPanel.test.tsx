import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { STRINGS } from '../../shared/i18n/strings'
import { renderWithApp } from '../../test/context'
import ToolStatusPanel from './ToolStatusPanel'

describe('ToolStatusPanel', () => {
  afterEach(() => {
    cleanup()
  })

  it('always shows the summary label', () => {
    renderWithApp(<ToolStatusPanel view={{ state: 'loading' }} />)

    expect(screen.getByText(STRINGS.toolStatusLabel)).toBeInTheDocument()
  })

  it('shows the loading note while the first request is in flight', () => {
    renderWithApp(<ToolStatusPanel view={{ state: 'loading' }} />)

    expect(screen.getByText(STRINGS.toolStatusLoading)).toBeInTheDocument()
  })

  it('shows the unavailable note when the endpoint is unreachable', () => {
    renderWithApp(<ToolStatusPanel view={{ state: 'unavailable' }} />)

    expect(screen.getByText(STRINGS.toolStatusUnavailable)).toBeInTheDocument()
  })

  it('lists connected tools and startup errors when available', () => {
    renderWithApp(
      <ToolStatusPanel
        view={{
          state: 'available',
          connected: ['search', 'calculator'],
          startupErrors: ['worker nie zainicjalizowany'],
        }}
      />,
    )

    expect(screen.getByText('search')).toBeInTheDocument()
    expect(screen.getByText('calculator')).toBeInTheDocument()
    expect(screen.getByText(STRINGS.toolStatusErrorsLabel)).toBeInTheDocument()
    expect(screen.getByText('worker nie zainicjalizowany')).toBeInTheDocument()
  })

  it('shows the empty note when there are no connected tools or errors', () => {
    renderWithApp(
      <ToolStatusPanel view={{ state: 'available', connected: [], startupErrors: [] }} />,
    )

    expect(screen.getByText(STRINGS.toolStatusEmpty)).toBeInTheDocument()
  })

  it('lists duplicate tool names without key collisions', () => {
    renderWithApp(
      <ToolStatusPanel
        view={{ state: 'available', connected: ['search', 'search'], startupErrors: [] }}
      />,
    )

    expect(screen.getAllByText('search')).toHaveLength(2)
  })
})
