import pluginJs from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import { defineConfig } from 'eslint/config'
import type { Linter } from 'eslint'

const NETWORK_MESSAGE = 'The editor and the source never call the network. The host injects the transport.'

type Pattern = { group: string[]; message: string }

const NETWORK_IMPORTS: Pattern[] = [
  { group: ['node:*'], message: 'The editor and the source run in the browser; no Node built-ins.' },
  { group: ['react', 'react-dom', 'react/*', 'react-dom/*'], message: 'The editor holds no UI framework.' },
  { group: ['axios'], message: NETWORK_MESSAGE },
]

/** Every runtime part of `.config/upstream.json`: one adapter module per part (IDE-PACKAGE-R001.5). */
const PART_IMPORTS: Pattern[] = [
  { group: ['@codemirror/*', '@lezer/*', '@xterm/*', 'yjs', 'y-*'], message: 'UPSTREAM_SEAM: a runtime part is imported only by src/ide/adapters/ (IDE-PACKAGE-R001.5).' },
]

/** The rule block `networkFree`: the editor and the source never touch the network (IDE-PACKAGE-R001.3). */
export const networkFree: Linter.Config = {
  files: ['src/ide/**/*.ts', 'src/source/**/*.ts'],
  rules: {
    'no-restricted-globals': [
      'error',
      ...['fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest', 'Request'].map((name) => ({ name, message: NETWORK_MESSAGE })),
    ],
    'no-restricted-properties': ['error', { object: 'navigator', property: 'sendBeacon', message: NETWORK_MESSAGE }],
    'no-restricted-imports': ['error', { patterns: [...NETWORK_IMPORTS, ...PART_IMPORTS] }],
  },
}

/** The rule block `partsOnlyInAdapters`: a runtime part is imported only inside `src/ide/adapters/` (IDE-PACKAGE-R001.5). */
export const partsOnlyInAdapters: Linter.Config = {
  files: ['src/embed/**/*.ts', 'src/bin/**/*.ts'],
  rules: {
    'no-restricted-imports': ['error', { patterns: PART_IMPORTS }],
  },
}

/** Adapters may import their part; they stay network free. */
const adapters: Linter.Config = {
  files: ['src/ide/adapters/**/*.ts'],
  rules: {
    'no-restricted-imports': ['error', { patterns: NETWORK_IMPORTS }],
  },
}

export default defineConfig(
  { ignores: ['**/dist/**', '**/build/**', 'node_modules/**', 'specs/**', 'public/**', 'test-results/**', 'playwright-report/**'] },
  pluginJs.configs.recommended,
  tseslint.configs.recommended,
  { linterOptions: { reportUnusedDisableDirectives: 'off' } },
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] } },
  { files: ['tests/**/*.ts', 'e2e/**/*.ts', 'perf/**/*.ts'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
  networkFree,
  partsOnlyInAdapters,
  adapters,
)
