import type { PlanPreview } from '../../source'
import type { IdeEmitter } from '../events'
import { confirmReduce, type ConfirmEvent, type ConfirmState } from './confirm-machine'

interface Pending {
  /** The question as data, moved only by `confirmReduce`. */
  machine: ConfirmState
  resolve(approved: boolean): void
  dialog: HTMLElement | null
}

/**
 * Plan confirmation (contracts/host-embedding.md). `confirm` fires before a plan-confirmed write is resent. A host
 * that wants a native dialog answers `true` from its listener and later sends `confirm.result` with the same id.
 * Otherwise the editor shows its own dialog.
 */
export class ConfirmBroker {
  private readonly pending = new Map<string, Pending>()
  private counter = 0
  private readonly root: HTMLElement
  private readonly emitter: IdeEmitter

  constructor(root: HTMLElement, emitter: IdeEmitter) {
    this.root = root
    this.emitter = emitter
  }

  ask(op: string, preview: PlanPreview): Promise<boolean> {
    const id = `confirm-${++this.counter}`
    return new Promise<boolean>((resolve) => {
      const entry: Pending = { machine: { kind: 'Asked', id, op, plan_ref: preview.plan_ref }, resolve, dialog: null }
      this.pending.set(id, entry)
      const handled = this.emitter.emit('confirm', { id, op, summary: preview.summary, plan_ref: preview.plan_ref, expires_at: preview.expires_at })
      if (!handled) entry.dialog = this.showDialog(id, preview)
    })
  }

  /** The host's answer (`confirm.result`) or a click on the editor's own dialog. */
  answer(id: string, approved: boolean): void {
    this.settle(id, approved ? { type: 'Approve' } : { type: 'Decline' })
  }

  private settle(id: string, event: ConfirmEvent): void {
    const entry = this.pending.get(id)
    if (!entry) return
    const result = confirmReduce(entry.machine, event)
    if (!result.ok) return
    entry.machine = result.state
    const approved = result.state.kind === 'Approved'
    this.pending.delete(id)
    entry.dialog?.remove()
    entry.resolve(approved)
  }

  private showDialog(id: string, preview: PlanPreview): HTMLElement {
    const dialog = document.createElement('div')
    dialog.className = 'ide-confirm'
    dialog.setAttribute('role', 'alertdialog')
    dialog.setAttribute('aria-label', 'Confirm')
    const text = document.createElement('p')
    text.textContent = preview.summary
    const yes = document.createElement('button')
    yes.type = 'button'
    yes.textContent = 'Approve'
    yes.addEventListener('click', () => this.answer(id, true))
    const no = document.createElement('button')
    no.type = 'button'
    no.textContent = 'Cancel'
    no.addEventListener('click', () => this.answer(id, false))
    dialog.append(text, yes, no)
    this.root.append(dialog)
    return dialog
  }

  /** Cancel every open question (dispose). */
  dispose(): void {
    for (const id of [...this.pending.keys()]) this.settle(id, { type: 'Dispose' })
  }
}
