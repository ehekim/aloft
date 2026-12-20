param(
    [switch]$SmokeTest
)

$ErrorActionPreference = 'Stop'

# Proje klasörünü script konumundan bul
$ScriptDir = $PSScriptRoot
$ProjectRoot = Split-Path -Parent $ScriptDir
$LogFile = Join-Path $ScriptDir 'launcher.log'
$Port = 5190
$AppUrl = "http://localhost:$Port"
$DistIndex = Join-Path $ProjectRoot 'dist\index.html'
$ProfileDir = Join-Path $env:LOCALAPPDATA 'Aloft\profile'

function Write-Log {
    param([string]$Message, [string]$Level = 'INFO')
    $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    $line = "[$stamp] [$Level] $Message"
    try {
        Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8
    } catch {
        # Log yazılamazsa sessizce geç
    }
    if ($SmokeTest) {
        Write-Output $line
    }
}

function Show-Alert {
    param(
        [string]$Message,
        [string]$Title = 'Aloft',
        [string]$Icon = 'Warning'
    )
    Write-Log "Mesaj kutusu ($Icon): $Message" $Icon.ToUpper()
    if ($SmokeTest) {
        return
    }
    try {
        Add-Type -AssemblyName System.Windows.Forms
        $mbIcon = [System.Windows.Forms.MessageBoxIcon]::$Icon
        [System.Windows.Forms.MessageBox]::Show(
            $Message,
            $Title,
            [System.Windows.Forms.MessageBoxButtons]::OK,
            $mbIcon
        ) | Out-Null
    } catch {
        # Arayüz açılamazsa sadece log'a yazılmış olur
    }
}

