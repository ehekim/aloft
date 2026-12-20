/**
 * Aloft — Dersler Şema, İçerik Kuralları ve Widget Hesap Birim Testleri
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PART_LESSON_MAP } from '../src/config/partLessonMap.js';
import { LESSON_WIDGETS } from '../src/lessons/widgets/index.js';
import { computeOhm } from '../src/lessons/widgets/waterOhmWidget.js';
import { encodeUartFrame } from '../src/lessons/widgets/uartTimingWidget.js';
import { computeLinearRegulator } from '../src/lessons/widgets/voltageRegulatorWidget.js';

const partsData = JSON.parse(fs.readFileSync('./src/data/parts.json', 'utf8'));
const lessonsData = JSON.parse(fs.readFileSync('./src/lessons/lessons.json', 'utf8'));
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
  assert.equal(/[!]/.test(`${t.terim} ${t.kisa} ${t.ornek || ''}`), false, `Terimde ünlem yasak: ${t.id}`);
  assert.equal(emojiRe.test(`${t.terim} ${t.kisa} ${t.ornek || ''}`), false, `Terimde emoji yasak: ${t.id}`);
}

const forbiddenInTopic = [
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

const validConf = new Set(['yuksek', 'orta', 'dogrulanamadi']);
const validCommands = new Set(['focus', 'highlight', 'setExplode', 'showPath', 'clearPath', 'reassemble', 'reset']);
const lessonsById = new Map();
const usedWidgets = new Set();

assert.equal(Array.isArray(lessonsData.dersler), true);
assert.equal(lessonsData.dersler.length, 4, 'Ders 0-3 (toplam 4 ders) olmalı');

for (const lesson of lessonsData.dersler) {
  lessonsById.set(lesson.id, lesson);
  assert.ok(Array.isArray(lesson.konu_adimlari) && lesson.konu_adimlari.length > 0);
  assert.ok(Array.isArray(lesson.karta_bagla_adimlari) && lesson.karta_bagla_adimlari.length > 0);

  // 1) KONU ADIMLARI (ESP32 / parça id / sahne komutu YASAK)
  for (const step of lesson.konu_adimlari) {
    assert.equal(step.komutlar, undefined, `Konu adımında sahne komutu olamaz: ${step.id}`);
    assert.equal(step.parca_id, undefined, `Konu adımında parça id olamaz: ${step.id}`);

    const blob = `${step.baslik} ${step.metin} ${step.widget?.soru || ''} ${(step.widget?.secenekler || []).join(' ')} ${step.widget?.aciklama || ''}`;
    for (const re of forbiddenInTopic) {
      assert.equal(re.test(blob), false, `Konu adımında yasak ifade (${re}): ${step.id}`);
    }
    assert.equal(/!/.test(blob), false, `Konu adımında ünlem yasak: ${step.id}`);
    assert.equal(emojiRe.test(blob), false, `Konu adımında emoji yasak: ${step.id}`);
    assert.equal(/https?:\/\//i.test(blob), false, `Konu adımında harici URL yasak: ${step.id}`);

    const wc = countWords(step.metin);
    assert.ok(wc >= 30 && wc <= 320, `Konu kelime sayısı aralık dışı (${wc}): ${step.id}`);

    for (const tid of step.terimler || []) {
      assert.equal(termIds.has(tid), true, `Bilinmeyen terim (${tid}): ${step.id}`);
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

  // 2) KÖPRÜ ADIMLARI
  for (const step of lesson.karta_bagla_adimlari) {
    assert.ok(validPartIds.has(step.parca_id), `Geçersiz parça id (${step.parca_id}): ${step.id}`);
    const blob = `${step.baslik} ${step.metin}`;
    assert.equal(/!/.test(blob), false, `Köprü adımında ünlem yasak: ${step.id}`);
    assert.equal(emojiRe.test(blob), false, `Köprü adımında emoji yasak: ${step.id}`);
    assert.equal(/https?:\/\//i.test(blob), false, `Köprü adımında harici URL yasak: ${step.id}`);

    const wc = countWords(step.metin);
    assert.ok(wc >= 30 && wc <= 320, `Köprü kelime sayısı aralık dışı (${wc}): ${step.id}`);

    if (step.parca_id === 'passive_smd') {
      assert.equal(step.temsili, true, 'passive_smd adımı temsili:true olarak işaretlenmeli');
    }

    for (const tid of step.terimler || []) {
      assert.equal(termIds.has(tid), true, `Bilinmeyen terim (${tid}): ${step.id}`);
    }

    for (const cmd of step.komutlar || []) {
      assert.equal(validCommands.has(cmd.cmd), true, `Geçersiz sahne komutu (${cmd.cmd}): ${step.id}`);
      if (cmd.partId) assert.equal(validPartIds.has(cmd.partId), true, `Geçersiz komut parça id (${cmd.partId})`);
      for (const pid of cmd.partIds || []) {
        assert.equal(validPartIds.has(pid), true, `Geçersiz showPath parça id (${pid})`);
      }
    }

    if (step.widget?.type) {
      assert.ok(LESSON_WIDGETS[step.widget.type], `Kayıtsız widget (${step.widget.type}): ${step.id}`);
      usedWidgets.add(step.widget.type);
    }
  }

  // 3) İDDİALAR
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

// Ters harita doğrulaması
for (const [partId, entry] of Object.entries(PART_LESSON_MAP)) {
  assert.equal(validPartIds.has(partId), true, `partLessonMap bilinmeyen parça: ${partId}`);
  const l = lessonsById.get(entry.lessonId);
  assert.ok(l, `partLessonMap bilinmeyen ders: ${entry.lessonId}`);
  assert.ok(
    l.karta_bagla_adimlari.some((s) => s.id === entry.bridgeStepId),
    `partLessonMap bilinmeyen köprü adımı: ${entry.bridgeStepId}`
  );
}

// Saf widget hesap birim testleri
const ohm = computeOhm(5, 1000);
assert.equal(ohm.currentMa, 5);
assert.equal(ohm.powerW, 0.025);

const uart = encodeUartFrame('A', 115200);
assert.equal(uart.ascii, 65);
assert.equal(uart.startBit, 0);
assert.equal(uart.stopBit, 1);
assert.deepEqual(uart.dataBits, [1, 0, 0, 0, 0, 0, 1, 0]); // LSB-first 0x41
assert.equal(uart.frameBits.length, 10);
assert.ok(Math.abs(uart.bitDurationUs - 8.68) < 0.05);

const reg = computeLinearRegulator(5, 3.3, 500);
assert.equal(reg.dropV, 1.7);
assert.equal(reg.heatW, 0.85);
assert.equal(reg.efficiencyPct, 66);

console.log('LESSONS_TESTS_PASSED', {
  lessons: lessonsData.dersler.length,
  terms: termsData.length,
  widgetsUsed: usedWidgets.size,
  mappedParts: Object.keys(PART_LESSON_MAP).length,
  ohmSampleMa: ohm.currentMa,
  uartBitUs: uart.bitDurationUs,
  regulatorHeatW: reg.heatW
});
