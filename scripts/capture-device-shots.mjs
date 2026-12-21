/**
 * Aloft — Cihaz Modelleri Görsel Denetim Ekran Görüntüsü Betiği
 *
 * Kullanım: node scripts/capture-device-shots.mjs [before|after]
 * Çıktı: docs/ux/devices-<prefix>-*.png
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

const prefix = (process.argv[2] || 'before').replace(/[^a-z0-9_-]/gi, '');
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

async function orbitDrag(cdp, dx, dy) {
  const cx = 640;
  const cy = 360;
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: cx,
    y: cy,
    button: 'left',
    clickCount: 1
  });
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(cx + (dx * i) / steps),
      y: Math.round(cy + (dy * i) / steps),
      button: 'left'
    });
    await waitMs(25);
  }
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: Math.round(cx + dx),
    y: Math.round(cy + dy),
    button: 'left',
    clickCount: 1
  });
  await waitMs(350);
}

async function saveShot(cdp, name) {
  const res = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(outDir, `devices-${prefix}-${name}.png`);
  fs.writeFileSync(file, Buffer.from(res.data, 'base64'));
  console.log('SAVED', path.basename(file));
}

async function waitLoaded(cdp, expectedId) {
  for (let i = 0; i < 60; i++) {
    await waitMs(200);
    const st = await evalJs(
      cdp,
      'window.__aloftDeviceState && window.__aloftDeviceState.deviceId'
    );
    if (st === expectedId) {
      await waitMs(700);
      return true;
    }
  }
  throw new Error(`Device did not load: ${expectedId}`);
}

const DEVICES = [
  { id: 'rc-car', l2PartText: 'Sol Tahrik Grubu' },
  { id: 'rc-remote', l2PartText: 'Sol Joystick Modülü' },
  { id: 'robot', l2PartText: null },
  { id: 'car-remote', l2PartText: null }
];

const chromePath = findChrome();
if (!chromePath) throw new Error('Chrome/Edge not found');

const server = spawn(process.execPath, ['tools/serve.mjs', '--root', path.resolve('dist'), '--port', '5218'], {
  stdio: ['ignore', 'pipe', 'pipe']
});
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aloft-shots-'));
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
      '--window-size=1280,720',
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
  cdp.onEvent((msg) => {
    if (msg.method === 'Runtime.exceptionThrown') {
      console.error('PAGE_EXC:', msg.params?.exceptionDetails?.text, msg.params?.exceptionDetails?.exception?.description || '');
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
      console.error('PAGE_ERR:', (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
    }
  });
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false
  });

  for (const dev of DEVICES) {
    await cdp.send('Page.navigate', { url: `${appUrl}/?device=${dev.id}` });
    await waitLoaded(cdp, dev.id);
    // İlk davet varsa kapat
    await evalJs(cdp, "document.querySelector('#btn-invite-close')?.click()");
    await waitMs(250);

    // Collapsed 3/4
    await saveShot(cdp, `${dev.id}-collapsed-3q`);

    // Patlat (L1)
    await evalJs(cdp, "document.querySelector('#btn-explode')?.click()");
    await waitMs(3200);
    await saveShot(cdp, `${dev.id}-exploded-l1-3q`);

    // Ön açı
    await orbitDrag(cdp, -120, 30);
    await saveShot(cdp, `${dev.id}-exploded-l1-front`);

    // Üst açı
    await orbitDrag(cdp, 120, 150);
    await saveShot(cdp, `${dev.id}-exploded-l1-top`);

    // İki seviyeli cihazlar için L2
    if (dev.l2PartText) {
      await evalJs(cdp, "document.querySelector('#btn-reset-view')?.click()");
      await waitMs(700);
      await evalJs(cdp, "document.querySelector('#btn-parts-toggle')?.click()");
      await waitMs(350);
      await evalJs(
        cdp,
        `(() => {
          const items = Array.from(document.querySelectorAll('#parts-tree button, #parts-tree [role="treeitem"]'));
          const hit = items.find(el => (el.textContent || '').includes(${JSON.stringify(dev.l2PartText)}));
          if (hit) hit.click();
          return Boolean(hit);
        })()`
      );
      await waitMs(1800);
      await saveShot(cdp, `${dev.id}-exploded-l2-3q`);
    }
  }
} finally {
  cdp?.close?.();
  killTree(chrome?.pid);
  killTree(server?.pid);
  try {
    fs.rmSync(profileDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup lock
  }
}
