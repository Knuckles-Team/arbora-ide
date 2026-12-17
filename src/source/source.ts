import { openChannel as openChannelOn, type Channel } from './channel'
import { createHostFileStore, type FileStore } from './filestore'
import { isOperation, isPlanOperation, RESULT_SCHEMAS, OpaqueSchema, type InvokeResult, type OperationName, type ParamsOf, type PlanOperationName, type ResultOf } from './operations'
import { decodeRecord, RecordInvalidError } from './records'
import { mapRefusal, refuse, RefusalError, refusalState } from './refusals'
import { CALL_TIMEOUT_MS, type ArboraTransport, type PlanPreview } from './transport'

/** The package contract: one typed `invoke` over the 43 operations, channels and a file store (IDE-PACKAGE-R002.1). */
export interface WorkspaceSource {
  /** True for the labelled in-memory demo. The marker belongs to the source, never to a record. */
  readonly isDemo: boolean
  invoke<K extends OperationName>(op: K, params: ParamsOf<K>): Promise<InvokeResult<K>>
  /** Resend a plan-confirmed operation after the person approved its preview. */
  execute<K extends PlanOperationName>(op: K, params: ParamsOf<K>, planRef: string): Promise<ResultOf<K>>
  openChannel(kind: string, params?: Record<string, unknown>): Promise<Channel>
  fileStore(workspaceId: string): FileStore
}

export const isPlanPreview = (value: unknown): value is PlanPreview =>
  typeof value === 'object' && value !== null && typeof (value as PlanPreview).plan_ref === 'string' && typeof (value as PlanPreview).summary === 'string'

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject({ code: 'TIMEOUT' }), ms)
    promise.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

/** Build the live source from the transport the host injects. The source holds no credential. */
export function createArboraSource(transport: ArboraTransport): WorkspaceSource {
  async function call(op: string, params: Record<string, unknown>): Promise<unknown> {
    if (!isOperation(op)) refuse('OP_NOT_ALLOWED')
    let raw: unknown
    try {
      raw = await withTimeout(transport.invoke(op, params), CALL_TIMEOUT_MS)
    } catch (error) {
      throw new RefusalError(mapRefusal(error))
    }
    if (isPlanOperation(op) && params.execute !== true && isPlanPreview(raw)) return raw
    try {
      return decodeRecord(op, RESULT_SCHEMAS[op] ?? OpaqueSchema, raw)
    } catch (error) {
      if (error instanceof RecordInvalidError) throw new RefusalError(refusalState('RECORD_INVALID'))
      throw error
    }
  }

  const source: WorkspaceSource = {
    isDemo: false,
    invoke: (op, params) => call(op, params as Record<string, unknown>) as Promise<InvokeResult<typeof op>>,
    execute: (op, params, planRef) => call(op, { ...(params as Record<string, unknown>), plan_ref: planRef, execute: true }) as Promise<ResultOf<typeof op>>,
    openChannel: (kind, params = {}) => openChannelOn(transport, kind, params),
    fileStore: (workspaceId) => createHostFileStore(source, workspaceId),
  }
  return source
}
