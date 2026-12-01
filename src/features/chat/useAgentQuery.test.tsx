import { defaultScheduler, notifyManager } from '@tanstack/react-query'
import { act, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, BrokerDownError, GuardrailBlockedError } from '../../domain/errors'
import type { AssistantMessage, ChatMessage, Conversation } from '../../domain/conversation'
import type { HealthState } from '../../domain/health'
import type { QueryResult, SubmitResponse, TaskStatusResponse } from '../../schemas/api'
import { STRINGS } from '../../shared/i18n/strings'
import { loadConfig } from '../../configLoader'
import { createLocalStorageConversationStorage } from '../../adapters/storage/localStorage'
import { renderWithHook } from '../../test/context'
import { useAgentQuery } from './useAgentQuery'

// No vi.mock: the transport is injected as vi.fn()s through the AppContext, and
// the real domain error classes are thrown by the fakes so the hook's
// instanceof branches are exercised for real.
const mockSubmit = vi.fn()
const mockGetTask = vi.fn()

// The same key the app configures — the hook persists through a real
// jsdom-backed storage, and two tests assert the raw localStorage contents.
const KEY = loadConfig().storage.conversationKey

const SUBMIT_OK: SubmitResponse = {
  task_id: 't-1',
  thread_id: 'th-1',
  status: 'QUEUED',
  status_url: '/agent/tasks/t-1',
}

const RESULT: QueryResult = {
  final_answer: 'Odpowiedź na pytanie o ISO 9001.',
  audit_status: 'ok',
  confidence: 0.87,
  sources: [],
  audit_log: [],
  thread_id: 'th-1',
}

function task(
  status: TaskStatusResponse['status'],
  extra: Partial<TaskStatusResponse> = {},
): TaskStatusResponse {
  return { task_id: 't-1', status, thread_id: 'th-1', result: null, error: null, ...extra }
}

function renderAgent(health: HealthState = 'standby') {
  return renderWithHook(() => useAgentQuery(health), {
    context: {
      http: {
        submitQuery: mockSubmit,
        getTask: mockGetTask,
        getHealth: vi.fn(),
        getToolStatus: vi.fn(),
      },
      // Real jsdom-backed storage so the reload + persistence tests can read
      // the raw localStorage the hook writes through this adapter.
      storage: createLocalStorageConversationStorage(KEY, STRINGS.taskFailedFallback),
    },
  })
}

// Drain microtasks and (optionally) advance the fake timers, inside act.
async function settle(ms = 0): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms)
  })
}

function assistants(messages: ChatMessage[]): AssistantMessage[] {
  return messages.filter((message): message is AssistantMessage => message.role === 'assistant')
}

beforeEach(() => {
  vi.useFakeTimers()
  // react-query batches its subscriber notifications (the callbacks that
  // drive React re-renders) through setTimeout(cb, 0). Under fake timers
  // that timeout only fires on the *next* advanceTimersByTime — after the
  // poll result landed in the cache but before the assertions ran — so
  // React would see every poll one settle late. Flush the batches as
  // microtasks instead; they drain inside `await act(...)`. (Pattern from
  // the TanStack Query docs / notifyManager.setScheduler.)
  notifyManager.setScheduler((callback) => queueMicrotask(callback))
  window.localStorage.clear()
  mockSubmit.mockReset()
  mockGetTask.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
  notifyManager.setScheduler(defaultScheduler)
  cleanup()
})

