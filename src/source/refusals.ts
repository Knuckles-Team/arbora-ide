import { redactPath } from './redact'
import { REFUSAL_CODES, type RefusalCode } from './refusal-codes.gen'

/** One worded state for a refusal code (IDE-PACKAGE-R002.4). The message has 20 words or fewer. */
export interface RefusalState {
  code: string
  state: string
  message: string
  retryable: boolean
}

type Entry = Omit<RefusalState, 'code'>

const entry = (state: string, message: string, retryable: boolean): Entry => ({ state, message, retryable })

/** One exhaustive table: the compiler fails when a locked code has no entry. */
const TABLE: Record<RefusalCode, Entry> = {
  CAPABILITY_ABSENT: entry('Unavailable', "The host or source does not offer this capability.", false),
  CHANGESET_INVALID: entry('Invalid', "The changeset failed its shape or digest check.", false),
  CHANNEL_BACKPRESSURE: entry('Limit reached', "The channel queue is full.", true),
  CHANNEL_KIND_UNKNOWN: entry('Invalid', "The connector did not declare the channel kind.", false),
  CHANNEL_LIMIT: entry('Limit reached', "The principal or workspace holds the most channels allowed.", false),
  CHANNEL_MESSAGE_TOO_LARGE: entry('Limit reached', "A message exceeds the channel's maximum size.", false),
  CHANNEL_RESUME_EXPIRED: entry('Unavailable', "The resume window or replay ring no longer holds the sequence.", true),
  CHANNEL_STATE_ILLEGAL: entry('Not allowed now', "The channel state does not allow this event.", false),
  CHECK_RESULT_INVALID: entry('Invalid', "A check result failed its shape check.", false),
  CLIENT_UNAVAILABLE: entry('Unavailable', "The client or connector did not answer.", true),
  CONFIGURATION_MISSING: entry('Unavailable', "A required setting is unset, and the refusal detail names the setting.", true),
  CONFIRMATION_REQUIRED: entry('Refused', "The operation needs a confirmed plan before it runs.", false),
  CONTEXT_TOO_LARGE: entry('Limit reached', "The context exceeds its size limit.", false),
  CONTEXT_WITHHELD: entry('Refused', "Policy withholds part of the context.", false),
  DRAFT_NOT_FOUND: entry('Not found', "The draft changeset does not exist for this principal.", false),
  DRAFT_STATE_ILLEGAL: entry('Not allowed now', "The draft state does not allow this event.", false),
  ENVIRONMENT_UNRESOLVED: entry('Invalid', "The declared environment could not be resolved.", false),
  FILE_CONFLICT: entry('Conflict', "The file changed since the caller's revision.", false),
  FILE_NOT_FOUND: entry('Not found', "The file does not exist.", false),
  FILE_TOO_LARGE: entry('Limit reached', "The file exceeds the size limit.", false),
  HOST_CONTRACT_UNSUPPORTED: entry('Invalid', "The host expects another major version of the host contract.", false),
  HOST_ORIGIN_REFUSED: entry('Refused', "The embed page loaded from an origin the host did not declare.", false),
  HUNK_STALE: entry('Conflict', "The hunk no longer applies to the current file.", false),
  INVALID_ARGUMENT: entry('Invalid', "A parameter is missing or malformed.", false),
  LANE_QUOTA_EXCEEDED: entry('Limit reached', "The checkout lane quota is used up.", false),
  NOT_FOUND: entry('Not found', "A legacy file operation found no target.", false),
  NO_CREDENTIAL: entry('Refused', "The device holds no credential for this call.", false),
  OFFLINE_CONFLICT: entry('Conflict', "An offline edit conflicts with the server revision.", false),
  OP_NOT_ALLOWED: entry('Refused', "The host allow list does not list the operation.", false),
  PACK_DIGEST_MISMATCH: entry('Invalid', "The tool pack digest differs from the admitted digest.", false),
  PACK_NOT_ADMITTED: entry('Refused', "The tool pack is not admitted.", false),
  PATH_ESCAPE: entry('Refused', "The path leaves the workspace root.", false),
  PATH_NOT_REVIEWED: entry('Conflict', "The change touches a path that no accepted hunk covers.", false),
  PATH_READ_DENIED: entry('Refused', "Policy forbids reading this path.", false),
  PATH_WRITE_DENIED: entry('Refused', "Policy forbids writing this path.", false),
  PAYLOAD_TOO_LARGE: entry('Limit reached', "A legacy file operation received a body above its limit.", false),
  PORT_LIMIT: entry('Limit reached', "The workspace holds the most forwarded ports allowed.", false),
  PORT_NOT_FORWARDED: entry('Not found', "The port is not forwarded for this workspace.", false),
  PREVIEW_ORIGIN_REFUSED: entry('Refused', "The preview origin is not allowed.", false),
  RECORD_INVALID: entry('Invalid', "A response failed its closed record schema.", false),
  REVISION_NOT_ON_CHAIN: entry('Invalid', "The revision is not on the recorded chain.", false),
  SCOPE_REQUIRED: entry('Refused', "The call needs a scope the principal lacks.", false),
  SEARCH_LIMIT: entry('Limit reached', "The search exceeded its result or time limit.", false),
  SECRET_REFERENCE_UNRESOLVED: entry('Invalid', "A secret reference did not resolve.", false),
  SHELL_CAPABILITY_ABSENT: entry('Unavailable', "The host shell did not declare this native capability.", false),
  SOURCE_CONFLICT: entry('Conflict', "The source revision no longer matches the caller's revision.", false),
  SURFACE_ORIGIN_REFUSED: entry('Refused', "The web surface origin is not allowed.", false),
  TASK_LIMIT: entry('Limit reached', "The workspace holds the most tasks allowed.", false),
  TERMINAL_ELEVATION_REQUIRED: entry('Refused', "The terminal needs an approved elevation first.", false),
  TERMINAL_FRAME_INVALID: entry('Invalid', "A terminal frame failed its shape check.", false),
  TERMINAL_LIMIT: entry('Limit reached', "The workspace holds the most terminals allowed.", false),
  TOOL_NOT_ADMITTED: entry('Refused', "The tool pack entry is not admitted for this workspace.", false),
  UNAVAILABLE_OFFLINE: entry('Unavailable', "The feature needs a durable store or a network.", true),
  UPSTREAM_LICENCE_REFUSED: entry('Refused', "A part's licence is not on the allowed list.", false),
  UPSTREAM_NOTICE_MISSING: entry('Invalid', "A shipped part has no licence notice.", false),
  UPSTREAM_TIER_VIOLATION: entry('Invalid', "A part sits in the wrong tier for how it is used.", false),
  UPSTREAM_TYPE_LEAKED: entry('Invalid', "A part's type appears in an exported signature.", false),
  UPSTREAM_UNREGISTERED: entry('Invalid', "A shipped part has no registry entry.", false),
  VCS_GATES_FAILED: entry('Conflict', "The version control gates failed on the change.", false),
  WATCH_OVERFLOW: entry('Limit reached', "The change feed lost events and the caller must list again.", false),
  WORKSPACE_ANONYMOUS_REFUSED: entry('Refused', "An anonymous caller asked for a workspace operation.", false),
  WORKSPACE_FORBIDDEN: entry('Refused', "The principal lacks the role or scope for this workspace.", false),
  WORKSPACE_LOCATION_UNREACHABLE: entry('Unavailable', "The host of the workspace location did not answer.", true),
  WORKSPACE_NOT_FOUND: entry('Not found', "The workspace does not exist or belongs to another tenant.", false),
  BUFFER_STATE_ILLEGAL: entry('Not allowed now', 'The buffer state does not allow this event now.', false),
  CHANNEL_OPEN_PARAMS_INVALID: entry('Invalid request', 'The channel open parameters do not match what this channel kind accepts.', false),
  CONFIRM_STATE_ILLEGAL: entry('Not allowed now', 'The confirm state does not allow this event now.', false),
  CONTEXT_STATE_ILLEGAL: entry('Not allowed now', 'The context state does not allow this event now.', false),
  DIRECTORY_STATE_ILLEGAL: entry('Not allowed now', 'The directory state does not allow this event now.', false),
  GIT_WRITE_STATE_ILLEGAL: entry('Not allowed now', 'The git write state does not allow this event now.', false),
  HUNK_STATE_ILLEGAL: entry('Not allowed now', 'The hunk state does not allow this event now.', false),
  MOUNT_STATE_ILLEGAL: entry('Not allowed now', 'The mount state does not allow this event now.', false),
  OFFLINE_STATE_ILLEGAL: entry('Not allowed now', 'The offline state does not allow this event now.', false),
  PAGE_STATE_ILLEGAL: entry('Not allowed now', 'The page state does not allow this event now.', false),
  RELAY_STATE_ILLEGAL: entry('Not allowed now', 'The relay state does not allow this event now.', false),
  TASK_STATE_ILLEGAL: entry('Not allowed now', 'The task state does not allow this event now.', false),
  TERMINAL_PANEL_STATE_ILLEGAL: entry('Not allowed now', 'The terminal panel state does not allow this event now.', false),
  TERMINAL_STATE_ILLEGAL: entry('Not allowed now', 'The terminal state does not allow this event now.', false),
  TRUST_FLOW_STATE_ILLEGAL: entry('Not allowed now', 'The trust flow state does not allow this event now.', false),
  WORKSPACE_TRUST_STATE_ILLEGAL: entry('Not allowed now', 'The workspace trust state does not allow this event now.', false),
  WORKSPACE_STATE_ILLEGAL: entry('Not allowed now', "The workspace lifecycle does not allow this event now.", false),
  WORKSPACE_TRUST_REQUIRED: entry('Refused', "The workspace is not yet trusted for this action.", false),
  WRITE_CONFLICT: entry('Conflict', "A legacy file write met a newer revision.", false),
}

