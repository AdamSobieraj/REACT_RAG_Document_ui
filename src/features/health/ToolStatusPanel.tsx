import { STRINGS } from '../../shared/i18n/strings'
import { cn } from '../../shared/ui/cn'
import type { ToolStatusView } from './useToolStatus'

// Advisory, expandable view of per-worker MCP tool connectivity (spec §2,
// consolidated into GET /agent/health). A native <details>/<summary> keeps it
// keyboard-operable and screen-reader friendly with no extra state — and it
// deliberately carries no role="status", so it never collides with the health
// pill's live region. Muted when the endpoint is unreachable.
export default function ToolStatusPanel({ view }: { view: ToolStatusView }) {
  const hasErrors = view.state === 'available' && view.startupErrors.length > 0
  const dot =
    view.state === 'available' ? (hasErrors ? 'bg-amber-500' : 'bg-green-500') : 'bg-slate-400'

  return (
    <details>
      <summary className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600 hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
        <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', dot)} />
        {STRINGS.toolStatusLabel}
      </summary>
      <div className="mt-1 w-56 rounded-md border border-slate-200 bg-white p-2 text-xs text-slate-600 shadow-sm">
        {view.state === 'available' ? (
          <>
            {view.connected.length > 0 ? (
              <ul className="space-y-1">
                {view.connected.map((tool, index) => (
                  // Names can repeat across workers — index in the key, like startupErrors.
                  <li key={`${tool}-${index}`} className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-green-500"
                    />
                    <span>{tool}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{STRINGS.toolStatusEmpty}</p>
            )}
            {hasErrors && (
              <div className="mt-2">
                <p className="font-medium text-amber-700">{STRINGS.toolStatusErrorsLabel}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-700">
                  {view.startupErrors.map((error, index) => (
                    <li key={`${error}-${index}`}>{error}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : view.state === 'unavailable' ? (
          <p>{STRINGS.toolStatusUnavailable}</p>
        ) : (
          <p>{STRINGS.toolStatusLoading}</p>
        )}
      </div>
    </details>
  )
}
