// The only module allowed to call fetch — components and hooks go through the
// AgentHttp port. Relative URLs only: the Vite dev proxy (vite.config.ts)
// forwards /agent and /health to the backend, so its absolute URL never appears
// in client code (no CORS in the spec). Every 2xx body is validated against the
// zod contracts in schemas/ before it crosses into the domain, and every failure
// is translated into a domain error (ApiError / GuardrailBlockedError /
// BrokerDownError) — callers never see fetch or a zod error.

import { ApiError, BrokerDownError, GuardrailBlockedError } from '../../domain/errors'
import type { AgentHttp } from '../../ports/http'
import {
  SubmitResponseSchema,
  TaskStatusResponseSchema,
  ToolStatusResponseSchema,
  type HealthResponse,
  type QueryRequest,
  type SubmitResponse,
  type TaskStatusResponse,
  type ToolStatusResponse,
} from '../../schemas/api'

async function fetchWithNetworkError(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch {
    // No response at all (connection refused, proxy down, offline) — status 0.
    throw new ApiError('Network error: backend unreachable', 0)
  }
}

// Read a 2xx JSON body as unknown. An unparseable body is a contract break —
// surface it as a generic ApiError keyed to the status, never a raw SyntaxError.
async function readBody(response: Response, what: string): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    throw new ApiError(`${what}: unparseable response body`, response.status)
  }
}

// FastAPI error bodies look like { detail: string } — extract the message when present.
async function readDetail(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { detail?: unknown }
    if (typeof body.detail === 'string' && body.detail.length > 0) return body.detail
  } catch {
    // non-JSON body — fall through
  }
  return null
}

export function createAgentHttp(): AgentHttp {
  return {
    async submitQuery(request: QueryRequest): Promise<SubmitResponse> {
      const response = await fetchWithNetworkError('/agent/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      })

      if (response.status === 202) {
        const parsed = SubmitResponseSchema.safeParse(await readBody(response, 'Submit'))
        if (!parsed.success)
          throw new ApiError('Submit: unexpected response shape', response.status)
        return parsed.data
      }

      if (response.status === 400) {
        const detail = await readDetail(response)
        if (detail !== null) throw new GuardrailBlockedError(detail)
        // 400 without a usable detail — out of contract, treat as a generic failure.
      }
      if (response.status === 503) throw new BrokerDownError()
      throw new ApiError(`Submit failed with status ${response.status}`, response.status)
    },

    async getTask(taskId: string): Promise<TaskStatusResponse> {
      const response = await fetchWithNetworkError(`/agent/tasks/${encodeURIComponent(taskId)}`)

      if (response.ok) {
        const parsed = TaskStatusResponseSchema.safeParse(await readBody(response, 'Task status'))
        if (!parsed.success)
          throw new ApiError('Task status: unexpected response shape', response.status)
        return parsed.data
      }

      // 500: malformed stored result (rare) — the caller (useAgentQuery) renders it as FAILURE.
      if (response.status === 503) throw new BrokerDownError()
      throw new ApiError(`Task status check failed with status ${response.status}`, response.status)
    },

    // 503 is not an error here — it is the "degraded" state, which the hook renders amber.
    async getHealth(): Promise<HealthResponse> {
      const response = await fetchWithNetworkError('/agent/health')

      if (response.status === 200) return { status: 'ok' }
      if (response.status === 503) return { status: 'degraded' }
      throw new ApiError(`Health check failed with status ${response.status}`, response.status)
    },

    // Advisory per-worker MCP connectivity. The backend consolidates it into
    // GET /agent/health: the 200 body { status, workers, connected,
    // startup_errors } is a superset of ToolStatusResponse, so the schema
    // (strip mode) keeps the two MCP fields and drops the rest.
    async getToolStatus(): Promise<ToolStatusResponse> {
      const response = await fetchWithNetworkError('/agent/health')

      if (response.ok) {
        const parsed = ToolStatusResponseSchema.safeParse(await readBody(response, 'Tool status'))
        if (!parsed.success)
          throw new ApiError('Tool status: unexpected response shape', response.status)
        return parsed.data
      }

      if (response.status === 503) throw new BrokerDownError()
      throw new ApiError(`Tool status check failed with status ${response.status}`, response.status)
    },
  }
}
