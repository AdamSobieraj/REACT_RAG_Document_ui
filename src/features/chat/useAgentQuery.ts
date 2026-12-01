// The chat's single source of truth: message history, in-flight task state, and
// the send/retry/reset actions. All external systems go through ports (http,
// storage, config) read from the AppContext — no fetch, no localStorage, no
// Date.now, no config literals in this file. Polling cadence, the minimum query
// length and the anonymous user id come from config.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ApiError, BrokerDownError, GuardrailBlockedError } from '../../domain/errors'
import { queryKeys } from '../../domain/keys'
import type { AssistantMessage, ChatMessage } from '../../domain/conversation'
import type { HealthState } from '../../domain/health'
import type { TaskStatusResponse } from '../../schemas/api'
import { STRINGS } from '../../shared/i18n/strings'
import { randomId } from '../../shared/randomId'
import { useConfig, useHttp, useStorage } from '../../shared/appContext'

interface ActiveTask {
  taskId: string
  assistantId: string
  query: string
}

interface UseAgentQueryResult {
  messages: ChatMessage[]
  inFlight: boolean
  brokerDown: boolean
  send: (rawQuery: string) => void
  retry: (message: AssistantMessage) => void
  reset: () => void
}

// The in-flight assistant bubble, derived from the latest polled status.
function pendingBubble(
  activeTask: ActiveTask,
  task: TaskStatusResponse | undefined,
): AssistantMessage {
  const base = { id: activeTask.assistantId, role: 'assistant' as const, query: activeTask.query }
  if (task === undefined) {
    return { ...base, phase: 'queued', result: null, error: null }
  }
  if (task.status === 'SUCCESS') {
    const result = task.result
    if (result !== null && result !== undefined) {
      return { ...base, phase: 'success', result, error: null }
    }
    return { ...base, phase: 'failure', result: null, error: STRINGS.resultUnavailable }
  }
  if (task.status === 'FAILURE') {
    return {
      ...base,
      phase: 'failure',
      result: null,
      error: task.error ?? STRINGS.taskFailedFallback,
    }
  }
  return {
    ...base,
    phase: task.status === 'RUNNING' ? 'running' : 'queued',
    result: null,
    error: null,
  }
}

// A broker that answers 503 once may merely flap — the task stays in flight.
// But one that stays down must not trap the user in "analizuję…" forever: after
// this many consecutive failed polls the pending bubble folds into a failure.
const BROKER_DOWN_POLL_LIMIT = 5

