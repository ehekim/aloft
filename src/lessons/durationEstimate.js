/**
 * Aloft — Ders Süresi Tahmin Yardımcısı (Kelime + Etkileşim)
 *
 * Saf fonksiyon: birim testlerde her dersin 13–17 dk aralığında olduğunu doğrular.
 */

const WORDS_PER_MIN = 135;

export function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function estimateLessonMinutes(lesson) {
  const steps = Array.isArray(lesson?.adimlar) ? lesson.adimlar : [];
  let words = 0;
  let interactionMin = 0;

  for (const step of steps) {
    words +=
      countWords(step.baslik) +
      countWords(step.metin) +
      countWords(step.aklinda_kalsin || '') +
      countWords(step.derin || '') * 0.55 +
      countWords(step.uyari || '');
    if (step.blok === 'kisa_ornekleme' || step.blok === 'baglanti_semasi') {
      interactionMin += 1.0;
    }
    if (step.widget?.type === 'calcPractice') {
      const qCount = Array.isArray(step.widget.sorular) ? step.widget.sorular.length : 1;
      interactionMin += qCount * 1.3;
    } else if (step.widget?.type === 'miniQuiz') {
      interactionMin += 0.85;
    } else if (step.widget?.type) {
      interactionMin += 1.45;
    }
  }

  const readingMin = words / WORDS_PER_MIN;
  const total = readingMin + interactionMin;
  return {
    words,
    readingMin: Number(readingMin.toFixed(2)),
    interactionMin: Number(interactionMin.toFixed(2)),
    estimatedMin: Number(total.toFixed(2))
  };
}
