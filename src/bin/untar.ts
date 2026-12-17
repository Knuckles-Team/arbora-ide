/** A minimal ustar reader for the embed tarball: regular files only, no path may leave the target directory. */
export interface TarEntry {
  path: string
  data: Uint8Array
}

const BLOCK = 512

function text(block: Uint8Array, start: number, end: number): string {
  const slice = block.subarray(start, end)
  const nul = slice.indexOf(0)
  return new TextDecoder().decode(nul < 0 ? slice : slice.subarray(0, nul))
}

/** A path is safe when it is relative, has no empty or dot segment and no `..`. */
export function safePath(path: string): boolean {
  if (path === '' || path.startsWith('/') || path.includes('\\') || path.includes('\0')) return false
  return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..')
}

export function untar(tar: Uint8Array): TarEntry[] {
  const entries: TarEntry[] = []
  let offset = 0
  while (offset + BLOCK <= tar.length) {
    const head = tar.subarray(offset, offset + BLOCK)
    if (head.every((b) => b === 0)) break
    const path = text(head, 0, 100)
    const size = Number.parseInt(text(head, 124, 136).trim() || '0', 8)
    const type = String.fromCharCode(head[156] ?? 0x30)
    if (!Number.isFinite(size) || size < 0) throw new Error('tar: bad size')
    if (type !== '0' && type !== '\0') throw new Error(`tar: entry ${path} is not a regular file`)
    if (!safePath(path)) throw new Error(`tar: unsafe path ${path}`)
    const start = offset + BLOCK
    if (start + size > tar.length) throw new Error('tar: truncated')
    entries.push({ path, data: tar.subarray(start, start + size) })
    offset = start + Math.ceil(size / BLOCK) * BLOCK
  }
  return entries
}
