# Настоящее обновление с прошлой выпущенной версии на только что собранную. Запускается в сборке на GitHub:
#   pwsh tauri/tests/update-install.ps1 <папка с установщиками> <прошлая версия>
# Проверяем то, что видит игрок: лаунчер открылся сам, той же версии, что и установщик, а вход, настройки и сборки на месте.
# Скрипт закрывает лаунчер и меняет установленную копию — на своём компьютере не запускать
param([string]$Out = "out", [string]$Previous = "5.3.2")
$ErrorActionPreference = "Stop"
if (-not $env:GITHUB_ACTIONS) { throw "Only for GitHub Actions: the script replaces the installed launcher" }

$version = (Get-Content (Join-Path $PSScriptRoot "../../src-tauri/tauri.conf.json") -Raw | ConvertFrom-Json).version
$installer = (Get-Item (Join-Path $Out "RxLauncher_${version}_x64-setup.exe")).FullName
$work = Join-Path $env:RUNNER_TEMP "rx-update"
$installed = Join-Path $env:LOCALAPPDATA "RxLauncher"
$uninstallKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\RxLauncher"
$release = "https://github.com/ReflexerFTP/RxLauncher/releases/download/v$Previous"
New-Item -ItemType Directory -Force $work | Out-Null

function Assert($condition, $text) { if (-not $condition) { throw "FAIL: $text" }; Write-Host "  ok $text" }
function Stop-Launcher { Get-Process RxLauncher -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep -Milliseconds 800 }

function Wait-Launcher($data, $expected, $folder) {
    $log = Join-Path $data "logs\core.log"
    foreach ($i in 1..180) {
        Start-Sleep -Milliseconds 500
        $text = if (Test-Path $log) { (Get-Content $log -Raw) -split "RxLauncher $([regex]::Escape($expected)) started" } else { @() }
        if ($text.Count -gt 1 -and $text[-1] -match "Launcher UI ready") {
            $process = Get-Process RxLauncher -ErrorAction SilentlyContinue | Select-Object -First 1
            Assert ($process -and (Split-Path $process.Path) -eq $folder) "$expected is running from $folder and its window is ready"
            return
        }
    }
    if (Test-Path $log) { Get-Content $log -Tail 30 | Write-Host }
    throw "FAIL: $expected did not open from $folder"
}

function Add-PlayerData($data, $game) {
    New-Item -ItemType Directory -Force $data, (Join-Path $game "modpacks\my-pack\saves\World") | Out-Null
    '{"tester-1": {"type": "local", "nickname": "UpdateTester", "uuid": "tester-1"}}' | Set-Content (Join-Path $data "accounts.json")
    '{"language": "pl", "activeAccount": "tester-1", "eulaAccepted": true, "autoDownloadUpdates": false, "rxUpdateTest": "keep"}' | Set-Content (Join-Path $data "config.json")
    "my world" | Set-Content (Join-Path $game "modpacks\my-pack\saves\World\note.txt")
}

function Assert-PlayerData($data, $game) {
    $config = Get-Content (Join-Path $data "config.json") -Raw | ConvertFrom-Json
    Assert ($config.rxUpdateTest -eq "keep" -and $config.language -eq "pl" -and $config.activeAccount -eq "tester-1") "settings are kept"
    $accounts = Get-Content (Join-Path $data "accounts.json") -Raw | ConvertFrom-Json
    Assert ($accounts."tester-1".nickname -eq "UpdateTester") "account is kept"
    Assert ((Get-Content (Join-Path $game "modpacks\my-pack\saves\World\note.txt")) -eq "my world") "packs and worlds are kept"
}

# Как в лаунчере: установщик лежит в <данные>\updates, запускается им же, и лаунчер сразу закрывается
function Update-Launcher($data, $arguments) {
    $updates = Join-Path $data "updates"
    New-Item -ItemType Directory -Force $updates | Out-Null
    Copy-Item $installer $updates
    $process = Start-Process (Join-Path $updates (Split-Path $installer -Leaf)) -ArgumentList $arguments -PassThru
    Start-Sleep -Milliseconds 700
    Get-Process RxLauncher -ErrorAction SilentlyContinue | Where-Object { $_.StartTime -lt $process.StartTime } | Stop-Process -Force
    Assert ($process.WaitForExit(90000)) "installer has finished"
    Assert ($process.ExitCode -eq 0) "installer reports success"
}

function New-Portable($name) {
    $folder = Join-Path $work $name
    Expand-Archive $zip $folder
    Add-PlayerData (Join-Path $folder "data") (Join-Path $folder "minecraft")
    $folder
}

$zip = Join-Path $work "previous.zip"
$setup = Join-Path $work "previous-setup.exe"
Invoke-WebRequest "$release/RxLauncher-$Previous-portable-x64.zip" -OutFile $zip
Invoke-WebRequest "$release/RxLauncher_${Previous}_x64-setup.exe" -OutFile $setup

try {
    Write-Host "Portable $Previous -> $version"
    $portable = New-Portable "Мой лаунчер"
    $data = Join-Path $portable "data"
    Start-Process (Join-Path $portable "RxLauncher.exe")
    Wait-Launcher $data $Previous $portable
    Update-Launcher $data "/P"
    Wait-Launcher $data $version $portable
    Assert ((Get-Item (Join-Path $portable "RxLauncher.exe")).VersionInfo.ProductVersion -eq $version) "exe is replaced in place"
    Assert-PlayerData $data (Join-Path $portable "minecraft")
    Assert (-not (Test-Path $installed) -and -not (Test-Path $uninstallKey)) "no second, empty launcher is installed"
    Assert (@(Get-ChildItem $portable -File | Where-Object { $_.Name -match '\.(old|new)$' }).Count -eq 0) "no leftovers"
    Stop-Launcher

    Write-Host "Installed $Previous -> $version"
    $data = Join-Path $env:APPDATA "rxclient"
    $game = Join-Path $env:APPDATA ".minecraft"
    Start-Process $setup -ArgumentList "/P" -Wait
    Add-PlayerData $data $game
    Start-Process (Join-Path $installed "RxLauncher.exe")
    Wait-Launcher $data $Previous $installed
    Update-Launcher $data "/P /R"
    Wait-Launcher $data $version $installed
    Assert ((Get-ItemProperty $uninstallKey).DisplayVersion -eq $version) "Windows shows the new version"
    Assert-PlayerData $data $game
    Stop-Launcher

    Write-Host "Portable next to an installed $version"
    $portable = New-Portable "second"
    Update-Launcher (Join-Path $portable "data") "/P"
    Wait-Launcher (Join-Path $portable "data") $version $portable
    Assert-PlayerData (Join-Path $portable "data") (Join-Path $portable "minecraft")
    Assert ((Test-Path (Join-Path $installed "RxLauncher.exe")) -and (Test-Path $uninstallKey)) "the installed copy is not touched"
    Write-Host "Update test passed"
} finally {
    Stop-Launcher
}
