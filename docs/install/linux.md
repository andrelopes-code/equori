Portuguese: [linux.pt-BR.md](linux.pt-BR.md)

# Install equori on Linux

One command installs equori with Docker Compose in the folder `~/equori`. The same command upgrades it later.

## Requirements

- Docker Engine with the Compose plugin: <https://docs.docker.com/engine/install/>.
- A user that runs Docker without `sudo`: <https://docs.docker.com/engine/install/linux-postinstall/>.
- A 64-bit processor: x86 (amd64) or Arm (arm64).

Both commands below print a version, without `sudo`, when Docker is ready:

```sh
docker compose version
docker version --format '{{.Server.Version}}'
```

## Install

Run in a terminal:

```sh
curl -fsSL https://github.com/andrelopes-code/equori/releases/latest/download/install.sh | sh
```

The command prints one line per step: `Docker`, `Files of version <version>`, `Image`, `Containers` and `Answer on port <port>`. The download of the image is the longest step. The output ends with:

```text
equori is installed in /home/<user>/equori.
Address: http://127.0.0.1:8080/setup#token=<token>
```

The port is the first free one from 8080 to 8099. The command writes these files in `~/equori`:

| File | Content |
|---|---|
| `compose.yaml` | The services `app` (equori) and `db` (PostgreSQL 18). Each upgrade replaces it. |
| `.env` | The database password, the port and the secret key. No upgrade changes it. |
| `env.example` | Every variable `.env` accepts, with its description ([configuration.md](configuration.md)). |
| `copies/` | The encrypted copies of the backups ([backup.md](../operations/backup.md)). |
| `install.log` | The output of the Docker commands of the last run. |

Copy `.env` now to a place apart from the backups, such as a password manager or another disk. It holds the secret key. Without the key, equori cannot read the bank connections, the second factor or the copy password it stores.

## First access

On a computer with a desktop, the browser opens the address. Otherwise, copy the address from the output.

The address answers only on the computer that runs equori (`127.0.0.1`). On a server without a browser, open an SSH tunnel from another computer, then open the address there:

```sh
ssh -L 8080:127.0.0.1:8080 <user>@<server>
```

Replace both `8080` with the port of the address. Access from a phone, from the local network or through a domain: [remote-access.md](../operations/remote-access.md).

The form creates the first user, an administrator: email, password of at least 12 characters, language, region, base currency, book name, time zone and the check for new versions. The token of the address works until that user exists. While no user exists, a new run of the installation command prints the address again.

## Upgrade

With the check for new versions on, the overview of an administrator shows a notice when a new version exists. Its button **How to upgrade** shows the command below.

Run the installation command again, from any folder:

```sh
curl -fsSL https://github.com/andrelopes-code/equori/releases/latest/download/install.sh | sh
```

- The second step names both versions: `Version 1.0.0 → 1.1.0`. `Version 1.1.0, already installed` means that no newer version exists.
- The data stays. Before it changes the database, equori writes the backup `pre-migration-<date>-s<N>.dump` in the volume `backups`. The last 3 stay.
- `.env` stays as it is. `compose.yaml` becomes the file of the new version. A change of your own to the services goes in `compose.override.yaml` in `~/equori`: Docker Compose merges that file over `compose.yaml`, and the command never writes it.

A specific version replaces `latest/download` with `download/v<version>`:

```sh
curl -fsSL https://github.com/andrelopes-code/equori/releases/download/v1.0.0/install.sh | sh
```

`docker compose exec app equori version`, in `~/equori`, prints the version in use on its first line.

## Going back

1. Run the installation command of the earlier version, with `<version>` replaced by its number, such as `1.0.0`:

   ```sh
   curl -fsSL https://github.com/andrelopes-code/equori/releases/download/v<version>/install.sh | sh
   ```

   When the output ends with the address, equori runs the earlier version and the steps below are not needed.

2. When the upgrade changed the database, the earlier version refuses it. The command waits 180 seconds and stops with `equori did not answer`. The log lines above that message hold:

   ```text
   database schema is newer than this binary: database at version <M>, this binary knows up to <N>
   ```

3. In `~/equori`, list the backups:

   ```sh
   docker compose run --rm --no-deps --entrypoint ls app /backups
   ```

4. Choose the newest file `pre-migration-<date>-s<number>.dump` whose number is at most `<N>`, the number after "knows up to".

5. Restore it, with `<file>` replaced by its name, then start equori:

   ```sh
   docker compose stop app
   docker compose run --rm app restore /backups/<file>
   docker compose start app
   ```

The database returns to the moment before the upgrade. Records made after the upgrade are lost.

## Everyday commands

Each command runs in `~/equori` (`cd ~/equori`).

