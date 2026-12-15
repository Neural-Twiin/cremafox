import manifest from './package.json' with { type: 'json' }

export function options() {
  return {
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'esm',
    external: Object.keys(manifest.dependencies).filter(name => !name.startsWith('@crema/')),
    define: { __CREMA_APP_VERSION__: JSON.stringify(manifest.version) },
  }
}
