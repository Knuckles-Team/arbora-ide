import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { BufferStore, TEXT_LIMIT } from '../../src/ide/buffer/buffer-store'
import { createArboraSource, createHostFileStore } from '../../src/source'
import { FakeHost } from '../support-host'

const root = process.cwd()
const embed = join(root, 'dist/embed')
const gzipKiB = (file: string): number => gzipSync(readFileSync(join(embed, file)), { level: 9 }).length / 1024

describe('IDE-EDITOR-R007.2', () => {
  // spec: IDE-EDITOR-R007.2
  it('bundle_gzip_critical_path_600kib', () => {
    // The critical path is what the page loads before the first keystroke: the HTML, the script, the styles and the
    // chunks the script imports statically. Grammar chunks load on demand and are outside it.
    const entry = readFileSync(join(embed, 'arbora-ide.js'), 'utf8')
    const staticChunks = [...entry.matchAll(/^import\s[^;]*?["']\.\/(assets\/[^"']+)["']/gm)].map((m) => m[1])
    expect(staticChunks.filter((c) => c.includes('grammar-'))).toEqual([])
    expect(entry).toMatch(/import\(["']\.\/assets\/grammar-/)
    const critical = ['index.html', 'arbora-ide.js', 'arbora-ide.css', ...staticChunks].reduce((sum, f) => sum + gzipKiB(f), 0)
    expect(critical, `critical path ${critical.toFixed(1)} KiB gzip against 600`).toBeLessThanOrEqual(600)
  })

  // spec: IDE-EDITOR-R001.3
  it('each_grammar_chunk_is_under_60kib_gzip_and_outside_the_critical_bundle', () => {
    const grammars = readdirSync(join(embed, 'assets')).filter((f) => f.startsWith('grammar-'))
    expect(grammars.map((f) => f.split('-')[1]).sort()).toEqual(['css', 'javascript', 'json', 'python', 'rust'])
    for (const f of grammars) expect(gzipKiB(`assets/${f}`), f).toBeLessThan(60)
  })
})

describe('IDE-EDITOR-R007.3', () => {
  // spec: IDE-EDITOR-R007.3
  it('open_buffer_memory_64mib_per_file', async () => {
    const gc = (globalThis as { gc?: () => void }).gc
    expect(typeof gc, 'run with --expose-gc').toBe('function')
    // A text file of exactly the editable limit: the largest buffer the editor holds as text.
    const line = 'const value = compute(a, b, c) // a line of typical source text\n'
    const text = line.repeat(Math.floor(TEXT_LIMIT / line.length))
    const host = new FakeHost({ 'big.ts': text })
    const source = createArboraSource(host.transport)
    const store = new BufferStore(createHostFileStore(source, 'ws-1'))
    gc!()
    const before = process.memoryUsage().heapUsed + process.memoryUsage().external
    const buffer = await store.open('big.ts')
    host.files.clear() // the host copy is not the editor's
    gc!()
    gc!()
    const after = process.memoryUsage().heapUsed + process.memoryUsage().external
    const heldMiB = (after - before) / (1024 * 1024)
    expect(buffer.text.length).toBe(text.length)
    // The fake host kept one copy of the text before the open; subtract nothing: the budget is for the whole delta.
    expect(heldMiB, `one open file holds ${heldMiB.toFixed(1)} MiB against 64`).toBeLessThanOrEqual(64)
    store.dispose()
  })
})
