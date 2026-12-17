// spec: IDE-PACKAGE-R001.4
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const records = JSON.parse(readFileSync('tests/fixtures/arbora/records.json', 'utf8')) as Record<string, unknown>
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }

test('embed_page_boots_demo_without_host_and_live_with_injected_transport', async ({ page, baseURL }) => {
  const violations: string[] = []
  page.on('console', (m) => {
    if (m.text().includes('Content Security Policy')) violations.push(m.text())
  })

  // 1. No host: the page waits 2000 ms, then shows the labelled demo and calls no transport.
  const started = Date.now()
  await page.goto(`${baseURL}/index.html`)
  await expect(page.locator('.ide')).toHaveCount(0)
  await expect(page.locator('.ide-status .ide-badge')).toHaveText('DEMO', { timeout: 6000 })
  expect(Date.now() - started).toBeGreaterThanOrEqual(1900)
  await expect(page.locator('.ide-tree [data-path="README.md"]')).toBeVisible()
  // The demo opens a file read-only in a real editor.
  await page.locator('.ide-tree [data-path="src/greet.ts"], .ide-tree [data-path="src"]').first().click()
  await page.locator('.ide-tree [data-path="src/greet.ts"]').click()
  await expect(page.locator('.cm-content')).toContainText('export function greet')
  await expect(page.locator('.ide-tab .ide-badge')).toHaveText('DEMO')
  // The page opens no socket and sends no request: connect-src is none.
  expect(await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => (e as PerformanceResourceTiming).initiatorType === 'fetch').length)).toBe(0)

  // 2. A host injects a stub transport: the page calls workspace.list and workspace.capabilities.get.
  await page.addInitScript(
    ({ ws, caps, version }) => {
      const calls: string[] = []
      ;(window as unknown as Record<string, unknown>).__calls = calls
      ;(window as unknown as Record<string, unknown>).arboraIdeHost = {
        bundleVersion: version,
        platform: { kind: 'web' },
        transport: {
          invoke: async (op: string) => {
            calls.push(op)
            if (op === 'workspace.list') return { schema_version: 1, workspaces: [ws] }
            if (op === 'workspace.capabilities.get') return caps
            if (op === 'workspace.files.list') return { schema_version: 1, entries: [], next_cursor: null }
            throw { code: 'REFUSED', detail: { code: 'CAPABILITY_ABSENT' } }
          },
          openChannel: async () => {
            throw { code: 'REFUSED', detail: { code: 'CAPABILITY_ABSENT' } }
          },
        },
      }
      ;(window as unknown as Record<string, unknown>).__events = []
      window.addEventListener('arbora-ide:connection', (e) => ((window as unknown as { __events: unknown[] }).__events.push((e as CustomEvent).detail)))
    },
    { ws: records.Workspace, caps: records.WorkspaceCapabilities, version: `${pkg.version.split('.')[0]}.0.0` },
  )
  await page.goto(`${baseURL}/index.html`)
  await expect(page.locator('.ide')).toBeVisible({ timeout: 1500 }) // no wait: the host object exists at load
  await expect.poll(() => page.evaluate(() => (window as unknown as { __calls: string[] }).__calls)).toEqual(expect.arrayContaining(['workspace.list', 'workspace.capabilities.get']))
  await expect(page.locator('.ide-badge')).toHaveCount(0)
  // A `connection` event reaches a window listener as `arbora-ide:connection`.
  await expect.poll(() => page.evaluate(() => (window as unknown as { __events: unknown[] }).__events)).toContainEqual({ state: 'Online' })
  // `window.arboraIde.dispatch` applies a `theme` action.
  await page.evaluate(() => (window as unknown as { arboraIde: { dispatch(a: object): void } }).arboraIde.dispatch({ type: 'theme', theme: 'dark' }))
  await expect(page.locator('.ide')).toHaveAttribute('data-theme', 'dark')
  expect(await page.evaluate(() => (window as unknown as { arboraIde: { getState(): { theme: string } } }).arboraIde.getState().theme)).toBe('dark')

  // 3. A host with another major sees the refusal and no live data.
  await page.addInitScript(() => {
    ;(window as unknown as { arboraIdeHost: { bundleVersion: string } }).arboraIdeHost.bundleVersion = '9.0.0'
  })
  await page.goto(`${baseURL}/index.html`)
  await expect(page.locator('[role="alert"]')).toContainText('HOST_CONTRACT_UNSUPPORTED')
  await expect(page.locator('.ide')).toHaveCount(0)

  expect(violations).toEqual([])
})
