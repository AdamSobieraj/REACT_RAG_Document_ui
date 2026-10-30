import { createContext, useContext, type ReactNode } from 'react'
import type { AgentHttp } from '../ports/http'
import type { ConversationStorage } from '../ports/storage'
import type { ConfigReader } from '../ports/config'
import type { Logger } from '../ports/logger'

// The dependency container: every port plus config, injected once at the
// composition root and read through the narrow hooks below. Components and
// hooks never import an adapter — only a port — so swapping an implementation
// is a one-line change in bootstrap, never a feature edit.
export interface AppContextValue {
  http: AgentHttp
  storage: ConversationStorage
  config: ConfigReader
  logger: Logger
}

const AppContext = createContext<AppContextValue | null>(null)

function useAppContextValue(): AppContextValue {
  const value = useContext(AppContext)
  if (value === null) {
    // Fail loudly rather than render half-wired: the only correct producer is
    // <AppProviders> (via bootstrap) or the test harness.
    throw new Error('AppContext is missing — render <AppProviders> above this component.')
  }
  return value
}

export function useHttp(): AgentHttp {
  return useAppContextValue().http
}

export function useStorage(): ConversationStorage {
  return useAppContextValue().storage
}

export function useConfig(): ConfigReader {
  return useAppContextValue().config
}

export function useLogger(): Logger {
  return useAppContextValue().logger
}

export function AppContextProvider({
  value,
  children,
}: {
  value: AppContextValue
  children: ReactNode
}) {
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
