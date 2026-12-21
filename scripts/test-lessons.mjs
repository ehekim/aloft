/**
 * Aloft — İki Yollu Müfredat, Temel Elektrik (E1–E5), Widget ve Elektronik (Ders 0–3) Testleri
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PART_LESSON_MAP } from '../src/config/partLessonMap.js';
import { LESSON_WIDGETS } from '../src/lessons/widgets/index.js';
import { TEMEL_WIDGETS } from '../src/lessons/widgets/temel/index.js';
import { estimateLessonMinutes, countWords } from '../src/lessons/durationEstimate.js';
import { computeOhm } from '../src/lessons/widgets/waterOhmWidget.js';
import { encodeUartFrame } from '../src/lessons/widgets/uartTimingWidget.js';
import { computeLinearRegulator } from '../src/lessons/widgets/voltageRegulatorWidget.js';
import { convertSiPrefix } from '../src/lessons/widgets/temel/siPrefixWidget.js';
import { evaluateMultimeterWiring } from '../src/lessons/widgets/temel/multimeterFaultWidget.js';
import { decodeResistorBands, combineResistors } from '../src/lessons/widgets/temel/resistorColorWidget.js';
import { evaluateResistorPower } from '../src/lessons/widgets/temel/powerHeatWidget.js';
import { solveKclKvlCircuit } from '../src/lessons/widgets/temel/kclKvlWidget.js';
import { computeLoadedDivider } from '../src/lessons/widgets/temel/loadedDividerWidget.js';
import { computeBatterySag } from '../src/lessons/widgets/temel/batteryInternalRWidget.js';
import { computeRcResponse } from '../src/lessons/widgets/temel/rcCurveWidget.js';
import { computeInductorSpike } from '../src/lessons/widgets/temel/inductorSpikeWidget.js';
import { computeAcSineMetrics } from '../src/lessons/widgets/temel/acSineWidget.js';
import { computeRcLowPass } from '../src/lessons/widgets/temel/rcFilterWidget.js';
import { CALC_TEMPLATES } from '../src/lessons/calc/generators.js';

const partsData = JSON.parse(fs.readFileSync('./src/data/parts.json', 'utf8'));
const tracksData = JSON.parse(fs.readFileSync('./src/lessons/tracks.json', 'utf8'));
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

const BLOCK_ORDER = ['sezgi', 'etkilesim_ariza', 'kisa_ornekleme', 'kontrol'];
const validBlocks = new Set(BLOCK_ORDER);
const validSampleMods = new Set(['single', 'mini', 'board']);
const validConf = new Set(['yuksek', 'orta', 'dogrulanamadi']);

// tracks.json şema doğrulaması
assert.equal(Array.isArray(tracksData.yollar), true);
assert.equal(tracksData.yollar.length, 2, 'İki öğrenme yolu olmalı (temel-elektrik, elektronik)');

const trackIds = tracksData.yollar.map((t) => t.id);
assert.deepEqual(trackIds, ['temel-elektrik', 'elektronik']);

const temelTrack = tracksData.yollar[0];
const elkTrack = tracksData.yollar[1];

const upcomingModules = elkTrack.moduller.filter((m) => m.durum === 'yakinda');
assert.equal(upcomingModules.length, 11, 'Elektronik yolunda 11 Yakında/İleride modül olmalı');
for (const m of upcomingModules) {
  assert.equal(Array.isArray(m.dersler) && m.dersler.length === 0, true, `Yakında modülde sahte ders olmamalı: ${m.id}`);
}

const allActiveEntries = [];
for (const track of [temelTrack, elkTrack]) {
  for (const mod of track.moduller) {
    if (mod.durum === 'aktif') {
      for (const l of mod.dersler || []) {
        allActiveEntries.push({ trackId: track.id, ...l });
      }
    }
  }
}
assert.equal(allActiveEntries.length, 9, 'Toplam 9 aktif ders (E1-E5 + Ders 0-3) olmalı');

const lessonsById = new Map();
const usedElekWidgets = new Set();
const usedTemelWidgets = new Set();
const usedCalcTemplates = new Set();
const temelDurations = {};
let totalSteps = 0;

for (const cat of allActiveEntries) {
  const isTemel = cat.trackId === 'temel-elektrik';
  const filePath = isTemel
    ? `./src/lessons/data/temel-${cat.id}.json`
    : `./src/lessons/data/${cat.id}.json`;
  assert.equal(fs.existsSync(filePath), true, `Lazy ders dosyası eksik: ${filePath}`);
  const lesson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  lessonsById.set(lesson.id, lesson);

  assert.equal(lesson.id, cat.id);
  assert.ok(Array.isArray(lesson.adimlar) && lesson.adimlar.length > 0, `Adımlar boş olamaz: ${lesson.id}`);
  if (isTemel) {
    assert.ok(lesson.adimlar.length >= 8 && lesson.adimlar.length <= 10, `E1-E5 adım sayısı 8-10 olmalı (${lesson.adimlar.length}): ${lesson.id}`);
  }

  let sumMinutes = 0;
  let maxBlockIdx = -1;
  const seenBlocks = new Set();
  const seenStepIds = new Set();
  let bridgeSteps = 0;
  let calcQuestionsInLesson = 0;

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

    const blob = `${step.baslik} ${step.metin} ${step.uyari || ''} ${step.widget?.soru || ''} ${(step.widget?.secenekler || []).join(' ')} ${step.widget?.aciklama || ''}`;
    assert.equal(/!/.test(blob), false, `Adımda ünlem yasak: ${step.id}`);
    assert.equal(emojiRe.test(blob), false, `Adımda emoji yasak: ${step.id}`);
    assert.equal(/https?:\/\//i.test(blob), false, `Adımda harici URL yasak: ${step.id}`);

    const wc = countWords(step.metin);
    assert.ok(wc >= 18 && wc <= 240, `Kelime sayısı aralık dışı (${wc}): ${step.id}`);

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
      if (isTemel && !cat.hasBridge) {
        for (const re of forbiddenInAbstract) {
          assert.equal(re.test(blob), false, `Köprüsüz derste yasak ifade (${re}): ${step.id}`);
        }
      }
    } else if (step.blok === 'kisa_ornekleme') {
      bridgeSteps += 1;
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
      if (isTemel) {
        assert.equal(
          cat.id === 'e2' || cat.id === 'e4',
          true,
          `Temel Elektrik'te yalnızca E2 ve E4 köprü içerebilir: ${cat.id}`
        );
        assert.deepEqual(step.ornekleme.partIds, ['passive_smd']);
        assert.equal(step.temsili, true);
        assert.equal(step.ornekleme.temsili, true);
      }
    }

    if (step.widget?.type) {
      const reg = isTemel ? TEMEL_WIDGETS : LESSON_WIDGETS;
      assert.ok(reg[step.widget.type], `Kayıtsız widget (${step.widget.type}): ${step.id}`);
      if (isTemel) usedTemelWidgets.add(step.widget.type);
      else usedElekWidgets.add(step.widget.type);

      if (step.widget.type === 'miniQuiz') {
        assert.ok(Array.isArray(step.widget.secenekler) && step.widget.secenekler.length >= 2);
        assert.ok(step.widget.dogru >= 0 && step.widget.dogru < step.widget.secenekler.length);
        assert.ok(step.widget.aciklama && step.widget.aciklama.length >= 10);
      } else if (step.widget.type === 'calcPractice') {
        const list = step.widget.sorular || [];
        assert.ok(Array.isArray(list) && list.length >= 3 && list.length <= 4, `calcPractice 3-4 soru içermeli: ${step.id}`);
        for (const tpl of list) {
          assert.ok(CALC_TEMPLATES.includes(tpl), `Bilinmeyen calc şablonu (${tpl}): ${step.id}`);
          usedCalcTemplates.add(tpl);
        }
        calcQuestionsInLesson += list.length;
      }
    }
  }

  assert.equal(sumMinutes, cat.sure_dk, `Adım süreleri katalogla eşleşmeli (${sumMinutes} != ${cat.sure_dk}): ${lesson.id}`);
  assert.equal(seenBlocks.has('sezgi'), true, `Eksik blok (sezgi): ${lesson.id}`);
  assert.equal(seenBlocks.has('etkilesim_ariza'), true, `Eksik blok (etkilesim_ariza): ${lesson.id}`);
  assert.equal(seenBlocks.has('kontrol'), true, `Eksik blok (kontrol): ${lesson.id}`);

  if (cat.hasBridge) {
    assert.ok(bridgeSteps >= 1, `Köprülü derste kisa_ornekleme olmalı: ${lesson.id}`);
  } else {
    assert.equal(bridgeSteps, 0, `Köprüsüz derste kisa_ornekleme olmamalı: ${lesson.id}`);
  }

  if (isTemel) {
    assert.ok(calcQuestionsInLesson >= 3 && calcQuestionsInLesson <= 4, `E1-E5'te 3-4 hesaplama sorusu olmalı: ${lesson.id}`);
    const est = estimateLessonMinutes(lesson);
    temelDurations[lesson.id] = est.estimatedMin;
    assert.ok(
      est.estimatedMin >= 13.0 && est.estimatedMin <= 17.0,
      `Tahmini süre 13-17 dk dışında (${est.estimatedMin} dk): ${lesson.id}`
    );
  }

  for (const claim of lesson.iddialar || []) {
    assert.ok(claim.metin && claim.kaynak, `Eksik iddia alanı: ${lesson.id}`);
    assert.equal(validConf.has(claim.guven), true, `Geçersiz güven düzeyi (${claim.guven}): ${lesson.id}`);
  }
}

// Tüm 11 mevcut widget Elektronik yolunda kullanılmalı
assert.equal(Object.keys(LESSON_WIDGETS).length, 11, 'Elektronik yolunda 11 widget kayıtlı olmalı');
for (const wName of Object.keys(LESSON_WIDGETS)) {
  assert.equal(usedElekWidgets.has(wName), true, `Kullanılmayan Elektronik widget: ${wName}`);
}

// 11 yeni Temel Elektrik widget'ı + calcPractice kullanılmalı
const newTemelWidgetNames = [
  'siPrefix',
  'multimeterFault',
  'resistorColor',
  'powerHeat',
  'kclKvl',
  'loadedDivider',
  'batteryInternalR',
  'rcCurve',
  'inductorSpike',
  'acSine',
  'rcFilter',
  'calcPractice'
];
for (const wName of newTemelWidgetNames) {
  assert.equal(usedTemelWidgets.has(wName), true, `Kullanılmayan Temel Elektrik widget: ${wName}`);
}
assert.equal(usedCalcTemplates.size, 20, '20 hesaplama şablonunun tamamı E1-E5 içinde kullanılmalı');

// Ters harita doğrulaması (her parça bir kisa_ornekleme adımına bağlanmalı)
for (const [partId, entry] of Object.entries(PART_LESSON_MAP)) {
  assert.equal(validPartIds.has(partId), true, `partLessonMap bilinmeyen parça: ${partId}`);
  const l = lessonsById.get(entry.lessonId);
  assert.ok(l, `partLessonMap bilinmeyen ders: ${entry.lessonId}`);
  const targetStep = l.adimlar.find((s) => s.id === entry.bridgeStepId);
  assert.ok(targetStep, `partLessonMap bilinmeyen adım: ${entry.bridgeStepId}`);
  assert.equal(targetStep.blok, 'kisa_ornekleme', `partLessonMap hedefi kisa_ornekleme olmalı: ${entry.bridgeStepId}`);
}

// Saf widget hesap birim testleri (mevcut 3 + yeni 11)
assert.equal(computeOhm(5, 1000).currentMa, 5);
assert.equal(encodeUartFrame('A', 115200).frameBits.length, 10);
assert.equal(computeLinearRegulator(5, 3.3, 500).efficiencyPct, 66);

assert.equal(convertSiPrefix(4.7, 'k', '').result, 4700);
assert.equal(convertSiPrefix(15, 'm', '').siValue, 0.015);
assert.equal(evaluateMultimeterWiring('ammeter', 'parallel').status, 'fault');
assert.equal(evaluateMultimeterWiring('voltmeter', 'parallel').status, 'ok');
assert.equal(evaluateMultimeterWiring('ammeter', 'series').status, 'ok');
assert.equal(evaluateMultimeterWiring('voltmeter', 'series').status, 'warn');

const res47k = decodeResistorBands('sari', 'mor', 'kirmizi', 'altin');
assert.equal(res47k.resistanceOhm, 4700);
assert.equal(combineResistors(1000, 1000, 'parallel'), 500);
assert.equal(combineResistors(1000, 1000, 'series'), 2000);

assert.equal(evaluateResistorPower(12, 100, 0.25).status, 'over');
assert.equal(evaluateResistorPower(5, 1000, 0.25).status, 'ok');

const kk = solveKclKvlCircuit(12, 100, 200, 200);
assert.equal(kk.kclDiff, 0);
assert.equal(kk.kvlDiff, 0);

const divHeavy = computeLoadedDivider(10, 10000, 10000, 1000);
assert.ok(divHeavy.vLoaded < 1.0 && divHeavy.dropPct > 80);

const bat = computeBatterySag(9, 2, 7);
assert.equal(bat.currentA, 1);
assert.equal(bat.vTerminal, 7);

const rc = computeRcResponse(1000, 100e-6, 5, 'charge');
assert.ok(Math.abs(rc.tauS - 0.1) < 1e-6);
assert.ok(Math.abs(rc.vAtTau - 3.161) < 0.01);

const indNo = computeInductorSpike(0.02, 1, 100e-6, false, 12);
const indYes = computeInductorSpike(0.02, 1, 100e-6, true, 12);
assert.equal(indNo.rawSpikeV, 200);
assert.equal(indNo.safe, false);
assert.equal(indYes.peakVoltageV, 12.7);
assert.equal(indYes.safe, true);

const sine = computeAcSineMetrics(325.27, 50, 90);
assert.ok(Math.abs(sine.vRms - 230) < 0.5);
assert.equal(sine.periodMs, 20);

const lpfAtFc = computeRcLowPass(1000, 100e-9, 1591.55);
assert.ok(Math.abs(lpfAtFc.gainDb - -3.01) < 0.1);

console.log('LESSONS_TESTS_PASSED', {
  tracks: 2,
  activeLessons: allActiveEntries.length,
  upcomingModules: upcomingModules.length,
  totalSteps,
  terms: termsData.length,
  elekWidgetsUsed: usedElekWidgets.size,
  temelWidgetsUsed: usedTemelWidgets.size,
  calcTemplatesUsed: usedCalcTemplates.size,
  mappedParts: Object.keys(PART_LESSON_MAP).length,
  temelDurationsMin: temelDurations
});
