import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { digestOf } from '../../scripts/lib/canonical.mjs'
import { allRefusalStates, createArboraSource, describeRefusal, mapRefusal, redactPath, redactText, refusalState } from '../../src/source'
import { REFUSAL_CODES, REFUSAL_DIGEST } from '../../src/source/refusal-codes.gen'
import { FileReadSchema, decodeRecord } from '../../src/source/records'

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'))
const registry = read('tests/fixtures/scion/refusal-registry.json') as { codes: { code: string; meaning: string }[] }
const lock = read('src/source/refusals.lock.json') as { digest: string; codes: { code: string }[] }
const words = (s: string) => s.trim().split(/\s+/).length

describe('IDE-PACKAGE-R002.4', () => {
  // spec: IDE-PACKAGE-R002.4
  it('no_credential_reaches_the_page', async () => {
    // The lock follows the registry fixture: same digest, same code names; a drift fails.
    const sorted = [...registry.codes].sort((a, b) => a.code.localeCompare(b.code))
    expect(lock.digest).toBe(digestOf(sorted))
    expect(REFUSAL_DIGEST).toBe(lock.digest)
    expect(lock.codes.map((c) => c.code)).toEqual(sorted.map((c) => c.code))
    expect([...REFUSAL_CODES]).toEqual(sorted.map((c) => c.code))
    expect(digestOf([...sorted.slice(1)])).not.toBe(lock.digest)

    // Each locked code maps to a state of 20 words or fewer.
    const states = allRefusalStates()
    expect(states).toHaveLength(registry.codes.length)
    for (const s of states) {
      expect(words(s.message), s.code).toBeLessThanOrEqual(20)
      expect(s.state.length, s.code).toBeGreaterThan(0)
    }
    // A code outside the registry maps to the fallback state, which shows the code and the fixed text.
    const outside = refusalState('SOMETHING_NEW')
    expect(outside.message).toContain('The door refused this request.')
    expect(outside.message).toContain('SOMETHING_NEW')
    expect(refusalState('not a code with /secrets/id_rsa').code).toBe('[unknown code]')

    // Transport mapping.
    expect(mapRefusal({ code: 'UNAVAILABLE' }).code).toBe('CLIENT_UNAVAILABLE')
    expect(mapRefusal({ code: 'TIMEOUT' }).retryable).toBe(true)
    expect(mapRefusal({ code: 'REFUSED', detail: { code: 'FILE_CONFLICT' } }).code).toBe('FILE_CONFLICT')

    // A credential-shaped string built at run time and a `.env` path never appear in any output.
    const credential = ['sk', 'live', Math.random().toString(36).slice(2, 12)].join('-') + 'A'.repeat(24)
    const secretPath = ['config', '.env'].join('/')
    const sink: string[] = []
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void sink.push(a.map(String).join(' '))))
    const live = createArboraSource({
      invoke: async () => Promise.reject({ code: 'REFUSED', detail: { code: 'PATH_READ_DENIED', message: `${secretPath} ${credential}` } }),
      openChannel: async () => Promise.reject({ code: 'REFUSED', detail: { code: 'CHANNEL_LIMIT', message: credential } }),
    })
    const emitted: string[] = []
    const e1 = await live.invoke('workspace.files.read', { workspace_id: 'w', path: secretPath }).catch((e) => e)
    emitted.push(e1.message, JSON.stringify(e1.state), describeRefusal(e1.state, secretPath))
    const e2 = await live.openChannel('terminal', { workspace_id: 'w' }).catch((e) => e)
    emitted.push(e2.message, JSON.stringify(e2.state))
    spies.forEach((s) => s.mockRestore())
    for (const text of [...emitted, ...sink]) {
      expect(text).not.toContain(credential)
      expect(text).not.toContain('.env')
    }
    expect(describeRefusal(e1.state, secretPath)).toContain('[secret path]')

    // Path redaction: `.env`, `*.pem`, `id_rsa*`, `secrets/**`.
    for (const p of ['.env', 'a/.env.local', 'keys/server.pem', '.ssh/id_rsa', '.ssh/id_rsa.pub', 'secrets/db.txt', 'app/secrets/x']) expect(redactPath(p), p).toBe('[secret path]')
    for (const p of ['src/main.ts', 'environment.md', 'docs/secretary.md']) expect(redactPath(p), p).toBe(p)
    expect(redactText('failed to read config/.env now')).toBe('failed to read [secret path] now')

    // A record with a `token` field refuses RECORD_INVALID, as do secret, password and authorization.
    const good = { schema_version: 1, path: 'a', offset: 0, length: 0, content: '', encoding: 'utf-8', binary: false, rev: 'r', next_offset: null }
    expect(() => decodeRecord('FileRead', FileReadSchema, good)).not.toThrow()
    for (const field of ['token', 'secret', 'password', 'authorization']) {
      expect(() => decodeRecord('FileRead', FileReadSchema, { ...good, [field]: 'x' }), field).toThrowError(/RECORD_INVALID/)
    }
    const viaSource = createArboraSource({ invoke: async () => ({ ok: 1, nested: { token: credential } }), openChannel: async () => Promise.reject(new Error('x')) })
    const e3 = await viaSource.invoke('workspace.trust.get', { workspace_id: 'w' }).catch((e) => e)
    expect(e3.code).toBe('RECORD_INVALID')
    expect(e3.message).not.toContain(credential)
  })
})
