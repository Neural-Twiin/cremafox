# Self-host Crema Fox

[Français](self-hosting.fr.md)

## Requirements

Use Linux amd64 (the tested platform), Docker Engine with the Compose v2 plugin or later, Git, OpenSSL and tar. The [Ubuntu CI image](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md) lists Engine 28.0.4 and Compose 2.38.2. The `selfhost` job prints the exact versions for each run. Building from source needs internet access. Manual entry and brewing work offline without AI keys.

- Run **one server per volume**. Stop the old server before starting a new image. Stop the server before copying or restoring data.
- Use local storage with hard links. Network filesystems (NFS, SMB/CIFS, sshfs) are unsupported.
- Compose keeps `DATA_DIR` (the whole `/data` directory) in `crema-fox_crema-data` by default, or `<project>_crema-data` for [another household](#another-household-on-the-same-host). Never run `docker compose down -v`. It deletes the data.
- The port listens on all interfaces. Use a trusted home network. HTTP is unencrypted. Never expose it to the internet without HTTPS.

## Install

Run commands one at a time. Stop on errors. For another household on this host, follow [Another household on the same host](#another-household-on-the-same-host) instead. Work in the directory containing `compose.yaml` from now on. Leave `CREMA_IMAGE`, `SESSION_SECRET`, `CREMA_PORT` and `COMPOSE_PROJECT_NAME` unset in your shell so they do not override `.env`.

```sh
git clone https://github.com/Neural-Twiin/cremafox.git
cd cremafox
IMAGE="crema-fox:$(git rev-parse --short HEAD)"
docker build -t "$IMAGE" .
(umask 077; set -C; printf 'CREMA_IMAGE=%s\nSESSION_SECRET=%s\n' "$IMAGE" "$(openssl rand -hex 32)" > .env)
```

Keep `.env` private. If port 3000 is busy, add `CREMA_PORT=3001` to that file and use 3001 in your browser.

Run setup **before the first server start**. Enter a household name (1–60 characters), username (1–64 characters without control characters) and password (one line, 12–1024 characters). Password input is hidden. Setup refuses to overwrite an existing database.

```sh
docker compose run --rm crema crema setup
docker compose up -d
docker compose ps
```

Check readiness as in [Everyday operation](#everyday-operation). Open `http://<server LAN address>:3000` on a phone or computer on the same network. Sign in with the shared login and add a profile for each person.

## Another household on the same host

Give each household its own folder, private `.env`, Compose project name and port. The project name determines the volume `<project>_crema-data`. By default every folder uses `crema-fox`. **A second folder alone opens the first household’s data**, and running `docker compose up -d` there replaces the first household’s server.

Never add, change or remove `COMPOSE_PROJECT_NAME` for an existing household.

**If you already started a second checkout without its own project name**, run `docker compose stop` in that checkout. In the first household’s folder, run `docker compose up -d`, check readiness as in [Everyday operation](#everyday-operation) and sign in. If the data looks wrong, restore a backup using [Manual restore](#manual-restore). Never run setup, run `docker compose down -v` or delete a volume to fix this.

For a **new** household, leave the shell variables unset as in [Install](#install). Replace `<name>` with an unused short name starting with a lowercase letter or digit. Use only lowercase letters, digits, hyphens and underscores. Replace `<port>` with a free port. For example, `dupont` and `3001` give project `crema-fox-dupont` on port 3001. Run one command at a time and stop on errors.

```sh
git clone https://github.com/Neural-Twiin/cremafox.git cremafox-<name>
cd cremafox-<name>
IMAGE="crema-fox:$(git rev-parse --short HEAD)"
docker build -t "$IMAGE" .
(umask 077; set -C; printf 'CREMA_IMAGE=%s\nSESSION_SECRET=%s\nCOMPOSE_PROJECT_NAME=crema-fox-<name>\nCREMA_PORT=<port>\n' "$IMAGE" "$(openssl rand -hex 32)" > .env)
docker compose config | head -n 1
```

**Check the name before listing any data.** The last command must print exactly `name: crema-fox-<name>` with your chosen name. If it differs, stop. Run `unset COMPOSE_PROJECT_NAME` in your shell, check the line in `.env` and repeat the name check. Only when it matches, list the volume contents.

```sh
docker compose run --rm crema ls -A /data
```

**The listing must be empty.** If you see any files, stop. Another household may already use this name. Choose another `<name>`, update `COMPOSE_PROJECT_NAME` in this new household’s `.env` and repeat both checks.

Once both checks pass, continue at the setup command in [Install](#install). Use a different username and password. Start the server, check readiness and open `http://<server LAN address>:<port>`. On a shared phone or computer, use a separate browser profile for each household. In one profile, signing in to one household signs you out of the other.

Run every later command (backup, upgrade, restore and password reset) in that household’s folder. Keep a separate off-box copy and `.env` for each household.

## Everyday operation

Stop with `docker compose stop`. Start with `docker compose up -d`. After **every** start, repeat `docker compose ps` until you see `healthy`, then check for `{"status":"ok"}`.

```sh
docker compose ps
docker compose exec crema node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>r.text()).then(console.log)"
```

Even `setup_required` counts as healthy. If a service disappears, use `docker compose ps -a`. For `restarting`, `exited` or `unhealthy`, run `docker compose stop` immediately, read `docker compose logs crema` and follow [Troubleshooting](#troubleshooting).

## Backup and off-box copy

Before migrating, Crema Fox saves a database copy under `/data/backups/`. These backups share the same volume. M1 never prunes them automatically. Watch free disk space.

Copy all of `DATA_DIR` off the box regularly and before upgrades. Create the archive outside the checkout, with the server stopped.

```sh
docker compose stop
ARCHIVE="../crema-data-$(date -u +%Y%m%dT%H%M%SZ).tar"
(umask 077; set -C; docker compose run --rm -T crema tar -C /data -cf - . > "$ARCHIVE")
tar -tf "$ARCHIVE"
docker compose up -d
```

Check that tar finished without errors and listed `./crema.sqlite`. An interrupted copy can leave a partial file. Make a fresh copy if in doubt. Check readiness. Store the archive and a copy of `.env` together on another disk or machine, readable only by you.

## Upgrade

Make the off-box copy first. Write down the old tag. Keep that image until you have confirmed the upgrade.

```sh
grep '^CREMA_IMAGE=' .env
git pull --ff-only
IMAGE="crema-fox:$(git rev-parse --short HEAD)"
docker build -t "$IMAGE" .
docker compose stop
printf '%s\n' "$IMAGE"
```

Edit only the `CREMA_IMAGE=` line in `.env` to use the printed tag. Check that the first command below prints that tag before you start.

```sh
docker compose config --images
docker compose up -d
docker compose ps
docker compose logs crema
```

Check `docker compose ps` immediately and monitor until healthy. On `restarting` or `exited`, run `docker compose stop` immediately. Docker retries failures and each migration attempt can write another backup. See [Troubleshooting](#troubleshooting). Check readiness and sign in to confirm your data.

## Manual restore

**Restoring discards later changes from the live database.** The replaced files stay in `/data/replaced-<UTC>`. Replace angle-bracket placeholders before running commands.

1. Stop the server.

   ```sh
   docker compose stop
   ```

2. Pick a backup in `DATA_DIR/backups/`. Its name `crema-schema<N>-before-<version>-<time>` gives the schema it holds, the version that was about to upgrade it and when. Use the **newest** backup whose schema matches the image you will run: it is the copy taken just before the upgrade you are undoing. Restoring discards every change made since that backup.

   ```sh
   docker run --rm crema-fox:<sha> crema --version
   docker compose run --rm crema ls -1 /data/backups
   ```

   Use the old tag from the upgrade. Compare the final UTC timestamps among matching files. Stop if none match.

3. Move the current `crema.sqlite` and any adjacent `crema.sqlite-wal`, `crema.sqlite-shm` and `crema.sqlite-journal` files into a dated folder. Nothing is deleted.

   ```sh
   docker compose run --rm crema sh -ec 'd="/data/replaced-$(date -u +%Y%m%dT%H%M%SZ)"; mkdir "$d"; for f in crema.sqlite crema.sqlite-wal crema.sqlite-shm crema.sqlite-journal; do if [ -e "/data/$f" ]; then mv "/data/$f" "$d/"; fi; done'
   ```

4. Copy the backup to `DATA_DIR/crema.sqlite`.

   ```sh
   docker compose run --rm crema cp /data/backups/<file> /data/crema.sqlite
   ```

5. Start an image whose `crema --version` reports that schema (usually the one you ran before the upgrade), and check `/healthz`. Starting a newer image instead simply upgrades the restored copy again, with a fresh backup.

   Set `CREMA_IMAGE=` in `.env` to the tag from step 2. Verify it before starting. Wait for `healthy` before the last command.

   ```sh
   docker compose config --images
   docker compose up -d
   docker compose ps
   docker compose exec crema node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>r.text()).then(console.log)"
   ```

   Expect `{"status":"ok"}`. If you see `setup_required`, **never run setup**. Run `docker compose stop`, check the volume and repeat steps 4 and 5.

## Restore a copy onto a new machine

Use the archive and its saved `.env`. Read `<sha>` from the saved `CREMA_IMAGE=crema-fox:<sha>` line. Clone and build the same revision.

For another household, use `git clone https://github.com/Neural-Twiin/cremafox.git cremafox-<name>` and `cd cremafox-<name>` instead of the first two commands below. After restoring its `.env` and before listing or extracting files, check that `docker compose config | head -n 1` prints the project name saved in that file. Stop if it differs.

```sh
git clone https://github.com/Neural-Twiin/cremafox.git
cd cremafox
git checkout <sha>
docker build -t crema-fox:<sha> .
```

Put the saved `.env` beside `compose.yaml` with mode 600. Use a new, **empty** volume only. Check the tag and ensure the listing is empty before extracting. Substitute the archive path.

```sh
docker compose config --images
docker compose run --rm crema ls -A /data
docker compose run --rm -T crema tar -C /data -xf - < ../<file>.tar
docker compose up -d
```

Check health as in step 5 and sign in to verify your data. For `setup_required` stop the server, check the archive and volume and retry on an empty volume. Never run setup. Run `git switch main` before the next upgrade.

## Reset the password

Use the image matching the database. Enter the new password at the prompt. This signs everyone out. Check readiness after restarting.

```sh
docker compose stop
docker compose run --rm crema crema reset-password
docker compose up -d
```

## Troubleshooting

Read `docker compose logs crema`. After correcting a problem, verify the image with `docker compose config --images`, start and check readiness.

| Code | Action |
| --- | --- |
| `migration.failed`, `migration.foreign_key_violation` | The database is unchanged. Put the previous tag back in `.env` and start. |
| `migration.ended_transaction`, `migration.rollback_failed` | The database may be partly upgraded. Keep the server stopped and follow [Manual restore](#manual-restore). |
| `db.schema_newer` | Run the newer image or restore a matching backup. |
| `backup.failed` | Free space or fix write permissions on `backups/`, then start. |
| `storage.*` | Check the local mount at `/data`, free space and write access for the image’s `node` user. |
| `config.session_secret_missing` | Restore `SESSION_SECRET` in `.env` (at least 32 characters). |
| `db.not_from_setup` | Check the volume. Preserve the files and recover a known good copy. For a [new household](#another-household-on-the-same-host), use an empty volume. |
| `setup.db_exists` | This project already has a database. **Do not start the server.** Compare `docker compose config \| head -n 1` with the expected project name for this household. For a new household, follow [Another household on the same host](#another-household-on-the-same-host). |
| `setup_required` | First install only, stop the server, run setup and start again. After a restore follow the recovery instructions above. |
