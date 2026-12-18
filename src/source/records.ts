import './zod-config'
import { z } from 'zod'
import { findForbiddenField } from './redact'

/** Closed records of the workspace source (IDE-PACKAGE-R002.1). Each carries `schema_version` and refuses an unknown field. */
const V = z.literal(1)
const int = z.number().int()
const nint = z.number().int().nonnegative()

export const LOCATIONS = ['local', 'remote', 'container', 'cloud'] as const
export const WORKSPACE_STATES = ['Absent', 'Provisioning', 'Ready', 'Suspended', 'Failed', 'Stopped'] as const

export const WorkspaceSchema = z.strictObject({
  schema_version: V,
  id: z.string(),
  tenant: z.string(),
  repository: z.string(),
  branch: z.string(),
  revision: z.string(),
  location: z.enum(LOCATIONS),
  state: z.enum(WORKSPACE_STATES),
  trust: z.enum(['Untrusted', 'Trusted']),
  provider: z.enum(['host', 'graph']),
  environment: z.strictObject({ source: z.string(), status: z.string(), versions: z.record(z.string(), z.string()) }),
  secret_refs: z.array(z.strictObject({ name: z.string(), scheme: z.string() })),
  denied: z.array(z.string()),
  rev: z.string(),
  updated_at: z.string(),
})

export const FileEntrySchema = z.strictObject({
  schema_version: V,
  name: z.string(),
  kind: z.enum(['file', 'dir', 'symlink', 'unknown']),
  size: nint,
  mtime_ns: nint,
  rev: z.string(),
  secret_hint: z.boolean(),
  link_target: z.string().nullable(),
})

export const FileReadSchema = z.strictObject({
  schema_version: V,
  path: z.string(),
  offset: nint,
  length: nint,
  content: z.string(),
  encoding: z.enum(['utf-8', 'base64']),
  binary: z.boolean(),
  rev: z.string(),
  next_offset: nint.nullable(),
})

export const FileWriteResultSchema = z.strictObject({ schema_version: V, path: z.string(), rev: z.string(), size: nint })

const Position = z.strictObject({ line: nint, column: nint })

/** The typed marker that stands for a withheld path (IDE-EDITOR-R004.1). */
export const WithheldSchema = z.strictObject({ withheld: z.literal(true) })

export const WorkspaceContextSchema = z.strictObject({
  schema_version: V,
  workspace_id: z.string(),
  /** A path, null when no file is active, or the closed marker for a secret-looking path: its name never leaves. */
  active_file: z.union([z.string(), WithheldSchema]).nullable(),
  selection: z.strictObject({ start: nint, end: nint, text: z.string() }).nullable(),
  cursor: Position.nullable(),
  dirty: z.array(z.string()),
  open_files: z.array(z.string()),
  diagnostics_count: z.strictObject({ errors: nint, warnings: nint, info: nint }),
  trust: z.enum(['Untrusted', 'Trusted']),
  task_status: z.string().nullable(),
  digest: z.string(),
})

export const HunkSchema = z.strictObject({
  schema_version: V,
  id: z.string(),
  path: z.string(),
  old_start: nint,
  old_lines: nint,
  new_start: nint,
  new_lines: nint,
  patch: z.string(),
  state: z.enum(['Proposed', 'Accepted', 'Rejected', 'Stale', 'Applied']),
})

export const DraftChangesetSchema = z.strictObject({
  schema_version: V,
  id: z.string(),
  workspace_id: z.string(),
  base_revision: z.string(),
  author: z.strictObject({ kind: z.enum(['person', 'agent']), id: z.string() }),
  state: z.enum(['Open', 'Accepted', 'Discarded', 'Stale']),
  reason: z.string(),
  spec_rows: z.array(z.string()),
  hunk_count: nint,
  hunks: z.array(HunkSchema),
})

export const CheckRunSchema = z.strictObject({
  schema_version: V,
  id: z.string(),
  kind: z.enum(['gate', 'task', 'test']),
  name: z.string(),
  state: z.string(),
  started_at: z.string().nullable(),
  finished_at: z.string().nullable(),
  summary: z.strictObject({ passed: nint, failed: nint, skipped: nint }),
})

