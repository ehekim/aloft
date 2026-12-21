/**
 * Aloft — Tohumlu Hesaplama Sorusu Üreticileri ve Denetleyicisi (E1–E5)
 *
 * Tüm üreticiler ve `checkAnswer` saf fonksiyondur; birim testlerle doğrulanır.
 * İçeriklerde ünlem ve emoji kullanılmaz.
 */

import { createRng } from './seededRng.js';
import { parseQuantity, formatSI } from './units.js';

function approxRel(a, b, rel = 0.03, abs = 0) {
  const diff = Math.abs(a - b);
  return diff <= Math.max(abs, Math.abs(b) * rel);
}

const TEMPLATES = {
  // --- E1: Büyüklükler ve güvenlik ---
  e1_charge_current: (rng) => {
    const qC = rng.pick([6, 9, 12, 15, 18, 24, 30]);
    const tS = rng.pick([3, 4, 5, 6, 10]);
    const iA = qC / tS;
    return {
      prompt: `Bir iletkenden ${tS} saniyede ${qC} C yük geçtiğine göre ortalama akım kaç amperdir?`,
      formula: 'I = frac(Q, t)',
      expectedBaseUnit: 'A',
      defaultInputUnit: 'A',
      answerSI: iA,
      toleranceRel: 0.02,
      toleranceAbs: 0.02,
      commonMistakes: [
        { valueSI: qC * tS, hint: 'Yük ile süreyi çarpmış olabilirsin. Akım yükün zamana bölümüdür.' },
        { valueSI: tS / qC, hint: 'Süreyi yüke bölmüşsün. Pay kısmında yük (Q), paydada zaman (t) olmalı.' }
      ],
      steps: [
        { text: 'Akım, birim zamanda geçen yük miktarıdır.', formula: 'I = frac(Q, t)' },
        { text: 'Verilen değerleri yerine koy.', formula: `I = frac(${qC} C, ${tS} s) = ${formatSI(iA, 'A')}` }
      ]
    };
  },
  e1_power_vi: (rng) => {
    const v = rng.pick([5, 9, 12, 24]);
    const iMa = rng.pick([100, 150, 200, 250, 400, 500]);
    const iA = iMa / 1000;
    const pW = v * iA;
    return {
      prompt: `${v} V ile beslenen bir devreden ${iMa} mA akım geçiyorsa harcanan elektriksel güç nedir?`,
      formula: 'P = V * I',
      expectedBaseUnit: 'W',
      defaultInputUnit: 'W',
      answerSI: pW,
      toleranceRel: 0.02,
      toleranceAbs: 0.01,
      commonMistakes: [
        { valueSI: v * iMa, hint: 'Akımı mA olarak bırakıp çarpmışsın. Önce 1000 bölüp ampere çevirmelisin.' },
        { valueSI: v / iA, hint: 'Gerilimi akıma bölerek direnç bulmuşsun. Güç için çarpma gerekir.' }
      ],
      steps: [
        { text: 'Önce akımı amper birimine çevir.', formula: `I = ${iMa} mA = ${iA} A` },
        { text: 'Gerilim ile akımı çarp.', formula: `P = ${v} V * ${iA} A = ${formatSI(pW, 'W')}` }
      ]
    };
  },
  e1_energy_wh: (rng) => {
    const pW = rng.pick([10, 15, 20, 40, 60]);
    const hours = rng.pick([2, 3, 4, 5, 6]);
    const wh = pW * hours;
    return {
      prompt: `${pW} W gücündeki bir lamba ${hours} saat boyunca çalışırsa kaç Wh enerji tüketir?`,
      formula: 'E = P * t',
      expectedBaseUnit: 'Wh',
      defaultInputUnit: 'Wh',
      answerSI: wh,
      toleranceRel: 0.02,
      toleranceAbs: 0.1,
      commonMistakes: [
        { valueSI: pW / hours, hint: 'Gücü zamana bölmüşsün. Enerji güç ile çalışma süresinin çarpımıdır.' },
        { valueSI: pW * hours * 60, hint: 'Saati dakikaya çevirip çarpmışsın. Wh için süre saat olarak kalmalı.' }
      ],
      steps: [
        { text: 'Enerji, gücün süre boyunca birikmesidir.', formula: 'E = P * t' },
        { text: 'Değerleri saat cinsinden çarp.', formula: `E = ${pW} W * ${hours} h = ${formatSI(wh, 'Wh')}` }
      ]
    };
  },
  e1_si_convert: (rng) => {
    const kOhm = rng.pick([1.2, 2.2, 3.3, 4.7, 6.8, 10]);
    const ohm = kOhm * 1000;
    return {
      prompt: `${kOhm} kΩ direncin temel birim (Ω) cinsinden değeri kaç ohm eder?`,
      formula: '1 kΩ = 10^3 Ω',
      expectedBaseUnit: 'Ω',
      defaultInputUnit: 'Ω',
      answerSI: ohm,
      toleranceRel: 0.01,
      toleranceAbs: 1,
      commonMistakes: [
        { valueSI: kOhm * 100, hint: 'kilo (k) öneki 100 değil 1000 çarpanını temsil eder.' },
        { valueSI: kOhm / 1000, hint: 'kΩ biriminden Ω birimine geçerken bölmek yerine 1000 ile çarpmalısın.' }
      ],
      steps: [
        { text: 'kilo (k) SI öneki 1000 anlamına gelir.', formula: `${kOhm} * 10^3 = ${ohm} Ω` }
      ]
    };
  },

  // --- E2: Direnç ve Ohm kanunu ---
  e2_ohm_current: (rng) => {
    const v = rng.pick([5, 9, 12, 15]);
    const rOhm = rng.pick([250, 300, 400, 500, 1000, 2000]);
    const iA = v / rOhm;
    return {
      prompt: `${v} V kaynak ve ${formatSI(rOhm, 'Ω')} dirençten oluşan basit devrede akım kaç mA olur?`,
      formula: 'I = frac(V, R)',
      expectedBaseUnit: 'A',
      defaultInputUnit: 'mA',
      answerSI: iA,
      toleranceRel: 0.03,
      toleranceAbs: 0.0002,
      commonMistakes: [
        { valueSI: (v / rOhm) * 1000, hint: 'Birimi kontrol et. Amper değerini mA olarak yazdıysan yanına mA eklemeyi unutma.' },
        { valueSI: rOhm / v / 1000, hint: 'R/V hesabı yapmışsın. Ohm kanununda akım V/R ile bulunur.' }
      ],
      steps: [
        { text: 'Ohm kanunu ile akımı amper olarak hesapla.', formula: `I = frac(${v} V, ${rOhm} Ω) = ${iA.toFixed(4)} A` },
        { text: 'Miliamper için 1000 ile çarp.', formula: `I = ${formatSI(iA, 'A')}` }
      ]
    };
  },
  e2_resistivity: (rng) => {
    const lenM = rng.pick([10, 20, 50, 100]);
    const areaMm2 = rng.pick([0.5, 1, 2]);
    // Bakır özdirenci ~0.0172 Ω·mm²/m
    const rho = 0.0172;
    const rOhm = (rho * lenM) / areaMm2;
    return {
      prompt: `Özdirenci ρ = 0.0172 Ω·mm²/m olan ${lenM} m uzunluğunda ve ${areaMm2} mm² kesitli bakır telin direnci kaç Ω olur?`,
      formula: 'R = rho * frac(L, A)',
      expectedBaseUnit: 'Ω',
      defaultInputUnit: 'Ω',
      answerSI: rOhm,
      toleranceRel: 0.04,
      toleranceAbs: 0.02,
      commonMistakes: [
        { valueSI: rho * lenM * areaMm2, hint: 'Kesit alanıyla çarpmışsın. Tel kalınlaştıkça direnç azalır, bu yüzden A paydadadır.' },
        { valueSI: (rho * areaMm2) / lenM, hint: 'Uzunluk ve kesiti ters koymuşsun. L pay kısmında, A payda kısmında olmalıdır.' }
      ],
      steps: [
        { text: 'Özdirenç formülünü kullan.', formula: 'R = rho * frac(L, A)' },
        { text: 'Birimler uyumlu (m ve mm²) olduğundan doğrudan yerine yaz.', formula: `R = 0.0172 * frac(${lenM}, ${areaMm2}) approx ${formatSI(rOhm, 'Ω')}` }
      ]
    };
  },
  e2_series_parallel: (rng) => {
    const [r1, r2] = rng.pick([
      [1000, 1000],
      [600, 300],
      [1000, 250],
      [400, 400],
      [1200, 400]
    ]);
    const req = (r1 * r2) / (r1 + r2);
    return {
      prompt: `${r1} Ω ve ${r2} Ω değerindeki iki direnç paralel bağlanırsa eşdeğer direnç kaç Ω olur?`,
      formula: 'R_{es} = frac(R_1 * R_2, R_1 + R_2)',
      expectedBaseUnit: 'Ω',
      defaultInputUnit: 'Ω',
      answerSI: req,
      toleranceRel: 0.02,
      toleranceAbs: 1,
      commonMistakes: [
        { valueSI: r1 + r2, hint: 'Dirençleri toplamışsın; bu seri bağlama hesabıdır. Paralelde eşdeğer en küçük dirençten de küçüktür.' },
        { valueSI: (r1 + r2) / 2, hint: 'Aritmetik ortalama almışsın. Paralel formülde çarpım bölü toplam kullanılır.' }
      ],
      steps: [
        { text: 'İki paralel direnç için çarpım/toplam kuralını uygula.', formula: `R_{es} = frac(${r1} * ${r2}, ${r1} + ${r2})` },
        { text: 'Sonucu hesapla.', formula: `R_{es} = frac(${r1 * r2}, ${r1 + r2}) = ${formatSI(req, 'Ω')}` }
      ]
    };
  },
  e2_resistor_power: (rng) => {
    const iMa = rng.pick([20, 30, 40, 50, 100]);
    const rOhm = rng.pick([100, 220, 330, 470]);
    const iA = iMa / 1000;
    const pW = iA * iA * rOhm;
    return {
      prompt: `${rOhm} Ω dirençten ${iMa} mA akım geçiyor. Direnç üzerinde harcanan güç kaç mW olur?`,
      formula: 'P = I^2 * R',
      expectedBaseUnit: 'W',
      defaultInputUnit: 'mW',
      answerSI: pW,
      toleranceRel: 0.03,
      toleranceAbs: 0.002,
      commonMistakes: [
        { valueSI: iA * rOhm * 0.001, hint: 'Akımın karesini almayı unutmuşsun; V = I·R bulmuşsun. Güçte I² vardır.' },
        { valueSI: iMa * iMa * rOhm * 0.001, hint: 'Akımı ampere çevirmeden karesini almışsın. Önce mA -> A dönüşümü yap.' }
      ],
      steps: [
        { text: 'Akımı ampere çevir.', formula: `I = ${iMa} mA = ${iA} A` },
        { text: 'Karesini alıp dirençle çarp.', formula: `P = (${iA})^2 * ${rOhm} = ${pW.toFixed(4)} W = ${formatSI(pW, 'W')}` }
      ]
    };
  },

  // --- E3: Devre kanunları ---
  e3_kcl_node: (rng) => {
    const iIn = rng.pick([120, 150, 200, 250, 300]);
    const i1 = rng.pick([40, 50, 70, 80]);
    const i2 = iIn - i1;
    return {
      prompt: `Bir düğüme ${iIn} mA akım giriyor ve kollardan birinden ${i1} mA çıkıyor. Diğer koldan çıkan akım kaç mA olur?`,
      formula: 'I_{giren} = I_1 + I_2',
      expectedBaseUnit: 'A',
      defaultInputUnit: 'mA',
      answerSI: i2 / 1000,
      toleranceRel: 0.02,
      toleranceAbs: 0.0005,
      commonMistakes: [
        { valueSI: (iIn + i1) / 1000, hint: 'İki akımı toplamışsın. Düğüme giren akımdan bilinen çıkan akımı çıkarmalısın.' }
      ],
      steps: [
        { text: 'Kirchhoff akım kanununa (KCL) göre giren toplam akım çıkan toplam akıma eşittir.', formula: `I_2 = ${iIn} mA - ${i1} mA = ${i2} mA` }
      ]
    };
  },
  e3_kvl_resistor: (rng) => {
    const vIn = rng.pick([5, 9, 12]);
    const vLed = rng.pick([2.0, 2.2, 3.0]);
    const vR = vIn - vLed;
    return {
      prompt: `${vIn} V kaynaklı tek çevrede bir LED üzerinde ${vLed} V düşüyorsa seri direnç üzerinde kaç V kalır?`,
      formula: 'V_{kaynak} - V_{LED} - V_R = 0',
      expectedBaseUnit: 'V',
      defaultInputUnit: 'V',
      answerSI: vR,
      toleranceRel: 0.02,
      toleranceAbs: 0.05,
      commonMistakes: [
        { valueSI: vIn + vLed, hint: 'Gerilimleri toplamışsın. KVL gereği kaynak geriliminden düşen gerilimi çıkar.' }
      ],
      steps: [
        { text: 'Kapalı çevre boyunca gerilimlerin cebirsel toplamı sıfırdır.', formula: `V_R = ${vIn} V - ${vLed} V = ${formatSI(vR, 'V')}` }
      ]
    };
  },
  e3_voltage_divider: (rng) => {
    const vIn = rng.pick([9, 10, 12, 15]);
    const [r1, r2] = rng.pick([
      [1000, 1000],
      [2000, 1000],
      [1000, 2000],
      [3000, 1000],
      [1000, 4000]
    ]);
    const vOut = (vIn * r2) / (r1 + r2);
    return {
      prompt: `${vIn} V girişli yüksüz bir gerilim bölücüde üst direnç R₁ = ${formatSI(r1, 'Ω')} ve alt direnç R₂ = ${formatSI(r2, 'Ω')} ise çıkış gerilimi kaç V olur?`,
      formula: 'V_{out} = V_{in} * frac(R_2, R_1 + R_2)',
      expectedBaseUnit: 'V',
      defaultInputUnit: 'V',
      answerSI: vOut,
      toleranceRel: 0.02,
      toleranceAbs: 0.05,
      commonMistakes: [
        { valueSI: (vIn * r1) / (r1 + r2), hint: 'Pay kısmına R₁ yazmışsın. Çıkış R₂ üzerinden alındığı için pay kısmında R₂ olmalı.' },
        { valueSI: (vIn * r2) / r1, hint: 'Paydada yalnızca R₁ var; toplam direnç R₁ + R₂ kullanılmalıdır.' }
      ],
      steps: [
        { text: 'Yüksüz bölücü oranını hesapla.', formula: `V_{out} = ${vIn} * frac(${r2}, ${r1} + ${r2})` },
        { text: 'Sonucu bul.', formula: `V_{out} = ${formatSI(vOut, 'V')}` }
      ]
    };
  },
  e3_battery_sag: (rng) => {
    const eV = rng.pick([9, 12, 1.5]);
    const rInt = eV === 1.5 ? 0.5 : rng.pick([1, 2]);
    const iA = eV === 1.5 ? 0.4 : rng.pick([0.5, 1]);
    const vTerm = eV - iA * rInt;
    return {
      prompt: `Boşta gerilimi ${eV} V ve iç direnci ${rInt} Ω olan bir pilden ${iA} A akım çekilirken kutup gerilimi kaç V olur?`,
      formula: 'V_{kutup} = E - I * r_{ic}',
      expectedBaseUnit: 'V',
      defaultInputUnit: 'V',
      answerSI: vTerm,
      toleranceRel: 0.02,
      toleranceAbs: 0.05,
      commonMistakes: [
        { valueSI: eV + iA * rInt, hint: 'İç direnç düşümünü eklemişsin. Akım çekildikçe kutup gerilimi düşer.' },
        { valueSI: iA * rInt, hint: 'Bu değer yalnızca pil içindeki gerilim düşümüdür. E değerinden çıkarman gerekir.' }
      ],
      steps: [
        { text: 'Önce iç dirençteki düşümü bul.', formula: `Delta V = ${iA} A * ${rInt} Ω = ${formatSI(iA * rInt, 'V')}` },
        { text: 'Boşta gerilimden çıkar.', formula: `V_{kutup} = ${eV} - ${(iA * rInt).toFixed(2)} = ${formatSI(vTerm, 'V')}` }
      ]
    };
  },

  // --- E4: Enerji depolayanlar ---
  e4_rc_tau: (rng) => {
    const rK = rng.pick([1, 2.2, 4.7, 10]);
    const cUf = rng.pick([10, 47, 100, 220]);
    const tauS = rK * 1e3 * cUf * 1e-6;
    return {
      prompt: `R = ${rK} kΩ ve C = ${cUf} µF olan bir RC devresinin zaman sabiti τ kaç ms olur?`,
      formula: 'tau = R * C',
      expectedBaseUnit: 's',
      defaultInputUnit: 'ms',
      answerSI: tauS,
      toleranceRel: 0.03,
      toleranceAbs: 0.0005,
      commonMistakes: [
        { valueSI: rK * cUf * 1e-6, hint: 'kΩ × µF çarpımı doğrudan ms verir; 1000 katsayısını bir kez eksik uygulamışsın.' },
        { valueSI: tauS * 5, hint: '5τ tam şarja yakın süreyi verir; burada tek zaman sabiti τ isteniyor.' }
      ],
      steps: [
        { text: 'SI dönüşümü pratik kuralı: kΩ · µF = ms.', formula: `tau = ${rK} * 10^3 * ${cUf} * 10^{-6}` },
        { text: 'Sonucu ms cinsinden yaz.', formula: `tau = ${formatSI(tauS, 's')}` }
      ]
    };
  },
  e4_cap_energy: (rng) => {
    const cUf = rng.pick([100, 200, 470, 1000]);
    const v = rng.pick([5, 10, 12]);
    const eJ = 0.5 * cUf * 1e-6 * v * v;
    return {
      prompt: `${cUf} µF kapasitör ${v} V gerilime şarj edildiğinde depoladığı enerji kaç mJ olur?`,
      formula: 'E = frac(1, 2) * C * V^2',
      expectedBaseUnit: 'J',
      defaultInputUnit: 'mJ',
      answerSI: eJ,
      toleranceRel: 0.03,
      toleranceAbs: 0.0001,
      commonMistakes: [
        { valueSI: cUf * 1e-6 * v * v, hint: 'Başındaki 1/2 katsayısını unutmuşsun.' },
        { valueSI: 0.5 * cUf * 1e-6 * v, hint: 'Gerilimin karesini (V²) almayı unutmuşsun.' }
      ],
      steps: [
        { text: 'Kapasitörde depolanan enerji formülünü yaz.', formula: 'E = frac(1, 2) * C * V^2' },
        { text: 'Değerleri SI biriminde yerleştir.', formula: `E = 0.5 * ${cUf}*10^{-6} * ${v}^2 = ${formatSI(eJ, 'J')}` }
      ]
    };
  },
  e4_rl_tau: (rng) => {
    const lMh = rng.pick([10, 20, 50, 100]);
    const rOhm = rng.pick([10, 20, 25, 50]);
    const tauS = (lMh * 1e-3) / rOhm;
    return {
      prompt: `L = ${lMh} mH ve R = ${rOhm} Ω olan bir RL devresinin zaman sabiti τ kaç ms olur?`,
      formula: 'tau = frac(L, R)',
      expectedBaseUnit: 's',
      defaultInputUnit: 'ms',
      answerSI: tauS,
      toleranceRel: 0.03,
      toleranceAbs: 0.00005,
      commonMistakes: [
        { valueSI: lMh * 1e-3 * rOhm, hint: 'RL zaman sabitinde R ile çarpılmaz, L değeri R ile bölünür.' },
        { valueSI: rOhm / (lMh * 1e-3), hint: 'R/L yapmışsın. Payda direnç, pay endüktans olmalı.' }
      ],
      steps: [
        { text: 'RL devresinde zaman sabiti L/R oranıdır.', formula: `tau = frac(${lMh} mH, ${rOhm} Ω) = ${formatSI(tauS, 's')}` }
      ]
    };
  },
  e4_inductor_spike: (rng) => {
    const lMh = rng.pick([10, 20, 50]);
    const iA = rng.pick([0.5, 1, 2]);
    const dtUs = rng.pick([50, 100, 200]);
    const vSpike = (lMh * 1e-3 * iA) / (dtUs * 1e-6);
    return {
      prompt: `${lMh} mH bobinden geçen ${iA} A akım ${dtUs} µs içinde sıfırlanırsa oluşan ortalama endüksiyon gerilimi kaç V olur?`,
      formula: 'V_L = L * frac(Delta I, Delta t)',
      expectedBaseUnit: 'V',
      defaultInputUnit: 'V',
      answerSI: vSpike,
      toleranceRel: 0.03,
      toleranceAbs: 0.5,
      commonMistakes: [
        { valueSI: (lMh * 1e-3 * iA) / dtUs, hint: 'Süreyi µs yerine saniye olarak (10^-6) yazmayı unutmuşsun.' }
      ],
      steps: [
        { text: 'Bobin gerilimi akımın değişim hızıyla orantılıdır.', formula: `V_L = (${lMh}*10^{-3}) * frac(${iA}, ${dtUs}*10^{-6})` },
        { text: 'Büyüklüğü hesapla.', formula: `V_L = ${formatSI(vSpike, 'V')}` }
      ]
    };
  },

  // --- E5: AC ve frekans ---
  e5_freq_period: (rng) => {
    const fHz = rng.pick([50, 100, 200, 500, 1000]);
    const tS = 1 / fHz;
    return {
      prompt: `Frekansı ${formatSI(fHz, 'Hz')} olan bir sinüs sinyalinin periyodu (T) kaç ms olur?`,
      formula: 'T = frac(1, f)',
      expectedBaseUnit: 's',
      defaultInputUnit: 'ms',
      answerSI: tS,
      toleranceRel: 0.02,
      toleranceAbs: 0.00005,
      commonMistakes: [
        { valueSI: fHz / 1000, hint: 'Periyot frekansın tersidir (1/f). Doğrudan f değerini kullanmışsın.' }
      ],
      steps: [
        { text: 'Bir tam çevrim süresi frekansın tersidir.', formula: `T = frac(1, ${fHz} Hz) = ${formatSI(tS, 's')}` }
      ]
    };
  },
  e5_rms_peak: (rng) => {
    const vRms = rng.pick([10, 12, 24, 100, 230]);
    const vPeak = vRms * Math.SQRT2;
    return {
      prompt: `Etkin (RMS) değeri ${vRms} V olan saf bir sinüs dalgasının tepe (V_p) değeri yaklaşık kaç V olur?`,
      formula: 'V_p = V_{RMS} * sqrt(2)',
      expectedBaseUnit: 'V',
      defaultInputUnit: 'V',
      answerSI: vPeak,
      toleranceRel: 0.03,
      toleranceAbs: 0.2,
      commonMistakes: [
        { valueSI: vRms / Math.SQRT2, hint: 'RMS değerini √2 ile bölmüşsün. Tepe değeri RMS değerinden büyüktür.' },
        { valueSI: vRms * 2, hint: '2 ile çarpmışsın; saf sinüste çarpan √2 ≈ 1.414 olur.' }
      ],
      steps: [
        { text: 'Saf sinüste tepe değer etkin değerin √2 katıdır.', formula: `V_p = ${vRms} * 1.414 approx ${formatSI(vPeak, 'V')}` }
      ]
    };
  },
  e5_reactance: (rng) => {
    const fHz = rng.pick([50, 100, 1000]);
    const cUf = rng.pick([1, 10, 100]);
    const xc = 1 / (2 * Math.PI * fHz * cUf * 1e-6);
    return {
      prompt: `f = ${formatSI(fHz, 'Hz')} frekansta ${cUf} µF kapasitörün kapasitif reaktansı (X_C) yaklaşık kaç Ω olur?`,
      formula: 'X_C = frac(1, 2 * pi * f * C)',
      expectedBaseUnit: 'Ω',
      defaultInputUnit: 'Ω',
      answerSI: xc,
      toleranceRel: 0.04,
      toleranceAbs: 1,
      commonMistakes: [
        { valueSI: 2 * Math.PI * fHz * cUf * 1e-6, hint: 'Pay ile paydayı ters çevirmişsin; X_C frekans arttıkça azalır.' },
        { valueSI: 1 / (fHz * cUf * 1e-6), hint: '2π çarpanını unutmuşsun.' }
      ],
      steps: [
        { text: 'Kapasitif reaktans formülünü yaz.', formula: 'X_C = frac(1, 2 * pi * f * C)' },
        { text: 'Değerleri yerleştir.', formula: `X_C = frac(1, 2 * pi * ${fHz} * ${cUf}*10^{-6}) approx ${formatSI(xc, 'Ω')}` }
      ]
    };
  },
  e5_rc_cutoff: (rng) => {
    const rK = rng.pick([1, 1.6, 10]);
    const cNf = rng.pick([10, 100, 1000]);
    const fc = 1 / (2 * Math.PI * rK * 1e3 * cNf * 1e-9);
    return {
      prompt: `R = ${rK} kΩ ve C = ${formatSI(cNf * 1e-9, 'F')} ile kurulan RC alçak geçiren süzgecin kesim frekansı (f_c) yaklaşık kaç Hz olur?`,
      formula: 'f_c = frac(1, 2 * pi * R * C)',
      expectedBaseUnit: 'Hz',
      defaultInputUnit: 'Hz',
      answerSI: fc,
      toleranceRel: 0.04,
      toleranceAbs: 1,
      commonMistakes: [
        { valueSI: 1 / (rK * 1e3 * cNf * 1e-9), hint: '2π çarpanını unutmuşsun.' },
        { valueSI: 2 * Math.PI * rK * 1e3 * cNf * 1e-9, hint: 'Kesim frekansı 1/(2πRC) oranıdır; RC zaman sabitini ters çevirmelisin.' }
      ],
      steps: [
        { text: 'RC kesim frekansı formülünü kullan.', formula: 'f_c = frac(1, 2 * pi * R * C)' },
        { text: 'Değerleri SI birimlerinde yerleştir.', formula: `f_c = frac(1, 2 * pi * ${rK * 1e3} * ${cNf}*10^{-9}) approx ${formatSI(fc, 'Hz')}` }
      ]
    };
  },

  // --- Elektronik M1–M6 ---
  el1_tolerance_range: (rng) => {
    const rOhm = rng.pick([1000, 2200, 4700, 10000]);
    const tolPct = rng.pick([1, 5, 10]);
    const rMax = rOhm * (1 + tolPct / 100);
    return {
      prompt: `${formatSI(rOhm, 'Ω')} ±%${tolPct} toleranslı bir direncin kabul edilebilir en yüksek gerçek değeri kaç Ω olur?`,
      formula: 'R_{max} = R * (1 + frac(tol, 100))',
      expectedBaseUnit: 'Ω',
      defaultInputUnit: 'Ω',
      answerSI: rMax,
      toleranceRel: 0.01,
      toleranceAbs: 1,
      commonMistakes: [
        { valueSI: rOhm * (tolPct / 100), hint: 'Yalnızca sapma miktarını bulmuşsun. Üst sınır için bunu nominal değere eklemelisin.' },
        { valueSI: rOhm * (1 - tolPct / 100), hint: 'Alt sınırı hesaplamışsın; soruda en yüksek (üst) değer isteniyor.' }
      ],
      steps: [
        { text: 'Yüzde sapmayı bul.', formula: `Delta R = ${rOhm} * frac(${tolPct}, 100) = ${rOhm * (tolPct / 100)} Ω` },
        { text: 'Nominal değere ekle.', formula: `R_{max} = ${rOhm} + ${rOhm * (tolPct / 100)} = ${formatSI(rMax, 'Ω')}` }
      ]
    };
  },
  el2_led_resistor: (rng) => {
    const vS = rng.pick([5, 9, 12]);
    const vF = rng.pick([1.8, 2.0, 3.0]);
    const iMa = rng.pick([10, 15, 20]);
    const rOhm = (vS - vF) / (iMa / 1000);
    return {
      prompt: `${vS} V kaynakta ileri gerilimi V_f = ${vF} V olan bir LED'i ${iMa} mA akımda çalıştırmak için gereken seri direnç kaç Ω olur?`,
      formula: 'R = frac(V_s - V_f, I)',
      expectedBaseUnit: 'Ω',
      defaultInputUnit: 'Ω',
      answerSI: rOhm,
      toleranceRel: 0.03,
      toleranceAbs: 1,
      commonMistakes: [
        { valueSI: vS / (iMa / 1000), hint: 'LED ileri gerilimi V_f değerini kaynak geriliminden çıkarmayı unutmuşsun.' },
        { valueSI: (vS - vF) / iMa, hint: 'Akımı mA olarak bölme işlemine sokmuşsun. Önce 1000 bölüp ampere çevirmelisin.' }
      ],
      steps: [
        { text: 'Direnç üzerindeki gerilimi bul.', formula: `V_R = ${vS} - ${vF} = ${(vS - vF).toFixed(1)} V` },
        { text: 'Akımı ampere çevirip böl.', formula: `R = frac(${(vS - vF).toFixed(1)}, ${iMa / 1000}) = ${formatSI(rOhm, 'Ω')}` }
      ]
    };
  },
  el2_led_power: (rng) => {
    const vF = rng.pick([2.0, 2.2, 3.0, 3.2]);
    const iMa = rng.pick([10, 15, 20]);
    const pW = vF * (iMa / 1000);
    return {
      prompt: `İleri gerilimi ${vF} V olan bir LED'den ${iMa} mA akım geçiyorsa LED üzerinde harcanan güç kaç mW olur?`,
      formula: 'P_{LED} = V_f * I',
      expectedBaseUnit: 'W',
      defaultInputUnit: 'mW',
      answerSI: pW,
      toleranceRel: 0.03,
      toleranceAbs: 0.0005,
      commonMistakes: [
        { valueSI: vF * iMa, hint: 'mA ile çarpıp W yazmış olabilirsin; sonuç mW ise mW birimini belirt.' }
      ],
      steps: [
        { text: 'Gerilim ile akımı çarp.', formula: `P_{LED} = ${vF} V * ${iMa} mA = ${formatSI(pW, 'W')}` }
      ]
    };
  },
  el2_zener_series: (rng) => {
    const vIn = rng.pick([9, 12, 15]);
    const vZ = rng.pick([3.3, 5.1]);
    const iMa = rng.pick([10, 20]);
    const rOhm = (vIn - vZ) / (iMa / 1000);
    return {
      prompt: `${vIn} V kaynaktan ${vZ} V Zener diyot üzerinden toplam ${iMa} mA geçmesi için gereken seri direnç kaç Ω olur?`,
      formula: 'R_s = frac(V_{in} - V_Z, I)',
      expectedBaseUnit: 'Ω',
      defaultInputUnit: 'Ω',
      answerSI: rOhm,
      toleranceRel: 0.03,
      toleranceAbs: 1,
      commonMistakes: [
        { valueSI: vIn / (iMa / 1000), hint: 'Zener gerilimi V_Z değerini V_in değerinden çıkarmayı unutmuşsun.' }
      ],
      steps: [
        { text: 'Direnç üzerindeki farkı bul.', formula: `V_R = ${vIn} - ${vZ} = ${(vIn - vZ).toFixed(1)} V` },
        { text: 'Akıma böl.', formula: `R_s = frac(${(vIn - vZ).toFixed(1)}, ${iMa / 1000}) = ${formatSI(rOhm, 'Ω')}` }
      ]
    };
  },
  el3_bjt_base_r: (rng) => {
    const vGpio = 3.3;
    const vBe = 0.7;
    const iBaseMa = rng.pick([1, 2, 2.5, 5]);
    const rB = (vGpio - vBe) / (iBaseMa / 1000);
    return {
      prompt: `3.3 V GPIO pininden NPN BJT tabanına (V_BE = 0.7 V) ${iBaseMa} mA sürmek için gereken taban direnci kaç Ω olur?`,
      formula: 'R_B = frac(V_{GPIO} - V_{BE}, I_B)',
      expectedBaseUnit: 'Ω',
      defaultInputUnit: 'Ω',
      answerSI: rB,
      toleranceRel: 0.03,
      toleranceAbs: 2,
      commonMistakes: [
        { valueSI: vGpio / (iBaseMa / 1000), hint: 'Taban-emitör diyot düşümü V_BE = 0.7 V değerini çıkarmayı unutmuşsun.' }
      ],
      steps: [
        { text: 'Direnç üzerindeki gerilimi bul.', formula: 'V_R = 3.3 - 0.7 = 2.6 V' },
        { text: 'Taban akımına böl.', formula: `R_B = frac(2.6, ${iBaseMa / 1000}) = ${formatSI(rB, 'Ω')}` }
      ]
    };
  },
  el3_mosfet_power: (rng) => {
    const iA = rng.pick([1, 2, 3, 4]);
    const rDs = rng.pick([0.05, 0.08, 0.1, 0.2]);
    const pW = iA * iA * rDs;
    return {
      prompt: `İletim direnci R_{DS(on)} = ${rDs} Ω olan bir MOSFET üzerinden ${iA} A akım geçerken iletim ısı kaybı kaç W olur?`,
      formula: 'P = I^2 * R_{DS(on)}',
      expectedBaseUnit: 'W',
      defaultInputUnit: 'W',
      answerSI: pW,
      toleranceRel: 0.03,
      toleranceAbs: 0.01,
      commonMistakes: [
        { valueSI: iA * rDs, hint: 'I² yerine I ile çarpmışsın; bu gerilim düşümüdür (V = I·R).' }
      ],
      steps: [
        { text: 'Akımın karesini alıp R_{DS(on)} ile çarp.', formula: `P = ${iA}^2 * ${rDs} = ${formatSI(pW, 'W')}` }
      ]
    };
  },
  el3_load_current: (rng) => {
    const vSupply = rng.pick([12, 24]);
    const rLoad = rng.pick([24, 48, 60, 120]);
    const iA = vSupply / rLoad;
    return {
      prompt: `${vSupply} V ile beslenen bir yükün bobin direnci ${rLoad} Ω ise anahtarlamada geçecek yaklaşık akım kaç mA olur?`,
      formula: 'I = frac(V, R)',
      expectedBaseUnit: 'A',
      defaultInputUnit: 'mA',
      answerSI: iA,
      toleranceRel: 0.03,
      toleranceAbs: 0.001,
      commonMistakes: [
        { valueSI: rLoad / vSupply / 1000, hint: 'R/V hesabı yapmışsın; akım V/R ile bulunur.' }
      ],
      steps: [
        { text: 'Ohm kanunu ile yük akımını hesapla.', formula: `I = frac(${vSupply}, ${rLoad}) = ${formatSI(iA, 'A')}` }
      ]
    };
  },
  el4_lin_reg_heat: (rng) => {
    const vIn = rng.pick([5, 9, 12]);
    const vOut = 3.3;
    const iMa = rng.pick([200, 300, 500]);
    const pW = (vIn - vOut) * (iMa / 1000);
    return {
      prompt: `Doğrusal bir regülatör ${vIn} V girişi 3.3 V çıkışa indirirken ${iMa} mA yük akımı veriyor. Isı kaybı kaç W olur?`,
      formula: 'P_{isi} = (V_{in} - V_{out}) * I',
      expectedBaseUnit: 'W',
      defaultInputUnit: 'W',
      answerSI: pW,
      toleranceRel: 0.03,
      toleranceAbs: 0.01,
      commonMistakes: [
        { valueSI: vIn * (iMa / 1000), hint: 'Toplam giriş gücünü bulmuşsun; ısı için (V_in - V_out) farkıyla çarp.' },
        { valueSI: vOut * (iMa / 1000), hint: 'Çıkış gücünü bulmuşsun; ısı fark geriliminde oluşur.' }
      ],
      steps: [
        { text: 'Gerilim farkını hesapla.', formula: `Delta V = ${vIn} - 3.3 = ${(vIn - vOut).toFixed(1)} V` },
        { text: 'Akımla çarp.', formula: `P_{isi} = ${(vIn - vOut).toFixed(1)} * ${iMa / 1000} = ${formatSI(pW, 'W')}` }
      ]
    };
  },
  el4_lin_reg_eff: (rng) => {
    const vIn = rng.pick([5, 6.6, 9, 12]);
    const vOut = 3.3;
    const eff = (vOut / vIn) * 100;
    return {
      prompt: `${vIn} V girişi 3.3 V çıkışa indiren ideal bir doğrusal regülatörün verimi yaklaşık yüzde kaçtır (sadece sayı)?`,
      formula: 'Verim approx frac(V_{out}, V_{in}) * 100',
      expectedBaseUnit: '',
      defaultInputUnit: '',
      answerSI: eff,
      toleranceRel: 0.03,
      toleranceAbs: 0.5,
      commonMistakes: [
        { valueSI: ((vIn - vOut) / vIn) * 100, hint: 'Isı olarak kaybolan yüzdeyi bulmuşsun. Verim için V_out / V_in oranını al.' }
      ],
      steps: [
        { text: 'Giriş ve çıkış akımı neredeyse eşit olduğundan verim gerilim oranıdır.', formula: `Verim = frac(3.3, ${vIn}) * 100 approx ${eff.toFixed(1)}` }
      ]
    };
  },
  el4_buck_input_i: (rng) => {
    const vIn = 12;
    const vOut = rng.pick([3.3, 5]);
    const iOutMa = rng.pick([500, 1000]);
    const eff = 0.85;
    const pOut = vOut * (iOutMa / 1000);
    const iIn = pOut / (vIn * eff);
    return {
      prompt: `%85 verimli bir buck dönüştürücü 12 V girişten ${vOut} V ve ${iOutMa} mA üretiyor. Girişten çekilen akım yaklaşık kaç mA olur?`,
      formula: 'I_{in} = frac(V_{out} * I_{out}, V_{in} * Verim)',
      expectedBaseUnit: 'A',
      defaultInputUnit: 'mA',
      answerSI: iIn,
      toleranceRel: 0.04,
      toleranceAbs: 0.002,
      commonMistakes: [
        { valueSI: iOutMa / 1000, hint: 'Doğrusal regülatör gibi giriş=çıkış akımı varsaymışsın; buck dönüştürücü güç dengesiyle çalışır.' }
      ],
      steps: [
        { text: 'Çıkış gücünü hesapla.', formula: `P_{out} = ${vOut} * ${iOutMa / 1000} = ${pOut.toFixed(2)} W` },
        { text: 'Verim ve giriş gerilimine böl.', formula: `I_{in} = frac(${pOut.toFixed(2)}, 12 * 0.85) approx ${formatSI(iIn, 'A')}` }
      ]
    };
  },
  el5_adc_lsb: (rng) => {
    const vRef = rng.pick([3.3, 5.0]);
    const bits = rng.pick([10, 12]);
    const stepsCount = Math.pow(2, bits);
    const lsbV = vRef / stepsCount;
    return {
      prompt: `Tam ölçek aralığı ${vRef} V olan ${bits}-bit bir ADC için 1 LSB basamak genişliği yaklaşık kaç mV olur?`,
      formula: 'V_{LSB} = frac(V_{ref}, 2^N)',
      expectedBaseUnit: 'V',
      defaultInputUnit: 'mV',
      answerSI: lsbV,
      toleranceRel: 0.04,
      toleranceAbs: 0.0001,
      commonMistakes: [
        { valueSI: vRef / bits, hint: '2^N basamak yerine doğrudan bit sayısı N ile bölmüşsün.' }
      ],
      steps: [
        { text: `${bits}-bit için toplam kademe sayısını bul.`, formula: `2^{${bits}} = ${stepsCount}` },
        { text: 'Referans gerilimini böl.', formula: `V_{LSB} = frac(${vRef} V, ${stepsCount}) approx ${formatSI(lsbV, 'V')}` }
      ]
    };
  },
  el5_lm35_temp: (rng) => {
    const tempC = rng.pick([20, 25, 32, 40, 55]);
    const vOutV = tempC * 0.01;
    return {
      prompt: `Ölçeği 10 mV/°C olan LM35 sensörünün çıkışında ${formatSI(vOutV, 'V')} ölçüldüğünde sıcaklık kaç °C olur?`,
      formula: 'T = frac(V_{out}, 10 mV/°C)',
      expectedBaseUnit: '°',
      defaultInputUnit: '°',
      answerSI: tempC,
      toleranceRel: 0.02,
      toleranceAbs: 0.2,
      commonMistakes: [
        { valueSI: vOutV * 10, hint: 'mV/°C dönüşümünde bölmek yerine çarpmışsın.' }
      ],
      steps: [
        { text: 'Çıkış gerilimini 0.01 V/°C (10 mV/°C) ölçeğine böl.', formula: `T = frac(${formatSI(vOutV, 'V')}, 10 mV/°C) = ${tempC}°` }
      ]
    };
  },
  el5_ultrasonic_dist: (rng) => {
    const tUs = rng.pick([580, 1160, 1740, 2900]);
    const distM = ((tUs * 1e-6) * 343) / 2;
    return {
      prompt: `Ultrasonik sensörde ECHO darbe süresi ${tUs} µs ölçüldü (ses hızı ≈ 343 m/s). Engel mesafesi yaklaşık kaç m olur?`,
      formula: 'd = frac(t * v_{ses}, 2)',
      expectedBaseUnit: 'm',
      defaultInputUnit: 'm',
      answerSI: distM,
      toleranceRel: 0.04,
      toleranceAbs: 0.005,
      commonMistakes: [
        { valueSI: (tUs * 1e-6) * 343, hint: '2 ile bölmeyi unutmuşsun; ölçülen süre gidiş ve dönüş toplamıdır.' }
      ],
      steps: [
        { text: 'Süreyi saniyeye çevirip ses hızıyla çarp.', formula: `2d = (${tUs} * 10^{-6}) * 343 approx ${(tUs * 1e-6 * 343).toFixed(3)} m` },
        { text: 'Gidiş-dönüş olduğu için 2 ile böl.', formula: `d approx ${distM.toFixed(3)} m` }
      ]
    };
  },
  el5_divider_sensor: (rng) => {
    const vIn = 3.3;
    const rFixed = 10000;
    const rSensor = rng.pick([10000, 5000, 20000]);
    const vOut = (vIn * rSensor) / (rFixed + rSensor);
    return {
      prompt: `3.3 V beslenen sensör bölücüsünde üst sabit direnç 10 kΩ ve alttaki NTC o an ${formatSI(rSensor, 'Ω')} ise çıkış gerilimi kaç V olur?`,
      formula: 'V_{out} = V_{in} * frac(R_{NTC}, R_{sabit} + R_{NTC})',
      expectedBaseUnit: 'V',
      defaultInputUnit: 'V',
      answerSI: vOut,
      toleranceRel: 0.03,
      toleranceAbs: 0.03,
      commonMistakes: [
        { valueSI: (vIn * rFixed) / (rFixed + rSensor), hint: 'Payda doğru ancak pay kısmına üst direnci yazmışsın; sensör alttadır.' }
      ],
      steps: [
        { text: 'Yüksüz gerilim bölücü oranını uygula.', formula: `V_{out} = 3.3 * frac(${rSensor}, 10000 + ${rSensor}) approx ${vOut.toFixed(2)} V` }
      ]
    };
  },
  el6_pwm_avg: (rng) => {
    const vS = rng.pick([5, 6, 12]);
    const duty = rng.pick([25, 40, 50, 75]);
    const vAvg = vS * (duty / 100);
    return {
      prompt: `${vS} V beslemeli bir DC motora %${duty} duty oranıyla PWM uygulandığında ortalama gerilim kaç V olur?`,
      formula: 'V_{ort} = V_s * frac(duty, 100)',
      expectedBaseUnit: 'V',
      defaultInputUnit: 'V',
      answerSI: vAvg,
      toleranceRel: 0.02,
      toleranceAbs: 0.05,
      commonMistakes: [
        { valueSI: vS * duty, hint: 'Duty değerini 100 ile bölmeyi unutmuşsun.' }
      ],
      steps: [
        { text: 'Besleme gerilimini açık kalma oranıyla çarp.', formula: `V_{ort} = ${vS} * ${duty / 100} = ${formatSI(vAvg, 'V')}` }
      ]
    };
  },
  el6_servo_duty: (rng) => {
    const pulseMs = rng.pick([1.0, 1.5, 2.0]);
    const periodMs = 20;
    const dutyPct = (pulseMs / periodMs) * 100;
    return {
      prompt: `50 Hz (20 ms periyotlu) bir servo sinyalinde ${pulseMs} ms darbe genişliği yüzde kaç duty oranına karşılık gelir (sadece sayı)?`,
      formula: 'Duty = frac(t_{darbe}, T) * 100',
      expectedBaseUnit: '',
      defaultInputUnit: '',
      answerSI: dutyPct,
      toleranceRel: 0.02,
      toleranceAbs: 0.1,
      commonMistakes: [
        { valueSI: pulseMs / periodMs, hint: 'Yüzde olarak ifade etmek için oranı 100 ile çarpmalısın.' }
      ],
      steps: [
        { text: 'Darbe süresini periyoda böl ve 100 ile çarp.', formula: `Duty = frac(${pulseMs}, 20) * 100 = ${dutyPct}` }
      ]
    };
  },
  el6_motor_stall_p: (rng) => {
    const vM = rng.pick([6, 12]);
    const iStall = rng.pick([1.5, 2, 2.5, 3]);
    const pW = vM * iStall;
    return {
      prompt: `${vM} V motorun kalkış/kilitlenme (stall) akımı ${iStall} A ise o anki elektriksel güç kaç W olur?`,
      formula: 'P_{stall} = V * I_{stall}',
      expectedBaseUnit: 'W',
      defaultInputUnit: 'W',
      answerSI: pW,
      toleranceRel: 0.02,
      toleranceAbs: 0.1,
      commonMistakes: [
        { valueSI: vM / iStall, hint: 'V/I oranı sargı direncini verir; güç için çarpma gerekir.' }
      ],
      steps: [
        { text: 'Besleme gerilimi ile kilitlenme akımını çarp.', formula: `P_{stall} = ${vM} * ${iStall} = ${formatSI(pW, 'W')}` }
      ]
    };
  }
};

