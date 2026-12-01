import { describe, expect, it, vi } from 'vitest'
import type { Logger } from '../ports/logger'
import { installGlobalErrorReporter } from './errorReporter'

function makeLogger(): Logger {
  return {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }
}

describe('installGlobalErrorReporter', () => {
  it('logs uncaught window errors with the location the browser reports', () => {
    const logger = makeLogger()
    installGlobalErrorReporter(logger)

    window.dispatchEvent(
      new ErrorEvent('error', { message: 'boom', filename: 'app.js', lineno: 12, colno: 34 }),
    )

    expect(logger.error).toHaveBeenCalledTimes(1)
    expect(logger.error).toHaveBeenCalledWith('Uncaught error', {
      message: 'boom',
      file: 'app.js',
      line: 12,
      column: 34,
    })
  })

  it('logs resource-load failures by the failing element, without a message', () => {
    const logger = makeLogger()
    installGlobalErrorReporter(logger)

    // A real resource error is a plain (non-Error) event that bubbles to
    // window with the failing (document-attached) element as its target.
    const script = document.createElement('script')
    document.body.appendChild(script)
    try {
      script.dispatchEvent(new Event('error', { bubbles: true }))
    } finally {
      script.remove()
    }

    expect(logger.error).toHaveBeenCalledTimes(1)
    expect(logger.error).toHaveBeenCalledWith('Resource load failure', { target: 'SCRIPT' })
  })

  it('logs an unhandled rejection of an Error as "Name: message"', () => {
    const logger = makeLogger()
    installGlobalErrorReporter(logger)

    const event = new Event('unhandledrejection')
    Object.assign(event, { reason: new Error('rejected') })
    window.dispatchEvent(event as PromiseRejectionEvent)

    expect(logger.error).toHaveBeenCalledTimes(1)
    expect(logger.error).toHaveBeenCalledWith('Unhandled promise rejection', {
      reason: 'Error: rejected',
    })
  })

  it('renders non-Error rejection reasons without dumping their contents', () => {
    const logger = makeLogger()
    installGlobalErrorReporter(logger)

    const stringEvent = new Event('unhandledrejection')
    Object.assign(stringEvent, { reason: 'plain string' })
    window.dispatchEvent(stringEvent as PromiseRejectionEvent)

    const objectEvent = new Event('unhandledrejection')
    Object.assign(objectEvent, { reason: { secret: 'nope' } })
    window.dispatchEvent(objectEvent as PromiseRejectionEvent)

    expect(logger.error).toHaveBeenNthCalledWith(1, 'Unhandled promise rejection', {
      reason: 'plain string',
    })
    expect(logger.error).toHaveBeenNthCalledWith(2, 'Unhandled promise rejection', {
      reason: 'object',
    })
  })

  it('replaces the previously installed reporter instead of stacking handlers', () => {
    const first = makeLogger()
    installGlobalErrorReporter(first)
    const second = makeLogger()
    installGlobalErrorReporter(second)

    window.dispatchEvent(new ErrorEvent('error', { message: 'once' }))

    expect(first.error).not.toHaveBeenCalled()
    expect(second.error).toHaveBeenCalledTimes(1)
  })
})
