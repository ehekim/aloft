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
 *      * Dersler Aloft Gerçekliği (canlı 3B döngü, soyut -> örnekleme -> soyut -> tam kart) doğrulanır.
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
  /https:\/\/ehekim\.github\.io\/aloft\/icons\/og-image\.png/ // OpenGraph / Twitter meta paylaşım görseli (tarayıcı çalışma zamanında yüklemez)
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

  // Lazy ders ve yol chunk'larının ayrıldığını doğrula
  const assetFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];
  const lessonChunks = [];
  for (let i = 0; i < 4; i++) {
    const found = assetFiles.find((f) => f.startsWith(`lesson-${i}-`) && f.endsWith('.js'));
    if (!found) {
      throw new Error(`Eksik lazy ders chunk'ı: lesson-${i}-*.js`);
    }
    lessonChunks.push(found);
  }
  for (let i = 1; i <= 5; i++) {
    const found = assetFiles.find((f) => f.startsWith(`lesson-e${i}-`) && f.endsWith('.js'));
    if (!found) {
      throw new Error(`Eksik lazy Temel Elektrik ders chunk'ı: lesson-e${i}-*.js`);
    }
    lessonChunks.push(found);
  }
  for (let i = 1; i <= 6; i++) {
    const found = assetFiles.find((f) => f.startsWith(`lesson-el-${i}-`) && f.endsWith('.js'));
    if (!found) {
      throw new Error(`Eksik lazy Elektronik ders chunk'ı: lesson-el-${i}-*.js`);
    }
    lessonChunks.push(found);
  }
  for (const prefix of ['lessons-calc-', 'track-temel-elektrik-', 'track-elektronik-']) {
    const found = assetFiles.find((f) => f.startsWith(prefix) && f.endsWith('.js'));
    if (!found) {
      throw new Error(`Eksik lazy track chunk'ı: ${prefix}*.js`);
    }
    lessonChunks.push(found);
  }
  const indexChunk = assetFiles.find((f) => f.startsWith('index-') && f.endsWith('.js'));
  if (!indexChunk) throw new Error('index-*.js chunk bulunamadı');
  const indexSizeKB = fs.statSync(path.join(assetsDir, indexChunk)).size / 1024;
  if (indexSizeKB > 136) {
    throw new Error(`Ana index chunk büyüdü: ${indexSizeKB.toFixed(2)} kB (> 136 kB)`);
  }

  return {
    scannedFiles: filesToScan.length,
    allowedHitsCount: allowedHits.length,
    indexSizeKB: Number(indexSizeKB.toFixed(2)),
    lessonChunks
  };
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
        const d = msg.params?.exceptionDetails;
        exceptions.push(d?.exception?.description || d?.text || 'exception');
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
        expression: `Boolean(document.querySelector('#app canvas') && document.getElementById('btn-explode') && window.__aloftDeviceState?.deviceId)`,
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

    // Dersler: iki yollu hub -> Temel Elektrik E1 -> E2 örnekleme -> Elektronik (Yakında kilitli + ders-0)
    await cdp.send('Runtime.evaluate', {
      expression: `document.getElementById('btn-lessons')?.click()`,
      returnByValue: true
    });
    let hubOpened = false;
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const res = await cdp.send('Runtime.evaluate', {
        expression: `Boolean(
          document.querySelector('.lessons-root:not([hidden])') &&
          window.__aloftLessonState?.open === true &&
          window.__aloftLessonState?.view === 'hub' &&
          document.querySelectorAll('.lsn-track-card').length === 2
        )`,
        returnByValue: true
      });
      if (res?.result?.value === true) {
        hubOpened = true;
        break;
      }
    }
    if (!hubOpened) {
      throw new Error(
        `Dersler iki yollu hub görünümünde açılmadı. exceptions=${JSON.stringify(exceptions)} consoleErrors=${JSON.stringify(consoleErrors)} failedRequests=${JSON.stringify(failedRequests)}`
      );
    }

    // Temel Elektrik -> E1 aç
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('.lsn-track-card[data-track-id="temel-elektrik"]')?.click()`,
      returnByValue: true
    });
    await new Promise((r) => setTimeout(r, 140));
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('.lsn-lesson-card[data-lesson-id="e1"]')?.click()`,
      returnByValue: true
    });
    let e1Opened = false;
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const res = await cdp.send('Runtime.evaluate', {
        expression: `Boolean(window.__aloftLessonState?.view === 'lesson' && window.__aloftLessonState?.stepId === 'e1-s-1')`,
        returnByValue: true
      });
      if (res?.result?.value === true) {
        e1Opened = true;
        break;
      }
    }
    if (!e1Opened) throw new Error('Temel Elektrik E1 yüklenmedi.');

    const loopSnap1 = (
      await cdp.send('Runtime.evaluate', {
        expression: `window.__aloftLoopState`,
        returnByValue: true
      })
    )?.result?.value;
    const abstractState = (
      await cdp.send('Runtime.evaluate', {
        expression: `window.__aloftLessonState`,
        returnByValue: true
      })
    )?.result?.value;
    if (
      abstractState?.esp32Visible !== false ||
      abstractState?.stage3DActive !== true ||
      abstractState?.sampleActive !== false
    ) {
      throw new Error(`Soyut adımda sahne durumu hatalı: ${JSON.stringify(abstractState)}`);
    }

    await new Promise((r) => setTimeout(r, 380));
    const loopSnap2 = (
      await cdp.send('Runtime.evaluate', {
        expression: `window.__aloftLoopState`,
        returnByValue: true
      })
    )?.result?.value;
    if (loopSnap2?.running !== true || !(loopSnap2?.frameCount > loopSnap1?.frameCount)) {
      throw new Error(
        `Dersler sırasında canlı 3B döngü çalışmıyor: before=${JSON.stringify(loopSnap1)} after=${JSON.stringify(loopSnap2)}`
      );
    }

    // E2 sekmesine geç ve temsili passive_smd örnekleme adımına ilerle
    await cdp.send('Runtime.evaluate', {
      expression: `Array.from(document.querySelectorAll('.lsn-tab')).find(b => b.textContent.trim() === 'E2')?.click()`,
      returnByValue: true
    });
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 80));
      const ok = (
        await cdp.send('Runtime.evaluate', {
          expression: `window.__aloftLessonState?.lessonId === 'e2' && window.__aloftLessonState?.stepId === 'e2-s-1'`,
          returnByValue: true
        })
      )?.result?.value;
      if (ok) break;
    }
    for (let s = 0; s < 5; s++) {
      await cdp.send('Runtime.evaluate', {
        expression: `document.querySelector('.lessons-footer .lsn-btn-primary')?.click()`,
        returnByValue: true
      });
      await new Promise((r) => setTimeout(r, 120));
    }
    const sampleState = (
      await cdp.send('Runtime.evaluate', {
        expression: `window.__aloftLessonState`,
        returnByValue: true
      })
    )?.result?.value;
    if (
      sampleState?.blok !== 'kisa_ornekleme' ||
      sampleState?.sampleActive !== true ||
      sampleState?.esp32Visible !== true ||
      sampleState?.stage3DActive !== false ||
      sampleState?.sampledPartIds?.[0] !== 'passive_smd'
    ) {
      throw new Error(`E2 örnekleme adımında passive_smd sahneye gelmedi: ${JSON.stringify(sampleState)}`);
    }

    // Soyut grafiğe geri dön düğmesi
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('.lsn-btn-sample')?.click()`,
      returnByValue: true
    });
    await new Promise((r) => setTimeout(r, 120));
    const backAbstractState = (
      await cdp.send('Runtime.evaluate', {
        expression: `window.__aloftLessonState`,
        returnByValue: true
      })
    )?.result?.value;
    if (
      backAbstractState?.sampleActive !== false ||
      backAbstractState?.esp32Visible !== false ||
      backAbstractState?.stage3DActive !== true
    ) {
      throw new Error(`Örneklemeden soyut grafiğe dönülemedi: ${JSON.stringify(backAbstractState)}`);
    }

    // Yola dön -> Tüm yollar -> Elektronik (Yakında modül tıklanamaz olmalı) -> ders-0 d0-s-1
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('.lsn-btn-nav')?.click()`,
      returnByValue: true
    });
    await new Promise((r) => setTimeout(r, 100));
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('.lsn-btn-nav')?.click()`,
      returnByValue: true
    });
    await new Promise((r) => setTimeout(r, 100));
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('.lsn-track-card[data-track-id="elektronik"]')?.click()`,
      returnByValue: true
    });
    await new Promise((r) => setTimeout(r, 140));
    const upcomingCount = (
      await cdp.send('Runtime.evaluate', {
        expression: `document.querySelectorAll('.lsn-module-card.is-upcoming[aria-disabled="true"]').length`,
        returnByValue: true
      })
    )?.result?.value;
    if (upcomingCount !== 5) {
      throw new Error(`Elektronik yolunda 5 tıklanamaz Yakında kartı bekleniyordu, bulundu: ${upcomingCount}`);
    }

    // Elektronik -> Sensörler (el-5) -> ADC1 bağlantı şeması (ESP32 3B kapalı) -> hesap sorusu -> Tamamlandı
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('.lsn-lesson-card[data-lesson-id="el-5"]')?.click()`,
      returnByValue: true
    });
    let el5Opened = false;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 80));
      const ok = (
        await cdp.send('Runtime.evaluate', {
          expression: `window.__aloftLessonState?.lessonId === 'el-5' && window.__aloftLessonState?.stepId === 'el5-s-1'`,
          returnByValue: true
        })
      )?.result?.value;
      if (ok) {
        el5Opened = true;
        break;
      }
    }
    if (!el5Opened) throw new Error('Elektronik yolundan Sensörler (el-5) açılamadı.');

    // Bağlantı şeması adımına (index 8: el5-b-1) ve kontrol adımına (index 9: el5-k-1) ilerle
    for (let s = 0; s < 8; s++) {
      await cdp.send('Runtime.evaluate', {
        expression: `document.querySelector('.lessons-footer .lsn-btn-primary')?.click()`,
        returnByValue: true
      });
      await new Promise((r) => setTimeout(r, 60));
    }
    const wiringState = (
      await cdp.send('Runtime.evaluate', {
        expression: `window.__aloftLessonState`,
        returnByValue: true
      })
    )?.result?.value;
    if (wiringState?.blok !== 'baglanti_semasi' || wiringState?.esp32Visible !== false) {
      throw new Error(`Sensörler bağlantı şeması adımında ESP32 kapalı olmalı: ${JSON.stringify(wiringState)}`);
    }

    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('.lessons-footer .lsn-btn-primary')?.click()`,
      returnByValue: true
    });
    await new Promise((r) => setTimeout(r, 140));

    // el-5 hesaplama sorusunu (el5-k-1, Soru 1: el5_adc_lsb) gerçek girişle doğrula
    const calcResult = (
      await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const txt = document.querySelector('.lsn-widget .lsn-prose')?.textContent || '';
          const vRef = txt.includes('5 V') ? 5 : 3.3;
          const bits = txt.includes('10-bit') ? 10 : 12;
          const lsbMv = (vRef / Math.pow(2, bits)) * 1000;
          const inp = document.querySelector('.lsn-calc-input');
          const btn = document.querySelector('.lsn-calc-input-row .lsn-btn-primary');
          if (!inp || !btn) return { ok: false, reason: 'missing_dom' };
          inp.value = lsbMv.toFixed(3) + ' mV';
          btn.click();
          const fb = document.querySelector('.lsn-calc-feedback');
          return {
            ok: Boolean(fb && fb.classList.contains('is-ok')),
            entered: inp.value,
            feedback: fb?.textContent || ''
          };
        })()`,
        returnByValue: true
      })
    )?.result?.value;
    if (!calcResult?.ok) {
      throw new Error(`Sensörler hesap sorusu doğrulanamadı: ${JSON.stringify(calcResult)}`);
    }

    // Yola dön -> Sensörler kartında "Tamamlandı" rozeti görünmeli
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('.lsn-btn-nav')?.click()`,
      returnByValue: true
    });
    await new Promise((r) => setTimeout(r, 140));
    const el5DoneBadge = (
      await cdp.send('Runtime.evaluate', {
        expression: `Boolean(document.querySelector('.lsn-lesson-card[data-lesson-id="el-5"] .lsn-pill.is-done'))`,
        returnByValue: true
      })
    )?.result?.value;
    if (!el5DoneBadge) {
      throw new Error('Sensörler (el-5) tamamlandı rozeti görünmedi.');
    }

    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('.lsn-lesson-card[data-lesson-id="ders-0"]')?.click()`,
      returnByValue: true
    });
    let d0Opened = false;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 80));
      const ok = (
        await cdp.send('Runtime.evaluate', {
          expression: `window.__aloftLessonState?.lessonId === 'ders-0' && window.__aloftLessonState?.stepId === 'd0-s-1'`,
          returnByValue: true
        })
      )?.result?.value;
      if (ok) {
        d0Opened = true;
        break;
      }
    }
    if (!d0Opened) throw new Error('Elektronik yolundan ders-0 açılamadı.');

    // Dersleri kapat -> tam kart geri yüklenmeli
    await cdp.send('Runtime.evaluate', {
      expression: `Array.from(document.querySelectorAll('.lessons-topbar-actions .lsn-btn')).find(b => b.textContent.includes('Sahneye'))?.click()`,
      returnByValue: true
    });
    await new Promise((r) => setTimeout(r, 200));
    const closedState = (
      await cdp.send('Runtime.evaluate', {
        expression: `window.__aloftLessonState`,
        returnByValue: true
      })
    )?.result?.value;
    if (closedState?.open !== false || closedState?.esp32Visible !== true) {
      throw new Error(`Dersler kapanınca tam kart geri yüklenmedi: ${JSON.stringify(closedState)}`);
    }

    // Cihaz değiştirme (uygulama içi seçici ile canlı switchDevice + dispose) + Nasıl Çalışır paneli çevrimdışı doğrulaması
    const verifiedDevices = [];
    for (const devId of ['rc-car', 'robot', 'car-remote']) {
      await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          document.getElementById('btn-device-picker')?.click();
          document.querySelector('.device-card-btn[data-device-id="${devId}"]')?.click();
        })()`,
        returnByValue: true
      });
      let loaded = false;
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 120));
        const ok = (
          await cdp.send('Runtime.evaluate', {
            expression: `window.__aloftDeviceState?.deviceId === ${JSON.stringify(devId)}`,
            returnByValue: true
          })
        )?.result?.value;
        if (ok) {
          loaded = true;
          break;
        }
      }
      if (!loaded) throw new Error(`Çevrimdışı cihaz yüklenemedi: ${devId}`);
      await cdp.send('Runtime.evaluate', {
        expression: `document.getElementById('btn-how-it-works')?.click()`,
        returnByValue: true
      });
      let panelOpen = false;
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 100));
        const ok = (
          await cdp.send('Runtime.evaluate', {
            expression: `Boolean(document.querySelector('.how-panel:not([hidden])'))`,
            returnByValue: true
          })
        )?.result?.value;
        if (ok) {
          panelOpen = true;
          break;
        }
      }
      if (!panelOpen) {
        throw new Error(
          `Nasıl Çalışır paneli açılamadı: ${devId} exceptions=${JSON.stringify(exceptions)}`
        );
      }
      await cdp.send('Runtime.evaluate', {
        expression: `document.querySelector('.how-head button')?.click()`,
        returnByValue: true
      });
      await new Promise((r) => setTimeout(r, 150));
      const panelClosed = (
        await cdp.send('Runtime.evaluate', {
          expression: `Boolean(!document.querySelector('.how-panel:not([hidden])'))`,
          returnByValue: true
        })
      )?.result?.value;
      if (!panelClosed) throw new Error(`Nasıl Çalışır paneli kapanmadı: ${devId}`);
      verifiedDevices.push(devId);
    }

    // Temiz kapanış için ESP32'ye geri dön
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        document.getElementById('btn-device-picker')?.click();
        document.querySelector('.device-card-btn[data-device-id="esp32"]')?.click();
      })()`,
      returnByValue: true
    });
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const ok = (
        await cdp.send('Runtime.evaluate', {
          expression: `window.__aloftDeviceState?.deviceId === 'esp32'`,
          returnByValue: true
        })
      )?.result?.value;
      if (ok) break;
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

    console.log('OFFLINE_CHROME_VERIFIED', {
      appUrl,
      verifiedDevices,
      externalRequests: externalRequests.length,
      failedRequests: failedRequests.length,
      runtimeExceptions: exceptions.length,
      consoleErrors: consoleErrors.length,
      lessonsRealityCheck: {
        loopRunning: loopSnap2.running,
        framesBefore: loopSnap1.frameCount,
        framesAfter: loopSnap2.frameCount,
        abstractStage3D: abstractState.stage3DActive,
        sampleStepId: sampleState.stepId,
        sampledPartIds: sampleState.sampledPartIds,
        backToAbstract: backAbstractState.stage3DActive,
        restoredOnClose: closedState.esp32Visible
      }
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
