# Install and maintain equori

equori runs in one of three forms. Each form has its own commands to upgrade, go back and run maintenance.

## The form of this installation {#forms}

- Docker Compose, on Linux and macOS. The installation command `install.sh` writes it in the folder `~/equori`, with `compose.yaml` and `.env`.
- Windows. The installation command `install.ps1` writes it in `%LOCALAPPDATA%\equori`. An icon in the notification area shows that it runs.
- Homebrew or one container, installed by hand as the README shows.

The guide of each system holds every step and every error message:

- [Linux](https://github.com/andrelopes-code/equori/blob/main/docs/install/linux.md)
- [macOS](https://github.com/andrelopes-code/equori/blob/main/docs/install/macos.md)
- [Windows](https://github.com/andrelopes-code/equori/blob/main/docs/install/windows.md)

## Keep the secret key apart {#secret-key}

The secret key seals the bank connections, the second factor and the copy password. A backup does not contain it.

- Docker Compose: the key is in the file `.env`.
- Windows: the key is in the file `data\secret.key`.
- Homebrew and one container: the key is in `secret.key`, in the data folder.

Copy that file to a place apart from the backups, such as a password manager.

## Upgrade {#upgrade}

With the check for new versions on, the overview shows a notice when a new version exists. Its button **How to upgrade** shows the commands of each form.

Docker Compose, in a terminal:

```sh
curl -fsSL https://github.com/andrelopes-code/equori/releases/latest/download/install.sh | sh
```

Windows, in PowerShell:

```powershell
irm https://github.com/andrelopes-code/equori/releases/latest/download/install.ps1 | iex
```

The data stays. Before it changes the database, equori writes a backup `pre-migration-<date>-s<N>.dump`. The last 3 stay.

## Go back to an earlier version {#going-back}

1. Run the installation command of the earlier version. Replace `latest/download` with `download/v<version>`, such as `download/v1.0.0`.
2. When the command ends with the address, equori runs that version. The steps end here.
3. Otherwise the log reads "database schema is newer than this binary". It also reads "knows up to <N>".
4. List the backups and choose the newest `pre-migration-<date>-s<number>.dump` whose number is at most `<N>`.
5. Stop equori, restore that file and start equori again, with the commands below.

Docker Compose, in `~/equori`:

```sh
docker compose run --rm --no-deps --entrypoint ls app /backups
docker compose stop app
docker compose run --rm app restore /backups/<file>
docker compose start app
```

Windows, in PowerShell. Then open "equori" from the Start menu:

```powershell
cd "$env:LOCALAPPDATA\equori"
Get-ChildItem data\backups\pre-migration-*
.\equori-cli.exe stop
.\equori-cli.exe restore data\backups\<file>
```

The database returns to the moment before the upgrade. Records made after the upgrade are lost.

## Everyday commands {#commands}

Docker Compose, in `~/equori`:

- Stop and start: `docker compose stop`, `docker compose start`.
- Read the log: `docker compose logs app`.
- Back up now: `docker compose exec app equori backup`.
- Set a new password for a user: `docker compose exec app equori user set-password --email <email>`.

Windows, in PowerShell, in `%LOCALAPPDATA%\equori`:

- Stop: `.\equori-cli.exe stop`, or "Quit" in the menu of the icon. Start: "equori" in the Start menu.
- Read the log: `Get-Content data\log\equori.log -Tail 50`.
- Back up now: `.\equori-cli.exe backup`.
- Set a new password for a user: `.\equori-cli.exe user set-password --email <email>`.

## Where the backups and the copies are {#backups}

- Docker Compose: the backups live in the volume `backups`. The encrypted copies live in the folder `copies`, beside `compose.yaml`. `EQUORI_COPY_FOLDER` in `.env` selects another folder.
- Windows: the backups live in `data\backups`.

Read their dates and set the copy password in [Settings](/settings), in the pane **Backup**. When a backup or a copy is late, see [Troubleshooting](/help/troubleshooting).

## Remove equori {#remove}

- Docker Compose: `docker compose down` keeps the data. `docker compose down -v` also deletes the database and the backups.
- Windows: Settings → Apps → equori. The removal asks whether to delete the data. The default answer keeps it.
