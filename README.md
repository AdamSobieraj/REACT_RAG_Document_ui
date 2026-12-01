# ISO Insight — Document Agent UI

The chat interface for the **ISO Insight document agent** — an LLM multi-agent
system that researches and answers questions across a document corpus (ISO
standards, Jira tickets, Confluence pages) and returns a long, structured,
cited analysis.

This repository is **only the frontend**. The agent itself is a separate
FastAPI + Celery/Redis backend; this app is its single-page chat UI.

- User-facing copy is **Polish** (the target users and the backend's strings
  are Polish).
- Code, comments, and identifiers are **English**.

---

## What it does

You type a question. The UI submits it to the agent, watches the async task
lifecycle (`QUEUED → RUNNING → SUCCESS | FAILURE`), and renders the answer as
markdown — with a confidence badge, a collapsible list of sources, and a
read-only audit-log panel. Multi-turn conversations are supported, and the
conversation is persisted locally so it survives a reload.

A question round-trip looks like this:

```
You               Chat UI                     Document Agent (FastAPI + Celery)
 │                   │                                    │
 │─ type question ──>│                                     │
 │                   │  POST /agent/query {query, thread_id}
 │                   │────────────────────────────────────>│
 │                   │  202 Accepted {task_id, thread_id,  │
 │                   │              status: "QUEUED"}      │
 │                   │<────────────────────────────────────│
 │                   │                                     │
 │                   │  GET /agent/tasks/{task_id}  (2 s)  │  QUEUED → RUNNING
 │                   │────────────────────────────────────>│  (agent researching
 │                   │  200 {status: "RUNNING"}            │   ISO / Jira / Confluence)
 │                   │<────────────────────────────────────│
 │                   │  …polls every 2 s…                  │
 │                   │                                     │
 │                   │  GET /agent/tasks/{task_id}         │
 │                   │────────────────────────────────────>│
 │                   │  200 {status: "SUCCESS",            │
 │                   │         result:{final_answer,        │
 │                   │           confidence, sources, …}}  │
 │                   │<────────────────────────────────────│
 │<─ rendered answer ─│                                     │
```

The UI also polls `/agent/health` every 30 s and shows a live status pill
(`ok` / `degraded` / `offline`) in the header — advisory only, never blocking.

---

## Tech stack

| Concern        | Choice                                                  |
| -------------- | ------------------------------------------------------- |
| Framework      | React 18 + Vite + TypeScript (`strict`, no `any`)       |
| Server state   | TanStack Query v5 (task polling + health)               |
| Data contracts | zod v4, parsed at the adapter boundary, `z.infer`       |
| Styling        | Tailwind CSS (blue theme)                               |
| Answer render  | react-markdown + remark-gfm                             |
| Testing        | Vitest + Testing Library + MSW + Playwright (e2e + axe) |
| Quality gates  | ESLint 9 (flat) + `eslint-plugin-boundaries`, Prettier  |