| Task | Command |
|---|---|
| Stop equori | `docker compose stop` |
| Start equori | `docker compose start` |
| State of the services | `docker compose ps` |
| Log | `docker compose logs app` |
| Version in use | `docker compose exec app equori version` |
| Backup now, into the volume `backups` | `docker compose exec app equori backup` |
| Copy a backup to `~/equori` | `docker compose cp app:/backups/<file> .` |
| Set a new password for a user | `docker compose exec app equori user set-password --email <email>` |
| Remove the second factor of a user | `docker compose exec app equori user reset-second-factor --email <email>` |
| Print the secret key | `docker compose exec app equori secrets key` |

When the Docker service starts with the computer, it starts both services again, unless `docker compose stop` stopped them. Backups, copies and restore: [backup.md](../operations/backup.md).

## Removal

In `~/equori`:

- `docker compose down` removes the containers and keeps the data. The installation command installs again over the same data.
- `docker compose down -v` also deletes the volumes: the database, the backups and the volume `appdata`. Nothing restores them.

After `docker compose down -v`, `rm -rf ~/equori` deletes `.env` and the copies.

## Troubleshooting

Every stop of the installation command ends with the line `How to fix: <link>`, which opens one entry below. Each entry quotes the message, then gives the fix.

### I1 Docker is not installed

Message: "Docker is not installed or not on the PATH. Install Docker, then run this command again."

Fix: Install Docker Engine and the Compose plugin as in [Requirements](#requirements), then run the installation command again.

### I2 Docker does not answer

Message: "Docker does not answer. Start Docker Desktop, or on Linux start the docker service and add the user to the docker group."

Fix:

1. Start the service and add the user to the group `docker`:

   ```sh
   sudo systemctl enable --now docker
   sudo usermod -aG docker "$USER"
   ```

2. Log out and log in again: the group applies to a new session only.
3. Check that `docker info` runs without `sudo`, then run the installation command again.

### I3 Docker Compose v2 is missing

Message: "Docker Compose v2 is missing: docker compose version fails. Install the Compose plugin."

Fix: Install the package `docker-compose-plugin` of the Docker repository (<https://docs.docker.com/compose/install/linux/>). When `docker compose version` prints a version, run the installation command again.

### I5 compose.yaml without .env

Message: "<folder> holds compose.yaml without .env: an installation made without this script. Write .env with the database password of that installation; the guide shows how."

Cause: the folder holds an installation made by hand. A new database password does not open its database, so the command writes no `.env` there.

Fix, in that folder:

1. Download the template and copy it to `.env`:

   ```sh
   curl -fsSLo env.example https://github.com/andrelopes-code/equori/releases/latest/download/env.example
   cp env.example .env
   chmod 600 .env
   ```

2. In `.env`, set `POSTGRES_PASSWORD` to the password of that installation. The manual instructions of the README used `change-me`. An installation without the variable uses `equori`.
3. Set `EQUORI_SECRET_KEY` to the output of `openssl rand -base64 32`.
4. Set `EQUORI_PORT=8080`.
5. Run the installation command again.

### I6 Download failed

Message: "The download of <url> failed. Check the internet connection, then run this command again."

Fix: Check that `curl -fsSI https://github.com` answers, then run the installation command again.

### I7 No free port

Message: "Ports 8080 to 8099 are all in use. Stop a program that uses one of them, then run this command again."

Fix: `sudo ss -ltnp | grep ':80[89][0-9] '` lists the programs on those ports. Stop one of them, then run the installation command again.

### I8 equori does not start

Message: "equori did not answer on http://127.0.0.1:<port>/healthz within 180 seconds; its last log lines are above."

Fix: The log lines above the message name the cause. `docker compose logs app`, in `~/equori`, prints them again. The entries below cover the frequent causes; "database schema is newer than this binary" is covered in [Going back](#going-back).

### C1 Invalid configuration

Message: `invalid configuration (docs/install/configuration.md):`, followed by one line per invalid variable.

Fix: Correct those lines of `.env`, then run `docker compose up -d`. [configuration.md](configuration.md) lists every variable and its accepted values.

### C2 Unknown variable

Message: `environment variable unknown`, with the name of the variable.

Fix: equori starts and ignores the variable. Correct its name in `.env`, then run `docker compose up -d`.

### C3 Database unreachable

Message: `cannot connect to the database of EQUORI_DATABASE_URL`

Fix: `docker compose ps db` shows the state of the database service; it must read `healthy`. A `POSTGRES_PASSWORD` changed in `.env` after the first start does not change the password inside the database: restore the earlier value, then run `docker compose up -d`.

### C4 Port in use

Message, from Docker at `docker compose up -d`: `port is already allocated` or `address already in use`.

Fix: Another program took the port of `EQUORI_PORT`. Set a free port in `.env`, then run `docker compose up -d`. The address of equori changes to that port.

### C5 Secret key not set

Message: `EQUORI_SECRET_KEY is not set: bank connections, the second factor and the copy password are unavailable`

Fix: `.env` lacks the key, as in an installation made by hand. Set `EQUORI_SECRET_KEY` to the output of `openssl rand -base64 32`, then run `docker compose up -d`.
