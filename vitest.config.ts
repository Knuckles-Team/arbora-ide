import { defineConfig } from 'vitest/config'

const common = { maxWorkers: 2, exclude: ['**/node_modules/**', '**/dist/**', 'e2e/**'] }

export default defineConfig({
  test: {
    projects: [
      { test: { ...common, name: 'source', environment: 'node', include: ['tests/source/**/*.test.ts'] } },
      { test: { ...common, name: 'package', environment: 'node', include: ['tests/package/**/*.test.ts'], testTimeout: 120_000, hookTimeout: 120_000, globalSetup: ['./tests/global-build.ts'] } },
      { test: { ...common, name: 'perf', environment: 'node', execArgv: ['--expose-gc'], include: ['tests/perf/**/*.test.ts'], testTimeout: 120_000, globalSetup: ['./tests/global-build.ts'] } },
      {
        test: {
          ...common,
          name: 'dom',
          environment: 'jsdom',
          include: ['tests/ide/**/*.test.ts', 'tests/shell/**/*.test.ts', 'tests/embed/**/*.test.ts'],
          environmentOptions: { jsdom: { url: 'http://localhost' } },
          setupFiles: ['./tests/setup-dom.ts'],
        },
      },
    ],
  },
})
