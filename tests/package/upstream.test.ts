import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { checkUpstream, npmName, type UpstreamInput } from '../../scripts/lib/upstream.mjs'

const root = process.cwd()
const read = (f: string) => readFileSync(join(root, f), 'utf8')
const registry = JSON.parse(read('.config/upstream.json')) as UpstreamInput['registry']
const pkg = JSON.parse(read('package.json')) as { dependencies: Record<string, string> }
const notices = read('THIRD_PARTY_NOTICES.md')
const licenceOf = (name: string): string | undefined => (JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')) as { license?: string }).license

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]))
const tmp = mkdtempSync(join(tmpdir(), 'ide-dts-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

/** The declaration files the package build emits, in a scratch directory. */
function emitDeclarations(): Record<string, string> {
  execFileSync('npx', ['tsc', '-p', 'tsconfig.build.json', '--emitDeclarationOnly', '--outDir', tmp], { cwd: root, stdio: 'pipe' })
  return Object.fromEntries(walk(tmp).filter((f) => f.endsWith('.d.ts')).map((f) => [f.slice(tmp.length + 1), readFileSync(f, 'utf8')]))
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

describe('IDE-PACKAGE-R001.5', () => {
  // spec: IDE-PACKAGE-R001.5
  it('tiers_licences_and_notices', () => {
    const declarations = emitDeclarations()
    expect(Object.keys(declarations).length).toBeGreaterThan(10)
    const input: UpstreamInput = { registry, dependencies: pkg.dependencies, notices, licenceOf, declarations }

    // The real package is clean: every dependency is a registered runtime entry with an equal pin and a notice.
    expect(checkUpstream(input)).toEqual([])
    for (const name of Object.keys(pkg.dependencies)) {
      const entry = registry.projects.find((p) => npmName(p.id) === name)
      expect(entry, name).toBeDefined()
      expect(entry).toMatchObject({ tier: 'runtime', pin: pkg.dependencies[name] })
    }

    // A dependency that no entry names refuses.
    expect(checkUpstream({ ...input, dependencies: { ...pkg.dependencies, leftpad: '1.0.0' } })).toEqual([{ code: 'UPSTREAM_UNREGISTERED', id: 'leftpad' }])
    // A pin that differs from the manifest refuses.
    expect(checkUpstream({ ...input, dependencies: { ...pkg.dependencies, yjs: '13.0.0' } }).map((f) => f.code)).toEqual(['UPSTREAM_TIER_VIOLATION'])

    // A GPL runtime entry refuses on its licence.
    const gpl = clone(registry)
    gpl.projects.find((p) => p.id === 'yjs')!.spdx = 'GPL-3.0-only'
    expect(checkUpstream({ ...input, registry: gpl }).map((f) => f.code)).toContain('UPSTREAM_LICENCE_REFUSED')
    // An installed licence that differs from the registry refuses (a licence change at a major version).
    expect(checkUpstream({ ...input, licenceOf: (n) => (n === 'yjs' ? 'AGPL-3.0' : licenceOf(n)) })).toEqual([{ code: 'UPSTREAM_LICENCE_REFUSED', id: 'yjs' }])

    // A tool entry on a runtime dependency refuses on its tier.
    const tool = clone(registry)
    tool.projects.find((p) => p.id === 'zod')!.tier = 'tool'
    expect(checkUpstream({ ...input, registry: tool })).toEqual([{ code: 'UPSTREAM_TIER_VIOLATION', id: 'zod' }])

    // A removed notice section refuses.
    const without = notices.replace(/^## Yjs$/m, '## Something else')
    expect(checkUpstream({ ...input, notices: without })).toEqual([{ code: 'UPSTREAM_NOTICE_MISSING', id: 'yjs' }])

    // A part type in a declaration file refuses.
    const leaked = { ...declarations, 'ide/leak.d.ts': "import type { EditorView } from '@codemirror/view'\nexport declare const view: EditorView\n" }
    expect(checkUpstream({ ...input, declarations: leaked })).toEqual([{ code: 'UPSTREAM_TYPE_LEAKED', id: 'ide/leak.d.ts:@codemirror/view' }])
  })
})
