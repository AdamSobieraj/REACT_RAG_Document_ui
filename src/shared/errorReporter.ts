// Global error reporting: routes the browser's two "something went wrong
// outside React" signals into the Logger port, so a production build without
// a console still records them (window 'error' for uncaught exceptions and
// resource-load failures, 'unhandledrejection' for dangling promises).
//
// Meta is deliberately minimal and PII-free (the Logger contract): no stack
// traces, no DOM node contents — just the message the browser already
// surfaced and where it came from.
//
// React errors are out of scope on purpose: the QueryClient onError callback
// (AppProviders) already handles query failures, and an ErrorBoundary is a
// separate concern.

import type { Logger } from '../ports/logger'

// Replace semantics: the previously installed listener is removed before the
// new one is added, so a re-bootstrap (tests, HMR) never stacks duplicates.
let errorListener: ((event: Event) => void) | null = null
let rejectionListener: ((event: PromiseRejectionEvent) => void) | null = null

export function installGlobalErrorReporter(logger: Logger): void {
  if (errorListener !== null) window.removeEventListener('error', errorListener)
  if (rejectionListener !== null)
    window.removeEventListener('unhandledrejection', rejectionListener)

  errorListener = (event: Event) => {
    if (event instanceof ErrorEvent) {
      // An uncaught exception — the browser hands over its message and,
      // usually, the file/line where it was thrown.
      logger.error('Uncaught error', {
        message: event.message,
        file: event.filename ?? undefined,
        line: event.lineno || undefined,
        column: event.colno || undefined,
      })
    } else {
      // A resource-load failure (script/CSS) — a plain Event whose target is
      // the failing element.
      logger.error('Resource load failure', {
        target: event.target instanceof Element ? event.target.tagName : undefined,
      })
    }
  }

  rejectionListener = (event: PromiseRejectionEvent) => {
    logger.error('Unhandled promise rejection', { reason: describeReason(event.reason) })
  }

  window.addEventListener('error', errorListener)
  window.addEventListener('unhandledrejection', rejectionListener)
}

// The rejection reason may be anything; render it as a short, printable
// descriptor without dumping object contents.
function describeReason(reason: unknown): string {
  if (reason instanceof Error) return `${reason.name}: ${reason.message}`
  if (typeof reason === 'string') return reason
  return typeof reason
}
