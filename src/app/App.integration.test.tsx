// Integration suite: the real app, the real wiring.
//
// The unit tests fake every port; here <App /> is mounted exactly the way
// main.tsx does it — real bootstrap() (real fetch adapter, real localStorage
// storage, real config) under StrictMode — and talks to an MSW-simulated
// backend at the HTTP boundary. Every response crosses the real zod schemas
// and the real status→error mapping; the full submit → poll → render →
// persist path runs, plus the guardrail, failure/retry and broker-down flows.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { http, HttpResponse, type HttpHandler } from 'msw'
import { setupServer } from 'msw/node'
import { afterEach, afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { bootstrap } from '../bootstrap'
import { config } from '../config'
import type { Conversation } from '../domain/conversation'
import type { QueryResult } from '../schemas/api'
import { STRINGS } from '../shared/i18n/strings'
import App from './App'
import AppProviders from './AppProviders'

// The adapter fetches relative URLs — in the browser the page origin resolves
// them, but Node's fetch (what vitest's jsdom environment provides) has no
// origin. Anchor them to a fake origin and delegate to the fetch as it exists
// after server.listen(): whatever MSW installed is intercepted by definition.
const ORIGIN = 'http://localhost:5173'

// The simulated backend: one server, a default handler for the advisory
// health endpoint (both useHealth and useToolStatus poll it), and per-test
// handlers for the query/task routes. onUnhandledFrame: 'error' turns any
// request the app makes that we did not model into a test failure — e.g. it
// proves a blocked query never starts polling.
const server = setupServer(
  http.get('*/agent/health', () =>
    HttpResponse.json({
      status: 'ok',
      workers: 2,
      connected: ['rag_default', 'rag_iso20022'],
      startup_errors: [],
    }),
  ),
)

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
  const interceptedFetch = globalThis.fetch.bind(globalThis)
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    interceptedFetch(new URL(String(input), ORIGIN), init),
  )
})
// vitest runs without globals, so testing-library's auto-cleanup never runs —
// clean up explicitly or the previous test's <App> stays mounted and its
// id="question" label collides with the next one, doubling the accessible
// name of the composer's textbox.
afterEach(() => {
  cleanup()
  server.resetHandlers()
  localStorage.clear()
})
afterAll(() => server.close())

const RESULT: QueryResult = {
  final_answer: ['## Zakres', '', 'Zakres obejmuje **zarządzanie jakością**.'].join('\n'),
  audit_status: 'ok',
  confidence: 0.87,
  sources: [
    {
      source_id: 's-1',
      title: 'ISO 9001:2015',
      url: 'https://iso.example.com/9001',
      section: '4 Zakres',
      quote: null,
      score: 0.9,
    },
  ],
  audit_log: [{ step: 'plan', status: 'done' }],
  thread_id: 'th-1',
}

// A task that plays back `frames` in order — one per poll — and stays on the
// last frame afterwards, modeling QUEUED → RUNNING → terminal.
function task(taskId: string, frames: Array<Record<string, unknown>>): HttpHandler {
  let polls = 0
  return http.get(`*/agent/tasks/${taskId}`, () => {
    const frame = frames[Math.min(polls, frames.length - 1)]
    polls += 1
    return HttpResponse.json({
      task_id: taskId,
      status: 'RUNNING',
      result: null,
      error: null,
      ...frame,
    })
  })
}

// Exactly what main.tsx mounts: the real bootstrap() wiring plus one
// QueryClient, under StrictMode.
function renderApp() {
  return render(
    <StrictMode>
      <AppProviders context={bootstrap()} queryClient={new QueryClient()}>
        <App />
      </AppProviders>
    </StrictMode>,
  )
}

// The real jsdom localStorage is the persistence layer — read it back raw.
function storedConversation(): Conversation {
  const raw = localStorage.getItem(config.storage.conversationKey)
  if (raw === null) throw new Error('the conversation was not persisted')
  return JSON.parse(raw) as Conversation
}

function ask(question: string): void {
  const textarea = screen.getByRole('textbox', { name: STRINGS.composerPlaceholder })
  fireEvent.change(textarea, { target: { value: question } })
  fireEvent.keyDown(textarea, { key: 'Enter' })
}

