/**
 * Görsel Kalite, El Modu Otomatik Optimizasyonu ve Adaptif Histerezis
 *
 * Tüm eşikler ve özellik bayrakları bu dosyada toplanmıştır.
 * - El modu açıldığında (`handModeAutoOptimize: true`) post-processing kapanır,
 *   pixelRatio en fazla `handModePixelRatioCap` (1.0) olur ve gölge çözünürlüğü düşürülür.
 * - FPS `downgradeFpsThreshold` (45) altına inerse kademeli olarak düşürülür:
 *     Tier 0: Bloom + GTAO + PP + DPR<=2
 *     Tier 1: GTAO + PP + DPR<=2          (bloom kapatılır)
 *     Tier 2: PP kapalı + DPR<=2           (GTAO + PP kapatılır)
 *     Tier 3: PP kapalı + DPR<=1.0
 *     Tier 4: PP kapalı + DPR<=0.75
 * - FPS `upgradeFpsThreshold` (53) üzerinde `upgradeStableSec` (10 sn) stabil kalırsa
 *   tek kademe geri çıkılır (histerezis — titreşim önlenir).
 */
export const QUALITY_CONFIG = {
  postProcessing: true,
  gtao: true,
  bloom: true,
  maxPixelRatio: 2,
  shadowMapSize: 2048,

  // El modu otomatik optimizasyonu
  handModeAutoOptimize: true,
  handModePixelRatioCap: 1.0,
  handModeShadowMapSize: 1024,

  // Adaptif FPS histerezisi
  autoDowngradeEnabled: true,
  downgradeFpsThreshold: 45,
  upgradeFpsThreshold: 53,
  downgradeWindowSec: 2.5,
  upgradeStableSec: 10.0,
  startupCooldownSec: 1.5
};

/**
 * Kademeli düşürme/yükseltme seviyeleri.
 */
export const QUALITY_TIERS = [
  { name: 'Tam', postProcessing: true, gtao: true, bloom: true, pixelRatioCap: 2.0 },
  { name: 'Bloomsız', postProcessing: true, gtao: true, bloom: false, pixelRatioCap: 2.0 },
  { name: 'PP Kapalı', postProcessing: false, gtao: false, bloom: false, pixelRatioCap: 2.0 },
  { name: 'DPR 1.0', postProcessing: false, gtao: false, bloom: false, pixelRatioCap: 1.0 },
  { name: 'DPR 0.75', postProcessing: false, gtao: false, bloom: false, pixelRatioCap: 0.75 }
];

function clampTier(index) {
  return Math.max(0, Math.min(QUALITY_TIERS.length - 1, index));
}

/**
 * Kayan FPS penceresiyle histerezisli adaptif kalite yöneticisi.
 */
export class FpsQualityMonitor {
  constructor(config = QUALITY_CONFIG) {
    this.config = config;
    this.tierIndex = 0;
    this.handMode = false;
    this.xrMode = false;
    this.benchmarkOverride = null;

    this._frameCount = 0;
    this._elapsedSec = 0;
    this._stableUpgradeSec = 0;
    this._cooldownSec = Number(config.startupCooldownSec ?? 1.5);
    this.currentFps = 60;

    this.state = this.getEffectiveState();
    this._publishGlobal();
  }

  /**
   * El modu aktifliğini bildirir. `handModeAutoOptimize` açıksa otomatik
   * olarak PP kapatılır, DPR <= 1.0 ve gölge çözünürlüğü düşürülür;
   * el modu kapanınca önceki kademe geri açılır.
   * @param {boolean} active
   */
  setHandMode(active) {
    const next = Boolean(active);
    if (this.handMode === next) return this.state;
    this.handMode = next;
    this._frameCount = 0;
    this._elapsedSec = 0;
    this._stableUpgradeSec = 0;
    this._cooldownSec = Math.max(this._cooldownSec, 0.8);
    this.state = this.getEffectiveState();
    this._publishGlobal();
    return this.state;
  }

  /**
   * WebXR oturumu aktifken kaliteyi `benchmarkOverride`'dan bağımsız kilitler.
   * Böylece XR benchmark `finally` bloğundaki `setBenchmarkOverride(null)`
   * VR kalite kilidini oturum bitmeden kaldırmaz.
   * @param {boolean} active
   */
  setXRMode(active) {
    const next = Boolean(active);
    if (this.xrMode === next) return this.state;
    this.xrMode = next;
    this._frameCount = 0;
    this._elapsedSec = 0;
    this._stableUpgradeSec = 0;
    this.state = this.getEffectiveState();
    this._publishGlobal();
    return this.state;
  }

  /**
   * Yerleşik performans testi (P tuşu) sırasında adaptif mantığı duraklatıp
   * belirtilen kesin kalite ayarını uygular. `null` verilince normale döner.
   * @param {object | null} override
   */
  setBenchmarkOverride(override) {
    this.benchmarkOverride = override ? { ...override } : null;
    this._frameCount = 0;
    this._elapsedSec = 0;
    this._stableUpgradeSec = 0;
    this.state = this.getEffectiveState();
    this._publishGlobal();
    return this.state;
  }

