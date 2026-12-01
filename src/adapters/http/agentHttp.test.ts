import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, BrokerDownError, GuardrailBlockedError } from '../../domain/errors'
import { createAgentHttp } from './agentHttp'

// A fetch-boundary stub: it fakes the network at the fetch() call the adapter
// makes — not a vi.mock of the AgentHttp port, so the adapter's own status→error
// mapping is exercised for real. (Full MSW handlers are a M2 follow-up.)
const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

const http = createAgentHttp()

function jsonResponse(status: number, body: unknown): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  } as unknown as Response
}

// Resolves to the rejected error, or fails the test if the promise settled.
async function catchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the request to be rejected')
}

beforeEach(() => {
  mockFetch.mockReset()
})

describe('submitQuery', () => {
  it('POSTs the request to the relative /agent/query URL and returns the 202 envelope', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse(202, {
        task_id: 't-1',
        thread_id: 'th-1',
        status: 'QUEUED',
        status_url: '/agent/tasks/t-1',
      }),
    )

    const result = await http.submitQuery({ query: 'Jakie są wymagania ISO 9001?' })

    expect(result.task_id).toBe('t-1')
    expect(result.status).toBe('QUEUED')
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/agent/query')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ query: 'Jakie są wymagania ISO 9001?' })
  })

  it('maps 400 to GuardrailBlockedError carrying the backend detail verbatim', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse(400, { detail: 'Pytanie zawiera potencjalne dane osobowe.' }),
    )

    const error = await catchError(http.submitQuery({ query: 'abc' }))

    expect(error).toBeInstanceOf(GuardrailBlockedError)
    expect((error as GuardrailBlockedError).message).toBe(
      'Pytanie zawiera potencjalne dane osobowe.',
    )
  })

  it('maps a 400 without a string detail to a generic ApiError', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(400, { detail: null }))

    const error = await catchError(http.submitQuery({ query: 'abc' }))

    expect(error).toBeInstanceOf(ApiError)
    expect(error).not.toBeInstanceOf(GuardrailBlockedError)
    expect((error as ApiError).status).toBe(400)
  })

  it('maps 503 to BrokerDownError', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(503, { detail: 'broker down' }))

    const error = await catchError(http.submitQuery({ query: 'abc' }))

    expect(error).toBeInstanceOf(BrokerDownError)
  })

  it('maps other non-2xx responses to ApiError with the HTTP status', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(500, { detail: 'boom' }))

    const error = await catchError(http.submitQuery({ query: 'abc' }))

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(500)
  })

  it('maps a network failure to ApiError with status 0', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('fetch failed'))

    const error = await catchError(http.submitQuery({ query: 'abc' }))

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(0)
  })

  it('maps an unparseable 202 body to ApiError (a contract break, not a SyntaxError)', async () => {
    mockFetch.mockResolvedValueOnce({
      status: 202,
      ok: true,
      json: async () => {
        throw new SyntaxError('Unexpected token')
      },
    } as unknown as Response)

    const error = await catchError(http.submitQuery({ query: 'abc' }))

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(202)
  })

  it('maps a 202 body with the wrong shape to ApiError', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(202, { task_id: 123 }))

    const error = await catchError(http.submitQuery({ query: 'abc' }))

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(202)
  })
})

describe('getTask', () => {
  it('GETs /agent/tasks/{id} and returns the 200 body', async () => {
    const body = {
      task_id: 't-1',
      status: 'RUNNING',
      thread_id: 'th-1',
      result: null,
      error: null,
    }
    mockFetch.mockResolvedValueOnce(jsonResponse(200, body))

    const result = await http.getTask('t-1')

    expect(result).toEqual(body)
    const [url] = mockFetch.mock.calls[0] as [string, RequestInit?]
    expect(url).toBe('/agent/tasks/t-1')
  })

  it('maps 503 to BrokerDownError', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(503, { detail: 'broker down' }))

    const error = await catchError(http.getTask('t-1'))

    expect(error).toBeInstanceOf(BrokerDownError)
  })

  it('maps 500 (malformed stored result) to ApiError — caller renders it as FAILURE', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(500, { detail: 'corrupt' }))

    const error = await catchError(http.getTask('t-1'))

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(500)
  })

  it('maps a missing task (404) to ApiError with the HTTP status', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(404, { detail: 'not found' }))

    const error = await catchError(http.getTask('t-missing'))

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(404)
  })

  it('maps a 200 body with the wrong shape to ApiError', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, { task_id: 't-1', status: 'NOPE' }))

    const error = await catchError(http.getTask('t-1'))

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(200)
  })
})