export const ChannelKindSchema = z.enum(['watch', 'terminal', 'lsp', 'dap', 'task', 'collab', 'presence'])

export const ChannelOpenSchema = z.strictObject({
  schema_version: V,
  channel_id: z.string(),
  session_id: z.string(),
  kind: ChannelKindSchema,
  resume_window_ms: int.positive().default(60000),
  max_message_bytes: int.positive().default(1048576),
  replay_bytes: nint,
  last_seq: nint,
})

export const WorkspaceCapabilitiesSchema = z.strictObject({
  schema_version: V,
  workspace_id: z.string(),
  session_id: z.string(),
  protocol_versions: z.record(z.string(), z.union([z.string(), z.number()])),
  features: z.record(z.string(), z.boolean()),
  limits: z.record(z.string(), z.number()),
  keybinding_profiles: z.array(z.string()),
  reserved_shortcuts: z.array(z.string()),
  focus_rules: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  channel_kinds: z.array(ChannelKindSchema),
})

export type Workspace = z.infer<typeof WorkspaceSchema>
export type FileEntry = z.infer<typeof FileEntrySchema>
export type FileRead = z.infer<typeof FileReadSchema>
export type FileWriteResult = z.infer<typeof FileWriteResultSchema>
export type WorkspaceContext = z.infer<typeof WorkspaceContextSchema>
export type DraftChangeset = z.infer<typeof DraftChangesetSchema>
export type Hunk = z.infer<typeof HunkSchema>
export type CheckRun = z.infer<typeof CheckRunSchema>
export type ChannelOpen = z.infer<typeof ChannelOpenSchema>
export type WorkspaceCapabilities = z.infer<typeof WorkspaceCapabilitiesSchema>

/** The ten closed records by name. */
export const RECORD_SCHEMAS = {
  Workspace: WorkspaceSchema,
  FileEntry: FileEntrySchema,
  FileRead: FileReadSchema,
  FileWriteResult: FileWriteResultSchema,
  WorkspaceContext: WorkspaceContextSchema,
  DraftChangeset: DraftChangesetSchema,
  Hunk: HunkSchema,
  CheckRun: CheckRunSchema,
  ChannelOpen: ChannelOpenSchema,
  WorkspaceCapabilities: WorkspaceCapabilitiesSchema,
} as const

/** Closed envelopes of the list answers. */
export const WorkspaceListSchema = z.strictObject({ schema_version: V, workspaces: z.array(WorkspaceSchema) })
export const FileListSchema = z.strictObject({ schema_version: V, entries: z.array(FileEntrySchema), next_cursor: z.string().nullable() })
export const ChangesetListSchema = z.strictObject({ schema_version: V, drafts: z.array(DraftChangesetSchema) })
export const CheckRunListSchema = z.strictObject({ schema_version: V, runs: z.array(CheckRunSchema) })
export const FileCreateResultSchema = FileWriteResultSchema
export const OkSchema = z.strictObject({ schema_version: V, ok: z.literal(true) })

/** An answer whose shape the page does not read. It stays a plain object and refuses forbidden fields. */
export const OpaqueSchema = z.record(z.string(), z.unknown())

export type WorkspaceList = z.infer<typeof WorkspaceListSchema>
export type FileList = z.infer<typeof FileListSchema>
export type ChangesetList = z.infer<typeof ChangesetListSchema>
export type CheckRunList = z.infer<typeof CheckRunListSchema>

/** Thrown when a response fails its closed record schema. The message names the record and the first field path only. */
export class RecordInvalidError extends Error {
  readonly code = 'RECORD_INVALID'
  constructor(record: string, detail: string) {
    super(`RECORD_INVALID: ${record} ${detail}`)
    this.name = 'RecordInvalidError'
  }
}

/** Decode one response with its schema; a failure never echoes a value. */
export function decodeRecord<T>(name: string, schema: z.ZodType<T>, value: unknown): T {
  const forbidden = findForbiddenField(value)
  if (forbidden) throw new RecordInvalidError(name, `holds the field ${forbidden}`)
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const where = issue ? issue.path.join('.') || '(root)' : '(root)'
    throw new RecordInvalidError(name, `fails at ${where}`)
  }
  return parsed.data
}