export function useAgentQuery(health: HealthState): UseAgentQueryResult {
  const http = useHttp()
  const storage = useStorage()
  const config = useConfig()

  const [history, setHistory] = useState<ChatMessage[]>(() => storage.load()?.messages ?? [])
  const [threadId, setThreadId] = useState<string | null>(() => storage.load()?.threadId ?? null)
  const [submitting, setSubmitting] = useState(false)
  const [activeTask, setActiveTask] = useState<ActiveTask | null>(null)
  const [submitBrokerDown, setSubmitBrokerDown] = useState(false)

  const busyRef = useRef(false)

  const {
    data: task,
    error: taskError,
    errorUpdateCount,
  } = useQuery({
    queryKey: queryKeys.agentTask(activeTask?.taskId ?? null),
    queryFn: () => {
      if (activeTask === null) throw new Error('getTask called with no active task')
      return http.getTask(activeTask.taskId)
    },
    enabled: activeTask !== null,
    retry: false,
    refetchInterval: (current) => {
      const status = current.state.data?.status
      return status === 'SUCCESS' || status === 'FAILURE' ? false : config.agent.pollIntervalMs
    },
    refetchIntervalInBackground: true,
  })

  // Advisory banner, derived so it can never outlive its cause:
  //  - a submit 503, masked while the broker is healthy again (it may have
  //    flapped since — "ok" means the user can simply resend),
  //  - a task whose polling keeps hitting 503 (the fold below gives up on it).
  const brokerDown =
    (submitBrokerDown && health !== 'ok') ||
    (activeTask !== null && taskError instanceof BrokerDownError)

  // Terminal states: fold the final bubble into history and clear the in-flight
  // task. Done during render (not in an effect) so there is no frame where a
  // terminal task is still "in flight".
  if (activeTask !== null) {
    if (task !== undefined && (task.status === 'SUCCESS' || task.status === 'FAILURE')) {
      setHistory((prev) => [...prev, pendingBubble(activeTask, task)])
      setActiveTask(null)
    } else if (taskError instanceof ApiError) {
      setHistory((prev) => [
        ...prev,
        {
          id: activeTask.assistantId,
          role: 'assistant',
          phase: 'failure',
          query: activeTask.query,
          result: null,
          error: STRINGS.resultUnavailable,
        },
      ])
      setActiveTask(null)
    } else if (taskError instanceof BrokerDownError && errorUpdateCount >= BROKER_DOWN_POLL_LIMIT) {
      // Persistent 503s: the broker is not coming back — fold the pending
      // bubble into a retryable failure instead of polling forever.
      setHistory((prev) => [
        ...prev,
        {
          id: activeTask.assistantId,
          role: 'assistant',
          phase: 'failure',
          query: activeTask.query,
          result: null,
          error: STRINGS.taskBrokerDown,
        },
      ])
      setActiveTask(null)
    }
  }

  useEffect(() => {
    if (activeTask === null) busyRef.current = false
  }, [activeTask])

  useEffect(() => {
    storage.save({ threadId, messages: history })
  }, [history, threadId, storage])

  // Cross-tab sync: adopt the conversation a sibling tab wrote to the shared
  // storage — but only while this tab is idle. While a task is in flight this
  // tab owns the transcript; overwriting it mid-flight would corrupt the
  // pending bubble.
  useEffect(() => {
    if (activeTask !== null || submitting) return
    return storage.subscribe((incoming) => {
      setHistory((prev) =>
        JSON.stringify(prev) === JSON.stringify(incoming.messages) ? prev : incoming.messages,
      )
      setThreadId((prev) => (prev === incoming.threadId ? prev : incoming.threadId))
    })
  }, [activeTask, submitting, storage])

  const messages = useMemo<ChatMessage[]>(() => {
    if (activeTask === null) return history
    return [...history, pendingBubble(activeTask, task)]
  }, [history, activeTask, task])

  const submitTask = useCallback(
    (query: string, assistantId: string): void => {
      busyRef.current = true
      setSubmitting(true)
      http
        .submitQuery({
          query,
          user_id: config.agent.userId,
          thread_id: threadId ?? randomId(),
        })
        .then(
          (response) => {
            setSubmitting(false)
            setSubmitBrokerDown(false)
            setThreadId(response.thread_id)
            setActiveTask({ taskId: response.task_id, assistantId, query })
          },
          (error: unknown) => {
            setSubmitting(false)
            busyRef.current = false
            if (error instanceof GuardrailBlockedError) {
              setHistory((prev) => [
                ...prev,
                { id: randomId(), role: 'system', kind: 'blocked', text: error.message },
              ])
            } else if (error instanceof BrokerDownError) {
              setSubmitBrokerDown(true)
            } else {
              setHistory((prev) => [
                ...prev,
                {
                  id: randomId(),
                  role: 'system',
                  kind: 'error',
                  text: STRINGS.sendFailed,
                },
              ])
            }
          },
        )
    },
    [threadId, http, config],
  )

  const send = useCallback(
    (rawQuery: string): void => {
      const query = rawQuery.trim()
      if (busyRef.current || query.length < config.agent.minQueryLength) return
      setHistory((prev) => [...prev, { id: randomId(), role: 'user', text: query }])
      submitTask(query, randomId())
    },
    [submitTask, config],
  )

  const retry = useCallback(
    (message: AssistantMessage): void => {
      if (busyRef.current || message.phase !== 'failure') return
      setHistory((prev) => prev.filter((entry) => entry.id !== message.id))
      submitTask(message.query, message.id)
    },
    [submitTask],
  )

  const reset = useCallback((): void => {
    if (busyRef.current) return
    setHistory([])
    setThreadId(null)
    setSubmitBrokerDown(false)
    setActiveTask(null)
    setSubmitting(false)
  }, [])

  return {
    messages,
    inFlight: submitting || activeTask !== null,
    brokerDown,
    send,
    retry,
    reset,
  }
}