function Find-NpmCmd {
    $cmd = Get-Command 'npm.cmd' -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $candidates = @(
        (Join-Path $env:ProgramFiles 'nodejs\npm.cmd'),
        (Join-Path ${env:ProgramFiles(x86)} 'nodejs\npm.cmd'),
        (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\npm.cmd')
    )
    foreach ($c in $candidates) {
        if ($c -and (Test-Path -LiteralPath $c)) { return $c }
    }
    return $null
}

function Find-Browser {
    $candidates = @(
        (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe')
    )
    foreach ($c in $candidates) {
        if ($c -and (Test-Path -LiteralPath $c)) { return $c }
    }
    return $null
}

function Get-PortListeners {
    param([int]$LocalPort)
    try {
        return @(Get-NetTCPConnection -LocalPort $LocalPort -State Listen -ErrorAction SilentlyContinue |
            Select-Object -ExpandProperty OwningProcess -Unique)
    } catch {
        return @()
    }
}

function Stop-ProcessTree {
    param([int]$ProcessId, [string]$Reason = '')
    if ($ProcessId -le 0) { return }
    try {
        $proc = Get-Process -Id $ProcessId -ErrorAction SilentlyContinue
        if ($proc) {
            Write-Log "Süreç ağacı kapatılıyor: PID=$ProcessId ($Reason)"
            & taskkill.exe /PID $ProcessId /T /F 2>&1 | Out-Null
        }
    } catch {
        Write-Log "Süreç kapatılırken hata (PID=$ProcessId): $($_.Exception.Message)" 'WARN'
    }
}

Write-Log "================ Başlatıcı çalıştı (SmokeTest=$SmokeTest) ================"
Write-Log "Proje klasörü: $ProjectRoot"

# 1. npm.cmd yolunu bul ve PATH'e ekle (npm.ps1 kullanılmaz)
$npmCmd = Find-NpmCmd
if (-not $npmCmd) {
    Show-Alert "Node.js / npm.cmd bulunamadı. Lütfen Node.js LTS kurun ve tekrar deneyin." 'Aloft — Hata' 'Error'
    exit 1
}
$nodeDir = Split-Path -Parent $npmCmd
if ($env:PATH -notlike "*$nodeDir*") {
    $env:PATH = "$nodeDir;$env:PATH"
}
Write-Log "npm.cmd bulundu: $npmCmd"

# 2. Otomatik derleme (npm.cmd run build)
$buildOut = Join-Path $env:TEMP "aloft_build_out_$([guid]::NewGuid().ToString('N')).log"
$buildErr = Join-Path $env:TEMP "aloft_build_err_$([guid]::NewGuid().ToString('N')).log"
$buildExit = -1

try {
    Write-Log "Derleme başlatılıyor: npm.cmd run build"
    $buildProc = Start-Process -FilePath $npmCmd `
        -ArgumentList @('run', 'build') `
        -WorkingDirectory $ProjectRoot `
        -WindowStyle Hidden `
        -RedirectStandardOutput $buildOut `
        -RedirectStandardError $buildErr `
        -Wait -PassThru
    $buildExit = $buildProc.ExitCode
    Write-Log "Derleme tamamlandı. Çıkış kodu: $buildExit"
} catch {
    Write-Log "Derleme sırasında istisna: $($_.Exception.Message)" 'ERROR'
} finally {
    foreach ($tmp in @($buildOut, $buildErr)) {
        if (Test-Path -LiteralPath $tmp) {
            if ($buildExit -ne 0) {
                $content = Get-Content -LiteralPath $tmp -Raw -ErrorAction SilentlyContinue
                if ($content) { Write-Log "Derleme çıktısı: $($content.Trim())" 'WARN' }
            }
            Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
        }
    }
}

if ($buildExit -ne 0) {
    if (Test-Path -LiteralPath $DistIndex) {
        Show-Alert "Son derleme başarısız, eski sürüm açılıyor." 'Aloft — Uyarı' 'Warning'
    } else {
        Show-Alert "Derleme başarısız oldu ve önceki dist klasörü bulunamadı.`nAyrıntılar: $LogFile" 'Aloft — Hata' 'Error'
        exit 1
    }
}

# 3. 5190 portu dolu mu kontrol et
$existingPids = Get-PortListeners -LocalPort $Port
foreach ($ownerPid in $existingPids) {
    $procInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $ownerPid" -ErrorAction SilentlyContinue
    $cmdLine = if ($procInfo) { [string]$procInfo.CommandLine } else { '' }
    $procName = if ($procInfo) { [string]$procInfo.Name } else { 'bilinmiyor' }

    $isOurPreview = (
        ($cmdLine -match 'vite' -and $cmdLine -match 'preview') -or
        ($cmdLine -like "*$ProjectRoot*" -and $cmdLine -match "$Port") -or
        (($cmdLine -like '*Aloft*' -or $cmdLine -like '*Anatome*') -and $cmdLine -match 'preview')
    )

    if ($isOurPreview) {
        Write-Log "5190 portundaki eski Aloft preview süreci kapatılıyor: PID=$ownerPid" 'WARN'
        Stop-ProcessTree -ProcessId $ownerPid -Reason 'eski preview sunucusu'
        Start-Sleep -Milliseconds 600
    } else {
        Show-Alert "Port $Port başka bir uygulama tarafından kullanılıyor ($procName, PID: $ownerPid).`nLütfen o uygulamayı kapatıp tekrar deneyin." 'Aloft — Port Dolu' 'Error'
        exit 1
    }
}

# 4. Preview sunucusunu gizli başlat
$previewProc = $null
try {
    Write-Log "Preview sunucusu gizli başlatılıyor: npm.cmd run preview"
    $previewProc = Start-Process -FilePath $npmCmd `
        -ArgumentList @('run', 'preview') `
        -WorkingDirectory $ProjectRoot `
        -WindowStyle Hidden `
        -PassThru
    Write-Log "Preview başlatıcı PID: $($previewProc.Id)"

    # 5. Sunucu yanıt verene kadar bekle (maks 20 sn)
    $deadline = (Get-Date).AddSeconds(20)
    $ready = $false
    $statusCode = 0

    while ((Get-Date) -lt $deadline) {
        if ($previewProc.HasExited) {
            throw "Preview sunucusu beklenmedik şekilde kapandı (çıkış kodu: $($previewProc.ExitCode))."
        }
        try {
            $resp = Invoke-WebRequest -Uri $AppUrl -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
            if ($resp.StatusCode -eq 200) {
                $statusCode = $resp.StatusCode
                $ready = $true
                break
            }
        } catch {
            Start-Sleep -Milliseconds 250
        }
    }

    if (-not $ready) {
        throw "Sunucu 20 saniye içinde $AppUrl adresinde yanıt vermedi."
    }
    Write-Log "Sunucu hazır: $AppUrl (HTTP $statusCode)"

    # 6. Chrome / Edge uygulama modunda aç
    $browserPath = Find-Browser
    if (-not $browserPath) {
        throw "Chrome veya Edge bulunamadı. Lütfen Google Chrome kurun."
    }
    Write-Log "Tarayıcı seçildi: $browserPath"

    if (-not (Test-Path -LiteralPath $ProfileDir)) {
        New-Item -ItemType Directory -Force -Path $ProfileDir | Out-Null
    }

    $browserArgs = @(
        "--app=$AppUrl",
        "--user-data-dir=`"$ProfileDir`"",
        '--start-maximized',
        '--no-first-run',
        '--no-default-browser-check',
        '--autoplay-policy=no-user-gesture-required'
    )

    if ($SmokeTest) {
        Write-Log "SmokeTest: tarayıcı argümanları = $($browserArgs -join ' ')"
        Start-Sleep -Milliseconds 500
    } else {
        Write-Log "Uygulama penceresi açılıyor (kapanana kadar beklenecek)..."
        Start-Process -FilePath $browserPath -ArgumentList $browserArgs -Wait
        Write-Log "Uygulama penceresi kapandı."
    }
} catch {
    Show-Alert "$($_.Exception.Message)`nAyrıntılar: $LogFile" 'Aloft — Hata' 'Error'
    exit 1
} finally {
    # 7. Preview sunucusunu ve tüm alt süreçlerini (node) tamamen kapat
    if ($previewProc) {
        Stop-ProcessTree -ProcessId $previewProc.Id -Reason 'preview temizleme'
    }

    # Port 5190'da kalan olası yetim node/vite süreci var mı son kez kontrol et
    Start-Sleep -Milliseconds 300
    $leftovers = Get-PortListeners -LocalPort $Port
    foreach ($lp in $leftovers) {
        $info = Get-CimInstance Win32_Process -Filter "ProcessId = $lp" -ErrorAction SilentlyContinue
        $cl = if ($info) { [string]$info.CommandLine } else { '' }
        if ($cl -match 'vite' -or $cl -match 'node' -or $cl -like "*$ProjectRoot*") {
            Stop-ProcessTree -ProcessId $lp -Reason '5190 portundaki alt süreç'
        }
    }

    $finalListeners = Get-PortListeners -LocalPort $Port
    if ($finalListeners.Count -eq 0) {
        Write-Log "Temizlik tamamlandı: Port $Port boş, yetim süreç yok."
    } else {
        Write-Log "UYARI: Port $Port hâlâ dinleniyor: $($finalListeners -join ', ')" 'WARN'
    }
}