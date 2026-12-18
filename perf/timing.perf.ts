// spec: IDE-EDITOR-R007.2
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { injectMemoryHost } from '../e2e/harness/sandbox'
import { recordResult } from './record'

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
const version = `${pkg.version.split('.')[0]}.0.0`
const RUNS = 30

const p95 = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1]

test.describe.configure({ timeout: 300_000 })

test('start_to_first_keystroke_warm_p95_1200ms', async ({ browser, baseURL }) => {
  // Warm: the bundle is in the HTTP cache of the context. The time runs from navigation to the first typed character
  // appearing in the editor.
  const context = await browser.newContext()
  const times: number[] = []
  for (let i = 0; i < RUNS + 1; i++) {
    const page = await context.newPage()
    await injectMemoryHost(page, { 'a.ts': 'const a = 1\n' }, version)
    const started = Date.now()
    await page.goto(`${baseURL}/index.html`)
    await page.locator('.ide-tree [data-path="a.ts"]').click()
    await page.locator('.cm-content').click()
    await page.keyboard.type('x')
    await expect(page.locator('.cm-content')).toContainText('const a = 1x')
    if (i > 0) times.push(Date.now() - started) // the first run warms the cache
    await page.close()
  }
  await context.close()
  recordResult('start_to_first_keystroke_warm_p95_1200ms', { samples: times.length, p95_ms: p95(times), limit_ms: 1200 })
  expect(p95(times), `p95 of ${RUNS} warm starts: ${p95(times)} ms`).toBeLessThanOrEqual(1200)
})

for (const [device, throttle, limit] of [['desktop', 1, 16], ['phone', 4, 50]] as const) {
  test(`key_to_paint_p95_16ms_desktop_50ms_phone [${device}]`, async ({ browser, baseURL }) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    await injectMemoryHost(page, {}, version, { path: 'big.ts', bytes: 1024 * 1024 })
    const cdp = await context.newCDPSession(page)
    await page.goto(`${baseURL}/index.html`)
    await page.locator('.ide-tree [data-path="big.ts"]').click()
    await page.locator('.cm-content').click()
    await expect(page.locator('.cm-content')).toBeVisible()
    // The grammar loads and the first parse runs on the first keys: warm up before the measured runs.
    for (let i = 0; i < 10; i++) await page.keyboard.type('w')
    await page.waitForTimeout(500)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
    // Key to paint: from the keydown in the page to the DOM update that follows it, measured in the page.
    await page.evaluate(() => {
      const w = window as unknown as { __k2p: number[]; __t0: number }
      w.__k2p = []
      const content = document.querySelector('.cm-content')!
      addEventListener('keydown', () => (w.__t0 = performance.now()), true)
      new MutationObserver(() => {
        if (w.__t0) {
          w.__k2p.push(performance.now() - w.__t0)
          w.__t0 = 0
        }
      }).observe(content, { childList: true, subtree: true, characterData: true })
    })
    for (let i = 0; i < RUNS; i++) {
      await page.keyboard.type('a')
      await page.waitForFunction((n) => (window as unknown as { __k2p: number[] }).__k2p.length >= n, i + 1)
    }
    const samples = await page.evaluate(() => (window as unknown as { __k2p: number[] }).__k2p)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    test.info().annotations.push({ type: 'key-to-paint', description: `${device}: p50 ${[...samples].sort((a, b) => a - b)[15].toFixed(1)} ms, p95 ${p95(samples).toFixed(1)} ms, max ${Math.max(...samples).toFixed(1)} ms` })
    recordResult(`key_to_paint_${device}`, { samples: samples.length, p95_ms: p95(samples), limit_ms: limit, cpu_throttle: throttle })
    expect(p95(samples), `key to DOM p95 on ${device} (${throttle}x CPU): ${p95(samples).toFixed(1)} ms`).toBeLessThanOrEqual(limit)
    await context.close()
  })
}
