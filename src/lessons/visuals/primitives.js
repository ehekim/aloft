/**
 * Aloft — Ortak SVG Görsel Bileşenleri ve Etkileşim Kontrolleri
 *
 * Kırık beyaz stüdyo estetiğine uygun, sıfır dış bağımlılıklı çizim yardımcıları.
 */

export const SVG_NS = 'http://www.w3.org/2000/svg';

export const VIS_PALETTE = {
  bg: '#F2F0EB',
  paper: '#FAF9F6',
  ink: '#1E1E1C',
  muted: '#5D5D56',
  grid: 'rgba(30, 30, 28, 0.08)',
  line: 'rgba(30, 30, 28, 0.22)',
  slate: '#2C6482',
  slateSoft: '#8FB0C2',
  amber: '#D97706',
  amberSoft: '#FBE8C8',
  sage: '#2F855A',
  sageSoft: '#D7EDE0',
  coral: '#B85C38',
  coralSoft: '#F5DCD1',
  metal: '#B8BEC6',
  stone: '#D8D5CE',
  violet: '#5C4EA6'
};

export function svgEl(tag, attrs = {}, parent = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(el);
  return el;
}

export function createSvgStage(width = 640, height = 380, ariaLabel = 'Teknik çizim') {
  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'lv-svg',
    role: 'img',
    'aria-label': ariaLabel,
    preserveAspectRatio: 'xMidYMid meet'
  });

  // Hafif teknik ızgara arka plan
  svgEl('rect', { x: 0, y: 0, width, height, rx: 12, fill: VIS_PALETTE.bg }, svg);
  const grid = svgEl('g', { stroke: VIS_PALETTE.grid, 'stroke-width': 1 }, svg);
  for (let x = 40; x < width; x += 40) {
    svgEl('line', { x1: x, y1: 16, x2: x, y2: height - 16 }, grid);
  }
  for (let y = 40; y < height; y += 40) {
    svgEl('line', { x1: 16, y1: y, x2: width - 16, y2: y }, grid);
  }

  return svg;
}

export function svgText(parent, x, y, text, opts = {}) {
  const el = svgEl(
    'text',
    {
      x,
      y,
      fill: opts.fill || VIS_PALETTE.ink,
      'font-size': opts.size || 12,
      'font-weight': opts.weight || 500,
      'text-anchor': opts.anchor || 'start',
      'font-family': 'inherit'
    },
    parent
  );
  el.textContent = text;
  return el;
}

export function drawReadout(parent, x, y, w, h, label, valueText, color = VIS_PALETTE.slate) {
  const g = svgEl('g', {}, parent);
  svgEl(
    'rect',
    {
      x,
      y,
      width: w,
      height: h,
      rx: 8,
      fill: VIS_PALETTE.paper,
      stroke: VIS_PALETTE.line,
      'stroke-width': 1
    },
    g
  );
  svgText(g, x + 10, y + 16, label, { size: 10.5, fill: VIS_PALETTE.muted, weight: 500 });
  const valueEl = svgText(g, x + 10, y + h - 10, valueText, {
    size: 14,
    fill: color,
    weight: 600
  });
  return { group: g, valueEl };
}

export function drawBattery(parent, x, y, label = '5 V') {
  const g = svgEl('g', { transform: `translate(${x},${y})` }, parent);
  svgEl('line', { x1: -22, y1: -8, x2: 22, y2: -8, stroke: VIS_PALETTE.ink, 'stroke-width': 3 }, g);
  svgEl('line', { x1: -12, y1: 6, x2: 12, y2: 6, stroke: VIS_PALETTE.ink, 'stroke-width': 3 }, g);
  svgText(g, 28, -4, '+', { size: 12, fill: VIS_PALETTE.coral, weight: 700 });
  svgText(g, 28, 12, '−', { size: 12, fill: VIS_PALETTE.slate, weight: 700 });
  svgText(g, -30, 3, label, { size: 11.5, anchor: 'end', fill: VIS_PALETTE.ink, weight: 600 });
  return g;
}

