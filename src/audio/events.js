/**
 * Anatome — Ses olay veri yolu (EventTarget tabanlı).
 *
 * Sahne, patlatma ve girdi modülleri ses motorunu doğrudan import etmek yerine
 * bu hafif olay veri yolu üzerinden olay yayınlar.
 *
 * Olaylar:
 *  - hover:part    { id }
 *  - select        { id }
 *  - back          {}
 *  - state         { state: 'COLLAPSED' | 'EXPLODING' | 'EXPLODED' | 'COLLAPSING' }
 *  - part:detach   { id, ekranX }
 *  - part:snap     { id, ekranX }
 *  - zoom:delta    { hiz }
 *  - grab:start    { eller }
 *  - grab:end      { eller }
 *  - hand:found    { count? }
 *  - hand:lost     {}
 *  - hold:progress { jest, progress }   (progress: 0..1)
 *  - ui:click      { id? }
 */

export const soundEvents = new EventTarget();

/**
 * Ses olayı yayınlar.
 * @param {string} type
 * @param {object} [detail]
 */
export function emitSound(type, detail = {}) {
  soundEvents.dispatchEvent(new CustomEvent(type, { detail }));
}

/**
 * Ses olayına abone olur, abonelikten çıkma fonksiyonu döndürür.
 * @param {string} type
 * @param {(detail: any, event: CustomEvent) => void} handler
 * @returns {() => void}
 */
export function onSound(type, handler) {
  const listener = (event) => {
    handler(event.detail ?? {}, event);
  };
  soundEvents.addEventListener(type, listener);
  return () => soundEvents.removeEventListener(type, listener);
}
