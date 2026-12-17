import { describe, expect, it } from 'vitest'
import { BufferStore } from '../../src/ide/buffer/buffer-store'
import { BUFFER_EVENTS, BUFFER_STATES, bufferEdges, bufferReduce } from '../../src/ide/buffer/buffer-machine'
import { detectEncoding, detectEol, detectIndent } from '../../src/ide/editor/detect'
import { createArboraSource } from '../../src/source'
import { FakeHost } from '../support-host'

const setup = (files: Record<string, string> = { 'a.ts': 'one\ntwo\n' }) => {
  const host = new FakeHost(files)
  const store = new BufferStore(createArboraSource(host.transport).fileStore('ws-1'))
  return { host, store }
}

describe('IDE-EDITOR-R001.1', () => {
  // spec: IDE-EDITOR-R001.1
  it('buffer_machine_every_edge_and_save_conflict_opens_merge', async () => {
    // The pair-by-pair tests are generated from the data-model table in tests/ide/machines.test.ts; the count and the
    // data of a state are checked here.
    expect(bufferEdges()).toHaveLength(17)
    expect(BUFFER_STATES).toHaveLength(6)
    expect(BUFFER_EVENTS).toHaveLength(13)
    expect(bufferReduce({ kind: 'Clean' }, { type: 'Edit', at: 5 })).toEqual({ ok: true, state: { kind: 'Dirty', since: 5 } })
    expect(bufferReduce({ kind: 'Dirty', since: 5 }, { type: 'Edit', at: 9 })).toEqual({ ok: true, state: { kind: 'Dirty', since: 5 } })
    expect(bufferReduce({ kind: 'Saving', since: 5, edited: false }, { type: 'Edit', at: 9 })).toEqual({ ok: true, state: { kind: 'Saving', since: 5, edited: true } })

    // Clean -> Dirty -> Saving -> Clean with If-Match = the revision that was read.
    const { host, store } = setup()
    const states: string[] = []
    store.subscribe((e) => e.type === 'state' && states.push(store.get(e.path)!.state.kind))
    const buffer = await store.open('a.ts')
    expect(buffer.revision).toBe('r1')
    store.edit('a.ts', 'one\nTWO\n')
    await store.save('a.ts')
    const write = host.calls.find((c) => c.op === 'workspace.files.write')!
    expect(write.params).toMatchObject({ path: 'a.ts', content: 'one\nTWO\n', if_match: 'r1' })
    expect(typeof write.params.idempotency_key).toBe('string')
    expect(buffer.state).toEqual({ kind: 'Clean' })
    expect(buffer.revision).toBe('r2')
    expect(states).toEqual(['Dirty', 'Saving', 'Clean'])

    // Saving never loses a later edit: an edit during the save ends in Dirty with that text.
    const slow = setup()
    const b2 = await slow.store.open('a.ts')
    slow.store.edit('a.ts', 'x\n')
    const saving = slow.store.save('a.ts')
    expect(b2.state.kind).toBe('Saving')
    slow.store.edit('a.ts', 'x\ny\n')
    await saving
    expect(b2.state.kind).toBe('Dirty')
    expect(b2.text).toBe('x\ny\n')
    expect(slow.host.files.get('a.ts')!.text).toBe('x\n')

    // A stale If-Match ends in Conflict with the host's text on the other side; the edits stay.
    const c = setup()
    const b3 = await c.store.open('a.ts')
    const conflicts: string[] = []
    c.store.subscribe((e) => e.type === 'conflict' && conflicts.push(e.path))
    c.store.edit('a.ts', 'mine\n')
    c.host.externalWrite('a.ts', 'theirs\n')
    await c.store.save('a.ts')
    expect(b3.state.kind).toBe('Conflict')
    expect(b3.lastError?.code).toBe('FILE_CONFLICT')
    expect(b3.text).toBe('mine\n')
    expect(b3.theirs).toEqual({ text: 'theirs\n', revision: 'r2' })
    expect(conflicts).toEqual(['a.ts']) // the workbench opens the three-way merge view on this event
    // A repeated save in Conflict is illegal and changes nothing.
    await c.store.save('a.ts')
    expect(c.host.files.get('a.ts')!.text).toBe('theirs\n')
    // The person merges and saves on the host's revision.
    c.store.resolveMerge('a.ts', 'theirs\nmine\n')
    expect(b3.state.kind).toBe('Dirty')
    expect(b3.revision).toBe('r2')
    await c.store.save('a.ts')
    expect(b3.state.kind).toBe('Clean')
    expect(c.host.files.get('a.ts')!.text).toBe('theirs\nmine\n')

    // Take theirs reloads the host's version.
    const t = setup()
    const b4 = await t.store.open('a.ts')
    t.store.edit('a.ts', 'mine\n')
    t.host.externalWrite('a.ts', 'theirs\n')
    await t.store.save('a.ts')
    await t.store.takeTheirs('a.ts')
    expect([b4.state.kind, b4.text, b4.revision]).toEqual(['Clean', 'theirs\n', 'r2'])

    // A refusal other than a conflict returns to Dirty and keeps the edit; a deleted file leaves the theirs side empty.
    const f = setup()
    const b5 = await f.store.open('a.ts')
    f.store.edit('a.ts', 'z\n')
    f.host.files.delete('a.ts')
    await f.store.save('a.ts')
    expect([b5.state.kind, b5.lastError?.code, b5.text]).toEqual(['Dirty', 'FILE_NOT_FOUND', 'z\n'])

    // Close: a Clean buffer closes; a Dirty one needs discard.
    const d = setup({ 'a.ts': 'q', 'b.ts': 'w' })
    await d.store.open('a.ts')
    await d.store.open('b.ts')
    d.store.edit('b.ts', 'w2')
    expect(d.store.close('a.ts')).toBe(true)
    expect(d.store.close('b.ts')).toBe(false)
    expect(d.store.dirtyPaths()).toEqual(['b.ts'])
    expect(d.store.discard('b.ts')).toBe(true)
    expect(d.store.all()).toHaveLength(0)
  })

  // spec: IDE-EDITOR-R001.1
  it('external_change_banner_250ms', async () => {
    const { host, store } = setup()
    const events: { type: string; at: number }[] = []
    store.subscribe((e) => events.push({ type: e.type, at: performance.now() }))
    const buffer = await store.open('a.ts')
    // A Clean buffer reloads; our own save (same revision) is ignored.
    host.externalWrite('a.ts', 'changed\n')
    const t0 = performance.now()
    await store.externalChange('a.ts', host.revOf('a.ts'))
    const banner = events.find((e) => e.type === 'external')!
    expect(banner.at - t0).toBeLessThan(250)
    expect([buffer.state.kind, buffer.text, buffer.revision]).toEqual(['Clean', 'changed\n', 'r2'])
    const before = events.length
    await store.externalChange('a.ts', buffer.revision)
    expect(events).toHaveLength(before)
    // A Dirty buffer meets the change as a Conflict.
    store.edit('a.ts', 'mine\n')
    host.externalWrite('a.ts', 'again\n')
    await store.externalChange('a.ts', host.revOf('a.ts'))
    expect(buffer.state.kind).toBe('Conflict')
    expect(buffer.theirs?.text).toBe('again\n')
  })

  it('detects indentation, line ending and encoding and keeps CRLF on save', async () => {
    expect(detectIndent('a\n    b\n    c\n        d\n')).toEqual({ kind: 'spaces', size: 4 })
    expect(detectIndent('a\n\tb\n\tc\n')).toEqual({ kind: 'tabs', size: 4 })
    expect(detectEol('a\r\nb\r\n')).toBe('crlf')
    expect(detectEol('a\nb')).toBe('lf')
    expect(detectEncoding(new TextEncoder().encode('héllo'))).toBe('utf-8')
    expect(detectEncoding(Uint8Array.of(0x68, 0xe9, 0x6c))).toBe('windows-1252')
    expect(detectEncoding(Uint8Array.of(0xef, 0xbb, 0xbf, 0x41))).toBe('utf-8-bom')
    const { host, store } = setup({ 'w.txt': 'a\r\nb\r\n' })
    const b = await store.open('w.txt')
    expect(b.eol).toBe('crlf')
    expect(b.text).toBe('a\nb\n')
    store.edit('w.txt', 'a\nc\n')
    await store.save('w.txt')
    expect(host.files.get('w.txt')!.text).toBe('a\r\nc\r\n')
  })
})
