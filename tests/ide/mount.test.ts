import { EditorView } from '@codemirror/view'
import { describe, expect, it, vi } from 'vitest'
import { liveEditorViews } from '../../src/ide/adapters/editor-core'
import { liveTerminals } from '../../src/ide/adapters/terminal'
import { mountIde, type IdeEventName } from '../../src/ide'
import { createArboraSource, createDemoSource } from '../../src/source'
import { FakeHost } from '../support-host'

const until = async (check: () => boolean, ms = 2000) => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 5))
  }
}

describe('IDE-PACKAGE-R001.2', () => {
  // spec: IDE-PACKAGE-R001.2
  it('mount_returns_handle_and_dispose_releases_everything', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const live = new Set<unknown>()
    const add = container.addEventListener.bind(container)
    const remove = container.removeEventListener.bind(container)
    vi.spyOn(container, 'addEventListener').mockImplementation(((t: string, fn: unknown, o?: unknown) => (live.add(`${t}:${String(fn)}`), add(t, fn as EventListener, o as boolean))) as never)
    vi.spyOn(container, 'removeEventListener').mockImplementation(((t: string, fn: unknown, o?: unknown) => (live.delete(`${t}:${String(fn)}`), remove(t, fn as EventListener, o as boolean))) as never)
    const handle = mountIde(container, { source: createDemoSource() })

    // `on('connection')` fires when the workspace opens; getState shows the demo workspace.
    const seen: Partial<Record<IdeEventName, unknown>> = {}
    const names: IdeEventName[] = ['context', 'dirty', 'review', 'connection', 'detach', 'confirm']
    for (const name of names) handle.on(name, ((payload: unknown) => void (seen[name] = payload)) as never)
    await handle.open('src/greet.ts')
    await until(() => seen.connection !== undefined)
    expect(seen.connection).toEqual({ state: 'Online' })
    const state = handle.getState()
    expect(state.isDemo).toBe(true)
    expect(state.workspace?.id).toBe('demo')
    expect(state.activePath).toBe('src/greet.ts')
    expect(container.textContent).toContain('DEMO')
    expect(liveEditorViews()).toBe(1)

    // The other five events reach their listeners with their listed payload keys.
    await until(() => seen.context !== undefined, 1500) // debounced 250 ms after the file opened
    expect(Object.keys(seen.context as object).sort()).toEqual(['context'])
    expect(Object.keys((seen.context as { context: object }).context)).toContain('digest')
    const workbenchHandle = handle as unknown as { dispatch: typeof handle.dispatch }
    // dirty: the live test below edits a buffer; the demo is read-only, so check the live source for `dirty`.
    // detach: a desktop host sees the Detach button.
    // confirm and review: raised by plan-confirmed deletes and `review.open`; the live source covers them.
    expect(workbenchHandle.dispatch).toBeTypeOf('function')

    // dispatch: theme, panel.show, platform.update and connection.update change the snapshot.
    handle.dispatch({ type: 'theme', theme: 'dark' })
    handle.dispatch({ type: 'panel.show', panel: 'terminal' })
    handle.dispatch({ type: 'connection.update', online: false })
    expect(handle.getState().theme).toBe('dark')
    expect(handle.getState().panel).toBe('terminal')
    expect(handle.getState().connection).toBe('Offline')
    expect((seen.connection as { state: string }).state).toBe('Offline')
    expect(container.querySelector('.ide')?.getAttribute('data-theme')).toBe('dark')

    // dispose leaves zero views, zero terminals and no listener on the container; a second dispose does nothing.
    handle.dispose()
    expect(liveEditorViews()).toBe(0)
    expect(liveTerminals()).toBe(0)
    expect(container.querySelector('.ide')).toBeNull()
    expect(container.children).toHaveLength(0)
    expect(live.size).toBe(0)
    expect(() => handle.dispose()).not.toThrow()
    handle.dispatch({ type: 'theme', theme: 'light' })
    container.remove()
  })

  // spec: IDE-PACKAGE-R001.2
  it('the_live_events_dirty_detach_confirm_and_review_carry_their_payload_keys', async () => {
    const host = new FakeHost({ 'a.ts': 'one\n', 'd.txt': 'gone\n' })
    const original = host.transport.invoke
    host.transport.invoke = async (op, params) => {
      if (op === 'workspace.files.delete') {
        host.calls.push({ op, params })
        if (params.execute) {
          host.files.delete(String(params.path))
          return { schema_version: 1, ok: true }
        }
        return { plan_ref: 'plan-1', summary: 'Delete d.txt', expires_at: '2026-12-17T01:00:00Z' }
      }
      if (op === 'workspace.changeset.get') {
        return { schema_version: 1, id: 'dr1', workspace_id: 'ws-1', base_revision: 'abc', author: { kind: 'agent', id: 'run' }, state: 'Open', reason: 'x', spec_rows: [], hunk_count: 2, hunks: [] }
      }
      return original(op, params)
    }
    const container = document.createElement('div')
    document.body.append(container)
    const handle = mountIde(container, { source: createArboraSource(host.transport), platform: { kind: 'desktop' } })
    const events: Record<string, unknown[]> = { dirty: [], detach: [], confirm: [], review: [] }
    for (const name of ['dirty', 'detach', 'confirm', 'review'] as const) handle.on(name, ((p: unknown) => (events[name].push(p), name === 'confirm' ? true : undefined)) as never)
    await handle.open('a.ts')

    // dirty: an edit by a person raises `dirty` with the paths.
    const view = EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!
    view.dispatch({ changes: { from: 0, insert: 'x' }, userEvent: 'input.type' })
    await until(() => events.dirty.length > 0)
    expect(events.dirty.at(-1)).toEqual({ paths: ['a.ts'] })

    // detach: the desktop host sees a Detach button on the Terminal panel.
    handle.dispatch({ type: 'panel.show', panel: 'terminal' })
    ;(container.querySelector('.ide-terminal-detach') as HTMLElement).click()
    expect(events.detach).toEqual([{ panel: 'terminal' }])

    // review: `review.open` fetches the draft and raises `review`.
    handle.dispatch({ type: 'review.open', draft: 'dr1' })
    await until(() => events.review.length > 0)
    expect(events.review[0]).toEqual({ workspace_id: 'ws-1', draft_id: 'dr1', hunk_count: 2 })

    // confirm: Delete in the tree asks the host; the host answers with `confirm.result`.
    const row = container.querySelector('[data-path="d.txt"]') as HTMLElement
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
    await until(() => events.confirm.length > 0)
    const ask = events.confirm[0] as { id: string }
    expect(Object.keys(ask).sort()).toEqual(['expires_at', 'id', 'op', 'plan_ref', 'summary'])
    expect(host.files.has('d.txt')).toBe(true)
    handle.dispatch({ type: 'confirm.result', id: ask.id, approved: true })
    await until(() => !host.files.has('d.txt'))
    expect(host.calls.filter((c) => c.op === 'workspace.files.delete').map((c) => c.params.execute)).toEqual([undefined, true])
    handle.dispose()
    container.remove()
  })
})
