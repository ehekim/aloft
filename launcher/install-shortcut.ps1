$ErrorActionPreference = 'Stop'

$ScriptDir = $PSScriptRoot
$ProjectRoot = Split-Path -Parent $ScriptDir
$LaunchScript = Join-Path $ScriptDir 'aloft-launch.ps1'
$BrandingIcon = Join-Path (Join-Path (Join-Path $ProjectRoot 'assets') 'branding') 'aloft.ico'
$IconPath = if (Test-Path -LiteralPath $BrandingIcon) { $BrandingIcon } else { Join-Path $ScriptDir 'aloft.ico' }
$DesktopPath = [Environment]::GetFolderPath('Desktop')
$ShortcutPath = Join-Path $DesktopPath 'Aloft.lnk'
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
$Shortcut.Description = 'Aloft — ESP32 exploded view'
$Shortcut.Save()

$OldShortcutPath = Join-Path $DesktopPath 'Anatome.lnk'
if (Test-Path -LiteralPath $OldShortcutPath) { Remove-Item -LiteralPath $OldShortcutPath -Force; Write-Output "Eski kısayol silindi: $OldShortcutPath" }


Write-Output "Kısayol oluşturuldu: $ShortcutPath"
Write-Output "  Hedef     : $($Shortcut.TargetPath)"
Write-Output "  Argüman   : $($Shortcut.Arguments)"
Write-Output "  Klasör    : $($Shortcut.WorkingDirectory)"
Write-Output "  İkon      : $($Shortcut.IconLocation)"