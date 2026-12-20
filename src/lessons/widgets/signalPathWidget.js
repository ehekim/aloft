/**
 * Widget 10: Sinyal yolu diyagramı (güç / veri / GPIO) — köprüde 3B sahneyle senkron.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const PATH_MODES = {
  power: {
    label: 'Güç Yolu',
    color: '#d97706',
    nodes: ['USB Kaynak', 'Regülatör', 'Ana Modül', 'Güç Işığı'],
    sceneIds: ['usb_port', 'voltage_regulator', 'main_module', 'pwr_led'],
    desc: '5 V besleme soketten girer, regülatörde 3.3 V seviyesine düşürülür ve modül ile güç ışığına dağıtılır.'
  },
  data: {
    label: 'Veri Yolu',
    color: '#2c6482',
    nodes: ['USB Soket', 'Köprü Çipi', 'Ana Modül', 'Bellek'],
    sceneIds: ['usb_port', 'usb_uart', 'main_module', 'flash_chip'],
    desc: 'Bilgisayardan gelen yazılım verisi köprü çipinde seri sinyale çevrilip ana modüle ve kalıcı belleğe aktarılır.'
  },
  gpio: {
    label: 'Koddan Işığa',
    color: '#2f855a',
    nodes: ['Bellek', 'İşlemci', 'Çıkış Pini', 'Kullanıcı LED'],
    sceneIds: ['flash_chip', 'esp32_soc', 'main_module', 'gpio2_led'],
    desc: 'Kalıcı bellekteki komut okunur, işlemci çıkış pinini 1 yapar ve kullanıcı LED göstergesi yanar.'
  }
};

export function mountSignalPathWidget(container, cfg = {}, ctx = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let activeKind = PATH_MODES[cfg?.kind] ? cfg.kind : 'power';

  const controls = document.createElement('div');
  controls.className = 'lsn-widget-controls';

  const btns = {};
  for (const [key, def] of Object.entries(PATH_MODES)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lsn-btn';
    b.textContent = def.label;
    b.addEventListener('click', () => {
      activeKind = key;
      sync();
      ctx?.onStageParams?.({ kindParam: key });
      if (ctx?.bridge) {
        ctx.bridge.showPath({ kind: key, partIds: def.sceneIds });
      }
    });
    btns[key] = b;
    controls.appendChild(b);
  }

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 560 110');

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  const sync = () => {
    const def = PATH_MODES[activeKind];
    for (const [k, b] of Object.entries(btns)) {
      b.classList.toggle('lsn-btn-primary', k === activeKind);
    }

    svg.innerHTML = '';
    const xs = [72, 210, 350, 488];
    for (let i = 0; i < xs.length - 1; i++) {
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', String(xs[i] + 44));
      line.setAttribute('x2', String(xs[i + 1] - 44));
      line.setAttribute('y1', '54');
      line.setAttribute('y2', '54');
      line.setAttribute('stroke', def.color);
      line.setAttribute('stroke-width', '3');
      line.setAttribute('stroke-dasharray', '6 4');
      svg.appendChild(line);
    }

    def.nodes.forEach((label, i) => {
      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', String(xs[i] - 48));
      rect.setAttribute('y', '32');
      rect.setAttribute('width', '96');
      rect.setAttribute('height', '44');
      rect.setAttribute('rx', '10');
      rect.setAttribute('fill', '#ffffff');
      rect.setAttribute('stroke', def.color);
      rect.setAttribute('stroke-width', '1.8');
      svg.appendChild(rect);

      const txt = document.createElementNS(SVG_NS, 'text');
      txt.setAttribute('x', String(xs[i]));
      txt.setAttribute('y', '58');
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('font-size', '11.5');
      txt.setAttribute('font-weight', '500');
      txt.setAttribute('fill', '#1e1e1c');
      txt.textContent = label;
      svg.appendChild(txt);
    });

    note.textContent = def.desc;
  };

  sync();
  wrap.append(controls, svg, note);
  container.appendChild(wrap);
  return () => wrap.remove();
}
