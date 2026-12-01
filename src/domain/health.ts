// The advisory backend health state the header pill and the chat banner react
// to. It lives in the domain (not in the health feature) because the chat
// feature must be able to read it without importing a peer feature — features
// may only depend on shared/ports/domain/schemas.
export type HealthState = 'standby' | 'ok' | 'degraded' | 'offline'
