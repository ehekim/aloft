/**
 * Aloft — Taşınabilir Paket Uçtan Uca Kanıt Testi
 *
 * 1) release/Aloft-portable-v<sürüm>.zip dosyasını boşluk ve Türkçe karakter içeren
 *    geçici bir klasöre açar ("Okul Testi ğüş").
 * 2) PATH içinden node dizinlerini tamamen çıkarıp Start-Aloft.bat --no-browser çalıştırır.
 * 3) Doğrular:
 *    - GET / -> 200
 *    - GET /mediapipe/wasm/vision_wasm_internal.wasm -> 200, application/wasm
 *    - GET /vendor/webxr-input-profiles/generic-trigger/left.glb -> 200, model/gltf-binary
 *    - GET /audio/ambient.ogg (Range: bytes=0-1023) -> 206 Partial Content (dosya varsa)
 *    - GET /../tools/serve.mjs -> 403/404 (yol dışına çıkma engeli)
 * 4) Stop-Aloft.bat çalıştırır ve portun kapandığını doğrular.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

function rawGet(urlStr, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname,
        method: 'GET',
        headers
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            bytes: Buffer.concat(chunks).length
          });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    socket.setTimeout(500);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

function buildPathWithoutNode() {
  const winDir = process.env.SystemRoot || 'C:\\Windows';
  return [
    path.join(winDir, 'System32'),
    winDir,
    path.join(winDir, 'System32', 'Wbem'),
    path.join(winDir, 'System32', 'WindowsPowerShell', 'v1.0')
  ].join(';');
}

async function main() {
  if (process.platform !== 'win32') {
    console.log('PORTABLE_TEST_SKIPPED: Yalnızca Windows ortamında .bat testi çalıştırılır.');
    return;
  }

  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
  const zipPath = path.resolve('release', `Aloft-portable-v${pkg.version}.zip`);
  assert.equal(fs.existsSync(zipPath), true, `Paket zip bulunamadı: ${zipPath}`);

  const testRoot = path.join(os.tmpdir(), 'Okul Testi ğüş');
  fs.rmSync(testRoot, { recursive: true, force: true });
  fs.mkdirSync(testRoot, { recursive: true });

  const cleanEnv = {
    ...process.env,
    PATH: buildPathWithoutNode(),
    ALOFT_NO_BROWSER: '1'
  };

  let srvPort = null;

  try {
    // 1) Zip'i boşluk ve Türkçe karakterli klasöre aç
    const psExtract = `
      Add-Type -AssemblyName System.IO.Compression.FileSystem
      [System.IO.Compression.ZipFile]::ExtractToDirectory('${zipPath.replace(/'/g, "''")}', '${testRoot.replace(/'/g, "''")}')
    `;
    execFileSync('powershell.exe', ['-NoProfile', '-Command', psExtract], { stdio: 'inherit' });

    // PATH içinde node olmadığını doğrula
    const whereNode = spawnSync('cmd.exe', ['/c', 'where node'], { env: cleanEnv, encoding: 'utf8' });
    assert.notEqual(whereNode.status, 0, 'Test ortamında PATH içinde node olmamalı');

    // 2) Start-Aloft.bat --no-browser çalıştır
    const startRes = spawnSync('cmd.exe', ['/c', 'Start-Aloft.bat', '--no-browser'], {
      cwd: testRoot,
      env: cleanEnv,
      encoding: 'utf8',
      timeout: 30000
    });
    assert.equal(
      startRes.status,
      0,
      `Start-Aloft.bat başarısız (exit=${startRes.status}): ${startRes.stdout}\n${startRes.stderr}`
    );

    const urlFile = path.join(testRoot, '.aloft-server.url');
    const pidFile = path.join(testRoot, '.aloft-server.pid');
    assert.equal(fs.existsSync(urlFile), true, '.aloft-server.url oluşmalı');
    assert.equal(fs.existsSync(pidFile), true, '.aloft-server.pid oluşmalı');

    const appUrl = fs.readFileSync(urlFile, 'utf8').trim();
    const u = new URL(appUrl);
    srvPort = Number(u.port);

    // 3) Uç nokta kontrolleri
    const rootResp = await rawGet(`${appUrl}/`);
    assert.equal(rootResp.status, 200, 'GET / 200 dönmeli');

    const wasmResp = await rawGet(`${appUrl}/mediapipe/wasm/vision_wasm_internal.wasm`);
    assert.equal(wasmResp.status, 200, 'WASM 200 dönmeli');
    assert.equal(wasmResp.headers['content-type'], 'application/wasm', 'WASM MIME application/wasm olmalı');

    const glbResp = await rawGet(`${appUrl}/vendor/webxr-input-profiles/generic-trigger/left.glb`);
    assert.equal(glbResp.status, 200, 'GLB 200 dönmeli');
    assert.equal(glbResp.headers['content-type'], 'model/gltf-binary', 'GLB MIME model/gltf-binary olmalı');

    const travResp = await rawGet(`${appUrl}/../tools/serve.mjs`);
    assert.ok(travResp.status === 403 || travResp.status === 404, `Path traversal engellenmeli (status=${travResp.status})`);

    let oggRangeStatus = 'skipped (not bundled)';
    const oggFile = path.join(testRoot, 'app', 'audio', 'ambient.ogg');
    if (fs.existsSync(oggFile)) {
      const oggResp = await rawGet(`${appUrl}/audio/ambient.ogg`, { Range: 'bytes=0-1023' });
      assert.equal(oggResp.status, 206, 'ambient.ogg Range 206 dönmeli');
      assert.ok(String(oggResp.headers['content-range']).startsWith('bytes 0-1023/'), 'Content-Range doğru olmalı');
      oggRangeStatus = `HTTP ${oggResp.status} (${oggResp.headers['content-range']})`;
    }

    // 4) Stop-Aloft.bat çalıştır ve portun kapandığını doğrula
    const stopRes = spawnSync('cmd.exe', ['/c', 'Stop-Aloft.bat'], {
      cwd: testRoot,
      env: cleanEnv,
      encoding: 'utf8',
      timeout: 15000
    });
    assert.equal(stopRes.status, 0, `Stop-Aloft.bat başarısız: ${stopRes.stderr}`);

    await new Promise((r) => setTimeout(r, 600));
    const stillOpen = await isPortOpen(srvPort);
    assert.equal(stillOpen, false, `Stop-Aloft.bat sonrası port ${srvPort} kapalı olmalı`);

    console.log('PORTABLE_TEST_PASSED', {
      testDir: testRoot,
      appUrl,
      nodeInPath: false,
      rootStatus: rootResp.status,
      wasmMime: wasmResp.headers['content-type'],
      glbMime: glbResp.headers['content-type'],
      traversalStatus: travResp.status,
      oggRangeStatus,
      portClosedAfterStop: !stillOpen
    });
  } finally {
    if (srvPort) {
      try {
        spawnSync('cmd.exe', ['/c', 'Stop-Aloft.bat'], {
          cwd: testRoot,
          env: cleanEnv,
          stdio: 'ignore'
        });
      } catch {
        // yok say
      }
    }
    await new Promise((r) => setTimeout(r, 300));
    try {
      fs.rmSync(testRoot, { recursive: true, force: true });
    } catch {
      // Kilitli geçici dosya varsa geç
    }
  }
}

main().catch((err) => {
  console.error('PORTABLE_TEST_FAILED', err);
  process.exit(1);
});