export const FALLBACK_MESSAGE = 'The door refused this request.'

/** The state of a code outside the registry: it shows the code and one fixed text. */
function fallback(code: string): RefusalState {
  const shown = /^[A-Z][A-Z_]{0,63}$/.test(code) ? code : '[unknown code]'
  return { code: shown, state: 'Refused', message: `${FALLBACK_MESSAGE} (${shown})`, retryable: false }
}

export function isRegistryCode(code: string): code is RefusalCode {
  return (REFUSAL_CODES as readonly string[]).includes(code)
}

/** The worded state of one refusal code. */
export function refusalState(code: string): RefusalState {
  return isRegistryCode(code) ? { code, ...TABLE[code] } : fallback(code)
}

/** Every locked code with its state, for the exhaustiveness test. */
export function allRefusalStates(): RefusalState[] {
  return REFUSAL_CODES.map((code) => ({ code, ...TABLE[code] }))
}

/** The error every source method throws for a refusal. It carries the state and never a secret path. */
export class RefusalError extends Error {
  readonly code: string
  readonly state: RefusalState
  constructor(state: RefusalState) {
    super(`${state.code}: ${state.message}`)
    this.name = 'RefusalError'
    this.code = state.code
    this.state = state
  }
}

export const TIMEOUT_STATE: RefusalState = { code: 'TIMEOUT', state: 'Timed out', message: 'The call took too long. Try again.', retryable: true }

/** Map a transport rejection (`TransportError` or anything else) to a worded state (IDE-PACKAGE-R002.4). */
export function mapRefusal(error: unknown): RefusalState {
  if (error instanceof RefusalError) return error.state
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const e = error as { code: unknown; detail?: { code?: unknown } }
    if (e.code === 'REFUSED') {
      const code = typeof e.detail?.code === 'string' ? e.detail.code : 'REFUSED'
      return refusalState(code)
    }
    if (e.code === 'UNAVAILABLE') return refusalState('CLIENT_UNAVAILABLE')
    if (e.code === 'TIMEOUT') return TIMEOUT_STATE
  }
  return refusalState('CLIENT_UNAVAILABLE')
}

/** Throw the worded refusal for a code. */
export function refuse(code: string): never {
  throw new RefusalError(refusalState(code))
}

/** The message a person reads: the worded state, and the path only when it is not a secret path. */
export function describeRefusal(state: RefusalState, path?: string): string {
  return path === undefined ? state.message : `${state.message} (${redactPath(path)})`
}
