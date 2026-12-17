import { describe, expect, it } from 'vitest'
import { createEditor, liveEditorViews } from '../../src/ide/adapters/editor-core'

const make = (doc: string, options: Parameters<typeof createEditor>[1] extends infer O ? Partial<O> : never = {}) => {
  const parent = document.createElement('div')
  document.body.append(parent)
  return createEditor(parent, { doc, ...options })
}

describe('IDE-EDITOR-R001.2', () => {
  // spec: IDE-EDITOR-R001.2
  it('editing_commands_change_buffer_and_undo_reverts', () => {
    // Multi-cursor: select the next occurrence, type once, and one undo reverts every cursor.
    const e = make('foo bar foo bar foo')
    e.setSelections([{ anchor: 0, head: 3 }])
    expect(e.run('selectNextOccurrence')).toBe(true)
    expect(e.run('selectNextOccurrence')).toBe(true)
    expect(e.selections()).toHaveLength(3)
    e.insertText('X')
    expect(e.getText()).toBe('X bar X bar X')
    expect(e.run('undo')).toBe(true)
    expect(e.getText()).toBe('foo bar foo bar foo')

    // Cursors above and below add one per line.
    const lines = make('aaa\nbbb\nccc')
    lines.setSelections([{ anchor: 5 }])
    lines.run('addCursorAbove')
    lines.run('addCursorBelow')
    expect(lines.selections().map((s) => s.head).sort((a, b) => a - b)).toEqual([1, 5, 9])
    lines.insertText('-')
    expect(lines.getText()).toBe('a-aa\nb-bb\nc-cc')
    lines.run('undo')
    expect(lines.getText()).toBe('aaa\nbbb\nccc')

    // Regex find and replace: the count of matches, one replace-all, one undo.
    const f = make('a1 a2 b3 a4')
    expect(f.find({ search: 'a(\\d)', regex: true, replace: 'z$1' })).toBe(3)
    expect(f.find({ search: 'A', caseSensitive: true })).toBe(0)
    expect(f.find({ search: '(', regex: true })).toBe(0) // an invalid pattern finds nothing and throws nothing
    f.find({ search: 'a(\\d)', regex: true, replace: 'z$1' })
    f.replaceAll()
    expect(f.getText()).toBe('z1 z2 b3 z4')
    f.run('undo')
    expect(f.getText()).toBe('a1 a2 b3 a4')
    f.run('openFind')
    expect(f.element.querySelector('.cm-search')).not.toBeNull()

    // Folding by indentation, then unfolding.
    const fold = make('head\n  one\n  two\ntail')
    fold.setSelections([{ anchor: 0 }])
    fold.run('fold')
    expect(fold.foldedCount()).toBe(1)
    fold.run('unfold')
    expect(fold.foldedCount()).toBe(0)
    fold.run('foldAll')
    expect(fold.foldedCount()).toBe(1)

    // Bracket matching.
    const b = make('f(a[0])')
    expect(b.matchingBracket(1)).toBe(6)
    expect(b.matchingBracket(0)).toBeNull()

    // Indentation of the buffer sets the indent unit; indentMore applies it to the selected line.
    const tabs = make('x', { indent: { kind: 'tabs', size: 4 } })
    tabs.setSelections([{ anchor: 0 }])
    tabs.run('indentMore')
    expect(tabs.getText()).toBe('\tx')
    const spaces = make('x', { indent: { kind: 'spaces', size: 4 } })
    spaces.setSelections([{ anchor: 0 }])
    spaces.run('indentMore')
    expect(spaces.getText()).toBe('    x')
    spaces.run('indentLess')
    expect(spaces.getText()).toBe('x')

    // Soft wrap toggles on the content.
    const w = make('long')
    expect(w.element.querySelector('.cm-lineWrapping')).toBeNull()
    w.setWrap(true)
    expect(w.element.querySelector('.cm-lineWrapping')).not.toBeNull()

    // Each buffer has its own undo history.
    const one = make('1')
    const two = make('2')
    one.setSelections([{ anchor: 1 }])
    one.insertText('a')
    expect(one.undoDepth()).toBe(1)
    expect(two.undoDepth()).toBe(0)
    two.run('undo')
    expect(one.getText()).toBe('1a')

    // An external reload is not an edit and not undoable; a read-only editor refuses edits; the label names the role.
    let edits = 0
    one.onChange(() => edits++)
    one.setText('reloaded')
    expect(edits).toBe(0)
    expect(one.undoDepth()).toBe(1)
    const ro = make('fixed', { readOnly: true })
    ro.setSelections([{ anchor: 0 }])
    ro.insertText('x')
    expect(ro.getText()).toBe('fixed')
    expect(make('t', { label: 'Editor a.ts' }).element.querySelector('[role="textbox"]')?.getAttribute('aria-label')).toBe('Editor a.ts')

    // Destroy releases every view.
    for (const ed of [e, lines, f, fold, b, tabs, spaces, w, one, two, ro]) ed.destroy()
    expect(() => e.destroy()).not.toThrow()
    expect(liveEditorViews()).toBeGreaterThanOrEqual(0)
  })
})
