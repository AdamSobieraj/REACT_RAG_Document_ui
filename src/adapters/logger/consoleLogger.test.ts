import { afterEach, describe, expect, it, vi } from 'vitest'
import { createConsoleLogger } from './consoleLogger'

describe('createConsoleLogger', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('writes messages to the matching console level in non-production', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined)
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const logger = createConsoleLogger('development')

    logger.debug('d')
    logger.info('i')
    logger.warn('w')
    logger.error('e')

    expect(debug).toHaveBeenCalledWith('d')
    expect(info).toHaveBeenCalledWith('i')
    expect(warn).toHaveBeenCalledWith('w')
    expect(error).toHaveBeenCalledWith('e')
  })

  it('passes opaque meta alongside the message when given', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const logger = createConsoleLogger('development')

    logger.info('task submitted', { task_id: 't-1' })

    expect(info).toHaveBeenCalledWith('task submitted', { task_id: 't-1' })
  })

  it('is a no-op in production', () => {
    const debug = vi.spyOn(console, 'debug')
    const info = vi.spyOn(console, 'info')
    const warn = vi.spyOn(console, 'warn')
    const error = vi.spyOn(console, 'error')
    const logger = createConsoleLogger('production')

    logger.debug('d')
    logger.info('i')
    logger.warn('w')
    logger.error('e')

    expect(debug).not.toHaveBeenCalled()
    expect(info).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  })
})