describe('getHealth', () => {
  it('resolves ok on 200', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, { status: 'ok' }))

    await expect(http.getHealth()).resolves.toEqual({ status: 'ok' })
    // Every request now carries an AbortSignal for the timeout deadline.
    expect(mockFetch).toHaveBeenCalledWith(
      '/agent/health',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('resolves degraded on 503 instead of throwing', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(503, { status: 'degraded' }))

    await expect(http.getHealth()).resolves.toEqual({ status: 'degraded' })
  })

  it('rejects with ApiError (status 0) on a network failure', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('fetch failed'))

    const error = await catchError(http.getHealth())

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(0)
  })

  it('rejects with ApiError carrying the HTTP status on other statuses (e.g. 500)', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(500, { detail: 'boom' }))

    const error = await catchError(http.getHealth())

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(500)
  })
})

describe('getToolStatus', () => {
  it('GETs /agent/health and returns the MCP fields from the 200 body', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse(200, {
        status: 'degraded',
        workers: 1,
        connected: ['rag_default', 'rag_iso20022', 'rag_iso8583'],
        startup_errors: ['jira: przerwane podczas startu'],
      }),
    )

    // The health body is a superset: only the two MCP fields cross into the domain.
    await expect(http.getToolStatus()).resolves.toEqual({
      connected: ['rag_default', 'rag_iso20022', 'rag_iso8583'],
      startup_errors: ['jira: przerwane podczas startu'],
    })
    expect(mockFetch).toHaveBeenCalledWith(
      '/agent/health',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('tolerates a partial body — unknown keys are stripped, missing fields become absent', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, { status: 'ok', workers: 1 }))

    // The backend-owned shape is not fixed; the schema only keeps the two known
    // fields, so an unrelated body parses to {} rather than rejecting.
    await expect(http.getToolStatus()).resolves.toEqual({})
  })

  it('maps 503 to BrokerDownError', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(503, { detail: 'broker down' }))

    const error = await catchError(http.getToolStatus())

    expect(error).toBeInstanceOf(BrokerDownError)
  })

  it('maps a missing route (404) to ApiError with the HTTP status', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(404, { detail: 'Not Found' }))

    const error = await catchError(http.getToolStatus())

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(404)
  })

  it('rejects with ApiError (status 0) on a network failure', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('fetch failed'))

    const error = await catchError(http.getToolStatus())

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(0)
  })

  it('maps a 200 body with the wrong shape to ApiError', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, { connected: 'not-an-array' }))

    const error = await catchError(http.getToolStatus())

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(200)
  })
})

describe('request timeout', () => {
  it('aborts a hung request and reports a timeout, not a generic network error', async () => {
    // A fetch that never settles until it is aborted — the shape of a
    // hung backend.
    mockFetch.mockImplementationOnce(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const error = new Error('The operation was aborted.')
            error.name = 'AbortError'
            reject(error)
          })
        }),
    )
    const slowHttp = createAgentHttp({ timeoutMs: 50 })

    const error = await catchError(slowHttp.getHealth())

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(0)
    expect((error as ApiError).message).toBe('Network error: request timed out')
  })

  it('does not abort a fast request — the deadline timer is cleared on settle', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, { status: 'ok' }))
    const slowHttp = createAgentHttp({ timeoutMs: 50 })

    await expect(slowHttp.getHealth()).resolves.toEqual({ status: 'ok' })
  })
})
