import type { Buffer } from '../buffer/buffer-store'

export interface MergeViewActions {
  keepMine(): void
  takeTheirs(): void
  /** Save the merged text the person typed. */
  useMerged(text: string): void
}

/**
 * The three-way merge view (IDE-EDITOR-R001.1): the buffer opens it when a save meets `FILE_CONFLICT` or the host
 * file changes under unsaved edits. It shows the base, the person's text and the host's text, and one editable
 * result that starts with the person's text. Nothing is overwritten until the person picks one of three actions.
 */
export function createMergeView(buffer: Buffer, actions: MergeViewActions): HTMLElement {
  const root = document.createElement('section')
  root.className = 'ide-merge'
  root.setAttribute('role', 'alertdialog')
  root.setAttribute('aria-label', `Merge ${buffer.path}`)
  const title = document.createElement('p')
  title.className = 'ide-merge-title'
  title.textContent = `FILE_CONFLICT: ${buffer.path} changed on the host. Choose how to keep your edits.`
  const columns = document.createElement('div')
  columns.className = 'ide-merge-columns'
  const column = (label: string, text: string | null, editable = false): HTMLTextAreaElement => {
    const wrap = document.createElement('label')
    wrap.className = 'ide-merge-column'
    const caption = document.createElement('span')
    caption.textContent = label
    const area = document.createElement('textarea')
    area.value = text ?? ''
    area.readOnly = !editable
    area.setAttribute('aria-label', label)
    area.spellcheck = false
    wrap.append(caption, area)
    columns.append(wrap)
    return area
  }
  column('Base (last saved)', buffer.base)
  column('Yours', buffer.text)
  column(buffer.theirs?.text === null ? 'Host version (file deleted)' : 'Host version', buffer.theirs?.text ?? '')
  const result = column('Result', buffer.text, true)
  const bar = document.createElement('div')
  bar.className = 'ide-merge-actions'
  const button = (label: string, run: () => void): void => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label
    b.addEventListener('click', run)
    bar.append(b)
  }
  button('Use result', () => actions.useMerged(result.value))
  button('Keep mine', () => actions.keepMine())
  button('Take host version', () => actions.takeTheirs())
  root.append(title, columns, bar)
  return root
}
