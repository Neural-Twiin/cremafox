import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: ['packages/domain', 'apps/server', 'apps/web', 'tools/checks'].map(path => ({
      test: {
        name: path,
        include: [`${path}/test/**/*.test.{ts,tsx}`],
      },
    })),
  },
})
