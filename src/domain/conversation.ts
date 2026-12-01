import type { QueryResult } from '../schemas/api'

// The conversation model: the client transcript a chat holds, plus the pure
// normalization that turns an untrusted persisted payload (editable in
// devtools) into a safe Conversation. No storage, no DOM — that lives in the
// adapter. The message types live here (not in a feature) because the
// Conversation model owns them and the domain may not import from features.

export type AssistantPhase = 'queued' | 'running' | 'success' | 'failure'

export interface UserMessage {
  id: string
  role: 'user'
  text: string
}

export interface AssistantMessage {
  id: string
  role: 'assistant'
  phase: AssistantPhase
  // The query this answer belongs to (needed by the "Wyślij ponownie" retry).
  query: string
  result: QueryResult | null
  error: string | null
}

export interface SystemMessage {
  id: string
  role: 'system'
  // 'blocked' = 400 guardrail (Polish detail from the backend); 'error' = other send failure.
  kind: 'blocked' | 'error'
  text: string
}

export type ChatMessage = UserMessage | AssistantMessage | SystemMessage

// The stored conversation is display-only (spec §2.5): it mirrors the client
// transcript. Nothing about it is ever sent back to the server as history.
export interface Conversation {
  threadId: string | null
  messages: ChatMessage[]
}

export function emptyConversation(): Conversation {
  return { threadId: null, messages: [] }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

// The persisted payload is untrusted (it lives in localStorage, editable in
// devtools) — normalize every field to a safe value so corrupted data can
// never crash the render.
function normalizeResult(value: unknown): QueryResult | null {
  if (!isRecord(value) || typeof value.final_answer !== 'string') return null
  return {
    final_answer: value.final_answer,
    audit_status: typeof value.audit_status === 'string' ? value.audit_status : 'ok',
    confidence: typeof value.confidence === 'number' ? value.confidence : 0,
    // Array entries are untrusted too — keep only records, drop scalars/nulls.
    sources: Array.isArray(value.sources)
      ? (value.sources.filter(isRecord) as QueryResult['sources'])
      : [],
    audit_log: Array.isArray(value.audit_log)
      ? (value.audit_log.filter(isRecord) as QueryResult['audit_log'])
      : [],
    thread_id: typeof value.thread_id === 'string' ? value.thread_id : '',
  }
}

function parseMessage(value: unknown, fallbackLabel: string): ChatMessage | null {
  if (!isRecord(value) || typeof value.id !== 'string') return null

  if (value.role === 'user') {
    return typeof value.text === 'string' ? { id: value.id, role: 'user', text: value.text } : null
  }

  if (value.role === 'assistant' && typeof value.query === 'string') {
    // In-flight phases (queued/running) are never persisted — a restored
    // conversation must not show a bubble stuck in "w kolejce…".
    if (value.phase === 'success') {
      const result = normalizeResult(value.result)
      return result === null
        ? null
        : {
            id: value.id,
            role: 'assistant',
            phase: 'success',
            query: value.query,
            result,
            error: null,
          }
    }
    if (value.phase === 'failure') {
      const error = typeof value.error === 'string' ? value.error : fallbackLabel
      return {
        id: value.id,
        role: 'assistant',
        phase: 'failure',
        query: value.query,
        result: null,
        error,
      }
    }
    return null
  }

  if (
    value.role === 'system' &&
    (value.kind === 'blocked' || value.kind === 'error') &&
    typeof value.text === 'string'
  ) {
    return { id: value.id, role: 'system', kind: value.kind, text: value.text }
  }

  return null
}

/**
 * Normalize a persisted (untrusted) conversation payload into a safe
 * Conversation, or null if the payload is not a recognizable conversation.
 * Pure — no IO, so it is trivially testable and the storage adapter only has
 * to own reading/writing raw text.
 */
export function normalizeConversation(raw: unknown, fallbackLabel: string): Conversation | null {
  if (!isRecord(raw) || !Array.isArray(raw.messages)) return null

  const messages: ChatMessage[] = []
  for (const entry of raw.messages) {
    const message = parseMessage(entry, fallbackLabel)
    if (message !== null) messages.push(message)
  }
  return { threadId: typeof raw.threadId === 'string' ? raw.threadId : null, messages }
}
