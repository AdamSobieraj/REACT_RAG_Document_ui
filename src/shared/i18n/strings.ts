// All Polish UI copy lives here — never inline strings in components.
export const STRINGS = {
  appTitle: 'ISO Insight',
  healthStandby: 'standby',
  healthOk: 'ok',
  healthDegraded: 'degraded',
  healthOffline: 'offline',
  emptyStateHint: 'Zadaj pytanie o standard ISO, proces lub produkt.',
  composerPlaceholder: 'Zadaj pytanie o standard ISO, proces lub produkt.',
  send: 'Wyślij',
  // Phase 2 — task lifecycle
  queued: 'w kolejce…',
  analyzing: 'analizuję dokumenty…',
  taskFailedFallback: 'Analiza zakończyła się błędem.',
  resultUnavailable: 'Nie udało się pobrać wyniku analizy.',
  sendFailed: 'Nie udało się wysłać pytania. Spróbuj ponownie.',
  brokerDownBanner: 'Worker niedostępny — spróbuj ponownie',
  // Failure bubble for a task the broker never answered (persistent 503s).
  taskBrokerDown: 'Analiza nie została ukończona — worker niedostępny. Wyślij ponownie.',
  // Phase 3 — multi-turn + history
  newConversation: 'Nowa rozmowa',
  retry: 'Wyślij ponownie',
  // Phase 4 — answer polish
  confidence: (value: number): string => {
    const clamped = Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : 0
    return `Zaufanie: ${Math.round(clamped * 100)}%`
  },
  sourcesLabel: (count: number): string => {
    if (count === 1) return '1 źródło'
    const lastDigit = count % 10
    const lastTwo = count % 100
    // Polish plurals: 1 źródło, 2–4 źródła (but not 12–14), otherwise źródeł.
    if (lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14)) {
      return `${count} źródła`
    }
    return `${count} źródeł`
  },
  sourceUnknown: 'bez nazwy',
  auditLogPanel: 'Dziennik audytu',
  // Per-worker MCP tool connectivity (consolidated into GET /agent/health)
  toolStatusLabel: 'Narzędzia MCP',
  toolStatusLoading: 'ładowanie…',
  toolStatusUnavailable: 'niedostępne',
  toolStatusEmpty: 'brak aktywnych połączeń',
  toolStatusErrorsLabel: 'Błędy startowe',
} as const

// audit_status → Polish label. The contract value is an open string: anything
// not mapped here is rendered as-is with a neutral tone (never crashes).
export const AUDIT_STATUS_LABELS: Record<string, string> = {
  ok: 'ok',
  completed: 'ukończono',
  high_confidence: 'wysokie zaufanie',
  low_confidence: 'niskie zaufanie',
  escalation_required: 'wymaga uwagi analityka',
  draft_missing: 'brak wersji roboczej',
  missing_sources: 'brak źródeł',
  error: 'błąd analizy',
}
