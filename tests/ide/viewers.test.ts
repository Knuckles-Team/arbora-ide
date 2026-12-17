import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { mountIde } from '../../src/ide'
import { hexRows } from '../../src/ide/viewers/hex'
import { ViewerRegistry, mimeOf } from '../../src/ide/viewers/registry'
import { createArboraSource } from '../../src/source'
import { FakeHost } from '../support-host'

const until = async (check: () => boolean, ms = 3000) => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 5))
  }
}

const urls = { made: [] as string[], revoked: [] as string[] }
beforeAll(() => {
  URL.createObjectURL = (b: Blob | MediaSource) => {
    const u = `blob:test/${urls.made.length}-${(b as Blob).type}`
    urls.made.push(u)
    return u
  }
  URL.revokeObjectURL = (u: string) => void urls.revoked.push(u)
})
afterEach(() => {
  urls.made.length = 0
  urls.revoked.length = 0
})

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1, 2, 3])

describe('IDE-EDITOR-R001.4', () => {
  // spec: IDE-EDITOR-R001.4
  it('viewer_by_mime_hex_for_binary_registered_viewer_wins', async () => {
    expect(mimeOf('a/b.PNG')).toBe('image/png')
    expect(mimeOf('x.bin')).toBe('application/octet-stream')
    expect(hexRows(new Uint8Array([0x41, 0x00, 0xff]), 16)).toBe(`00000010  41 00 ff${' '.repeat(16 * 3 - 1 - 8)}  A..`)

    const host = new FakeHost({ 'a.ts': 'x' })
    host.addBinary('logo.png', PNG)
    host.addBinary('data.bin', new Uint8Array(70_000).map((_, i) => i % 256))
    host.addBinary('song.mp3', new Uint8Array([1, 2, 3]))
    const container = document.createElement('div')
    document.body.append(container)
    const custom: string[] = []
    const handle = mountIde(container, {
      source: createArboraSource(host.transport),
      workspaceId: 'ws-1',
      viewers: [{ mime: 'audio/*', factory: (el, bytes) => (custom.push(`${el.className}:${bytes.length}`), { dispose: () => custom.push('disposed') }) }],
    })

    // By mime: an image opens in the image viewer through a URL object, never a text buffer.
    await handle.open('logo.png')
    const img = await vi.waitFor(() => {
      const el = container.querySelector('.ide-editor-host[data-path="logo.png"] img')
      if (!el || !(el as HTMLImageElement).src) throw new Error('not yet')
      return el as HTMLImageElement
    })
    expect(img.src).toContain('blob:test/0-image/png')
    expect(container.querySelector('.ide-editor-host[data-path="logo.png"] .cm-editor')).toBeNull()

    // Hex for any other binary: 64 KiB per request, with paging.
    host.calls.length = 0
    await handle.open('data.bin')
    const hex = container.querySelector('.ide-editor-host[data-path="data.bin"]')!
    await until(() => (hex.querySelector('.ide-viewer-rows')?.textContent ?? '').startsWith('00000000  00 01 02'))
    expect(hex.querySelector('.ide-viewer-where')?.textContent).toBe('0-65536 of 70000')
    const pageReads = host.calls.filter((c) => c.op === 'workspace.files.read' && c.params.path === 'data.bin')
    expect(pageReads.map((c) => c.params.length)).toEqual([10 * 1024 * 1024 + 1, 65536])
    ;(hex.querySelectorAll('.ide-viewer-bar button')[1] as HTMLElement).click()
    await until(() => hex.querySelector('.ide-viewer-where')?.textContent === '65536-70000 of 70000')
    expect((hex.querySelectorAll('.ide-viewer-bar button')[1] as HTMLButtonElement).disabled).toBe(true)
    expect(handle.getState().activePath).toBe('data.bin')

    // A registered viewer wins over the built-in one for its mime.
    await handle.open('song.mp3')
    await until(() => custom.length === 1)
    expect(custom).toEqual(['ide-editor-host:3'])
    expect(container.querySelector('.ide-editor-host[data-path="song.mp3"] audio')).toBeNull()
    expect(new ViewerRegistry().kind('song.mp3')).toBe('media')
    expect(new ViewerRegistry().kind('logo.png')).toBe('image')
    expect(new ViewerRegistry().kind('data.bin')).toBe('hex')
    expect(new ViewerRegistry([{ mime: 'image/png', factory: () => ({ dispose() {} }) }]).kind('logo.png')).toBe('registered')

    // A missing file refuses FILE_NOT_FOUND and opens no viewer.
    await handle.open('gone.png')
    expect(container.querySelector('.ide-banner')?.textContent).toContain('FILE_NOT_FOUND')
    expect(handle.getState().openPaths).not.toContain('gone.png')

    // Closing releases the URL object and the viewer.
    handle.dispose()
    expect(custom).toContain('disposed')
    expect(urls.revoked).toEqual(urls.made)
    container.remove()
  })
})
