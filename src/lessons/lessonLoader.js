/**
 * Aloft — İki Yollu Ders ve Track Lazy Yükleyici
 *
 * Yol metadata'sı (`tracks.json`) hafiftir; her yolun widget paketi ve
 * her dersin JSON içeriği yalnızca açıldığında ayrı chunk olarak yüklenir.
 */

import tracksData from './tracks.json';

const TRACK_LOADERS = {
  'temel-elektrik': () => import('./tracks/temelElektrikTrack.js'),
  elektronik: () => import('./tracks/elektronikTrack.js')
};

const trackCache = new Map();
const lessonCache = new Map();

export function getTracks() {
  return tracksData.yollar || [];
}

export function getTrackById(trackId) {
  return getTracks().find((t) => t.id === trackId) || null;
}

export function getTrackLessons(trackId) {
  const track = getTrackById(trackId);
  if (!track) return [];
  const out = [];
  for (const mod of track.moduller || []) {
    if (mod.durum !== 'aktif') continue;
    for (const lesson of mod.dersler || []) {
      out.push({ ...lesson, moduleId: mod.id, moduleTitle: mod.baslik, trackId: track.id });
    }
  }
  return out;
}

export function getAllActiveLessons() {
  const out = [];
  for (const track of getTracks()) {
    out.push(...getTrackLessons(track.id));
  }
  return out;
}

export function findLessonMeta(lessonId) {
  for (const track of getTracks()) {
    const trackLessons = getTrackLessons(track.id);
    for (const mod of track.moduller || []) {
      if (mod.durum !== 'aktif') continue;
      const lesson = (mod.dersler || []).find((l) => l.id === lessonId);
      if (lesson) {
        return {
          track,
          module: mod,
          lesson,
          trackLessons,
          indexInTrack: trackLessons.findIndex((l) => l.id === lessonId)
        };
      }
    }
  }
  return null;
}

export async function loadTrackBundle(trackId) {
  if (trackCache.has(trackId)) return trackCache.get(trackId);
  const loader = TRACK_LOADERS[trackId];
  if (!loader) {
    throw new Error(`Bilinmeyen ders yolu: ${trackId}`);
  }
  const bundle = await loader();
  trackCache.set(trackId, bundle);
  return bundle;
}

export async function loadLessonWithTrack(lessonId) {
  const meta = findLessonMeta(lessonId);
  if (!meta) {
    throw new Error(`Bilinmeyen ders id: ${lessonId}`);
  }
  const bundle = await loadTrackBundle(meta.track.id);
  if (lessonCache.has(lessonId)) {
    return { meta, bundle, data: lessonCache.get(lessonId) };
  }
  const data = await bundle.loadLesson(lessonId);
  lessonCache.set(lessonId, data);
  return { meta, bundle, data };
}
