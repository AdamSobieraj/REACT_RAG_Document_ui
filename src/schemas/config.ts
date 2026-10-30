import { z } from 'zod'

// Every key lives in config/default.json; this schema is the single source of
// truth for its shape. Polling cadences are positive integers, the user id and
// the storage key are non-empty strings.
export const AppConfigSchema = z.object({
  agent: z.object({
    pollIntervalMs: z.number().int().positive(),
    minQueryLength: z.number().int().positive(),
    userId: z.string().min(1),
  }),
  health: z.object({
    pollIntervalMs: z.number().int().positive(),
  }),
  storage: z.object({
    conversationKey: z.string().min(1),
  }),
})

export type AppConfig = z.infer<typeof AppConfigSchema>