export function drawResistor(parent, x, y, w = 84, label = 'R', opts = {}) {
  const isVert = Boolean(opts.vertical);
  const g = svgEl('g', { transform: `translate(${x},${y})` }, parent);
  const hw = w / 2;
  let body;
  if (isVert) {
    svgEl('line', { x1: 0, y1: -hw - 14, x2: 0, y2: -hw, stroke: VIS_PALETTE.ink, 'stroke-width': 2.2 }, g);
    svgEl('line', { x1: 0, y1: hw, x2: 0, y2: hw + 14, stroke: VIS_PALETTE.ink, 'stroke-width': 2.2 }, g);
    body = svgEl(
      'rect',
      {
        x: -13,
        y: -hw,
        width: 26,
        height: w,
        rx: 6,
        fill: opts.fill || VIS_PALETTE.amberSoft,
        stroke: opts.stroke || VIS_PALETTE.amber,
        'stroke-width': 2
      },
      g
    );
    svgText(g, -20, 4, label, { size: 11.5, anchor: 'end', fill: VIS_PALETTE.ink, weight: 600 });
  } else {
    svgEl('line', { x1: -hw - 16, y1: 0, x2: -hw, y2: 0, stroke: VIS_PALETTE.ink, 'stroke-width': 2.2 }, g);
    svgEl('line', { x1: hw, y1: 0, x2: hw + 16, y2: 0, stroke: VIS_PALETTE.ink, 'stroke-width': 2.2 }, g);
    body = svgEl(
      'rect',
      {
        x: -hw,
        y: -14,
        width: w,
        height: 28,
        rx: 6,
        fill: opts.fill || VIS_PALETTE.amberSoft,
        stroke: opts.stroke || VIS_PALETTE.amber,
        'stroke-width': 2
      },
      g
    );
    if (Array.isArray(opts.bands)) {
      opts.bands.forEach((col, i) => {
        svgEl(
          'rect',
          { x: -hw + 12 + i * 16, y: -13, width: 7, height: 26, fill: col },
          g
        );
      });
    }
    svgText(g, 0, -21, label, { size: 11.5, anchor: 'middle', fill: VIS_PALETTE.ink, weight: 600 });
  }
  return { group: g, body };
}

export function drawCapacitor(parent, x, y, label = 'C', vertical = false) {
  const g = svgEl(
    'g',
    { transform: `translate(${x},${y})${vertical ? ' rotate(90)' : ''}` },
    parent
  );
  svgEl('line', { x1: -30, y1: 0, x2: -7, y2: 0, stroke: VIS_PALETTE.ink, 'stroke-width': 2.2 }, g);
  svgEl('line', { x1: -7, y1: -22, x2: -7, y2: 22, stroke: VIS_PALETTE.slate, 'stroke-width': 3.5 }, g);
  svgEl('line', { x1: 7, y1: -22, x2: 7, y2: 22, stroke: VIS_PALETTE.slate, 'stroke-width': 3.5 }, g);
  svgEl('line', { x1: 7, y1: 0, x2: 30, y2: 0, stroke: VIS_PALETTE.ink, 'stroke-width': 2.2 }, g);
  if (label && !vertical) {
    svgText(g, 0, -29, label, { size: 11.5, anchor: 'middle', fill: VIS_PALETTE.slate, weight: 600 });
  }
  return g;
}

export function drawInductor(parent, x, y, label = 'L') {
  const g = svgEl('g', { transform: `translate(${x},${y})` }, parent);
  svgEl(
    'path',
    {
      d: 'M -52 0 L -40 0 A 10 10 0 0 1 -20 0 A 10 10 0 0 1 0 0 A 10 10 0 0 1 20 0 A 10 10 0 0 1 40 0 L 52 0',
      fill: 'none',
      stroke: VIS_PALETTE.amber,
      'stroke-width': 3,
      'stroke-linecap': 'round'
    },
    g
  );
  svgText(g, 0, -20, label, { size: 11.5, anchor: 'middle', fill: VIS_PALETTE.amber, weight: 600 });
  return g;
}

