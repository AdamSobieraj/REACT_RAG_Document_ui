import { QueryClient } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App'
import AppProviders from './app/AppProviders'
import { bootstrap } from './bootstrap'
import { installGlobalErrorReporter } from './shared/errorReporter'

const queryClient = new QueryClient()
const context = bootstrap()

// Record uncaught exceptions and unhandled rejections through the Logger
// port before the first render — so failures during bootstrap itself are
// not lost.
installGlobalErrorReporter(context.logger)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders context={context} queryClient={queryClient}>
      <App />
    </AppProviders>
  </StrictMode>,
)
