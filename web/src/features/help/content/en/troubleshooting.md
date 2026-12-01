# Troubleshooting

Each entry names a symptom as a screen shows it. It then gives the cause, the steps and the page that holds more.

## An added bank does not appear {#bank-missing}

The bank is at the site of the aggregator, but it is not connected to equori yet.

1. Open [Links](/accounts/links) and choose **Connect bank**.
2. Write the **Bank name** and choose **Continue**.
3. Log in to the aggregator, choose the bank and authorize.

More: [Connect a bank](/help/connect-bank).

## A connection reads Stalled {#connection-stalled}

The bank has sent no new data for some hours. [Links](/accounts/links) shows how many.

1. Sync again. Choose **Sync now** in the tab **Sync** of an account of the connection.
2. If the state stays, check the connection at the site of the aggregator that the screen names.

More: [Connect a bank](/help/connect-bank).

## A connection reads Consent expiring {#consent-expiring}

The permission given to the aggregator ends on the date [Links](/accounts/links) shows. After that date, syncs stop.

1. Renew the consent at the site of the aggregator that the screen names.
2. Sync again.

More: [Connect a bank](/help/connect-bank).

## The balance differs from the institution's {#balance-differs}

The comparison found a difference. A transaction is missing, a yield was not recorded, or a transaction is duplicated.

1. Open the account and the tab **Reconciliation**.
2. Record the missing transactions and choose **I recorded what was missing**.
3. For a yield, choose **Record yield of …**. For a difference without explanation, choose **Record adjustment of …**.

More: [Check an account's balance](/help/check-balance).

## A statement amount differs from the institution's {#statement-differs}

The institution may have billed a purchase near the closing date on the next statement.

1. Open the statement in [Cards](/cards).
2. Read the purchases the screen suggests moving, and move the ones the institution billed later.
3. If the totals still differ, choose **Institution's facts** and record the total the institution reports.

![The statement page, with the total of the cycle marked](statement-total "The total of the cycle stands at the top of the statement page.")

More: [The statement screen](/help/statement).

## A transaction appears twice {#transaction-twice}

A line of a statement became a new transaction, while the same purchase was already recorded by hand.

1. Open the import that holds the line.
2. Void or correct one of the two transactions.

Importing the same file twice duplicates nothing. More: [Import a statement](/help/import-statement).

## A transaction does not appear {#transaction-missing}

Three causes are common:

- The date is before the date the account **Imports from**. Lines before that day are not imported.
- The line is **Discarded** in its import.
- The connection reads **Stalled**.

Choose **Change start date** in the tab **Sync** to import earlier lines. Check the state of the line in the import. More: [Import a statement](/help/import-statement).

## The sign-in refuses the code of the second factor {#second-factor}

The authenticator app or the passkey is not at hand.

1. On the sign-in screen, choose **Use a recovery code**.
2. Enter a **Recovery code**. Each code works once.
3. In [Settings](/settings), pane **Security**, choose **Generate new codes**. The current codes stop working.

## The password is forgotten {#password-forgotten}

equori sends no mail, so the sign-in screen has no link to reset the password.

1. Ask the operator of the instance to run the command below on the server. It reads the new password and ends every session of the account. Docker Compose, in `~/equori`: `docker compose exec app equori user set-password --email <email>`. Windows, in `%LOCALAPPDATA%\equori`: `.\equori-cli.exe user set-password --email <email>`.
2. Sign in with the new password. The second factor, when on, is asked as before.

A member who knows the password changes it in [Settings](/settings), pane **Security**, with **Change password**. The other sessions end.

## The last daily backup is more than 48 hours old {#backup-late}

The pane **Backup** of [Settings](/settings) shows this message when the last daily backup is late.

1. Choose **Back up now**.
2. If the backup fails, read the server log. Docker Compose: `docker compose logs app`, in `~/equori`. Windows: the file `data\log\equori.log`, in `%LOCALAPPDATA%\equori`.

The installation commands turn automatic backups on. "Automatic backups are off" appears only where equori runs on a database of its own choice; set `EQUORI_BACKUP_DIR` in its environment there. More: [Install and maintain equori](/help/installation).

## The encrypted copy is late {#copy-late}

The pane **Backup** of [Settings](/settings) names the cause:

- "No copy password. Set one below.": enter a **New copy password** of at least 12 characters, repeat it and choose **Save password**.
- "The copy folder cannot be written.": with Docker Compose on Linux, run `mkdir -p copies && sudo chown 999:999 copies` in `~/equori`.
- "The last copy failed.": read the server log, as in the entry above.

The next backup writes a new copy. More: [Install and maintain equori](/help/installation).

## equori does not open in the browser {#not-opening}

The installation command prints the address at its end. The address answers only on the computer that runs equori. With Docker Compose, while no user exists, running the command again prints the address again.

The command can stop with "equori did not answer". Read the log lines printed above it. Docker Compose: `docker compose logs app`, in `~/equori`, prints them again. Windows: the file `data\log\equori.log` holds them.

The guide of the system lists every message of the installation, in its section Troubleshooting. More: [Install and maintain equori](/help/installation).
