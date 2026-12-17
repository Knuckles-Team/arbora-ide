import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountIde } from '../../src/ide'
import { createArboraSource } from '../../src/source'
import { FakeHost } from '../support-host'

afterEach(() => vi.useRealTimers())

describe('IDE-PACKAGE-R003.2', () => {
  // spec: IDE-PACKAGE-R003.2
  it('reserved_shortcut_reaches_host_and_escape_twice_exits', async () => {
    const host = new FakeHost({ 'a.ts': 'one\n' })
    const container = document.createElement('div')
    document.body.append(container)
    const outer: KeyboardEvent[] = []
    document.body.addEventListener('keydown', (e) => outer.push(e))
    // The host list merges with the one the served workspace.capabilities.get answer carries.
    const handle = mountIde(container, { source: createArboraSource(host.transport), workspaceId: 'ws-1', keymap: { reserved: ['Mod-k'] } })
    await handle.open('a.ts')
    const { EditorView } = await import('@codemirror/view')
    const content = container.querySelector('.cm-content') as HTMLElement
    const view = EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!
    view.focus()
    expect(container.contains(document.activeElement)).toBe(true)

    // A host listener receives Mod-k with defaultPrevented false.
    const chord = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })
    content.dispatchEvent(chord)
    expect(outer).toContain(chord)
    expect(chord.defaultPrevented).toBe(false)

    // Two Escape presses 300 ms apart fire focus-exit and the focus leaves the editor.
    vi.useFakeTimers()
    const exits: Event[] = []
    document.body.addEventListener('arbora-ide:focus-exit', (e) => exits.push(e))
    const esc = () => content.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    esc()
    vi.advanceTimersByTime(300)
    esc()
    expect(exits).toHaveLength(1)
    expect(container.contains(document.activeElement)).toBe(false)

    // Two presses 900 ms apart do not.
    view.focus()
    esc()
    vi.advanceTimersByTime(900)
    esc()
    expect(exits).toHaveLength(1)
    expect(container.contains(document.activeElement)).toBe(true)
    // A third press inside the window after the second counts: the sequence is a pair, not a trap.
    vi.advanceTimersByTime(300)
    esc()
    expect(exits).toHaveLength(2)

    // Tab is never intercepted outside the editor text: the tree buttons keep native focus order.
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    container.querySelector('.ide-tree')!.dispatchEvent(tab)
    expect(tab.defaultPrevented).toBe(false)
    handle.dispose()
    container.remove()
  })
})
