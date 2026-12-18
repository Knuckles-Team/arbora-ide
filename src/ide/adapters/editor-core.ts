/**
 * The one adapter of the editor core (IDE-PACKAGE-R001.5): every `@codemirror/*` import lives here.
 * No part type crosses an exported signature.
 */
import { defaultKeymap, history, historyKeymap, indentLess, indentMore, indentWithTab, redo, selectAll, undo, undoDepth } from '@codemirror/commands'
import { bracketMatching, codeFolding, syntaxHighlighting, foldAll, foldedRanges, foldCode, foldGutter, foldKeymap, foldService, indentOnInput, indentUnit, matchBrackets, unfoldAll, unfoldCode } from '@codemirror/language'
import { SearchQuery, highlightSelectionMatches, openSearchPanel, replaceAll, search, searchKeymap, selectNextOccurrence, setSearchQuery } from '@codemirror/search'
import { classHighlighter } from '@lezer/highlight'
import { grammarExtension, outlineOf, type GrammarHandle, type OutlineItem } from './grammars'
import { Annotation, Compartment, EditorSelection, EditorState, type Extension } from '@codemirror/state'
import { EditorView, crosshairCursor, drawSelection, dropCursor, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, rectangularSelection } from '@codemirror/view'

export type EditorCommand =
  | 'undo'
  | 'redo'
  | 'selectAll'
  | 'selectNextOccurrence'
  | 'addCursorAbove'
  | 'addCursorBelow'
  | 'fold'
  | 'unfold'
  | 'foldAll'
  | 'unfoldAll'
  | 'indentMore'
  | 'indentLess'
  | 'openFind'

export interface EditorOptions {
  doc: string
  readOnly?: boolean
  wrap?: boolean
  indent?: { kind: 'tabs' | 'spaces'; size: number }
  /** Keys the host reserved; a reserved chord is never handled by the editor. */
  reserved?: readonly string[]
  label?: string
  /** The style nonce of the host policy, given to every style element the editor core injects. */
  cspNonce?: string
}

export interface EditorHandle {
  readonly element: HTMLElement
  getText(): string
  /** Replace the whole text from outside (a reload). It is not an edit and is not undoable. */
  setText(text: string): void
  /** Replace the whole text as one undoable edit by the person (merge resolution). */
  replaceText(text: string): void
  selections(): { anchor: number; head: number }[]
  setSelections(ranges: { anchor: number; head?: number }[]): void
  cursor(): { line: number; column: number }
  run(command: EditorCommand): boolean
  find(query: { search: string; regex?: boolean; caseSensitive?: boolean; replace?: string }): number
  replaceAll(): void
  /** Type or paste text: every selection is replaced in one undoable edit. */
  insertText(text: string): void
  foldedCount(): number
  matchingBracket(pos: number): number | null
  undoDepth(): number
  setReadOnly(readOnly: boolean): void
  setWrap(wrap: boolean): void
  /** Apply a loaded grammar, or plain text for null. */
  setGrammar(grammar: GrammarHandle | null): void
  /** The id of the applied grammar, or null for plain text. */
  language(): string | null
  /** The outline from the parser tree: empty for plain text. */
  outline(): OutlineItem[]
  /** Move the cursor to the start of a 1-based line and scroll it into view. */
  goToLine(line: number): void
  /** Move the cursor to a document position and scroll it into view. */
  goTo(pos: number): void
  focus(): void
  onChange(listener: () => void): () => void
  onSelection(listener: () => void): () => void
  destroy(): void
}

let live = 0
/** Count of editor views not yet destroyed. */
export function liveEditorViews(): number {
  return live
}

const External = Annotation.define<boolean>()

function indentDepth(text: string): number {
  let n = 0
  for (const ch of text) {
    if (ch === ' ') n += 1
    else if (ch === '\t') n += 4
    else break
  }
  return n
}

