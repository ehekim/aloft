/**
 * Aloft — Metin Sadeleştirme ve Kalite Doğrulama Testi
 *
 * Kontrol eder:
 *  - 133 ders adımı: metin <= 40 kelime, aklinda_kalsin dolu ve <= 12 kelime, derin dolu,
 *    ünlem/emoji yok, metin içinde formül veya parantez içi İngilizce yok, kitabi dil yok.
 *  - 74 terim: kisa tek cümle ve <= 20 kelime, derin dolu, ünlem/emoji yok.
 *  - 5 cihazda 87 parça kartı: katman1 <= 18, katman2 <= 30, katman3 <= 55, dusun <= 15,
 *    aciklama === katman1, src/data/parts.json === src/devices/esp32/parts.json, ünlem/emoji yok.
 *  - 25 sinyal yolu adımı: desc <= 12 kelime, ünlem/emoji yok.
 *  - tourData.js ve tracks.json: ünlem/emoji yok.
 *  - Sayı+birim koruma kontrolü (yerel git `pre-text` etiketi varsa çalıştırılır).
 *  - Basit yazım/boşluk kontrolü ve cümle uzunluğu (> 14 kelime) uyarı özeti.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const emojiRe = /\p{Extended_Pictographic}/u;
const bookishRe = /(gözlemle|açığa çıkar|dönüştürülür|dayanabileceğinden yüksektir)/i;
const formulaRe = /[A-Za-z]\s*=\s*[A-Za-z0-9]/;
const parenEnRe = /\([A-Za-z][A-Za-z0-9\s/-]{2,}\)/;
const doubleSpaceRe = /  +/;
const spaceBeforePunctRe = /\s+[.,;:?]/;

const countWords = (s) =>
  String(s || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

const splitSentences = (s) =>
  String(s || '')
    .split(/[.!?]+/)
    .map((x) => x.trim())
    .filter(Boolean);

const checkSpacingAndTone = (label, text, { allowExcl = false } = {}) => {
  const s = String(text || '');
  if (!allowExcl) {
    assert.equal(/!/.test(s), false, `Ünlem yasak (${label}): ${s}`);
  }
  assert.equal(emojiRe.test(s), false, `Emoji yasak (${label}): ${s}`);
  assert.equal(doubleSpaceRe.test(s), false, `Çift boşluk (${label}): ${s}`);
  assert.equal(spaceBeforePunctRe.test(s), false, `Noktalama öncesi boşluk (${label}): ${s}`);
};

const extractNumUnits = (text) => {
  const re = /\b\d+(?:[.,]\d+)?\s*(?:V|mV|kV|A|mA|µA|uA|W|mW|kW|Ω|ohm|kΩ|MΩ|F|µF|uF|nF|pF|H|mH|µH|Hz|kHz|MHz|GHz|ms|µs|us|ns|cm|mm|m|bit|MB|KB|GB|°|%|baud)\b/gi;
  const set = new Set();
  for (const m of String(text || '').matchAll(re)) {
    const norm = m[0].replace(/\s+/g, '').replace(',', '.').toLowerCase();
    set.add(norm);
  }
  return set;
};

let longSentenceWarnings = 0;

// 1) Tüm ders adımları (133)
const lessonsDir = path.join(root, 'src/lessons/data');
const lessonFiles = fs
  .readdirSync(lessonsDir)
  .filter((f) => f.endsWith('.json'))
  .sort();

let stepCount = 0;
const currentStepsById = new Map();
for (const f of lessonFiles) {
  const full = path.join(lessonsDir, f);
  const data = JSON.parse(fs.readFileSync(full, 'utf8'));
  if (!Array.isArray(data.adimlar)) continue;
  for (const s of data.adimlar) {
    stepCount += 1;
    currentStepsById.set(s.id, s);

    const wc = countWords(s.metin);
    assert.ok(wc >= 1 && wc <= 40, `Adım metin > 40 kelime (${wc}): ${s.id}`);

    const rc = countWords(s.aklinda_kalsin);
    assert.ok(rc >= 1 && rc <= 12, `Adım aklinda_kalsin aralık dışı (${rc}): ${s.id}`);

    assert.ok(
      typeof s.derin === 'string' && s.derin.trim().length > 0,
      `Adım derin boş: ${s.id}`
    );

    checkSpacingAndTone(`${s.id}.baslik`, s.baslik);
    checkSpacingAndTone(`${s.id}.metin`, s.metin);
    checkSpacingAndTone(`${s.id}.aklinda_kalsin`, s.aklinda_kalsin);
    if (s.uyari) checkSpacingAndTone(`${s.id}.uyari`, s.uyari);

    assert.equal(bookishRe.test(s.metin), false, `Kitabi ifade (${s.id}): ${s.metin}`);
    assert.equal(formulaRe.test(s.metin), false, `Metin içinde formül yasak (${s.id}): ${s.metin}`);
    assert.equal(
      parenEnRe.test(s.metin),
      false,
      `Metin içinde parantezli İngilizce yasak (${s.id}): ${s.metin}`
    );

    for (const sent of splitSentences(s.metin)) {
      if (countWords(sent) > 14) {
        longSentenceWarnings += 1;
      }
    }
  }
}
assert.equal(stepCount, 133, `Beklenen ders adımı 133, bulunan ${stepCount}`);

// 2) Terim sözlüğü (74)
const terms = JSON.parse(fs.readFileSync(path.join(root, 'src/lessons/terimler.json'), 'utf8'));
assert.equal(terms.length, 74, `Beklenen terim sayısı 74, bulunan ${terms.length}`);
for (const t of terms) {
  const kc = countWords(t.kisa);
  assert.ok(kc >= 1 && kc <= 20, `Terim kisa > 20 kelime (${kc}): ${t.id}`);
  assert.equal(
    splitSentences(t.kisa).length,
    1,
    `Terim kisa tek cümle olmalı (${t.id}): ${t.kisa}`
  );
  assert.ok(typeof t.derin === 'string' && t.derin.trim().length > 0, `Terim derin boş: ${t.id}`);
  checkSpacingAndTone(`term.${t.id}.kisa`, t.kisa);
  if (t.ornek) checkSpacingAndTone(`term.${t.id}.ornek`, t.ornek);
}

// 3) 5 cihaz parça kartları (87) + ESP32 ayna kontrolü
const deviceIds = ['esp32', 'rc-car', 'rc-remote', 'robot', 'car-remote'];
let partCount = 0;
function checkPart(node, devId) {
  partCount += 1;
  const k1 = countWords(node.katman1);
  const k2 = countWords(node.katman2);
  const k3 = countWords(node.katman3);
  const du = countWords(node.dusun);
  assert.ok(k1 >= 1 && k1 <= 18, `katman1 aralık dışı (${devId}/${node.id}: ${k1})`);
  assert.ok(k2 >= 1 && k2 <= 30, `katman2 aralık dışı (${devId}/${node.id}: ${k2})`);
  assert.ok(k3 >= 1 && k3 <= 55, `katman3 aralık dışı (${devId}/${node.id}: ${k3})`);
  assert.ok(du >= 1 && du <= 15, `dusun aralık dışı (${devId}/${node.id}: ${du})`);
  assert.equal(node.aciklama, node.katman1, `aciklama === katman1 olmalı (${devId}/${node.id})`);
  checkSpacingAndTone(`part.${devId}.${node.id}.ad`, node.ad);
  checkSpacingAndTone(`part.${devId}.${node.id}.katman1`, node.katman1);
  checkSpacingAndTone(`part.${devId}.${node.id}.katman2`, node.katman2);
  checkSpacingAndTone(`part.${devId}.${node.id}.katman3`, node.katman3);
  checkSpacingAndTone(`part.${devId}.${node.id}.dusun`, node.dusun);
  for (const child of node.cocuklar || []) checkPart(child, devId);
}
for (const devId of deviceIds) {
  const parts = JSON.parse(
    fs.readFileSync(path.join(root, `src/devices/${devId}/parts.json`), 'utf8')
  );
  checkPart(parts, devId);
}
assert.equal(partCount, 87, `Beklenen parça sayısı 87, bulunan ${partCount}`);

const espMirror = fs.readFileSync(path.join(root, 'src/data/parts.json'), 'utf8');
const espSource = fs.readFileSync(path.join(root, 'src/devices/esp32/parts.json'), 'utf8');
assert.equal(espMirror, espSource, 'src/data/parts.json ile src/devices/esp32/parts.json aynı olmalı');

// 4) 25 sinyal yolu adımı
let sigCount = 0;
for (const devId of deviceIds) {
  const sp = JSON.parse(
    fs.readFileSync(path.join(root, `src/devices/${devId}/signalPaths.json`), 'utf8')
  );
  for (const pathObj of sp.paths || []) {
    for (const st of pathObj.steps || []) {
      sigCount += 1;
      const dc = countWords(st.desc);
      assert.ok(dc >= 1 && dc <= 12, `Sinyal desc > 12 kelime (${pathObj.id}: ${dc})`);
      checkSpacingAndTone(`sig.${pathObj.id}`, st.desc);
    }
  }
}
assert.equal(sigCount, 25, `Beklenen sinyal adımı 25, bulunan ${sigCount}`);

// 5) tracks.json ve tourData.js ton kontrolü
const tracksRaw = fs.readFileSync(path.join(root, 'src/lessons/tracks.json'), 'utf8');
const tourRaw = fs.readFileSync(path.join(root, 'src/devices/howItWorks/tourData.js'), 'utf8');
assert.equal(emojiRe.test(tracksRaw), false, 'tracks.json emoji yasak');
assert.equal(/!/.test(tracksRaw), false, 'tracks.json ünlem yasak');
assert.equal(emojiRe.test(tourRaw), false, 'tourData.js emoji yasak');
assert.equal(/!/.test(tourRaw), false, 'tourData.js ünlem yasak');

// 6) Sayı+birim koruma kontrolü (yerel git `pre-text` etiketi varsa)
let numUnitChecked = false;
let numUnitMissing = [];
try {
  execFileSync('git', ['rev-parse', '--verify', 'pre-text'], { stdio: 'ignore' });
  numUnitChecked = true;
  for (const f of lessonFiles) {
    let oldJson;
    try {
      const oldRaw = execFileSync('git', ['show', `pre-text:src/lessons/data/${f}`], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      });
      oldJson = JSON.parse(oldRaw);
    } catch {
      continue;
    }
    for (const oldStep of oldJson.adimlar || []) {
      const curStep = currentStepsById.get(oldStep.id);
      if (!curStep) continue;
      const oldUnits = extractNumUnits(oldStep.metin);
      const newUnits = extractNumUnits(
        `${curStep.metin} ${curStep.aklinda_kalsin || ''} ${curStep.derin || ''}`
      );
      for (const u of oldUnits) {
        if (!newUnits.has(u)) {
          numUnitMissing.push(`${oldStep.id}: ${u}`);
        }
      }
    }
  }
} catch {
  // pre-text etiketi CI'da bulunmayabilir; opsiyonel atlanır
}
assert.equal(
  numUnitMissing.length,
  0,
  `Kaybolan teknik sayı/birim: ${numUnitMissing.join(', ')}`
);

console.log('TEXT_QUALITY_TESTS_PASSED', {
  steps: stepCount,
  terms: terms.length,
  parts: partCount,
  signalSteps: sigCount,
  longSentenceWarnings,
  numUnitChecked,
  numUnitMissing: numUnitMissing.length
});
