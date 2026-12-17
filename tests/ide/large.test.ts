import { describe, expect, it } from 'vitest'
import { mountIde } from '../../src/ide'
import { createArboraSource } from '../../src/source'
import { CHUNK_BYTES, FILE_LIMIT, TEXT_LIMIT } from '../../src/ide/buffer/buffer-store'
import { FakeHost } from '../support-host'

const MIB = 1024 * 1024
/** The text of a file whose byte at offset n is a letter by position: any page can be generated on demand. */
const generate = (offset: number, length: number): string => String.fromCharCode(...Array.from({ length: Math.min(length, 64) }, (_, i) => 97 + ((offset + i) % 26))).padEnd(length, 'z')

const until = async (check: () => boolean, ms = 3000) => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 5))
  }
}

describe('IDE-EDITOR-R007.3', () => {
  // spec: IDE-EDITOR-R007.3
  it('over_10mib_read_only_over_100mib_refused', async () => {
    const host = new FakeHost({ 'small.txt': 'hi\n' })
    host.addLarge('exact.log', TEXT_LIMIT, generate)
    host.addLarge('big.log', 11 * MIB, generate)
    host.addLarge('huge.log', FILE_LIMIT + 1, generate)
    host.addLarge('edge.log', FILE_LIMIT, generate)
    const container = document.createElement('div')
    document.body.append(container)
    const handle = mountIde(container, { source: createArboraSource(host.transport), workspaceId: 'ws-1' })

    // A file of exactly 10 MiB still opens as an editable buffer.
    await handle.open('exact.log')
    expect(container.querySelector('.ide-editor-host[data-path="exact.log"] .cm-editor')).not.toBeNull()
    expect(host.calls.filter((c) => c.op === 'workspace.files.read' && c.params.path === 'exact.log')[0].params.length).toBe(TEXT_LIMIT + 1)

    // A file over 10 MiB opens read-only and virtualized: one 64 KiB page is read, never the whole file.
    host.calls.length = 0
    await handle.open('big.log')
    const reads = host.calls.filter((c) => c.op === 'workspace.files.read' && c.params.path === 'big.log')
    // One read opens the buffer and one fills the first page of the view; each is one 64 KiB page.
    expect(reads.length).toBeLessThanOrEqual(2)
    expect(reads.every((c) => Number(c.params.length) === CHUNK_BYTES)).toBe(true)
    const view = container.querySelector('.ide-editor-host[data-path="big.log"]')!
    expect(view.querySelector('.cm-editor')).toBeNull()
    await until(() => (view.querySelector('.ide-viewer-text')?.textContent ?? '').length === CHUNK_BYTES)
    expect(view.querySelector('.ide-viewer-where')?.textContent).toBe(`0-${CHUNK_BYTES} of ${11 * MIB}`)
    expect(view.querySelector('.ide-viewer-text')?.getAttribute('aria-readonly')).toBe('true')
    // Next reads the following page; the page before is dropped from the page.
    ;(view.querySelectorAll('.ide-viewer-bar button')[1] as HTMLElement).click()
    await until(() => view.querySelector('.ide-viewer-where')?.textContent === `${CHUNK_BYTES}-${2 * CHUNK_BYTES} of ${11 * MIB}`)
    expect((view.querySelector('.ide-viewer-text')?.textContent ?? '').length).toBe(CHUNK_BYTES)
    expect(host.calls.filter((c) => c.op === 'workspace.files.read' && c.params.path === 'big.log').every((c) => Number(c.params.length) <= CHUNK_BYTES)).toBe(true)
    expect(container.querySelector('.ide-status')?.textContent).toContain('Read only')

    // A file over 100 MiB refuses with FILE_TOO_LARGE and nothing is read.
    host.calls.length = 0
    await handle.open('huge.log')
    expect(host.calls.some((c) => c.op === 'workspace.files.read')).toBe(false)
    expect(handle.getState().openPaths).not.toContain('huge.log')
    expect(container.querySelector('.ide-banner')?.textContent).toContain('FILE_TOO_LARGE')
    // Exactly 100 MiB is allowed (read-only).
    await handle.open('edge.log')
    expect(handle.getState().openPaths).toContain('edge.log')
    handle.dispose()
    expect(container.children).toHaveLength(0)
    container.remove()
  })
})
