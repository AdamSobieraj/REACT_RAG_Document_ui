import type { SourceOut } from '../../schemas/api'
import { STRINGS } from '../../shared/i18n/strings'

/**
 * Collapsible list of sources for one answer: a type chip, the link (or a
 * plain label when there is no url), the section, and a short quote.
 * Renders nothing when the answer has no sources — an empty "Źródła" panel
 * would be noise.
 *
 * The contract is open-ended, so `source_type` is shown verbatim as a chip
 * (no mapping), and every optional field is treated as "may be missing".
 */

// The url comes from indexed document content — untrusted. Only http(s) links
// become clickable; anything else (javascript:, data:, relative, malformed)
// degrades to the plain-text label so it can never execute. Parsed without a
// base: window.location is banned in this layer, and a relative url from a
// document has no page meaning anyway.
function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

export default function SourceList({ sources }: { sources: SourceOut[] }) {
  if (sources.length === 0) return null

  return (
    <details className="rounded-lg border border-blue-100 bg-white">
      <summary className="cursor-pointer select-none rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">
        {STRINGS.sourcesLabel(sources.length)}
      </summary>
      <ul className="space-y-3 border-t border-blue-100 px-3 py-3">
        {sources.map((source, index) => {
          const label = source.title ?? source.url ?? source.source_id ?? STRINGS.sourceUnknown
          const href = source.url ? safeHref(source.url) : null
          return (
            <li key={source.source_id ?? index} className="flex flex-col gap-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                {source.source_type && (
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-blue-700">
                    {source.source_type}
                  </span>
                )}
                {href !== null ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
                  >
                    {label}
                  </a>
                ) : (
                  <span className="font-medium break-words text-slate-800">{label}</span>
                )}
              </div>
              {source.section && <div className="text-xs text-slate-500">{source.section}</div>}
              {source.quote && (
                <blockquote className="border-l-2 border-blue-200 pl-2 text-xs italic text-slate-600">
                  {source.quote}
                </blockquote>
              )}
            </li>
          )
        })}
      </ul>
    </details>
  )
}
