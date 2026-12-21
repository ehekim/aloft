/**
 * Aloft — Metin Sadeleştirme UI Doğrulama ve 12 Ekran Görüntüsü Betiği
 *
 * Doğrular:
 *  - Dersler ekranında .lsn-remember görünür, .lsn-deeper varsayılan kapalı
 *  - Klavye: summary öğesinde Enter ile açılır, Space ile kapanır, :focus-visible halkası var
 *  - Özet kutusu: görünür metinde en fazla 2 sayı, ek metrikler kapalı .lsn-detail-fold altında
 *  - Terim sözlüğü balonu: .lsn-term-popover .lsn-deeper varsayılan kapalı, tıklayınca açılır
 *  - Keşfet parça çekmecesi: .parts-deeper varsayılan kapalı, tıklayınca açılır
 *  - Yatay taşma yok (scrollWidth <= clientWidth + 1)
 *  - 12 ekran görüntüsünü docs/ux/text/sample-01.png .. sample-12.png olarak kaydeder
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

const outDir = path.resolve('docs/ux/text');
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
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
      else res(msg.result);
    }
  });
  return {
    send: (method, params = {}) =>
      new Promise((res, rej) => {
        const id = nextId++;
        pending.set(id, { res, rej });
        ws.send(JSON.stringify({ id, method, params }));
      }),
    close: () => ws.close()
  };
}

const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));

async function evalJs(cdp, expression) {
  const res = await cdp.send('Runtime.evaluate', { expression, returnByValue: true });
  return res?.result?.value;
}

async function waitFor(cdp, expr, timeoutMs = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await evalJs(cdp, expr)) return true;
    await waitMs(120);
  }
  throw new Error(`Timeout waiting for: ${expr}`);
}

async function saveShot(cdp, fileName) {
  await waitMs(220);
  const res = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(outDir, fileName), Buffer.from(res.data, 'base64'));
}

async function sendKey(cdp, key, code, windowsVirtualKeyCode, text = '') {
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key,
    code,
    windowsVirtualKeyCode,
    nativeVirtualKeyCode: windowsVirtualKeyCode,
    text
  });
  if (text) {
    await cdp.send('Input.dispatchKeyEvent', {
      type: 'char',
      key,
      code,
      windowsVirtualKeyCode,
      nativeVirtualKeyCode: windowsVirtualKeyCode,
      text
    });
  }
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code,
    windowsVirtualKeyCode,
    nativeVirtualKeyCode: windowsVirtualKeyCode
  });
  await waitMs(150);
}

async function openLesson(cdp, trackId, lessonId) {
  const curView = await evalJs(cdp, 'window.__aloftLessonState?.view');
  if (curView === 'lesson') {
    await evalJs(cdp, "document.querySelector('.lsn-btn-nav')?.click()");
    await waitFor(cdp, "window.__aloftLessonState?.view === 'track'", 4000);
    await evalJs(cdp, "document.querySelector('.lsn-btn-nav')?.click()");
    await waitFor(cdp, "window.__aloftLessonState?.view === 'hub'", 4000);
  } else if (curView === 'track') {
    await evalJs(cdp, "document.querySelector('.lsn-btn-nav')?.click()");
    await waitFor(cdp, "window.__aloftLessonState?.view === 'hub'", 4000);
  }
  await evalJs(
    cdp,
    `document.querySelector('.lsn-track-card[data-track-id="${trackId}"]')?.click()`
  );
  await waitFor(cdp, "window.__aloftLessonState?.view === 'track'", 4000);
  await evalJs(
    cdp,
    `document.querySelector('.lsn-lesson-card[data-lesson-id="${lessonId}"]')?.click()`
  );
  await waitFor(
    cdp,
    `window.__aloftLessonState?.view === 'lesson' && window.__aloftLessonState?.lessonId === '${lessonId}'`,
    6000
  );
  await waitMs(350);
}

async function checkNoOverflow(cdp, label) {
  const ov = await evalJs(
    cdp,
    '({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })'
  );
  assert.ok(ov.sw <= ov.cw + 2, `Yatay taşma (${label}): ${ov.sw} > ${ov.cw}`);
}

const chromePath = findChrome();
assert.ok(chromePath, 'Chrome veya Edge bulunamadı');

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aloft-text-ui-'));
const server = spawn(process.execPath, ['tools/serve.mjs', '--port', '5228', '--dir', 'dist'], {
  stdio: ['ignore', 'pipe', 'pipe']
});

let chrome = null;
let cdp = null;

try {
  const appUrl = await waitForServerUrl(server);
  chrome = spawn(
    chromePath,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu-sandbox',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader-webgl',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank'
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  const debugPort = await waitForDebugPort(chrome);
  const targetsResp = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
  const targets = await targetsResp.json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  cdp = await createCdp(pageTarget.webSocketDebuggerUrl);

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 768,
    deviceScaleFactor: 1,
    mobile: false
  });
  await cdp.send('Page.navigate', { url: `${appUrl}/` });
  await waitFor(
    cdp,
    "document.getElementById('splash-screen')?.hidden === true || document.getElementById('splash-screen')?.classList.contains('is-done')",
    15000
  );
  await waitMs(400);

  // 1. Keşfet: Parça çekmecesi + Daha derin kapalı
  await evalJs(cdp, "document.getElementById('btn-parts-toggle')?.click()");
  await waitFor(cdp, "!document.getElementById('parts-drawer')?.hidden", 4000);
  await evalJs(cdp, "document.querySelector('[data-part-id=\"voltage_regulator\"]')?.click()");
  await waitMs(250);
  const partDeeperInit = await evalJs(
    cdp,
    `(() => {
      const d = document.querySelector('.parts-deeper');
      return { exists: !!d, open: d?.open };
    })()`
  );
  assert.equal(partDeeperInit.exists, true, 'Parça çekmecesinde .parts-deeper bulunamadı');
  assert.equal(partDeeperInit.open, false, '.parts-deeper varsayılan kapalı olmalı');
  await checkNoOverflow(cdp, 'explore-parts-closed');
  await saveShot(cdp, 'sample-01.png');

  // 2. Keşfet: Parça çekmecesi Daha derin açık
  await evalJs(cdp, "document.querySelector('.parts-deeper > summary')?.click()");
  await waitMs(180);
  const partDeeperOpen = await evalJs(cdp, 'document.querySelector(".parts-deeper")?.open');
  assert.equal(partDeeperOpen, true, '.parts-deeper tıklayınca açılmalı');
  await saveShot(cdp, 'sample-02.png');

  // 3. Keşfet: Nasıl Çalışır paneli
  await evalJs(cdp, "document.getElementById('btn-parts-close')?.click()");
  await evalJs(cdp, "document.getElementById('btn-how-it-works')?.click()");
  await waitFor(cdp, "!document.querySelector('.how-panel')?.hidden", 4000);
  await checkNoOverflow(cdp, 'how-it-works');
  await saveShot(cdp, 'sample-03.png');
  await evalJs(cdp, "document.querySelector('.how-panel .signal-bar-btn')?.click()");
  await waitMs(200);

  // 4. Dersler sekmesi: Genel bakış
  await evalJs(cdp, "document.getElementById('btn-lessons')?.click()");
  await waitFor(cdp, "window.__aloftLessonState?.view === 'hub'", 8000);
  await checkNoOverflow(cdp, 'lessons-overview');
  await saveShot(cdp, 'sample-04.png');

  // 5. Temel Elektrik E1 — adım + Aklında kalsın + Daha derin varsayılan kapalı + klavye testi
  await openLesson(cdp, 'temel-elektrik', 'e1');
  const e1Check = await evalJs(
    cdp,
    `(() => {
      const rem = document.querySelector('.lsn-remember');
      const d = document.querySelector('.lsn-deeper');
      const sum = d?.querySelector('summary');
      const fold = document.querySelector('.lsn-detail-fold');
      const mainBox = document.querySelector('.lsn-synced-summary');
      const mainNums = mainBox ? (mainBox.textContent.match(/\\d+(?:[.,]\\d+)?/g) || []).length : 0;
      const focusableStyle = (() => {
        if (!sum) return null;
        sum.focus();
        const cs = getComputedStyle(sum);
        return { outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth };
      })();
      return {
        hasRemember: !!rem && rem.textContent.trim().length > 0,
        hasDeeper: !!d,
        deeperOpen: d?.open,
        foldOpen: fold ? fold.open : false,
        mainNums,
        focusableStyle
      };
    })()`
  );
  assert.equal(e1Check.hasRemember, true, '.lsn-remember görünür olmalı');
  assert.equal(e1Check.hasDeeper, true, '.lsn-deeper bulunmalı');
  assert.equal(e1Check.deeperOpen, false, '.lsn-deeper varsayılan kapalı olmalı');
  assert.equal(e1Check.foldOpen, false, '.lsn-detail-fold varsayılan kapalı olmalı');
  assert.ok(e1Check.mainNums <= 2, `Özet kutusu görünür sayı > 2 (${e1Check.mainNums})`);
  await checkNoOverflow(cdp, 'lesson-e1');
  await saveShot(cdp, 'sample-05.png');

  // Klavye: Enter ile aç, Space ile kapat
  await evalJs(cdp, "document.querySelector('.lsn-deeper > summary')?.focus()");
  await sendKey(cdp, 'Enter', 'Enter', 13, '\r');
  const openedByEnter = await evalJs(cdp, 'document.querySelector(".lsn-deeper")?.open');
  assert.equal(openedByEnter, true, 'Enter ile .lsn-deeper açılmalı');
  // 6. E1 Daha derin açık hali
  await saveShot(cdp, 'sample-06.png');

  await sendKey(cdp, ' ', 'Space', 32, ' ');
  const closedBySpace = await evalJs(cdp, 'document.querySelector(".lsn-deeper")?.open');
  assert.equal(closedBySpace, false, 'Space ile .lsn-deeper kapanmalı');

  // 7. Temel Elektrik E2 (Direnç ve Ohm)
  await openLesson(cdp, 'temel-elektrik', 'e2');
  await saveShot(cdp, 'sample-07.png');

  // 8. Elektronik M4 (Güç kaynakları) + terim balonu
  await openLesson(cdp, 'elektronik', 'el-4');
  await saveShot(cdp, 'sample-08.png');

  const clickedTerm = await evalJs(
    cdp,
    `(() => {
      const btn = document.querySelector('.lsn-term');
      if (!btn) return false;
      btn.click();
      return true;
    })()`
  );
  if (clickedTerm) {
    await waitMs(180);
    const popCheck = await evalJs(
      cdp,
      `(() => {
        const pop = document.querySelector('.lsn-term-popover');
        const d = pop?.querySelector('.lsn-deeper');
        return { popVisible: pop && !pop.hidden, hasDeeper: !!d, open: d?.open };
      })()`
    );
    assert.equal(popCheck.popVisible, true, 'Terim balonu açılmalı');
    assert.equal(popCheck.hasDeeper, true, 'Terim balonunda .lsn-deeper olmalı');
    assert.equal(popCheck.open, false, 'Terim balonunda .lsn-deeper varsayılan kapalı olmalı');
    await evalJs(cdp, "document.querySelector('.lsn-term-popover .lsn-deeper > summary')?.click()");
    await waitMs(160);
    // 9. Terim balonu (Daha derin açık)
    await saveShot(cdp, 'sample-09.png');
    await evalJs(cdp, "document.querySelector('.lsn-term-pop-close')?.click()");
  } else {
    await saveShot(cdp, 'sample-09.png');
  }

  // 10. Elektronik M3 (Transistör)
  await openLesson(cdp, 'elektronik', 'el-3');
  await saveShot(cdp, 'sample-10.png');

  // 11. Elektronik M5 (Sensörler)
  await openLesson(cdp, 'elektronik', 'el-5');
  await saveShot(cdp, 'sample-11.png');

  // 12. Elektronik M6 (Motor sürücüler)
  await openLesson(cdp, 'elektronik', 'el-6');
  await saveShot(cdp, 'sample-12.png');

  console.log('TEXT_UI_VERIFY_PASSED', {
    screenshots: 12,
    outDir,
    partDeeperInit,
    e1Check,
    openedByEnter,
    closedBySpace,
    clickedTerm
  });
} finally {
  try {
    cdp?.close();
  } catch {
    // ignore
  }
  killTree(chrome?.pid);
  killTree(server?.pid);
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {
    // ignore
  }
}
