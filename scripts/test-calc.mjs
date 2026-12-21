/**
 * Aloft — Hesaplama Soruları, Formül Biçimlendirici, SI Birim ve İlerleme Taşıma Testleri
 */

import assert from 'node:assert/strict';
import { createRng, hashSeed } from '../src/lessons/calc/seededRng.js';
import { parseQuantity, formatSI } from '../src/lessons/calc/units.js';
import { formulaToHtml } from '../src/lessons/calc/formula.js';
import {
  CALC_TEMPLATES,
  generateQuestion,
  checkAnswer
} from '../src/lessons/calc/generators.js';
import {
  migrateProgressV1ToV2,
  loadProgress,
  LESSONS_PROGRESS_KEY_V1,
  LESSONS_PROGRESS_KEY
} from '../src/lessons/progressStore.js';

const emojiRe = /\p{Extended_Pictographic}/u;

// 1) Tohumlu RNG determinizmi
assert.equal(hashSeed('e1:42'), hashSeed('e1:42'));
assert.notEqual(hashSeed('e1:42'), hashSeed('e1:43'));
const r1 = createRng('aloft-seed');
const r2 = createRng('aloft-seed');
assert.deepEqual(
  [r1.next(), r1.int(1, 9), r1.pick(['a', 'b', 'c'])],
  [r2.next(), r2.int(1, 9), r2.pick(['a', 'b', 'c'])]
);

// 2) SI önek ve birim ayrıştırma / biçimlendirme
const p1 = parseQuantity('15 mA', 'A');
assert.equal(p1.ok, true);
assert.ok(Math.abs(p1.valueSI - 0.015) < 1e-9);

const p2 = parseQuantity('4,7 kΩ', 'Ω');
assert.equal(p2.ok, true);
assert.ok(Math.abs(p2.valueSI - 4700) < 1e-6);

const p3 = parseQuantity('47µF', 'F');
assert.equal(p3.ok, true);
assert.ok(Math.abs(p3.valueSI - 47e-6) < 1e-12);

const p4 = parseQuantity('1 MΩ', 'Ω');
const p5 = parseQuantity('1 mΩ', 'Ω');
assert.equal(p4.valueSI, 1e6);
assert.equal(p5.valueSI, 1e-3);

const pWrong = parseQuantity('12 V', 'A');
assert.equal(pWrong.ok, false);
assert.equal(pWrong.reason, 'wrong_unit');

assert.equal(parseQuantity('', 'V').reason, 'empty');
assert.equal(parseQuantity('abc', 'V').reason, 'invalid_number');

assert.equal(formatSI(0.015, 'A'), '15 mA');
assert.equal(formatSI(4700, 'Ω'), '4.7 kΩ');
assert.equal(formatSI(47e-6, 'F'), '47 µF');
assert.equal(formatSI(2.5e-3, 's'), '2.5 ms');
assert.equal(formatSI(120, 'Wh'), '120 Wh');
assert.equal(formatSI(2500, 'Wh'), '2.5 kWh');

// 3) Kendi formül biçimlendirici (kütüphanesiz + XSS kaçışı)
const f1 = formulaToHtml('P = I^2 * R_1');
assert.ok(f1.includes('<sup>2</sup>'));
assert.ok(f1.includes('<sub>1</sub>'));
assert.ok(f1.includes('·'));

const f2 = formulaToHtml('f_c = frac(1, 2 * pi * sqrt(L * C))');
assert.ok(f2.includes('lsn-frac'));
assert.ok(f2.includes('lsn-sqrt'));
assert.ok(f2.includes('π'));

const f3 = formulaToHtml('R_{es} approx <script>alert(1)</script>');
assert.equal(f3.includes('<script>'), false, 'HTML etiketleri kaçışlanmalı');
assert.ok(f3.includes('&lt;script&gt;'));
assert.ok(f3.includes('≈'));

// 4) 37 hesaplama şablonu: determinizm, tolerans, yaygın yanlış ve metin kuralları
assert.equal(CALC_TEMPLATES.length, 37, 'E1-E5 (20) + Elektronik M1-M6 (17) toplam 37 şablon olmalı');

