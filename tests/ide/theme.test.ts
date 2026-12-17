import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { mountIde } from '../../src/ide'
import { createDemoSource } from '../../src/source'
import { schemeOf } from '../../src/ide/theme'

const themeCss = readFileSync(join(process.cwd(), 'src/ide/theme.css'), 'utf8')
const tmp = mkdtempSync(join(tmpdir(), 'ide-style-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

/** The `--ide-*` values of one scheme block of theme.css. */
function tokens(scheme: string): Record<string, string> {
  const block = new RegExp(`\\.ide\\[data-theme='${scheme}'\\]\\s*\\{([^}]*)\\}`).exec(themeCss)![1]
  return Object.fromEntries([...block.matchAll(/(--ide-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('IDE-PACKAGE-R003.1', () => {
  // spec: IDE-PACKAGE-R003.1
  it('tokens_drive_three_schemes_and_no_colour_literals', async () => {
    const style = document.createElement('style')
    style.textContent = themeCss
    document.head.append(style)
    const container = document.createElement('div')
    document.body.append(container)
    const handle = mountIde(container, { source: createDemoSource() })
    const root = await waitFor(() => container.querySelector('.ide') as HTMLElement | null)

    // The host changes data-theme on the container; the editor repaints without a reload, three times over.
    const seen: string[] = []
    for (const scheme of ['light', 'dark', 'high-contrast']) {
      container.setAttribute('data-theme', scheme)
      await waitFor(() => (root.dataset.theme === scheme ? true : null))
      seen.push(getComputedStyle(root).getPropertyValue('--ide-editor-bg').trim())
      expect(seen.at(-1)).toBe(tokens(scheme)['--ide-editor-bg'])
    }
    expect(new Set(seen).size).toBe(3)
    // The dispatch route does the same, and an unknown value falls back to light.
    handle.dispatch({ type: 'theme', theme: 'dark' })
    expect(root.dataset.theme).toBe('dark')
    expect(handle.getState().theme).toBe('dark')
    container.setAttribute('data-theme', 'nonsense')
    expect(schemeOf('nonsense')).toBe('light')
    await waitFor(() => (root.dataset.theme === 'light' ? true : null))
    // A host token on the container wins over the fallback: set on the root's cascade.
    root.style.setProperty('--ide-editor-bg', '#123456')
    expect(getComputedStyle(root).getPropertyValue('--ide-editor-bg').trim()).toBe('#123456')

    // The high-contrast scheme meets 7:1 for every text pair.
    const hc = tokens('high-contrast')
    for (const [fg, bg] of [['--ide-editor-fg', '--ide-editor-bg'], ['--ide-gutter-fg', '--ide-gutter-bg'], ['--ide-panel-fg', '--ide-panel-bg'], ['--ide-status-fg', '--ide-status-bg'], ['--ide-badge-fg', '--ide-badge-bg'], ['--ide-accent-fg', '--ide-accent']]) {
      expect(ratio(hc[fg], hc[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(7)
    }
    handle.dispose()
    container.remove()

    // A fixture with #fff under src/ide/ fails stylelint; theme.css itself passes.
    const fixture = join(tmp, 'src/ide')
    execFileSync('mkdir', ['-p', fixture])
    writeFileSync(join(fixture, 'bad.css'), '.a { color: #fff; }\n')
    writeFileSync(join(fixture, 'bad2.css'), '.a { background: rgb(0 0 0); border-color: red; }\n')
    writeFileSync(join(fixture, 'good.css'), '.a { color: var(--ide-editor-fg); }\n')
    const lint = (file: string): { status: number; out: string } => {
      try {
        return { status: 0, out: execFileSync('npx', ['stylelint', '--config', join(process.cwd(), 'stylelint.config.mjs'), file], { cwd: process.cwd(), encoding: 'utf8', stdio: 'pipe' }) }
      } catch (e) {
        const err = e as { status: number; stdout: string; stderr: string }
        return { status: err.status, out: err.stdout + err.stderr }
      }
    }
    expect(lint(join(fixture, 'bad.css')).status).toBe(2)
    const bad2 = lint(join(fixture, 'bad2.css'))
    expect(bad2.status).toBe(2)
    expect(bad2.out).toContain('function-disallowed-list')
    expect(bad2.out).toContain('color-named')
    expect(lint(join(fixture, 'good.css')).status).toBe(0)
    expect(lint('src/ide/theme.css').status).toBe(0)
    expect(lint('src/ide/ide.css').status).toBe(0)
  }, 60_000)
})

async function waitFor<T>(read: () => T | null, ms = 3000): Promise<T> {
  const end = Date.now() + ms
  for (;;) {
    const value = read()
    if (value) return value
    if (Date.now() > end) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 5))
  }
}
