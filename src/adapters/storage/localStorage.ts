// The only place that touches window.localStorage. It owns the raw read/write
// (getItem/setItem, JSON) and delegates all payload validation to the pure
// domain normalizeConversation — so the "what is a usable conversation" logic
// lives in one testable place, and this adapter is a thin IO shell.

import { normalizeConversation, type Conversation } from '../../domain/conversation'
import type { ConversationStorage } from '../../ports/storage'

export function createLocalStorageConversationStorage(
  key: string,
  fallbackLabel: string,
): ConversationStorage {
  function load(): Conversation | null {
    let raw: string | null
    try {
      raw = window.localStorage.getItem(key)
    } catch {
      // Blocked storage (privacy mode / disabled) — treat as "nothing stored".
      return null
    }
    if (raw === null) return null

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      // Corrupt JSON — never crash the render on a bad stored value.
      return null
    }
    return normalizeConversation(parsed, fallbackLabel)
  }

  function save(conversation: Conversation): void {
    try {
      window.localStorage.setItem(key, JSON.stringify(conversation))
    } catch {
      // Quota / private mode — persistence is best-effort; the chat keeps
      // working in memory even when nothing is written.
    }
  }

  // Cross-tab sync: the browser delivers "storage" events to every OTHER
  // document that has the key, so a tab adopts the conversation its sibling
  // tab persisted. Events for other keys, removals (newValue === null) and
  // corrupt JSON are ignored, exactly like load() ignores them.
  function subscribe(listener: (conversation: Conversation) => void): () => void {
    function onStorageChange(event: StorageEvent): void {
      if (event.key !== key || event.newValue === null) return
      let parsed: unknown
      try {
        parsed = JSON.parse(event.newValue)
      } catch {
        return
      }
      const conversation = normalizeConversation(parsed, fallbackLabel)
      if (conversation !== null) listener(conversation)
    }
    window.addEventListener('storage', onStorageChange)
    return () => {
      window.removeEventListener('storage', onStorageChange)
    }
  }

  return { load, save, subscribe }
}
