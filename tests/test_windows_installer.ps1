$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$InstallScript = Join-Path $RepoRoot 'platforms/windows/install.ps1'
$UninstallScript = Join-Path $RepoRoot 'platforms/windows/uninstall.ps1'
$OriginalLocalAppData = $env:LOCALAPPDATA
$TempRoot = Join-Path $env:TEMP ("BookmarksSync-test-" + [guid]::NewGuid().ToString('N'))
$env:LOCALAPPDATA = $TempRoot

try {
    $installArguments = @{
        ChromeSourceExtensionId = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
        FirefoxDestinationExtensionId = 'bookmarkssync@test.invalid'
        ChromiumBrowser = 'Edge'
        ChromiumDestinationExtensionId = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
    }
    & $InstallScript @installArguments

    $registrations = @(
        @{ Registry = 'HKCU:\Software\Google\Chrome\NativeMessagingHosts\io.github.eiwosq.bookmarkssync.source'; Permission = 'allowed_origins' },
        @{ Registry = 'HKCU:\Software\Mozilla\NativeMessagingHosts\io.github.eiwosq.bookmarkssync.destination.firefox'; Permission = 'allowed_extensions' },
        @{ Registry = 'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\io.github.eiwosq.bookmarkssync.destination.chromium'; Permission = 'allowed_origins' }
    )

    foreach ($registration in $registrations) {
        if (-not (Test-Path $registration.Registry)) {
            throw "Missing registry entry: $($registration.Registry)"
        }
        $manifestPath = (Get-Item -Path $registration.Registry).GetValue('')
        if (-not $manifestPath -or -not (Test-Path $manifestPath)) {
            throw "Native Messaging manifest was not found for $($registration.Registry)"
        }
        $manifest = Get-Content -Raw -Path $manifestPath | ConvertFrom-Json
        if ($manifest.name -notmatch '^io\.github\.eiwosq\.bookmarkssync\.') {
            throw "Unexpected native host name in $manifestPath"
        }
        if ($manifest.PSObject.Properties.Name -contains 'args') {
            throw "Unsupported custom args property found in $manifestPath"
        }
        if (-not (Test-Path $manifest.path)) {
            throw "Launcher file not found: $($manifest.path)"
        }
        $allowList = $manifest.PSObject.Properties[$registration.Permission].Value
        if (@($allowList).Count -ne 1) {
            throw "Extension allow-list was not written correctly in $manifestPath"
        }

        $launcherOutput = & $manifest.path --version 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or $launcherOutput -notmatch 'BookmarksSync 0\.2\.0') {
            throw "Launcher failed: $($manifest.path): $launcherOutput"
        }
    }

    $dataRoot = Join-Path $TempRoot 'BookmarksSync/data'
    New-Item -ItemType Directory -Path $dataRoot -Force | Out-Null
    $snapshotPath = Join-Path $dataRoot 'snapshot.json'
    Set-Content -Path $snapshotPath -Value '{"test":true}' -NoNewline

    & $UninstallScript
    if (-not (Test-Path $snapshotPath)) {
        throw 'Uninstall removed the snapshot even though -RemoveData was not specified.'
    }
    foreach ($registration in $registrations) {
        if (Test-Path $registration.Registry) {
            throw "Uninstall left a registry entry: $($registration.Registry)"
        }
    }

    & $UninstallScript -RemoveData
    if (Test-Path $dataRoot) {
        throw 'Uninstall -RemoveData did not remove saved data.'
    }

    Write-Host 'Windows installer integration test passed.'
}
finally {
    # Always unregister test-owned host names and restore the real Local AppData path.
    try { & $UninstallScript -RemoveData -ErrorAction SilentlyContinue } catch { }
    $env:LOCALAPPDATA = $OriginalLocalAppData
    if (Test-Path $TempRoot) {
        Remove-Item -Path $TempRoot -Recurse -Force
    }
}
