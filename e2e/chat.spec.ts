// Browser e2e: the production build in real Chromium, backend stubbed at
// the HTTP boundary (page.route) — the same boundary nginx proxies.
//
// These scenarios mirror the MSW integration suite but exercise what the
// unit/integration layers cannot: a real browser, real rendering, real
// localStorage, real keyboard input.

import { expect, test, type Page } from '@playwright/test'

const HEALTH = {
  status: 'ok',
  workers: 2,
  connected: ['rag_default', 'rag_iso20022'],
  startup_errors: [],
}

const RESULT = {
  final_answer: '## Zakres\n\nZakres obejmuje **zarządzanie jakością**.',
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

const COMPOSER_NAME = 'Zadaj pytanie o standard ISO, proces lub produkt.'
const RETRY_NAME = 'Wyślij ponownie'

async function stubHealth(page: Page): Promise<void> {
  await page.route('**/agent/health', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(HEALTH),
    }),
  )
}

// A task that plays back `frames` in order — one per poll — and stays on
// the last frame afterwards, modeling QUEUED → RUNNING → terminal.
function stubTask(page: Page, taskId: string, frames: Array<Record<string, unknown>>): void {
  let polls = 0
  void page.route(`**/agent/tasks/${taskId}`, (route) => {
    const frame = frames[Math.min(polls, frames.length - 1)]
    polls += 1
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        task_id: taskId,
        status: 'RUNNING',
        result: null,
        error: null,
        ...frame,
      }),
    })
  })
}

async function ask(page: Page, question: string): Promise<void> {
  const textbox = page.getByRole('textbox', { name: COMPOSER_NAME })
  await textbox.fill(question)
  await textbox.press('Enter')
}

test('asks a question, renders the answer, persists the thread', async ({ page }) => {
  await stubHealth(page)
  await page.route('**/agent/query', (route) =>
    route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({
        task_id: 't-1',
        thread_id: 'th-1',
        status: 'QUEUED',
        status_url: '/agent/tasks/t-1',
      }),
    }),
  )
  stubTask(page, 't-1', [{ status: 'RUNNING' }, { status: 'SUCCESS', result: RESULT }])

  await page.goto('/')
  // The advisory health check resolved — the pill left standby.
  await expect(page.getByRole('status')).toContainText('ok')

  await ask(page, 'Jakie są wymagania ISO 9001?')

  // The answer renders after one production poll cycle (~2 s).
  await expect(page.getByRole('heading', { name: 'Zakres' })).toBeVisible()
  // Sources sit inside a collapsed <details> — expand it, then check the link.
  // (Chromium exposes <summary> as a "group" role, so target the element.)
  const sources = page.locator('summary', { hasText: '1 źródło' })
  await expect(sources).toBeVisible()
  await sources.click()
  await expect(page.getByRole('link', { name: 'ISO 9001:2015' })).toBeVisible()

  // The conversation persisted to real browser localStorage.
  const raw = await page.evaluate(() => localStorage.getItem('iso-insight.conversation.v1'))
  expect(raw).not.toBeNull()
  const stored = JSON.parse(raw as string) as { threadId: string; messages: unknown[] }
  expect(stored.threadId).toBe('th-1')
  expect(stored.messages).toHaveLength(2)
})

test('renders a guardrail block verbatim and never polls a task', async ({ page }) => {
  await stubHealth(page)
  let taskRequests = 0
  await page.route('**/agent/tasks/**', (route) => {
    taskRequests += 1
    return route.abort()
  })
  await page.route('**/agent/query', (route) =>
    route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({ detail: 'Pytanie zawiera potencjalne dane osobowe.' }),
    }),
  )

  await page.goto('/')
  await ask(page, 'Wyślij CV Jana Kowalskiego')

  await expect(page.getByText('Pytanie zawiera potencjalne dane osobowe.')).toBeVisible()
  // No task exists — the composer unlocks immediately, and no polling may
  // ever start. Wait past one full production poll cycle to prove absence.
  await expect(page.getByRole('textbox', { name: COMPOSER_NAME })).toBeEnabled()
  await page.waitForTimeout(2_500)
  expect(taskRequests).toBe(0)
})

test('shows a failed analysis with retry; a successful retry replaces it', async ({ page }) => {
  await stubHealth(page)
  let submits = 0
  await page.route('**/agent/query', (route) => {
    submits += 1
    const taskId = `t-${submits}`
    return route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({
        task_id: taskId,
        thread_id: 'th-1',
        status: 'QUEUED',
        status_url: `/agent/tasks/${taskId}`,
      }),
    })
  })
  stubTask(page, 't-1', [
    { status: 'RUNNING' },
    { status: 'FAILURE', error: 'Wewnętrzny błąd analizy.' },
  ])
  stubTask(page, 't-2', [{ status: 'SUCCESS', result: RESULT }])

  await page.goto('/')
  await ask(page, 'Jakie są wymagania ISO 9001?')

  const retry = page.getByRole('button', { name: RETRY_NAME })
  await expect(retry).toBeVisible()
  await retry.click()

  await expect(page.getByRole('heading', { name: 'Zakres' })).toBeVisible()
  expect(submits).toBe(2)
  // The failed bubble was replaced by the answer.
  await expect(page.getByText('Wewnętrzny błąd analizy.')).toHaveCount(0)
})
