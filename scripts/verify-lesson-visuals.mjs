/**
 * Aloft — Ders Görselleri Animasyon Kanıtı ve Kontak Sayfası Üretici
 *
 * Her dersin her konu adımı için headless Chrome (CDP + sharp) ile:
 *  - t=0 ve t=~650ms kırpılmış görsel kareleri arasındaki piksel farkını ölçer
 *  - Etkileşim kontrolü olan adımlarda iki farklı kontrol değeri arası farkı ölçer
 *  - Masaüstü kare süresini (< 4 ms ortalama) ve kapanışta döngünün durduğunu doğrular
 *  - Her ders için tek kontak sayfası üretir: docs/ux/lessons/contact-<ders>.png
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import sharp from 'sharp';

const outDir = path.resolve('docs/ux/lessons');
fs.mkdirSync(outDir, { recursive: true });

const LESSONS = [
  { track: 'temel-elektrik', id: 'e1' },
  { track: 'temel-elektrik', id: 'e2' },
  { track: 'temel-elektrik', id: 'e3' },
  { track: 'temel-elektrik', id: 'e4' },
  { track: 'temel-elektrik', id: 'e5' },
  { track: 'elektronik', id: 'el-1' },
  { track: 'elektronik', id: 'el-2' },
  { track: 'elektronik', id: 'el-3' },
  { track: 'elektronik', id: 'el-4' },
  { track: 'elektronik', id: 'el-5' },
  { track: 'elektronik', id: 'el-6' },
  { track: 'elektronik', id: 'ders-0' },
  { track: 'elektronik', id: 'ders-1' },
  { track: 'elektronik', id: 'ders-2' },
  { track: 'elektronik', id: 'ders-3' }
];

const DIFF_THRESHOLD = 0.0005;

function findChrome() {
  const candidates = [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft\\Edge\\Application\\msedge.exe')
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
    // exited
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

async function pixelDiffRatio(bufA, bufB) {
  const [a, b] = await Promise.all([
    sharp(bufA).resize(160, 100, { fit: 'fill' }).ensureAlpha().raw().toBuffer(),
    sharp(bufB).resize(160, 100, { fit: 'fill' }).ensureAlpha().raw().toBuffer()
  ]);
  let changed = 0;
  const pxCount = 160 * 100;
  for (let i = 0; i < a.length; i += 4) {
    const dr = Math.abs(a[i] - b[i]);
    const dg = Math.abs(a[i + 1] - b[i + 1]);
    const db = Math.abs(a[i + 2] - b[i + 2]);
    if (dr + dg + db > 14) changed += 1;
  }
  return changed / pxCount;
}

async function captureStage(cdp, clip) {
  const res = await cdp.send('Page.captureScreenshot', { format: 'png', clip });
  return Buffer.from(res.data, 'base64');
}

async function makeContactSheet(thumbs, outFile) {
  const cols = 3;
  const tw = 360;
  const th = 228;
  const pad = 12;
  const rows = Math.ceil(thumbs.length / cols);
  const width = cols * tw + (cols + 1) * pad;
  const height = rows * th + (rows + 1) * pad;

  const composites = [];
  for (let i = 0; i < thumbs.length; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const resized = await sharp(thumbs[i].buf)
      .resize(tw, th, { fit: 'contain', background: { r: 242, g: 240, b: 235, alpha: 1 } })
      .png()
      .toBuffer();
    composites.push({
      input: resized,
      left: pad + c * (tw + pad),
      top: pad + r * (th + pad)
    });
  }

  await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 234, g: 231, b: 224, alpha: 1 }
    }
  })
    .composite(composites)
    .png()
    .toFile(outFile);
}

async function waitFor(cdp, expr, timeoutMs = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await evalJs(cdp, expr);
    if (v) return v;
    await waitMs(100);
  }
  return false;
}

const chromePath = findChrome();
if (!chromePath) throw new Error('Chrome/Edge bulunamadı');

const server = spawn(process.execPath, ['tools/serve.mjs', '--root', path.resolve('dist'), '--port', '5228'], {
  stdio: ['ignore', 'pipe', 'pipe']
});
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aloft-vis-'));
let chrome;
let cdp;

try {
  const appUrl = await waitForServerUrl(server);
  chrome = spawn(
    chromePath,
    [
      '--headless=new',
      '--disable-gpu-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader-webgl',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--mute-audio',
      '--window-size=1280,760',
      '--remote-debugging-port=0',
      `--user-data-dir=${profileDir}`,
      'about:blank'
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );
  const debugPort = await waitForDebugPort(chrome);
  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page') || targets[0];
  cdp = await createCdp(page.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 760,
    deviceScaleFactor: 1,
    mobile: false
  });

  await cdp.send('Page.navigate', { url: `${appUrl}/` });
  assert.ok(await waitFor(cdp, 'Boolean(window.__aloftDeviceState?.deviceId)', 12000), 'Uygulama açılamadı');

  await evalJs(cdp, "document.getElementById('btn-lessons')?.click()");
  assert.ok(await waitFor(cdp, "window.__aloftLessonState?.view === 'hub'", 8000), 'Dersler hub açılamadı');

  let checkedSteps = 0;
  let maxAvgFrameMs = 0;
  const failures = [];
  const sampleReport = [];
  const seenVisualsForControlTest = new Set();

  for (const lesson of LESSONS) {
    // Hub'a dön
    const curView = await evalJs(cdp, 'window.__aloftLessonState?.view');
    if (curView === 'lesson') {
      await evalJs(cdp, "document.querySelector('.lsn-btn-nav')?.click()");
      await waitFor(cdp, "window.__aloftLessonState?.view === 'track'", 3000);
      await evalJs(cdp, "document.querySelector('.lsn-btn-nav')?.click()");
      await waitFor(cdp, "window.__aloftLessonState?.view === 'hub'", 3000);
    } else if (curView === 'track') {
      await evalJs(cdp, "document.querySelector('.lsn-btn-nav')?.click()");
      await waitFor(cdp, "window.__aloftLessonState?.view === 'hub'", 3000);
    }

    await evalJs(
      cdp,
      `document.querySelector('.lsn-track-card[data-track-id="${lesson.track}"]')?.click()`
    );
    await waitFor(cdp, `window.__aloftLessonState?.view === 'track'`, 4000);
    await evalJs(
      cdp,
      `document.querySelector('.lsn-lesson-card[data-lesson-id="${lesson.id}"]')?.click()`
    );
    assert.ok(
      await waitFor(
        cdp,
        `window.__aloftLessonState?.view === 'lesson' && window.__aloftLessonState?.lessonId === '${lesson.id}'`,
        6000
      ),
      `Ders açılamadı: ${lesson.id}`
    );

    const thumbs = [];
    const seenStepIds = new Set();

    for (let guard = 0; guard < 16; guard++) {
      const st = await evalJs(cdp, 'window.__aloftLessonState');
      if (!st || st.lessonId !== lesson.id || seenStepIds.has(st.stepId)) break;
      seenStepIds.add(st.stepId);

      // Örnekleme adımlarında soyut görünüme geçip o adımın görselini de doğrula
      if (st.blok === 'kisa_ornekleme' && st.sampleActive) {
        await evalJs(cdp, "document.querySelector('.lsn-btn-sample')?.click()");
        await waitMs(120);
      }

      const clip = await evalJs(
        cdp,
        `(() => {
          const el = document.querySelector('.lessons-visual-stage:not([hidden]) .lv-card');
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: Math.max(0, Math.floor(r.left)), y: Math.max(0, Math.floor(r.top)), width: Math.max(10, Math.ceil(r.width)), height: Math.max(10, Math.ceil(r.height)), scale: 1 };
        })()`
      );

      if (!clip) {
        failures.push(`${lesson.id}/${st.stepId}: görsel kartı görünür değil`);
      } else {
        const frameA = await captureStage(cdp, clip);
        await waitMs(650);
        const frameB = await captureStage(cdp, clip);
        const animDiff = await pixelDiffRatio(frameA, frameB);
        const perf = await evalJs(cdp, 'window.__aloftVisualPerf');
        if (perf && perf.avgFrameMs > maxAvgFrameMs) maxAvgFrameMs = perf.avgFrameMs;

        let ctrlDiff = null;
        if (!seenVisualsForControlTest.has(st.visualId)) {
          seenVisualsForControlTest.add(st.visualId);
          const changed = await evalJs(
            cdp,
            `(() => {
              const stage = document.querySelector('.lessons-visual-stage:not([hidden])');
              if (!stage) return false;
              const rng = stage.querySelector('input[data-visual-control="slider"]');
              if (rng) {
                const min = Number(rng.min || 0);
                const max = Number(rng.max || 1);
                const cur = Number(rng.value || 0);
                const next = Math.abs(cur - max) > Math.abs(cur - min) ? max : min;
                rng.value = String(next);
                rng.dispatchEvent(new Event('input', { bubbles: true }));
                return true;
              }
              const btns = Array.from(stage.querySelectorAll('button[data-visual-control]'));
              const pick = btns.find(b => !b.classList.contains('is-active')) || btns[0];
              if (pick) { pick.click(); return true; }
              return false;
            })()`
          );
          if (changed) {
            await waitMs(120);
            const frameC = await captureStage(cdp, clip);
            ctrlDiff = await pixelDiffRatio(frameB, frameC);
            if (ctrlDiff < DIFF_THRESHOLD) {
              failures.push(`${lesson.id}/${st.stepId} (${st.visualId}): kontrol farkı düşük (${ctrlDiff.toFixed(5)})`);
            }
          }
        }

        if (animDiff < DIFF_THRESHOLD) {
          failures.push(`${lesson.id}/${st.stepId} (${st.visualId}): animasyon farkı düşük (${animDiff.toFixed(5)})`);
        }

        checkedSteps += 1;
        thumbs.push({ stepId: st.stepId, buf: frameB });
        sampleReport.push({ lesson: lesson.id, step: st.stepId, visualId: st.visualId, animDiff: Number(animDiff.toFixed(5)), ctrlDiff: ctrlDiff !== null ? Number(ctrlDiff.toFixed(5)) : null });
      }

      // Sonraki adıma geç
      const nextText = await evalJs(
        cdp,
        "document.querySelector('.lessons-footer .lsn-btn-primary')?.textContent?.trim() || ''"
      );
      if (nextText.includes('Yola dön') || nextText.includes('Tamamla') || nextText.includes('→')) break;
      await evalJs(cdp, "document.querySelector('.lessons-footer .lsn-btn-primary')?.click()");
      await waitMs(150);
    }

    if (thumbs.length > 0) {
      await makeContactSheet(thumbs, path.join(outDir, `contact-${lesson.id}.png`));
      console.log('CONTACT_SAVED', `contact-${lesson.id}.png`, thumbs.length, 'steps');
    }
  }

  // Dersleri kapat -> döngü durmalı
  await evalJs(
    cdp,
    `Array.from(document.querySelectorAll('.lessons-topbar-actions .lsn-btn')).find(b => b.textContent.includes('Sahneye'))?.click()`
  );
  await waitMs(250);
  const perfAfterClose = await evalJs(cdp, 'window.__aloftVisualPerf');
  assert.equal(perfAfterClose?.running, false, 'Dersler kapanınca görsel döngüsü durmalı');
  assert.ok(maxAvgFrameMs < 4, `Ortalama görsel kare süresi 4 ms altında olmalı: ${maxAvgFrameMs}`);

  if (failures.length > 0) {
    console.error('VISUAL_VERIFY_FAILURES', failures);
    process.exit(1);
  }

  console.log('LESSON_VISUALS_VERIFIED', {
    lessons: LESSONS.length,
    checkedSteps,
    uniqueVisualControlsTested: seenVisualsForControlTest.size,
    maxAvgFrameMs,
    stoppedOnClose: true,
    minAnimDiff: Math.min(...sampleReport.map((s) => s.animDiff)),
    minCtrlDiff: Math.min(...sampleReport.filter((s) => s.ctrlDiff !== null).map((s) => s.ctrlDiff))
  });
} finally {
  cdp?.close?.();
  killTree(chrome?.pid);
  killTree(server?.pid);
  try {
    fs.rmSync(profileDir, { recursive: true, force: true });
  } catch {
    // ignore
  }
}
