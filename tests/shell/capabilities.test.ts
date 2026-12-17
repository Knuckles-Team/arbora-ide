import { describe, expect, it } from 'vitest'
import { FALLBACKS, KEY_ROW_KEYS } from '../../src/ide/fallbacks'
import { createShellRuntime } from '../../src/ide/shell'
import { SHELL_CAPABILITIES, type ShellBridge } from '../../src/ide/types'
import { mountIde } from '../../src/ide'
import { createArboraSource } from '../../src/source'
import { FakeHost } from '../support-host'

const wait = async (check: () => boolean, ms = 3000) => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 5))
  }
}

const memoryStore = (): NonNullable<ShellBridge['durableStore']> => {
  const m = new Map<string, Uint8Array>()
  return { get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v), delete: async (k) => void m.delete(k), list: async (p) => [...m.keys()].filter((k) => k.startsWith(p)), quota: async () => ({ used: 0, cap: 1 }) }
}

/** A bridge that declares all seven capabilities and records every call. */
function fullBridge(calls: string[]): ShellBridge {
  return {
    capabilities: { keyRow: true, durableStore: true, biometric: true, voice: true, share: true, filePicker: true, clipboard: true },
    keyRow: { show: () => void calls.push('keyRow.show'), hide: () => void calls.push('keyRow.hide'), onKey: () => (calls.push('keyRow.onKey'), () => void calls.push('keyRow.off')) },
    durableStore: memoryStore(),
    biometric: { prompt: async () => (calls.push('biometric'), true) },
    voice: { start: async () => (calls.push('voice'), () => undefined) },
    share: { share: async () => void calls.push('share') },
    filePicker: { pick: async () => (calls.push('filePicker'), []) },
    clipboard: { readText: async () => '', writeText: async (t) => void calls.push(`clipboard:${t}`) },
  }
}

describe('IDE-PACKAGE-R003.3', () => {
  // spec: IDE-PACKAGE-R003.3
  it('each_absent_capability_has_one_declared_fallback', async () => {
    // With an empty bridge, each of the seven capabilities rejects SHELL_CAPABILITY_ABSENT on a direct call.
    const empty = createShellRuntime({ capabilities: { keyRow: false, durableStore: false, biometric: false, voice: false, share: false, filePicker: false, clipboard: false } })
    const notices: string[] = []
    empty.onFallback((c, text) => notices.push(`${c}:${text}`))
    expect(SHELL_CAPABILITIES).toHaveLength(7)
    for (const c of SHELL_CAPABILITIES) {
      await expect(empty.call(c, async () => undefined), c).rejects.toMatchObject({ state: { code: 'SHELL_CAPABILITY_ABSENT' } })
      expect(() => empty.use(c), c).toThrow()
      expect(FALLBACKS[c].length).toBeGreaterThan(10)
    }
    // Each fallback is reported once, with its listed text.
    expect(notices).toEqual(SHELL_CAPABILITIES.map((c) => `${c}:${FALLBACKS[c]}`))
    // No bridge at all is the same as an empty one.
    await expect(createShellRuntime(undefined).call('voice', async () => 1)).rejects.toMatchObject({ state: { code: 'SHELL_CAPABILITY_ABSENT' } })
    // A flag that says present with the member missing is absent.
    expect(createShellRuntime({ capabilities: { ...fullBridge([]).capabilities } }).has('share')).toBe(false)

    // The editor applies the fallbacks: store in memory, share copies through the page clipboard.
    const written: string[] = []
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t), readText: async () => '' } })
    const rt = createShellRuntime(undefined)
    const store = rt.store()
    await store.put('k', new Uint8Array([1]))
    expect(await store.get('k')).toEqual(new Uint8Array([1]))
    await rt.shareText({ title: 'a.ts', text: 'src/a.ts' })
    expect(written).toEqual(['src/a.ts'])
    expect(rt.fallbacksUsed()).toEqual(['durableStore', 'share', 'clipboard'])

    // With a full bridge, no fallback runs and each call reaches the host.
    const calls: string[] = []
    const full = createShellRuntime(fullBridge(calls))
    full.onFallback((c) => calls.push(`FALLBACK ${c}`))
    await full.call('biometric', (b) => b.prompt('elevate'))
    await full.call('voice', (v) => v.start(() => undefined))
    await full.call('filePicker', (f) => f.pick({ multiple: false }))
    await full.shareText({ title: 't', text: 'x' })
    await full.copyText('y')
    await full.store().put('a', new Uint8Array())
    expect(calls).toEqual(['biometric', 'voice', 'filePicker', 'share', 'clipboard:y'])
    expect(full.fallbacksUsed()).toEqual([])
    expect(written).toEqual(['src/a.ts'])
  })

  // spec: IDE-PACKAGE-R003.3
  it('the_editor_shows_a_notice_and_the_in_page_key_row_when_the_shell_is_empty', async () => {
    const host = new FakeHost({ 'a.ts': 'one\n' })
    const written: string[] = []
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t), readText: async () => '' } })
    const container = document.createElement('div')
    document.body.append(container)
    const handle = mountIde(container, { source: createArboraSource(host.transport), workspaceId: 'ws-1', layout: 'compact' })
    await handle.open('a.ts')
    // Compact layout with no keyRow: the in-page key row is rendered, and the notice is visible.
    expect([...container.querySelectorAll('.ide-keyrow button')].map((b) => (b as HTMLElement).dataset.key)).toEqual([...KEY_ROW_KEYS])
    expect(container.querySelector('.ide-notices')?.textContent).toContain(FALLBACKS.keyRow)
    expect(container.querySelector('.ide-notices')?.textContent).toContain(FALLBACKS.durableStore)
    // A key row button sends the key to the editor: Tab indents the selected line.
    const { EditorView } = await import('@codemirror/view')
    const view = EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!
    ;(container.querySelector('.ide-keyrow [data-key="Tab"]') as HTMLElement).click()
    expect(view.state.doc.toString()).not.toBe('one\n')
    // Share copies the path through the page clipboard and says so.
    ;(container.querySelector('.ide-share') as HTMLElement).click()
    await wait(() => written.length === 1)
    expect(written).toEqual(['a.ts'])
    await wait(() => (container.querySelector('.ide-banner')?.textContent ?? '').includes('Share: done.'))
    handle.dispose()

    // With a host key row the page renders none of its own and hands the host the layout.
    const calls: string[] = []
    const withRow = mountIde(container, { source: createArboraSource(host.transport), workspaceId: 'ws-1', layout: 'compact', shell: fullBridge(calls) })
    await withRow.open('a.ts')
    expect(calls).toContain('keyRow.show')
    expect(container.querySelectorAll('.ide-keyrow button')).toHaveLength(0)
    withRow.dispose()
    expect(calls).toContain('keyRow.hide')
    container.remove()
  })
})
