import { STRINGS } from '../../shared/i18n/strings'
import { cn } from '../../shared/ui/cn'
import type { HealthState } from './useHealth'

// Advisory indicator: green ok, amber degraded, red offline (spec §4).
const STYLES: Record<HealthState, { pill: string; dot: string; label: string }> = {
  standby: {
    pill: 'border-slate-300 bg-slate-100 text-slate-600',
    dot: 'bg-slate-400',
    label: STRINGS.healthStandby,
  },
  ok: {
    pill: 'border-green-300 bg-green-50 text-green-700',
    dot: 'bg-green-500',
    label: STRINGS.healthOk,
  },
  degraded: {
    pill: 'border-amber-300 bg-amber-50 text-amber-700',
    dot: 'bg-amber-500',
    label: STRINGS.healthDegraded,
  },
  offline: {
    pill: 'border-red-300 bg-red-50 text-red-700',
    dot: 'bg-red-500',
    label: STRINGS.healthOffline,
  },
}

export default function HealthPill({ state }: { state: HealthState }) {
  const style = STYLES[state]
  return (
    <span
      role="status"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs',
        style.pill,
      )}
    >
      <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', style.dot)} />
      {style.label}
    </span>
  )
}