/** Fold by indentation: a line folds when the following lines are indented deeper. */
const indentFold = foldService.of((state, from) => {
  const line = state.doc.lineAt(from)
  if (line.text.trim() === '') return null
  const base = indentDepth(line.text)
  let end = -1
  for (let n = line.number + 1; n <= state.doc.lines; n++) {
    const next = state.doc.line(n)
    if (next.text.trim() === '') continue
    if (indentDepth(next.text) <= base) break
    end = next.to
  }
  return end > line.to ? { from: line.to, to: end } : null
})

const theme = EditorView.theme({
  '&': { backgroundColor: 'var(--ide-editor-bg)', color: 'var(--ide-editor-fg)', height: '100%' },
  '.cm-content': { caretColor: 'var(--ide-caret)', fontFamily: 'var(--ide-font-mono)', fontSize: 'var(--ide-font-size)' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--ide-caret)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': { backgroundColor: 'var(--ide-selection)' },
  '.cm-gutters': { backgroundColor: 'var(--ide-gutter-bg)', color: 'var(--ide-gutter-fg)', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'var(--ide-active-line)' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--ide-active-line)' },
  '&.cm-focused .cm-matchingBracket': { backgroundColor: 'var(--ide-bracket-match)', outline: '1px solid var(--ide-focus)' },
  '.cm-searchMatch': { backgroundColor: 'var(--ide-search-match)' },
  '.cm-panels': { backgroundColor: 'var(--ide-panel-bg)', color: 'var(--ide-panel-fg)' },
})

function reservedFilter(reserved: readonly string[]) {
  // A reserved chord reaches the host: the editor keymaps below drop their binding for it.
  const set = new Set(reserved)
  return <T extends { key?: string; mac?: string; win?: string; linux?: string }>(bindings: readonly T[]): T[] =>
    bindings.filter((b) => ![b.key, b.mac, b.win, b.linux].some((k) => k !== undefined && set.has(k)))
}

function addCursor(view: EditorView, direction: -1 | 1): boolean {
  const { state } = view
  const ranges = [...state.selection.ranges]
  for (const range of state.selection.ranges) {
    const line = state.doc.lineAt(range.head)
    const target = line.number + direction
    if (target < 1 || target > state.doc.lines) continue
    const other = state.doc.line(target)
    const column = Math.min(range.head - line.from, other.length)
    ranges.push(EditorSelection.cursor(other.from + column))
  }
  view.dispatch({ selection: EditorSelection.create(ranges), scrollIntoView: true })
  return true
}

