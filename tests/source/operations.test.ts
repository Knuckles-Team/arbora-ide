import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import type { z } from 'zod'
import { describe, expect, it } from 'vitest'
import { digestOf } from '../../scripts/lib/canonical.mjs'
import { createArboraSource } from '../../src/source'
import { OPERATION_NAMES, REGISTRY_DIGEST } from '../../src/source/operations'
import { RECORD_SCHEMAS, decodeRecord } from '../../src/source/records'
import { RefusalError } from '../../src/source/refusals'
import type { ArboraTransport } from '../../src/source/transport'

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'))
const fixture = read('tests/fixtures/arbora/operations.json')
const lock = read('src/source/registry.lock.json')
const records = read('tests/fixtures/arbora/records.json') as Record<string, Record<string, unknown>>

const transportReturning = (value: unknown): ArboraTransport => ({
  invoke: async () => value,
  openChannel: async () => {
    throw new Error('unused')
  },
})

describe('IDE-PACKAGE-R002.1', () => {
  // spec: IDE-PACKAGE-R002.1
  it('registry_digest_drift_fails_and_records_are_closed', async () => {
    // 43 operations equal to the fixture list.
    expect(lock.operations).toHaveLength(43)
    expect(lock.operations).toEqual(fixture.operations)
    expect([...OPERATION_NAMES].sort()).toEqual(fixture.operations.map((o: { name: string }) => o.name).sort())
    // The digest of the lock, the generated module and the fixture agree; a changed fixture digest fails.
    expect(lock.digest).toBe(digestOf(lock.operations))
    expect(REGISTRY_DIGEST).toBe(lock.digest)
    expect(fixture.digest).toBe(lock.digest)
    const drifted = { ...fixture, digest: '0'.repeat(64) }
    expect(drifted.digest).not.toBe(lock.digest)
    expect(() => execFileSync('node', ['scripts/sync-operations.mjs', '--check'], { stdio: 'pipe' })).not.toThrow()
    // The generated sync refuses a registry whose digest is not its own.
    const bad = new URL('../fixtures/.drift-operations.json', import.meta.url)
    const { writeFileSync, rmSync } = await import('node:fs')
    writeFileSync(bad, JSON.stringify(drifted))
    try {
      expect(() => execFileSync('node', ['scripts/sync-operations.mjs', '--check', bad.pathname], { stdio: 'pipe' })).toThrow()
    } finally {
      rmSync(bad)
    }

    // The ten record fixtures decode.
    expect(Object.keys(RECORD_SCHEMAS)).toHaveLength(10)
    for (const [name, schema] of Object.entries(RECORD_SCHEMAS)) expect(() => decodeRecord(name, schema as z.ZodType, records[name]), name).not.toThrow()

    // Unknown field and wrong schema_version refuse RECORD_INVALID through the source.
    const unknownField = { ...records.FileRead, extra: 1 }
    const wrongVersion = { ...records.FileRead, schema_version: 2 }
    for (const bad of [unknownField, wrongVersion]) {
      const source = createArboraSource(transportReturning(bad))
      const error = (await source.invoke('workspace.files.read', { workspace_id: 'ws-1', path: 'src/main.ts' }).catch((e: unknown) => e)) as RefusalError
      expect(error).toBeInstanceOf(RefusalError)
      expect(error.code).toBe('RECORD_INVALID')
    }
    // A good answer reaches the editor typed.
    const good = await createArboraSource(transportReturning(records.FileRead)).invoke('workspace.files.read', { workspace_id: 'ws-1', path: 'src/main.ts' })
    expect(good.content).toBe('let a = 1;\n')
  })

  it('refuses an operation outside the list and maps a door refusal', async () => {
    const source = createArboraSource(transportReturning({}))
    const error = await (source as unknown as { invoke(op: string, p: object): Promise<unknown> }).invoke('workspace.shell.exec', {}).catch((e: unknown) => e)
    expect((error as RefusalError).code).toBe('OP_NOT_ALLOWED')
    const rejects = createArboraSource({ invoke: async () => Promise.reject({ code: 'REFUSED', detail: { code: 'FILE_CONFLICT' } }), openChannel: async () => Promise.reject(new Error('x')) })
    expect((await rejects.invoke('workspace.get', { workspace_id: 'w' }).catch((e) => e)).code).toBe('FILE_CONFLICT')
  })

  it('a plan operation resolves a preview first and resends with plan_ref and execute', async () => {
    const calls: Record<string, unknown>[] = []
    const transport: ArboraTransport = {
      invoke: async (_op, params) => {
        calls.push(params)
        return params.execute ? { schema_version: 1, ok: true } : { plan_ref: 'p1', summary: 'delete a file', expires_at: '2026-12-17T00:00:00Z' }
      },
      openChannel: async () => Promise.reject(new Error('x')),
    }
    const source = createArboraSource(transport)
    const preview = await source.invoke('workspace.files.delete', { workspace_id: 'w', path: 'a.txt' })
    expect(preview).toMatchObject({ plan_ref: 'p1' })
    await source.execute('workspace.files.delete', { workspace_id: 'w', path: 'a.txt' }, 'p1')
    expect(calls[1]).toMatchObject({ plan_ref: 'p1', execute: true })
  })
})
