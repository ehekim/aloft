/**
 * Aloft — Adım Başına Tek Durum Kaynağı (src/lessons/stepStateStore.js)
 *
 * Sol panel özet kartı, sağ görsel alanındaki kontroller, 3B sahne ve
 * köşe HUD grafiği aynı adım durumunu bu store üzerinden okuyup yazar.
 */

export function createStepStore(initialState = {}) {
  const baseline = clonePlain(initialState);
  let state = clonePlain(initialState);
  const listeners = new Set();

  const notify = () => {
    const snap = clonePlain(state);
    for (const fn of Array.from(listeners)) {
      try {
        fn(snap);
      } catch {
        // Tek bir dinleyici hatası diğerlerini etkilemesin
      }
    }
  };

  return {
    get() {
      return clonePlain(state);
    },
    set(patch) {
      if (!patch || typeof patch !== 'object') return state;
      let changed = false;
      const next = { ...state };
      for (const [k, v] of Object.entries(patch)) {
        if (!Object.is(next[k], v)) {
          next[k] = v;
          changed = true;
        }
      }
      if (!changed) return clonePlain(state);
      state = next;
      notify();
      return clonePlain(state);
    },
    reset() {
      state = clonePlain(baseline);
      notify();
      return clonePlain(state);
    },
    subscribe(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    }
  };
}

function clonePlain(obj) {
  if (!obj || typeof obj !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (Array.isArray(v)) out[k] = v.slice();
    else if (v && typeof v === 'object') out[k] = { ...v };
    else out[k] = v;
  }
  return out;
}