export function drawDiode(parent, x, y, angleDeg = 0, color = VIS_PALETTE.slate) {
  const g = svgEl('g', { transform: `translate(${x},${y}) rotate(${angleDeg})` }, parent);
  svgEl('line', { x1: -26, y1: 0, x2: -11, y2: 0, stroke: VIS_PALETTE.ink, 'stroke-width': 2.2 }, g);
  svgEl('polygon', { points: '-11,-12 -11,12 11,0', fill: color, stroke: color, 'stroke-width': 1.5 }, g);
  svgEl('line', { x1: 11, y1: -12, x2: 11, y2: 12, stroke: VIS_PALETTE.ink, 'stroke-width': 3 }, g);
  svgEl('line', { x1: 11, y1: 0, x2: 26, y2: 0, stroke: VIS_PALETTE.ink, 'stroke-width': 2.2 }, g);
  return g;
}

export function drawLed(parent, x, y, color = VIS_PALETTE.sage, label = 'LED') {
  const g = svgEl('g', { transform: `translate(${x},${y})` }, parent);
  const glow = svgEl('circle', { cx: 0, cy: 0, r: 26, fill: color, opacity: 0.14 }, g);
  const body = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 15, fill: color, opacity: 0.45, stroke: color, 'stroke-width': 2 },
    g
  );
  svgEl('path', { d: 'M -8 -18 L -14 -26 M 6 -18 L 12 -26', stroke: color, 'stroke-width': 1.8 }, g);
  if (label) {
    svgText(g, 0, 32, label, { size: 11, anchor: 'middle', fill: VIS_PALETTE.ink, weight: 600 });
  }
  return { group: g, glow, body };
}

export function drawGround(parent, x, y) {
  const g = svgEl('g', { transform: `translate(${x},${y})` }, parent);
  svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 10, stroke: VIS_PALETTE.ink, 'stroke-width': 2.2 }, g);
  svgEl('line', { x1: -14, y1: 10, x2: 14, y2: 10, stroke: VIS_PALETTE.ink, 'stroke-width': 2.2 }, g);
  svgEl('line', { x1: -9, y1: 16, x2: 9, y2: 16, stroke: VIS_PALETTE.ink, 'stroke-width': 2 }, g);
  svgEl('line', { x1: -4, y1: 22, x2: 4, y2: 22, stroke: VIS_PALETTE.ink, 'stroke-width': 1.8 }, g);
  return g;
}

export function drawSwitch(parent, x, y, closed = true) {
  const g = svgEl('g', { transform: `translate(${x},${y})` }, parent);
  svgEl('circle', { cx: -20, cy: 0, r: 4, fill: VIS_PALETTE.ink }, g);
  svgEl('circle', { cx: 20, cy: 0, r: 4, fill: VIS_PALETTE.ink }, g);
  const arm = svgEl(
    'line',
    {
      x1: -20,
      y1: 0,
      x2: closed ? 20 : 15,
      y2: closed ? 0 : -18,
      stroke: closed ? VIS_PALETTE.sage : VIS_PALETTE.coral,
      'stroke-width': 3,
      'stroke-linecap': 'round'
    },
    g
  );
  return { group: g, arm };
}

export function drawWirePath(parent, d, color = VIS_PALETTE.ink, width = 2.4, dashed = false) {
  return svgEl(
    'path',
    {
      d,
      fill: 'none',
      stroke: color,
      'stroke-width': width,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      ...(dashed ? { 'stroke-dasharray': '6 5' } : {})
    },
    parent
  );
}

/**
 * Verilen polyline noktaları üzerinde hareket eden elektron/akım noktaları döndürür.
 */
