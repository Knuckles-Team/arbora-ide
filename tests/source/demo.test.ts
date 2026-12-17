import { describe, expect, it, vi } from 'vitest'
import { createArboraSource, createDemoSource, DEMO_LABEL, DEMO_WORKSPACE_ID } from '../../src/source'
import { OPERATIONS } from '../../src/source/operations'
import { FileListSchema, FileReadSchema, WorkspaceSchema, decodeRecord } from '../../src/source/records'

describe('IDE-PACKAGE-R002.3', () => {
  // spec: IDE-PACKAGE-R002.3
  it('demo_is_labelled_read_only_and_never_a_fallback', async () => {
    const demo = createDemoSource()
    expect(demo.isDemo).toBe(true)
    expect(DEMO_LABEL).toBe('DEMO')

    // The demo reads: about a dozen files, every answer a closed record.
    const ws = decodeRecord('Workspace', WorkspaceSchema, (await demo.invoke('workspace.get', { workspace_id: DEMO_WORKSPACE_ID })))
    expect(ws.id).toBe('demo')
    const root = decodeRecord('FileList', FileListSchema, await demo.invoke('workspace.files.list', { workspace_id: 'demo', path: '' }))
    expect(root.entries.map((e) => e.name)).toContain('README.md')
    const read = decodeRecord('FileRead', FileReadSchema, await demo.invoke('workspace.files.read', { workspace_id: 'demo', path: 'src/greet.ts' }))
    expect(read.content).toContain('greet')
    await expect(demo.invoke('workspace.files.read', { workspace_id: 'demo', path: 'nope.ts' })).rejects.toMatchObject({ code: 'FILE_NOT_FOUND' })
    await expect(demo.invoke('workspace.files.list', { workspace_id: 'demo', path: '../x' })).rejects.toMatchObject({ code: 'PATH_ESCAPE' })

    // Every write operation refuses PATH_WRITE_DENIED; files.write names its worded state.
    await expect(demo.invoke('workspace.files.write', { workspace_id: 'demo', path: 'a', content: '', if_match: 'x', idempotency_key: 'k' })).rejects.toMatchObject({ code: 'PATH_WRITE_DENIED' })
    for (const op of OPERATIONS.filter((o) => o.scope === 'workspace:write' && o.effect === 'write')) {
      await expect(demo.invoke(op.name, { workspace_id: 'demo' } as never), op.name).rejects.toMatchObject({ code: 'PATH_WRITE_DENIED' })
    }
    // A terminal, a task or a port refuses CAPABILITY_ABSENT.
    await expect(demo.openChannel('terminal', {})).rejects.toMatchObject({ code: 'CAPABILITY_ABSENT' })
    for (const op of ['workspace.tasks.run', 'workspace.ports.forward', 'workspace.channel.open'] as const) {
      await expect(demo.invoke(op, { workspace_id: 'demo' } as never)).rejects.toMatchObject({ code: 'CAPABILITY_ABSENT' })
    }
    await expect(demo.fileStore('demo').write('a', 'x', 'r', 'k')).rejects.toMatchObject({ code: 'PATH_WRITE_DENIED' })
  })

  // spec: IDE-PACKAGE-R002.3
  it('a_failed_live_read_shows_the_refusal_and_never_calls_the_demo', async () => {
    const demo = createDemoSource()
    const spy = vi.spyOn(demo, 'invoke')
    const live = createArboraSource({
      invoke: async () => Promise.reject({ code: 'REFUSED', detail: { code: 'WORKSPACE_NOT_FOUND' } }),
      openChannel: async () => Promise.reject({ code: 'UNAVAILABLE' }),
    })
    const error = await live.fileStore('ws-1').read('src/main.ts').catch((e) => e)
    expect(error.code).toBe('WORKSPACE_NOT_FOUND')
    expect(error.state.message.split(/\s+/).length).toBeLessThanOrEqual(20)
    expect(live.isDemo).toBe(false)
    expect(spy).not.toHaveBeenCalled()
  })
})
