// React Query key builders — the single place that defines the query-key shape
// per concern, so a key change is one edit and no literal hides in a feature.
// (The conversation storage key is config-driven: config.storage.conversationKey.)
export const queryKeys = {
  agentTask: (taskId: string | null) => ['agent-task', taskId] as const,
  agentHealth: () => ['agent-health'] as const,
  agentToolStatus: () => ['agent-tool-status'] as const,
}
