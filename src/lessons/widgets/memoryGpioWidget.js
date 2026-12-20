/**
 * Widget 6: 4-bit bellek kaydı (0/1) ve sanal GPIO LED'leri.
 */

export function mountMemoryGpioWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  const bits = [0, 1, 0, 1];
  const row = document.createElement('div');
  row.style.display = 'grid';
  row.style.gridTemplateColumns = 'repeat(4, minmax(0, 1fr))';
  row.style.gap = '10px';

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  const cells = [];

  const sync = () => {
    bits.forEach((b, idx) => {
      const { btn, led } = cells[idx];
      btn.textContent = String(b);
      btn.classList.toggle('lsn-btn-primary', b === 1);
      led.style.background = b === 1 ? '#3b82f6' : '#c8cdd4';
      led.style.boxShadow = b === 1 ? '0 0 12px rgba(59, 130, 246, 0.5)' : 'none';
    });
    const decimal = bits[0] * 8 + bits[1] * 4 + bits[2] * 2 + bits[3];
    note.textContent = `Bellek değeri: ${bits.join('')} (onluk sistemde ${decimal}). 1 yazılan çıkış pinleri yüksek gerilim verir ve bağlı LED yanar.`;
  };

  for (let i = 0; i < 4; i++) {
    const cell = document.createElement('div');
    cell.style.display = 'flex';
    cell.style.flexDirection = 'column';
    cell.style.alignItems = 'center';
    cell.style.gap = '8px';
    cell.style.padding = '10px';
    cell.style.borderRadius = '10px';
    cell.style.background = '#ffffff';
    cell.style.border = '1px solid rgba(30,30,28,0.1)';

    const lbl = document.createElement('span');
    lbl.style.fontSize = '11px';
    lbl.style.color = '#66665f';
    lbl.textContent = `Pin ${i}`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lsn-btn';
    btn.style.width = '48px';
    btn.addEventListener('click', () => {
      bits[i] = bits[i] === 1 ? 0 : 1;
      sync();
    });

    const led = document.createElement('span');
    led.style.width = '18px';
    led.style.height = '18px';
    led.style.borderRadius = '50%';
    led.style.transition = 'background 0.16s ease, box-shadow 0.16s ease';

    cell.append(lbl, btn, led);
    row.appendChild(cell);
    cells.push({ btn, led });
  }

  sync();
  wrap.append(row, note);
  container.appendChild(wrap);
  return () => wrap.remove();
}
