Portuguese: [windows.pt-BR.md](windows.pt-BR.md)

# Install equori on Windows

One command installs equori in the folder `%LOCALAPPDATA%\equori`, without Docker and without administrator rights. The same command upgrades it later. A Docker user follows [Docker on Windows](#docker-on-windows) instead.

## Requirements

- Windows 10 version 1803 or later, or Windows 11.
- An x64 processor, or an Arm processor through the x64 emulation of Windows.
- Smart App Control off: it blocks equori, which has no code signature ([w5](#w5-smart-app-control-is-on)).

## Install

Open PowerShell from the Start menu and run:

```powershell
irm https://github.com/andrelopes-code/equori/releases/latest/download/install.ps1 | iex
```

The command prints one line per step: `Checks`, `Download`, `SHA-256`, `Files`, `Shortcuts` and `Start`. `SHA-256` compares the download with `SHA256SUMS` of the release. The output ends with:

```text
equori is installed.
  Address      http://127.0.0.1:8080/setup#token=<token>
  Folder       C:\Users\<user>\AppData\Local\equori
  Open         Start menu → equori, or the tray icon
  Upgrade      run the same command again
  Uninstall    Settings → Apps → equori
```

Two variables, set in the same PowerShell window before the command, change it:

- `$env:EQUORI_DIR = 'D:\equori'` installs in another folder.
- `$env:EQUORI_LANG = 'pt-BR'` prints the command in Portuguese; `'en'` prints it in English. Without the variable, the language of Windows decides.

The folder holds:

| Path | Content |
|---|---|
| `equori.exe` | equori, with its icon in the notification area (tray) |
| `equori-cli.exe` | The commands of the terminal ([Everyday commands](#everyday-commands)) |
| `postgresql\` | PostgreSQL 18 |
| `install.ps1` | The installation command of this version; the removal runs it |
| `data\` | The database, `equori.env`, `secret.key`, `backups\` and the log `log\equori.log`. No upgrade changes it. |

Copy `data\secret.key` now to a place apart from the backups, such as a password manager or another disk. Without the key, equori cannot read the bank connections, the second factor or the copy password it stores.

## First access

The browser opens the address. The form creates the first user, an administrator: email, password of at least 12 characters, language, region, base currency, book name, time zone and the check for new versions.

equori answers only on this computer (`127.0.0.1`). Access from a phone: [remote-access.md](../operations/remote-access.md).

## Everyday use

The tray icon has a menu:

- **Open equori** opens equori in the browser. A click on the icon does the same.
- **Start with Windows** starts equori at sign-in. The first installation turns it on. Settings → Apps → Startup shows the same switch.
- **Quit** stops equori and its PostgreSQL.

After **Quit**, the Start menu entry **equori** starts it again. A second start opens the browser on the running equori. To use equori in a window of its own, open it in Edge or Chrome and choose "Install this site as an app".

### Everyday commands

The commands run in PowerShell, in the installation folder:

```powershell
cd "$env:LOCALAPPDATA\equori"
```

| Task | Command |
|---|---|
| Version in use | `.\equori-cli.exe version` |
| Backup now, into `data\backups` | `.\equori-cli.exe backup` |
| Stop equori, waiting up to 90 seconds | `.\equori-cli.exe stop` |
| Set a new password for a user | `.\equori-cli.exe user set-password --email <email>` |
| Remove the second factor of a user | `.\equori-cli.exe user reset-second-factor --email <email>` |
| Print the secret key | `.\equori-cli.exe secrets key` |
| Last lines of the log | `Get-Content data\log\equori.log -Tail 50` |

Restore of a backup: [Going back](#going-back), step 5. Backups and copies: [backup.md](../operations/backup.md).

### Another port

equori listens on `127.0.0.1:8080`. For another port:

1. Write the line `EQUORI_HTTP_ADDR=127.0.0.1:8081` in `data\equori.env`:

   ```powershell
   Add-Content -Encoding ASCII "$env:LOCALAPPDATA\equori\data\equori.env" 'EQUORI_HTTP_ADDR=127.0.0.1:8081'
   ```

2. Choose **Quit** in the tray menu, then open **equori** from the Start menu.

Every variable: [configuration.md](configuration.md).

## Upgrade

With the check for new versions on, the overview of an administrator shows a notice when a new version exists. Its button **How to upgrade** shows the command below.

Run the installation command again:

```powershell
irm https://github.com/andrelopes-code/equori/releases/latest/download/install.ps1 | iex
```

- The first line names both versions: `equori 1.1.0 · upgrade from 1.0.0 in <folder>`. The step `Stop` stops the running equori.
- The output ends with `equori is upgraded to 1.1.0.` `equori 1.1.0 is already installed in <folder>.` means that no newer version exists.
- The data stays. Before it changes the database, equori writes the backup `pre-migration-<date>-s<N>.dump` in `data\backups`. The last 3 stay.
- The state of **Start with Windows** stays as it was.

A specific version replaces `latest/download` with `download/v<version>`:

```powershell
irm https://github.com/andrelopes-code/equori/releases/download/v1.0.0/install.ps1 | iex
```

The switch `-Reinstall` installs the same version again and repairs the program files:

```powershell
& ([scriptblock]::Create((irm https://github.com/andrelopes-code/equori/releases/latest/download/install.ps1))) -Reinstall
```

## Going back

1. Run the installation command of the earlier version, with `<version>` replaced by its number, such as `1.0.0`:

   ```powershell
   irm https://github.com/andrelopes-code/equori/releases/download/v<version>/install.ps1 | iex
   ```

   When the output ends with `equori is upgraded to <version>.`, equori runs the earlier version and the steps below are not needed.

2. When the upgrade changed the database, the earlier version refuses it. The command waits 120 seconds and stops with [w9](#w9-equori-does-not-start). The log lines above the message hold:

   ```text
   database schema is newer than this binary: database at version <M>, this binary knows up to <N>
   ```

3. List the backups:

   ```powershell
   cd "$env:LOCALAPPDATA\equori"
   Get-ChildItem data\backups\pre-migration-*
   ```

4. Choose the newest file `pre-migration-<date>-s<number>.dump` whose number is at most `<N>`, the number after "knows up to".

5. Stop equori and restore the file, with `<file>` replaced by its name:

   ```powershell
   .\equori-cli.exe stop
   .\equori-cli.exe restore data\backups\<file>
   ```

6. Open **equori** from the Start menu.

The database returns to the moment before the upgrade. Records made after the upgrade are lost.

## Removal

Settings → Apps → equori → Uninstall stops equori and removes the program files, the Start menu entry and **Start with Windows**. Then it asks:

```text
Delete the data in <folder>\data, backups included? [y/N]
```

The default answer, No, keeps `<folder>\data`. A later installation in the same folder uses it.

The same removal runs from PowerShell. `-KeepData` keeps the data without asking; `-Yes` deletes it without asking:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\equori\install.ps1" -Uninstall -KeepData
```

When a program holds a file of the folder, the removal lists up to five of its paths and stops. Close the programs that use them, then run the removal again.

## Limits

- Smart App Control blocks `equori.exe`, because the release has no code signature. The command stops at [w5](#w5-smart-app-control-is-on). equori runs only with Smart App Control off.
- The command shows no SmartScreen warning. The warning appears when a browser downloads the zip of the release instead.

## Troubleshooting

Every stop of the installation command prints the error, the fix and a link to one entry below. `{dir}`, `{url}`, `{port}`, `{process}`, `{ver}`, `{arch}` and `{error}` stand for values the command prints.

### w1 Windows is too old

Error: "equori needs Windows 10 version 1803 or later; this computer runs {ver}."

Fix: Update Windows in Settings → Windows Update, then run the command again.

### w2 Unsupported processor

Error: "equori runs on x64 and Arm processors; this computer reports {arch}."

Fix: Use a computer with an x64 or Arm processor. 32-bit Windows does not run equori.

### w3 Folder is not writable

Error: "{dir} does not accept new files."

Fix: Choose another folder, then run the command again in the same window:

```powershell
$env:EQUORI_DIR = 'D:\equori'
irm https://github.com/andrelopes-code/equori/releases/latest/download/install.ps1 | iex
```

### w4 Port in use

Error: "Port {port} is in use by {process}."

Fix: Close that program, or move equori to another port:

```powershell
New-Item -ItemType Directory -Force "$env:LOCALAPPDATA\equori\data" | Out-Null
Add-Content -Encoding ASCII "$env:LOCALAPPDATA\equori\data\equori.env" 'EQUORI_HTTP_ADDR=127.0.0.1:8081'
```

Then run the command again. With `EQUORI_DIR` set, the file is `{dir}\data\equori.env`.

### w5 Smart App Control is on

Error: "Smart App Control is on: Windows blocks programs without a code signature, and equori has none."

Fix: Turn it off in Windows Security → App & browser control → Smart App Control, then run the command again. Turning it back on can require a reset of Windows.

### w6 Download failed

Error: "The download of {url} failed after 3 attempts: {error}."

Fix: Check the internet connection, then run the command again. `{error}` names the cause given by Windows.

### w7 Checksum mismatch

Error: "The downloaded file does not match SHA256SUMS of the release."

Fix: Run the command again. When the error repeats, report it at <https://github.com/andrelopes-code/equori/issues>.

### w8 equori does not stop

Error: "The running equori did not stop within 90 seconds."

Fix: Choose **Quit** in the tray menu, then run the command again.

### w9 equori does not start

Error: "equori did not answer on {url}healthz within 120 seconds; the last lines of its log are above."

Fix: The log lines above the error name the cause; `{dir}\data\log\equori.log` holds them all. "database schema is newer than this binary" is covered in [Going back](#going-back).

## Docker on Windows

equori also runs under Docker Desktop, with the files of the Linux form. The installation command does not install this form: on Windows it installs the native form of the sections above.

### Requirements of Docker

- Windows Subsystem for Linux: run `wsl --install` in PowerShell opened as administrator, then restart Windows (<https://learn.microsoft.com/windows/wsl/install>).
- Docker Desktop with Settings → General → "Use the WSL 2 based engine" on (<https://docs.docker.com/desktop/setup/install/windows-install/>).

### Install with Docker

1. Create the folder and download the files of the release:

   ```powershell
   New-Item -ItemType Directory -Force "$env:USERPROFILE\equori" | Out-Null
   cd "$env:USERPROFILE\equori"
   curl.exe -fsSLo compose.yaml https://github.com/andrelopes-code/equori/releases/latest/download/compose.yaml
   curl.exe -fsSLo env.example https://github.com/andrelopes-code/equori/releases/latest/download/env.example
   Copy-Item env.example .env
   ```

2. Generate a password and a key. Each command prints one value:

   ```powershell
   docker run --rm alpine sh -c 'tr -dc A-Za-z0-9 </dev/urandom | head -c 32; echo'
   docker run --rm alpine sh -c 'head -c 32 /dev/urandom | base64'
   ```

3. In `.env`, set `POSTGRES_PASSWORD` to the password, `EQUORI_SECRET_KEY` to the key and `EQUORI_PORT=8080`.
4. Start equori and print the address of the first access:

   ```powershell
   docker compose up -d
   docker compose logs app | Select-String 'first user setup'
   ```

Copy `.env` to a place apart from the backups: it holds the secret key.

### Upgrade with Docker

In `%USERPROFILE%\equori`, replace `compose.yaml` with the file of the new version, then start it:

```powershell
curl.exe -fsSLo compose.yaml https://github.com/andrelopes-code/equori/releases/latest/download/compose.yaml
docker compose pull
docker compose up -d
```

To go back, download `compose.yaml` of the earlier version from `releases/download/v<version>/compose.yaml`, run `docker compose up -d`, then follow steps 2 to 5 of [Going back in the Linux guide](linux.md#going-back). The commands are the same in PowerShell.

Everyday commands, removal and the messages of equori: [linux.md](linux.md#everyday-commands), from the section "Everyday commands" on. The entries I1 to I8 of that guide belong to the installation command of Linux and do not apply here.
