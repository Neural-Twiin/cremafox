# App screenshots

Use these steps to capture the Crema Fox app shell in English and French.

1. **Let Docker choose the host port.** Ports 3000 and 3101 may already be in use on node-d. Add `-p 127.0.0.1::3000` to `docker run`. Set `container` to the container name or ID, then read the assigned address and port with `addr=$(docker port "$container" 3000/tcp)`.
2. **Wait for the server.** The first request to `/healthz` after `docker run` can hit a connection reset. Run `curl --retry 15 --retry-all-errors --fail "http://$addr/healthz"` and wait for it to succeed.
3. **Set the browser context locale before opening `http://$addr/`.** The shell uses the first entry in `navigator.languages`. Capture English in an `en-US` context and French in a separate `fr-FR` context.

# Scratch clones

**Keep scratch edits brief while a Builder is active.** ESLint 10 uses the config nearest each file, so a disposable clone under `.factory-tmp/` uses its own config. Running `pnpm lint` from the repository root still lints the clone.

# Domain probes

**Run domain probes through Vitest with a scratch config.** Plain `node --experimental-strip-types` can't import `packages/domain/src/index.ts` when it uses extensionless relative imports.

**Check fast-check generator distributions with `fc.sample`.** In `fc.option()`, the probability of generating the nil value is `1 / freq`. With `freq: 5`, expect about 20% nil and 80% values from the supplied generator.

# Workspace checks

**Run `pnpm check` with the default `TMPDIR`.** If `TMPDIR` points inside the worktree, `license-check.test.ts` fails because the fixture sees the parent workspace even after `pnpm install --ignore-workspace`.

# Setup and migrations

**Interrupt `crema setup` just before it publishes `crema.sqlite`.** On Linux, run `strace -f -e trace=link,linkat -e inject=link,linkat:signal=KILL node apps/server/dist/cli.js setup ...` with your usual setup arguments. This kills setup at the hard link without test hooks.

**Simulate a newer build with a copy of `apps/server/dist`.** Add the next numbered SQL migration files to the copy's `dist/migrations`. Symlink `apps/server/node_modules` into the copied `dist` so its ESM imports resolve.
