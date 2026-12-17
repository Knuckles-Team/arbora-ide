import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

/** Copy the embed page next to the bundle and point it at the built script and styles. */
function embedPage(): Plugin {
  return {
    name: 'arbora-ide-embed-page',
    writeBundle() {
      mkdirSync(resolve('dist/embed'), { recursive: true })
      const page = readFileSync(resolve('src/embed/index.html'), 'utf8')
        .replace('./main.ts', './arbora-ide.js')
        .replace('</head>', '  <link rel="stylesheet" href="./arbora-ide.css">\n</head>')
      writeFileSync(resolve('dist/embed/index.html'), page)
    },
  }
}

export default defineConfig({
  publicDir: false,
  plugins: [embedPage()],
  build: {
    outDir: 'dist/embed',
    emptyOutDir: true,
    target: 'es2023',
    sourcemap: false,
    cssCodeSplit: false,
    lib: {
      entry: resolve('src/embed/main.ts'),
      formats: ['es'],
      fileName: () => 'arbora-ide.js',
      cssFileName: 'arbora-ide',
    },
    rollupOptions: {
      // Each grammar is its own dynamic chunk, a hashed asset outside the critical bundle (IDE-EDITOR-R001.3).
      output: {
        chunkFileNames: 'assets/[name]-[hash].js',
        // Name the chunks: one `grammar-<language>` per grammar family.
        manualChunks(id: string) {
          const grammar = /node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?(?:@codemirror\/lang-|@lezer\/)(javascript|json|css|python|rust)\//.exec(id)
          if (grammar) return `grammar-${grammar[1]}`
          // The parts every grammar shares with the editor: they load with the page, not with a grammar.
          if (/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?(?:@codemirror\/|@lezer\/|style-mod|w3c-keyname|crelt|@marijn\/)/.test(id)) return 'editor-core'
          return undefined
        },
      },
    },
  },
})
