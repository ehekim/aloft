/**
 * Aloft — Taşınabilir Windows Paketi Üretici (npm run package)
 *
 * Çıktı:
 *   release/Aloft-portable-v<sürüm>.zip
 *   release/Aloft-portable-v<sürüm>.zip.sha256
 *
 * İçerik:
 *   app/ (dist), tools/serve.mjs, node/node.exe + node/LICENSE,
 *   Start-Aloft.bat, Stop-Aloft.bat, OKU-BENI.txt, CREDITS.md, LICENSES.txt, VERSION.txt
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

const NODE_VERSION = process.env.ALOFT_NODE_VERSION || 'v26.15.1';
const NODE_ARCHIVE_NAME = `node-${NODE_VERSION}-win-x64.zip`;
const NODE_DIST_BASE = `https://nodejs.org/dist/${NODE_VERSION}`;

const ROOT = process.cwd();
const CACHE_NODE_DIR = path.join(ROOT, '.cache', 'node');
const RELEASE_DIR = path.join(ROOT, 'release');

const skipBuild = process.argv.includes('--skip-build');

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const buf = fs.readFileSync(filePath);
  hash.update(buf);
  return hash.digest('hex').toLowerCase();
}

async function downloadFile(url, destPath) {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`İndirme başarısız (${resp.status}): ${url}`);
  }
  const ab = await resp.arrayBuffer();
  fs.writeFileSync(destPath, Buffer.from(ab));
}

async function ensureVerifiedNodeZip() {
  fs.mkdirSync(CACHE_NODE_DIR, { recursive: true });
  const shasumsPath = path.join(CACHE_NODE_DIR, `SHASUMS256-${NODE_VERSION}.txt`);
  const zipPath = path.join(CACHE_NODE_DIR, NODE_ARCHIVE_NAME);

  if (!fs.existsSync(shasumsPath)) {
    console.log(`[Package] İndiriliyor: ${NODE_DIST_BASE}/SHASUMS256.txt`);
    await downloadFile(`${NODE_DIST_BASE}/SHASUMS256.txt`, shasumsPath);
  }

  const shasumsText = fs.readFileSync(shasumsPath, 'utf8');
  const matchLine = shasumsText
    .split(/\r?\n/)
    .find((line) => line.trim().endsWith(`  ${NODE_ARCHIVE_NAME}`));
  if (!matchLine) {
    throw new Error(`SHASUMS256.txt içinde ${NODE_ARCHIVE_NAME} bulunamadı.`);
  }
  const expectedSha = matchLine.trim().split(/\s+/)[0].toLowerCase();

  if (!fs.existsSync(zipPath)) {
    console.log(`[Package] İndiriliyor: ${NODE_DIST_BASE}/${NODE_ARCHIVE_NAME}`);
    await downloadFile(`${NODE_DIST_BASE}/${NODE_ARCHIVE_NAME}`, zipPath);
  } else {
    console.log(`[Package] Önbellekten kullanılıyor: .cache/node/${NODE_ARCHIVE_NAME}`);
  }

  const actualSha = sha256File(zipPath);
  if (actualSha !== expectedSha) {
    fs.unlinkSync(zipPath);
    throw new Error(
      `SHA-256 doğrulaması BAŞARISIZ! Beklenen: ${expectedSha}, Gerçek: ${actualSha}`
    );
  }

  console.log(`[Package] Node ${NODE_VERSION} SHA-256 doğrulandı: ${actualSha}`);
  return { zipPath, nodeSha256: actualSha };
}

function extractNodeBinary(zipPath, destNodeDir) {
  fs.mkdirSync(destNodeDir, { recursive: true });
  const innerPrefix = `node-${NODE_VERSION}-win-x64`;

  if (process.platform === 'win32') {
    const psScript = `
      Add-Type -AssemblyName System.IO.Compression.FileSystem
      $zip = [System.IO.Compression.ZipFile]::OpenRead('${zipPath.replace(/'/g, "''")}')
      try {
        foreach ($name in @('node.exe', 'LICENSE')) {
          $entry = $zip.GetEntry('${innerPrefix}/' + $name)
          if (-not $entry) { throw "Zip icinde bulunamadi: ${innerPrefix}/$name" }
          $target = Join-Path '${destNodeDir.replace(/'/g, "''")}' $name
          [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $true)
        }
      } finally {
        $zip.Dispose()
      }
    `;
    execFileSync('powershell.exe', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
  } else {
    execFileSync(
      'unzip',
      ['-o', '-j', zipPath, `${innerPrefix}/node.exe`, `${innerPrefix}/LICENSE`, '-d', destNodeDir],
      { stdio: 'inherit' }
    );
  }
}

function createZipArchive(sourceDir, outZipPath) {
  if (fs.existsSync(outZipPath)) fs.unlinkSync(outZipPath);

  if (process.platform === 'win32') {
    const psScript = `
      Add-Type -AssemblyName System.IO.Compression.FileSystem
      [System.IO.Compression.ZipFile]::CreateFromDirectory(
        '${sourceDir.replace(/'/g, "''")}',
        '${outZipPath.replace(/'/g, "''")}',
        [System.IO.Compression.CompressionLevel]::Optimal,
        $false
      )
    `;
    execFileSync('powershell.exe', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
  } else {
    execFileSync('zip', ['-r', '-q', outZipPath, '.'], { cwd: sourceDir, stdio: 'inherit' });
  }
}

function buildStartBat() {
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal EnableExtensions',
    '',
    'set "ROOT=%~dp0"',
    'set "NO_BROWSER=0"',
    'if "%ALOFT_NO_BROWSER%"=="1" set "NO_BROWSER=1"',
    'if /I "%~1"=="--no-browser" set "NO_BROWSER=1"',
    '',
    'set "PID_FILE=%ROOT%.aloft-server.pid"',
    'set "URL_FILE=%ROOT%.aloft-server.url"',
    'if exist "%PID_FILE%" call "%ROOT%Stop-Aloft.bat" >nul 2>nul',
    'if exist "%URL_FILE%" del /f /q "%URL_FILE%" >nul 2>nul',
    '',
    'set "NODE_BIN="',
    'if exist "%ROOT%node\\node.exe" set "NODE_BIN=%ROOT%node\\node.exe"',
    'if not defined NODE_BIN (',
    '  for /f "delims=" %%I in (\'where node 2^>nul\') do (',
    '    if not defined NODE_BIN set "NODE_BIN=%%I"',
    '  )',
    ')',
    '',
    'if defined NODE_BIN goto :start_node',
    '',
    'set "PY_BIN="',
    'for /f "delims=" %%I in (\'where python 2^>nul\') do (',
    '  if not defined PY_BIN set "PY_BIN=%%I"',
    ')',
    'if not defined PY_BIN (',
    '  for /f "delims=" %%I in (\'where py 2^>nul\') do (',
    '    if not defined PY_BIN set "PY_BIN=%%I"',
    '  )',
    ')',
    'if defined PY_BIN goto :start_python',
    '',
    'echo [Aloft] Hata: Calistiracak Node.js veya Python bulunamadi.',
    'echo Lutfen zip arsivini eksiksiz cikardiginizdan emin olun.',
    'if "%NO_BROWSER%"=="0" pause',
    'exit /b 1',
    '',
    ':start_node',
    'start "Aloft Sunucu" /MIN "%NODE_BIN%" "%ROOT%tools\\serve.mjs" --root "%ROOT%app" --port 5199 --pid-file "%PID_FILE%" --url-file "%URL_FILE%"',
    'set /a WAIT_COUNT=0',
    ':wait_url',
    'if exist "%URL_FILE%" goto :got_url',
    'set /a WAIT_COUNT+=1',
    'if %WAIT_COUNT% GEQ 60 (',
    '  echo [Aloft] Hata: Yerel sunucu zamaninda baslamadi.',
    '  if "%NO_BROWSER%"=="0" pause',
    '  exit /b 1',
    ')',
    'powershell -NoProfile -Command "Start-Sleep -Milliseconds 250" >nul 2>nul',
    'goto :wait_url',
    '',
    ':got_url',
    'set /p APP_URL=<"%URL_FILE%"',
    'echo [Aloft] Sunucu hazir: %APP_URL%',
    'goto :open_browser',
    '',
    ':start_python',
    'echo [Aloft] Uyari: Node.js bulunamadi, Python kullaniliyor (ses ileri-geri sarma sinirli olabilir).',
    'set "APP_URL=http://localhost:5199"',
    'start "Aloft Sunucu" /MIN "%PY_BIN%" -m http.server 5199 --bind 127.0.0.1 --directory "%ROOT%app"',
    'powershell -NoProfile -Command "Start-Sleep -Milliseconds 800" >nul 2>nul',
    'echo %APP_URL%>"%URL_FILE%"',
    '',
    ':open_browser',
    'if "%NO_BROWSER%"=="1" exit /b 0',
    'set "BROWSER="',
    'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER if exist "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER if exist "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
    'if not defined BROWSER if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
    '',
    'if defined BROWSER (',
    '  start "" "%BROWSER%" "%APP_URL%"',
    ') else (',
    '  start "" "%APP_URL%"',
    ')',
    'exit /b 0',
    ''
  ];
  return lines.join('\r\n');
}

function buildStopBat() {
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal EnableExtensions',
    '',
    'set "ROOT=%~dp0"',
    'set "PID_FILE=%ROOT%.aloft-server.pid"',
    'set "URL_FILE=%ROOT%.aloft-server.url"',
    '',
    'if exist "%PID_FILE%" (',
    '  set /p SRV_PID=<"%PID_FILE%"',
    '  if defined SRV_PID (',
    '    taskkill /PID %SRV_PID% /T /F >nul 2>nul',
    '  )',
    '  del /f /q "%PID_FILE%" >nul 2>nul',
    ')',
    '',
    'if exist "%URL_FILE%" del /f /q "%URL_FILE%" >nul 2>nul',
    '',
    'powershell -NoProfile -Command "$root = (Resolve-Path -LiteralPath $env:ROOT).Path.TrimEnd(\'\\\'); Get-CimInstance Win32_Process | Where-Object { ($_.CommandLine -like \'*serve.mjs*\' -or $_.CommandLine -like \'*http.server*\') -and $_.CommandLine -like (\'*\' + $root + \'*\') } | ForEach-Object { taskkill /PID $_.ProcessId /T /F 2>$null | Out-Null }" >nul 2>nul',
    '',
    'echo [Aloft] Yerel sunucu kapatildi.',
    'exit /b 0',
    ''
  ];
  return lines.join('\r\n');
}

function buildOkuBeni(version) {
  const lines = [
    `Aloft — Taşınabilir Sürüm (v${version})`,
    '1. Başlatmak için Start-Aloft.bat dosyasına çift tıklayın; tarayıcı açılınca kamera izni verin.',
    '2. Kapatmak için Stop-Aloft.bat dosyasına çift tıklayın.',
    "3. Meta Quest 3 için bu USB paketi DEĞİL, HTTPS yayın linki gerekir (Quest bu PC'deki localhost'a ulaşamaz).",
    '4. Antivirüs/SmartScreen engellerse: zip\'e sağ tık > Özellikler > "Engellemeyi kaldır" seçip yeniden çıkarın.',
    "5. Hâlâ çalışmazsa başka bir klasöre (örn. Masaüstü/Belgeler) çıkarın, BT'den izin isteyin veya yayın linkini kullanın.",
    '6. Ses atfı ve lisanslar için CREDITS.md ile LICENSES.txt dosyalarına bakın.'
  ];
  return `${lines.join('\r\n')}\r\n`;
}

function buildLicensesTxt() {
  return [
    'Aloft — Lisans ve Üçüncü Taraf Atıf Özeti',
    '=========================================',
    '',
    '- Aloft kaynak kodu: PolyForm Noncommercial License 1.0.0 (ticari kullanım yasak; Required Notice: Copyright (c) 2026 ehekim — https://github.com/ehekim/aloft, tam metin: LICENSE)',
    '- Node.js (node/node.exe): MIT (tam metin: node/LICENSE)',
    '- Three.js: MIT',
    '- @mediapipe/tasks-vision (WASM ve hand_landmarker.task): Apache-2.0',
    '- qrcode-generator: MIT',
    '- Arka plan müziği (app/audio/ambient.ogg): CC BY 4.0 (bkz. CREDITS.md)',
    '  1h-002 | Lo-Fi Space Ambient — Forgotten Dawn — https://forgottendawn-main.bandcamp.com — CC BY 4.0 — Değişiklik: yeniden kodlandı (sıkıştırıldı, Ogg Opus ~48 kbps)',
    ''
  ].join('\r\n');
}

function listFilesRelative(dir, baseDir = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFilesRelative(full, baseDir));
    else out.push(path.relative(baseDir, full).replace(/\\/g, '/'));
  }
  return out;
}

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const version = pkg.version || '1.0.0';

  if (!skipBuild) {
    console.log('[Package] Üretim derlemesi çalıştırılıyor...');
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const res = spawnSync(npmBin, ['run', 'build'], {
      cwd: ROOT,
      stdio: 'inherit',
      shell: process.platform === 'win32'
    });
    if (res.status !== 0) {
      throw new Error(`npm run build başarısız (exit=${res.status})`);
    }
  }

  const distDir = path.join(ROOT, 'dist');
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('dist/index.html bulunamadı.');
  }

  const { zipPath: nodeZipPath, nodeSha256 } = await ensureVerifiedNodeZip();

  const stageDir = path.join(ROOT, '.cache', `stage-v${version}`);
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  // 1) app/ (dist)
  fs.cpSync(distDir, path.join(stageDir, 'app'), { recursive: true });

  // 2) tools/serve.mjs
  fs.mkdirSync(path.join(stageDir, 'tools'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'tools', 'serve.mjs'), path.join(stageDir, 'tools', 'serve.mjs'));

  // 3) node/node.exe + node/LICENSE
  extractNodeBinary(nodeZipPath, path.join(stageDir, 'node'));

  // 4) Start/Stop betikleri ve belgeler
  fs.writeFileSync(path.join(stageDir, 'Start-Aloft.bat'), buildStartBat(), 'utf8');
  fs.writeFileSync(path.join(stageDir, 'Stop-Aloft.bat'), buildStopBat(), 'utf8');
  fs.writeFileSync(path.join(stageDir, 'OKU-BENI.txt'), buildOkuBeni(version), 'utf8');
  fs.copyFileSync(path.join(ROOT, 'public', 'audio', 'CREDITS.md'), path.join(stageDir, 'CREDITS.md'));
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(stageDir, 'LICENSE'));
  fs.writeFileSync(path.join(stageDir, 'LICENSES.txt'), buildLicensesTxt(), 'utf8');
  fs.writeFileSync(
    path.join(stageDir, 'VERSION.txt'),
    [
      `Aloft: v${version}`,
      `Paket Tarihi: ${new Date().toISOString()}`,
      `Node.js LTS: ${NODE_VERSION} (win-x64)`,
      `Node Zip SHA-256: ${nodeSha256}`,
      ''
    ].join('\r\n'),
    'utf8'
  );

  // 5) Zip ve .sha256
  fs.mkdirSync(RELEASE_DIR, { recursive: true });
  const zipName = `Aloft-portable-v${version}.zip`;
  const outZip = path.join(RELEASE_DIR, zipName);
  const outSha = path.join(RELEASE_DIR, `${zipName}.sha256`);

  console.log(`[Package] Zip oluşturuluyor: release/${zipName}`);
  createZipArchive(stageDir, outZip);

  const zipSha = sha256File(outZip);
  const zipSizeBytes = fs.statSync(outZip).size;
  fs.writeFileSync(outSha, `${zipSha}  ${zipName}\n`, 'utf8');

  const stagedFiles = listFilesRelative(stageDir).sort();
  fs.rmSync(stageDir, { recursive: true, force: true });

  console.log('PORTABLE_PACKAGE_READY', {
    version,
    zipPath: `release/${zipName}`,
    shaPath: `release/${zipName}.sha256`,
    zipSizeMB: Number((zipSizeBytes / (1024 * 1024)).toFixed(2)),
    zipSizeBytes,
    zipSha256: zipSha,
    nodeVersion: NODE_VERSION,
    nodeArchiveSha256: nodeSha256,
    fileCount: stagedFiles.length,
    files: stagedFiles
  });
}

main().catch((err) => {
  console.error('PACKAGE_FAILED', err);
  process.exit(1);
});
