/**
 * Widget 1: Atom ve elektron akışı (iletken / yalıtkan, gerilim aç/kapa).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function mountAtomFlowWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  const controls = document.createElement('div');
  controls.className = 'lsn-widget-controls';

  let material = 'conductor'; // 'conductor' | 'insulator'
  let voltageOn = true;

  const btnCond = document.createElement('button');
  btnCond.type = 'button';
  btnCond.className = 'lsn-btn lsn-btn-primary';
  btnCond.textContent = 'İletken (Bakır)';

  const btnIns = document.createElement('button');
  btnIns.type = 'button';
  btnIns.className = 'lsn-btn';
  btnIns.textContent = 'Yalıtkan (Plastik)';

  const btnVolt = document.createElement('button');
  btnVolt.type = 'button';
  btnVolt.className = 'lsn-btn';
  btnVolt.textContent = 'Gerilim: Açık';

  controls.append(btnCond, btnIns, btnVolt);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 560 150');

  const body = document.createElementNS(SVG_NS, 'rect');
  body.setAttribute('x', '24');
  body.setAttribute('y', '24');
  body.setAttribute('width', '512');
  body.setAttribute('height', '102');
  body.setAttribute('rx', '16');
  body.setAttribute('fill', '#f0e7db');
  body.setAttribute('stroke', '#b7895c');
  body.setAttribute('stroke-width', '2');
  svg.appendChild(body);

  // Atom çekirdekleri (sabit örgü)
  const coreXs = [88, 172, 256, 340, 424, 496];
  const coreYs = [54, 96];
  for (const cy of coreYs) {
    for (const cx of coreXs) {
      const atom = document.createElementNS(SVG_NS, 'circle');
      atom.setAttribute('cx', String(cx));
      atom.setAttribute('cy', String(cy));
      atom.setAttribute('r', '10');
      atom.setAttribute('fill', '#d5c7b8');
      atom.setAttribute('stroke', '#8c7a66');
      atom.setAttribute('stroke-width', '1.2');
      svg.appendChild(atom);
    }
  }

  // Serbest elektron noktaları
  const electrons = [];
  for (let i = 0; i < 18; i++) {
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('r', '5');
    c.setAttribute('fill', '#2c6482');
    const baseX = 48 + (i % 9) * 54;
    const baseY = 44 + Math.floor(i / 9) * 62;
    electrons.push({ el: c, x: baseX, y: baseY, baseX, baseY, phase: i * 0.9 });
    svg.appendChild(c);
  }

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  const syncLabels = () => {
    btnCond.classList.toggle('lsn-btn-primary', material === 'conductor');
    btnIns.classList.toggle('lsn-btn-primary', material === 'insulator');
    btnVolt.textContent = `Gerilim: ${voltageOn ? 'Açık' : 'Kapalı'}`;
    body.setAttribute('fill', material === 'conductor' ? '#f2e8dc' : '#e6e8eb');
    body.setAttribute('stroke', material === 'conductor' ? '#b7895c' : '#8a9199');
    if (material === 'conductor' && voltageOn) {
      note.textContent = 'İletkende gerilim uygulandığında serbest elektronlar tek yöne doğru düzenli sürüklenir ve akım oluşur.';
    } else if (material === 'conductor') {
      note.textContent = 'Gerilim kapalıyken elektronlar yerlerinde hafifçe titreşir ancak net bir akım yönü oluşmaz.';
    } else {
      note.textContent = 'Yalıtkanda elektronlar atomlara sıkı bağlıdır; gerilim açık olsa bile kayda değer akım geçmez.';
    }
  };

  btnCond.addEventListener('click', () => {
    material = 'conductor';
    syncLabels();
  });
  btnIns.addEventListener('click', () => {
    material = 'insulator';
    syncLabels();
  });
  btnVolt.addEventListener('click', () => {
    voltageOn = !voltageOn;
    syncLabels();
  });

  syncLabels();
  wrap.append(controls, svg, note);
  container.appendChild(wrap);

  let rafId = null;
  let lastT = performance.now();
  let tAccum = 0;

  const drawFrame = (dt) => {
    tAccum += dt;
    const driftSpeed = material === 'conductor' && voltageOn ? 62 : 0;
    for (const e of electrons) {
      if (driftSpeed > 0) {
        e.x += driftSpeed * dt;
        if (e.x > 522) e.x -= 484;
      } else {
        e.x = e.baseX + Math.sin(tAccum * 3 + e.phase) * (material === 'conductor' ? 4 : 1.5);
      }
      const py = e.baseY + Math.cos(tAccum * 2.5 + e.phase) * (material === 'conductor' ? 4 : 1.2);
      e.el.setAttribute('cx', e.x.toFixed(1));
      e.el.setAttribute('cy', py.toFixed(1));
      e.el.setAttribute('fill', material === 'conductor' ? '#2c6482' : '#7b838c');
    }
  };

  drawFrame(0);
  if (!prefersReducedMotion()) {
    const tick = (now) => {
      const dt = Math.min((now - lastT) / 1000, 0.05);
      lastT = now;
      drawFrame(dt);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  return () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    wrap.remove();
  };
}
