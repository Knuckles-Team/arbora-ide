import { describe, expect, it } from 'vitest'
import { fuzzyScore } from '../../src/ide/commands/fuzzy'
import { CommandRegistry } from '../../src/ide/commands/registry'
import { mountIde } from '../../src/ide'
import { createArboraSource } from '../../src/source'
import { FakeHost } from '../support-host'

const until = async (check: () => boolean, ms = 3000) => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 5))
  }
}

const key = (target: Element, init: KeyboardEventInit): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(e)
  return e
}
const type = (input: HTMLInputElement, text: string): void => {
  input.value = text
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
const rows = (c: Element): string[] => [...c.querySelectorAll('.ide-palette-row')].map((r) => r.firstChild?.textContent ?? '')

function setup(files: Record<string, string>, tune?: (h: FakeHost) => void, options: { keymap?: { reserved: string[] } } = {}) {
  const host = new FakeHost(files)
  tune?.(host)
  const container = document.createElement('div')
  document.body.append(container)
  const handle = mountIde(container, { source: createArboraSource(host.transport), workspaceId: 'ws-1', ...options })
  return { host, container, handle, root: () => container.querySelector('.ide') as HTMLElement, input: () => container.querySelector('.ide-palette-input') as HTMLInputElement }
}

describe('IDE-EDITOR-R001.5', () => {
  // spec: IDE-EDITOR-R001.5
  it('palette_filters_runs_and_respects_reserved_shortcuts', async () => {
    expect(fuzzyScore('xyz', 'abc')).toBeNull()
    expect(fuzzyScore('sb', 'src/b.ts')!).toBeGreaterThan(fuzzyScore('sb', 'src/aaaab.ts')!)
    const reg = new CommandRegistry()
    reg.register({ id: 'a', title: 'Alpha', run: () => undefined })
    reg.register({ id: 'b', title: 'Beta', run: () => undefined, enabled: () => false })
    expect(reg.search('').map((c) => c.id)).toEqual(['a', 'b'])
    expect(await reg.run('b')).toBe(false)
    expect(await reg.run('missing')).toBe(false)

    const files: Record<string, string> = { 'README.md': 'x\n', 'src/app.ts': 'export function main() {}\nexport function other() {}\n\n\nconst z = 1\n', 'src/util/strings.ts': 'x', 'docs/guide.md': 'x' }
    for (let i = 0; i < 1500; i++) files[`gen/f${String(i).padStart(4, '0')}.txt`] = 'x'
    const { host, container, handle, root, input } = setup(files, (h) => (h.profiles = ['default', 'compact-keys']), { keymap: { reserved: ['Mod-g'] } })
    await handle.open('README.md')
    await handle.open('src/app.ts')
    await until(() => host.calls.some((c) => c.op === 'workspace.capabilities.get'))
    await new Promise((r) => setTimeout(r, 30))

    // The palette opens on its chord in well under 100 ms, with every command listed, and filters as the person types.
    const started = performance.now()
    const open = key(root(), { key: 'p', ctrlKey: true, shiftKey: true })
    expect(open.defaultPrevented).toBe(true)
    expect(container.querySelector('.ide-palette')!.hasAttribute('hidden')).toBe(false)
    expect(performance.now() - started).toBeLessThan(100)
    expect(document.activeElement).toBe(input())
    expect(rows(container)).toContain('Save file')
    type(input(), '>wrap')
    expect(rows(container)[0]).toBe('Toggle word wrap')
    type(input(), '>keymap')
    expect(rows(container)).toEqual(['Keymap profile: default', 'Keymap profile: compact-keys'])

    // Enter runs the chosen command; Escape closes and focus returns to the editor.
    key(input(), { key: 'ArrowDown' })
    key(input(), { key: 'Enter' })
    expect(container.querySelector('.ide-palette')!.hasAttribute('hidden')).toBe(true)
    await until(() => (container.querySelector('.ide-banner')?.textContent ?? '').includes('compact-keys'))
    expect(container.contains(document.activeElement)).toBe(true)
    root().dispatchEvent(new KeyboardEvent('keydown', { key: 'P', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }))
    key(input(), { key: 'Escape' })
    expect(container.querySelector('.ide-palette')!.hasAttribute('hidden')).toBe(true)

    // A command run through the palette changes the editor: Save writes the buffer through If-Match.
    const { EditorView } = await import('@codemirror/view')
    const view = EditorView.findFromDOM(container.querySelector('.ide-editor-host[data-path="src/app.ts"] .cm-editor') as HTMLElement)!
    view.dispatch({ changes: { from: 0, insert: '// c\n' }, userEvent: 'input.type' })
    key(root(), { key: 'p', ctrlKey: true, shiftKey: true })
    type(input(), '>save')
    key(input(), { key: 'Enter' })
    await until(() => host.calls.some((c) => c.op === 'workspace.files.write'))

    // Quick open ranks recent files first and filters by fuzzy match.
    key(root(), { key: 'p', ctrlKey: true })
    expect(rows(container)[0]).toBe('src/app.ts')
    expect(rows(container)[1]).toBe('README.md')
    key(input(), { key: 'Escape' })
    // The tree lists loaded pages only: expand the directories first.
    for (const dir of ['src', 'src/util', 'gen']) {
      ;(container.querySelector(`.ide-tree [data-path="${dir}"]`) as HTMLElement).click()
      await until(() => container.querySelector(`.ide-tree [data-path^="${dir}/"]`) !== null)
    }
    key(root(), { key: 'p', ctrlKey: true })
    type(input(), 'strs')
    expect(rows(container)[0]).toBe('src/util/strings.ts')
    // A file on a further page is found: the palette lists the next page with workspace.files.list.
    type(input(), 'f1400')
    await until(() => rows(container).includes('gen/f1400.txt'))
    expect(host.calls.some((c) => c.op === 'workspace.files.list' && c.params.cursor === '1000')).toBe(true)
    key(input(), { key: 'Enter' })
    await until(() => handle.getState().activePath === 'gen/f1400.txt')

    // Go to line and go to symbol.
    await handle.open('src/app.ts')
    key(root(), { key: 'p', ctrlKey: true, shiftKey: true })
    type(input(), ':5')
    expect(rows(container)).toEqual(['Go to line 5'])
    key(input(), { key: 'Enter' })
    await until(() => container.querySelector('.ide-status')?.textContent?.includes('Ln 5') ?? false)
    key(root(), { key: 'p', ctrlKey: true, shiftKey: true })
    type(input(), '@oth')
    await until(() => rows(container).includes('other'))
    key(input(), { key: 'Enter' })
    await until(() => container.querySelector('.ide-status')?.textContent?.includes('Ln 3') ?? false)

    // A reserved chord reaches the host: the keymap reserves Mod-g, so go to line is not opened and the event is not prevented.
    const reserved = key(root(), { key: 'g', ctrlKey: true })
    expect(reserved.defaultPrevented).toBe(false)
    expect(container.querySelector('.ide-palette')!.hasAttribute('hidden')).toBe(true)
    // The served reserved list merges in: a chord the host reports as reserved is never taken either.
    handle.dispose()
    container.remove()

    const served = setup({ 'a.ts': 'x' }, (h) => (h.reserved = ['Mod-p']))
    await served.handle.open('a.ts')
    await until(() => served.host.calls.some((c) => c.op === 'workspace.capabilities.get'))
    await new Promise((r) => setTimeout(r, 30))
    const chord = key(served.root(), { key: 'p', ctrlKey: true })
    expect(chord.defaultPrevented).toBe(false)
    expect(served.container.querySelector('.ide-palette')!.hasAttribute('hidden')).toBe(true)
    served.handle.dispose()
    served.container.remove()
  }, 30_000)
})
