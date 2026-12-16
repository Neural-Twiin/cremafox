import manifest from "./apps/server/package.json" with { type: "json" }
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['packages/domain/src/{favourite.ts,suggestion/**,shot/**}'],
      reporter: [['text', { skipFull: false }]],
      thresholds: {
        'packages/domain/src/{favourite.ts,suggestion/**,shot/**}': {
          perFile: true, statements: 100, branches: 100, functions: 100, lines: 100,
        },
      },
    },
    projects: ['packages/domain', 'apps/server', 'apps/web', 'tools/checks'].map(path => ({
      define: { __CREMA_APP_VERSION__: JSON.stringify(manifest.version) },
      test: {
        name: path === 'packages/domain' ? 'domain' : path,
        include: [`${path}/test/**/*.test.{ts,tsx}`],
      },
    })),
  },
})
