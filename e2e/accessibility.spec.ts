// Accessibility: axe-core on the real pages in the two states that matter
// — the empty app and a rendered conversation. Violations fail the suite.

import AxeBuilder from '@axe-core/playwright'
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

async function stubBackend(page: Page): Promise<void> {
  await page.route('**/agent/health', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(HEALTH) }),
  )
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
  let polls = 0
  await page.route('**/agent/tasks/t-1', (route) => {
    const done = polls >= 1
    polls += 1
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        done
          ? { task_id: 't-1', status: 'SUCCESS', result: RESULT, error: null }
          : { task_id: 't-1', status: 'RUNNING', result: null, error: null },
      ),
    })
  })
}

function analyze(page: Page) {
  return new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
}

test('the empty app has no accessibility violations', async ({ page }) => {
  await page.route('**/agent/health', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(HEALTH) }),
  )

  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('ok')

  const results = await analyze(page)
  expect(results.violations).toEqual([])
})

test('a rendered conversation has no accessibility violations', async ({ page }) => {
  await stubBackend(page)

  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('ok')

  const textbox = page.getByRole('textbox', {
    name: 'Zadaj pytanie o standard ISO, proces lub produkt.',
  })
  await textbox.fill('Jakie są wymagania ISO 9001?')
  await textbox.press('Enter')

  await expect(page.getByRole('heading', { name: 'Zakres' })).toBeVisible()
  // Expand the collapsed sources panel so axe also audits the links inside.
  await page.locator('summary', { hasText: '1 źródło' }).click()
  await expect(page.getByRole('link', { name: 'ISO 9001:2015' })).toBeVisible()

  const results = await analyze(page)
  expect(results.violations).toEqual([])
})
