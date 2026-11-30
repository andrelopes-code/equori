# R7 on Windows (PW6 of docs/specs/2026-11-27-windows-per-user-design.md): the database of the
# previous release keeps every fact when install.ps1 upgrades it with the new zip.
param(
    [Parameter(Mandatory)][string]$Previous,
    [Parameter(Mandatory)][string]$New,
    [Parameter(Mandatory)][string]$PreviousRef,
    [Parameter(Mandatory)][string]$Psql
)
$ErrorActionPreference = 'Stop'
$installer = Join-Path $PSScriptRoot 'install.ps1'
$dir = "$env:LOCALAPPDATA\equori upgrade"
$data = "$dir\data"
$base = 'http://127.0.0.1:8080'
$work = Join-Path ([IO.Path]::GetTempPath()) "equori-upgrade-$PID"

# Install runs install.ps1 on a zip, as a person runs the pasted command. The script checks the
# health of equori itself and exits with 1 when it does not answer.
function Install([string]$Zip) {
    $Zip = (Resolve-Path $Zip).Path
    $hash = (Get-FileHash -Algorithm SHA256 $Zip).Hash.ToLower()
    $sums = Join-Path $work 'SHA256SUMS'
    [IO.File]::WriteAllText($sums, "$hash  $(Split-Path -Leaf $Zip)`n", (New-Object Text.UTF8Encoding $false))
    $env:EQUORI_DIR = $dir
    $env:EQUORI_LANG = 'en'
    $env:EQUORI_ZIP = $Zip
    $env:EQUORI_SUMS = $sums
    # The feeds of scripts/upgrade-test.sh point at a closed local port: a fetch of real rates
    # would revise the stored ones between the two snapshots. equori.exe inherits them.
    $env:EQUORI_FEED_BR_CDI_URL = 'http://127.0.0.1:9'
    $env:EQUORI_FEED_BR_IPCA_URL = 'http://127.0.0.1:9'
    # Unset, Windows PowerShell 5.1 does not inherit the PowerShell 7 modules of pwsh.
    $modules = $env:PSModulePath
    $env:PSModulePath = $null
    try {
        # -Wait would also wait for equori.exe, which the installation leaves running.
        $p = Start-Process -PassThru powershell.exe -WindowStyle Hidden `
            -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$installer`"" `
            -RedirectStandardOutput "$work\install.out" -RedirectStandardError "$work\install.err"
        # Reading the handle keeps the exit code of a process that ends early.
        $null = $p.Handle
        $p.WaitForExit()
    } finally {
        $env:PSModulePath = $modules
        # The variables of install.ps1 hold for the child alone: equori-cli warns on them.
        foreach ($name in 'EQUORI_DIR', 'EQUORI_LANG', 'EQUORI_ZIP', 'EQUORI_SUMS', 'EQUORI_FEED_BR_CDI_URL', 'EQUORI_FEED_BR_IPCA_URL') {
            Remove-Item "Env:$name" -ErrorAction SilentlyContinue
        }
    }
    Get-Content "$work\install.out", "$work\install.err"
    if ($p.ExitCode -ne 0) { throw "install.ps1 of $(Split-Path -Leaf $Zip) exited with $($p.ExitCode)" }
}

# The query of scripts/upgrade-test.sh: balances and row counts of every table a user owns.
$snapshotSQL = @'
SELECT account_id || ' ' || sum(amount) FROM ledger_posting WHERE NOT voided GROUP BY account_id ORDER BY 1;
SELECT format('SELECT %L || '' '' || count(*) FROM %I', table_name, table_name)
FROM information_schema.columns
WHERE table_schema = 'public' AND column_name IN ('user_id', 'books_id')
  AND table_name NOT LIKE 'outbox\_%' AND table_name NOT IN ('identity_session', 'identity_membership')
ORDER BY table_name \gexec
'@
$ratesSQL = @'
INSERT INTO marketdata_feed (id, enabled) VALUES ('br_cdi', true), ('br_ipca', true)
ON CONFLICT (id) DO UPDATE SET enabled = true;
INSERT INTO marketdata_index_rate (index_id, date, rate, source)
SELECT 'cdi', d::date, 0.0004, 'br_cdi'
FROM generate_series(current_date - interval '12 years', current_date, interval '1 day') d
WHERE extract(isodow FROM d) < 6
ON CONFLICT DO NOTHING;
INSERT INTO marketdata_index_rate (index_id, date, rate, source)
SELECT 'ipca', d::date, 0.004, 'br_ipca'
FROM generate_series(date_trunc('month', current_date - interval '12 years'), current_date,
    interval '1 month') d
ON CONFLICT DO NOTHING;
'@
# Quoted as equori quotes it (pgcluster.go): the folder of the test holds a space.
$dsn = "host='$($data -replace '\\', '/')/run' user=equori dbname=equori"
# A failed query would give two equal empty snapshots and pass the test.
function Snapshot {
    $rows = $snapshotSQL | & $Psql $dsn -At -v ON_ERROR_STOP=1
    if ($LASTEXITCODE -ne 0) { throw 'snapshot query failed' }
    return $rows
}
# The deliveries the dispatcher still owes, by its own rule (outbox/dispatcher.go, Counts): a
# consumer with no row for an event, or a retrying row. The consumers of a type are the ones
# that already hold a row for it. A handler can run for minutes while the tables stay still, so
# two equal snapshots alone do not show that the facts settled.
$pendingSQL = @'
SELECT count(*)
FROM outbox_event e
JOIN (SELECT DISTINCT e2.type, d2.consumer
      FROM outbox_delivery d2 JOIN outbox_event e2 ON e2.id = d2.event_id) s ON s.type = e.type
LEFT JOIN outbox_delivery d ON d.event_id = e.id AND d.consumer = s.consumer
WHERE d.event_id IS NULL OR d.status = 'retrying'
'@
function Pending { $pendingSQL | & $Psql $dsn -At -v ON_ERROR_STOP=1 }
function Settled {
    $previous = Snapshot
    for ($i = 0; $i -lt 180; $i++) {
        Start-Sleep -Seconds 10
        $current = Snapshot
        if ((Compare-Object $previous $current).Count -eq 0 -and (Pending) -eq '0') { return $current }
        $previous = $current
    }
    throw 'facts still changing after 1800 seconds'
}

New-Item -ItemType Directory -Force $work | Out-Null
try {
    Install $Previous
    $url = (Get-Content "$data\setup.url" -Raw).Trim()
    $token = ([uri]$url).Fragment -replace '^#token=', ''
    $body = @{ token = $token; email = 'upgrade@equori.test'; password = 'equori-upgrade-test'; language = 'pt'; region = 'BR'; update_check = $false } | ConvertTo-Json
    Invoke-WebRequest -UseBasicParsing -Method Post -ContentType 'application/json' -Body $body "$base/api/v1/setup" | Out-Null
    # The rates of scripts/upgrade-test.sh: the seeder prices fixed income on the cdi and the ipca,
    # and a new instance enables no feed.
    $ratesSQL | & $Psql $dsn -q -v ON_ERROR_STOP=1
    if ($LASTEXITCODE -ne 0) { throw 'storing the index rates failed' }
    $src = Join-Path $env:RUNNER_TEMP 'upgrade-src'
    git worktree add --detach $src $PreviousRef | Out-Null
    Push-Location $src
    try {
        go run ./cmd/demoseed -url $base -email upgrade@equori.test -password equori-upgrade-test
        if ($LASTEXITCODE -ne 0) { throw 'demoseed failed' }
    } finally { Pop-Location }
    $before = Settled

    Install $New
    $after = Settled
    $diff = Compare-Object $before $after
    if ($diff | Where-Object { $_.SideIndicator -eq '<=' }) {
        # Both sides: a count that rose and one that fell read alike from the side before.
        $diff | ForEach-Object { "$($_.SideIndicator) $($_.InputObject)" }
        throw 'lost or changed after the upgrade'
    }
    "upgrade from $PreviousRef kept $($before.Count) facts"
} finally {
    Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
}
