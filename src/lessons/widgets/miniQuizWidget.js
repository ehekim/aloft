/**
 * Widget 11: Mini sınav bileşeni (anında sakin açıklama, ünlem ve emoji yok).
 */

export function mountMiniQuizWidget(container, cfg = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  const qEl = document.createElement('div');
  qEl.style.fontSize = '14.5px';
  qEl.style.fontWeight = '500';
  qEl.style.color = '#1e1e1c';
  qEl.textContent = cfg.soru || 'Soru bulunamadı.';

  const optsEl = document.createElement('div');
  optsEl.className = 'lsn-quiz-options';

  const feedbackEl = document.createElement('p');
  feedbackEl.className = 'lsn-quiz-feedback';
  feedbackEl.hidden = true;

  const buttons = [];
  const options = Array.isArray(cfg.secenekler) ? cfg.secenekler : [];
  const correctIdx = Number(cfg.dogru ?? 0);

  options.forEach((optText, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lsn-quiz-opt';
    btn.textContent = optText;
    btn.addEventListener('click', () => {
      buttons.forEach((b, bi) => {
        b.classList.remove('is-correct', 'is-wrong');
        if (bi === correctIdx) b.classList.add('is-correct');
        else if (bi === idx && idx !== correctIdx) b.classList.add('is-wrong');
      });
      const prefix = idx === correctIdx ? 'Doğru seçim. ' : 'Bu seçenek doğru değil. ';
      feedbackEl.textContent = prefix + (cfg.aciklama || '');
      feedbackEl.hidden = false;
    });
    buttons.push(btn);
    optsEl.appendChild(btn);
  });

  wrap.append(qEl, optsEl, feedbackEl);
  container.appendChild(wrap);
  return () => wrap.remove();
}
