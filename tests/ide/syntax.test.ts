import { describe, expect, it } from 'vitest'
import { createEditor } from '../../src/ide/adapters/editor-core'
import { GrammarRegistry, languageOf, type GrammarDiagnostic } from '../../src/ide/syntax/grammar-registry'
import { mountIde } from '../../src/ide'
import { createArboraSource } from '../../src/source'
import { FakeHost } from '../support-host'

const until = async (check: () => boolean, ms = 4000) => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 10))
  }
}

describe('IDE-EDITOR-R001.3', () => {
  // spec: IDE-EDITOR-R001.3
  it('grammar_loads_once_unknown_language_is_plain_text', async () => {
    expect(languageOf('src/a.ts')).toBe('typescript')
    expect(languageOf('Makefile')).toBeNull()
    expect(languageOf('.gitignore')).toBeNull()
    expect(languageOf('notes.unknownext')).toBeNull()

    // The grammar of one language id loads once, however many files ask.
    const registry = new GrammarRegistry()
    const [a, b] = await Promise.all([registry.load('typescript'), registry.load('typescript')])
    expect(a).toBe(b)
    expect(await registry.load('typescript')).toBe(a)
    expect(registry.loadCount('typescript')).toBe(1)
    // An unknown language id is plain text, without an error and without an import.
    expect(await registry.load('klingon')).toBeNull()
    expect(await registry.load(null)).toBeNull()
    expect(registry.loadCount('klingon')).toBe(0)
    expect(await registry.load('constructor')).toBeNull()

    // A failed import falls back to plain text and records one diagnostic, once.
    const diagnostics: GrammarDiagnostic[] = []
    const failing = new GrammarRegistry({ rust: () => Promise.reject(new Error('chunk 404')) })
    failing.onDiagnostic((d) => diagnostics.push(d))
    expect(await failing.load('rust')).toBeNull()
    expect(await failing.load('rust')).toBeNull()
    expect(diagnostics).toEqual([{ language: 'rust', reason: 'import-failed' }])

    // Highlighting and the outline come from the parser tree of the loaded grammar.
    const parent = document.createElement('div')
    document.body.append(parent)
    const source = 'export function greet(name: string) {\n  return `hi ${name}`\n}\nclass Box {}\ninterface Shape {}\n'
    const editor = createEditor(parent, { doc: source })
    expect(editor.outline()).toEqual([])
    expect(parent.querySelector('.tok-keyword')).toBeNull()
    editor.setGrammar(a)
    expect(parent.querySelector('.tok-keyword')).not.toBeNull()
    expect(editor.language()).toBe('typescript')
    expect(editor.outline().map((o) => `${o.kind}:${o.label}@${o.line}`)).toEqual(['function:greet@1', 'class:Box@4', 'interface:Shape@5'])
    editor.setGrammar(null)
    expect(editor.outline()).toEqual([])
    const json = createEditor(parent, { doc: '{"name": "x", "nested": {"inner": 1}}' })
    json.setGrammar(await registry.load('json'))
    expect(json.outline().map((o) => o.label)).toEqual(['name', 'nested'])
    const rust = createEditor(parent, { doc: 'fn main() {}\nstruct P;\n' })
    rust.setGrammar(await registry.load('rust'))
    expect(rust.outline().map((o) => `${o.kind}:${o.label}`)).toEqual(['function:main', 'struct:P'])
    const py = createEditor(parent, { doc: 'def run():\n    pass\nclass K:\n    pass\n' })
    py.setGrammar(await registry.load('python'))
    expect(py.outline().map((o) => `${o.kind}:${o.label}`)).toEqual(['function:run', 'class:K'])
    const css = createEditor(parent, { doc: '.box { color: red }\n' })
    css.setGrammar(await registry.load('css'))
    expect(css.outline().map((o) => o.label)).toEqual(['.box'])
    for (const e of [editor, json, rust, py, css]) e.destroy()
    parent.remove()

    // Mounted: a TypeScript file highlights; a file of an unknown type stays plain text and shows no error.
    const host = new FakeHost({ 'a.ts': 'const x = 1\n', 'notes.zzz': 'const x = 1\n' })
    const container = document.createElement('div')
    document.body.append(container)
    const handle = mountIde(container, { source: createArboraSource(host.transport), workspaceId: 'ws-1' })
    await handle.open('notes.zzz')
    expect(container.querySelector('.ide-status')?.textContent).toContain('Plain Text')
    expect(container.querySelector('.tok-keyword')).toBeNull()
    expect(container.querySelector('.ide-banner')?.textContent).toBe('')
    await handle.open('a.ts')
    await until(() => container.querySelector('.ide-editor-host[data-path="a.ts"] .tok-keyword') !== null)
    await until(() => (container.querySelector('.ide-status')?.textContent ?? '').includes('TypeScript'))
    handle.dispose()
    container.remove()
  })
})
