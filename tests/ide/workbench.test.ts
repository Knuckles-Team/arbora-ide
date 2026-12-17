import { describe, expect, it } from 'vitest'
import { mountIde, type ShellBridge } from '../../src/ide'
import { createArboraSource, createDemoSource } from '../../src/source'
import { FakeHost } from '../support-host'

const until = async (check: () => boolean, ms = 3000) => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 5))
  }
}

const bridge = (): { shell: ShellBridge; store: Map<string, Uint8Array> } => {
  const store = new Map<string, Uint8Array>()
  const shell: ShellBridge = {
    capabilities: { keyRow: false, durableStore: true, biometric: false, voice: false, share: false, filePicker: false, clipboard: false },
    durableStore: {
      get: async (k) => store.get(k) ?? null,
      put: async (k, v) => void store.set(k, v),
      delete: async (k) => void store.delete(k),
      list: async (p) => [...store.keys()].filter((k) => k.startsWith(p)),
      quota: async () => ({ used: 0, cap: 1 << 20 }),
    },
  }
  return { shell, store }
}

const mount = (host: FakeHost, shell?: ShellBridge) => {
  const container = document.createElement('div')
  document.body.append(container)
  const handle = mountIde(container, { source: createArboraSource(host.transport), workspaceId: host.workspace.id, shell })
  return { container, handle }
}

const listCalls = (host: FakeHost) => host.calls.filter((c) => c.op === 'workspace.files.list').map((c) => `${c.params.path}|${c.params.cursor ?? ''}`)

describe('IDE-EDITOR-R001.6', () => {
  // spec: IDE-EDITOR-R001.6
  it('tree_pages_lazily_layout_persists_per_workspace', async () => {
    const files: Record<string, string> = { 'a.ts': 'const a = 1\n', 'secret/.env': 'K=1\n', '.env': 'K=1\n' }
    for (let i = 0; i < 1200; i++) files[`big/f${String(i).padStart(4, '0')}.txt`] = 'x'
    const one = new FakeHost(files, { id: 'ws-1' })
    const two = new FakeHost({ 'b.ts': 'let b\n' }, { id: 'ws-2' })
    const { shell, store } = bridge()

    const first = mount(one, shell)
    await until(() => first.container.querySelector('[data-path="a.ts"]') !== null)
    // Only the first page of the root loads; nothing under `big` yet.
    expect(listCalls(one)).toEqual(['|'])
    expect(first.container.querySelectorAll('[data-path^="big/"]')).toHaveLength(0)

    // Expanding `big` loads its first page of 1000 entries and offers the next one.
    ;(first.container.querySelector('[data-path="big"]') as HTMLElement).click()
    await until(() => first.container.querySelectorAll('[data-path^="big/"]').length === 1000)
    expect(listCalls(one)).toEqual(['|', 'big|'])
    const more = first.container.querySelector('.ide-tree-more') as HTMLElement
    more.click()
    await until(() => first.container.querySelectorAll('[data-path^="big/"]').length === 1200)
    expect(listCalls(one)).toEqual(['|', 'big|', 'big|1000'])
    expect(first.container.querySelector('.ide-tree-more')).toBeNull()

    // A tab opens from the tree; the status line shows the workspace, the branch and the buffer facts.
    ;(first.container.querySelector('[data-path="a.ts"]') as HTMLElement).click()
    await until(() => first.container.querySelector('.ide-tab') !== null)
    expect(first.handle.getState().openPaths).toEqual(['a.ts'])
    expect(first.container.querySelector('.ide-status')?.textContent).toMatch(/org\/app.*main.*Online.*Ln 1, Col 1.*LF.*UTF-8/)
    // A secret path never reaches the saved layout.
    ;(first.container.querySelector('[data-path=".env"]') as HTMLElement).click()
    await until(() => first.handle.getState().openPaths.length === 2)

    // Resize the tree in the first workspace with the keyboard on the splitter.
    const splitter = first.container.querySelector('.ide-splitter-tree') as HTMLElement
    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect((first.container.querySelector('.ide') as HTMLElement).style.getPropertyValue('--ide-tree-width')).toBe('256px')
    await until(() => store.has('ide.layout.ws-1'))
    const saved = new TextDecoder().decode(store.get('ide.layout.ws-1')!)
    expect(JSON.parse(saved)).toEqual({ schema_version: 1, workspace_id: 'ws-1', panel_sizes: { tree: 256, panel: 220 }, open_paths: ['a.ts'], keymap_profile: 'default' })
    expect(saved).not.toContain('const a')
    expect(saved).not.toContain('.env')
    first.handle.dispose()
    first.container.remove()

    // The other workspace keeps its own layout.
    const second = mount(two, shell)
    await until(() => second.container.querySelector('[data-path="b.ts"]') !== null)
    expect((second.container.querySelector('.ide') as HTMLElement).style.getPropertyValue('--ide-tree-width')).toBe('240px')
    expect(second.handle.getState().openPaths).toEqual([])
    second.handle.dispose()
    second.container.remove()

    // The first workspace comes back with its width and its tab.
    const again = mount(one, shell)
    await until(() => again.handle.getState().openPaths.length === 1)
    expect((again.container.querySelector('.ide') as HTMLElement).style.getPropertyValue('--ide-tree-width')).toBe('256px')
    expect(again.handle.getState().openPaths).toEqual(['a.ts'])
    again.handle.dispose()
    again.container.remove()
  })

  // spec: IDE-EDITOR-R001.6
  it('shows_each_refusal_of_the_row_as_a_worded_state', async () => {
    const host = new FakeHost({ 'a.ts': 'x' })
    // WORKSPACE_NOT_FOUND: the workspace is missing or belongs to another tenant.
    const container = document.createElement('div')
    document.body.append(container)
    const handle = mountIde(container, { source: createArboraSource(host.transport), workspaceId: 'other-tenant' })
    await expect(handle.open('a.ts')).rejects.toMatchObject({ code: 'WORKSPACE_NOT_FOUND' })
    expect(handle.getState().refusal?.code).toBe('WORKSPACE_NOT_FOUND')
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('WORKSPACE_NOT_FOUND')
    handle.dispose()

    // WORKSPACE_FORBIDDEN from the door.
    const forbidden = mountIde(container, {
      source: createArboraSource({ invoke: async () => Promise.reject({ code: 'REFUSED', detail: { code: 'WORKSPACE_FORBIDDEN' } }), openChannel: async () => Promise.reject({ code: 'UNAVAILABLE' }) }),
    })
    await expect(forbidden.open('a.ts')).rejects.toMatchObject({ code: 'WORKSPACE_FORBIDDEN' })
    forbidden.dispose()

    // PATH_ESCAPE shows in the banner and opens no tab.
    const demo = mountIde(container, { source: createDemoSource() })
    await demo.open('../outside.txt')
    expect(container.querySelector('.ide-banner')?.textContent).toContain('PATH_ESCAPE')
    expect(demo.getState().openPaths).toEqual([])
    // The demo shows its label on the status line and on every tab.
    await demo.open('README.md')
    expect(container.querySelector('.ide-status')?.textContent).toContain('DEMO')
    expect(container.querySelector('.ide-tab .ide-badge')?.textContent).toBe('DEMO')
    demo.dispose()
    container.remove()
  })

  // spec: IDE-EDITOR-R001.1
  it('a_conflict_opens_the_merge_view_and_a_watch_event_reloads_a_clean_buffer', async () => {
    const host = new FakeHost({ 'a.ts': 'one\n' })
    const { container, handle } = mount(host)
    await handle.open('a.ts')
    await until(() => host.watches.has(''))
    // A change on the host while the buffer is Clean reloads it and says so.
    host.externalWrite('a.ts', 'two\n')
    host.watchEvent('', { type: 'changed', path: 'a.ts', rev: host.revOf('a.ts') })
    await until(() => container.querySelector('.cm-content')?.textContent === 'two')
    expect(container.querySelector('.ide-banner')?.textContent).toContain('a.ts changed on the host')
    // WATCH_OVERFLOW sends a rescan: the tree lists the directory again and the buffer checks itself.
    host.externalWrite('a.ts', 'three\n')
    host.watchEvent('', { type: 'overflow' })
    await until(() => container.querySelector('.cm-content')?.textContent === 'three')
    expect(container.querySelector('.ide-banner')?.textContent).toContain('WATCH_OVERFLOW')
    // Our own edit is saved with If-Match; a stale revision opens the merge view with every edit kept.
    const { EditorView } = await import('@codemirror/view')
    const view = EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!
    view.dispatch({ changes: { from: 0, insert: 'mine ' }, userEvent: 'input.type' })
    host.externalWrite('a.ts', 'theirs\n')
    container.querySelector('.ide')!.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }))
    await until(() => container.querySelector('.ide-merge') !== null)
    expect(container.querySelector('.ide-banner')?.textContent).toContain('FILE_CONFLICT')
    expect(view.state.doc.toString()).toBe('mine three\n')
    // "Take host version" drops the edits and reloads the host text; the merge view closes.
    ;(container.querySelectorAll('.ide-merge-actions button')[2] as HTMLElement).click()
    await until(() => container.querySelector('.ide-merge') === null)
    expect(view.state.doc.toString()).toBe('theirs\n')
    // A reserved chord reaches the host: the editor does not save on it.
    handle.dispose()
    container.remove()
  })
})

