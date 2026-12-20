#!/usr/bin/env node
/**
 * Aloft — Bağımlılıksız Yerel HTTP Sunucusu
 *
 * Yalnızca Node.js yerleşik modüllerini kullanır.
 * Varsayılan olarak yalnızca 127.0.0.1'e bağlanır (ağa açmaz); --lan ile 0.0.0.0 açılabilir.
 * Destek: doğru MIME (wasm, ogg, glb, task, webmanifest...), HTTP Range (206),
 * ETag / 304 önbellek, yol dışına çıkma (../) engeli, Türkçe 404 sayfası.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.task': 'application/octet-stream',
  '.bin': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

function parseArgs(argv) {
  const opts = {
    root: null,
    port: 5199,
    lan: false,
    pidFile: null,
    urlFile: null
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--lan') {
      opts.lan = true;
    } else if (arg === '--root' && argv[i + 1]) {
      opts.root = argv[++i];
    } else if (arg === '--port' && argv[i + 1]) {
      const p = Number(argv[++i]);
      if (Number.isInteger(p) && p > 0 && p < 65536) opts.port = p;
    } else if (arg === '--pid-file' && argv[i + 1]) {
      opts.pidFile = argv[++i];
    } else if (arg === '--url-file' && argv[i + 1]) {
      opts.urlFile = argv[++i];
    }
  }

  if (!opts.root) {
    const appDir = path.resolve(__dirname, '../app');
    const distDir = path.resolve(__dirname, '../dist');
    opts.root = fs.existsSync(appDir) ? appDir : distDir;
  } else {
    opts.root = path.resolve(opts.root);
  }

  return opts;
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function buildCacheControl(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.html' || ext === '.webmanifest' || ext === '.json') {
    return 'no-cache';
  }
  if (filePath.includes(`${path.sep}assets${path.sep}`)) {
    return 'public, max-age=31536000, immutable';
  }
  return 'public, max-age=3600';
}

function buildNotFoundHtml(reqPath) {
  const safePath = String(reqPath || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>404 — Aloft</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #F2F0EB; color: #1E1E1C; font-family: "Segoe UI", system-ui, sans-serif; }
    .card { text-align: center; padding: 32px 40px; border-radius: 16px; background: rgba(255,255,255,0.85); border: 1px solid rgba(30,30,28,0.1); }
    h1 { margin: 0 0 8px; font-weight: 300; letter-spacing: 0.08em; }
    p { margin: 0 0 18px; color: #5B5B54; font-size: 14px; }
    a { color: #1F5C7D; text-decoration: none; font-weight: 500; }
  </style>
</head>
<body>
  <div class="card">
    <h1>404</h1>
    <p>İstenen dosya bulunamadı: <code>${safePath}</code></p>
    <a href="./">← Aloft ana sayfasına dön</a>
  </div>
</body>
</html>`;
}

function parseRangeHeader(rangeHeader, totalSize) {
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) return null;
  const spec = rangeHeader.slice(6).split(',')[0].trim();
  const dashIdx = spec.indexOf('-');
  if (dashIdx === -1) return { invalid: true };

  const startStr = spec.slice(0, dashIdx).trim();
  const endStr = spec.slice(dashIdx + 1).trim();

  let start;
  let end;
  if (startStr === '' && endStr !== '') {
    const suffix = Number(endStr);
    if (!Number.isInteger(suffix) || suffix <= 0) return { invalid: true };
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else if (startStr !== '' && endStr === '') {
    start = Number(startStr);
    end = totalSize - 1;
  } else if (startStr !== '' && endStr !== '') {
    start = Number(startStr);
    end = Number(endStr);
  } else {
    return { invalid: true };
  }

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end < start ||
    start >= totalSize
  ) {
    return { invalid: true };
  }

  return { invalid: false, start, end: Math.min(end, totalSize - 1) };
}

function resolveSafeFile(rootDir, rawUrlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawUrlPath);
  } catch {
    return { status: 400 };
  }

  if (decoded.includes('\0')) {
    return { status: 403 };
  }

  // Baştaki eğik çizgileri temizle ve hem / hem \ ayraçlarını güvenli kontrol et
  const stripped = decoded.replace(/^[/\\]+/, '');
  const normalized = path.normalize(stripped || 'index.html');
  if (normalized.startsWith('..') || path.isAbsolute(normalized)) {
    return { status: 403 };
  }

  let candidate = path.resolve(rootDir, normalized);
  const rootPrefix = rootDir.endsWith(path.sep) ? rootDir : `${rootDir}${path.sep}`;
  if (candidate !== rootDir && !candidate.startsWith(rootPrefix)) {
    return { status: 403 };
  }

  try {
    const stat = fs.statSync(candidate);
    if (stat.isDirectory()) {
      candidate = path.join(candidate, 'index.html');
      const idxStat = fs.statSync(candidate);
      return { status: 200, filePath: candidate, stat: idxStat };
    }
    if (stat.isFile()) {
      return { status: 200, filePath: candidate, stat };
    }
  } catch {
    return { status: 404 };
  }
  return { status: 404 };
}

function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    fs.unlinkSync(filePath);
  } catch {
    // Dosya zaten yoksa geç
  }
}

async function listenOnAvailablePort(server, host, startPort, maxTries = 100) {
  for (let offset = 0; offset < maxTries; offset++) {
    const port = startPort + offset;
    try {
      await new Promise((resolve, reject) => {
        const onError = (err) => {
          server.removeListener('listening', onListening);
          reject(err);
        };
        const onListening = () => {
          server.removeListener('error', onError);
          resolve();
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(port, host);
      });
      return port;
    } catch (err) {
      if (err && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) {
        continue;
      }
      throw err;
    }
  }
  throw new Error(`${startPort}..${startPort + maxTries - 1} aralığında boş port bulunamadı.`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const host = opts.lan ? '0.0.0.0' : '127.0.0.1';

  if (!fs.existsSync(opts.root)) {
    console.error(`[Aloft Serve] Kök klasör bulunamadı: ${opts.root}`);
    process.exit(1);
  }

  const server = http.createServer((req, res) => {
    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
      res.end('Method Not Allowed');
      return;
    }

    const qIdx = (req.url || '/').indexOf('?');
    const rawPath = qIdx === -1 ? req.url || '/' : (req.url || '/').slice(0, qIdx);

    // Ham URL içinde '..' segmenti varsa anında engelle (HTTP istemcilerinin normalize öncesi ham isteği için)
    if (/(^|[/\\])\.\.([/\\]|$)/.test(rawPath) || /%2e%2e/i.test(rawPath)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    const resolved = resolveSafeFile(opts.root, rawPath);
    if (resolved.status === 400) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }
    if (resolved.status === 403) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    if (resolved.status !== 200) {
      const body = buildNotFoundHtml(rawPath);
      res.writeHead(404, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': Buffer.byteLength(body)
      });
      res.end(method === 'HEAD' ? undefined : body);
      return;
    }

    const { filePath, stat } = resolved;
    const contentType = getMimeType(filePath);
    const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
    const cacheControl = buildCacheControl(filePath);

    const commonHeaders = {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      ETag: etag,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff'
    };

    const ifNoneMatch = req.headers['if-none-match'];
    if (ifNoneMatch && ifNoneMatch === etag && !req.headers.range) {
      res.writeHead(304, commonHeaders);
      res.end();
      return;
    }

    const range = parseRangeHeader(req.headers.range, stat.size);
    if (range && range.invalid) {
      res.writeHead(416, {
        ...commonHeaders,
        'Content-Range': `bytes */${stat.size}`
      });
      res.end();
      return;
    }

    if (range) {
      const chunkLength = range.end - range.start + 1;
      res.writeHead(206, {
        ...commonHeaders,
        'Content-Range': `bytes ${range.start}-${range.end}/${stat.size}`,
        'Content-Length': chunkLength
      });
      if (method === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(filePath, { start: range.start, end: range.end });
      stream.on('error', () => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      ...commonHeaders,
      'Content-Length': stat.size
    });
    if (method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    stream.pipe(res);
  });

  const port = await listenOnAvailablePort(server, host, opts.port);
  const url = `http://localhost:${port}`;

  if (opts.pidFile) {
    fs.writeFileSync(path.resolve(opts.pidFile), String(process.pid), 'utf8');
  }
  if (opts.urlFile) {
    fs.writeFileSync(path.resolve(opts.urlFile), url, 'utf8');
  }

  console.log(`ALOFT_URL=${url}`);
  console.log(`[Aloft Serve] Kök: ${opts.root}`);
  console.log(`[Aloft Serve] Dinleniyor: http://${host}:${port}${opts.lan ? ' (LAN açık)' : ' (yalnızca yerel)'}`);

  let closing = false;
  const cleanup = () => {
    if (closing) return;
    closing = true;
    safeUnlink(opts.pidFile);
    safeUnlink(opts.urlFile);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
  process.on('exit', () => {
    safeUnlink(opts.pidFile);
    safeUnlink(opts.urlFile);
  });
}

main().catch((err) => {
  console.error('[Aloft Serve] Hata:', err?.message || err);
  process.exit(1);
});