let mistakesTested = 0;
for (const tpl of CALC_TEMPLATES) {
  const qA = generateQuestion(tpl, 77);
  const qB = generateQuestion(tpl, 77);
  assert.deepEqual(qA, qB, `Aynı tohum aynı soruyu üretmeli: ${tpl}`);

  // Metin temizliği (ünlem ve emoji yok)
  const blob = [
    qA.prompt,
    ...(qA.commonMistakes || []).map((m) => m.hint),
    ...(qA.steps || []).map((s) => s.text)
  ].join(' ');
  assert.equal(/!/.test(blob), false, `Hesap sorusunda ünlem yasak: ${tpl}`);
  assert.equal(emojiRe.test(blob), false, `Hesap sorusunda emoji yasak: ${tpl}`);
  assert.ok(Array.isArray(qA.steps) && qA.steps.length >= 1, `Adım adım çözüm eksik: ${tpl}`);

  // Tam doğru cevap (SI biçiminde) kabul edilmeli
  const formatted = formatSI(qA.answerSI, qA.expectedBaseUnit, { decimals: 4 });
  const okRes = checkAnswer(qA, formatted);
  assert.equal(okRes.correct, true, `Doğru cevap kabul edilmeli (${tpl}): ${formatted} -> ${JSON.stringify(okRes)}`);

  // Tolerans içi kabul (%1 sapma)
  const tolStr = formatSI(qA.answerSI * 1.005, qA.expectedBaseUnit, { decimals: 5 });
  assert.equal(checkAnswer(qA, tolStr).correct, true, `Tolerans içi değer kabul edilmeli: ${tpl}`);

  // Belirgin yanlış cevap reddedilmeli
  const badRes = checkAnswer(qA, formatSI(qA.answerSI * 3.7, qA.expectedBaseUnit, { decimals: 4 }));
  assert.equal(badRes.correct, false, `Yanlış değer reddedilmeli: ${tpl}`);

  // Yaygın hataların yakalandığını doğrula
  for (const m of qA.commonMistakes || []) {
    // Bazı yaygın hatalar doğru cevaba tesadüfen çok yakınsa atla
    if (Math.abs(m.valueSI - qA.answerSI) <= Math.max(qA.toleranceAbs, Math.abs(qA.answerSI) * (qA.toleranceRel + 0.03))) {
      continue;
    }
    const mStr = formatSI(m.valueSI, qA.expectedBaseUnit, { decimals: 5 });
    const mRes = checkAnswer(qA, mStr);
    assert.equal(mRes.correct, false, `Yaygın hata reddedilmeli (${tpl}): ${mStr}`);
    assert.ok(mRes.hint && mRes.hint.length >= 10, `Hata ipucu dolu olmalı: ${tpl}`);
    mistakesTested += 1;
  }
}

// 5) İlerleme taşıma (v1 -> v2)
const v1Sample = {
  'ders-0': { maxStep: 9, bitti: true },
  'ders-1': { maxStep: 3, bitti: false }
};
const v2 = migrateProgressV1ToV2(v1Sample);
assert.equal(v2.version, 2);
assert.deepEqual(v2.lessons['ders-0'], { maxStep: 9, bitti: true });
assert.deepEqual(v2.lessons['ders-1'], { maxStep: 3, bitti: false });

const mem = new Map();
mem.set(LESSONS_PROGRESS_KEY_V1, JSON.stringify(v1Sample));
const mockStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v))
};
const loaded = loadProgress(mockStorage);
assert.equal(loaded.version, 2);
assert.equal(loaded.lessons['ders-0'].bitti, true);
assert.equal(mem.has(LESSONS_PROGRESS_KEY), true);

console.log('CALC_TESTS_PASSED', {
  templates: CALC_TEMPLATES.length,
  mistakesTested,
  siRoundTrip: true,
  formulaEscaped: true,
  progressMigrationV1ToV2: true
});
