[CmdletBinding()]
param(
    [string]$ChromeSourceExtensionId,
    [string]$FirefoxDestinationExtensionId = 'bookmarkssync@eiwosq.github.io',
    [ValidateSet('Edge', 'Brave', 'Chromium')]
    [string]$ChromiumBrowser = 'Edge',
    [string]$ChromiumDestinationExtensionId,
    [string]$PythonPath
)

$ErrorActionPreference = 'Stop'
$HostNames = @{
    Source = 'io.github.eiwosq.bookmarkssync.source'
    ChromiumDestination = 'io.github.eiwosq.bookmarkssync.destination.chromium'
    FirefoxDestination = 'io.github.eiwosq.bookmarkssync.destination.firefox'
}
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$InstallRoot = Join-Path $env:LOCALAPPDATA 'Programs/BookmarksSync'
$HostScript = Join-Path $InstallRoot 'native_host.py'

function Resolve-Python {
    param([string]$RequestedPath)

    if ($RequestedPath) {
        $candidate = (Resolve-Path $RequestedPath).Path
    } else {
        $command = Get-Command python.exe -ErrorAction SilentlyContinue
        if (-not $command) { $command = Get-Command python -ErrorAction SilentlyContinue }
        if (-not $command) {
            throw 'Python 3.11 or newer was not found. Install Python from python.org or pass -PythonPath.'
        }
        $candidate = $command.Source
        if (-not $candidate) { $candidate = $command.Path }
    }

    $versionText = & $candidate --version 2>&1 | Out-String
    $versionMatch = [regex]::Match($versionText, 'Python 3\.(\d+)')
    if ($LASTEXITCODE -ne 0 -or -not $versionMatch.Success) {
        throw "Could not determine Python version from '$candidate'."
    }
    if ([int]$versionMatch.Groups[1].Value -lt 11) {
        throw "Python 3.11 or newer is required. Found: $versionText"
    }
    return $candidate
}

function Assert-ChromiumExtensionId {
    param([string]$Id, [string]$Label)
    if ($Id -and $Id -notmatch '^[a-p]{32}$') {
        throw "$Label must be a 32-character Chromium extension ID (letters a-p)."
    }
}

function Write-Utf8NoBom {
    param([string]$Path, [string]$Content)
    $encoding = [System.Text.UTF8Encoding]::new($false)
    [System.IO.File]::WriteAllText($Path, $Content, $encoding)
}

function Register-NativeHost {
    param([string]$RegistryPath, [string]$Name, [string]$ManifestPath)
    if (-not (Test-Path $RegistryPath)) {
        New-Item -Path $RegistryPath -Force | Out-Null
    }
    $key = Join-Path $RegistryPath $Name
    New-Item -Path $key -Force | Out-Null
    Set-Item -Path $key -Value $ManifestPath -Force
}

function New-HostLauncher {
    param([string]$FileName, [string]$Role, [string]$Browser)
    $launcherPath = Join-Path $InstallRoot $FileName
    $quotedPython = '"' + $Python + '"'
    $quotedHost = '"' + $HostScript + '"'
    $content = "@echo off" + [Environment]::NewLine + $quotedPython + " " + $quotedHost + " --role $Role --browser $Browser %*" + [Environment]::NewLine
    Write-Utf8NoBom -Path $launcherPath -Content $content
    return $launcherPath
}

function Write-NativeManifest {
    param(
        [string]$Name,
        [string]$HostPath,
        [string]$PermissionType,
        [string[]]$ExtensionIds
    )
    $manifest = [ordered]@{
        name = $Name
        description = 'BookmarksSync local bookmark snapshot bridge'
        path = $HostPath
        type = 'stdio'
    }
    if ($PermissionType -eq 'chromium') {
        $manifest.allowed_origins = @($ExtensionIds | ForEach-Object { "chrome-extension://$_/" })
    } else {
        $manifest.allowed_extensions = @($ExtensionIds)
    }
    $manifestPath = Join-Path $InstallRoot "$Name.json"
    Write-Utf8NoBom -Path $manifestPath -Content ($manifest | ConvertTo-Json -Depth 8)
    return $manifestPath
}

