import { QueryClient } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App'
import AppProviders from './app/AppProviders'
import { bootstrap } from './bootstrap'

const queryClient = new QueryClient()
const context = bootstrap()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders context={context} queryClient={queryClient}>
      <App />
    </AppProviders>
  </StrictMode>,
)