describe('App integration (real wiring, MSW backend)', () => {
  it('runs a question end to end: submit, poll, render the answer, persist the thread', async () => {
    let submitted: { query: string; user_id: string; thread_id: string } | undefined
    server.use(
      http.post('*/agent/query', async ({ request }) => {
        submitted = (await request.json()) as { query: string; user_id: string; thread_id: string }
        return HttpResponse.json(
          {
            task_id: 't-1',
            thread_id: 'th-1',
            status: 'QUEUED',
            status_url: '/agent/tasks/t-1',
          },
          { status: 202 },
        )
      }),
      task('t-1', [{ status: 'RUNNING' }, { status: 'SUCCESS', result: RESULT }]),
    )

    renderApp()

    // The advisory health check resolved — the pill left standby. Scoped to
    // role=status: the audit badge of the (not yet rendered) answer would
    // also read "ok".
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(STRINGS.healthOk))

    ask('Jakie są wymagania ISO 9001?')

    // The user bubble appears immediately; the first poll shows the running phase.
    expect(screen.getByText('Jakie są wymagania ISO 9001?')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(STRINGS.analyzing)).toBeInTheDocument())

    // After one production poll cycle (~2 s) the answer renders.
    await waitFor(
      () => expect(screen.getByRole('heading', { name: 'Zakres' })).toBeInTheDocument(),
      { timeout: 5000 },
    )
    expect(screen.getByText(STRINGS.confidence(0.87))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ISO 9001:2015' })).toHaveAttribute(
      'href',
      'https://iso.example.com/9001',
    )

    // The request carried the configured anonymous user and a fresh thread id.
    expect(submitted?.query).toBe('Jakie są wymagania ISO 9001?')
    expect(submitted?.user_id).toBe('anonymous')
    expect(submitted?.thread_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    )

    // The thread persisted to the real jsdom localStorage under the app's key.
    const stored = storedConversation()
    expect(stored.threadId).toBe('th-1')
    expect(stored.messages).toHaveLength(2)
    expect(stored.messages[1]).toEqual(
      expect.objectContaining({ role: 'assistant', phase: 'success' }),
    )

    // The composer unlocked for the next question.
    expect(screen.getByRole('textbox', { name: STRINGS.composerPlaceholder })).toBeEnabled()
  }, 10_000)

  it('renders a guardrail block verbatim and never starts polling', async () => {
    server.use(
      http.post('*/agent/query', () =>
        HttpResponse.json({ detail: 'Pytanie zawiera potencjalne dane osobowe.' }, { status: 400 }),
      ),
    )

    renderApp()
    ask('Wyślij CV Jana Kowalskiego')

    const blocked = await screen.findByText('Pytanie zawiera potencjalne dane osobowe.')
    expect(blocked.closest('li')).toHaveClass('bg-amber-50')
    // No task exists — a polling request would have hit an unhandled route
    // and the msw server would have errored the test.
    expect(screen.queryByText(STRINGS.analyzing)).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: STRINGS.composerPlaceholder })).toBeEnabled()

    const stored = storedConversation()
    expect(stored.threadId).toBeNull()
    expect(stored.messages).toEqual(
      expect.arrayContaining([expect.objectContaining({ role: 'system', kind: 'blocked' })]),
    )
  }, 10_000)

  it('renders a failed task with retry, and a successful retry replaces the failure', async () => {
    let submits = 0
    server.use(
      http.post('*/agent/query', () => {
        submits += 1
        const taskId = `t-${submits}`
        return HttpResponse.json(
          {
            task_id: taskId,
            thread_id: 'th-1',
            status: 'QUEUED',
            status_url: `/agent/tasks/${taskId}`,
          },
          { status: 202 },
        )
      }),
      task('t-1', [
        { status: 'RUNNING' },
        { status: 'FAILURE', error: 'Wewnętrzny błąd analizy.' },
      ]),
      task('t-2', [{ status: 'SUCCESS', result: RESULT }]),
    )

    renderApp()
    ask('Jakie są wymagania ISO 9001?')

    await waitFor(() => expect(screen.getByText('Wewnętrzny błąd analizy.')).toBeInTheDocument(), {
      timeout: 5000,
    })
    expect(screen.getByRole('button', { name: STRINGS.retry })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: STRINGS.retry }))

    await waitFor(
      () => expect(screen.getByRole('heading', { name: 'Zakres' })).toBeInTheDocument(),
      { timeout: 5000 },
    )
    expect(submits).toBe(2)
    // The failed bubble was removed from the history — the success took its place.
    expect(screen.queryByText('Wewnętrzny błąd analizy.')).not.toBeInTheDocument()
  }, 10_000)

  it('shows the advisory banner when the broker is down (503) and keeps the composer usable', async () => {
    server.use(
      http.post('*/agent/query', () =>
        HttpResponse.json({ detail: 'broker down' }, { status: 503 }),
      ),
      // The health endpoint reports the outage too (503 → "degraded"): without
      // this the default "ok" handler would mask the banner.
      http.get('*/agent/health', () => HttpResponse.json({ status: 'degraded' }, { status: 503 })),
    )

    renderApp()
    ask('ISO 22001')

    await waitFor(() => expect(screen.getByText(STRINGS.brokerDownBanner)).toBeInTheDocument())
    expect(screen.getByRole('textbox', { name: STRINGS.composerPlaceholder })).toBeEnabled()
  }, 10_000)

  it('reuses the backend-assigned thread id on follow-up questions', async () => {
    let submits = 0
    let followUpThreadId: string | undefined
    server.use(
      http.post('*/agent/query', async ({ request }) => {
        submits += 1
        const body = (await request.json()) as { thread_id?: string }
        if (submits === 2) followUpThreadId = body.thread_id
        const taskId = `t-${submits}`
        return HttpResponse.json(
          {
            task_id: taskId,
            thread_id: 'th-1',
            status: 'QUEUED',
            status_url: `/agent/tasks/${taskId}`,
          },
          { status: 202 },
        )
      }),
      task('t-1', [{ status: 'SUCCESS', result: RESULT }]),
      task('t-2', [
        {
          status: 'SUCCESS',
          result: { ...RESULT, final_answer: '## Definicje' },
        },
      ]),
    )

    renderApp()
    ask('Co to jest ISO 9001?')
    await waitFor(
      () => expect(screen.getByRole('heading', { name: 'Zakres' })).toBeInTheDocument(),
      { timeout: 5000 },
    )

    ask('Podaj definicję systemu')
    await waitFor(
      () => expect(screen.getByRole('heading', { name: 'Definicje' })).toBeInTheDocument(),
      { timeout: 5000 },
    )

    // The follow-up went to the same conversation thread the backend assigned.
    expect(followUpThreadId).toBe('th-1')
  }, 10_000)
})
