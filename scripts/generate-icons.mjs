/**
 * Aloft — Marka İkon Üreteci (sharp)
 *
 * `assets/branding/aloft_icon.jpeg` (yoksa `assets/branding/aloft_icon_source.jpeg`)
 * dosyasından:
 *  - Kenar boşluklarını akıllıca kırpıp kareleştirir (esnetme yok)
 *  - Standart ikonlar için yumuşak yuvarlak köşe maskesi uygular
 *  - Maskable 512 için kırık beyaz tam zemin + ~%76 güvenli alan
 *  - favicon 16/32/48, apple-touch-icon 180, android-chrome 192/512, maskable 512
 *  - Open Graph 1200x630 paylaşım görseli (`og-image.png`)
 *  - Çok boyutlu `aloft.ico` (`16, 24, 32, 48, 64, 128, 256` PNG-in-ICO)
 * üretir ve hem `assets/branding/` hem `public/` altına yazar.
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const PRIMARY_SOURCE = path.join(ROOT, 'assets', 'branding', 'aloft_icon.jpeg');
const LEGACY_SOURCE = path.join(ROOT, 'assets', 'branding', 'aloft_icon_source.jpeg');
const SOURCE = fs.existsSync(PRIMARY_SOURCE) ? PRIMARY_SOURCE : LEGACY_SOURCE;
const BRANDING_DIR = path.join(ROOT, 'assets', 'branding');
const PUBLIC_ICONS_DIR = path.join(ROOT, 'public', 'icons');
const BG_COLOR = { r: 242, g: 240, b: 235, alpha: 1 }; // #F2F0EB

/**
 * Birden fazla PNG tamponunu standart PNG-in-ICO formatına paketler.
 */
function buildIcoFromPngs(entries) {
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + entries.length * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: ICO
  header.writeUInt16LE(entries.length, 4);

  const dirBuffers = [];
  const dataBuffers = [];

  for (const { size, data } of entries) {
    const entry = Buffer.alloc(dirEntrySize);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirBuffers.push(entry);
    dataBuffers.push(data);
    offset += data.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers]);
}

function roundedMaskSvg(size, radiusRatio = 0.22) {
  const r = Math.round(size * radiusRatio);
  return Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${size}" height="${size}" rx="${r}" ry="${r}" fill="#ffffff"/></svg>`
  );
}

async function detectContentSquareCrop(inputPath) {
  const { data, info } = await sharp(inputPath).raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  // Köşelerden arka plan rengini örnekle
  const bgR = data[0];
  const bgG = data[1];
  const bgB = data[2];
  const threshold = 24;

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * channels;
      const diff =
        Math.abs(data[idx] - bgR) +
        Math.abs(data[idx + 1] - bgG) +
        Math.abs(data[idx + 2] - bgB);
      if (diff > threshold) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    const side = Math.min(width, height);
    return {
      left: Math.floor((width - side) / 2),
      top: Math.floor((height - side) / 2),
      width: side,
      height: side
    };
  }

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const baseSide = Math.max(cw, ch);
  // İçerik etrafında zarif nefes payı (~%28 toplam -> içerik ~%78)
  const paddedSide = Math.min(Math.min(width, height), Math.round(baseSide * 1.28));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const left = Math.max(0, Math.min(width - paddedSide, Math.round(cx - paddedSide / 2)));
  const top = Math.max(0, Math.min(height - paddedSide, Math.round(cy - paddedSide / 2)));

  return { left, top, width: paddedSide, height: paddedSide };
}