Assert-ChromiumExtensionId -Id $ChromeSourceExtensionId -Label 'Chrome source extension ID'
Assert-ChromiumExtensionId -Id $ChromiumDestinationExtensionId -Label 'Chromium destination extension ID'
if ($FirefoxDestinationExtensionId -and $FirefoxDestinationExtensionId -notmatch '^[A-Za-z0-9._@+-]{1,256}$') {
    throw 'Firefox destination extension ID contains unsupported characters.'
}

$Python = Resolve-Python -RequestedPath $PythonPath
New-Item -ItemType Directory -Path $InstallRoot -Force | Out-Null
$PackageTarget = Join-Path $InstallRoot 'src/bookmarkssync'
New-Item -ItemType Directory -Path $PackageTarget -Force | Out-Null
Copy-Item -Path (Join-Path $RepoRoot 'src/bookmarkssync/*.py') -Destination $PackageTarget -Force
Copy-Item -Path (Join-Path $RepoRoot 'native_host.py') -Destination $HostScript -Force

$SourceLauncher = New-HostLauncher -FileName 'bookmarkssync-chrome-source.bat' -Role 'source' -Browser 'chrome'
$ChromiumLauncher = New-HostLauncher -FileName 'bookmarkssync-chromium-destination.bat' -Role 'destination' -Browser 'chromium'
$FirefoxLauncher = New-HostLauncher -FileName 'bookmarkssync-firefox-destination.bat' -Role 'destination' -Browser 'firefox'

$registered = 0
if ($ChromeSourceExtensionId) {
    $manifest = Write-NativeManifest -Name $HostNames.Source -HostPath $SourceLauncher -PermissionType 'chromium' -ExtensionIds @($ChromeSourceExtensionId)
    Register-NativeHost -RegistryPath 'HKCU:\Software\Google\Chrome\NativeMessagingHosts' -Name $HostNames.Source -ManifestPath $manifest
    $registered++
} else {
    Write-Warning 'Chrome source host was staged but not registered. Pass -ChromeSourceExtensionId after the source extension ID is known.'
}

if ($ChromiumDestinationExtensionId) {
    $registryRoot = switch ($ChromiumBrowser) {
        'Edge' { 'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts' }
        'Brave' { 'HKCU:\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts' }
        'Chromium' { 'HKCU:\Software\Chromium\NativeMessagingHosts' }
    }
    $manifest = Write-NativeManifest -Name $HostNames.ChromiumDestination -HostPath $ChromiumLauncher -PermissionType 'chromium' -ExtensionIds @($ChromiumDestinationExtensionId)
    Register-NativeHost -RegistryPath $registryRoot -Name $HostNames.ChromiumDestination -ManifestPath $manifest
    $registered++
} else {
    Write-Warning 'Chromium destination host was staged but not registered. Pass -ChromiumDestinationExtensionId when the selected Chromium extension is installed.'
}

if ($FirefoxDestinationExtensionId) {
    $manifest = Write-NativeManifest -Name $HostNames.FirefoxDestination -HostPath $FirefoxLauncher -PermissionType 'firefox' -ExtensionIds @($FirefoxDestinationExtensionId)
    Register-NativeHost -RegistryPath 'HKCU:\Software\Mozilla\NativeMessagingHosts' -Name $HostNames.FirefoxDestination -ManifestPath $manifest
    $registered++
}

Write-Host "BookmarksSync Native Messaging host installed in: $InstallRoot"
Write-Host "Registered $registered browser host entr(y/ies)."
Write-Host 'Bookmark snapshot data is kept separately under %LOCALAPPDATA%\BookmarksSync\data and is not removed by upgrades.'
Write-Host 'Restart the affected browsers after installing or changing Native Messaging registrations.'
