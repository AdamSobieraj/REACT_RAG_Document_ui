import { z } from 'zod'

// The single source of truth for the agent backend's data contracts. The http
// adapter parses every response through these schemas, so the domain and
// components only ever see validated, typed data. Types are derived with
// z.infer — never re-declared by hand. Field-for-field identical to the
// previous hand-written interfaces, so nothing downstream changes shape.

export const TaskStatusSchema = z.enum(['QUEUED', 'RUNNING', 'SUCCESS', 'FAILURE'])
export type TaskStatus = z.infer<typeof TaskStatusSchema>

export const SourceOutSchema = z.object({
  source_type: z.string().optional(),
  source_id: z.string().optional(),
  title: z.string().optional(),
  url: z.string().optional(),
  section: z.string().optional(),
  quote: z.string().nullable().optional(),
  score: z.number().nullable().optional(),
})
export type SourceOut = z.infer<typeof SourceOutSchema>

export const QueryResultSchema = z.object({
  final_answer: z.string(),
  audit_status: z.string(),
  confidence: z.number(),
  sources: z.array(SourceOutSchema),
  audit_log: z.array(z.record(z.string(), z.unknown())),
  thread_id: z.string(),
})
export type QueryResult = z.infer<typeof QueryResultSchema>

export const QueryRequestSchema = z.object({
  query: z.string(),
  user_id: z.string().optional(),
  permissions: z.array(z.string()).optional(),
  thread_id: z.string().optional(),
})
export type QueryRequest = z.infer<typeof QueryRequestSchema>

export const SubmitResponseSchema = z.object({
  task_id: z.string(),
  thread_id: z.string(),
  status: z.literal('QUEUED'),
  status_url: z.string(),
})
export type SubmitResponse = z.infer<typeof SubmitResponseSchema>

export const TaskStatusResponseSchema = z.object({
  task_id: z.string(),
  status: TaskStatusSchema,
  thread_id: z.string().nullable().optional(),
  result: QueryResultSchema.nullable().optional(),
  error: z.string().nullable().optional(),
})
export type TaskStatusResponse = z.infer<typeof TaskStatusResponseSchema>

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
})
export type HealthResponse = z.infer<typeof HealthResponseSchema>

// Per-worker MCP tool connectivity (spec §2), consolidated into GET
// /agent/health by the backend: its 200 body is { status, workers, connected,
// startup_errors }. The wire shape is backend-owned, so the fields are optional
// and the object uses the default strip: a partial body parses to the fields it
// has (missing → absent) instead of rejecting. The hook maps the absent/failed
// case to "unavailable" so the UI degrades, never crashes.
export const ToolStatusResponseSchema = z.object({
  connected: z.array(z.string()).optional(),
  startup_errors: z.array(z.string()).optional(),
})
export type ToolStatusResponse = z.infer<typeof ToolStatusResponseSchema>
