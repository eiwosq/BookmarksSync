[CmdletBinding(SupportsShouldProcess = $true)]
param([switch]$RemoveData)

$ErrorActionPreference = 'Stop'
$Names = @(
    'io.github.eiwosq.bookmarkssync.source',
    'io.github.eiwosq.bookmarkssync.destination.chromium',
    'io.github.eiwosq.bookmarkssync.destination.firefox'
)
$RegistryRoots = @(
    'HKCU:\Software\Google\Chrome\NativeMessagingHosts',
    'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts',
    'HKCU:\Software\Mozilla\NativeMessagingHosts',
    'HKCU:\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts',
    'HKCU:\Software\Chromium\NativeMessagingHosts'
)
$InstallRoot = Join-Path $env:LOCALAPPDATA 'Programs/BookmarksSync'
$DataRoot = Join-Path $env:LOCALAPPDATA 'BookmarksSync/data'

foreach ($root in $RegistryRoots) {
    foreach ($name in $Names) {
        $key = Join-Path $root $name
        if (Test-Path $key) {
            if ($PSCmdlet.ShouldProcess($key, 'Remove Native Messaging registration')) {
                Remove-Item -Path $key -Recurse -Force
            }
        }
    }
}

if ((Test-Path $InstallRoot) -and $PSCmdlet.ShouldProcess($InstallRoot, 'Remove installed host files')) {
    Remove-Item -Path $InstallRoot -Recurse -Force
}
if ($RemoveData -and (Test-Path $DataRoot) -and $PSCmdlet.ShouldProcess($DataRoot, 'Remove saved tab snapshot')) {
    Remove-Item -Path $DataRoot -Recurse -Force
}

Write-Host 'BookmarksSync Native Messaging registrations and program files have been removed.'
if (-not $RemoveData) {
    Write-Host "Saved tab data was preserved at: $DataRoot (use -RemoveData to delete it)."
}
