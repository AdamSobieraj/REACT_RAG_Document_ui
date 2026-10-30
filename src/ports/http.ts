import type {
  HealthResponse,
  QueryRequest,
  SubmitResponse,
  TaskStatusResponse,
  ToolStatusResponse,
} from '../schemas/api'

// The agent backend as the rest of the app sees it. Implemented by exactly one
// adapter (adapters/http/agentHttp.ts) and swapped in at the composition root;
// features only ever depend on this interface. Methods throw domain errors
// (ApiError / GuardrailBlockedError / BrokerDownError) — never raw fetch or
// vendor errors — so callers branch on semantics, not on a transport.
export interface AgentHttp {
  // POST /agent/query → 202 { task_id, thread_id, status, status_url }.
  // 400 + string detail → GuardrailBlockedError; 503 → BrokerDownError; else ApiError.
  submitQuery(request: QueryRequest): Promise<SubmitResponse>
  // GET /agent/tasks/{id} → 200 TaskStatusResponse. 503 → BrokerDownError; else ApiError.
  getTask(taskId: string): Promise<TaskStatusResponse>
  // GET /agent/health → 200 { status: 'ok' | 'degraded' }. Never throws on 200/503;
  // a network failure → ApiError(0) (the feature maps that to "offline").
  getHealth(): Promise<HealthResponse>
  // GET /agent/health → 200 { status, workers, connected?, startup_errors? };
  // this method returns the MCP subset { connected?, startup_errors? } (per-worker
  // connectivity). Tolerant: a backend build that 404s the route → ApiError, which
  // the feature maps to "unavailable"; 503 → BrokerDownError; network fail → ApiError(0).
  getToolStatus(): Promise<ToolStatusResponse>
}
