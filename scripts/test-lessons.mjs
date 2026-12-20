/**
 * Aloft — 15 dk 4 Bloklu Dersler Şema, İçerik Kuralları ve Hesap Birim Testleri
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PART_LESSON_MAP } from '../src/config/partLessonMap.js';
import { LESSON_WIDGETS } from '../src/lessons/widgets/index.js';
import { computeOhm } from '../src/lessons/widgets/waterOhmWidget.js';
import { encodeUartFrame } from '../src/lessons/widgets/uartTimingWidget.js';
import { computeLinearRegulator } from '../src/lessons/widgets/voltageRegulatorWidget.js';

const partsData = JSON.parse(fs.readFileSync('./src/data/parts.json', 'utf8'));
const catalogData = JSON.parse(fs.readFileSync('./src/lessons/catalog.json', 'utf8'));
const termsData = JSON.parse(fs.readFileSync('./src/lessons/terimler.json', 'utf8'));

// Tüm parça id'lerini topla
const validPartIds = new Set();
const walkParts = (n) => {
  validPartIds.add(n.id);
  for (const c of n.cocuklar || []) walkParts(c);
};
walkParts(partsData);

// Sözlük kontrolü
const termIds = new Set();
const emojiRe = /\p{Extended_Pictographic}/u;
for (const t of termsData) {
  assert.ok(t.id && !termIds.has(t.id), `Yinelenen/eksik terim id: ${t.id}`);
  termIds.add(t.id);
  assert.ok(t.terim && t.kisa, `Eksik terim açıklaması: ${t.id}`);
  assert.ok(typeof t.en === 'string' && t.en.trim().length > 0, `Eksik İngilizce karşılık (en): ${t.id}`);
  assert.equal(/[!]/.test(`${t.terim} ${t.en} ${t.kisa} ${t.ornek || ''}`), false, `Terimde ünlem yasak: ${t.id}`);
  assert.equal(emojiRe.test(`${t.terim} ${t.en} ${t.kisa} ${t.ornek || ''}`), false, `Terimde emoji yasak: ${t.id}`);
}

const forbiddenInAbstract = [
  /esp32/i,
  /wroom/i,
  /cp2102/i,
  /ams1117/i,
  /devkit/i,
  ...Array.from(validPartIds).map((id) => new RegExp(`\\b${id}\\b`, 'i'))
];

const countWords = (s) =>
  String(s || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

const BLOCK_ORDER = ['sezgi', 'etkilesim_ariza', 'kisa_ornekleme', 'kontrol'];
const validBlocks = new Set(BLOCK_ORDER);
const validSampleMods = new Set(['single', 'mini', 'board']);
const validConf = new Set(['yuksek', 'orta', 'dogrulanamadi']);

assert.equal(Array.isArray(catalogData.dersler), true);
assert.equal(catalogData.dersler.length, 4, 'catalog.json içinde Ders 0-3 (toplam 4 ders) olmalı');

const lessonsById = new Map();
const usedWidgets = new Set();
let totalSteps = 0;

for (const cat of catalogData.dersler) {
  assert.equal(cat.sure_dk, 15, `Katalog süresi 15 dk olmalı: ${cat.id}`);
  const filePath = `./src/lessons/data/${cat.id}.json`;
  assert.equal(fs.existsSync(filePath), true, `Lazy ders dosyası eksik: ${filePath}`);
  const lesson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  lessonsById.set(lesson.id, lesson);

  assert.equal(lesson.id, cat.id);
  assert.equal(lesson.sure_dk, 15, `Ders süresi 15 dk olmalı: ${lesson.id}`);
  assert.ok(Array.isArray(lesson.adimlar) && lesson.adimlar.length > 0, `Adımlar boş olamaz: ${lesson.id}`);

  let sumMinutes = 0;
  let maxBlockIdx = -1;
  const seenBlocks = new Set();
  const seenStepIds = new Set();

  for (const step of lesson.adimlar) {
    totalSteps += 1;
    assert.ok(step.id && !seenStepIds.has(step.id), `Yinelenen/eksik adım id: ${step.id}`);
    seenStepIds.add(step.id);

    assert.equal(validBlocks.has(step.blok), true, `Geçersiz blok (${step.blok}): ${step.id}`);
    const bIdx = BLOCK_ORDER.indexOf(step.blok);
    assert.ok(bIdx >= maxBlockIdx, `Blok sırası bozuk (${step.blok}): ${step.id}`);
    maxBlockIdx = bIdx;
    seenBlocks.add(step.blok);

    assert.ok(Number.isFinite(step.sure_dk) && step.sure_dk > 0, `Geçersiz sure_dk: ${step.id}`);
    sumMinutes += step.sure_dk;

    const blob = `${step.baslik} ${step.metin} ${step.widget?.soru || ''} ${(step.widget?.secenekler || []).join(' ')} ${step.widget?.aciklama || ''}`;
    assert.equal(/!/.test(blob), false, `Adımda ünlem yasak: ${step.id}`);
    assert.equal(emojiRe.test(blob), false, `Adımda emoji yasak: ${step.id}`);
    assert.equal(/https?:\/\//i.test(blob), false, `Adımda harici URL yasak: ${step.id}`);

    const wc = countWords(step.metin);
    assert.ok(wc >= 20 && wc <= 240, `Kelime sayısı aralık dışı (${wc}): ${step.id}`);

    for (const tid of step.terimler || []) {
      assert.equal(termIds.has(tid), true, `Bilinmeyen terim (${tid}): ${step.id}`);
    }

    if (step.blok === 'sezgi' || step.blok === 'etkilesim_ariza') {
      assert.equal(step.ornekleme, undefined, `Soyut blokta örnekleme kancası olamaz: ${step.id}`);
      for (const re of forbiddenInAbstract) {
        assert.equal(re.test(blob), false, `Soyut adımda yasak ifade (${re}): ${step.id}`);
      }
    } else if (step.blok === 'kontrol') {
      assert.equal(step.ornekleme, undefined, `Kontrol bloğunda örnekleme kancası olamaz: ${step.id}`);
    } else if (step.blok === 'kisa_ornekleme') {
      assert.ok(step.ornekleme && typeof step.ornekleme === 'object', `Örnekleme nesnesi eksik: ${step.id}`);
      assert.equal(validSampleMods.has(step.ornekleme.mod), true, `Geçersiz örnekleme modu: ${step.id}`);
      assert.ok(Array.isArray(step.ornekleme.partIds) && step.ornekleme.partIds.length > 0, `partIds boş: ${step.id}`);
      for (const pid of step.ornekleme.partIds) {
        assert.equal(validPartIds.has(pid), true, `Geçersiz örnekleme partId (${pid}): ${step.id}`);
      }
      if (step.ornekleme.focusId) {
        assert.equal(validPartIds.has(step.ornekleme.focusId), true, `Geçersiz focusId: ${step.id}`);
      }
      for (const pid of step.ornekleme.showPath?.partIds || []) {
        assert.equal(validPartIds.has(pid), true, `Geçersiz showPath partId (${pid}): ${step.id}`);
      }
      if (step.ornekleme.partIds.includes('passive_smd')) {
        assert.equal(step.temsili, true, 'passive_smd adımı temsili:true olmalı');
        assert.equal(step.ornekleme.temsili, true, 'passive_smd örnekleme temsili:true olmalı');
      }
    }

    if (step.widget?.type) {
      assert.ok(LESSON_WIDGETS[step.widget.type], `Kayıtsız widget (${step.widget.type}): ${step.id}`);
      usedWidgets.add(step.widget.type);
      if (step.widget.type === 'miniQuiz') {
        assert.ok(Array.isArray(step.widget.secenekler) && step.widget.secenekler.length >= 2);
        assert.ok(step.widget.dogru >= 0 && step.widget.dogru < step.widget.secenekler.length);
        assert.ok(step.widget.aciklama && step.widget.aciklama.length >= 10);
      }
    }
  }

  assert.equal(sumMinutes, 15, `Adım süreleri toplamı 15 dk olmalı (${sumMinutes}): ${lesson.id}`);
  for (const bk of BLOCK_ORDER) {
    assert.equal(seenBlocks.has(bk), true, `Eksik blok (${bk}): ${lesson.id}`);
  }

  for (const claim of lesson.iddialar || []) {
    assert.ok(claim.metin && claim.kaynak, `Eksik iddia alanı: ${lesson.id}`);
    assert.equal(validConf.has(claim.guven), true, `Geçersiz güven düzeyi (${claim.guven}): ${lesson.id}`);
  }
}

// 11 widget'ın tamamı müfredatta kullanılmış olmalı
assert.equal(Object.keys(LESSON_WIDGETS).length, 11, '11 widget kayıtlı olmalı');
for (const wName of Object.keys(LESSON_WIDGETS)) {
  assert.equal(usedWidgets.has(wName), true, `Kullanılmayan widget: ${wName}`);
}

// Ters harita doğrulaması (her parça bir kisa_ornekleme adımına bağlanmalı)
for (const [partId, entry] of Object.entries(PART_LESSON_MAP)) {
  assert.equal(validPartIds.has(partId), true, `partLessonMap bilinmeyen parça: ${partId}`);
  const l = lessonsById.get(entry.lessonId);
  assert.ok(l, `partLessonMap bilinmeyen ders: ${entry.lessonId}`);
  const targetStep = l.adimlar.find((s) => s.id === entry.bridgeStepId);
  assert.ok(targetStep, `partLessonMap bilinmeyen adım: ${entry.bridgeStepId}`);
  assert.equal(targetStep.blok, 'kisa_ornekleme', `partLessonMap hedefi kisa_ornekleme olmalı: ${entry.bridgeStepId}`);
}

// Saf widget hesap birim testleri
const ohm = computeOhm(5, 1000);
assert.equal(ohm.currentMa, 5);
assert.equal(ohm.powerW, 0.025);

const uart = encodeUartFrame('A', 115200);
assert.equal(uart.ascii, 65);
assert.equal(uart.startBit, 0);
assert.equal(uart.stopBit, 1);
assert.deepEqual(uart.dataBits, [1, 0, 0, 0, 0, 0, 1, 0]);
assert.equal(uart.frameBits.length, 10);
assert.ok(Math.abs(uart.bitDurationUs - 8.68) < 0.05);

const reg = computeLinearRegulator(5, 3.3, 500);
assert.equal(reg.dropV, 1.7);
assert.equal(reg.heatW, 0.85);
assert.equal(reg.efficiencyPct, 66);

console.log('LESSONS_TESTS_PASSED', {
  lessons: catalogData.dersler.length,
  totalSteps,
  terms: termsData.length,
  widgetsUsed: usedWidgets.size,
  mappedParts: Object.keys(PART_LESSON_MAP).length,
  ohmSampleMa: ohm.currentMa,
  uartBitUs: uart.bitDurationUs,
  regulatorHeatW: reg.heatW
});
