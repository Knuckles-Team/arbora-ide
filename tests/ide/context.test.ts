import { afterEach, describe, expect, it, vi } from 'vitest'
import { CONTEXT_DEBOUNCE_MS, CONTEXT_MAX_BYTES, ContextPublisher, SELECTION_MAX_BYTES, buildContext, type ContextInput } from '../../src/ide/context-publisher'
import { IdeEmitter } from '../../src/ide/events'
import { mountIde } from '../../src/ide'
import { createArboraSource } from '../../src/source'
import { WorkspaceContextSchema } from '../../src/source/records'
import { FakeHost } from '../support-host'

afterEach(() => vi.useRealTimers())

const input = (over: Partial<ContextInput> = {}): ContextInput => ({ activePath: 'src/a.ts', selection: null, cursor: { line: 1, column: 1 }, openPaths: ['src/a.ts'], dirtyPaths: [], ...over })
const bytes = (v: unknown): number => new TextEncoder().encode(JSON.stringify(v)).byteLength

describe('IDE-EDITOR-R004.1', () => {
  // spec: IDE-EDITOR-R004.1
  it('debounced_bounded_snapshot_withholds_secret_paths', async () => {
    const host = new FakeHost({ 'src/a.ts': 'x', '.env': 'K=1' })
    const workspace = host.workspace

    // The snapshot is bounded to 16 KiB; the selection text to 8 KiB; both shed in a fixed order.
    const big = buildContext(workspace, input({ selection: { start: 0, end: 90_000, text: 'é'.repeat(90_000) } }))
    expect(new TextEncoder().encode(big.selection!.text).byteLength).toBeLessThanOrEqual(SELECTION_MAX_BYTES)
    expect(bytes(big)).toBeLessThanOrEqual(CONTEXT_MAX_BYTES)
    const manyFiles = Array.from({ length: 2000 }, (_, i) => `src/dir${i}/file-with-a-long-name-${i}.ts`)
    const wide = buildContext(workspace, input({ openPaths: manyFiles, dirtyPaths: manyFiles, selection: { start: 0, end: 5, text: 'hello' } }))
    expect(bytes(wide)).toBeLessThanOrEqual(CONTEXT_MAX_BYTES)
    // The same input gives the same digest; a changed selection changes it.
    expect(buildContext(workspace, input()).digest).toBe(buildContext(workspace, input()).digest)
    expect(buildContext(workspace, input({ cursor: { line: 2, column: 1 } })).digest).not.toBe(buildContext(workspace, input()).digest)

    // A secret-looking path is withheld: no name in the lists, no selection text, no cursor.
    const secret = buildContext(workspace, input({ activePath: '.env', selection: { start: 0, end: 3, text: 'K=1' }, openPaths: ['.env', 'src/a.ts'], dirtyPaths: ['secrets/id_rsa'] }))
    expect(secret.active_file).toEqual({ withheld: true })
    expect(buildContext(workspace, input({ activePath: null })).active_file).toBeNull() // no active file is still null
    // The marker is a closed type: the record accepts it and refuses any other object in its place.
    expect(WorkspaceContextSchema.safeParse(secret).success).toBe(true)
    expect(WorkspaceContextSchema.safeParse({ ...secret, active_file: { withheld: false } }).success).toBe(false)
    expect(WorkspaceContextSchema.safeParse({ ...secret, active_file: { withheld: true, name: '.env' } }).success).toBe(false)
    expect(secret.selection).toBeNull()
    expect(secret.cursor).toBeNull()
    expect(secret.open_files).toEqual(['src/a.ts'])
    expect(secret.dirty).toEqual([])
    expect(JSON.stringify(secret)).not.toContain('K=1')

    // Debounce: three changes inside 250 ms send one request 250 ms after the last, and the host receives the same snapshot.
    vi.useFakeTimers()
    const emitter = new IdeEmitter()
    const events: unknown[] = []
    emitter.on('context', (e) => void events.push(e.context))
    let current = input()
    const publisher = new ContextPublisher({ workspace, source: createArboraSource(host.transport), emitter, input: () => current })
    publisher.notify()
    await vi.advanceTimersByTimeAsync(100)
    current = input({ cursor: { line: 2, column: 3 } })
    publisher.notify()
    await vi.advanceTimersByTimeAsync(100)
    current = input({ cursor: { line: 3, column: 4 } })
    publisher.notify()
    await vi.advanceTimersByTimeAsync(CONTEXT_DEBOUNCE_MS - 1)
    expect(host.contexts).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(2)
    expect(host.contexts).toHaveLength(1)
    expect(host.contexts[0]).toEqual(events[0])
    expect(host.contexts[0]).toMatchObject({ cursor: { line: 3, column: 4 }, active_file: 'src/a.ts' })
    // An unchanged snapshot is not sent again.
    publisher.notify()
    await vi.advanceTimersByTimeAsync(CONTEXT_DEBOUNCE_MS + 1)
    expect(host.contexts).toHaveLength(1)
    // A door refusal (WORKSPACE_FORBIDDEN) leaves the editor running and logs nothing of the snapshot.
    const refusing = createArboraSource({ invoke: async () => Promise.reject({ code: 'REFUSED', detail: { code: 'WORKSPACE_FORBIDDEN' } }), openChannel: host.transport.openChannel })
    const logs = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const forbidden = new ContextPublisher({ workspace, source: refusing, emitter: new IdeEmitter(), input: () => input() })
    await expect(forbidden.flush()).resolves.toBeUndefined()
    expect(logs).not.toHaveBeenCalled()
    logs.mockRestore()
    publisher.dispose()
    publisher.notify()
    await vi.advanceTimersByTimeAsync(1000)
    expect(host.contexts).toHaveLength(1)
    vi.useRealTimers()

    // Mounted: a secret file open in the editor never reaches the host context.
    const container = document.createElement('div')
    document.body.append(container)
    const handle = mountIde(container, { source: createArboraSource(host.transport), workspaceId: 'ws-1' })
    await handle.open('.env')
    await handle.open('src/a.ts')
    await vi.waitFor(() => expect(host.contexts.length).toBeGreaterThan(1), { timeout: 3000 })
    for (const c of host.contexts) expect(JSON.stringify(c)).not.toContain('.env')
    expect(host.contexts.at(-1)).toMatchObject({ active_file: 'src/a.ts', open_files: ['src/a.ts'] })
    handle.dispose()
    container.remove()
  })
})
