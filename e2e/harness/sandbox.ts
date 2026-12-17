import type { Page } from '@playwright/test'
import { randomBytes } from 'node:crypto'

/** Shapes that must never reach a screenshot, a trace or a transcript. */
export const CREDENTIAL_SHAPES: readonly RegExp[] = [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bAKIA[0-9A-Z]{16}\b/, /\bBearer\s+[A-Za-z0-9._-]{16,}/, /\bsk-[A-Za-z0-9]{20,}/]

/** A fixture credential built at run time: it exists only in this process and the page under test. */
export function fixtureCredential(): string {
  return `fixture-${randomBytes(16).toString('hex')}`
}

/** True when the text holds a credential shape or the fixture credential itself. */
export function leaksCredential(text: string, fixture: string): boolean {
  return text.includes(fixture) || CREDENTIAL_SHAPES.some((re) => re.test(text))
}

/** What the page under test did through the injected transport. */
export interface Recorded {
  invoked: string[]
  channels: string[]
}

/**
 * Inject an anonymous host before the page loads: its transport refuses every `workspace.*` call with
 * `WORKSPACE_ANONYMOUS_REFUSED` and records each attempt. It carries a run-time fixture credential to prove the page
 * never prints it. The sandbox page itself gets no host at all.
 */
export async function injectAnonymousHost(page: Page, fixture: string, version: string): Promise<void> {
  await page.addInitScript(
    ({ credential, bundleVersion }) => {
      const w = window as unknown as Record<string, unknown>
      const recorded = { invoked: [] as string[], channels: [] as string[] }
      w.__recorded = recorded
      const refuse = (): never => {
        throw { code: 'REFUSED', detail: { code: 'WORKSPACE_ANONYMOUS_REFUSED' } }
      }
      w.arboraIdeHost = {
        bundleVersion,
        platform: { kind: 'web' },
        // The credential rides on the transport object only; the page has no reason to read it.
        transport: {
          credential,
          invoke: async (op: string) => (recorded.invoked.push(op), refuse()),
          openChannel: async (kind: string) => (recorded.channels.push(kind), refuse()),
        },
      }
    },
    { credential: fixture, bundleVersion: version },
  )
}

/** Count the network requests a page made other than its own static files. */
export function watchRequests(page: Page, origin: string): string[] {
  const outside: string[] = []
  page.on('request', (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url())
  })
  return outside
}

/**
 * Inject a host with an in-memory workspace before the page loads (a browser-side test double): `workspace.list`,
 * `workspace.capabilities.get`, `workspace.files.list` and `read` answer from `files`; a write is accepted.
 */
export async function injectMemoryHost(page: Page, files: Record<string, string>, version: string, makeLarge?: { path: string; bytes: number }): Promise<void> {
  await page.addInitScript(
    ({ fileMap, bundleVersion, large }) => {
      const store = new Map<string, { text: string; rev: number }>(Object.entries(fileMap).map(([p, t]) => [p, { text: t, rev: 1 }]))
      if (large) {
        const line = 'const value = compute(alpha, beta, gamma) // a line of typical source text\n'
        store.set(large.path, { text: line.repeat(Math.ceil(large.bytes / line.length)).slice(0, large.bytes), rev: 1 })
      }
      const ws = { schema_version: 1, id: 'ws-1', tenant: 't', repository: 'org/app', branch: 'main', revision: 'abc', location: 'container', state: 'Ready', trust: 'Trusted', provider: 'host', environment: { source: 'm', status: 'ready', versions: {} }, secret_refs: [], denied: [], rev: 'w1', updated_at: '2026-12-17T00:00:00Z' }
      const entry = (name: string, size: number, rev: number) => ({ schema_version: 1, name, kind: 'file', size, mtime_ns: 0, rev: `r${rev}`, secret_hint: false, link_target: null })
      const refuse = (code: string): never => {
        throw { code: 'REFUSED', detail: { code } }
      }
      ;(window as unknown as Record<string, unknown>).arboraIdeHost = {
        bundleVersion,
        platform: { kind: 'web' },
        transport: {
          invoke: async (op: string, params: Record<string, unknown>) => {
            const path = String(params.path ?? '')
            switch (op) {
              case 'workspace.list':
                return { schema_version: 1, workspaces: [ws] }
              case 'workspace.get':
                return ws
              case 'workspace.capabilities.get':
                return { schema_version: 1, workspace_id: 'ws-1', session_id: 's', protocol_versions: {}, features: {}, limits: {}, keybinding_profiles: ['default'], reserved_shortcuts: [], focus_rules: {}, channel_kinds: ['watch'] }
              case 'workspace.files.list':
                return { schema_version: 1, entries: [...store].map(([p, f]) => entry(p, f.text.length, f.rev)), next_cursor: null }
              case 'workspace.files.stat': {
                const f = store.get(path) ?? refuse('FILE_NOT_FOUND')
                return entry(path, f.text.length, f.rev)
              }
              case 'workspace.files.read': {
                const f = store.get(path) ?? refuse('FILE_NOT_FOUND')
                const offset = Number(params.offset ?? 0)
                const end = Math.min(f.text.length, offset + Number(params.length ?? f.text.length))
                return { schema_version: 1, path, offset, length: end - offset, content: f.text.slice(offset, end), encoding: 'utf-8', binary: false, rev: `r${f.rev}`, next_offset: end < f.text.length ? end : null }
              }
              case 'workspace.context.set':
                return { schema_version: 1 }
              default:
                return refuse('CAPABILITY_ABSENT')
            }
          },
          openChannel: async () => refuse('CAPABILITY_ABSENT'),
        },
      }
    },
    { fileMap: files, bundleVersion: version, large: makeLarge ?? null },
  )
}
