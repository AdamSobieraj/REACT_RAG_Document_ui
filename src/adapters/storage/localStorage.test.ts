import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatMessage } from '../../domain/conversation'
import type { ConversationStorage } from '../../ports/storage'
import { STRINGS } from '../../shared/i18n/strings'
import { createLocalStorageConversationStorage } from './localStorage'

const KEY = 'iso-insight.conversation.v1'
const FALLBACK = STRINGS.taskFailedFallback

const USER: ChatMessage = { id: 'm-1', role: 'user', text: 'Pytanie' }
const ANSWER: ChatMessage = {
  id: 'm-2',
  role: 'assistant',
  phase: 'success',
  query: 'Pytanie',
  result: {
    final_answer: 'Odpowiedź',
    audit_status: 'ok',
    confidence: 0.9,
    sources: [],
    audit_log: [],
    thread_id: 'th-1',
  },
  error: null,
}
const FAILED: ChatMessage = {
  id: 'm-3',
  role: 'assistant',
  phase: 'failure',
  query: 'Pytanie',
  result: null,
  error: 'Błąd agenta.',
}
const SYSTEM: ChatMessage = { id: 'm-4', role: 'system', kind: 'blocked', text: 'Zablokowane.' }

let storage: ConversationStorage

beforeEach(() => {
  window.localStorage.clear()
  storage = createLocalStorageConversationStorage(KEY, FALLBACK)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('createLocalStorageConversationStorage', () => {
  it('round-trips a full conversation', () => {
    storage.save({ threadId: 'th-1', messages: [USER, ANSWER, FAILED, SYSTEM] })
    expect(storage.load()).toEqual({ threadId: 'th-1', messages: [USER, ANSWER, FAILED, SYSTEM] })
  })

  it('returns null when nothing is stored', () => {
    expect(storage.load()).toBeNull()
  })

  it('returns null for corrupt JSON', () => {
    window.localStorage.setItem(KEY, '{not json')
    expect(storage.load()).toBeNull()
  })

  it('returns null when getItem throws (blocked storage)', () => {
    vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(storage.load()).toBeNull()
  })

  it('swallows setItem failures (quota / private mode) — the chat keeps working in memory', () => {
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    expect(() => storage.save({ threadId: 'th-1', messages: [USER] })).not.toThrow()
  })
})
