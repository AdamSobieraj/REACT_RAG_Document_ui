import { useEffect, useRef } from 'react'
import { ChatWindow, Composer, useAgentQuery } from '../features/chat'
import {
  HealthPill,
  StatusBanner,
  ToolStatusPanel,
  useHealth,
  useToolStatus,
} from '../features/health'
import { STRINGS } from '../shared/i18n/strings'

export default function App() {
  const health = useHealth()
  const toolStatus = useToolStatus()
  const { messages, inFlight, brokerDown, send, retry, reset } = useAgentQuery(health)
  const mainRef = useRef<HTMLElement>(null)

  // Keep the newest message in view; plain scrollTop so it is a no-op in jsdom.
  useEffect(() => {
    const el = mainRef.current
    if (el !== null) el.scrollTop = el.scrollHeight
  }, [messages])

  return (
    <div className="flex h-dvh flex-col bg-gradient-to-b from-sky-50 to-blue-100 text-slate-900">
      {/* flex-wrap: at ~360 px the title, "Nowa rozmowa" and the pill stack gracefully. */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 bg-white/70 px-4 py-3 backdrop-blur">
        <h1 className="text-lg font-semibold">{STRINGS.appTitle}</h1>
        <div className="flex items-center gap-2">
          {/* Disabled while a task is in flight — a new thread mid-flight is not possible. */}
          <button
            type="button"
            onClick={reset}
            disabled={inFlight}
            className="rounded-md border border-blue-200 px-3 py-1.5 text-sm text-blue-800 hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {STRINGS.newConversation}
          </button>
          <ToolStatusPanel view={toolStatus} />
          <HealthPill state={health} />
        </div>
      </header>
      {brokerDown && <StatusBanner message={STRINGS.brokerDownBanner} />}
      <main ref={mainRef} className="flex flex-1 flex-col overflow-y-auto">
        <ChatWindow messages={messages} onRetry={retry} />
      </main>
      <Composer inFlight={inFlight} onSend={send} />
    </div>
  )
}
