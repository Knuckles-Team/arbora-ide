import { HOST_CONTRACT_MAJOR, isCspNonce } from '../ide'
import { refusalState } from '../source'
import type { EmbedHost } from './host'

export interface PageLocation {
  origin: string
  ancestorOrigins?: ArrayLike<string>
}

export type HandshakeResult = { ok: true } | { ok: false; code: 'HOST_CONTRACT_UNSUPPORTED' | 'HOST_ORIGIN_REFUSED'; message: string }

/** The major number of a version string, or NaN. */
export function majorOf(version: string): number {
  const match = /^(\d+)(?:\.|$)/.exec(version.trim())
  return match ? Number(match[1]) : Number.NaN
}

/**
 * The host contract version and origin are checked before the page goes live (IDE-PACKAGE-R003.4).
 * A refused page mounts no source and never mounts the demo in its place. The message names versions, no credential.
 */
export function checkHandshake(host: EmbedHost, location: PageLocation): HandshakeResult {
  const allowed = host.platform?.allowedOrigins
  if (allowed && allowed.length > 0) {
    const origins = [location.origin, ...Array.from(location.ancestorOrigins ?? [])]
    if (origins.some((o) => !allowed.includes(o))) {
      return { ok: false, code: 'HOST_ORIGIN_REFUSED', message: `HOST_ORIGIN_REFUSED: ${refusalState('HOST_ORIGIN_REFUSED').message}` }
    }
  }
  if (host.cspNonce !== undefined && !isCspNonce(host.cspNonce)) {
    return { ok: false, code: 'HOST_CONTRACT_UNSUPPORTED', message: 'HOST_CONTRACT_UNSUPPORTED: cspNonce is not a base64 or base64url value of at least 8 characters.' }
  }
  const major = majorOf(String(host.bundleVersion))
  if (major !== HOST_CONTRACT_MAJOR) {
    return {
      ok: false,
      code: 'HOST_CONTRACT_UNSUPPORTED',
      message: `HOST_CONTRACT_UNSUPPORTED: the host expects version ${String(host.bundleVersion).slice(0, 32)}; this editor is major ${HOST_CONTRACT_MAJOR}.`,
    }
  }
  return { ok: true }
}
