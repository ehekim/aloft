/**
 * Görsel Kalite ve Post-Processing Yapılandırması
 *
 * Efektleri buradan açıp kapatabilirsiniz. `autoDowngradeEnabled` açıkken
 * FPS 50'nin altına düşerse önce GTAO, devam ederse post-processing kapatılır.
 */
export const QUALITY_CONFIG = {
  postProcessing: true,
  gtao: true,
  bloom: true,
  autoDowngradeEnabled: true,
  autoDowngradeFpsThreshold: 50,
  autoDowngradeWindowSec: 2.5
};

/**
 * Kayan FPS penceresiyle kalite düşürme yöneticisi.
 * El takibi açıkken render performansının 50 fps altına inmesini önler.
 */
export class FpsQualityMonitor {
  constructor(config = QUALITY_CONFIG) {
    this.config = config;
    this.state = {
      postProcessing: Boolean(config.postProcessing),
      gtao: Boolean(config.postProcessing && config.gtao),
      bloom: Boolean(config.postProcessing && config.bloom)
    };

    this._frameCount = 0;
    this._elapsedSec = 0;
    this._cooldownSec = 1.5; // İlk açılışta shader derlemesi yüzünden yanlış tetikleme yapma
    this.currentFps = 60;

    this._publishGlobal();
  }

  /**
   * Her karede çağrılır.
   * @param {number} dtSec
   * @returns {{ postProcessing: boolean, gtao: boolean, bloom: boolean }}
   */
  tick(dtSec) {
    if (dtSec <= 0 || dtSec > 0.5) return this.state;

    if (this._cooldownSec > 0) {
      this._cooldownSec -= dtSec;
      return this.state;
    }

    this._frameCount += 1;
    this._elapsedSec += dtSec;

    if (this._elapsedSec >= this.config.autoDowngradeWindowSec) {
      const fps = this._frameCount / this._elapsedSec;
      this.currentFps = Number(fps.toFixed(1));
      this._frameCount = 0;
      this._elapsedSec = 0;

      if (
        this.config.autoDowngradeEnabled &&
        this.state.postProcessing &&
        fps < this.config.autoDowngradeFpsThreshold
      ) {
        if (this.state.gtao) {
          this.state.gtao = false;
          console.info(
            `[Quality] FPS ${this.currentFps} < ${this.config.autoDowngradeFpsThreshold} -> GTAO otomatik kapatıldı`
          );
        } else if (this.state.bloom || this.state.postProcessing) {
          this.state.bloom = false;
          this.state.postProcessing = false;
          console.info(
            `[Quality] FPS ${this.currentFps} < ${this.config.autoDowngradeFpsThreshold} -> post-processing otomatik kapatıldı`
          );
        }
      }

      this._publishGlobal();
    }

    return this.state;
  }

  _publishGlobal() {
    if (typeof window !== 'undefined') {
      window.__qualityState = {
        fps: this.currentFps,
        postProcessing: this.state.postProcessing,
        gtao: this.state.gtao,
        bloom: this.state.bloom
      };
    }
  }
}
