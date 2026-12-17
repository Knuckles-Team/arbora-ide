/**
 * Secret-looking paths never reach a message, an event or a log (IDE-PACKAGE-R002.4).
 * A path that looks secret shows as `[secret path]`; its content is never read here.
 */
export const SECRET_PATH_LABEL = '[secret path]'

const SECRET_FILE = /(^|\/)(\.env(\.[^/]*)?|[^/]*\.pem|[^/]*\.key|id_(rsa|dsa|ecdsa|ed25519)[^/]*|\.netrc|\.npmrc)$/
const SECRET_DIR = /(^|\/)secrets?(\/|$)/

/** True when a workspace path looks like it holds a secret. */
export function isSecretPath(path: string): boolean {
  const p = path.replace(/\\/g, '/')
  return SECRET_FILE.test(p) || SECRET_DIR.test(p)
}

/** The path as it may appear in a message: the path itself, or the label for a secret path. */
export function redactPath(path: string): string {
  return isSecretPath(path) ? SECRET_PATH_LABEL : path
}

const PATH_TOKEN = /[^\s"'`<>()[\]{},;:]+\/[^\s"'`<>()[\]{},;:]*|(?:^|\s)(?:\.env[^\s"'`]*|[^\s"'`/]*\.pem|id_(?:rsa|dsa|ecdsa|ed25519)[^\s"'`/]*)/g

/** Replace every secret-looking path inside free text. */
export function redactText(text: string): string {
  return text.replace(PATH_TOKEN, (token) => {
    const lead = /^\s/.test(token) ? token.match(/^\s+/)![0] : ''
    const body = token.slice(lead.length)
    return isSecretPath(body) ? `${lead}${SECRET_PATH_LABEL}` : token
  })
}

/** Field names a record never carries (IDE-PACKAGE-R002.4). */
export const FORBIDDEN_FIELDS = ['token', 'secret', 'password', 'authorization'] as const

/** The first forbidden field name found anywhere in a decoded value, or undefined. */
export function findForbiddenField(value: unknown, depth = 0): string | undefined {
  if (depth > 32 || value === null || typeof value !== 'object') return undefined
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = findForbiddenField(item, depth + 1)
      if (hit) return hit
    }
    return undefined
  }
  for (const [key, inner] of Object.entries(value)) {
    if ((FORBIDDEN_FIELDS as readonly string[]).includes(key.toLowerCase())) return key
    const hit = findForbiddenField(inner, depth + 1)
    if (hit) return hit
  }
  return undefined
}
