import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { STRINGS } from '../../shared/i18n/strings'
import { renderWithApp } from '../../test/context'
import Composer from './Composer'

// vitest runs without globals, so testing-library's auto-cleanup never runs —
// clean up explicitly or containers accumulate between tests (same pattern as
// useAgentQuery.test.tsx).
afterEach(() => {
  cleanup()
})

// A raw keydown dispatch: fireEvent.keyDown cannot express isComposing, which
// the composer reads from the native event for IME support. The dispatch is
// wrapped in act so the handler's state updates flush before assertions.
// (jsdom does not insert the newline itself — the browser does.)
function keyDown(element: HTMLElement, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
  act(() => {
    element.dispatchEvent(event)
  })
  return event
}

type SendFn = (query: string) => void

function setup(props: { inFlight?: boolean; onSend?: SendFn } = {}) {
  const onSend: SendFn = props.onSend ?? vi.fn()
  const utils = renderWithApp(<Composer inFlight={props.inFlight ?? false} onSend={onSend} />)
  return {
    onSend,
    // getByRole returns HTMLElement; the component renders a <textarea>.
    textarea: screen.getByRole('textbox', {
      name: STRINGS.composerPlaceholder,
    }) as HTMLTextAreaElement,
    ...utils,
  }
}

describe('Composer', () => {
  it('sends the trimmed query on Enter, consumes the event and clears the field', () => {
    const { onSend, textarea } = setup()

    fireEvent.change(textarea, { target: { value: '  ISO 9001  ' } })
    const event = keyDown(textarea, { key: 'Enter' })

    expect(onSend).toHaveBeenCalledWith('ISO 9001')
    expect(textarea.value).toBe('')
    expect(event.defaultPrevented).toBe(true)
  })

  it('does not consume Shift+Enter, leaving the newline to the browser', () => {
    const { onSend, textarea } = setup()

    fireEvent.change(textarea, { target: { value: 'ISO' } })
    const event = keyDown(textarea, { key: 'Enter', shiftKey: true })

    expect(onSend).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })

  it('ignores an Enter that is part of an IME composition', () => {
    const { onSend, textarea } = setup()

    fireEvent.change(textarea, { target: { value: 'ISO' } })
    const event = keyDown(textarea, { key: 'Enter', isComposing: true })

    expect(onSend).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })

  it('keeps the button disabled below the configured minimum length and does not send', () => {
    const { onSend, textarea } = setup()

    fireEvent.change(textarea, { target: { value: 'ab' } })

    expect(screen.getByRole('button', { name: STRINGS.send })).toBeDisabled()
    keyDown(textarea, { key: 'Enter' })
    expect(onSend).not.toHaveBeenCalled()
  })

  it('disables the textarea and the button while a task is in flight', () => {
    const { onSend, textarea } = setup({ inFlight: true })

    expect(textarea).toBeDisabled()
    expect(screen.getByRole('button', { name: STRINGS.send })).toBeDisabled()
    keyDown(textarea, { key: 'Enter' })
    expect(onSend).not.toHaveBeenCalled()
  })

  it('hands focus back to the textarea when the in-flight task finishes', () => {
    const onSend = vi.fn()
    // The parent owns inFlight (as App does via useAgentQuery). Toggling it in
    // place keeps the same Composer instance mounted — a whole-tree rerender
    // would drop the context providers and remount it.
    function Harness() {
      const [inFlight, setInFlight] = useState(true)
      return (
        <>
          <button type="button" onClick={() => setInFlight(false)}>
            finish-task
          </button>
          <Composer inFlight={inFlight} onSend={onSend} />
        </>
      )
    }
    renderWithApp(<Harness />)
    const textarea = screen.getByRole('textbox', { name: STRINGS.composerPlaceholder })

    expect(textarea).not.toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'finish-task' }))

    expect(textarea).toHaveFocus()
  })
})
