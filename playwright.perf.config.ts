/**
 * @file playwright.perf.config.ts
 * @description The timing budgets of IDE-EDITOR-R007.2 (start to first keystroke, key to paint on desktop and on the
 * phone profile). They run on the reference host with `pnpm run test:perf`, never in the unit or e2e suite: a timing
 * budget measured on a loaded host is not a result. Each run writes a host record next to the numbers.
 */
import { defineConfig } from '@playwright/test'
import base from './playwright.config'

export default defineConfig({ ...base, testDir: 'perf', testMatch: ['**/*.perf.ts'], timeout: 300_000 })
