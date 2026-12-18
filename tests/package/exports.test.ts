import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string; exports: Record<string, unknown>; bin: Record<string, string> }

const SUBPATHS = ['./ide', './ide/ide.css', './source', './source/operations.json', './embed', './embed/index.html', './embed.json'] as const

/** Resolve a specifier the way a host does: from inside the package, through the `exports` map. */
function resolveSelf(specifier: string): { url?: string; code?: string } {
  const script = `try { console.log(JSON.stringify({ url: import.meta.resolve(${JSON.stringify(specifier)}) })) } catch (e) { console.log(JSON.stringify({ code: e.code })) }`
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: root, encoding: 'utf8' }))
}

describe('IDE-PACKAGE-R001.1', () => {
  // spec: IDE-PACKAGE-R001.1
  it('every_subpath_resolves_after_build_and_an_unlisted_one_refuses', async () => {
    // The manifest fields of the row.
    const full = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    expect(full).toMatchObject({ name: '@knuckles-team/arbora-ide', type: 'module', sideEffects: ['**/*.css', '**/zod-config.*'], files: ['dist'], engines: { node: '>=22' }, packageManager: 'pnpm@10.29.3' })
    expect(Object.keys(pkg.exports).sort()).toEqual([...SUBPATHS].sort())
    expect(pkg.bin).toEqual({ 'arbora-ide-embed': './dist/bin/fetch-embed.js' })

    // Each of the seven subpaths resolves to a file the build wrote.
    for (const sub of SUBPATHS) {
      const { url, code } = resolveSelf(`@knuckles-team/arbora-ide${sub.slice(1)}`)
      expect(code, sub).toBeUndefined()
      expect(existsSync(new URL(url!)), sub).toBe(true)
    }
    // An unlisted subpath refuses.
    expect(resolveSelf('@knuckles-team/arbora-ide/ide/internal').code).toBe('ERR_PACKAGE_PATH_NOT_EXPORTED')
    expect(resolveSelf('@knuckles-team/arbora-ide/dist/ide/index.js').code).toBe('ERR_PACKAGE_PATH_NOT_EXPORTED')

    // zod stays a bare import in the library build; the embed bundle holds no bare import.
    const bare = (file: string) => [...readFileSync(join(root, file), 'utf8').matchAll(/^(?:import|export)\s[^'"]*?from\s*["']([^"'.][^"']*)["']|^import\s*["']([^"'.][^"']*)["']/gm)].map((m) => m[1] ?? m[2])
    expect(bare('dist/source/records.js')).toContain('zod')
    expect(bare('dist/ide/workbench/layout.js')).toContain('zod')
    for (const file of ['dist/ide/index.js', 'dist/source/index.js']) expect(readFileSync(join(root, file), 'utf8')).not.toContain('node_modules')

    // The data files: the operation list and the embed digests.
    const ops = JSON.parse(readFileSync(join(root, 'dist/source/operations.json'), 'utf8')) as { operations: unknown[] }
    expect(ops.operations).toHaveLength(43)
    const embed = JSON.parse(readFileSync(join(root, 'dist/embed.json'), 'utf8')) as { url: string; sha256: string; bytes: number }
    expect(embed.url.startsWith('https://')).toBe(true)
    expect(embed.sha256).toMatch(/^[0-9a-f]{64}$/)
    const lock = JSON.parse(readFileSync(join(root, 'dist/embed.lock.json'), 'utf8')) as { files: { path: string }[] }
    const names = lock.files.map((f) => f.path)
    expect(names).toEqual(expect.arrayContaining(['arbora-ide.css', 'arbora-ide.js', 'index.html']))
    expect(names).toEqual([...names].sort())
    expect(names.filter((n) => n.startsWith('assets/') && n.endsWith('.js')).length).toBeGreaterThanOrEqual(5) // one hashed chunk per grammar family
    for (const file of names.filter((n) => n.endsWith('.js'))) expect(bare(`dist/embed/${file}`), file).toEqual([])
    expect(statSync(join(root, `dist/release/arbora-ide-embed-${pkg.version}.tgz`)).size).toBe(embed.bytes)
    expect(readFileSync(join(root, 'dist/bin/fetch-embed.js'), 'utf8').startsWith('#!/usr/bin/env node')).toBe(true)
    // The embed page carries the CSP of the row and points at the built script.
    const html = readFileSync(join(root, 'dist/embed/index.html'), 'utf8')
    expect(html).toContain("connect-src 'none'")
    expect(html).toContain('src="./arbora-ide.js"')

    // The built `./ide` entry exports the contract major, equal to the major of the package version.
    const ide = (await import(pathToFileURL(join(root, 'dist/ide/index.js')).href)) as { HOST_CONTRACT_MAJOR: unknown; mountIde: unknown }
    expect(Number.isInteger(ide.HOST_CONTRACT_MAJOR)).toBe(true)
    expect(ide.HOST_CONTRACT_MAJOR).toBe(Number(pkg.version.split('.')[0]))
    expect(typeof ide.mountIde).toBe('function')
    const source = (await import(pathToFileURL(join(root, 'dist/source/index.js')).href)) as { createDemoSource: unknown; createArboraSource: unknown }
    expect(typeof source.createDemoSource).toBe('function')
    expect(typeof source.createArboraSource).toBe('function')
  })
})
