$ErrorActionPreference = 'Stop'

$ScriptDir = $PSScriptRoot
$ProjectRoot = Split-Path -Parent $ScriptDir
$LaunchScript = Join-Path $ScriptDir 'anatome-launch.ps1'
$IconPath = Join-Path $ScriptDir 'anatome.ico'
$DesktopPath = [Environment]::GetFolderPath('Desktop')
$ShortcutPath = Join-Path $DesktopPath 'Anatome.lnk'
$PowerShellExe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'

if (-not (Test-Path -LiteralPath $LaunchScript)) {
    throw "Başlatıcı bulunamadı: $LaunchScript"
}

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = $PowerShellExe
$Shortcut.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$LaunchScript`""
$Shortcut.WorkingDirectory = $ProjectRoot
if (Test-Path -LiteralPath $IconPath) {
    $Shortcut.IconLocation = "$IconPath,0"
}
$Shortcut.Description = 'Anatome — ESP32 DevKit İnteraktif Patlatma Görünümü'
$Shortcut.Save()

Write-Output "Kısayol oluşturuldu: $ShortcutPath"
Write-Output "  Hedef     : $($Shortcut.TargetPath)"
Write-Output "  Argüman   : $($Shortcut.Arguments)"
Write-Output "  Klasör    : $($Shortcut.WorkingDirectory)"
Write-Output "  İkon      : $($Shortcut.IconLocation)"