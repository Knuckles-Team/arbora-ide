/**
 * @file playwright.config.ts
 * @description The browser suites run against the built embed page, served from `dist/embed` on a free loopback port.
 */
import { createServer } from 'node:net'
import { defineConfig } from '@playwright/test'

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address()
      probe.close(() => (address && typeof address === 'object' ? resolve(address.port) : reject(new Error('no free port'))))
    })
  })
}

process.env.IDE_E2E_PORT ??= String(await freePort())
const port = Number(process.env.IDE_E2E_PORT)

export default defineConfig({
  testDir: 'e2e',
  testMatch: ['**/*.browser.ts'],
  workers: 1,
  timeout: 60_000,
  // IDE_E2E_CHROMIUM points at an installed browser binary when the one Playwright expects is not downloaded.
  use: { baseURL: `http://127.0.0.1:${port}`, launchOptions: process.env.IDE_E2E_CHROMIUM ? { executablePath: process.env.IDE_E2E_CHROMIUM } : {} },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: `node e2e/serve.mjs ${port}`,
    url: `http://127.0.0.1:${port}/index.html`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