export function createDotRunner(parent, points, count = 8, color = VIS_PALETTE.slate, radius = 4.2) {
  const segLens = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
    segLens.push(len);
    total += len;
  }
  const dots = [];
  for (let i = 0; i < count; i++) {
    dots.push(svgEl('circle', { cx: points[0][0], cy: points[0][1], r: radius, fill: color }, parent));
  }
  const sampleAt = (u) => {
    const dist = (((u % 1) + 1) % 1) * (total || 1);
    let acc = 0;
    for (let i = 0; i < segLens.length; i++) {
      if (acc + segLens[i] >= dist || i === segLens.length - 1) {
        const local = segLens[i] > 0 ? (dist - acc) / segLens[i] : 0;
        const a = points[i];
        const b = points[i + 1];
        return [a[0] + (b[0] - a[0]) * local, a[1] + (b[1] - a[1]) * local];
      }
      acc += segLens[i];
    }
    return points[0];
  };
  return {
    dots,
    update(phase, visible = true) {
      for (let i = 0; i < dots.length; i++) {
        dots[i].setAttribute('opacity', visible ? '1' : '0');
        if (!visible) continue;
        const [x, y] = sampleAt(phase + i / dots.length);
        dots[i].setAttribute('cx', x.toFixed(1));
        dots[i].setAttribute('cy', y.toFixed(1));
      }
    }
  };
}

export function drawHeatGlow(parent, cx, cy, rx = 50, ry = 30) {
  return svgEl(
    'ellipse',
    {
      cx,
      cy,
      rx,
      ry,
      fill: VIS_PALETTE.coral,
      opacity: 0.16
    },
    parent
  );
}

export function makeSlider(parent, { label, min, max, step = 1, value, format, onInput }) {
  const wrap = document.createElement('label');
  wrap.className = 'lv-ctrl-field';
  const head = document.createElement('span');
  head.className = 'lv-ctrl-label';
  const titleSpan = document.createElement('span');
  titleSpan.textContent = label;
  const valSpan = document.createElement('strong');
  valSpan.textContent = format ? format(value) : String(value);
  head.append(titleSpan, valSpan);

  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  input.dataset.visualControl = 'slider';
  input.setAttribute('aria-label', label);
  input.addEventListener('input', () => {
    const num = Number(input.value);
    valSpan.textContent = format ? format(num) : String(num);
    onInput?.(num);
  });

  wrap.append(head, input);
  parent.appendChild(wrap);
  return {
    input,
    setValue(v) {
      input.value = String(v);
      valSpan.textContent = format ? format(v) : String(v);
    }
  };
}

export function makeToggle(parent, { label, checked = false, onChange }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `lv-ctrl-toggle${checked ? ' is-on' : ''}`;
  btn.dataset.visualControl = 'toggle';
  btn.setAttribute('aria-pressed', String(Boolean(checked)));
  btn.textContent = label;
  let state = Boolean(checked);
  btn.addEventListener('click', () => {
    state = !state;
    btn.classList.toggle('is-on', state);
    btn.setAttribute('aria-pressed', String(state));
    onChange?.(state);
  });
  parent.appendChild(btn);
  return btn;
}

export function makeSegmented(parent, { options, value, onChange }) {
  const wrap = document.createElement('div');
  wrap.className = 'lv-ctrl-seg';
  wrap.setAttribute('role', 'group');
  const buttons = [];
  for (const opt of options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `lv-ctrl-seg-btn${opt.value === value ? ' is-active' : ''}`;
    b.dataset.visualControl = 'segment';
    b.dataset.value = String(opt.value);
    b.textContent = opt.label;
    b.addEventListener('click', () => {
      for (const other of buttons) {
        other.classList.toggle('is-active', other === b);
      }
      onChange?.(opt.value);
    });
    buttons.push(b);
    wrap.appendChild(b);
  }
  parent.appendChild(wrap);
  return { wrap, buttons };
}
