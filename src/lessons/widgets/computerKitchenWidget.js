/**
 * Widget 4: "Bilgisayar nedir?" — restoran mutfağı benzetmesi ve PC / mikrodenetleyici farkı.
 */

export function mountComputerKitchenWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let mode = 'mcu'; // 'mcu' | 'pc'

  const controls = document.createElement('div');
  controls.className = 'lsn-widget-controls';
  const btnMcu = document.createElement('button');
  btnMcu.type = 'button';
  btnMcu.className = 'lsn-btn lsn-btn-primary';
  btnMcu.textContent = 'Mikrodenetleyici';
  const btnPc = document.createElement('button');
  btnPc.type = 'button';
  btnPc.className = 'lsn-btn';
  btnPc.textContent = 'Klasik Bilgisayar';
  controls.append(btnMcu, btnPc);

  const grid = document.createElement('div');
  grid.style.display = 'grid';
  grid.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
  grid.style.gap = '10px';

  const items = [
    { role: 'Aşçı', tech: 'İşlemci (CPU)', desc: 'Tarifi sırayla okur ve hesaplama yapar.' },
    { role: 'Tezgah', tech: 'RAM (Geçici Bellek)', desc: 'O an kullanılan veriyi tutar, elektrik gidince boşalır.' },
    { role: 'Tarif Defteri', tech: 'Flash (Kalıcı Bellek)', desc: 'Programı elektrik kesilse bile saklar.' },
    { role: 'Servis Penceresi', tech: 'Giriş / Çıkış (G/Ç)', desc: 'Dışarıdan veri alır ve dış dünyaya tepki verir.' }
  ];

  for (const it of items) {
    const card = document.createElement('div');
    card.style.padding = '10px 12px';
    card.style.borderRadius = '10px';
    card.style.background = '#ffffff';
    card.style.border = '1px solid rgba(30,30,28,0.1)';
    const titleEl = document.createElement('div');
    titleEl.style.fontSize = '12px';
    titleEl.style.color = '#2c6482';
    titleEl.style.fontWeight = '600';
    titleEl.textContent = `${it.role} → ${it.tech}`;
    const descEl = document.createElement('div');
    descEl.style.fontSize = '12.5px';
    descEl.style.color = '#4a4a45';
    descEl.style.marginTop = '4px';
    descEl.textContent = it.desc;
    card.append(titleEl, descEl);
    grid.appendChild(card);
  }

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  const sync = () => {
    btnMcu.classList.toggle('lsn-btn-primary', mode === 'mcu');
    btnPc.classList.toggle('lsn-btn-primary', mode === 'pc');
    note.textContent =
      mode === 'mcu'
        ? 'Mikrodenetleyici bu dört bölümü tek bir küçük çipin içine sıkıştırır, çok az enerji tüketir ve genellikle tek bir görevi kesintisiz çalıştırır.'
        : 'Klasik bir bilgisayarda bu parçalar büyük ayrı modüller halindedir; aynı anda işletim sistemi ve onlarca program çalıştırmak için tasarlanmıştır.';
  };

  btnMcu.addEventListener('click', () => {
    mode = 'mcu';
    sync();
  });
  btnPc.addEventListener('click', () => {
    mode = 'pc';
    sync();
  });

  sync();
  wrap.append(controls, grid, note);
  container.appendChild(wrap);
  return () => wrap.remove();
}