async function main() {
  if (!fs.existsSync(SOURCE)) {
    throw new Error(`Kaynak ikon bulunamadı: ${SOURCE}`);
  }
  fs.mkdirSync(BRANDING_DIR, { recursive: true });
  fs.mkdirSync(PUBLIC_ICONS_DIR, { recursive: true });

  const crop = await detectContentSquareCrop(SOURCE);
  const croppedSquare = await sharp(SOURCE)
    .extract(crop)
    .resize(1024, 1024, { fit: 'cover' })
    .png()
    .toBuffer();

  // Yuvarlak köşeli PNG üreteci
  const makeRoundedPng = async (size) => {
    const base = await sharp(croppedSquare).resize(size, size).ensureAlpha().png().toBuffer();
    const mask = roundedMaskSvg(size, 0.22);
    return sharp(base)
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer();
  };

  // Maskable 512 (güvenli alan: merkezde ~%76)
  const inner512 = await sharp(croppedSquare).resize(390, 390).png().toBuffer();
  const maskable512 = await sharp({
    create: { width: 512, height: 512, channels: 4, background: BG_COLOR }
  })
    .composite([{ input: inner512, gravity: 'center' }])
    .png()
    .toBuffer();

  // Apple touch icon 180 (şeffaflık olmadan kırık beyaz zemin)
  const apple180 = await sharp(croppedSquare)
    .resize(180, 180)
    .flatten({ background: BG_COLOR })
    .png()
    .toBuffer();

  const standardSizes = [
    ['favicon-16.png', 16],
    ['favicon-32.png', 32],
    ['favicon-48.png', 48],
    ['android-chrome-192.png', 192],
    ['android-chrome-512.png', 512]
  ];

  for (const [name, size] of standardSizes) {
    const buf = await makeRoundedPng(size);
    fs.writeFileSync(path.join(BRANDING_DIR, name), buf);
    fs.writeFileSync(path.join(PUBLIC_ICONS_DIR, name), buf);
  }

  fs.writeFileSync(path.join(BRANDING_DIR, 'apple-touch-icon.png'), apple180);
  fs.writeFileSync(path.join(PUBLIC_ICONS_DIR, 'apple-touch-icon.png'), apple180);

  fs.writeFileSync(path.join(BRANDING_DIR, 'maskable-512.png'), maskable512);
  fs.writeFileSync(path.join(PUBLIC_ICONS_DIR, 'maskable-512.png'), maskable512);

  // Çok boyutlu ICO (16/24/32/48/64/128/256)
  const icoSizes = [16, 24, 32, 48, 64, 128, 256];
  const icoEntries = [];
  for (const s of icoSizes) {
    icoEntries.push({ size: s, data: await makeRoundedPng(s) });
  }
  const icoBuf = buildIcoFromPngs(icoEntries);
  fs.writeFileSync(path.join(BRANDING_DIR, 'aloft.ico'), icoBuf);
  fs.writeFileSync(path.join(ROOT, 'public', 'favicon.ico'), icoBuf);
  fs.writeFileSync(path.join(ROOT, 'launcher', 'aloft.ico'), icoBuf);

  // Open Graph 1200x630 paylaşım görseli
  const ogIcon = await makeRoundedPng(300);
  const ogTextSvg = Buffer.from(
    `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
      <text x="600" y="505" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="300" font-size="60" letter-spacing="10" fill="#1e1e1c">ALOFT</text>
      <text x="600" y="555" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="300" font-size="22" letter-spacing="4" fill="#6b6b64">ESP32 EXPLODED VIEW</text>
    </svg>`
  );
  const ogBuf = await sharp({
    create: { width: 1200, height: 630, channels: 4, background: BG_COLOR }
  })
    .composite([
      { input: ogIcon, left: 450, top: 112 },
      { input: ogTextSvg, left: 0, top: 0 }
    ])
    .png()
    .toBuffer();

  fs.writeFileSync(path.join(BRANDING_DIR, 'og-image.png'), ogBuf);
  fs.writeFileSync(path.join(PUBLIC_ICONS_DIR, 'og-image.png'), ogBuf);

  console.log('ICONS_GENERATED', {
    crop,
    icoBytes: icoBuf.length,
    icoSizes,
    ogBytes: ogBuf.length
  });
}

main().catch((err) => {
  console.error('ICON_GEN_FAILED', err);
  process.exit(1);
});
