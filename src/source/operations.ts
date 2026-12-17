import type { z } from 'zod'
import { OPERATIONS } from './registry.gen'
import {
  ChangesetListSchema,
  CheckRunListSchema,
  ChannelOpenSchema,
  DraftChangesetSchema,
  FileEntrySchema,
  FileListSchema,
  FileReadSchema,
  FileWriteResultSchema,
  OkSchema,
  OpaqueSchema,
  WorkspaceCapabilitiesSchema,
  WorkspaceContextSchema,
  WorkspaceListSchema,
  WorkspaceSchema,
  type ChangesetList,
  type CheckRunList,
  type ChannelOpen,
  type DraftChangeset,
  type FileEntry,
  type FileList,
  type FileRead,
  type FileWriteResult,
  type WorkspaceCapabilities,
  type WorkspaceContext,
  type Workspace,
  type WorkspaceList,
} from './records'
import type { PlanPreview } from './transport'

export { OPERATIONS, REGISTRY_DIGEST } from './registry.gen'

/** The 43 page-callable operation names, from the generated registry lock. */
export type OperationName = (typeof OPERATIONS)[number]['name']
type OperationEntry = (typeof OPERATIONS)[number]
export type PlanOperationName = Extract<OperationEntry, { effect: 'plan' }>['name']

export const OPERATION_NAMES: readonly OperationName[] = OPERATIONS.map((o) => o.name)
export const PLAN_OPERATIONS: readonly PlanOperationName[] = OPERATIONS.filter((o) => o.effect === 'plan').map((o) => o.name) as PlanOperationName[]

export function isOperation(name: string): name is OperationName {
  return (OPERATION_NAMES as readonly string[]).includes(name)
}

export function isPlanOperation(name: string): name is PlanOperationName {
  return (PLAN_OPERATIONS as readonly string[]).includes(name)
}

export type Params = Record<string, unknown>

/** Params the editor sends for the operations it calls. Other operations take a plain object. */
export interface ParamsMap {
  'workspace.get': { workspace_id: string }
  'workspace.capabilities.get': { workspace_id: string }
  'workspace.files.list': { workspace_id: string; path: string; cursor?: string | null }
  'workspace.files.stat': { workspace_id: string; path: string }
  'workspace.files.read': { workspace_id: string; path: string; offset?: number; length?: number }
  'workspace.files.write': { workspace_id: string; path: string; content: string; if_match: string; idempotency_key: string }
  'workspace.files.create': { workspace_id: string; path: string; kind: 'file' | 'dir'; content?: string }
  'workspace.files.rename': { workspace_id: string; path: string; to: string; if_match?: string }
  'workspace.files.delete': { workspace_id: string; path: string; if_match?: string }
  'workspace.changeset.list': { workspace_id?: string }
  'workspace.changeset.get': { workspace_id: string; draft_id: string }
  'workspace.context.set': { workspace_id: string; context: WorkspaceContext }
  'workspace.context.get': { workspace_id: string }
  'workspace.channel.open': { workspace_id: string; kind: string; session_id?: string; last_seq?: number; terminal_id?: string }
}

export type ParamsOf<K extends OperationName> = K extends keyof ParamsMap ? ParamsMap[K] : Params

/** The answer type of each operation the editor reads typed. */
export interface ResultMap {
  'workspace.list': WorkspaceList
  'workspace.get': Workspace
  'workspace.capabilities.get': WorkspaceCapabilities
  'workspace.files.list': FileList
  'workspace.files.stat': FileEntry
  'workspace.files.read': FileRead
  'workspace.files.write': FileWriteResult
  'workspace.files.create': FileWriteResult
  'workspace.files.rename': FileWriteResult
  'workspace.files.delete': Record<string, unknown>
  'workspace.checks.list': CheckRunList
  'workspace.changeset.list': ChangesetList
  'workspace.changeset.get': DraftChangeset
  'workspace.context.get': WorkspaceContext
  'workspace.context.set': WorkspaceContext
  'workspace.channel.open': ChannelOpen
}

export type ResultOf<K extends OperationName> = K extends keyof ResultMap ? ResultMap[K] : Record<string, unknown>

/** The call result: a plan operation resolves a preview first. */
export type InvokeResult<K extends OperationName> = K extends PlanOperationName ? PlanPreview | ResultOf<K> : ResultOf<K>

export const RESULT_SCHEMAS: Partial<Record<OperationName, z.ZodType>> = {
  'workspace.list': WorkspaceListSchema,
  'workspace.get': WorkspaceSchema,
  'workspace.capabilities.get': WorkspaceCapabilitiesSchema,
  'workspace.files.list': FileListSchema,
  'workspace.files.stat': FileEntrySchema,
  'workspace.files.read': FileReadSchema,
  'workspace.files.write': FileWriteResultSchema,
  'workspace.files.create': FileWriteResultSchema,
  'workspace.files.rename': FileWriteResultSchema,
  'workspace.checks.list': CheckRunListSchema,
  'workspace.changeset.list': ChangesetListSchema,
  'workspace.changeset.get': DraftChangesetSchema,
  'workspace.context.get': WorkspaceContextSchema,
  'workspace.context.set': WorkspaceContextSchema,
  'workspace.channel.open': ChannelOpenSchema,
}

export { OkSchema, OpaqueSchema }
