// ESLint flat config — architecture boundaries + infrastructure-global bans.
//
// Boundaries (eslint-plugin-boundaries v7): layers are declared in
// settings['boundaries/elements']; legal cross-layer imports are `allow`
// policies on the `boundaries/dependencies` rule. `default: 'disallow'` makes
// this a WHITELIST — a cross-layer import is legal only when it matches an
// explicit allow, so a forgotten edge fails loudly instead of slipping through.
// Under the rule's default flags, external (node_modules) deps, same-layer
// (internal) deps, and unknown-target deps auto-pass, so only real cross-zone
// pairs are evaluated.
//
// The composition root / wiring layer (bootstrap, config, configLoader, main)
// is exempt from boundaries on purpose: CLAUDE.md reserves bootstrap.ts as the
// only place allowed to choose concrete adapters. Test files + the test
// harness are exempt too — tests legitimately reach real adapters and fakes.
import js from '@eslint/js'
import boundaries from 'eslint-plugin-boundaries'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'coverage'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },

  // react-refresh/only-export-components guards Fast-Refresh unit purity. Two
  // file kinds intentionally mix components and non-components and are NOT
  // Fast-Refresh units, so they are exempted: feature barrels (pure re-export
  // facades that pair a hook with its components) and the AppContext module
  // (context + its narrow use*() hooks + the provider, deliberately co-located).
  {
    files: ['src/**/index.ts', 'src/shared/appContext.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },

  // --- Architecture layer boundaries (whitelist: default disallow) ---
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/**/*.test.{ts,tsx}',
      'src/test/**',
      // Composition root / wiring layer — the one place allowed to import adapters.
      'src/bootstrap.ts',
      'src/config.ts',
      'src/configLoader.ts',
      'src/main.tsx',
    ],
    plugins: { boundaries },
    settings: {
      // The boundaries rule resolves each import through eslint-import-resolver-node.
      // Its default extensions are only [".mjs",".js",".json",".node"], so an
      // extensionless local import (e.g. "../../adapters/http/agentHttp") would fail
      // to resolve, mark the target as an *unknown local*, and be skipped by the
      // rule's gate (checkUnknownLocals defaults to false) — a silent no-op. Adding
      // the TS extensions makes local imports resolve to their .ts/.tsx files, so
      // cross-zone imports are actually classified and enforced.
      'import/resolver': {
        node: { extensions: ['.ts', '.tsx', '.mts', '.mjs', '.js', '.jsx', '.json', '.node'] },
      },
      'boundaries/elements': [
        { type: 'domain', pattern: ['src/domain/**'] },
        { type: 'schemas', pattern: ['src/schemas/**'] },
        { type: 'ports', pattern: ['src/ports/**'] },
        { type: 'adapters', pattern: ['src/adapters/**'] },
        { type: 'shared', pattern: ['src/shared/**'] },
        { type: 'observability', pattern: ['src/observability/**'] },
        { type: 'app', pattern: ['src/app/**'] },
        { type: 'feature-chat', pattern: ['src/features/chat/**'] },
        { type: 'feature-health', pattern: ['src/features/health/**'] },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          // v7 object selectors (warning-free): `from` is an element selector, each
          // `allow` entry a dependency selector scoped by `to`.
          policies: [
            // schemas: leaf data contracts — import nothing internal (zod/stdlib auto-pass).
            // domain: pure logic — may use the data contracts.
            {
              from: { element: { type: 'domain' } },
              allow: [{ to: { element: { type: 'schemas' } } }],
            },
            // ports: interfaces — may reference domain + the schemas they contract on.
            {
              from: { element: { type: 'ports' } },
              allow: [
                { to: { element: { type: 'domain' } } },
                { to: { element: { type: 'schemas' } } },
              ],
            },
            // adapters: implement ports — ports/domain/schemas/shared; never app or features.
            {
              from: { element: { type: 'adapters' } },
              allow: [
                { to: { element: { type: 'ports' } } },
                { to: { element: { type: 'domain' } } },
                { to: { element: { type: 'schemas' } } },
                { to: { element: { type: 'shared' } } },
              ],
            },
            // shared: primitives + AppContext — ports/domain/schemas; never adapters/app/features.
            {
              from: { element: { type: 'shared' } },
              allow: [
                { to: { element: { type: 'ports' } } },
                { to: { element: { type: 'domain' } } },
                { to: { element: { type: 'schemas' } } },
              ],
            },
            // observability: pure helpers — domain + schemas only.
            {
              from: { element: { type: 'observability' } },
              allow: [
                { to: { element: { type: 'domain' } } },
                { to: { element: { type: 'schemas' } } },
              ],
            },
            // app: thin delivery layer — composes features + shared; the (exempt) root owns adapters.
            {
              from: { element: { type: 'app' } },
              allow: [
                { to: { element: { type: 'feature-chat' } } },
                { to: { element: { type: 'feature-health' } } },
                { to: { element: { type: 'shared' } } },
                { to: { element: { type: 'domain' } } },
                { to: { element: { type: 'schemas' } } },
                { to: { element: { type: 'ports' } } },
              ],
            },
            // features: vertical slices — shared/ports/domain/schemas; never adapters, app, or a peer feature.
            {
              from: { element: { type: 'feature-chat' } },
              allow: [
                { to: { element: { type: 'shared' } } },
                { to: { element: { type: 'ports' } } },
                { to: { element: { type: 'domain' } } },
                { to: { element: { type: 'schemas' } } },
              ],
            },
            {
              from: { element: { type: 'feature-health' } },
              allow: [
                { to: { element: { type: 'shared' } } },
                { to: { element: { type: 'ports' } } },
                { to: { element: { type: 'domain' } } },
                { to: { element: { type: 'schemas' } } },
              ],
            },
          ],
        },
      ],
    },
  },

  // --- Ban infrastructure globals outside adapters / the wiring layer / tests ---
  // Components, hooks, features, ports, domain and shared go through ports and
  // never call fetch / localStorage / console / window.location / Date.now directly.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/adapters/**',
      'src/bootstrap.ts',
      'src/config.ts',
      'src/configLoader.ts',
      'src/main.tsx',
      'src/test/**',
      'src/**/*.test.{ts,tsx}',
    ],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'use the http port (useHttp())' },
        { name: 'localStorage', message: 'use the storage port (useStorage())' },
        { name: 'console', message: 'use the Logger port (useLogger())' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.name='window'][property.name='location']",
          message: 'use a navigation port',
        },
        {
          selector: "MemberExpression[object.name='Date'][property.name='now']",
          message: 'use the clock port',
        },
      ],
    },
  },
)
