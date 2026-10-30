import type { AssistantMessage, ChatMessage } from '../../domain/conversation'
import { STRINGS } from '../../shared/i18n/strings'
import MessageList from './MessageList'

/** The scrollable message area: empty-state hint while the conversation is empty. */
export default function ChatWindow({
  messages,
  onRetry,
}: {
  messages: ChatMessage[]
  onRetry: (message: AssistantMessage) => void
}) {
  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col px-4 py-4">
      {messages.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          {/* A quiet document glyph anchors the empty state in the blue theme. */}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            aria-hidden="true"
            className="h-10 w-10 text-blue-300"
          >
            <rect x="5" y="3" width="14" height="18" rx="2" />
            <path d="M9 8h6M9 12h6M9 16h4" strokeLinecap="round" />
          </svg>
          <p className="text-sm text-slate-500">{STRINGS.emptyStateHint}</p>
        </div>
      )}
      {/* Always mounted, so the aria-live region exists before the first message. */}
      <MessageList messages={messages} onRetry={onRetry} />
    </div>
  )
}
