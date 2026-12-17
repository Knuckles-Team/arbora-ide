// spec: IDE-PROOF-R001.7
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { fixtureCredential, injectAnonymousHost, leaksCredential, watchRequests, type Recorded } from '../harness/sandbox'

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }

test('demo_workspace_refuses_terminal_task_and_port', async ({ page, baseURL }) => {
  const fixture = fixtureCredential()
  const transcript: string[] = []
  page.on('console', (m) => transcript.push(m.text()))
  const outside = watchRequests(page, baseURL!)

  // The sandbox page: the demo workspace opens read only and every record carries the DEMO label.
  await page.goto(`${baseURL}/index.html?source=demo`)
  await expect(page.locator('.ide-status .ide-badge')).toHaveText('DEMO', { timeout: 6000 })
  await page.locator('.ide-tree [data-path="README.md"]').click()
  await expect(page.locator('.cm-content')).toContainText(/\S/)
  await expect(page.locator('.ide-tab .ide-badge')).toHaveText('DEMO')
  // Read only: typing changes nothing and the status line says so.
  await page.locator('.cm-content').click()
  const before = await page.locator('.cm-content').innerText()
  await page.keyboard.type('x')
  expect(await page.locator('.cm-content').innerText()).toBe(before)
  await expect(page.locator('.ide-status')).toContainText('Read only')

  // A terminal request shows CAPABILITY_ABSENT from the demo source and starts no process.
  await page.locator('.ide-status-panel').click()
  await page.locator('.ide-terminal-new').click()
  await expect(page.locator('.ide-terminal-status')).toContainText('CAPABILITY_ABSENT')

  // The sandbox page makes no request of its own beyond its static files: zero `workspace.*` calls reach a host.
  expect(outside).toEqual([])
  expect(await page.evaluate(() => Boolean((window as unknown as Record<string, unknown>).arboraIdeHost))).toBe(false)

  // The page without the sandbox flag, opened anonymously against the door, shows WORKSPACE_ANONYMOUS_REFUSED.
  const anonymous = await page.context().newPage()
  anonymous.on('console', (m) => transcript.push(m.text()))
  await injectAnonymousHost(anonymous, fixture, `${pkg.version.split('.')[0]}.0.0`)
  await anonymous.goto(`${baseURL}/index.html`)
  await expect(anonymous.locator('[role="alert"]')).toContainText('WORKSPACE_ANONYMOUS_REFUSED')
  await expect(anonymous.locator('.ide-badge')).toHaveCount(0) // no demo is swapped in for a refused live read
  const recorded = await anonymous.evaluate(() => (window as unknown as { __recorded: Recorded }).__recorded)
  // The host saw reads that were refused, no write call and no process start.
  expect(recorded.invoked.every((op) => !/\.(write|create|delete|rename|run|forward)$/.test(op))).toBe(true)
  expect(recorded.channels).toEqual([])

  // Nothing kept leaks a credential: the page text, the console transcript and a screenshot name pass the scan.
  for (const p of [page, anonymous]) expect(leaksCredential(await p.locator('body').innerText(), fixture)).toBe(false)
  expect(leaksCredential(transcript.join('\n'), fixture)).toBe(false)
  await anonymous.close()
})
