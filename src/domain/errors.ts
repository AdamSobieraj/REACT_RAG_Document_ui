// Domain errors — the shapes the rest of the app codes against. Adapters
// translate vendor/library errors (fetch, network) into these; features and
// components branch on them with instanceof. Kept dependency-free and
// side-effect free, in the same shape the app has always used, so no feature
// or test changes when they move from the api client to the domain.

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export class GuardrailBlockedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GuardrailBlockedError'
  }
}

export class BrokerDownError extends Error {
  constructor(message = 'Broker or worker unavailable (503)') {
    super(message)
    this.name = 'BrokerDownError'
  }
}
