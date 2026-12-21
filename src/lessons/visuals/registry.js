/**
 * Aloft — Görsel Kayıt Defteri (src/lessons/visuals/registry.js)
 *
 * Yol modüllerinden gelen görsel fabrikalarını güvenli biçimde birleştirir.
 */

export function mergeVisualRegistries(...registries) {
  const merged = {};
  for (const reg of registries) {
    if (!reg || typeof reg !== 'object') continue;
    for (const [id, fn] of Object.entries(reg)) {
      if (typeof fn === 'function') merged[id] = fn;
    }
  }
  return merged;
}
