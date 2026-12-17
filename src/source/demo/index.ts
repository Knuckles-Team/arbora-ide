import { Channel } from '../channel'
import type { FileStore } from '../filestore'
import { isOperation, isPlanOperation, OPERATIONS, type InvokeResult, type OperationName, type ParamsOf, type PlanOperationName, type ResultOf } from '../operations'
import type { FileEntry, FileList, FileRead, Workspace } from '../records'
import { refuse } from '../refusals'
import type { WorkspaceSource } from '../source'
import { DEMO_FILES } from './files'

/** The label every demo element carries (IDE-PACKAGE-R002.3). */
export const DEMO_LABEL = 'DEMO'
export const DEMO_WORKSPACE_ID = 'demo'
const DEMO_REV = 'demo-1'
const PAGE = 1000

const encoder = new TextEncoder()

const WORKSPACE: Workspace = {
  schema_version: 1,
  id: DEMO_WORKSPACE_ID,
  tenant: 'demo',
  repository: 'demo/sample',
  branch: 'main',
  revision: 'demo0',
  location: 'local',
  state: 'Ready',
  trust: 'Untrusted',
  provider: 'host',
  environment: { source: 'demo', status: 'ready', versions: {} },
  secret_refs: [],
  denied: [],
  rev: DEMO_REV,
  updated_at: '2026-01-01T00:00:00Z',
}

function normalize(path: string): string {
  const parts = path.split('/').filter((p) => p !== '' && p !== '.')
  if (parts.includes('..')) refuse('PATH_ESCAPE')
  return parts.join('/')
}

function listDir(dir: string, cursor: string | null | undefined): FileList {
  const prefix = dir === '' ? '' : `${dir}/`
  const seen = new Map<string, FileEntry>()
  for (const [path, text] of Object.entries(DEMO_FILES)) {
    if (!path.startsWith(prefix)) continue
    const rest = path.slice(prefix.length)
    const slash = rest.indexOf('/')
    const name = slash < 0 ? rest : rest.slice(0, slash)
    seen.set(name, {
      schema_version: 1,
      name,
      kind: slash < 0 ? 'file' : 'dir',
      size: slash < 0 ? encoder.encode(text).byteLength : 0,
      mtime_ns: 0,
      rev: DEMO_REV,
      secret_hint: false,
      link_target: null,
    })
  }
  if (dir !== '' && seen.size === 0) refuse('FILE_NOT_FOUND')
  const all = [...seen.values()].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'dir' ? -1 : 1))
  const start = cursor ? Number(cursor) : 0
  const page = all.slice(start, start + PAGE)
  return { schema_version: 1, entries: page, next_cursor: start + PAGE < all.length ? String(start + PAGE) : null }
}

function readFile(path: string, offset = 0, length?: number): FileRead {
  const text = DEMO_FILES[path]
  if (text === undefined) refuse('FILE_NOT_FOUND')
  const bytes = encoder.encode(text)
  const end = length === undefined ? bytes.byteLength : Math.min(bytes.byteLength, offset + length)
  const slice = new TextDecoder().decode(bytes.slice(offset, end))
  return { schema_version: 1, path, offset, length: end - offset, content: slice, encoding: 'utf-8', binary: false, rev: DEMO_REV, next_offset: end < bytes.byteLength ? end : null }
}

function answer(op: OperationName, params: Record<string, unknown>): unknown {
  switch (op) {
    case 'workspace.list':
      return { schema_version: 1, workspaces: [WORKSPACE] }
    case 'workspace.get':
      return WORKSPACE
    case 'workspace.capabilities.get':
      return {
        schema_version: 1,
        workspace_id: DEMO_WORKSPACE_ID,
        session_id: 'demo',
        protocol_versions: {},
        features: {},
        limits: {},
        keybinding_profiles: ['default'],
        reserved_shortcuts: [],
        focus_rules: {},
        channel_kinds: [],
      }
    case 'workspace.trust.get':
      return { schema_version: 1, trust: 'Untrusted' }
    case 'workspace.files.list':
      return listDir(normalize(String(params.path ?? '')), params.cursor as string | null | undefined)
    case 'workspace.files.stat': {
      const path = normalize(String(params.path ?? ''))
      const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
      const name = path.slice(path.lastIndexOf('/') + 1)
      const entry = listDir(dir, null).entries.find((e) => e.name === name)
      if (!entry) refuse('FILE_NOT_FOUND')
      return entry
    }
    case 'workspace.files.read':
      return readFile(normalize(String(params.path ?? '')), Number(params.offset ?? 0), params.length === undefined ? undefined : Number(params.length))
    case 'workspace.search.text': {
      const query = String(params.query ?? '')
      const matches = query === '' ? [] : Object.entries(DEMO_FILES).flatMap(([path, text]) => text.split('\n').flatMap((line, i) => (line.includes(query) ? [{ path, line: i + 1, text: line }] : [])))
      return { schema_version: 1, matches }
    }
    default:
      break
  }
  const entry = OPERATIONS.find((o) => o.name === op)
  // A write is read only; anything that starts a process or reads host state is absent.
  if (entry?.scope === 'workspace:write') refuse('PATH_WRITE_DENIED')
  return refuse('CAPABILITY_ABSENT')
}

/**
 * The in-memory, read-only demo workspace (IDE-PACKAGE-R002.3). It starts no process and holds no network code.
 * A host or the embed page chooses it explicitly; a failed live read never swaps it in.
 */
export function createDemoSource(): WorkspaceSource {
  const source: WorkspaceSource = {
    isDemo: true,
    async invoke<K extends OperationName>(op: K, params: ParamsOf<K>): Promise<InvokeResult<K>> {
      if (!isOperation(op)) refuse('OP_NOT_ALLOWED')
      return answer(op, params as Record<string, unknown>) as InvokeResult<K>
    },
    async execute<K extends PlanOperationName>(op: K): Promise<ResultOf<K>> {
      if (!isPlanOperation(op)) refuse('OP_NOT_ALLOWED')
      return refuse('PATH_WRITE_DENIED')
    },
    async openChannel(): Promise<Channel> {
      return refuse('CAPABILITY_ABSENT')
    },
    fileStore(): FileStore {
      const store: FileStore = {
        provider: 'host',
        list: (path, cursor) => source.invoke('workspace.files.list', { workspace_id: DEMO_WORKSPACE_ID, path, cursor: cursor ?? null }),
        stat: (path) => source.invoke('workspace.files.stat', { workspace_id: DEMO_WORKSPACE_ID, path }),
        read: (path, range) => source.invoke('workspace.files.read', { workspace_id: DEMO_WORKSPACE_ID, path, ...(range ?? {}) }),
        write: async () => refuse('PATH_WRITE_DENIED'),
        create: async () => refuse('PATH_WRITE_DENIED'),
        rename: async () => refuse('PATH_WRITE_DENIED'),
        delete: async () => refuse('PATH_WRITE_DENIED'),
        watch: async () => refuse('CAPABILITY_ABSENT'),
      }
      return store
    },
  }
  return source
}