describe('IDE-PACKAGE-R003.2', () => {
  // spec: IDE-EDITOR-R001.1
  it('a_reserved_chord_is_left_to_the_host_and_ctrl_s_saves_otherwise', async () => {
    const host = new FakeHost({ 'a.ts': 'one\n' })
    const container = document.createElement('div')
    document.body.append(container)
    const handle = mountIde(container, { source: createArboraSource(host.transport), workspaceId: 'ws-1', platform: { kind: 'web', reservedShortcuts: ['Mod-s'] } })
    await handle.open('a.ts')
    const { EditorView } = await import('@codemirror/view')
    const view = EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!
    view.dispatch({ changes: { from: 0, insert: 'x' }, userEvent: 'input.type' })
    const press = () => {
      const e = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true })
      container.querySelector('.ide')!.dispatchEvent(e)
      return e
    }
    const reserved = press()
    expect(reserved.defaultPrevented).toBe(false)
    expect(host.calls.some((c) => c.op === 'workspace.files.write')).toBe(false)
    handle.dispose()
    // Without the reservation the same chord saves.
    const free = mountIde(container, { source: createArboraSource(host.transport), workspaceId: 'ws-1' })
    await free.open('a.ts')
    const v2 = EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!
    v2.dispatch({ changes: { from: 0, insert: 'y' }, userEvent: 'input.type' })
    expect(press().defaultPrevented).toBe(true)
    await until(() => host.calls.some((c) => c.op === 'workspace.files.write'))
    expect(host.files.get('a.ts')!.text).toBe('yone\n')
    free.dispose()
    container.remove()
  })
})
