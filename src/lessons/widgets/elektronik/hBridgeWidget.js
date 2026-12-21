/**
 * Elektronik M6 Widget 1: H-Köprüsü Yön ve Shoot-Through Hatası (`hBridge`)
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf H-köprüsü durum değerlendirmesi (birim testlere açıktır).
 */
export function evaluateHBridgeState(state = 'forward') {
  switch (state) {
    case 'forward':
      return {
        state,
        switches: { s1: true, s2: false, s3: false, s4: true },
        direction: 'İleri (saat yönü)',
        safe: true,
        detail: 'S1 ve S4 kapalıdır: akım motordan soldan sağa geçer.'
      };
    case 'reverse':
      return {
        state,
        switches: { s1: false, s2: true, s3: true, s4: false },
        direction: 'Geri (ters yön)',
        safe: true,
        detail: 'S2 ve S3 kapalıdır: akım motordan sağdan sola ters yönde geçer.'
      };
    case 'brake':
      return {
        state,
        switches: { s1: false, s2: true, s3: false, s4: true },
        direction: 'Fren (kısa devre sönümleme)',
        safe: true,
        detail: 'İki alt anahtar kapalıdır: motor uçları birbirine bağlanır ve dönme enerjisi hızla sönümlenir.'
      };
    case 'shoot':
      return {
        state,
        switches: { s1: true, s2: true, s3: false, s4: false },
        direction: 'Kısa devre hatası (shoot-through)',
        safe: false,
        detail: 'Tehlike: Aynı koldaki S1 ve S2 aynı anda açık kalırsa besleme doğrudan toprağa kısa devre olur ve sürücü hızla yanar.'
      };
    default:
      return {
        state: 'coast',
        switches: { s1: false, s2: false, s3: false, s4: false },
        direction: 'Serbest dönüş (coast)',
        safe: true,
        detail: 'Tüm anahtarlar açıktır: motor kendi ataletiyle yavaşlayarak durur.'
      };
  }
}

export function mountHBridgeWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let activeState = 'forward';
  const row = document.createElement('div');
  row.className = 'lsn-widget-toggle-row';
  const opts = [
    { key: 'forward', label: 'İleri' },
    { key: 'reverse', label: 'Geri' },
    { key: 'brake', label: 'Fren' },
    { key: 'coast', label: 'Serbest' },
    { key: 'shoot', label: 'Hata: Kısa devre', danger: true }
  ];
  const btns = opts.map((o) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `lsn-chip-btn${o.danger ? ' is-danger' : ''}`;
    b.textContent = o.label;
    b.addEventListener('click', () => {
      activeState = o.key;
      render();
    });
    row.appendChild(b);
    return { o, b };
  });

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 138');
  const banner = document.createElement('div');
  banner.className = 'lsn-fault-banner';

  wrap.append(row, svg, banner);
  container.appendChild(wrap);

  const render = () => {
    btns.forEach(({ o, b }) => b.classList.toggle('is-active', o.key === activeState));
    const st = evaluateHBridgeState(activeState);
    const swColor = (on, isFault) => (on ? (isFault ? '#a63d20' : '#2f855a') : '#b8bec6');
    const fault = !st.safe;

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="130" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <line x1="120" y1="22" x2="300" y2="22" stroke="#b85c38" stroke-width="2"/>
      <line x1="120" y1="116" x2="300" y2="116" stroke="#3c444c" stroke-width="2"/>
      <line x1="120" y1="22" x2="120" y2="116" stroke="#7f858a" stroke-width="2"/>
      <line x1="300" y1="22" x2="300" y2="116" stroke="#7f858a" stroke-width="2"/>
      <line x1="120" y1="69" x2="300" y2="69" stroke="${st.state === 'forward' || st.state === 'reverse' ? '#2c6482' : '#9aa0a6'}" stroke-width="2.2"/>
      <circle cx="210" cy="69" r="22" fill="#e6ecf0" stroke="#2c6482" stroke-width="2"/>
      <text x="210" y="74" text-anchor="middle" font-size="13" font-weight="700" fill="#1f536e">M</text>
      <rect x="98" y="34" width="44" height="20" rx="4" fill="${swColor(st.switches.s1, fault)}"/>
      <text x="120" y="48" text-anchor="middle" font-size="9.5" fill="#fff">S1</text>
      <rect x="98" y="84" width="44" height="20" rx="4" fill="${swColor(st.switches.s2, fault)}"/>
      <text x="120" y="98" text-anchor="middle" font-size="9.5" fill="#fff">S2</text>
      <rect x="278" y="34" width="44" height="20" rx="4" fill="${swColor(st.switches.s3, false)}"/>
      <text x="300" y="48" text-anchor="middle" font-size="9.5" fill="#fff">S3</text>
      <rect x="278" y="84" width="44" height="20" rx="4" fill="${swColor(st.switches.s4, false)}"/>
      <text x="300" y="98" text-anchor="middle" font-size="9.5" fill="#fff">S4</text>
      <text x="210" y="16" text-anchor="middle" font-size="9" fill="#8a4b04">+V_M</text>
      <text x="210" y="128" text-anchor="middle" font-size="9" fill="#44443f">GND</text>
    `;

    banner.className = `lsn-fault-banner${st.safe ? ' is-safe' : ''}`;
    banner.textContent = `${st.direction}. ${st.detail}`;
  };
  render();
}
