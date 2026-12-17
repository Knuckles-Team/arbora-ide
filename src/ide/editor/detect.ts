/** Text facts of a buffer (IDE-EDITOR-R001.2): indentation, line ending and encoding. Pure functions. */
export type Eol = 'lf' | 'crlf' | 'cr'
export interface Indent {
  kind: 'tabs' | 'spaces'
  size: number
}

export const EOL_TEXT: Record<Eol, string> = { lf: '\n', crlf: '\r\n', cr: '\r' }
export const EOL_LABEL: Record<Eol, string> = { lf: 'LF', crlf: 'CRLF', cr: 'CR' }

/** The most common line ending of a text; LF when the text has none. */
export function detectEol(text: string): Eol {
  let crlf = 0
  let lf = 0
  let cr = 0
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (c === 13) {
      if (text.charCodeAt(i + 1) === 10) {
        crlf += 1
        i += 1
      } else cr += 1
    } else if (c === 10) lf += 1
  }
  if (crlf === 0 && lf === 0 && cr === 0) return 'lf'
  if (crlf >= lf && crlf >= cr) return 'crlf'
  return lf >= cr ? 'lf' : 'cr'
}

/** Indentation by the leading whitespace of the first 2000 lines: tabs, or the most common space step. */
export function detectIndent(text: string): Indent {
  let tabs = 0
  const steps = new Map<number, number>()
  let previous = 0
  let seen = 0
  for (const line of text.split(/\r\n|\n|\r/)) {
    if (++seen > 2000) break
    if (line.trim() === '') continue
    if (line.startsWith('\t')) tabs += 1
    const m = /^ +/.exec(line)
    const width = m ? m[0].length : 0
    const step = Math.abs(width - previous)
    if (step > 0 && width > 0 && !line.startsWith('\t')) steps.set(step, (steps.get(step) ?? 0) + 1)
    previous = width
  }
  const best = [...steps.entries()].filter(([s]) => s === 2 || s === 4 || s === 8 || s === 3).sort((a, b) => b[1] - a[1])[0]
  const spaces = best ? best[1] : 0
  if (tabs > spaces) return { kind: 'tabs', size: 4 }
  return { kind: 'spaces', size: best ? best[0] : 2 }
}

export type Encoding = 'utf-8' | 'utf-8-bom' | 'utf-16le' | 'utf-16be' | 'windows-1252'
export const ENCODING_LABEL: Record<Encoding, string> = { 'utf-8': 'UTF-8', 'utf-8-bom': 'UTF-8 BOM', 'utf-16le': 'UTF-16 LE', 'utf-16be': 'UTF-16 BE', 'windows-1252': 'Windows-1252' }

/** Encoding from the first 64 KiB of bytes: a byte order mark, valid UTF-8, or the legacy fallback. */
export function detectEncoding(bytes: Uint8Array): Encoding {
  const head = bytes.subarray(0, 65536)
  if (head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf) return 'utf-8-bom'
  if (head[0] === 0xff && head[1] === 0xfe) return 'utf-16le'
  if (head[0] === 0xfe && head[1] === 0xff) return 'utf-16be'
  // The cut can fall inside a multi-byte sequence: drop up to three trailing continuation bytes and their lead.
  let end = head.length
  if (bytes.length > head.length) {
    let back = 0
    while (back < 3 && end - 1 - back >= 0 && (head[end - 1 - back] & 0xc0) === 0x80) back += 1
    end -= back + (end - 1 - back >= 0 && (head[end - 1 - back] & 0xc0) === 0xc0 ? 1 : 0)
  }
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(head.subarray(0, end))
    return 'utf-8'
  } catch {
    return 'windows-1252'
  }
}
