// Test render harness: wraps a component or hook in the same provider stack the
// app uses (AppContextProvider + QueryClientProvider) with a test context. Tests
// pass a partial AppContextValue to inject fakes; a fresh QueryClient (retry
// off) is created per render unless one is supplied.

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, renderHook, type RenderHookResult } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { AppContextProvider, type AppContextValue } from '../shared/appContext'
import { createTestContext } from './fakes'

export interface RenderOptions {
  context?: Partial<AppContextValue>
  queryClient?: QueryClient
}

function defaultClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

export function renderWithApp(ui: ReactElement, options: RenderOptions = {}) {
  const context = createTestContext(options.context)
  const client = options.queryClient ?? defaultClient()
  return render(
    <AppContextProvider value={context}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </AppContextProvider>,
  )
}

export function renderWithHook<Result>(
  callback: () => Result,
  options: RenderOptions = {},
): RenderHookResult<Result, () => Result> {
  const context = createTestContext(options.context)
  const client = options.queryClient ?? defaultClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AppContextProvider value={context}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </AppContextProvider>
  )
  return renderHook(callback, { wrapper })
}
