/**
 * The adapter of the parser grammars (IDE-PACKAGE-R001.5, IDE-EDITOR-R001.3): every `@codemirror/lang-*` import lives
 * here, each behind a dynamic import so a grammar chunk loads on demand. No part type crosses an exported signature.
 */
import { syntaxTree } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import type { EditorState } from '@codemirror/state'

/** An opaque loaded grammar: only the editor adapter reads what is inside. */
export interface GrammarHandle {
  readonly id: string
}

const extensions = new WeakMap<GrammarHandle, Extension>()


/** The grammar of a handle, for the editor adapter. */
export function grammarExtension(handle: GrammarHandle | null): unknown {
  return (handle && extensions.get(handle)) ?? []
}

/** One dynamic import per language id. The ids are the language ids of the registry. */
export const GRAMMAR_IMPORTS: Readonly<Record<string, () => Promise<unknown>>> = {
  typescript: async () => (await import('@codemirror/lang-javascript')).javascript({ typescript: true }),
  tsx: async () => (await import('@codemirror/lang-javascript')).javascript({ typescript: true, jsx: true }),
  javascript: async () => (await import('@codemirror/lang-javascript')).javascript(),
  jsx: async () => (await import('@codemirror/lang-javascript')).javascript({ jsx: true }),
  json: async () => (await import('@codemirror/lang-json')).json(),
  css: async () => (await import('@codemirror/lang-css')).css(),
  python: async () => (await import('@codemirror/lang-python')).python(),
  rust: async () => (await import('@codemirror/lang-rust')).rust(),
}

/** Wrap a loaded extension in an opaque handle. */
export function makeHandle(id: string, extension: unknown): GrammarHandle {
  const handle: GrammarHandle = { id }
  extensions.set(handle, extension as Extension)
  return handle
}

export interface OutlineItem {
  label: string
  kind: string
  /** The 1-based line of the declaration. */
  line: number
  from: number
}

const DECLARATIONS: Readonly<Record<string, string>> = {
  FunctionDeclaration: 'function',
  ClassDeclaration: 'class',
  MethodDeclaration: 'method',
  FunctionDefinition: 'function',
  ClassDefinition: 'class',
  FunctionItem: 'function',
  StructItem: 'struct',
  EnumItem: 'enum',
  TraitItem: 'trait',
  ModItem: 'module',
  TypeItem: 'type',
  InterfaceDeclaration: 'interface',
  TypeAliasDeclaration: 'type',
  RuleSet: 'rule',
  Property: 'property',
}
const NAMES = new Set(['VariableDefinition', 'VariableName', 'DefinitionName', 'TypeIdentifier', 'TypeDefinition', 'Identifier', 'PropertyDefinition', 'BoundIdentifier', 'PropertyName'])

/** The outline of a document from its syntax tree. JSON lists the top-level keys only. Plain text has none. */
export function outlineOf(editorState: unknown): OutlineItem[] {
  const state = editorState as EditorState
  const out: OutlineItem[] = []
  const tree = syntaxTree(state)
  const cursor = tree.cursor()
  const visit = (depth: number): void => {
    const kind = DECLARATIONS[cursor.name]
    if (kind && (cursor.name !== 'Property' || depth <= 2) && (cursor.name !== 'Property' || state.doc.sliceString(cursor.from, cursor.from + 1) === '"')) {
      let label = ''
      const node = cursor.node
      for (let c = node.firstChild; c; c = c.nextSibling) {
        if (NAMES.has(c.name) || (cursor.name === 'RuleSet' && c.name === 'Selector') || (cursor.name === 'RuleSet' && c.name === 'ClassSelector')) {
          label = state.doc.sliceString(c.from, c.to)
          break
        }
      }
      if (!label && cursor.name === 'RuleSet') label = state.doc.sliceString(cursor.from, Math.min(cursor.to, cursor.from + 40)).split('{')[0].trim()
      if (label) out.push({ label: label.replace(/^"|"$/g, ''), kind, line: state.doc.lineAt(cursor.from).number, from: cursor.from })
    }
    if (cursor.firstChild()) {
      do visit(depth + 1)
      while (cursor.nextSibling())
      cursor.parent()
    }
  }
  visit(0)
  return out
}
