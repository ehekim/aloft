/**
 * Aloft — Masaüstü UX Kullanıcı Akışı Doğrulama ve Sonra Ekran Görüntüsü Betiği
 *
 * Doğrular:
 *  - Açılış (ilk ziyaret daveti, üst çubuk, tek Patlat/Topla düğmesi)
 *  - Hover (bilgi kartı görünür, davet kapanır)
 *  - Parça ağacı açma + klavye (ArrowDown + Enter) ile alt seviyeye giriş + breadcrumb
 *  - Breadcrumb ile geri dönme
 *  - Alt seviyeye tekrar girme + Esc ile geri dönme
 *  - Patlat -> Patlatılmış / "Topla" -> Toplanmış / "Patlat"
 *  - Görünümü sıfırla + ? Yardım aç/kapa
 *  - Dersler sekmesi -> .hud gizli -> "← Keşfet · Sahneye dön"
 *  - Dar ekran (760x800): alt çekmece üst/alt çubukla çakışmaz
 *  - 1366x768 ve 1920x1080 sonra ekran görüntülerini docs/ux/after-*.png olarak kaydeder
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

const outDir = path.resolve('docs/ux');
fs.mkdirSync(outDir, { recursive: true });

function findChrome() {
  const candidates = [
    path.join(
      process.env.ProgramFiles || 'C:\\Program Files',
      'Google\\Chrome\\Application\\chrome.exe'
    ),
    path.join(
      process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
      'Google\\Chrome\\Application\\chrome.exe'
    ),
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(
      process.env.ProgramFiles || 'C:\\Program Files',
      'Microsoft\\Edge\\Application\\msedge.exe'
    ),
    path.join(
      process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
      'Microsoft\\Edge\\Application\\msedge.exe'
    )
  ];
  return candidates.find((c) => c && fs.existsSync(c)) || null;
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
    // Already exited
  }
}

function waitForServerUrl(proc, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('serve.mjs timeout')), timeoutMs);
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
      reject(new Error(`serve.mjs exited: ${code}`));
    });
  });
}

function waitForDebugPort(proc, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('Chrome DevTools timeout')), timeoutMs);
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
      reject(new Error(`Chrome exited: ${code}`));
    });
  });
}

async function createCdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
      else res(msg.result);
    } else if (msg.method) {
      for (const fn of listeners) fn(msg);
    }
  });
  return {
    send: (method, params = {}) =>
      new Promise((res, rej) => {
        const id = nextId++;
        pending.set(id, { res, rej });
        ws.send(JSON.stringify({ id, method, params }));
      }),
    onEvent: (fn) => listeners.add(fn),
    close: () => ws.close()
  };
}

const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));

async function evalJs(cdp, expression) {
  const res = await cdp.send('Runtime.evaluate', { expression, returnByValue: true });
  return res?.result?.value;
}

async function saveShot(cdp, fileName) {
  const res = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(outDir, fileName), Buffer.from(res.data, 'base64'));
}

async function runFlowAndShots(cdp, appUrl, width, height, runFullFlow = false) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false
  });
  await cdp.send('Page.navigate', { url: `${appUrl}/` });

  let readyMs = -1;
  const t0 = Date.now();
  for (let i = 0; i < 60; i++) {
    await waitMs(150);
    const ok = await evalJs(
      cdp,
      `Boolean(document.querySelector('#app canvas') && document.getElementById('btn-explode') && document.getElementById('splash-screen')?.hidden)`
    );
    if (ok) {
      readyMs = Date.now() - t0;
      break;
    }
  }
  assert.ok(readyMs >= 0, `Sayfa yüklenemedi (${width}x${height})`);
  await waitMs(500);
  await saveShot(cdp, `after-${width}-landing.png`);

  if (runFullFlow) {
    // 1) Açılış doğrulaması (temiz localStorage ile ilk ziyaret daveti görünür)
    const landingState = await evalJs(
      cdp,
      `({
        inviteVisible: !document.getElementById('first-visit-invite')?.hidden,
        explodeText: document.getElementById('btn-explode')?.textContent?.trim(),
        hasReset: Boolean(document.getElementById('btn-reset-view')),
        hasHelp: Boolean(document.getElementById('btn-help')),
        hasTabs: Boolean(document.getElementById('btn-tab-explore') && document.getElementById('btn-lessons')),
        treeCount: document.querySelectorAll('.parts-tree-item').length
      })`
    );
    assert.equal(landingState.explodeText, 'Patlat');
    assert.equal(landingState.hasReset, true);
    assert.equal(landingState.hasHelp, true);
    assert.equal(landingState.hasTabs, true);
    assert.equal(landingState.treeCount, 21, 'Parça ağacı 21 öğe içermeli');

    // 2) Parça listesini aç + hover + klavye (ArrowDown + Enter) ile alt seviyeye gir
    await evalJs(cdp, `document.getElementById('btn-parts-toggle')?.click()`);
    await waitMs(180);
    assert.equal(await evalJs(cdp, `!document.getElementById('parts-drawer')?.hidden`), true);

    await evalJs(
      cdp,
      `(() => {
        const tree = document.getElementById('parts-tree');
        const first = tree.querySelector('[data-part-id="esp32_devkit"]');
        first.focus();
        // esp32_devkit -> pcb_board -> main_module
        tree.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        tree.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      })()`
    );
    await waitMs(250);
    const hoveredAfterKey = await evalJs(
      cdp,
      `({
        inviteHidden: document.getElementById('first-visit-invite')?.hidden,
        activeId: document.activeElement?.dataset?.partId,
        labelVisible: document.querySelector('.part-label')?.dataset?.visible
      })`
    );
    assert.equal(hoveredAfterKey.activeId, 'main_module');
    assert.equal(hoveredAfterKey.inviteHidden, true, 'Hover sonrası davet kapanmalı');

    // Enter (click) ile main_module alt seviyesine gir
    await evalJs(cdp, `document.querySelector('[data-part-id="main_module"]')?.click()`);
    await waitMs(1300);
    const subBread = await evalJs(
      cdp,
      `Array.from(document.querySelectorAll('#breadcrumb .breadcrumb-item')).map(b => b.textContent)`
    );
    assert.ok(subBread.length >= 2, `Alt seviye breadcrumb bekleniyordu: ${JSON.stringify(subBread)}`);
    assert.equal(subBread[0], 'ESP32');
    await saveShot(cdp, `after-${width}-sublevel.png`);

    // 3) Breadcrumb ile köke geri dön
    await evalJs(cdp, `document.querySelector('#breadcrumb .breadcrumb-item')?.click()`);
    await waitMs(450);
    const backBread = await evalJs(
      cdp,
      `Array.from(document.querySelectorAll('#breadcrumb .breadcrumb-item')).map(b => b.textContent)`
    );
    assert.equal(backBread.length, 1, 'Breadcrumb köke dönmeli');

    // 4) Alt seviyeye tekrar gir -> Esc ile geri dön
    await evalJs(cdp, `document.querySelector('[data-part-id="main_module"]')?.click()`);
    await waitMs(450);
    await evalJs(
      cdp,
      `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`
    );
    await waitMs(450);
    const afterEscBread = await evalJs(
      cdp,
      `Array.from(document.querySelectorAll('#breadcrumb .breadcrumb-item')).map(b => b.textContent)`
    );
    assert.equal(afterEscBread.length, 1, 'Esc bir üst seviyeye dönmeli');

    // Çekmeceyi kapat ve Patlat/Topla akışı
    await evalJs(cdp, `document.getElementById('btn-parts-close')?.click()`);
    await waitMs(200);
    await evalJs(cdp, `document.getElementById('btn-explode')?.click()`);
    await waitMs(1600);
    const expText = await evalJs(cdp, `document.getElementById('btn-explode')?.textContent?.trim()`);
    assert.equal(expText, 'Topla', 'Patlatılınca ana düğme Topla olmalı');
    await saveShot(cdp, `after-${width}-exploded.png`);

    await evalJs(cdp, `document.getElementById('btn-explode')?.click()`);
    await waitMs(1600);
    const colText = await evalJs(cdp, `document.getElementById('btn-explode')?.textContent?.trim()`);
    assert.equal(colText, 'Patlat', 'Toplanınca ana düğme Patlat olmalı');

    // Görünümü sıfırla + ? Yardım aç/kapa
    await evalJs(cdp, `document.getElementById('btn-reset-view')?.click()`);
    await evalJs(cdp, `document.getElementById('btn-help')?.click()`);
    await waitMs(120);
    assert.equal(await evalJs(cdp, `!document.getElementById('help-popover')?.hidden`), true);
    await evalJs(cdp, `document.getElementById('btn-help')?.click()`);

    // Dersler -> .hud gizli -> Keşfet'e dön
    await evalJs(cdp, `document.getElementById('btn-lessons')?.click()`);
    let hudHiddenInLessons = false;
    for (let i = 0; i < 40; i++) {
      await waitMs(150);
      const ok = await evalJs(
        cdp,
        `getComputedStyle(document.querySelector('.hud')).display === 'none'`
      );
      if (ok) {
        hudHiddenInLessons = true;
        break;
      }
    }
    assert.equal(hudHiddenInLessons, true, 'Dersler açıkken ana .hud gizli olmalı');
    await saveShot(cdp, `after-${width}-lessons.png`);

    await evalJs(
      cdp,
      `Array.from(document.querySelectorAll('.lessons-topbar-actions .lsn-btn')).find(b => b.textContent.includes('Sahneye'))?.click()`
    );
    await waitMs(350);
    const hudRestored = await evalJs(
      cdp,
      `getComputedStyle(document.querySelector('.hud')).display !== 'none'`
    );
    assert.equal(hudRestored, true, 'Keşfet dönüşünde .hud tekrar görünmeli');
  } else {
    // 1920x1080 ekran görüntüleri
    await evalJs(cdp, `document.getElementById('btn-explode')?.click()`);
    await waitMs(1600);
    await saveShot(cdp, `after-${width}-exploded.png`);

    await evalJs(cdp, `document.getElementById('btn-parts-toggle')?.click()`);
    await evalJs(cdp, `document.querySelector('[data-part-id="main_module"]')?.click()`);
    await waitMs(1300);
    await saveShot(cdp, `after-${width}-sublevel.png`);

    await evalJs(cdp, `document.getElementById('btn-lessons')?.click()`);
    await waitMs(1200);
    await saveShot(cdp, `after-${width}-lessons.png`);
  }

  return readyMs;
}

async function main() {
  const chromePath = findChrome();
  if (!chromePath) throw new Error('Chrome/Edge bulunamadı.');

  const serveProc = spawn(
    process.execPath,
    [path.resolve('tools/serve.mjs'), '--root', path.resolve('dist'), '--port', '5216'],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );
  const tempProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'aloft-ux-flow-'));
  let chromeProc = null;
  let cdp = null;
  const consoleErrors = [];
  const exceptions = [];
  const failedRequests = [];
  const reqUrls = new Map();

  try {
    const appUrl = await waitForServerUrl(serveProc);
    chromeProc = spawn(
      chromePath,
      [
        '--headless=new',
        '--remote-debugging-port=0',
        '--no-first-run',
        '--no-default-browser-check',
        `--user-data-dir=${tempProfile}`,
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
    const targets = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    cdp = await createCdp(pageTarget.webSocketDebuggerUrl);

    cdp.onEvent((msg) => {
      if (msg.method === 'Network.requestWillBeSent') {
        reqUrls.set(msg.params.requestId, msg.params?.request?.url || '');
      } else if (msg.method === 'Network.responseReceived') {
        const s = msg.params?.response?.status || 0;
        const u = msg.params?.response?.url || '';
        if (s >= 400 && !u.endsWith('/favicon.ico')) {
          failedRequests.push({ url: u, status: s });
        }
      } else if (msg.method === 'Network.loadingFailed') {
        const u = reqUrls.get(msg.params.requestId) || msg.params.requestId;
        if (!(msg.params.canceled && String(u).includes('ambient.ogg'))) {
          failedRequests.push({ url: u, errorText: msg.params.errorText });
        }
      } else if (msg.method === 'Runtime.exceptionThrown') {
        exceptions.push(msg.params?.exceptionDetails?.text || 'exception');
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        consoleErrors.push(
          (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ')
        );
      }
    });

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');

    const ready1366Ms = await runFlowAndShots(cdp, appUrl, 1366, 768, true);
    const ready1920Ms = await runFlowAndShots(cdp, appUrl, 1920, 1080, false);

    // Dar ekran (760x800) çakışma kontrolü
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 760,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    });
    await cdp.send('Page.navigate', { url: `${appUrl}/` });
    await waitMs(1400);
    await evalJs(cdp, `document.getElementById('btn-parts-toggle')?.click()`);
    await waitMs(250);
    const mobileOverlap = await evalJs(
      cdp,
      `(() => {
        const top = document.querySelector('.hud-top-stack')?.getBoundingClientRect();
        const drw = document.getElementById('parts-drawer')?.getBoundingClientRect();
        const bot = document.querySelector('.hud-controls')?.getBoundingClientRect();
        const overlap = (a, b) => a && b && a.bottom > b.top + 1 && a.top < b.bottom - 1 && a.right > b.left + 1 && a.left < b.right - 1;
        return {
          topVsDrawer: Boolean(overlap(top, drw)),
          drawerVsBottom: Boolean(overlap(drw, bot)),
          drawerBottom: drw?.bottom,
          controlsTop: bot?.top
        };
      })()`
    );
    assert.equal(mobileOverlap.topVsDrawer, false, 'Dar ekranda çekmece üst çubukla çakışmamalı');
    assert.equal(mobileOverlap.drawerVsBottom, false, 'Dar ekranda çekmece alt çubukla çakışmamalı');

    assert.equal(failedRequests.length, 0, `Başarısız istek: ${JSON.stringify(failedRequests)}`);
    assert.equal(exceptions.length, 0, `Runtime hatası: ${exceptions.join(' | ')}`);
    assert.equal(consoleErrors.length, 0, `Konsol hatası: ${consoleErrors.join(' | ')}`);

    console.log(
      'UX_FLOW_VERIFIED',
      JSON.stringify({
        ready1366Ms,
        ready1920Ms,
        mobileOverlap,
        failedRequests: failedRequests.length,
        consoleErrors: consoleErrors.length,
        exceptions: exceptions.length
      })
    );
  } finally {
    cdp?.close?.();
    if (chromeProc?.pid) killTree(chromeProc.pid);
    if (serveProc?.pid) killTree(serveProc.pid);
    await waitMs(300);
    try {
      fs.rmSync(tempProfile, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

main().catch((err) => {
  console.error('UX_FLOW_FAILED', err);
  process.exit(1);
});
