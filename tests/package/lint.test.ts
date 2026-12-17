import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint({ cwd: process.cwd() })

async function errors(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return result.messages.filter((m) => m.severity === 2).map((m) => `${m.ruleId}: ${m.message}`)
}

describe('IDE-PACKAGE-R001.3', () => {
  // spec: IDE-PACKAGE-R001.3
  it('network_globals_are_refused_in_ide_and_source', async () => {
    const fixtures: Record<string, string> = {
      fetch: "export const a = () => fetch('/x')\n",
      WebSocket: "export const a = () => new WebSocket('ws://x')\n",
      EventSource: "export const a = () => new EventSource('/x')\n",
      XMLHttpRequest: 'export const a = () => new XMLHttpRequest()\n',
      sendBeacon: "export const a = () => navigator.sendBeacon('/x')\n",
    }
    for (const [name, code] of Object.entries(fixtures)) {
      expect(await errors(code, 'src/ide/fixture.ts'), `ide ${name}`).toHaveLength(1)
      expect(await errors(code, 'src/source/fixture.ts'), `source ${name}`).toHaveLength(1)
      // The same text under src/bin/ reports none.
      expect(await errors(code, 'src/bin/fixture.ts'), `bin ${name}`).toHaveLength(0)
      expect(await errors(code, 'src/embed/fixture.ts'), `embed ${name}`).toHaveLength(0)
    }
    // A banned import in the editor reports one error.
    expect(await errors("import fs from 'node:fs'\nexport const a = fs\n", 'src/ide/fixture.ts')).toHaveLength(1)
    // A part import outside src/ide/adapters/ reports one error; inside, none.
    const part = "import { EditorState } from '@codemirror/state'\nexport const a = EditorState\n"
    expect(await errors(part, 'src/ide/editor/fixture.ts')).toHaveLength(1)
    expect(await errors(part, 'src/embed/fixture.ts')).toHaveLength(1)
    expect(await errors(part, 'src/ide/adapters/fixture.ts')).toHaveLength(0)
    expect(await errors("import { Terminal } from '@xterm/xterm'\nexport const a = Terminal\n", 'src/ide/terminal/fixture.ts')).toHaveLength(1)
    // A clean module reports none.
    expect(await errors("import { z } from 'zod'\nexport const a = z.string()\n", 'src/source/fixture.ts')).toHaveLength(0)
    expect(await errors('export const a = 1\n', 'src/ide/fixture.ts')).toHaveLength(0)
  })
})
