import type { Conversation } from '../domain/conversation'

// Persistent client transcript (display-only; never sent back to the server).
// load() returns null when nothing is stored or the payload is unusable — the
// caller falls back to an empty conversation. save() is best-effort and must
// never throw (quota / private mode), so the chat keeps working in memory.
export interface ConversationStorage {
  load(): Conversation | null
  save(conversation: Conversation): void
  /**
   * Cross-tab sync: notify when ANOTHER tab writes the conversation (the
   * browser's "storage" event never fires in the tab that wrote). Returns an
   * unsubscribe function; adapters without cross-tab support return a no-op.
   */
  subscribe(listener: (conversation: Conversation) => void): () => void
}
