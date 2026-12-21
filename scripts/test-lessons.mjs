/**
 * Aloft — İki Yollu Müfredat, Temel Elektrik (E1–E5) ve Elektronik (M1–M7) Testleri
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PART_LESSON_MAP } from '../src/config/partLessonMap.js';
import { LESSON_WIDGETS } from '../src/lessons/widgets/index.js';
import { TEMEL_WIDGETS } from '../src/lessons/widgets/temel/index.js';
import { TEMEL_VISUALS } from '../src/lessons/visuals/temelVisuals.js';
import { ELEKTRONIK_VISUALS } from '../src/lessons/visuals/elektronikVisuals.js';
import { TEMEL_VISUALS_3D } from '../src/lessons/visuals3d/temel3d.js';
import { ELEKTRONIK_VISUALS_3D } from '../src/lessons/visuals3d/elektronik3d.js';
import { widgets as ELEK_WIDGETS } from '../src/lessons/tracks/elektronikTrack.js';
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
import { computeToleranceBand } from '../src/lessons/widgets/elektronik/passiveToleranceWidget.js';
import { computeLedResistor, computeDiodeIvPoint } from '../src/lessons/widgets/elektronik/diodeIvWidget.js';
import { computeBjtSwitch } from '../src/lessons/widgets/elektronik/transistorSwitchWidget.js';
import { compareLinearVsBuck } from '../src/lessons/widgets/elektronik/linearVsBuckWidget.js';
import { computeAdcQuantization } from '../src/lessons/widgets/elektronik/adcQuantWidget.js';
import { computeSensorDividerCurve } from '../src/lessons/widgets/elektronik/sensorDividerWidget.js';
import { computeUltrasonicDistance } from '../src/lessons/widgets/elektronik/ultrasonicTimingWidget.js';
import { computeMovingAverage } from '../src/lessons/widgets/elektronik/noiseAverageWidget.js';
import { evaluateHBridgeState } from '../src/lessons/widgets/elektronik/hBridgeWidget.js';
import { computePwmAverage } from '../src/lessons/widgets/elektronik/pwmDutyWidget.js';
import { computeServoAngle } from '../src/lessons/widgets/elektronik/servoPulseWidget.js';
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

const BLOCK_ORDER = ['sezgi', 'etkilesim_ariza', 'kisa_ornekleme', 'baglanti_semasi', 'kontrol'];
const validBlocks = new Set(BLOCK_ORDER);
const validSampleMods = new Set(['single', 'mini', 'board']);
const validConf = new Set(['yuksek', 'orta', 'dogrulanamadi']);

// tracks.json şema doğrulaması
assert.equal(tracksData.yollar.length, 2, 'İki öğrenme yolu olmalı');
const temelTrack = tracksData.yollar[0];
const elkTrack = tracksData.yollar[1];

const upcomingModules = elkTrack.moduller.filter((m) => m.durum === 'yakinda');
assert.equal(upcomingModules.length, 5, 'Elektronik yolunda 5 Yakında/İleride modül kalmalı');
for (const m of upcomingModules) {
  assert.equal(Array.isArray(m.dersler) && m.dersler.length === 0, true, `Yakında modülde sahte ders olmamalı: ${m.id}`);
}

const allActiveEntries = [];
for (const track of [temelTrack, elkTrack]) {
  for (const mod of track.moduller) {
    if (mod.durum === 'aktif') {
      for (const l of mod.dersler || []) {
        allActiveEntries.push({ trackId: track.id, moduleId: mod.id, ...l });
      }
    }
  }
}
assert.equal(allActiveEntries.length, 15, 'Toplam 15 aktif ders (E1-E5 + M1-M6 + Ders 0-3) olmalı');

const allActiveIds = new Set(allActiveEntries.map((e) => e.id));
const lessonsById = new Map();
const usedTemelWidgets = new Set();
const usedElekTrackWidgets = new Set();
const usedLegacyWidgets = new Set();
const usedCalcTemplates = new Set();
const temelDurations = {};
const elkDurations = {};
let totalSteps = 0;

for (const cat of allActiveEntries) {
  const isTemel = cat.trackId === 'temel-elektrik';
  const isElkNew = cat.id.startsWith('el-');
  const filePath = isTemel
    ? `./src/lessons/data/temel-${cat.id}.json`
    : `./src/lessons/data/${cat.id}.json`;
  assert.equal(fs.existsSync(filePath), true, `Lazy ders dosyası eksik: ${filePath}`);
  const lesson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  lessonsById.set(lesson.id, lesson);

  assert.equal(lesson.id, cat.id);
  assert.ok(Array.isArray(lesson.adimlar) && lesson.adimlar.length > 0);
  if (isTemel) {
    assert.ok(lesson.adimlar.length >= 8 && lesson.adimlar.length <= 10, `E1-E5 adım sayısı 8-10 olmalı: ${lesson.id}`);
  }

  let sumMinutes = 0;
  let maxBlockIdx = -1;
  const seenBlocks = new Set();
  const seenStepIds = new Set();
  let bridgeSteps = 0;
  let wiringSteps = 0;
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

    assert.ok(Number.isFinite(step.sure_dk) && step.sure_dk > 0);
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

    // Görsel ve şartname şema kapısı (yer tutucu stage3d/quizCalm yasak)
    assert.equal(step.stage3d, undefined, `Eski stage3d alanı kaldırılmalı: ${step.id}`);
    assert.ok(step.gorsel && typeof step.gorsel.id === 'string' && step.gorsel.id.length > 0, `gorsel.id eksik: ${step.id}`);
    assert.notEqual(step.gorsel.id, 'quizCalm', `quizCalm yer tutucu yasak: ${step.id}`);
    const reg = isTemel ? TEMEL_VISUALS : ELEKTRONIK_VISUALS;
    const reg3d = isTemel ? TEMEL_VISUALS_3D : ELEKTRONIK_VISUALS_3D;
    assert.equal(
      typeof reg3d[step.gorsel.id] === 'function' || typeof reg[step.gorsel.id] === 'function',
      true,
      `Kayıtsız görsel id (${step.gorsel.id}): ${step.id}`
    );
    assert.equal(typeof reg3d[step.gorsel.id], 'function', `Eksik 3B görsel (${step.gorsel.id}): ${step.id}`);
    assert.equal(typeof reg[step.gorsel.id], 'function', `Eksik 2B yedek (${step.gorsel.id}): ${step.id}`);
    const spec = step.gorsel_sartname;
    assert.ok(spec && typeof spec === 'object', `gorsel_sartname eksik: ${step.id}`);
    for (const reqKey of ['cizilen', 'canlanan', 'kontrol', 'sayilar', 'senkron_cumle']) {
      assert.ok(typeof spec[reqKey] === 'string' && spec[reqKey].trim().length > 0, `gorsel_sartname.${reqKey} eksik: ${step.id}`);
    }

    if (step.blok === 'sezgi' || step.blok === 'etkilesim_ariza') {
      assert.equal(step.ornekleme, undefined, `Soyut blokta örnekleme kancası olamaz: ${step.id}`);
      if (!isElkNew) {
        for (const re of forbiddenInAbstract) {
          assert.equal(re.test(blob), false, `Soyut adımda yasak ifade (${re}): ${step.id}`);
        }
      }
    } else if (step.blok === 'baglanti_semasi') {
      wiringSteps += 1;
      assert.equal(step.ornekleme, undefined, `Bağlantı şemasında 3B örnekleme olamaz: ${step.id}`);
      assert.equal(step.widget?.type, 'wiringDiagram', `Bağlantı şemasında wiringDiagram widget olmalı: ${step.id}`);
    } else if (step.blok === 'kontrol') {
      assert.equal(step.ornekleme, undefined, `Kontrol bloğunda örnekleme olamaz: ${step.id}`);
      if (isTemel && !cat.hasBridge) {
        for (const re of forbiddenInAbstract) {
          assert.equal(re.test(blob), false, `Köprüsüz derste yasak ifade (${re}): ${step.id}`);
        }
      }
    } else if (step.blok === 'kisa_ornekleme') {
      bridgeSteps += 1;
      assert.ok(step.ornekleme && typeof step.ornekleme === 'object');
      assert.equal(validSampleMods.has(step.ornekleme.mod), true);
      assert.ok(Array.isArray(step.ornekleme.partIds) && step.ornekleme.partIds.length > 0);
      for (const pid of step.ornekleme.partIds) {
        assert.equal(validPartIds.has(pid), true, `Geçersiz örnekleme partId (${pid}): ${step.id}`);
      }
      if (step.ornekleme.focusId) {
        assert.equal(validPartIds.has(step.ornekleme.focusId), true, `Geçersiz focusId: ${step.id}`);
      }
      if (step.ornekleme.partIds.includes('passive_smd')) {
        assert.equal(step.temsili, true);
        assert.equal(step.ornekleme.temsili, true);
      }
      if (isTemel) {
        assert.equal(cat.id === 'e2' || cat.id === 'e4', true);
        assert.deepEqual(step.ornekleme.partIds, ['passive_smd']);
      }
    }

    if (step.widget?.type) {
      const reg = isTemel ? TEMEL_WIDGETS : ELEK_WIDGETS;
      assert.ok(reg[step.widget.type], `Kayıtsız widget (${step.widget.type}): ${step.id}`);
      if (isTemel) usedTemelWidgets.add(step.widget.type);
      else usedElekTrackWidgets.add(step.widget.type);
      if (!isTemel && !isElkNew) usedLegacyWidgets.add(step.widget.type);

      if (step.widget.type === 'miniQuiz') {
        assert.ok(Array.isArray(step.widget.secenekler) && step.widget.secenekler.length >= 2);
        assert.ok(step.widget.dogru >= 0 && step.widget.dogru < step.widget.secenekler.length);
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
  assert.equal(seenBlocks.has('sezgi'), true);
  assert.equal(seenBlocks.has('etkilesim_ariza'), true);
  assert.equal(seenBlocks.has('kontrol'), true);

  if (cat.hasBridge) {
    assert.ok(bridgeSteps >= 1, `Köprülü derste kisa_ornekleme olmalı: ${lesson.id}`);
  } else {
    assert.equal(bridgeSteps, 0, `Köprüsüz derste kisa_ornekleme olmamalı: ${lesson.id}`);
  }

  if (cat.id === 'el-3' || cat.id === 'el-5' || cat.id === 'el-6') {
    assert.equal(wiringSteps, 1, `Bağlantı şemalı derste tam 1 baglanti_semasi olmalı: ${cat.id}`);
  }

  if (lesson.onkosul_link?.lessonId) {
    assert.equal(allActiveIds.has(lesson.onkosul_link.lessonId), true, `Geçersiz onkosul_link: ${lesson.id}`);
  }
  for (const df of lesson.daha_fazlasi || []) {
    assert.equal(allActiveIds.has(df.lessonId), true, `Geçersiz daha_fazlasi: ${lesson.id} -> ${df.lessonId}`);
  }

  if (isTemel) {
    assert.ok(calcQuestionsInLesson >= 3 && calcQuestionsInLesson <= 4);
    const est = estimateLessonMinutes(lesson);
    temelDurations[lesson.id] = est.estimatedMin;
    assert.ok(est.estimatedMin >= 13.0 && est.estimatedMin <= 17.0, `E1-E5 süre 13-17 dk dışı (${est.estimatedMin}): ${lesson.id}`);
  } else if (isElkNew) {
    assert.ok(calcQuestionsInLesson >= 3 && calcQuestionsInLesson <= 4, `M1-M6 3-4 hesaplama sorusu içermeli: ${lesson.id}`);
    const est = estimateLessonMinutes(lesson);
    elkDurations[lesson.id] = est.estimatedMin;
    assert.ok(est.estimatedMin >= 14.0 && est.estimatedMin <= 21.0, `M1-M6 süre 14-21 dk dışı (${est.estimatedMin}): ${lesson.id}`);
  }

  for (const claim of lesson.iddialar || []) {
    assert.ok(claim.metin && claim.kaynak);
    assert.equal(validConf.has(claim.guven), true);
  }
}

// Modül 7 çapraz bağlantı doğrulaması
const mcuMod = elkTrack.moduller.find((m) => m.id === 'mikrodenetleyici-esp32');
assert.ok(mcuMod.ozet && Array.isArray(mcuMod.capraz_baglantilar) && mcuMod.capraz_baglantilar.length >= 6);
for (const lk of mcuMod.capraz_baglantilar) {
  assert.equal(allActiveIds.has(lk.lessonId), true, `Geçersiz M7 çapraz link: ${lk.lessonId}`);
}

// Widget kapsama
for (const wName of Object.keys(LESSON_WIDGETS)) {
  assert.equal(usedLegacyWidgets.has(wName), true, `Kullanılmayan ESP32 widget: ${wName}`);
}
for (const wName of Object.keys(TEMEL_WIDGETS)) {
  assert.equal(usedTemelWidgets.has(wName), true, `Kullanılmayan Temel widget: ${wName}`);
}
assert.equal(usedCalcTemplates.size, 37, '37 hesaplama şablonunun tamamı kullanılmalı');

// Ters harita doğrulaması
for (const [partId, entry] of Object.entries(PART_LESSON_MAP)) {
  assert.equal(validPartIds.has(partId), true);
  const l = lessonsById.get(entry.lessonId);
  assert.ok(l);
  const targetStep = l.adimlar.find((s) => s.id === entry.bridgeStepId);
  assert.ok(targetStep && targetStep.blok === 'kisa_ornekleme');
}

// Saf widget hesap birim testleri (Temel + Elektronik)
assert.equal(computeOhm(5, 1000).currentMa, 5);
assert.equal(encodeUartFrame('A', 115200).frameBits.length, 10);
assert.equal(computeLinearRegulator(5, 3.3, 500).efficiencyPct, 66);
assert.equal(convertSiPrefix(4.7, 'k', '').result, 4700);
assert.equal(evaluateMultimeterWiring('ammeter', 'parallel').status, 'fault');
assert.equal(decodeResistorBands('sari', 'mor', 'kirmizi', 'altin').resistanceOhm, 4700);
assert.equal(combineResistors(1000, 1000, 'parallel'), 500);
assert.equal(evaluateResistorPower(12, 100, 0.25).status, 'over');
assert.equal(solveKclKvlCircuit(12, 100, 200, 200).kclDiff, 0);
assert.ok(computeLoadedDivider(10, 10000, 10000, 1000).dropPct > 80);
assert.equal(computeBatterySag(9, 2, 7).vTerminal, 7);
assert.ok(Math.abs(computeRcResponse(1000, 100e-6, 5, 'charge').tauS - 0.1) < 1e-6);
assert.equal(computeInductorSpike(0.02, 1, 100e-6, true, 12).peakVoltageV, 12.7);
assert.ok(Math.abs(computeAcSineMetrics(325.27, 50, 90).vRms - 230) < 0.5);
assert.ok(Math.abs(computeRcLowPass(1000, 100e-9, 1591.55).gainDb - -3.01) < 0.1);

// Elektronik yeni saf hesap testleri
const tol = computeToleranceBand(10000, 5, 0.5, 3.3);
assert.equal(tol.minOhm, 9500);
assert.equal(tol.maxOhm, 10500);
assert.equal(tol.potOutV, 1.65);

const ledR = computeLedResistor(5, 2, 15);
assert.equal(ledR.ok, true);
assert.equal(ledR.resistanceOhm, 200);
assert.ok(computeDiodeIvPoint(0.9, 0.7) > computeDiodeIvPoint(0.3, 0.7));

const bjt = computeBjtSwitch(3.3, 12, 200, 'bjt', 20);
assert.equal(bjt.safe, true);
assert.equal(bjt.resistorOhm, 260);
assert.equal(computeBjtSwitch(3.3, 12, 200, 'direct').safe, false);

const lb = compareLinearVsBuck(12, 3.3, 500, 0.88);
assert.equal(lb.linear.heatW, 4.35);
assert.ok(lb.buck.heatW < lb.linear.heatW * 0.1);

const adc = computeAdcQuantization(1.65, 3.3, 12);
assert.equal(adc.levels, 4096);
assert.ok(Math.abs(adc.lsbMv - 0.806) < 0.01);

const ntcCold = computeSensorDividerCurve('ntc', 0, 3.3, 10000);
const ntcHot = computeSensorDividerCurve('ntc', 60, 3.3, 10000);
assert.ok(ntcCold.rSensorOhm > ntcHot.rSensorOhm);

const usDist = computeUltrasonicDistance(5831, 343);
assert.ok(Math.abs(usDist.distanceM - 1.0) < 0.01);
assert.equal(usDist.inRange, true);

const avg = computeMovingAverage([10, 20, 30, 40], 2);
assert.deepEqual(avg, [10, 15, 25, 35]);

assert.equal(evaluateHBridgeState('shoot').safe, false);
assert.equal(evaluateHBridgeState('forward').safe, true);
assert.equal(computePwmAverage(12, 25).vAvg, 3);
assert.equal(computeServoAngle(1.5, 20).angleDeg, 90);
assert.equal(computeServoAngle(1.0, 20).dutyPct, 5);

console.log('LESSONS_TESTS_PASSED', {
  tracks: 2,
  activeLessons: allActiveEntries.length,
  upcomingModules: upcomingModules.length,
  totalSteps,
  terms: termsData.length,
  calcTemplatesUsed: usedCalcTemplates.size,
  mappedParts: Object.keys(PART_LESSON_MAP).length,
  temelDurationsMin: temelDurations,
  elkDurationsMin: elkDurations
});
