import type { AssistantMessage, ChatMessage } from '../../domain/conversation'
import { STRINGS } from '../../shared/i18n/strings'
import { cn } from '../../shared/ui/cn'
import AnswerBlock from './AnswerBlock'

/** One chat entry: user / assistant (queued…failure) / system (guardrail, error). */
export default function MessageBubble({
  message,
  onRetry,
}: {
  message: ChatMessage
  /** Offered by the failure bubble ("Wyślij ponownie"). */
  onRetry: (message: AssistantMessage) => void
}) {
  if (message.role === 'user') {
    return (
      <li className="max-w-[85%] self-end whitespace-pre-wrap rounded-2xl rounded-br-md bg-gradient-to-br from-blue-600 to-blue-700 px-4 py-2 text-sm text-white shadow-sm">
        {message.text}
      </li>
    )
  }

  if (message.role === 'system') {
    const tone =
      message.kind === 'blocked'
        ? 'border-amber-300 bg-amber-50 text-amber-900'
        : 'border-red-200 bg-red-50 text-red-800'
    return (
      <li
        className={cn(
          'max-w-[95%] self-center whitespace-pre-wrap rounded-xl border px-4 py-2.5 text-sm',
          tone,
        )}
      >
        {message.text}
      </li>
    )
  }

  if (message.phase === 'queued') {
    return <li className="self-start text-sm italic text-slate-500">{STRINGS.queued}</li>
  }

  if (message.phase === 'running') {
    return (
      <li className="flex items-center gap-2 self-start text-sm text-slate-600">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600"
        />
        {STRINGS.analyzing}
      </li>
    )
  }

  if (message.phase === 'success' && message.result !== null) {
    return (
      <li className="max-w-[95%] self-start rounded-2xl rounded-bl-md border border-blue-100 bg-white p-3 text-sm leading-relaxed text-slate-900 shadow-sm sm:p-4">
        <AnswerBlock result={message.result} />
      </li>
    )
  }

  // failure (and any out-of-contract combination) — never render nothing.
  return (
    <li className="flex max-w-[95%] flex-col items-start gap-2 self-start rounded-2xl rounded-bl-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
      <span className="whitespace-pre-wrap">{message.error ?? STRINGS.taskFailedFallback}</span>
      {message.phase === 'failure' && (
        <button
          type="button"
          onClick={() => onRetry(message)}
          className="rounded-md border border-red-300 px-3 py-1 text-xs font-medium text-red-800 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
        >
          {STRINGS.retry}
        </button>
      )}
    </li>
  )
}
