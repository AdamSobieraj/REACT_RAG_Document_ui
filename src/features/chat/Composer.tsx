import { useEffect, useRef, useState } from 'react'
import { STRINGS } from '../../shared/i18n/strings'
import { useConfig } from '../../shared/appContext'

interface ComposerProps {
  /** True while a task is in flight — the whole composer is disabled (no cancel). */
  inFlight: boolean
  onSend: (query: string) => void
}

export default function Composer({ inFlight, onSend }: ComposerProps) {
  const config = useConfig()
  const [value, setValue] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const wasInFlight = useRef(inFlight)

  // Hand focus back to the composer when the in-flight task finishes.
  useEffect(() => {
    if (wasInFlight.current && !inFlight) textareaRef.current?.focus()
    wasInFlight.current = inFlight
  }, [inFlight])

  const trimmed = value.trim()
  // Matches the backend query min_length — the button stays disabled below it.
  const minLength = config.agent.minQueryLength

  function handleSend() {
    if (inFlight || trimmed.length < minLength) return
    onSend(trimmed)
    setValue('')
    if (textareaRef.current !== null) textareaRef.current.style.height = 'auto'
  }

  return (
    <form
      className="border-t border-blue-100 bg-white/60 p-4 backdrop-blur"
      onSubmit={(event) => {
        event.preventDefault()
        handleSend()
      }}
    >
      <label htmlFor="question" className="sr-only">
        {STRINGS.composerPlaceholder}
      </label>
      <div className="mx-auto flex max-w-3xl items-end gap-2">
        <textarea
          id="question"
          ref={textareaRef}
          rows={1}
          value={value}
          disabled={inFlight}
          placeholder={STRINGS.composerPlaceholder}
          onChange={(event) => {
            setValue(event.target.value)
            // Auto-grow (capped) — Enter sends, Shift+Enter inserts a newline.
            event.target.style.height = 'auto'
            event.target.style.height = `${Math.min(event.target.scrollHeight, 120)}px`
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              handleSend()
            }
          }}
          className="max-h-[120px] min-w-0 flex-1 resize-none overflow-y-auto rounded-md border border-blue-200 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:bg-blue-50 disabled:text-slate-400"
        />
        <button
          type="submit"
          disabled={inFlight || trimmed.length < minLength}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:bg-blue-200 disabled:text-white"
        >
          {STRINGS.send}
        </button>
      </div>
    </form>
  )
}