The codebase follows a **hexagonal (ports & adapters)** layout: features and
domain logic depend only on interfaces in `ports/`; concrete implementations
live in `adapters/`; the only place a real implementation is chosen is the
composition root (`bootstrap.ts`). See [Project structure](#project-structure).

---

## Prerequisites

- **Node LTS** — verify with `node -v`.
- **npm** — the lockfile (`package-lock.json`) is committed.

> **Windows / PowerShell note** — if `npm` fails with
> `running scripts is disabled on this system` (a `PSSecurityException` /
> `UnauthorizedAccess` on `npm.ps1`), either invoke the cmd shim —
> `npm.cmd run dev` — or enable scripts once for your user (no admin needed):
>
> ```powershell
> Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
> ```

---

## Getting started

```bash
cd frontend
npm install

# optional: copy the sample environment (all values are public, non-secret)
copy .env.example .env      # PowerShell:  Copy-Item .env.example .env

npm run dev                 # dev server on http://localhost:5173
```

Open http://localhost:5173.

### Backend required?

The UI runs and renders without the backend (the health pill shows
`offline`, and submitting surfaces a "worker unavailable" banner). To see a
full question → answer round-trip, start the document-agent backend so it is
listening on **`http://localhost:8000`**.

In development the Vite dev server **proxies** `/agent` and `/health` to
`http://localhost:8000` (configured in `vite.config.ts`). The client calls the
API with **relative URLs only** — the backend's absolute address never appears
in client code, which is what keeps this working without CORS.

---

## Scripts

All commands run from `frontend/`.

| Script                  | What it does                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run dev`           | Vite dev server on `:5173` with the `/agent` + `/health` proxy                                     |
| `npm run build`         | Typecheck (`tsc`) + production build to `dist/`                                                    |
| `npm run preview`       | Serve the built `dist/` (simulates same-origin production)                                         |
| `npm run test`          | Run the test suite once (`vitest run`)                                                             |
| `npm run test:watch`    | Run the test suite in watch mode                                                                   |
| `npm run test:coverage` | Run the suite with coverage + enforced thresholds (`vitest run --coverage`)                        |
| `npm run test:e2e`      | Browser e2e + accessibility suite (Playwright, against the production build)                       |
| `npm run lint`          | ESLint (boundaries + global bans)                                                                  |
| `npm run format`        | Prettier write                                                                                     |
| `npm run check:bundle`  | Check the built bundle against the size budgets in `scripts/check-bundle-size.mjs`                 |
| `npm run check`         | **The gate**: `prettier --check` → `tsc` → `eslint` → `vitest` → `vite build` → bundle-size budget |

A change is done only when `npm run check` is green.

---

## Backend API contract

The agent's wire format is owned by the backend (FastAPI). The frontend
mirrors it as zod schemas in `src/schemas/api.ts` and parses every response
through them — components only ever see validated, typed data.

### Endpoints

| Method | Path                | Notes                                                                 |
| ------ | ------------------- | --------------------------------------------------------------------- |
| `POST` | `/agent/query`      | Submit a question; returns **202** with a `task_id`                   |
| `GET`  | `/agent/tasks/{id}` | Poll task state; the result is present on `SUCCESS`                   |
| `GET`  | `/agent/health`     | `200 {"status":"ok"}` / `503 {"status":"degraded"}` — broker + worker |

### Shapes

```ts
// POST /agent/query — request
interface QueryRequest {
  query: string // min length 3
  user_id?: string // self-asserted; the UI sends "anonymous"
  permissions?: string[] // default: read_iso, read_rag, read_jira, read_confluence
  thread_id?: string // omit => server generates one (multi-turn is opt-in)
}

// POST /agent/query — 202 response
interface SubmitResponse {
  task_id: string
  thread_id: string
  status: 'QUEUED'
  status_url: string // "/agent/tasks/{task_id}"
}

// GET /agent/tasks/{id}
interface TaskStatusResponse {
  task_id: string
  status: 'QUEUED' | 'RUNNING' | 'SUCCESS' | 'FAILURE'
  thread_id?: string | null
  result?: QueryResult | null // present on SUCCESS
  error?: string | null // present on FAILURE
}

interface QueryResult {
  final_answer: string // markdown
  audit_status: string // see below
  confidence: number // 0..1
  sources: SourceOut[]
  audit_log: Record<string, unknown>[] // internal trace — shown raw, read-only
  thread_id: string
}

interface SourceOut {
  source_type?: string // e.g. rag document, jira ticket, confluence page
  source_id?: string
  title?: string
  url?: string
  section?: string
  quote?: string
  score?: number
}
```

### `audit_status` handling

The value is an open-ended string. The UI renders it by tone and never crashes
on an unknown value:

- `ok`, `completed`, `high_confidence` → normal.
- `low_confidence` → warning badge.
- `escalation_required` → the agent escalated instead of answering
  ("wymaga uwagi analityka").
- `draft_missing`, `missing_sources`, `error` → degradation states (show the
  answer if present, flag it).
- anything else → rendered neutrally.

### Error semantics

| Signal                      | Meaning                                                                                              | UI behavior                                              |
| --------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `400` from `/agent/query`   | A guardrail blocked the question (PII / prompt injection). `detail` is a Polish user-facing message. | Warning system bubble; the user message stays; no retry. |
| `503` from `POST`/`GET`     | Broker/worker unavailable.                                                                           | Non-blocking "worker unavailable" banner.                |
| `500` on `GET /agent/tasks` | Malformed stored result (rare).                                                                      | Treated as `FAILURE`.                                    |
| network failure             | No response at all.                                                                                  | Mapped to an error with status `0`.                      |

The adapter maps these to typed domain errors in `src/domain/errors.ts`:
`ApiError` (carries `.status`), `GuardrailBlockedError` (carries the backend
`detail`), and `BrokerDownError`.

---

## Configuration

Two layers, both non-secret (everything shipped in the bundle is public —
there are no secrets in the frontend).

1. **`config/default.json`** — the baseline values (every key):

   ```json
   {
     "agent": { "pollIntervalMs": 2000, "minQueryLength": 3, "userId": "anonymous" },
     "health": { "pollIntervalMs": 30000 },
     "storage": { "conversationKey": "iso-insight.conversation.v1" }
   }
   ```

2. **`VITE_*` environment variables** (see `.env.example`) override the
   baseline at build time. `src/config.ts` is the only place that reads
   `import.meta.env`; the merged result is validated by a zod schema and
   exposed as a typed `AppConfig`.

   | Variable                        | Overrides                 |
   | ------------------------------- | ------------------------- |
   | `VITE_AGENT_POLL_INTERVAL_MS`   | `agent.pollIntervalMs`    |
   | `VITE_AGENT_MIN_QUERY_LENGTH`   | `agent.minQueryLength`    |
   | `VITE_AGENT_USER_ID`            | `agent.userId`            |
   | `VITE_HEALTH_POLL_INTERVAL_MS`  | `health.pollIntervalMs`   |
   | `VITE_STORAGE_CONVERSATION_KEY` | `storage.conversationKey` |

---

## Project structure

```
frontend/
├── config/
│   └── default.json            # baseline config (every key, non-secret)
├── index.html
├── vite.config.ts              # dev server + /agent,/health proxy + vitest config
├── eslint.config.js            # flat config: boundaries + global bans
├── playwright.config.ts        # e2e + a11y config (production build, vite preview)
├── e2e/                        # Playwright specs, run in real Chromium
│   ├── chat.spec.ts            # question → answer, guardrail block, retry
│   └── accessibility.spec.ts   # axe-core WCAG 2 A/AA + 2.1/2.2 AA
├── scripts/
│   └── check-bundle-size.mjs   # raw/gzip bundle-size budgets (CI gate)
├── .env.example
└── src/
    ├── main.tsx                # bootstrap() → <AppProviders> → <App/>
    ├── bootstrap.ts            # composition root: config → adapters → AppContext
    ├── config.ts               # reads VITE_* (only place), builds AppConfig
    ├── configLoader.ts         # pure deep-merge of default + env overrides
    ├── schemas/                # zod data contracts (single source of truth)
    │   ├── api.ts              # agent API shapes
    │   └── config.ts           # AppConfig schema
    ├── domain/                 # pure business logic, no app imports
    │   ├── errors.ts           # ApiError / GuardrailBlockedError / BrokerDownError
    │   ├── conversation.ts     # Conversation model + normalization of stored data
    │   └── keys.ts             # storage key + react-query key builders
    ├── ports/                  # interfaces only (zero infrastructure imports)
    │   ├── http.ts             # AgentHttp
    │   ├── storage.ts          # ConversationStorage
    │   ├── config.ts           # ConfigReader
    │   └── logger.ts           # Logger
    ├── adapters/               # the only place infrastructure is imported
    │   ├── http/agentHttp.ts   # fetch (relative URLs) + zod parse + error mapping
    │   ├── storage/localStorage.ts
    │   └── logger/consoleLogger.ts
    ├── features/               # vertical slices (each has a public index.ts)
    │   ├── chat/
    │   │   ├── useAgentQuery.ts  # submit → poll → terminal lifecycle
    │   │   ├── ChatWindow.tsx  MessageList.tsx  MessageBubble.tsx
    │   │   ├── Composer.tsx  AnswerBlock.tsx  SourceList.tsx
    │   │   └── index.ts
    │   └── health/
    │       ├── useHealth.ts  HealthPill.tsx  StatusBanner.tsx
    │       └── index.ts
    ├── shared/
    │   ├── appContext.tsx      # AppContext + narrow hooks (useHttp, useStorage, …)
    │   ├── errorReporter.ts    # window error/rejection → Logger port
    │   ├── i18n/strings.ts     # ALL Polish UI copy, in one place
    │   └── ui/cn.ts            # clsx + tailwind-merge helper
    ├── app/                    # thin delivery layer
    │   ├── App.tsx             # the shell (imports only feature index.ts)
    │   ├── AppProviders.tsx    # AppContextProvider + QueryClientProvider
    │   └── App.test.tsx
    └── test/                   # test utilities (fakes, render harness)
        ├── fakes.ts            # in-memory port fakes + createTestContext()
        ├── context.tsx         # renderWithApp / renderHook with the providers
        └── setup.ts
```

**Dependency direction** (enforced by `eslint-plugin-boundaries`):
`domain/` and `schemas/` import nothing from the app; `ports/` import only
`domain/` + `schemas/`; `features/` import `shared/`, `ports/`, `domain/`,
`schemas/` — never `adapters/` and never another feature's internals; `app/`
imports only feature public APIs. `fetch`, `localStorage`, `console.*`, and
`Date.now` are lint-banned outside `adapters/` (and the composition root).

---

## Testing

- Unit tests are colocated (`*.test.ts(x)`). The suite covers the adapter's
  status→error mapping (including the request timeout that aborts a hung
  backend), the full polling lifecycle (queued → running →
  success/failure, stop-on-terminal, the 400 guardrail path), thread
  persistence, the config loader, the `VITE_*` override branches, the global
  error reporter, and the answer/source rendering.
- **Ports are faked, never module-mocked.** Feature tests inject in-memory
  fakes via `createTestContext()` from `src/test/fakes.ts` (plus a real
  jsdom-backed `localStorage` where a test asserts the raw store). The HTTP
  adapter test exercises the real `fetch` boundary (the network is stubbed at
  `fetch()`, not the `AgentHttp` port).
- **Integration layer: the real app against an MSW-simulated backend.**
  `src/app/App.integration.test.tsx` mounts `<App />` exactly the way
  `main.tsx` does — the real `bootstrap()` wiring (real fetch adapter, real
  `localStorage`, real config) under `StrictMode` — and drives it through the
  full flows at the HTTP boundary: submit → poll → render → persist (asserting
  the anonymous user id and fresh thread id the request carried), the 400
  guardrail block (with proof that no polling starts), failure → retry →
  success, the 503 broker-down banner, and follow-up questions reusing the
  backend-assigned thread id. Every response crosses the real zod schemas and
  the real status→error mapping; `onUnhandledFrame: 'error'` fails the test
  on any request the simulation does not model.
- **Browser e2e + accessibility (Playwright + axe-core).** `npm run test:e2e`
  builds the production bundle, serves it with `vite preview` and drives real
  Chromium (`e2e/chat.spec.ts`): the full question → answer flow (with the
  thread persisted to real browser localStorage), the 400 guardrail block
  (with proof that no task polling ever starts), and failure → retry →
  success. The backend is stubbed at the HTTP boundary with `page.route` —
  the same boundary nginx proxies in production. `e2e/accessibility.spec.ts`
  runs axe-core (WCAG 2 A/AA, 2.1 A/AA, 2.2 AA) on the empty app and on a
  rendered conversation; any violation fails the test.
- **Backend contract (opt-in).** `src/schemas/health.contract.test.ts`
  validates a _live_ `GET /agent/health` response against the exact zod
  schemas the UI parses with. It runs only when `CONTRACT_BACKEND_URL` is
  set — the `backend-contract` CI job sets it from the `BACKEND_URL`
  repository variable; without it the suite skips, so local runs and the
  default pipeline need no backend.
- **Bundle size is budgeted.** `scripts/check-bundle-size.mjs` fails when the
  emitted JS/CSS exceeds the per-kind raw/gzip budgets in the script —
  growth users would pay in load time. It runs in CI after the build and as
  the last step of `npm run check`.
- **Coverage is enforced.** `npm run test:coverage` (v8 provider, also run in
  CI) fails if statements, branches, functions, or lines drop below the
  thresholds in `vite.config.ts` (currently 90/85/90/90, measured at ~96/94/96/97).
  Test infrastructure (`src/test/`), the jsdom-unreachable entrypoints
  (`main.tsx`, `bootstrap.ts`) and the thin `AppProviders` wiring are excluded.

Run it with `npm run test`, or as part of the gate: `npm run check`.

---

## CI (GitHub Actions)

The pipeline lives in [`.github/workflows/ci.yml`](.github/workflows/ci.yml)
and runs on every push to `main`, every pull request, and on demand
(`workflow_dispatch`). It has six jobs:

| Job                    | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Lint, test & build** | Prettier format check, ESLint, Vitest unit + integration tests with enforced coverage thresholds, production build (`tsc` + Vite), and the bundle-size budget check. Uploads `dist/` and the lcov coverage report as run artifacts.                                                                                                                                                                                                                                    |
| **Security scan**      | Runs after the CI job passes: `npm audit` on the production dependency tree (fails on HIGH/CRITICAL), gitleaks secret scan over the full commit history, Trivy filesystem scan of the repo/lockfile, a smoke test proving the built Docker image serves the app with its security headers, and a Trivy scan of the image. Trivy findings are published as SARIF to **Security → Code scanning**; the job fails on HIGH/CRITICAL (unfixed vulnerabilities are ignored). |
| **e2e**                | Runs after the CI job passes: browser e2e + axe-core accessibility (Playwright) against the production build served by `vite preview`, backend stubbed at the HTTP boundary. The HTML report and traces are uploaded when the run fails.                                                                                                                                                                                                                               |
| **Backend contract**   | Runs after the CI job passes, **only when the `BACKEND_URL` repository variable is set** (Settings → Secrets and variables → Actions → Variables): validates the live `GET /agent/health` endpoint against the exact zod schemas the UI parses with. Empty or missing variable → the job is skipped, so the default pipeline needs no backend.                                                                                                                         |
| **Publish**            | Runs after CI + security scan pass, **main-branch pushes only**: builds the Docker image, pushes it to GHCR with an immutable `sha-<commit>` tag plus `latest`, generates a CycloneDX SBOM (with its checksum) and signs the image with cosign (keyless, OIDC via the workflow's `id-token`).                                                                                                                                                                          |
| **CodeQL analysis**    | Static application security testing (SAST) for JavaScript/TypeScript; results also land in **Security → Code scanning**.                                                                                                                                                                                                                                                                                                                                               |

Security hygiene baked into the workflow: all third-party actions are pinned
to full commit SHAs (the release tag stays in a trailing comment so
Dependabot can update both), downloaded scan binaries (gitleaks, syft) are
verified against their published SHA-256 checksums before use, Dependabot
(`.github/dependabot.yml`) keeps npm dependencies, actions, and Docker base
images current on a weekly schedule, the automatic job token is
least-privilege (`contents: read`, `actions: write`, `security-events:
write`; `packages: write` + `id-token: write` only on the publish job), and
a concurrency group cancels stale in-flight runs per branch.

If a scan gate is too strict for the current dependency baseline, adjust it in
`ci.yml` (e.g. Trivy `severity: CRITICAL` or `npm audit --audit-level=critical`)
— but prefer fixing or updating the dependency.

---

## Production

```bash
npm run build      # typecheck + build to dist/
npm run preview    # serve dist/ locally
```

In production the built assets are served **same-origin** with the backend
(reverse proxy, or static hosting in front of uvicorn), so the same relative
URLs work and no CORS is needed. `npm run preview` + the proxy simulates this
during local verification.

### Docker (serves the SPA + proxies to the backend)

`Dockerfile` + `docker-compose.yml` package the UI as a container: a
multi-stage build (Node compiles the SPA to `dist/`, then nginx serves `dist/`
and reverse-proxies `/agent` + `/health` to the backend). nginx is the
production stand-in for the Vite dev proxy — same-origin, no CORS, relative
URLs only.

The UI is a **separate compose project** that attaches to the backend's
network, so nginx reaches the API container by name (`iso-insight-api:8000`):

```bash
# 1. Start the backend stack (compose project "iso-insight") first:
cd E:\PROJEKTY\PYTHON_Document_Analyst_Copilot
docker compose up -d

# 2. Build + start the UI:
cd frontend
docker compose up -d --build
```

Then open **http://localhost:5173** (host port `5173` → container port `80`).
If the backend isn't running, the shared network `iso-insight_iso-net` won't
exist and the UI compose fails fast — start the backend first.

| File                          | Purpose                                                              |
| ----------------------------- | -------------------------------------------------------------------- |
| `Dockerfile`                  | Multi-stage: `node:22-slim` build → `nginx:stable-alpine` serve      |
| `docker-compose.yml`          | `web` service attached to the external `iso-insight_iso-net` network |
| `nginx/default.conf`          | SPA fallback + `/agent`, `/health` reverse proxy to the API          |
| `nginx/security-headers.conf` | CSP + security headers (tuned for a same-origin SPA)                 |
| `.dockerignore`               | Keeps `node_modules` / `dist` / `.git` / `.env` out of the build     |

### Image publishing (GHCR)

Pushes to `main` additionally trigger the **Publish** CI job, which pushes
the image to GHCR as `ghcr.io/<owner>/<repo>:sha-<commit>` (immutable) and
`:latest`, alongside a CycloneDX SBOM (with its checksum) and a keyless
cosign signature bound to the workflow run's GitHub OIDC identity:

```bash
docker pull ghcr.io/<owner>/<repo>:sha-<commit-sha>
cosign verify \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-subject '.*repo/<owner>/<repo>.*ref:refs/heads/main.*' \
  ghcr.io/<owner>/<repo>:sha-<commit-sha>
```

---

## Design constraints (non-negotiables)

These come from the backend integration contract and the app's privacy rules.
New work must not break them:

- **Relative URLs only.** The backend's absolute address appears only in the
  dev proxy (`vite.config.ts`). Never in client code.
- **No streaming.** Answers arrive only on `SUCCESS`; the UI polls every
  2 s. No SSE/WebSocket.
- **No auth flow.** `user_id` is self-asserted; the UI sends `"anonymous"`.
- **No cancel endpoint.** A task runs to completion; the composer is disabled
  while a task is in flight. There is no "stop" button.
- **Client history is display-only.** Server-side conversation memory is
  per-worker-process and lost on restart; the UI does not claim otherwise.
- **Privacy.** Query text, answers, sources, and PII are never logged or
  emitted — only `task_id`/`status` at most.
- **Accessibility.** Keyboard-usable chat (Enter sends, Shift+Enter for a
  new line), `aria-live` announcements for new messages, visible focus, and
  accessible button names.
