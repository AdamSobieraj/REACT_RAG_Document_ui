import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../domain/keys'
import { useConfig, useHttp } from '../../shared/appContext'

// 'standby' = the neutral state before the first poll has resolved.
export type HealthState = 'standby' | 'ok' | 'degraded' | 'offline'

/**
 * Advisory backend health indicator, polled every 30 s.
 * ok → 200, degraded → 503, offline → network error / unexpected status.
 * Never blocking: it only drives the header pill, never the composer.
 */
export function useHealth(): HealthState {
  const http = useHttp()
  const config = useConfig()
  const { data } = useQuery({
    queryKey: queryKeys.agentHealth(),
    queryFn: async (): Promise<HealthState> => {
      try {
        return (await http.getHealth()).status
      } catch {
        return 'offline'
      }
    },
    refetchInterval: config.health.pollIntervalMs,
  })
  return data ?? 'standby'
}
