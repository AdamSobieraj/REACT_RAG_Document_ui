#!/usr/bin/env node
// Bundle-size budget for the production build.
//
// The pipeline builds the SPA on every push; without a budget the bundle
// grows silently with every added dependency and users pay for it in load
// time. This script sums the emitted asset files, reports raw and gzipped
// sizes, and exits non-zero when a budget is exceeded.
//
// Budgets sit ~15% above the baseline at the time this check was added
// (JS 477 kB raw / 145 kB gzip, CSS 24 kB raw / 5.5 kB gzip). Raise a
// budget deliberately, in a PR that explains why the growth is worth it.

import { gzipSync } from 'node:zlib'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const KB = 1024

const BUDGETS_KB = {
  js: { raw: 550, gzip: 165 },
  css: { raw: 30, gzip: 10 },
}

const assetsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'assets')
const totals = { js: { raw: 0, gzip: 0 }, css: { raw: 0, gzip: 0 } }
const rows = []

for (const name of readdirSync(assetsDir).sort()) {
  if (!/\.(js|css)$/.test(name)) continue
  const raw = readFileSync(join(assetsDir, name))
  const gzip = gzipSync(raw, { level: 9 }).length
  const kind = name.endsWith('.js') ? 'js' : 'css'
  totals[kind].raw += raw.length
  totals[kind].gzip += gzip
  rows.push([name, raw.length, gzip])
}

const kb = (bytes) => (bytes / KB).toFixed(2)

console.log('Bundle size report (dist/assets)')
console.log('')
for (const [name, raw, gzip] of rows) {
  console.log(`${name.padEnd(36)} ${kb(raw).padStart(10)} kB   ${kb(gzip)} kB gzip`)
}
console.log('')

let failures = 0
for (const [kind, budget] of Object.entries(BUDGETS_KB)) {
  const { raw, gzip } = totals[kind]
  const rawOk = raw <= budget.raw * KB
  const gzipOk = gzip <= budget.gzip * KB
  if (!rawOk || !gzipOk) failures += 1
  console.log(
    `${kind.toUpperCase()} total: ${kb(raw)} kB raw / ${kb(gzip)} kB gzip — budget ` +
      `${budget.raw} kB raw / ${budget.gzip} kB gzip [${rawOk && gzipOk ? 'OK' : 'OVER BUDGET'}]`,
  )
}

if (failures > 0) {
  console.error(
    `\nBundle size budget exceeded — remove, lazy-load or vendor-split what grew the bundle.`,
  )
  process.exit(1)
}
