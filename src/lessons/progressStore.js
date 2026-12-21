/**
 * Aloft — Ders İlerleme Deposu ve v1 -> v2 Taşıma Yardımcıları
 *
 * Yalnızca tamamlanma ve ulaşılan adım bilgisini saklar; puan veya kilit içermez.
 * localStorage erişimi her zaman try/catch içindedir.
 */

export const LESSONS_PROGRESS_KEY_V1 = 'aloft.lessonsProgress.v1';
export const LESSONS_PROGRESS_KEY = 'aloft.lessonsProgress.v2';

/**
 * Saf v1 -> v2 ilerleme taşıma fonksiyonu (birim testlere açıktır).
 * @param {object|null} v1Obj
 */
export function migrateProgressV1ToV2(v1Obj) {
  const lessons = {};
  if (v1Obj && typeof v1Obj === 'object') {
    const src = v1Obj.lessons && typeof v1Obj.lessons === 'object' ? v1Obj.lessons : v1Obj;
    for (const [id, entry] of Object.entries(src)) {
      if (!entry || typeof entry !== 'object') continue;
      if (id === 'version' || id === 'lessons' || id === 'lastTrackId') continue;
      lessons[id] = {
        maxStep: Math.max(0, Number(entry.maxStep) || 0),
        bitti: Boolean(entry.bitti)
      };
    }
  }
  return {
    version: 2,
    lessons,
    lastTrackId: v1Obj && typeof v1Obj.lastTrackId === 'string' ? v1Obj.lastTrackId : null
  };
}

function getDefaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadProgress(storage = getDefaultStorage()) {
  if (!storage) {
    return { version: 2, lessons: {}, lastTrackId: null };
  }
  try {
    const rawV2 = storage.getItem(LESSONS_PROGRESS_KEY);
    if (rawV2) {
      const parsedV2 = JSON.parse(rawV2);
      if (parsedV2 && typeof parsedV2 === 'object' && parsedV2.version === 2) {
        return migrateProgressV1ToV2(parsedV2);
      }
    }
    const rawV1 = storage.getItem(LESSONS_PROGRESS_KEY_V1);
    if (rawV1) {
      const migrated = migrateProgressV1ToV2(JSON.parse(rawV1));
      storage.setItem(LESSONS_PROGRESS_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    // localStorage kapalıysa sessizce boş durum döndür
  }
  return { version: 2, lessons: {}, lastTrackId: null };
}

export function saveProgress(state, storage = getDefaultStorage()) {
  if (!storage || !state) return;
  try {
    storage.setItem(LESSONS_PROGRESS_KEY, JSON.stringify(state));
  } catch {
    // localStorage kapalıysa sessizce devam et
  }
}

export function getLessonProgress(state, lessonId) {
  return state?.lessons?.[lessonId] || { maxStep: 0, bitti: false };
}

export function markLessonStep(state, lessonId, stepIdx, totalSteps) {
  if (!state.lessons || typeof state.lessons !== 'object') {
    state.lessons = {};
  }
  const prev = state.lessons[lessonId] || { maxStep: 0, bitti: false };
  const maxStep = Math.max(prev.maxStep || 0, stepIdx + 1);
  const bitti = Boolean(prev.bitti) || (totalSteps > 0 && stepIdx + 1 >= totalSteps);
  state.lessons[lessonId] = { maxStep, bitti };
  return state.lessons[lessonId];
}
