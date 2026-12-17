import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { liveEditorViews } from '../../src/ide/adapters/editor-core'
import { liveTerminals } from '../../src/ide/adapters/terminal'
import { mountIde } from '../../src/ide'
import { createArboraSource } from '../../src/source'
import { FakeHost } from '../support-host'

const root = join(process.cwd(), 'src/ide') + '/'
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]))
const sources = walk(root).filter((f) => f.endsWith('.ts'))

/** A component built by another component, not by `mountIde`. */
const NESTED: Record<string, string> = { FileTree: 'Workbench', Palette: 'Workbench', TerminalSession: 'TerminalPanel' }

const until = async (check: () => boolean, ms = 3000) => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 5))
  }
}

describe('IDE-EDITOR-R009', () => {
  // spec: IDE-EDITOR-R009
  it('mount_constructs_every_component_and_dispose_closes_all', async () => {
    // Static: every component class of src/ide has one production caller, and mountIde is the only module that builds them.
    const index = readFileSync(join(root, 'index.ts'), 'utf8')
    const classes = sources
      .filter((f) => !f.includes('/adapters/'))
      .flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/^export class (\w+)/gm)].map((m) => ({ name: m[1], file: relative(root, f) })))
    expect(classes.map((c) => c.name).sort()).toEqual(['BufferStore', 'CommandRegistry', 'ConfirmBroker', 'ContextPublisher', 'FileTree', 'GrammarRegistry', 'IdeEmitter', 'Palette', 'TerminalPanel', 'TerminalSession', 'ViewerRegistry', 'Workbench'])
    for (const { name, file } of classes) {
      const callers = sources.filter((f) => new RegExp(`new ${name}\\(`).test(readFileSync(f, 'utf8'))).map((f) => relative(root, f))
      if (NESTED[name]) {
        expect(callers, `${name} is built by ${NESTED[name]}`).toHaveLength(1)
        expect(readFileSync(join(root, callers[0]), 'utf8')).toContain(`export class ${NESTED[name]}`)
      } else {
        expect(callers, `${name} (${file}) has index.ts as its only caller`).toEqual(['index.ts'])
        expect(index).toContain(`new ${name}(`)
      }
    }

    // Runtime: mount against a fake host, open a file and a terminal, then dispose.
    const host = new FakeHost({ 'a.ts': 'one\n', 'd/b.ts': 'two\n' })
    const container = document.createElement('div')
    document.body.append(container)
    const handle = mountIde(container, { source: createArboraSource(host.transport), workspaceId: 'ws-1' })
    await handle.open('d/b.ts')
    handle.dispatch({ type: 'panel.show', panel: 'terminal' })
    ;(container.querySelector('.ide-terminal-new') as HTMLElement).click()
    await until(() => host.terminals.length === 1 && host.terminals[0].attaches === 1)
    await until(() => host.watches.size > 0 && liveTerminals() === 1)
    expect(liveEditorViews()).toBe(1)
    expect(liveTerminals()).toBe(1)
    const handles = [...host.watches.values(), ...host.terminals.map((t) => t.handle)]
    expect(handles.length).toBeGreaterThanOrEqual(2)
    expect(handles.every((h) => !h.closed)).toBe(true)

    handle.dispose()
    expect(liveEditorViews()).toBe(0)
    expect(liveTerminals()).toBe(0)
    expect(handles.every((h) => h.closed)).toBe(true)
    expect(container.children).toHaveLength(0)
    // No timer outlives the mount: an edit after dispose publishes no context.
    const callsBefore = host.calls.length
    await new Promise((r) => setTimeout(r, 300))
    expect(host.calls.length).toBe(callsBefore)
    expect(() => handle.dispose()).not.toThrow()
    container.remove()
  })
})
