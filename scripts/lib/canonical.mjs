import { createHash } from 'node:crypto'

/** Canonical JSON: object keys sorted, no whitespace. The digest of a document is the digest of this text. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(value)
}

export function digestOf(value) {
  return createHash('sha256').update(canonical(value)).digest('hex')
}
