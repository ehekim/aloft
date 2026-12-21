/**
 * Elektronik Ortak Widget: ESP32 Bağlantı Şeması Çizici (`wiringDiagram`)
 *
 * 3B kart sahnesini AÇMADAN sade, çevrimdışı SVG bağlantı şemaları üretir.
 * Şemalar: `transistor_load`, `sensor_adc`, `motor_driver`.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function getDiagramMarkup(kind) {
  if (kind === 'sensor_adc') {
    return `
      <rect x="4" y="4" width="412" height="176" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.1)"/>
      <rect x="20" y="34" width="110" height="118" rx="8" fill="#e6ecf0" stroke="#2c6482" stroke-width="2"/>
      <text x="75" y="56" text-anchor="middle" font-size="11" font-weight="600" fill="#1f536e">ESP32</text>
      <text x="75" y="84" text-anchor="middle" font-size="9.5" fill="#1e1e1c">3V3</text>
      <text x="75" y="108" text-anchor="middle" font-size="9.5" font-weight="600" fill="#226644">GPIO34 (ADC1)</text>
      <text x="75" y="132" text-anchor="middle" font-size="9.5" fill="#1e1e1c">GND</text>
      <line x1="130" y1="80" x2="290" y2="80" stroke="#b85c38" stroke-width="2"/>
      <line x1="130" y1="104" x2="290" y2="104" stroke="#226644" stroke-width="2"/>
      <line x1="130" y1="128" x2="355" y2="128" stroke="#3c444c" stroke-width="2"/>
      <rect x="275" y="64" width="30" height="16" rx="3" fill="#e8dcc0" stroke="#8a5a0c" stroke-width="1.4" transform="rotate(90 290 72)"/>
      <text x="315" y="68" font-size="9.5" fill="#44443f">R sabit (10 kΩ)</text>
      <rect x="275" y="108" width="30" height="16" rx="3" fill="#d9ead3" stroke="#2f855a" stroke-width="1.4" transform="rotate(90 290 116)"/>
      <text x="315" y="119" font-size="9.5" fill="#226644">NTC / LDR</text>
      <line x1="355" y1="104" x2="355" y2="128" stroke="#2c6482" stroke-width="2" stroke-dasharray="3 2"/>
      <line x1="290" y1="104" x2="355" y2="104" stroke="#2c6482" stroke-width="2"/>
      <rect x="342" y="111" width="26" height="10" rx="2" fill="#e6ecf0" stroke="#2c6482" stroke-width="1.4"/>
      <text x="355" y="96" text-anchor="middle" font-size="9" fill="#1f536e">100 nF</text>
      <text x="210" y="168" text-anchor="middle" font-size="9.5" fill="#55554f">Wi-Fi açıkken ADC1 (GPIO32–39) kullan; ADC2 çakışır.</text>
    `;
  }
  if (kind === 'motor_driver') {
    return `
      <rect x="4" y="4" width="412" height="184" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.1)"/>
      <rect x="18" y="34" width="96" height="114" rx="8" fill="#e6ecf0" stroke="#2c6482" stroke-width="2"/>
      <text x="66" y="54" text-anchor="middle" font-size="11" font-weight="600" fill="#1f536e">ESP32</text>
      <text x="66" y="78" text-anchor="middle" font-size="9" fill="#1e1e1c">GPIO PWM</text>
      <text x="66" y="98" text-anchor="middle" font-size="9" fill="#1e1e1c">IN1 / IN2</text>
      <text x="66" y="128" text-anchor="middle" font-size="9" fill="#1e1e1c">GND</text>
      <rect x="160" y="28" width="110" height="126" rx="8" fill="#ffffff" stroke="#44443f" stroke-width="2"/>
      <text x="215" y="50" text-anchor="middle" font-size="10.5" font-weight="600" fill="#1e1e1c">H-Köprü</text>
      <text x="215" y="65" text-anchor="middle" font-size="9" fill="#55554f">Sürücü Entegre</text>
      <text x="215" y="128" text-anchor="middle" font-size="9" fill="#1e1e1c">Ortak GND</text>
      <line x1="114" y1="75" x2="160" y2="75" stroke="#2c6482" stroke-width="2"/>
      <line x1="114" y1="95" x2="160" y2="95" stroke="#226644" stroke-width="2"/>
      <line x1="114" y1="126" x2="160" y2="126" stroke="#3c444c" stroke-width="2.2"/>
      <rect x="308" y="34" width="90" height="44" rx="8" fill="#fef3e2" stroke="#c97a16" stroke-width="2"/>
      <text x="353" y="53" text-anchor="middle" font-size="9.5" font-weight="600" fill="#8a4b04">Ayrı Motor</text>
      <text x="353" y="66" text-anchor="middle" font-size="9" fill="#8a4b04">Beslemesi (V_M)</text>
      <line x1="270" y1="54" x2="308" y2="54" stroke="#b85c38" stroke-width="2"/>
      <line x1="270" y1="126" x2="353" y2="126" stroke="#3c444c" stroke-width="2"/>
      <circle cx="348" cy="108" r="20" fill="#e6ecf0" stroke="#2c6482" stroke-width="2"/>
      <text x="348" y="112" text-anchor="middle" font-size="11" font-weight="700" fill="#1f536e">M</text>
      <line x1="270" y1="100" x2="328" y2="100" stroke="#2c6482" stroke-width="2"/>
      <line x1="270" y1="114" x2="328" y2="114" stroke="#2c6482" stroke-width="2"/>
      <text x="210" y="176" text-anchor="middle" font-size="9.5" fill="#55554f">Motor beslemesini ESP32 3V3 pininden alma; GND hatlarını birleştir.</text>
    `;
  }
  return `
    <rect x="4" y="4" width="412" height="176" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.1)"/>
    <rect x="20" y="34" width="102" height="114" rx="8" fill="#e6ecf0" stroke="#2c6482" stroke-width="2"/>
    <text x="71" y="56" text-anchor="middle" font-size="11" font-weight="600" fill="#1f536e">ESP32</text>
    <text x="71" y="92" text-anchor="middle" font-size="9.5" fill="#1e1e1c">GPIO (3.3 V)</text>
    <text x="71" y="132" text-anchor="middle" font-size="9.5" fill="#1e1e1c">GND</text>
    <line x1="122" y1="88" x2="170" y2="88" stroke="#226644" stroke-width="2"/>
    <rect x="170" y="78" width="48" height="20" rx="4" fill="#e8dcc0" stroke="#8a5a0c" stroke-width="1.5"/>
    <text x="194" y="92" text-anchor="middle" font-size="9.5" fill="#7c4a0d">R_B / R_G</text>
    <line x1="218" y1="88" x2="262" y2="88" stroke="#226644" stroke-width="2"/>
    <circle cx="278" cy="96" r="20" fill="#ffffff" stroke="#1e1e1c" stroke-width="2"/>
    <text x="278" y="100" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e1e1c">Q1</text>
    <line x1="122" y1="128" x2="278" y2="128" stroke="#3c444c" stroke-width="2"/>
    <line x1="278" y1="116" x2="278" y2="128" stroke="#3c444c" stroke-width="2"/>
    <line x1="278" y1="30" x2="278" y2="76" stroke="#b85c38" stroke-width="2"/>
    <rect x="292" y="38" width="76" height="32" rx="6" fill="#fef3e2" stroke="#c97a16" stroke-width="1.8"/>
    <text x="330" y="58" text-anchor="middle" font-size="9.5" fill="#8a4b04">Yük / Röle</text>
    <line x1="278" y1="30" x2="330" y2="30" stroke="#b85c38" stroke-width="2"/>
    <line x1="330" y1="30" x2="330" y2="38" stroke="#b85c38" stroke-width="2"/>
    <line x1="330" y1="70" x2="330" y2="76" stroke="#b85c38" stroke-width="2"/>
    <line x1="278" y1="76" x2="330" y2="76" stroke="#b85c38" stroke-width="2"/>
    <text x="330" y="24" text-anchor="middle" font-size="9" fill="#8a4b04">+V_yük (ör. 5–12 V)</text>
    <text x="382" y="58" font-size="9" fill="#2c6482">Flyback</text>
    <text x="210" y="168" text-anchor="middle" font-size="9.5" fill="#55554f">Endüktif yüklerde flyback diyotu ve 10 kΩ pull-down önerilir.</text>
  `;
}

export function mountWiringDiagramWidget(container, config = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';
  const kind = config.sema || 'transistor_load';

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', kind === 'motor_driver' ? '0 0 420 192' : '0 0 420 184');
  svg.innerHTML = getDiagramMarkup(kind);

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';
  note.textContent = config.not || 'Bu şema kavramsal bağlantı rehberidir; 3B kart sahnesi açılmaz.';

  wrap.append(svg, note);
  container.appendChild(wrap);
}
