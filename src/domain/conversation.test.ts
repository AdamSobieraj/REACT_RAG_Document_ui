import { describe, expect, it } from 'vitest'
import type { ChatMessage } from './conversation'
import { normalizeConversation } from './conversation'

// The fallback label is a plain literal (not STRINGS) so the domain zone stays
// dependency-free and the test proves the label is threaded through, rather
// than assuming it equals a particular UI string.
const FALLBACK = 'Test fallback label'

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

describe('normalizeConversation', () => {
  it('returns null for non-conversation payloads', () => {
    for (const payload of [42, 'tekst', [1, 2], null, true] as const) {
      expect(normalizeConversation(payload, FALLBACK)).toBeNull()
    }
  })

  it('drops invalid messages and keeps the valid ones', () => {
    const raw = {
      threadId: 'th-1',
      messages: [
        USER,
        { id: 'x', role: 'alien', text: '?' }, // unknown role
        { id: 'x', role: 'user' }, // user message without text
        { id: 'x', role: 'assistant', phase: 'queued', query: 'q', result: null, error: null }, // in-flight phase
        { id: 'x', role: 'assistant', phase: 'success', query: 'q', result: null, error: null }, // success without result
        { id: 7, role: 'user', text: 'id must be a string' }, // non-string id
        ANSWER,
      ],
    }
    expect(normalizeConversation(raw, FALLBACK)).toEqual({
      threadId: 'th-1',
      messages: [USER, ANSWER],
    })
  })

  it('normalizes a corrupted assistant result to safe defaults', () => {
    const raw = {
      threadId: 'th-1',
      messages: [
        {
          id: 'm-2',
          role: 'assistant',
          phase: 'success',
          query: 'Pytanie',
          result: { final_answer: 'Odpowiedź', confidence: 'high' }, // wrong types
          error: null,
        },
        {
          id: 'm-3',
          role: 'assistant',
          phase: 'failure',
          query: 'Pytanie',
          result: null,
          error: null,
        },
      ],
    }

    expect(normalizeConversation(raw, FALLBACK)).toEqual({
      threadId: 'th-1',
      messages: [
        {
          id: 'm-2',
          role: 'assistant',
          phase: 'success',
          query: 'Pytanie',
          result: {
            final_answer: 'Odpowiedź',
            audit_status: 'ok',
            confidence: 0,
            sources: [],
            audit_log: [],
            thread_id: '',
          },
          error: null,
        },
        {
          id: 'm-3',
          role: 'assistant',
          phase: 'failure',
          query: 'Pytanie',
          result: null,
          error: FALLBACK,
        },
      ],
    })
  })

  it('drops non-record entries from sources and audit_log (devtools edits)', () => {
    const raw = {
      threadId: 'th-1',
      messages: [
        {
          id: 'm-2',
          role: 'assistant',
          phase: 'success',
          query: 'Pytanie',
          result: {
            final_answer: 'Odpowiedź',
            sources: [null, 'tekst', 42, { source_id: 's-1', title: 'Źródło' }],
            audit_log: ['błąd', 7, { step: 'plan', status: 'done' }],
          },
          error: null,
        },
      ],
    }

    expect(normalizeConversation(raw, FALLBACK)).toEqual({
      threadId: 'th-1',
      messages: [
        {
          id: 'm-2',
          role: 'assistant',
          phase: 'success',
          query: 'Pytanie',
          result: {
            final_answer: 'Odpowiedź',
            audit_status: 'ok',
            confidence: 0,
            sources: [{ source_id: 's-1', title: 'Źródło' }],
            audit_log: [{ step: 'plan', status: 'done' }],
            thread_id: '',
          },
          error: null,
        },
      ],
    })
  })

  it('keeps threadId null when the stored value is not a string', () => {
    expect(normalizeConversation({ threadId: 42, messages: [USER] }, FALLBACK)).toEqual({
      threadId: null,
      messages: [USER],
    })
  })

  it('round-trips a full valid conversation losslessly', () => {
    const conversation = { threadId: 'th-1', messages: [USER, ANSWER, FAILED, SYSTEM] }
    expect(normalizeConversation(JSON.parse(JSON.stringify(conversation)), FALLBACK)).toEqual(
      conversation,
    )
  })
})