export function createEditor(parent: HTMLElement, options: EditorOptions): EditorHandle {
  const wrap = new Compartment()
  const editable = new Compartment()
  const language = new Compartment()
  let currentGrammar: string | null = null
  const filter = reservedFilter(options.reserved ?? [])
  const changeListeners = new Set<() => void>()
  const selectionListeners = new Set<() => void>()
  const unit = options.indent?.kind === 'tabs' ? '\t' : ' '.repeat(options.indent?.size ?? 2)

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: options.doc,
      extensions: [
        ...(options.cspNonce ? [EditorView.cspNonce.of(options.cspNonce)] : []),
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        drawSelection(),
        dropCursor(),
        history({ minDepth: 10000 }),
        EditorState.allowMultipleSelections.of(true),
        rectangularSelection(),
        crosshairCursor(),
        bracketMatching(),
        indentOnInput(),
        indentUnit.of(unit),
        codeFolding(),
        indentFold,
        foldGutter(),
        search({ top: true }),
        highlightSelectionMatches(),
        keymap.of([...filter(defaultKeymap), ...filter(historyKeymap), ...filter(foldKeymap), ...filter(searchKeymap), ...filter([indentWithTab])]),
        language.of([]),
        syntaxHighlighting(classHighlighter),
        wrap.of(options.wrap ? EditorView.lineWrapping : []),
        editable.of([EditorState.readOnly.of(Boolean(options.readOnly)), EditorView.editable.of(!options.readOnly)]),
        EditorView.contentAttributes.of({ 'aria-label': options.label ?? 'Editor', role: 'textbox', 'aria-multiline': 'true' }),
        theme,
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !update.transactions.some((t) => t.annotation(External))) for (const l of [...changeListeners]) l()
          if (update.selectionSet || update.docChanged) for (const l of [...selectionListeners]) l()
        }),
      ],
    }),
  })
  live += 1
  let destroyed = false

  const commands: Record<EditorCommand, (v: EditorView) => boolean> = {
    undo,
    redo,
    selectAll,
    selectNextOccurrence,
    addCursorAbove: (v) => addCursor(v, -1),
    addCursorBelow: (v) => addCursor(v, 1),
    fold: foldCode,
    unfold: unfoldCode,
    foldAll,
    unfoldAll,
    indentMore,
    indentLess,
    openFind: openSearchPanel,
  }

  return {
    element: view.dom,
    getText: () => view.state.doc.toString(),
    setText(text) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, annotations: [External.of(true)], selection: { anchor: 0 } })
    },
    replaceText(text) {
      if (view.state.readOnly) return
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, userEvent: 'input.merge' })
    },
    selections: () => view.state.selection.ranges.map((r) => ({ anchor: r.anchor, head: r.head })),
    setSelections(ranges) {
      view.dispatch({ selection: EditorSelection.create(ranges.map((r) => EditorSelection.range(r.anchor, r.head ?? r.anchor))) })
    },
    cursor() {
      const head = view.state.selection.main.head
      const line = view.state.doc.lineAt(head)
      return { line: line.number, column: head - line.from + 1 }
    },
    run(command) {
      return commands[command](view)
    },
    find(query) {
      const q = new SearchQuery({ search: query.search, regexp: query.regex ?? false, caseSensitive: query.caseSensitive ?? false, replace: query.replace ?? '' })
      view.dispatch({ effects: setSearchQuery.of(q) })
      if (!q.valid) return 0
      let count = 0
      const cursor = q.getCursor(view.state)
      for (let next = cursor.next(); !next.done; next = cursor.next()) count += 1
      return count
    },
    replaceAll() {
      replaceAll(view)
    },
    insertText(text) {
      if (view.state.readOnly) return
      view.dispatch(view.state.replaceSelection(text), { userEvent: 'input.type', scrollIntoView: true })
    },
    foldedCount() {
      let n = 0
      foldedRanges(view.state).between(0, view.state.doc.length, () => void n++)
      return n
    },
    matchingBracket(pos) {
      const match = matchBrackets(view.state, pos, 1) ?? matchBrackets(view.state, pos, -1)
      return match && match.matched && match.end ? match.end.from : null
    },
    undoDepth: () => undoDepth(view.state),
    setReadOnly(readOnly) {
      view.dispatch({ effects: editable.reconfigure([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]) })
    },
    language: () => currentGrammar,
    setGrammar(grammar) {
      currentGrammar = grammar?.id ?? null
      view.dispatch({ effects: language.reconfigure(grammarExtension(grammar) as Extension) })
    },
    outline: () => outlineOf(view.state),
    goToLine(line) {
      const n = Math.max(1, Math.min(line, view.state.doc.lines))
      view.dispatch({ selection: { anchor: view.state.doc.line(n).from }, scrollIntoView: true })
    },
    goTo(pos) {
      view.dispatch({ selection: { anchor: Math.max(0, Math.min(pos, view.state.doc.length)) }, scrollIntoView: true })
    },
    setWrap(on) {
      view.dispatch({ effects: wrap.reconfigure(on ? EditorView.lineWrapping : []) })
    },
    focus: () => view.focus(),
    onChange(l) {
      changeListeners.add(l)
      return () => changeListeners.delete(l)
    },
    onSelection(l) {
      selectionListeners.add(l)
      return () => selectionListeners.delete(l)
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      live -= 1
      changeListeners.clear()
      selectionListeners.clear()
      view.destroy()
    },
  }
}
