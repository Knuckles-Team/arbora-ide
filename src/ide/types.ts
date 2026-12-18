import type { PlanPreview, Workspace, WorkspaceContext, WorkspaceSource } from '../source'
import type { IdeAction } from './actions'

export type ShellCapability = 'keyRow' | 'durableStore' | 'biometric' | 'voice' | 'share' | 'filePicker' | 'clipboard'
export const SHELL_CAPABILITIES: readonly ShellCapability[] = ['keyRow', 'durableStore', 'biometric', 'voice', 'share', 'filePicker', 'clipboard']

export interface KeyRowLayout {
  schema_version: 1
  keys: string[]
}

export interface ShellBridge {
  capabilities: Readonly<Record<ShellCapability, boolean>>
  keyRow?: { show(layout: KeyRowLayout): void; hide(): void; onKey(fn: (key: string) => void): () => void }
  durableStore?: {
    get(key: string): Promise<Uint8Array | null>
    put(key: string, value: Uint8Array): Promise<void>
    delete(key: string): Promise<void>
    list(prefix: string): Promise<string[]>
    quota(): Promise<{ used: number; cap: number }>
  }
  biometric?: { prompt(reason: string): Promise<boolean> }
  voice?: { start(onText: (text: string, final: boolean) => void): Promise<() => void> }
  share?: { share(item: { title: string; text: string }): Promise<void> }
  filePicker?: { pick(options: { multiple: boolean }): Promise<{ name: string; bytes: Uint8Array }[]> }
  clipboard?: { readText(): Promise<string>; writeText(text: string): Promise<void> }
}

export interface PlatformInfo {
  kind: 'desktop' | 'phone' | 'web'
  os?: string
  hardwareKeyboard?: boolean
  reservedShortcuts?: string[]
  allowedOrigins?: string[]
}

export interface KeymapProfile {
  profile?: string
  reserved?: string[]
}

export interface ViewerEntry {
  mime: string
  factory: (container: HTMLElement, bytes: Uint8Array) => { dispose(): void }
}

export interface MountOptions {
  source: WorkspaceSource
  shell?: ShellBridge
  layout?: 'auto' | 'wide' | 'compact'
  keymap?: KeymapProfile
  platform?: PlatformInfo
  viewers?: ViewerEntry[]
  /** The workspace to open. Without it the editor opens the first `Ready` workspace of `workspace.list`. */
  workspaceId?: string
  /**
   * The nonce of the host's `style-src 'nonce-...'` policy. The editor and the terminal give it to every style element
   * they create, so a page that allows styles only from its own origin and this nonce shows no violation.
   */
  cspNonce?: string
}

/** A style nonce is a base64 or base64url value of at least 8 characters, as a Content-Security-Policy nonce is. */
export const CSP_NONCE_PATTERN = /^[A-Za-z0-9+/_-]{8,}={0,2}$/
export const isCspNonce = (value: unknown): value is string => typeof value === 'string' && CSP_NONCE_PATTERN.test(value)

/** The payload of the `confirm` event: one plan-confirmed write waiting for a person. */
export type ConfirmRequest = IdeEvents['confirm']
export type { PlanPreview }

export type ConnectionState = 'Online' | 'Offline' | 'Syncing' | 'Conflicted'

export interface AgentRequest {
  kind: 'explain' | 'fix_diagnostic' | 'write_test' | 'voice'
  digest: string
  diagnostic_id?: string
  text?: string
}

export interface IdeEvents {
  context: { context: WorkspaceContext; request?: AgentRequest }
  dirty: { paths: string[] }
  review: { workspace_id: string; draft_id: string; hunk_count: number }
  connection: { state: ConnectionState }
  detach: { panel: string }
  confirm: { id: string; op: string; summary: string; plan_ref: string; expires_at: string }
}
export type IdeEventName = keyof IdeEvents
export const IDE_EVENT_NAMES: readonly IdeEventName[] = ['context', 'dirty', 'review', 'connection', 'detach', 'confirm']

/** A listener may return `true` for `confirm` to say the host shows its own dialog and answers with `confirm.result`. */
export type IdeListener<E extends IdeEventName> = (payload: IdeEvents[E]) => void | boolean

export interface IdeSnapshot {
  isDemo: boolean
  workspace: Workspace | null
  /** The worded refusal when the workspace did not open. */
  refusal: { code: string; message: string } | null
  layout: 'wide' | 'compact'
  connection: ConnectionState
  activePath: string | null
  openPaths: string[]
  dirtyPaths: string[]
  panel: string | null
  theme: string
}

export interface IdeHandle {
  open(path: string): Promise<void>
  dispatch(action: IdeAction): void
  getState(): IdeSnapshot
  on<E extends IdeEventName>(event: E, listener: IdeListener<E>): () => void
  dispose(): void
}
