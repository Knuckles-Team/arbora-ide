import type { Channel } from './channel'
import type { FileEntry, FileList, FileRead, FileWriteResult } from './records'
import type { WorkspaceSource } from './source'
import type { PlanPreview } from './transport'

/** A change of a watched directory. `rescan` follows `WATCH_OVERFLOW`: the caller lists the directory again. */
export interface WatchEvent {
  type: 'created' | 'changed' | 'deleted' | 'rescan'
  path: string
  rev?: string
}

/** One file model over the providers (IDE-PACKAGE-R002.5). The host provider reads and writes `workspace.files.*`. */
export interface FileStore {
  readonly provider: 'host' | 'graph'
  list(path: string, cursor?: string | null): Promise<FileList>
  stat(path: string): Promise<FileEntry>
  read(path: string, range?: { offset: number; length: number }): Promise<FileRead>
  write(path: string, content: string, ifMatch: string, idempotencyKey: string): Promise<FileWriteResult>
  create(path: string, kind: 'file' | 'dir', content?: string): Promise<FileWriteResult>
  rename(path: string, to: string): Promise<FileWriteResult>
  /** Delete asks for plan confirmation: `approve` receives the preview and returns the person's answer. */
  delete(path: string, approve: (preview: PlanPreview) => Promise<boolean>): Promise<boolean>
  /** Follow one open directory over a `watch` channel; the returned channel closes on collapse. */
  watch(dir: string, onEvent: (event: WatchEvent) => void): Promise<Channel>
}

const isPreview = (v: unknown): v is PlanPreview => typeof v === 'object' && v !== null && typeof (v as PlanPreview).plan_ref === 'string'

/** Decode one watch frame: a JSON event, or `{ events: [...] }`. A frame that does not parse is ignored. */
export function parseWatchFrame(data: string | Uint8Array): WatchEvent[] {
  let value: unknown
  try {
    value = JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data))
  } catch {
    return []
  }
  const list = typeof value === 'object' && value !== null && Array.isArray((value as { events?: unknown }).events) ? (value as { events: unknown[] }).events : [value]
  const out: WatchEvent[] = []
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue
    const { type, path, rev } = item as Record<string, unknown>
    if (type === 'overflow') out.push({ type: 'rescan', path: typeof path === 'string' ? path : '' })
    else if ((type === 'created' || type === 'changed' || type === 'deleted' || type === 'rescan') && typeof path === 'string') out.push({ type, path, ...(typeof rev === 'string' ? { rev } : {}) })
  }
  return out
}

export function createHostFileStore(source: WorkspaceSource, workspaceId: string): FileStore {
  return {
    provider: 'host',
    list: (path, cursor) => source.invoke('workspace.files.list', { workspace_id: workspaceId, path, cursor: cursor ?? null }),
    stat: (path) => source.invoke('workspace.files.stat', { workspace_id: workspaceId, path }),
    read: (path, range) => source.invoke('workspace.files.read', { workspace_id: workspaceId, path, ...(range ?? {}) }),
    write: (path, content, ifMatch, idempotencyKey) =>
      source.invoke('workspace.files.write', { workspace_id: workspaceId, path, content, if_match: ifMatch, idempotency_key: idempotencyKey }),
    create: (path, kind, content) => source.invoke('workspace.files.create', { workspace_id: workspaceId, path, kind, ...(content === undefined ? {} : { content }) }),
    rename: (path, to) => source.invoke('workspace.files.rename', { workspace_id: workspaceId, path, to }),
    async delete(path, approve) {
      const first = await source.invoke('workspace.files.delete', { workspace_id: workspaceId, path })
      if (!isPreview(first)) return true
      if (!(await approve(first))) return false
      await source.execute('workspace.files.delete', { workspace_id: workspaceId, path }, first.plan_ref)
      return true
    },
    async watch(dir, onEvent) {
      const channel = await source.openChannel('watch', { workspace_id: workspaceId, path: dir })
      channel.onMessage((data) => {
        for (const event of parseWatchFrame(data)) onEvent(event)
      })
      return channel
    },
  }
}
