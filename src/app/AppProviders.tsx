import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { AppContextProvider, type AppContextValue } from '../shared/appContext'

// The single provider stack the whole app shares: the typed port context from
// the composition root, wrapped around one QueryClient. main.tsx owns the
// client's lifetime (module scope) and hands it in.
export default function AppProviders({
  context,
  queryClient,
  children,
}: {
  context: AppContextValue
  queryClient: QueryClient
  children: ReactNode
}) {
  return (
    <AppContextProvider value={context}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </AppContextProvider>
  )
}
