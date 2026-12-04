# equori

[![ci](https://github.com/andrelopes-code/equori/actions/workflows/ci.yml/badge.svg)](https://github.com/andrelopes-code/equori/actions/workflows/ci.yml)
[![license](https://img.shields.io/github/license/andrelopes-code/equori)](LICENSE)

Self-hosted personal finance manager. One Go binary on PostgreSQL, with the web interface embedded. The data stays on the machine that runs it.

Public demo: [equori.andrelops.com.br](https://equori.andrelops.com.br).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/transactions-dark.webp">
  <img alt="The transactions screen: entries grouped by day, each with category, origin and amount." src="docs/assets/transactions-light.webp">
</picture>

Status: early development.

## What it does

- **Ledger.** Accounts, transactions with corrections, voids and version history, transfers, payees and tags.
- **Credit cards.** Billing cycles, statements, installment purchases, statement payments, refunds and disputes.
- **Import and reconciliation.** OFX and CSV import with review of external records, balance assertions and statement reconciliation. Bank sync through Pluggy ([docs/operations/pluggy.md](docs/operations/pluggy.md)).
- **Classification.** Categorization rules with an explicit order, payee aliases and rule suggestions.
- **Planning.** Schedules, subscriptions, budgets, goals and a balance projection built from the schedules.
- **Investments.** Instruments, prices, trades, income and positions with cost, market value and profit or loss.
- **Reports.** Net worth by month and by day, categories, flows and indicators.
- **Assistant.** A chat over the same tools as the HTTP API. External clients reach those tools through MCP ([docs/operations/mcp.md](docs/operations/mcp.md)).

## Screens

The screens below show the demo account in Brazilian Portuguese ([Demo account](#demo-account)).

### Planning

The month schedule lists realized and expected occurrences, with the totals of expected income and expenses.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/planning-dark.webp">
  <img alt="The planning screen: occurrences of the month grouped by day, with a calendar beside the list." src="docs/assets/planning-light.webp">
</picture>

### Net worth and forecast

Net worth by month and by day. The dashed line projects the balance from the schedules and from the last five months.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/reports-dark.webp">
  <img alt="The reports screen: net worth by month, and net worth by day with a forecast band." src="docs/assets/reports-light.webp">
</picture>

### Portfolio

Portfolio value, profit or loss, income of the year, and the return of the period against the CDI, inflation and market indices, with the largest drawdown.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/portfolio-dark.webp">
  <img alt="The portfolio screen: value, profit or loss, income, and return since the start against the CDI, inflation and market indices." src="docs/assets/portfolio-light.webp">
</picture>

## Install

Linux and macOS, with Docker Compose in `~/equori`:

```sh
curl -fsSL https://github.com/andrelopes-code/equori/releases/latest/download/install.sh | sh
```

Windows, without Docker, in `%LOCALAPPDATA%\equori` (PowerShell):

```powershell
irm https://github.com/andrelopes-code/equori/releases/latest/download/install.ps1 | iex
```

The same command upgrades equori later. The command ends with the address of the first access, which creates the first user, an administrator.

The guide of each system covers the first access, upgrade, going back to an earlier version, everyday commands, removal and every error message: [Linux](docs/install/linux.md), [macOS](docs/install/macos.md), [Windows](docs/install/windows.md). In Portuguese: [Linux](docs/install/linux.pt-BR.md), [macOS](docs/install/macos.pt-BR.md), [Windows](docs/install/windows.pt-BR.md).

Every variable, its default and an example: [docs/install/configuration.md](docs/install/configuration.md). Access from a phone over HTTPS: [docs/operations/remote-access.md](docs/operations/remote-access.md). Backup and restore: [docs/operations/backup.md](docs/operations/backup.md).

### One container

The standalone image holds equori and PostgreSQL 18. The data, the backups and `secret.key` live in the volume mounted on `/data`:

```sh
docker run -d --name equori -p 8080:8080 -v equori:/data ghcr.io/andrelopes-code/equori:<version>-standalone
docker exec equori cat /data/setup.url
```

The second command prints the address of the first access (`/setup#token=...`) while no user exists. `-p 8080:8080` opens the port to the network; `-p 127.0.0.1:8080:8080` keeps it on this computer. `GET /healthz` returns `200` when the database answers.

Upgrade: pull the image of the new version and create the container again over the same volume. Before it changes the database, equori writes a backup in `/data/backups`.

```sh
docker pull ghcr.io/andrelopes-code/equori:<version>-standalone
docker stop equori
docker rm equori
docker run -d --name equori -p 8080:8080 -v equori:/data ghcr.io/andrelopes-code/equori:<version>-standalone
```

`docker exec equori equori <command>` runs the commands listed in [Commands](#commands).

### Homebrew (macOS, Linux)

```sh
brew install andrelopes-code/equori/equori
brew services start equori
```

The first start writes the address of the first access to `setup.url` in the data folder (`~/Library/Application Support/equori` on macOS, `~/.local/share/equori` on Linux) and to the log `$(brew --prefix)/var/log/equori.log`. The service listens on `http://127.0.0.1:8080`.

Upgrade:

```sh
brew upgrade equori
brew services restart equori
```

### Release archives

Each release attaches `equori_<version>_<os>_<arch>.tar.gz` for Linux and macOS, `equori_<version>_windows_amd64.zip` and `SHA256SUMS`. The binary uses the PostgreSQL 18 server of `EQUORI_DATABASE_URL`; without that variable, it runs its own server with the programs of `EQUORI_POSTGRES_BIN` or of the `PATH`. Verify an archive with:

```sh
gh attestation verify equori_<version>_linux_amd64.tar.gz --repo andrelopes-code/equori
```

### Commands

`equori <command>`: `serve` (the default), `user create`, `user set-password`, `user reset-second-factor`, `backup`, `restore`, `secrets key`, `secrets rotate`, `reporting rebuild`, `portfolio rebuild`, `planning backfill`, `instruments retype`, `healthcheck`, `version`; on Windows also `tray` and `stop`. Under compose: `docker compose exec app equori <command>`, in the installation folder.

The PostgreSQL major version is pinned to 18. To move to another major version, take a backup, recreate the database with the new version and restore the backup.

## Documentation

| Topic | Location |
|---|---|
| API contract | [api/openapi.yaml](api/openapi.yaml) |
| HTTP API groups and conventions | [docs/operations/api.md](docs/operations/api.md) |
| Architecture decisions | [docs/adr/](docs/adr/) |
| Domain: vision, language, scenarios | [docs/domain/](docs/domain/) |
| Phases, features and defects | [GitHub issues](https://github.com/andrelopes-code/equori/issues), grouped by [milestone](https://github.com/andrelopes-code/equori/milestones) |
| Operations: backup, export, remote access, integrations | [docs/operations/](docs/operations/) |
| Contributing | [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) |
| Changes | [CHANGELOG.md](CHANGELOG.md) |
| Security reports | [SECURITY.md](SECURITY.md) |

## Development

Requirements: Go 1.27, Node.js 24 with Corepack enabled (`corepack enable`), Docker, make.

```sh
make hooks    # git hooks of lefthook.yml
make run-dev  # PostgreSQL, the app on :8080 (API reference at /docs) and the Vite dev server
make check    # everything CI runs
```

`CONTRIBUTING.md` lists every command and the conventions of the code.

`dev.env` holds the development environment that `make dev` uses. Loaded into a shell, it lets any subcommand run against the local database:

```sh
set -a; . ./dev.env; set +a
go run ./cmd/equori user create --email you@example.com --admin
```

### Demo account

`make demo` (with `make dev` running) creates the user `demo@equori.local` and fills it with 24 months of data of a Brazilian persona: accounts and cards of four institutions, about 2300 transactions, installment plans, a brokerage portfolio with prices and income, schedules, budgets, goals, rules, imported statements and reconciliation differences. The password is `$EQUORI_DEMO_PASSWORD`, `equori-demo-account` by default. `make demo-reset` deletes the user and every row it owns. The persona and the plan are in `docs/plans/2026-10-24-demo-account.md`.

The instruments and prices of the demo are shared by every user of the instance.

## License

MIT
