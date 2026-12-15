import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['packages/domain/src/suggestion/**'],
      reporter: [['text', { skipFull: false }]],
      thresholds: {
        'packages/domain/src/suggestion/**': {
          perFile: true, statements: 100, branches: 100, functions: 100, lines: 100,
        },
      },
    },
    projects: ['packages/domain', 'apps/server', 'apps/web', 'tools/checks'].map(path => ({
      test: {
        name: path === 'packages/domain' ? 'domain' : path,
        include: [`${path}/test/**/*.test.{ts,tsx}`],
      },
    })),
  },
})
