import { chmodSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

/** Mark the bin executable once the library build wrote it. */
function packageFiles(): Plugin {
  return {
    name: 'arbora-ide-package-files',
    writeBundle() {
      const bin = resolve('dist/bin/fetch-embed.js')
      if (existsSync(bin)) chmodSync(bin, 0o755)
    },
  }
}

export default defineConfig({
  publicDir: false,
  plugins: [packageFiles()],
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    target: 'es2023',
    sourcemap: false,
    minify: false,
    lib: {
      entry: {
        'ide/index': resolve('src/ide/index.ts'),
        'source/index': resolve('src/source/index.ts'),
        'bin/fetch-embed': resolve('src/bin/fetch-embed.ts'),
      },
      formats: ['es'],
      cssFileName: 'ide/ide',
    },
    rollupOptions: {
      // The library build keeps every runtime dependency external; the host resolves them. npm leaves a nested
      // node_modules folder out of a package, so a bundled part under dist would not ship (IDE-PACKAGE-R001.1).
      external: [/^zod(\/.*)?$/, /^@codemirror\//, /^@xterm\//, /^yjs(\/.*)?$/, /^node:/],
      output: {
        preserveModules: true,
        preserveModulesRoot: 'src',
        entryFileNames: '[name].js',
      },
    },
  },
})
