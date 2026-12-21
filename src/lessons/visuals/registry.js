/**
 * Aloft — Görsel Kayıt Defteri (src/lessons/visuals/registry.js)
 *
 * Yol modüllerinden gelen görsel kayıtlarını (`{ gorsel3d?, svgFallback }`
 * veya geriye dönük uyumlu düz SVG fabrika fonksiyonu) birleştirir.
 */

export function normalizeVisualEntry(entry) {
  if (!entry) return null;
  if (typeof entry === 'function') {
    return { gorsel3d: null, svgFallback: entry };
  }
  if (typeof entry === 'object' && (typeof entry.gorsel3d === 'function' || typeof entry.svgFallback === 'function')) {
    return {
      gorsel3d: typeof entry.gorsel3d === 'function' ? entry.gorsel3d : null,
      svgFallback: typeof entry.svgFallback === 'function' ? entry.svgFallback : null
    };
  }
  return null;
}

export function mergeVisualEntries(svgMap = {}, threeDMap = {}) {
  const out = {};
  const ids = new Set([...Object.keys(svgMap || {}), ...Object.keys(threeDMap || {})]);
  for (const id of ids) {
    const svgFallback = typeof svgMap?.[id] === 'function' ? svgMap[id] : null;
    const gorsel3d = typeof threeDMap?.[id] === 'function' ? threeDMap[id] : null;
    if (svgFallback || gorsel3d) {
      out[id] = { gorsel3d, svgFallback };
    }
  }
  return out;
}

export function mergeVisualRegistries(...registries) {
  const merged = {};
  for (const reg of registries) {
    if (!reg || typeof reg !== 'object') continue;
    for (const [id, entry] of Object.entries(reg)) {
      const norm = normalizeVisualEntry(entry);
      if (norm) merged[id] = norm;
    }
  }
  return merged;
}
