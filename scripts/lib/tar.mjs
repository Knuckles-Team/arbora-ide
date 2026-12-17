/** A deterministic ustar writer: sorted entries, zero mtime, fixed mode. Shared by the build and the tests. */
const BLOCK = 512

function field(buf, offset, length, text) {
  buf.write(text, offset, length, 'utf8')
}

function octal(value, length) {
  return value.toString(8).padStart(length - 1, '0') + '\0'
}

/** @param {{ path: string; data: Uint8Array }[]} files */
export function makeTar(files) {
  const parts = []
  for (const file of [...files].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    if (Buffer.byteLength(file.path) > 100) throw new Error(`tar path too long: ${file.path}`)
    const head = Buffer.alloc(BLOCK)
    field(head, 0, 100, file.path)
    field(head, 100, 8, octal(0o644, 8))
    field(head, 108, 8, octal(0, 8))
    field(head, 116, 8, octal(0, 8))
    field(head, 124, 12, octal(file.data.length, 12))
    field(head, 136, 12, octal(0, 12))
    head.fill(0x20, 148, 156)
    head[156] = 0x30
    field(head, 257, 6, 'ustar\0')
    field(head, 263, 2, '00')
    let sum = 0
    for (const byte of head) sum += byte
    field(head, 148, 8, sum.toString(8).padStart(6, '0') + '\0 ')
    parts.push(head, Buffer.from(file.data), Buffer.alloc((BLOCK - (file.data.length % BLOCK)) % BLOCK))
  }
  parts.push(Buffer.alloc(BLOCK * 2))
  return Buffer.concat(parts)
}
