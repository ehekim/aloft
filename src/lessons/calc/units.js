/**
 * Aloft — SI Önek ve Birim Ayrıştırma / Biçimlendirme Yardımcıları
 *
 * Türkçe ondalık virgülü (`4,7 kΩ`), bitişik/boşluklu önekleri (`15mA`, `4.7 kohm`, `47 µF`)
 * ve büyük/küçük harf duyarlı `m` (milli) / `M` (mega) ayrımını destekler.
 */

export const SI_PREFIXES = Object.freeze({
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  µ: 1e-6,
  μ: 1e-6,
  m: 1e-3,
  '': 1,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9
});

const UNIT_ALIASES = Object.freeze({
  a: 'A',
  amper: 'A',
  amp: 'A',
  v: 'V',
  volt: 'V',
  'ω': 'Ω',
  ohm: 'Ω',
  ohms: 'Ω',
  w: 'W',
  watt: 'W',
  j: 'J',
  joule: 'J',
  c: 'C',
  coulomb: 'C',
  f: 'F',
  farad: 'F',
  h: 'H',
  henry: 'H',
  s: 's',
  sn: 's',
  sec: 's',
  hz: 'Hz',
  hertz: 'Hz',
  wh: 'Wh',
  kwh: 'kWh',
  m: 'm',
  metre: 'm',
  deg: '°',
  '°': '°'
});

function normalizeUnitToken(rawUnit) {
  const cleaned = String(rawUnit || '').trim();
  if (!cleaned) return { prefix: '', base: '' };
  if (cleaned === 'kWh') return { prefix: 'k', base: 'Wh' };
  const lowerAll = cleaned.toLowerCase();
  if (UNIT_ALIASES[lowerAll]) {
    return { prefix: '', base: UNIT_ALIASES[lowerAll] };
  }
  const first = cleaned[0];
  const rest = cleaned.slice(1);
  if (Object.prototype.hasOwnProperty.call(SI_PREFIXES, first) && first !== '' && rest.length > 0) {
    const restBase = UNIT_ALIASES[rest.toLowerCase()];
    if (restBase) {
      return { prefix: first, base: restBase };
    }
  }
  return { prefix: '', base: cleaned };
}

function parseNumberLiteral(numStr) {
  let s = String(numStr || '').trim().replace(/\s+/g, '');
  if (!s) return NaN;
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const val = Number(s);
  return Number.isFinite(val) ? val : NaN;
}

/**
 * Kullanıcı girişini SI temel birimine çevirir.
 * @param {string} rawInput
 * @param {string} expectedBaseUnit
 * @param {string} [defaultInputUnit]
 */
export function parseQuantity(rawInput, expectedBaseUnit, defaultInputUnit = expectedBaseUnit) {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return { ok: false, reason: 'empty' };
  }

  const m = trimmed.match(/^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:[eE][+-]?\d+)?)\s*(.*)$/);
  if (!m) {
    return { ok: false, reason: 'invalid_number' };
  }

  const num = parseNumberLiteral(m[1]);
  if (!Number.isFinite(num)) {
    return { ok: false, reason: 'invalid_number' };
  }

  const unitRaw = m[2].trim();
  const parsedUnit = unitRaw
    ? normalizeUnitToken(unitRaw)
    : normalizeUnitToken(defaultInputUnit || expectedBaseUnit);

  const expectedNorm = normalizeUnitToken(expectedBaseUnit);
  const expectedBase = expectedNorm.base || expectedBaseUnit;

  if (unitRaw && parsedUnit.base !== expectedBase) {
    return {
      ok: false,
      reason: 'wrong_unit',
      expectedBaseUnit: expectedBase,
      gotUnit: unitRaw
    };
  }

  const mult = SI_PREFIXES[parsedUnit.prefix] ?? 1;
  return {
    ok: true,
    valueSI: num * mult,
    rawNumber: num,
    prefix: parsedUnit.prefix,
    baseUnit: expectedBase,
    unitProvided: Boolean(unitRaw)
  };
}

/**
 * SI temel değerini okunaklı mühendislik önekine biçimlendirir.
 * @param {number} siValue
 * @param {string} baseUnit
 * @param {{ decimals?: number, trimZeros?: boolean }} [opts]
 */
export function formatSI(siValue, baseUnit, { decimals = 2, trimZeros = true } = {}) {
  const val = Number(siValue);
  if (!Number.isFinite(val)) return `0 ${baseUnit}`;
  if (val === 0) return `0 ${baseUnit}`;

  const abs = Math.abs(val);
  let prefix = '';
  let factor = 1;

  if (baseUnit === 'Wh') {
    if (abs >= 1e3) {
      prefix = 'k';
      factor = 1e3;
    }
  } else if (baseUnit === '°') {
    prefix = '';
    factor = 1;
  } else if (abs >= 1e9) {
    prefix = 'G';
    factor = 1e9;
  } else if (abs >= 1e6) {
    prefix = 'M';
    factor = 1e6;
  } else if (abs >= 1e3) {
    prefix = 'k';
    factor = 1e3;
  } else if (abs >= 1) {
    prefix = '';
    factor = 1;
  } else if (abs >= 1e-3) {
    prefix = 'm';
    factor = 1e-3;
  } else if (abs >= 1e-6) {
    prefix = 'µ';
    factor = 1e-6;
  } else if (abs >= 1e-9) {
    prefix = 'n';
    factor = 1e-9;
  } else {
    prefix = 'p';
    factor = 1e-12;
  }

  let numStr = (val / factor).toFixed(decimals);
  if (trimZeros && numStr.includes('.')) {
    numStr = numStr.replace(/\.?0+$/, '');
  }
  return baseUnit === '°' ? `${numStr}°` : `${numStr} ${prefix}${baseUnit}`;
}