export const CALC_TEMPLATES = Object.freeze(Object.keys(TEMPLATES));

/**
 * Verilen şablon ve tohumdan deterministik hesaplama sorusu üretir.
 * @param {string} templateId
 * @param {string|number} seed
 */
export function generateQuestion(templateId, seed = 1) {
  const fn = TEMPLATES[templateId];
  if (!fn) {
    throw new Error(`Bilinmeyen hesaplama şablonu: ${templateId}`);
  }
  const rng = createRng(`${templateId}:${seed}`);
  const q = fn(rng);
  return {
    templateId,
    seed,
    ...q
  };
}

/**
 * Kullanıcı cevabını tolerans, birim ve yaygın hata listesine göre denetler.
 * @param {object} question
 * @param {string} rawInput
 */
export function checkAnswer(question, rawInput) {
  const parsed = parseQuantity(rawInput, question.expectedBaseUnit, question.defaultInputUnit);
  if (!parsed.ok) {
    if (parsed.reason === 'empty') {
      return { correct: false, reason: 'empty', hint: 'Bir sayı ve gerekiyorsa birim gir (ör. ' + formatSI(question.answerSI, question.expectedBaseUnit) + ' biçiminde).' };
    }
    if (parsed.reason === 'wrong_unit') {
      return {
        correct: false,
        reason: 'wrong_unit',
        hint: `Beklenen birim türü ${parsed.expectedBaseUnit}; girdiğin "${parsed.gotUnit}" bu büyüklüğe uymuyor.`
      };
    }
    return { correct: false, reason: 'invalid_number', hint: 'Geçerli bir sayısal değer gir (virgül veya nokta kullanabilirsin).' };
  }

  const rel = question.toleranceRel ?? 0.03;
  const abs = question.toleranceAbs ?? 0;

  if (approxRel(parsed.valueSI, question.answerSI, rel, abs)) {
    return {
      correct: true,
      reason: 'exact',
      parsedSI: parsed.valueSI,
      formattedAnswer: formatSI(question.answerSI, question.expectedBaseUnit),
      hint: `Doğru. Beklenen değer yaklaşık ${formatSI(question.answerSI, question.expectedBaseUnit)}.`
    };
  }

  // Yaygın hata kontrolü
  for (const mistake of question.commonMistakes || []) {
    if (approxRel(parsed.valueSI, mistake.valueSI, 0.06, Math.abs(mistake.valueSI) * 0.02)) {
      return {
        correct: false,
        reason: 'common_mistake',
        parsedSI: parsed.valueSI,
        hint: mistake.hint
      };
    }
  }

  // SI önek (1000 kat) hatası kontrolü
  if (
    approxRel(parsed.valueSI, question.answerSI * 1000, 0.05) ||
    approxRel(parsed.valueSI, question.answerSI / 1000, 0.05)
  ) {
    return {
      correct: false,
      reason: 'prefix_error',
      parsedSI: parsed.valueSI,
      hint: 'Sayısal değerin doğruya benziyor ancak 1000 kat (m/k/µ) önek farkı var. Birimini tekrar kontrol et.'
    };
  }

  return {
    correct: false,
    reason: 'wrong_value',
    parsedSI: parsed.valueSI,
    hint: 'Sonuç tolerans dışında. Formülü ve birim dönüşümünü adım adım çözümle karşılaştır.'
  };
}
