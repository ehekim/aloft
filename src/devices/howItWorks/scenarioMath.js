/**
 * Aloft — "Nasıl Çalışır?" Senaryo Matematiği (saf fonksiyonlar, DOM/Three bağımlılığı yok)
 */

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

/**
 * Tank tipi (diferansiyel) sürüş karıştırıcısı.
 * x: sağ (+1) / sol (-1), y: ileri (+1) / geri (-1)
 */
export function mixDifferentialDrive(x = 0, y = 0) {
  const cx = clamp(Number(x) || 0, -1, 1);
  const cy = clamp(Number(y) || 0, -1, 1);
  const left = clamp(cy + cx, -1, 1);
  const right = clamp(cy - cx, -1, 1);

  const eps = 0.08;
  let maneuver;
  if (Math.abs(cx) < eps && Math.abs(cy) < eps) {
    maneuver = 'Duruyor';
  } else if (Math.abs(cy) < eps) {
    maneuver = cx > 0 ? 'Yerinde sağa dönüş' : 'Yerinde sola dönüş';
  } else if (Math.abs(cx) < eps) {
    maneuver = cy > 0 ? 'İleri' : 'Geri';
  } else if (cy > 0) {
    maneuver = cx > 0 ? 'İleri sağa dönüş' : 'İleri sola dönüş';
  } else {
    maneuver = cx > 0 ? 'Geri sağa dönüş' : 'Geri sola dönüş';
  }

  return {
    x: Number(cx.toFixed(3)),
    y: Number(cy.toFixed(3)),
    left: Number(left.toFixed(3)),
    right: Number(right.toFixed(3)),
    maneuver
  };
}

/**
 * Ultrasonik mesafe sensörü (ör. HC-SR04 benzeri) ve basit kaçış kararı.
 * Ses hızı varsayılan olarak ~343 m/s (oda sıcaklığı civarı) alınır.
 */
export function evaluateRobotObstacle(distanceCm = 60, thresholdCm = 25, speedMps = 343) {
  const d = clamp(Number(distanceCm) || 0, 2, 400);
  const thr = clamp(Number(thresholdCm) || 25, 5, 150);
  const spd = clamp(Number(speedMps) || 343, 300, 380);
  const echoUs = Math.round(((2 * (d / 100)) / spd) * 1e6);
  const blocked = d <= thr;

  if (blocked) {
    return {
      distanceCm: Number(d.toFixed(1)),
      thresholdCm: Number(thr.toFixed(1)),
      echoUs,
      blocked: true,
      decision: 'stop_and_turn',
      left: 0.55,
      right: -0.55,
      summary: 'Engel eşik mesafesi içinde; robot durup yerinde yön değiştiriyor.'
    };
  }

  return {
    distanceCm: Number(d.toFixed(1)),
    thresholdCm: Number(thr.toFixed(1)),
    echoUs,
    blocked: false,
    decision: 'cruise',
    left: 0.7,
    right: 0.7,
    summary: 'Ön yol açık; her iki motor aynı yönde ileri dönüyor.'
  };
}

/**
 * Basit radyo bağlantı kaybı ve güvenli duruş (failsafe) modeli.
 */
export function evaluateRadioLink(left = 0, right = 0, packetLossPct = 0, linkLost = false) {
  const l = clamp(Number(left) || 0, -1, 1);
  const r = clamp(Number(right) || 0, -1, 1);
  const loss = clamp(Number(packetLossPct) || 0, 0, 100);
  const failsafe = Boolean(linkLost) || loss >= 90;

  if (failsafe) {
    return {
      deliveredPct: 0,
      failsafe: true,
      outLeft: 0,
      outRight: 0,
      status: 'Bağlantı koptu; güvenli duruş (failsafe) devrede, motorlar durduruldu.'
    };
  }

  const deliveredPct = Math.round(100 - loss);
  const scale = loss > 40 ? clamp(1 - (loss - 40) / 100, 0.35, 1) : 1;

  return {
    deliveredPct,
    failsafe: false,
    outLeft: Number((l * scale).toFixed(3)),
    outRight: Number((r * scale).toFixed(3)),
    status:
      loss === 0
        ? 'Paketler düzenli ulaşıyor; komutlar gecikmesiz uygulanıyor.'
        : loss <= 40
          ? 'Hafif paket kaybı var; son geçerli komut kısa süre korunur.'
          : 'Yüksek paket kaybı var; tepki kesikleşebilir ve hız düşer.'
  };
}
