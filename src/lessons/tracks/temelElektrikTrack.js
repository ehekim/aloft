/**
 * Aloft — Temel Elektrik Yolu Lazy Paketi (E1–E5)
 *
 * Faz 3'te temel-e1..temel-e5 içerikleri ve 11 yeni widget ile doldurulur.
 */

const LOADERS = {};

export const TRACK_ID = 'temel-elektrik';
export const widgets = {};

export async function loadLesson(lessonId) {
  const loader = LOADERS[lessonId];
  if (!loader) {
    const err = new Error(`Temel Elektrik dersi henüz yüklenmedi: ${lessonId}`);
    err.code = 'LESSON_PENDING';
    throw err;
  }
  const mod = await loader();
  return mod.default || mod;
}
