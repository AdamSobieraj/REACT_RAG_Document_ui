import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../domain/keys'
import { useConfig, useHttp } from '../../shared/appContext'

// Per-worker MCP tool connectivity (consolidated into GET /agent/health),
// advisory like health. 'unavailable' covers a failed request (including a
// backend build that 404s the route) — the panel renders a muted note instead
// of crashing.
export type ToolStatusView =
  | { state: 'loading' }
  | { state: 'unavailable' }
  | { state: 'available'; connected: string[]; startupErrors: string[] }

export function useToolStatus(): ToolStatusView {
  const http = useHttp()
  const config = useConfig()
  const { data, isError } = useQuery({
    queryKey: queryKeys.agentToolStatus(),
    queryFn: () => http.getToolStatus(),
    refetchInterval: config.health.pollIntervalMs,
  })

  if (data !== undefined) {
    return {
      state: 'available',
      connected: data.connected ?? [],
      startupErrors: data.startup_errors ?? [],
    }
  }
  if (isError) return { state: 'unavailable' }
  return { state: 'loading' }
}
