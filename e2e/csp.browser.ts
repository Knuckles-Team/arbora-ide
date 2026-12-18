// spec: IDE-PACKAGE-R001.2
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const records = JSON.parse(readFileSync('tests/fixtures/arbora/records.json', 'utf8')) as Record<string, Record<string, unknown>>
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
const NONCE = 'bm9uY2UtZm9yLXRoZS1lMmU'

test('editor_and_terminal_run_under_style_src_self_and_nonce_with_no_violation', async ({ page, baseURL }) => {
  const violations: string[] = []
  page.on('console', (m) => {
    if (m.text().includes('Content Security Policy')) violations.push(m.text())
  })
  await page.addInitScript(
    ({ ws, caps, file, open, nonce, version, entry }) => {
      const w = window as unknown as Record<string, unknown>
      w.__violations = []
      document.addEventListener('securitypolicyviolation', (e) => (w.__violations as string[]).push(`${e.violatedDirective}: ${e.blockedURI} ${e.sample}`))
      const handle = (kind: string) => ({
        info: { ...open, kind },
        send: () => undefined,
        onFrame: () => () => undefined,
        onDrop: () => () => undefined,
        reopen: async () => undefined,
        close: () => undefined,
      })
      w.arboraIdeHost = {
        bundleVersion: version,
        platform: { kind: 'web' },
        cspNonce: nonce,
        transport: {
          invoke: async (op: string) => {
            if (op === 'workspace.list') return { schema_version: 1, workspaces: [ws] }
            if (op === 'workspace.capabilities.get') return caps
            if (op === 'workspace.files.list') return { schema_version: 1, entries: [entry], next_cursor: null }
            if (op === 'workspace.files.stat') return entry
            if (op === 'workspace.files.read') return file
            throw { code: 'REFUSED', detail: { code: 'CAPABILITY_ABSENT' } }
          },
          openChannel: async (kind: string) => handle(kind),
        },
      }
    },
    { ws: records.Workspace, caps: records.WorkspaceCapabilities, file: records.FileRead, open: records.ChannelOpen, nonce: NONCE, entry: records.FileEntry, version: `${pkg.version.split('.')[0]}.0.0` },
  )
  // The page is served under `style-src 'self' 'nonce-...'`: no inline style without the nonce is allowed.
  await page.goto(`${baseURL}/index.html?csp=${NONCE}`)
  await expect(page.locator('.ide-tree [data-path="main.ts"]')).toBeVisible()
  await page.locator('.ide-tree [data-path="main.ts"]').click()
  await expect(page.locator('.cm-content')).toContainText('let a = 1;')
  await page.evaluate(() => (window as unknown as { arboraIde: { dispatch(a: object): void } }).arboraIde.dispatch({ type: 'panel.show', panel: 'terminal' }))
  await page.locator('.ide-terminal-new').click()
  await expect(page.locator('.xterm')).toBeVisible()
  // Every style element the page holds carries the nonce, and the browser reported no violation.
  const unmarked = await page.evaluate((nonce) => [...document.querySelectorAll('style')].filter((s) => s.getAttribute('nonce') !== nonce && s.nonce !== nonce).length, NONCE)
  expect(unmarked).toBe(0)
  expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([])
  expect(violations).toEqual([])
})
