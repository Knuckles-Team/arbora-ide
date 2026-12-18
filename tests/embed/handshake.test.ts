import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { HOST_CONTRACT_MAJOR } from '../../src/ide'
import { boot } from '../../src/embed/boot'
import { checkHandshake, majorOf } from '../../src/embed/handshake'
import type { EmbedHost } from '../../src/embed/host'
import { readHost } from '../../src/embed/host'
import type { ArboraTransport } from '../../src/source'
import { FakeHost } from '../support-host'

const fixture = (name: string): Record<string, unknown> => JSON.parse(readFileSync(join(process.cwd(), `tests/fixtures/host/${name}.json`), 'utf8'))

const spyTransport = (): ArboraTransport & { calls: string[] } => {
  const host = new FakeHost({ 'a.ts': 'x' })
  const calls: string[] = []
  return {
    calls,
    invoke: async (op, params) => {
      calls.push(op)
      return host.transport.invoke(op, params)
    },
    openChannel: (kind, params) => host.transport.openChannel(kind, params),
  }
}

const hostFrom = (name: string, transport: ArboraTransport): EmbedHost => ({ ...(fixture(name) as unknown as EmbedHost), transport })

const win = (host?: EmbedHost): Window => {
  const w = window as Window & { arboraIdeHost?: EmbedHost }
  w.arboraIdeHost = host
  return w
}

describe('IDE-PACKAGE-R003.4', () => {
  // spec: IDE-PACKAGE-R003.4
  it('unsupported_contract_and_foreign_origin_refuse', async () => {
    // The constant is the major of the package version.
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { version: string }
    expect(Number.isInteger(HOST_CONTRACT_MAJOR)).toBe(true)
    expect(HOST_CONTRACT_MAJOR).toBe(majorOf(pkg.version))

    const here = { origin: 'http://localhost' }
    const matching = { ...hostFrom('full-bridge', spyTransport()), bundleVersion: `${HOST_CONTRACT_MAJOR}.4.1` }
    expect(checkHandshake(matching, here)).toEqual({ ok: true })
    const wrong = checkHandshake(hostFrom('wrong-major', spyTransport()), here)
    expect(wrong).toMatchObject({ ok: false, code: 'HOST_CONTRACT_UNSUPPORTED' })
    expect(JSON.stringify(wrong)).toContain('2.0.0')
    const foreign = hostFrom('foreign-origin', spyTransport())
    expect(checkHandshake({ ...foreign, bundleVersion: `${HOST_CONTRACT_MAJOR}.0.0` }, here)).toMatchObject({ ok: false, code: 'HOST_ORIGIN_REFUSED' })
    expect(checkHandshake({ ...foreign, bundleVersion: `${HOST_CONTRACT_MAJOR}.0.0` }, { origin: 'https://host.example' })).toEqual({ ok: true })
    // An ancestor outside the declared list refuses even when the page origin is declared.
    expect(checkHandshake({ ...foreign, bundleVersion: `${HOST_CONTRACT_MAJOR}.0.0` }, { origin: 'https://host.example', ancestorOrigins: ['https://other.example'] })).toMatchObject({ code: 'HOST_ORIGIN_REFUSED' })
    expect(majorOf('not-a-version')).toBeNaN()
    expect(checkHandshake({ ...matching, bundleVersion: 'garbage' }, here)).toMatchObject({ code: 'HOST_CONTRACT_UNSUPPORTED' })

    // A matching host mounts live; the page calls the transport.
    const live = spyTransport()
    const container = document.createElement('div')
    document.body.append(container)
    const ok = await boot(win({ ...matching, transport: live }), container, 10)
    expect(ok.mode).toBe('live')
    await vi.waitFor(() => expect(live.calls).toContain('workspace.list'))
    await vi.waitFor(() => expect(live.calls).toContain('workspace.capabilities.get'))
    if (ok.mode === 'live') ok.handle.dispose()

    // Neither refusal calls the transport, mounts a source or mounts the demo.
    for (const [name, verdict] of [['wrong-major', 'HOST_CONTRACT_UNSUPPORTED'], ['foreign-origin', 'HOST_ORIGIN_REFUSED']] as const) {
      const transport = spyTransport()
      const target = document.createElement('div')
      document.body.append(target)
      const result = await boot(win(hostFrom(name, transport)), target, 10)
      expect(result).toMatchObject({ mode: 'refused', code: verdict })
      expect(transport.calls).toHaveLength(0)
      expect(target.querySelector('.ide')).toBeNull()
      expect(target.textContent).not.toContain('DEMO')
      expect(target.querySelector('[role="alert"]')?.textContent).toContain(verdict)
      target.remove()
    }
    win(undefined)
    container.remove()
  })

  // spec: IDE-PACKAGE-R001.4
  it('the_page_waits_for_the_host_event_then_falls_back_to_the_demo', async () => {
    win(undefined)
    // The host event arrives inside the wait: the page uses it.
    const transport = spyTransport()
    const host = { ...hostFrom('full-bridge', transport), bundleVersion: `${HOST_CONTRACT_MAJOR}.0.0` }
    const pending = readHost(window, 2000)
    window.dispatchEvent(new CustomEvent('arbora-ide:host', { detail: host }))
    expect(await pending).toBe(host)
    // No host in time: null, and boot shows the labelled demo with no transport call.
    vi.useFakeTimers()
    const container = document.createElement('div')
    document.body.append(container)
    const booted = boot(window, container)
    await vi.advanceTimersByTimeAsync(1999)
    expect(container.querySelector('.ide')).toBeNull()
    await vi.advanceTimersByTimeAsync(2)
    const result = await booted
    vi.useRealTimers()
    expect(result.mode).toBe('demo')
    expect(transport.calls).toHaveLength(0)
    await vi.waitFor(() => expect(container.textContent).toContain('DEMO'))
    if (result.mode === 'demo') result.handle.dispose()
    container.remove()
  })

  // spec: IDE-PACKAGE-R003.4
  it('a_malformed_cspNonce_is_refused_and_a_good_one_passes', () => {
    const base = hostFrom('full-bridge', spyTransport())
    const location = { origin: 'https://host.example' }
    expect(checkHandshake({ ...base, platform: { kind: 'web' }, cspNonce: 'dGVzdG5vbmNlMTIz' }, location)).toEqual({ ok: true })
    for (const bad of ['', 'short', 'a"b c d e f g h', '<script>alert(1)</script>']) {
      const verdict = checkHandshake({ ...base, platform: { kind: 'web' }, cspNonce: bad }, location)
      expect(verdict.ok, bad).toBe(false)
    }
  })
})
