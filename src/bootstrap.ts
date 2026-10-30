import { createAgentHttp } from './adapters/http/agentHttp'
import { createConsoleLogger } from './adapters/logger/consoleLogger'
import { createLocalStorageConversationStorage } from './adapters/storage/localStorage'
import { config } from './config'
import { STRINGS } from './shared/i18n/strings'
import type { AppContextValue } from './shared/appContext'

// The composition root — the ONLY place that binds a port to a concrete adapter.
// config → adapters → AppContextValue; <AppProviders> (and the test harness)
// consume the result. Swapping an implementation is a one-line edit here, never
// a feature or component change.
export function bootstrap(): AppContextValue {
  return {
    http: createAgentHttp(),
    storage: createLocalStorageConversationStorage(
      config.storage.conversationKey,
      STRINGS.taskFailedFallback,
    ),
    config,
    logger: createConsoleLogger(import.meta.env.MODE),
  }
}
