# App screenshots

Use these steps to capture the Crema Fox app shell in English and French.

1. **Let Docker choose the host port.** Ports 3000 and 3101 may already be in use on node-d. Add `-p 127.0.0.1::3000` to `docker run`. Set `container` to the container name or ID, then read the assigned address and port with `addr=$(docker port "$container" 3000/tcp)`.
2. **Wait for the server.** The first request to `/healthz` after `docker run` can hit a connection reset. Run `curl --retry 15 --retry-all-errors --fail "http://$addr/healthz"` and wait for it to succeed.
3. **Set the browser context locale before opening `http://$addr/`.** The shell uses the first entry in `navigator.languages`. Capture English in an `en-US` context and French in a separate `fr-FR` context.

## Self-hosting guide captures

**Isolate the default Compose project.** Ports 3000 and 3001 are busy on node-d. To follow the [install steps](../docs/self-hosting.md#install) unchanged, run a throwaway `docker:dind` host with `--privileged` and `-e DOCKER_TLS_CERTDIR=`. Use item 1’s random loopback mapping for each of 2375, 3000 and 3001.

**Save all three mappings with `docker port <dind>` before exporting `DOCKER_HOST`.** Set `DOCKER_HOST=tcp://127.0.0.1:<port>` using the host port mapped to 2375. After export, the inner daemon can’t see the outer container, so the lookup fails with `No such container`.

**Run `docker compose run --rm crema crema setup` through a pseudo-terminal.** Use Python’s `pty` to answer the interactive prompts without changing the command.

# Playwright captures

**Run holdout or ad hoc checks in a Playwright spec under `.factory-tmp/<thread>/`.** Import `test` from `e2e/fixtures`. Its `instance` fixture gives each test a fresh container, volume and household login.

**Take viewport screenshots.** With `fullPage`, the sticky header and fixed bottom nav can overlap content.

**Select headings by name.** The shot form’s nested `add-grinder` route leaves two `h1` elements in the DOM, one in the hidden shot form.

**Check CSS failures locally on node-d.** The harness waits for the test container’s host-side veth to finish configuring its IPv6 link-local address. Run the local gate serially with `CI=1`. Every test must pass. If a CSS request fails again with `net::ERR_NETWORK_CHANGED`, open a new task with its `failure-evidence.json`. Other containers on the host can still trigger network changes. In parallel local runs, sibling workers can also trigger them, so rerun the affected spec alone before reporting a product bug. CREMA-7’s no-rerun rule still applies in CI.

**Verify a network-change fix on node-d.** Run `ip -ts monitor address link` during the e2e run. Even with `CI=1`, check both Playwright project files in `test-results/container-lifecycle/` (`0.json` for `en`, `1.json` for `fr`). `ip -ts` prints local time without a time zone. Convert each `link-settled` timestamp (`t` in Unix milliseconds) to node-d’s local time, then check that it falls between the `fe80::` address addition and deletion times for the same veth.

**Save each run’s evidence.** Find `test-results/` at the repository root, outside `e2e/`. Copy `container-lifecycle/` out of `test-results/` before the next run overwrites it.

**Mount a writable volume at `/data` for manual link-wait probes.** Without it, the `crema-fox` container exits in under a second with `storage.not_mounted`.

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
