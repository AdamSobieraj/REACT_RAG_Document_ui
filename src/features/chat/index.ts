// Public API of the chat feature slice. The app shell and any other feature
// import only from here — never from the slice's internal files.
export { useAgentQuery } from './useAgentQuery'
export { default as ChatWindow } from './ChatWindow'
export { default as Composer } from './Composer'
export type { AssistantMessage, ChatMessage } from '../../domain/conversation'