describe('useAgentQuery', () => {
  it('submits with user_id "anonymous" and walks QUEUED → RUNNING → SUCCESS, then stops', async () => {
    mockSubmit.mockResolvedValue(SUBMIT_OK)
    mockGetTask
      .mockResolvedValueOnce(task('QUEUED'))
      .mockResolvedValueOnce(task('RUNNING'))
      .mockResolvedValueOnce(task('SUCCESS', { result: RESULT }))

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Jakie są wymagania ISO 9001?')
    })
    await settle()

    // First message of the conversation: the client generates the thread id.
    expect(mockSubmit).toHaveBeenCalledWith({
      query: 'Jakie są wymagania ISO 9001?',
      user_id: 'anonymous',
      thread_id: expect.any(String),
    })
    expect(result.current.inFlight).toBe(true)
    expect(result.current.messages[0]).toMatchObject({
      role: 'user',
      text: 'Jakie są wymagania ISO 9001?',
    })
    expect(assistants(result.current.messages)[0].phase).toBe('queued')
    // The first poll fires immediately after the 202 — then every 2 s.
    expect(mockGetTask).toHaveBeenCalledTimes(1)

    await settle(2_000)
    expect(mockGetTask).toHaveBeenCalledTimes(2)
    expect(assistants(result.current.messages)[0].phase).toBe('running')

    await settle(2_000)
    expect(mockGetTask).toHaveBeenCalledTimes(3)
    const [done] = assistants(result.current.messages)
    expect(done.phase).toBe('success')
    expect(done.result).toEqual(RESULT)
    expect(result.current.inFlight).toBe(false)
    expect(result.current.brokerDown).toBe(false)

    // Terminal state: no further polls.
    await settle(6_000)
    expect(mockGetTask).toHaveBeenCalledTimes(3)
  })

  it('renders FAILURE with the backend error text and stops polling', async () => {
    mockSubmit.mockResolvedValue(SUBMIT_OK)
    mockGetTask
      .mockResolvedValueOnce(task('RUNNING'))
      .mockResolvedValueOnce(task('FAILURE', { error: 'Błąd agenta: brak odpowiedzi.' }))

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Pytanie testowe')
    })
    await settle()
    expect(assistants(result.current.messages)[0].phase).toBe('running')

    await settle(2_000)
    const [failed] = assistants(result.current.messages)
    expect(failed.phase).toBe('failure')
    expect(failed.error).toBe('Błąd agenta: brak odpowiedzi.')
    expect(result.current.inFlight).toBe(false)

    await settle(4_000)
    expect(mockGetTask).toHaveBeenCalledTimes(2)
  })

  it('keeps the user message and shows the guardrail warning bubble on 400', async () => {
    mockSubmit.mockRejectedValue(
      new GuardrailBlockedError('Pytanie zawiera potencjalne dane osobowe.'),
    )

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Mój adres do korespondencji to X')
    })
    await settle()

    expect(result.current.messages).toHaveLength(2)
    expect(result.current.messages[0]).toMatchObject({ role: 'user' })
    expect(result.current.messages[1]).toMatchObject({
      role: 'system',
      kind: 'blocked',
      text: 'Pytanie zawiera potencjalne dane osobowe.',
    })
    expect(assistants(result.current.messages)).toHaveLength(0)
    expect(result.current.inFlight).toBe(false)
    expect(result.current.brokerDown).toBe(false)
    expect(mockGetTask).not.toHaveBeenCalled()
  })

  it('shows the broker banner (no bubble) when submit gets 503 and stays sendable', async () => {
    mockSubmit.mockRejectedValue(new BrokerDownError())

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Pytanie testowe')
    })
    await settle()

    expect(result.current.brokerDown).toBe(true)
    expect(result.current.messages).toHaveLength(1) // only the user message
    expect(assistants(result.current.messages)).toHaveLength(0)
    expect(result.current.inFlight).toBe(false)
    expect(mockGetTask).not.toHaveBeenCalled()
  })

  it('keeps the task in flight and shows the banner when polling gets 503, then recovers', async () => {
    mockSubmit.mockResolvedValue(SUBMIT_OK)
    mockGetTask
      .mockResolvedValueOnce(task('RUNNING'))
      .mockRejectedValueOnce(new BrokerDownError())
      .mockResolvedValueOnce(task('SUCCESS', { result: RESULT }))

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Pytanie testowe')
    })
    await settle()

    await settle(2_000) // broker dies mid-flight
    expect(result.current.brokerDown).toBe(true)
    expect(result.current.inFlight).toBe(true)
    expect(assistants(result.current.messages)[0].phase).toBe('running') // still pending, no crash

    await settle(2_000) // broker recovers → SUCCESS
    const [done] = assistants(result.current.messages)
    expect(done.phase).toBe('success')
    expect(result.current.brokerDown).toBe(false)
    expect(result.current.inFlight).toBe(false)
  })

  it('treats an ApiError (500) while polling as a terminal FAILURE without retrying', async () => {
    mockSubmit.mockResolvedValue(SUBMIT_OK)
    mockGetTask.mockRejectedValueOnce(new ApiError('malformed stored result', 500))

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Pytanie testowe')
    })
    await settle()

    const [failed] = assistants(result.current.messages)
    expect(failed.phase).toBe('failure')
    expect(result.current.inFlight).toBe(false)

    await settle(4_000)
    expect(mockGetTask).toHaveBeenCalledTimes(1)
  })

  it('allows exactly one in-flight task — a second send in the same tick is ignored', async () => {
    mockSubmit.mockImplementation(() => new Promise<never>(() => {})) // never settles

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Pierwsze pytanie')
      result.current.send('Drugie pytanie')
    })

    expect(mockSubmit).toHaveBeenCalledTimes(1)
    expect(result.current.inFlight).toBe(true)
  })

  it('does not submit queries shorter than the backend minimum', async () => {
    const { result } = renderAgent()

    await act(async () => {
      result.current.send('ab')
    })
    await settle()

    expect(mockSubmit).not.toHaveBeenCalled()
    expect(result.current.messages).toHaveLength(0)
  })

  it('reuses the server-returned thread_id for subsequent turns', async () => {
    mockSubmit.mockResolvedValue(SUBMIT_OK)
    mockGetTask.mockResolvedValue(task('SUCCESS', { result: RESULT }))

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Pierwsze pytanie')
    })
    await settle()
    // First send: the client generated a thread id…
    expect(mockSubmit.mock.calls[0][0].thread_id).toEqual(expect.any(String))

    await act(async () => {
      result.current.send('Drugie pytanie')
    })
    await settle()
    // …and the second send reuses the server's canonical value, not a fresh uuid.
    expect(mockSubmit.mock.calls[1][0]).toMatchObject({
      query: 'Drugie pytanie',
      user_id: 'anonymous',
      thread_id: SUBMIT_OK.thread_id,
    })
  })

  it('resends the failed query in the same thread via retry', async () => {
    // A retry is a *new* task — the server answers with a fresh task id.
    const SUBMIT_RETRY: SubmitResponse = {
      ...SUBMIT_OK,
      task_id: 't-2',
      status_url: '/agent/tasks/t-2',
    }
    mockSubmit.mockResolvedValueOnce(SUBMIT_OK).mockResolvedValueOnce(SUBMIT_RETRY)
    mockGetTask
      .mockResolvedValueOnce(task('FAILURE', { error: 'Błąd agenta.' }))
      .mockResolvedValueOnce(task('QUEUED', { task_id: 't-2' }))
      .mockResolvedValueOnce(task('SUCCESS', { task_id: 't-2', result: RESULT }))

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Pytanie testowe')
    })
    await settle()
    const [failed] = assistants(result.current.messages)
    expect(failed.phase).toBe('failure')

    await act(async () => {
      result.current.retry(failed)
    })
    await settle()
    // The failed bubble is replaced by a fresh attempt: same query, same thread.
    expect(mockSubmit).toHaveBeenCalledTimes(2)
    expect(mockSubmit.mock.calls[1][0]).toMatchObject({
      query: 'Pytanie testowe',
      user_id: 'anonymous',
      thread_id: SUBMIT_OK.thread_id,
    })
    expect(result.current.messages).toHaveLength(2)
    const [pending] = assistants(result.current.messages)
    expect(pending.phase).toBe('queued')
    expect(pending.id).toBe(failed.id)

    await settle(2_000)
    const [done] = assistants(result.current.messages)
    expect(done.phase).toBe('success')
    expect(done.result).toEqual(RESULT)
    expect(result.current.inFlight).toBe(false)

    // Retry only acts on failures — a successful answer is ignored.
    await act(async () => {
      result.current.retry(done)
    })
    expect(mockSubmit).toHaveBeenCalledTimes(2)
  })

  it('starts a fresh thread after "nowa rozmowa" reset', async () => {
    mockSubmit.mockResolvedValue(SUBMIT_OK)
    mockGetTask.mockResolvedValue(task('SUCCESS', { result: RESULT }))

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Pierwsze pytanie')
    })
    await settle()
    expect(result.current.messages).toHaveLength(2)

    await act(async () => {
      result.current.reset()
    })
    expect(result.current.messages).toHaveLength(0)
    expect(result.current.inFlight).toBe(false)

    await act(async () => {
      result.current.send('Drugie pytanie')
    })
    await settle()
    // A new conversation gets a new thread, not the previous server one.
    const second = mockSubmit.mock.calls[1][0]
    expect(second.thread_id).toEqual(expect.any(String))
    expect(second.thread_id).not.toBe(SUBMIT_OK.thread_id)
  })

  it('clears the broker banner on reset', async () => {
    mockSubmit.mockRejectedValue(new BrokerDownError())

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Pytanie testowe')
    })
    await settle()
    expect(result.current.brokerDown).toBe(true)

    await act(async () => {
      result.current.reset()
    })
    expect(result.current.brokerDown).toBe(false)
    expect(result.current.messages).toHaveLength(0)
    expect(result.current.inFlight).toBe(false)
  })

  it('restores the conversation and continues the stored thread after a reload', async () => {
    const restored: ChatMessage[] = [
      { id: 'm-1', role: 'user', text: 'Pytanie przed przeładowaniem' },
      {
        id: 'm-2',
        role: 'assistant',
        phase: 'success',
        query: 'Pytanie przed przeładowaniem',
        result: RESULT,
        error: null,
      },
    ]
    window.localStorage.setItem(KEY, JSON.stringify({ threadId: 'th-9', messages: restored }))

    mockSubmit.mockResolvedValue(SUBMIT_OK)
    mockGetTask.mockResolvedValue(task('SUCCESS', { result: RESULT }))

    const { result } = renderAgent()
    expect(result.current.messages).toEqual(restored)

    // A new message after reload continues the stored (server-canonical) thread.
    await act(async () => {
      result.current.send('Kolejne pytanie')
    })
    await settle()
    expect(mockSubmit.mock.calls[0][0]).toMatchObject({
      query: 'Kolejne pytanie',
      thread_id: 'th-9',
    })
  })

  it('persists messages and the canonical thread_id to localStorage', async () => {
    mockSubmit.mockResolvedValue(SUBMIT_OK)
    mockGetTask.mockResolvedValue(task('SUCCESS', { result: RESULT }))

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Pytanie testowe')
    })
    await settle()

    const raw = window.localStorage.getItem(KEY) ?? ''
    expect(raw).not.toBe('')
    const stored = JSON.parse(raw) as Conversation
    expect(stored.threadId).toBe(SUBMIT_OK.thread_id)
    expect(stored.messages).toHaveLength(2)
  })

  it('folds the task into a retryable failure when the broker stays down while polling', async () => {
    mockSubmit.mockResolvedValue(SUBMIT_OK)
    mockGetTask.mockRejectedValue(new BrokerDownError()) // every poll: 503

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Pytanie testowe')
    })
    await settle()

    // The first failed polls keep the task in flight (the broker may flap)…
    expect(result.current.inFlight).toBe(true)
    expect(result.current.brokerDown).toBe(true)

    // …but a broker that stays down must not trap the user in "analizuję…":
    // after the limit of consecutive 503s the pending bubble becomes a failure.
    for (let i = 0; i < 4; i += 1) {
      await settle(2_000)
    }

    const [failed] = assistants(result.current.messages)
    expect(failed.phase).toBe('failure')
    expect(failed.error).toBe(STRINGS.taskBrokerDown)
    expect(result.current.inFlight).toBe(false)
    expect(result.current.brokerDown).toBe(false)
  })

  it('masks the broker banner once the health check reports the broker back', async () => {
    mockSubmit.mockRejectedValue(new BrokerDownError())
    const health = { current: 'standby' as HealthState }

    const { result, rerender } = renderWithHook(() => useAgentQuery(health.current), {
      context: {
        http: {
          submitQuery: mockSubmit,
          getTask: mockGetTask,
          getHealth: vi.fn(),
          getToolStatus: vi.fn(),
        },
        storage: createLocalStorageConversationStorage(KEY, STRINGS.taskFailedFallback),
      },
    })

    await act(async () => {
      result.current.send('Pytanie testowe')
    })
    await settle()
    expect(result.current.brokerDown).toBe(true) // standby: the 503 is advisory

    health.current = 'ok'
    rerender()
    // "ok" means the 503 must have flapped — the banner is masked and nothing
    // is stuck in flight (the composer was never locked, so resending works).
    expect(result.current.brokerDown).toBe(false)
    expect(result.current.inFlight).toBe(false)
  })

  it('adopts the conversation another tab wrote to the shared storage', async () => {
    const { result } = renderAgent()

    const foreign: Conversation = {
      threadId: 'th-2',
      messages: [{ id: 'm-x', role: 'user', text: 'Z innego okna' }],
    }
    // The "storage" event is what the browser delivers to *other* tabs when a
    // sibling tab writes the key.
    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: KEY, newValue: JSON.stringify(foreign) }),
      )
    })

    expect(result.current.messages).toEqual(foreign.messages)
  })

  it('ignores foreign storage writes while a task is in flight', async () => {
    mockSubmit.mockImplementation(() => new Promise<never>(() => {})) // never settles

    const { result } = renderAgent()

    await act(async () => {
      result.current.send('Pytanie testowe')
    })
    expect(result.current.inFlight).toBe(true)

    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: KEY,
          newValue: JSON.stringify({ threadId: 'th-x', messages: [] }),
        }),
      )
    })

    // The in-flight tab owns its transcript — the foreign write is dropped.
    expect(result.current.messages).toHaveLength(1)
  })
})
