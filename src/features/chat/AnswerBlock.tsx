import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { QueryResult } from '../../schemas/api'
import { AUDIT_STATUS_LABELS, STRINGS } from '../../shared/i18n/strings'
import { cn } from '../../shared/ui/cn'
import SourceList from './SourceList'

/**
 * Tailwind styling for the answer's markdown elements. The answer is backend
 * data, so: headings are demoted (the page already owns the single <h1>),
 * tables and code blocks scroll horizontally (360 px screens), links open in
 * a new tab without leaking the referrer, and nothing is interactive beyond
 * that. Components destructure only the props they render — react-markdown
 * also passes a `node` prop that must not leak onto the DOM.
 */
const MARKDOWN: Components = {
  h1: ({ children }) => (
    <h2 className="mb-1 mt-3 text-base font-semibold first:mt-0">{children}</h2>
  ),
  h2: ({ children }) => <h3 className="mb-1 mt-3 text-sm font-semibold first:mt-0">{children}</h3>,
  h3: ({ children }) => <h4 className="mb-1 mt-2 text-sm font-semibold first:mt-0">{children}</h4>,
  p: ({ children }) => <p className="my-2 leading-relaxed first:mt-0 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 pl-5">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-4 border-blue-200 pl-3 italic text-slate-600">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-3 border-blue-200" />,
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="text-blue-700 underline underline-offset-2 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
    >
      {children}
    </a>
  ),
  // The [ _code ] variant out-specifies the inline code classes below, so
  // block code renders on the dark background without inline-code chrome.
  pre: ({ children }) => (
    <pre className="my-2 overflow-x-auto rounded-md bg-blue-950 p-3 text-xs leading-relaxed text-slate-100 [&_code]:bg-transparent [&_code]:p-0">
      {children}
    </pre>
  ),
  code: ({ children }) => (
    <code className="rounded bg-blue-100 px-1 py-0.5 font-mono text-xs">{children}</code>
  ),
  // The wrapping div owns the horizontal scroll so wide tables survive 360 px.
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-collapse text-xs">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border border-blue-200 bg-blue-50 px-2 py-1 text-left font-semibold">
      {children}
    </th>
  ),
  td: ({ children }) => <td className="border border-blue-200 px-2 py-1 align-top">{children}</td>,
}

type AuditTone = 'ok' | 'warning' | 'escalation' | 'degraded' | 'neutral'

/**
 * audit_status → badge tone. The contract value is an open string (§2):
 * anything not listed here falls through to a neutral tone — never a crash.
 */
function auditTone(status: string): AuditTone {
  switch (status) {
    case 'ok':
    case 'completed':
    case 'high_confidence':
      return 'ok'
    case 'low_confidence':
      return 'warning'
    case 'escalation_required':
      return 'escalation'
    case 'draft_missing':
    case 'missing_sources':
    case 'error':
      return 'degraded'
    default:
      return 'neutral'
  }
}

const TONE_CLASSES: Record<AuditTone, string> = {
  ok: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  warning: 'border-orange-300 bg-orange-50 text-orange-800',
  escalation: 'border-amber-300 bg-amber-50 text-amber-900',
  degraded: 'border-red-200 bg-red-50 text-red-800',
  neutral: 'border-slate-200 bg-slate-100 text-slate-600',
}

/**
 * A finished (SUCCESS) answer: the markdown body, the confidence + audit
 * status badges, the collapsible source list, and the audit log as a
 * collapsed, read-only JSON details panel.
 */
export default function AnswerBlock({ result }: { result: QueryResult }) {
  const tone = auditTone(result.audit_status)
  const statusLabel = AUDIT_STATUS_LABELS[result.audit_status] ?? result.audit_status

  return (
    <div className="flex flex-col gap-3">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={MARKDOWN}>
        {result.final_answer}
      </ReactMarkdown>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 font-medium text-blue-800">
          {STRINGS.confidence(result.confidence)}
        </span>
        <span className={cn('rounded-full border px-2 py-0.5 font-medium', TONE_CLASSES[tone])}>
          {statusLabel}
        </span>
      </div>

      <SourceList sources={result.sources} />

      <details className="rounded-lg border border-blue-100 bg-white">
        <summary className="cursor-pointer select-none rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">
          {STRINGS.auditLogPanel}
        </summary>
        <pre className="max-h-64 overflow-auto border-t border-blue-100 bg-blue-950 p-3 text-xs leading-relaxed text-slate-100">
          {JSON.stringify(result.audit_log, null, 2)}
        </pre>
      </details>
    </div>
  )
}
