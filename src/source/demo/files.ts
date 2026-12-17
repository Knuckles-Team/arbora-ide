/** The files of the demo workspace (IDE-PACKAGE-R002.3). Plain sample text; nothing here is a real project. */
export const DEMO_FILES: Readonly<Record<string, string>> = {
  'README.md': '# Demo workspace\n\nThis workspace is a labelled, read-only demo. Nothing you see here is a live project.\n\nOpen `src/greet.ts` to look around.\n',
  'package.json': '{\n  "name": "demo-sample",\n  "version": "1.0.0",\n  "type": "module"\n}\n',
  'tsconfig.json': '{\n  "compilerOptions": { "strict": true, "target": "ES2023" }\n}\n',
  '.gitignore': 'node_modules/\ndist/\n',
  LICENSE: 'MIT License\n\nThis sample text stands in for a licence file.\n',
  'src/index.ts': "import { greet } from './greet'\n\nconsole.log(greet('world'))\n",
  'src/greet.ts': "export function greet(name: string): string {\n  return `Hello, ${name}!`\n}\n",
  'src/util/math.ts': 'export const add = (a: number, b: number): number => a + b\nexport const double = (n: number): number => add(n, n)\n',
  'src/util/strings.ts': "export const shout = (text: string): string => text.toUpperCase() + '!'\n",
  'tests/greet.test.ts': "import { greet } from '../src/greet'\n\nif (greet('demo') !== 'Hello, demo!') throw new Error('greet failed')\n",
  'docs/guide.md': '# Guide\n\nThe demo shows the file tree, tabs and the editor in read-only mode.\n',
  'docs/notes.md': '# Notes\n\n- Writes are refused in the demo.\n- A terminal, a task or a port is not available here.\n',
}
