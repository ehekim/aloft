/**
 * Aloft — Çevrimdışı Çalışma Doğrulama Betiği
 *
 * A) Statik tarama: dist/ içinde izinli atıf/XML namespace/ölü Three.js varsayılanı
 *    dışında hiçbir harici http(s):// URL olmadığını doğrular.
 * B) Canlı headless Chrome testi:
 *    - --host-resolver-rules="MAP * ~NOTFOUND , EXCLUDE localhost"
 *    - --use-fake-device-for-media-stream --use-fake-ui-for-media-stream
 *    - Node yerleşik WebSocket üzerinden CDP dinleme:
 *      * localhost/127.0.0.1/data:/blob: dışı ağ isteği = 0
 *      * Başarısız ağ isteği = 0
 *      * Runtime exception / console.error = 0
 *      * Sahte kamera ile El Takibi başlatılıp ilk tespit sonucuna (window.__handTelemetry) ulaşılır.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

const ALLOWED_STATIC_URL_PATTERNS = [
  /https:\/\/forgottendawn-main\.bandcamp\.com/, // CC BY 4.0 düz metin atıf
  /http:\/\/www\.w3\.org\/2000\/svg/, // SVG XML namespace
  /http:\/\/www\.w3\.org\/1999\/xhtml/, // XHTML XML namespace (Three.js)
  /https:\/\/immersiveweb\.dev\//, // VRButton "WEBXR NOT AVAILABLE" düz metin linki
  /https:\/\/cdn\.jsdelivr\.net\/npm\/@webxr-input-profiles\/assets@1\.0\/dist\/profiles/, // Three.js XR*ModelFactory çağrılmayan varsayılan dize
  /https:\/\/www\.gstatic\.com\/mediapipe\/tasks-\{task\}\/1\.5\.0/, // MediaPipe varsayılan şablon (yerel wasmPath ile geçersiz kılınır)
  /https:\/\/odml\.pa\.googleapis\.com\/v1\/log/ // MediaPipe dahili telemetry sabiti (canlı Chrome testi 0 ağ isteği doğrular)
];

function findChrome() {
  const candidates = [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft\\Edge\\Application\\msedge.exe')
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return null;
}

function scanDistStatic() {
  const distDir = path.resolve('dist');
  if (!fs.existsSync(distDir)) {
    throw new Error('dist/ bulunamadı. Önce npm run build çalıştırın.');
  }

  const badUrls = [];
  const allowedHits = [];
  const filesToScan = [path.join(distDir, 'index.html')];
  const assetsDir = path.join(distDir, 'assets');
  if (fs.existsSync(assetsDir)) {
    for (const f of fs.readdirSync(assetsDir)) {
      if (f.endsWith('.js') || f.endsWith('.css')) {
        filesToScan.push(path.join(assetsDir, f));
      }
    }
  }

  for (const filePath of filesToScan) {
    if (!fs.existsSync(filePath)) continue;
    const rel = path.relative(process.cwd(), filePath).replace(/\\/g, '/');
    const txt = fs.readFileSync(filePath, 'utf8');
    const matches = txt.match(/https?:\/\/[^\s"'`<>)]+/g) || [];
    for (const url of matches) {
      if (ALLOWED_STATIC_URL_PATTERNS.some((re) => re.test(url))) {
        allowedHits.push(`${rel}: ${url}`);
      } else {
        badUrls.push(`${rel}: ${url}`);
      }
    }
  }

  if (badUrls.length > 0) {
    throw new Error(`dist/ içinde beklenmeyen harici URL bulundu:\n${badUrls.join('\n')}`);
  }

  return { scannedFiles: filesToScan.length, allowedHitsCount: allowedHits.length };
}

function killTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      execFileSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      process.kill(pid, 'SIGTERM');
    }
  } catch {
    // Zaten kapanmış
  }
}

function waitForServerUrl(proc, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('serve.mjs URL zaman aşımı')), timeoutMs);
    const onData = (chunk) => {
      buf += chunk.toString('utf8');
      const m = buf.match(/ALOFT_URL=(http:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        proc.stdout.off('data', onData);
        resolve(m[1]);
      }
    };
    proc.stdout.on('data', onData);
    proc.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`serve.mjs beklenmedik şekilde kapandı: ${code}`));
    });
  });
}

function waitForDebugPort(proc, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('Chrome DevTools portu zaman aşımı')), timeoutMs);
    const onData = (chunk) => {
      buf += chunk.toString('utf8');
      const m = buf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        clearTimeout(timer);
        proc.stderr.off('data', onData);
        resolve(Number(m[1]));
      }
    };
    proc.stderr.on('data', onData);
    proc.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome erken kapandı: ${code}\n${buf.slice(-500)}`));
    });
  });
}

async function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method) {
      for (const fn of listeners) fn(msg);
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const onEvent = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  };

  return { send, onEvent, close: () => ws.close() };
}

function isLocalOrDataUrl(url) {
  if (!url) return true;
  if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:') || url.startsWith('chrome-extension:')) {
    return true;
  }
  try {
    const u = new URL(url);
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]';
  } catch {
    return false;
  }
}

async function main() {
  // A) Statik tarama
  const staticRes = scanDistStatic();
  console.log('STATIC_DIST_SCAN_PASSED', staticRes);

  // B) Headless Chrome çevrimdışı + sahte kamera testi
  const chromePath = findChrome();
  if (!chromePath) {
    throw new Error('Chrome veya Edge bulunamadı; headless çevrimdışı test çalıştırılamadı.');
  }

  const serveProc = spawn(process.execPath, [path.resolve('tools/serve.mjs'), '--root', path.resolve('dist'), '--port', '5210'], {
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const tempProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'aloft-offline-'));
  let chromeProc = null;
  let cdp = null;

  const externalRequests = [];
  const failedRequests = [];
  const consoleErrors = [];
  const exceptions = [];

  try {
    const appUrl = await waitForServerUrl(serveProc);

    chromeProc = spawn(
      chromePath,
      [
        '--headless=new',
        '--remote-debugging-port=0',
        '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost',
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
        '--no-first-run',
        '--no-default-browser-check',
        `--user-data-dir=${tempProfile}`,
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-gpu-sandbox',
        '--use-gl=angle',
        '--use-angle=swiftshader-webgl',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
        '--mute-audio',
        'about:blank'
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    );

    const dbgPort = await waitForDebugPort(chromeProc);
    const listResp = await fetch(`http://127.0.0.1:${dbgPort}/json/list`);
    const targets = await listResp.json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error('CDP sayfa hedefi bulunamadı.');
    }

    cdp = await createCdpClient(pageTarget.webSocketDebuggerUrl);
    const reqUrls = new Map();
    cdp.onEvent((msg) => {
      if (msg.method === 'Network.requestWillBeSent') {
        const url = msg.params?.request?.url || '';
        reqUrls.set(msg.params.requestId, url);
        if (!isLocalOrDataUrl(url)) {
          externalRequests.push(url);
        }
      } else if (msg.method === 'Network.loadingFailed') {
        const url = reqUrls.get(msg.params.requestId) || msg.params.requestId;
        const canceled = Boolean(msg.params.canceled);
        // Audio streaming Range isteklerinin tarayıcı tarafından yenilenirken iptal edilmesi normaldir
        if (!(canceled && String(url).includes('ambient.ogg'))) {
          failedRequests.push({ url, errorText: msg.params.errorText, canceled });
        }
      } else if (msg.method === 'Network.responseReceived') {
        const status = msg.params?.response?.status || 0;
        const url = msg.params?.response?.url || '';
        if (status >= 400 && !url.endsWith('/favicon.ico')) {
          failedRequests.push({ url, status });
        }
      } else if (msg.method === 'Runtime.exceptionThrown') {
        exceptions.push(msg.params?.exceptionDetails?.text || 'exception');
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(text);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'warning') {
        const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        console.warn('[CHROME WARN]', text);
      }
    });

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');

    await cdp.send('Page.navigate', { url: `${appUrl}/` });

    // Uygulamanın ve canvas'ın açılmasını bekle
    let appReady = false;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 250));
      const res = await cdp.send('Runtime.evaluate', {
        expression: `Boolean(document.querySelector('#app canvas') && document.getElementById('btn-input-mode'))`,
        returnByValue: true
      });
      if (res?.result?.value === true) {
        appReady = true;
        break;
      }
    }
    if (!appReady) {
      throw new Error('Uygulama canvas ve HUD düğmeleri yüklenmedi.');
    }

    // Dersler (Konu) modunda 3B render döngüsünün durduğunu ve Köprü modunda yeniden başladığını kanıtla
    await cdp.send('Runtime.evaluate', {
      expression: `document.getElementById('btn-lessons')?.click()`,
      returnByValue: true
    });
    let lessonsOpened = false;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const res = await cdp.send('Runtime.evaluate', {
        expression: `Boolean(document.querySelector('.lessons-root:not([hidden])') && window.__aloftLoopState?.running === false)`,
        returnByValue: true
      });
      if (res?.result?.value === true) {
        lessonsOpened = true;
        break;
      }
    }
    if (!lessonsOpened) {
      throw new Error('Dersler Konu modunda açılmadı veya 3B render döngüsü durmadı.');
    }
    const loopSnap1 = (
      await cdp.send('Runtime.evaluate', {
        expression: `window.__aloftLoopState`,
        returnByValue: true
      })
    )?.result?.value;
    await new Promise((r) => setTimeout(r, 450));
    const loopSnap2 = (
      await cdp.send('Runtime.evaluate', {
        expression: `window.__aloftLoopState`,
        returnByValue: true
      })
    )?.result?.value;
    if (loopSnap2?.running !== false || loopSnap2?.frameCount !== loopSnap1?.frameCount) {
      throw new Error(
        `Konu modunda 3B döngü askıya alınmadı: before=${JSON.stringify(loopSnap1)} after=${JSON.stringify(loopSnap2)}`
      );
    }
    // Kartta göster -> döngü yeniden başlamalı
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('.lsn-btn-bridge')?.click()`,
      returnByValue: true
    });
    await new Promise((r) => setTimeout(r, 350));
    const loopBridge = (
      await cdp.send('Runtime.evaluate', {
        expression: `window.__aloftLoopState`,
        returnByValue: true
      })
    )?.result?.value;
    if (loopBridge?.running !== true || !(loopBridge?.frameCount > loopSnap2.frameCount)) {
      throw new Error(
        `Kartta Bul modunda 3B döngü yeniden başlamadı: ${JSON.stringify(loopBridge)}`
      );
    }
    // Dersleri kapat
    await cdp.send('Runtime.evaluate', {
      expression: `Array.from(document.querySelectorAll('.lessons-topbar-actions .lsn-btn')).find(b => b.textContent.includes('Sahneye'))?.click()`,
      returnByValue: true
    });
    await new Promise((r) => setTimeout(r, 200));

    // Sahte kamera ile El Takibi modunu başlat (MediaPipe WASM + model + ilk tespit)
    await cdp.send('Runtime.evaluate', {
      expression: `document.getElementById('btn-input-mode').click()`,
      returnByValue: true
    });

    let telemetry = null;
    let handStarted = false;
    let lastState = null;
    for (let i = 0; i < 120; i++) {
      await new Promise((r) => setTimeout(r, 250));
      const res = await cdp.send('Runtime.evaluate', {
        expression: `({
          btnText: document.getElementById('btn-input-mode')?.textContent || '',
          telemetry: window.__handTelemetry || null,
          toast: document.getElementById('toast')?.textContent || ''
        })`,
        returnByValue: true
      });
      const val = res?.result?.value;
      lastState = val;
      if (val?.btnText?.includes('Fare')) handStarted = true;
      if (val?.telemetry && (val.telemetry.camFps > 0 || val.telemetry.detectMs >= 0)) {
        telemetry = val.telemetry;
        break;
      }
    }

    if (externalRequests.length > 0) {
      throw new Error(`Dış ağ isteği tespit edildi: ${externalRequests.join(', ')}`);
    }
    if (failedRequests.length > 0) {
      throw new Error(`Başarısız ağ isteği tespit edildi: ${JSON.stringify(failedRequests)}`);
    }
    if (exceptions.length > 0) {
      throw new Error(`Runtime exception tespit edildi: ${exceptions.join(' | ')}`);
    }
    if (consoleErrors.length > 0) {
      throw new Error(`Konsol hatası tespit edildi: ${consoleErrors.join(' | ')}`);
    }
    if (!handStarted || !telemetry) {
      throw new Error(
        `El takibi sahte kamerayla ilk sonuca ulaşamadı (handStarted=${handStarted}, lastState=${JSON.stringify(lastState)})`
      );
    }

    console.log('OFFLINE_CHROME_VERIFIED', {
      appUrl,
      externalRequests: externalRequests.length,
      failedRequests: failedRequests.length,
      runtimeExceptions: exceptions.length,
      consoleErrors: consoleErrors.length,
      lessonsLoopCheck: {
        konuRunning: loopSnap2.running,
        konuFramesBefore: loopSnap1.frameCount,
        konuFramesAfter: loopSnap2.frameCount,
        bridgeRunning: loopBridge.running,
        bridgeFramesAfter: loopBridge.frameCount
      },
      handTracking: telemetry
    });
  } finally {
    cdp?.close?.();
    if (chromeProc?.pid) killTree(chromeProc.pid);
    if (serveProc?.pid) killTree(serveProc.pid);
    await new Promise((r) => setTimeout(r, 400));
    try {
      fs.rmSync(tempProfile, { recursive: true, force: true });
    } catch {
      // Kilitli geçici dosya varsa geç
    }
  }
}

main().catch((err) => {
  console.error('OFFLINE_VERIFY_FAILED', err);
  process.exit(1);
});