  /**
   * Etkin kalite durumunu hesaplar.
   */
  getEffectiveState() {
    const cfg = this.config;

    if (this.xrMode) {
      return {
        tier: -2,
        tierName: 'WebXR',
        handMode: this.handMode,
        xrMode: true,
        postProcessing: false,
        gtao: false,
        bloom: false,
        pixelRatioCap: 1.0,
        pixelRatioExact: 1.0,
        shadowMapSize: 1024
      };
    }

    if (this.benchmarkOverride) {
      const ov = this.benchmarkOverride;
      const pp = Boolean(ov.postProcessing);
      return {
        tier: -1,
        tierName: 'Benchmark',
        handMode: this.handMode,
        xrMode: false,
        postProcessing: pp,
        gtao: pp && Boolean(ov.gtao),
        bloom: pp && Boolean(ov.bloom),
        pixelRatioCap: Number(ov.pixelRatioCap ?? cfg.maxPixelRatio),
        pixelRatioExact: typeof ov.pixelRatio === 'number' ? ov.pixelRatio : null,
        shadowMapSize: Number(ov.shadowMapSize ?? cfg.shadowMapSize)
      };
    }

    const tier = QUALITY_TIERS[clampTier(this.tierIndex)];
    let postProcessing = Boolean(cfg.postProcessing && tier.postProcessing);
    let gtao = Boolean(postProcessing && cfg.gtao && tier.gtao);
    let bloom = Boolean(postProcessing && cfg.bloom && tier.bloom);
    let pixelRatioCap = Math.min(Number(cfg.maxPixelRatio ?? 2), tier.pixelRatioCap);
    let shadowMapSize = Number(cfg.shadowMapSize ?? 2048);

    if (this.handMode && cfg.handModeAutoOptimize) {
      postProcessing = false;
      gtao = false;
      bloom = false;
      pixelRatioCap = Math.min(pixelRatioCap, Number(cfg.handModePixelRatioCap ?? 1.0));
      shadowMapSize = Math.min(shadowMapSize, Number(cfg.handModeShadowMapSize ?? 1024));
    }

    return {
      tier: this.tierIndex,
      tierName: this.handMode && cfg.handModeAutoOptimize ? `El+${tier.name}` : tier.name,
      handMode: this.handMode,
      xrMode: false,
      postProcessing,
      gtao,
      bloom,
      pixelRatioCap,
      pixelRatioExact: null,
      shadowMapSize
    };
  }

  /**
   * Her karede çağrılır.
   * @param {number} dtSec
   */
  tick(dtSec) {
    if (this.xrMode || this.benchmarkOverride) {
      return this.state;
    }

    if (dtSec <= 0 || dtSec > 0.5) return this.state;

    if (this._cooldownSec > 0) {
      this._cooldownSec -= dtSec;
      return this.state;
    }

    this._frameCount += 1;
    this._elapsedSec += dtSec;

    const windowSec = Number(this.config.downgradeWindowSec ?? 2.5);
    if (this._elapsedSec >= windowSec) {
      const sampleSec = this._elapsedSec;
      const fps = this._frameCount / sampleSec;
      this.currentFps = Number(fps.toFixed(1));
      this._frameCount = 0;
      this._elapsedSec = 0;

      if (this.config.autoDowngradeEnabled) {
        const downTh = Number(this.config.downgradeFpsThreshold ?? 45);
        const upTh = Number(this.config.upgradeFpsThreshold ?? 53);
        const stableTarget = Number(this.config.upgradeStableSec ?? 10.0);

        if (fps < downTh) {
          this._stableUpgradeSec = 0;
          const nextTier = this._findNextDowngradeTier();
          if (nextTier !== this.tierIndex) {
            this.tierIndex = nextTier;
            this.state = this.getEffectiveState();
            console.info(
              `[Quality] FPS ${this.currentFps} < ${downTh} -> kademe ${this.tierIndex} (${this.state.tierName})`
            );
          }
        } else if (fps >= upTh) {
          if (this.tierIndex > 0) {
            this._stableUpgradeSec += sampleSec;
            if (this._stableUpgradeSec >= stableTarget) {
              this.tierIndex = clampTier(this.tierIndex - 1);
              this._stableUpgradeSec = 0;
              this.state = this.getEffectiveState();
              console.info(
                `[Quality] FPS ${this.currentFps} >= ${upTh} (${stableTarget}s stabil) -> kademe ${this.tierIndex} (${this.state.tierName})`
              );
            }
          } else {
            this._stableUpgradeSec = 0;
          }
        } else {
          // Histerezis bandı (45..53 FPS): ne düşür ne yükselt
          this._stableUpgradeSec = 0;
        }
      }

      this._publishGlobal();
    }

    return this.state;
  }

  _findNextDowngradeTier() {
    const maxTier = QUALITY_TIERS.length - 1;
    // El modu zaten PP'yi kapattığı için bloom/GTAO adımlarını atlayıp doğrudan DPR kademesine geç
    if (this.handMode && this.config.handModeAutoOptimize && this.tierIndex < 3) {
      // handModePixelRatioCap <= 1 ise Tier 3 ile aynıdır; direkt DPR 0.75 (Tier 4)
      const cap = Number(this.config.handModePixelRatioCap ?? 1.0);
      if (cap <= 1.0) return 4;
      return 3;
    }
    return clampTier(Math.min(maxTier, this.tierIndex + 1));
  }

  _publishGlobal() {
    if (typeof window !== 'undefined') {
      window.__qualityState = {
        fps: this.currentFps,
        tier: this.state.tier,
        tierName: this.state.tierName,
        handMode: this.state.handMode,
        postProcessing: this.state.postProcessing,
        gtao: this.state.gtao,
        bloom: this.state.bloom,
        pixelRatioCap: this.state.pixelRatioCap,
        pixelRatioExact: this.state.pixelRatioExact,
        shadowMapSize: this.state.shadowMapSize
      };
    }
  }
}
