import type { AssistantMessage, ChatMessage } from '../../domain/conversation'
import MessageBubble from './MessageBubble'

/** The message list is the aria-live region: appended messages get announced. */
export default function MessageList({
  messages,
  onRetry,
}: {
  messages: ChatMessage[]
  onRetry: (message: AssistantMessage) => void
}) {
  return (
    <ol aria-live="polite" className="flex w-full flex-col gap-3">
      {messages.map((message) => (
        <MessageBubble key={message.id} message={message} onRetry={onRetry} />
      ))}
    </ol>
  )
}
