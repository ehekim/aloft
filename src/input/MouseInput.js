/**
 * @typedef {Object} PointerNDC
 * @property {number} x - Normalleştirilmiş yatay koordinat (-1 ile +1 arası)
 * @property {number} y - Normalleştirilmiş dikey koordinat (-1 ile +1 arası)
 */

/**
 * Ortak Girdi Arayüzü (InputAdapter Sözleşmesi)
 *
 * İleride eklenecek `HandInput.js` (kamera el takibi) ve `XRInput.js` (VR/AR kontrolcü)
 * modülleri aynı arayüzü uygulayarak sahne koduna dokunmadan bağlanabilir:
 *
 * - `pointer: { x: number, y: number }` (NDC -1..+1)
 * - `isPointerActive: boolean`
 * - `onSelect: ((pointer: PointerNDC) => void) | null`
 * - `onExplode: (() => void) | null`
 * - `onCollapse: (() => void) | null`
 * - `onBack: (() => void) | null`
 * - `dispose(): void`
 */

const DRAG_THRESHOLD_PX = 6;

export class MouseInput {
  /**
   * @param {HTMLElement} domElement - Etkileşimin dinleneceği canvas veya kapsayıcı
   * @param {Object} [options]
   * @param {HTMLElement | null} [options.explodeButton] - Patlat butonu
   * @param {HTMLElement | null} [options.collapseButton] - Topla butonu
   * @param {HTMLElement | null} [options.backButton] - Geri butonu
   */
  constructor(domElement, { explodeButton = null, collapseButton = null, backButton = null } = {}) {
    this.domElement = domElement;
    this.explodeButton = explodeButton;
    this.collapseButton = collapseButton;
    this.backButton = backButton;

    // Ortak arayüz özellikleri
    /** @type {PointerNDC} */
    this.pointer = { x: 0, y: 0 };
    this.isPointerActive = false;
    this.isDragging = false;

    /** @type {((pointer: PointerNDC) => void) | null} */
    this.onSelect = null;
    /** @type {(() => void) | null} */
    this.onExplode = null;
    /** @type {(() => void) | null} */
    this.onCollapse = null;
    /** @type {(() => void) | null} */
    this.onBack = null;

    this._downPos = null;

    // Dinleyicileri sabitle (dispose sırasında temizlemek için)
    this._handlePointerMove = this._handlePointerMove.bind(this);
    this._handlePointerLeave = this._handlePointerLeave.bind(this);
    this._handlePointerDown = this._handlePointerDown.bind(this);
    this._handlePointerUp = this._handlePointerUp.bind(this);
    this._handlePointerCancel = this._handlePointerCancel.bind(this);
    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleExplodeClick = () => this.onExplode?.();
    this._handleCollapseClick = () => this.onCollapse?.();
    this._handleBackClick = () => this.onBack?.();

    this._bindEvents();
  }

  _bindEvents() {
    this.domElement.addEventListener('pointermove', this._handlePointerMove, { passive: true });
    this.domElement.addEventListener('pointerleave', this._handlePointerLeave, { passive: true });
    this.domElement.addEventListener('pointerdown', this._handlePointerDown, { passive: true });
    this.domElement.addEventListener('pointerup', this._handlePointerUp, { passive: true });
    this.domElement.addEventListener('pointercancel', this._handlePointerCancel, { passive: true });
    window.addEventListener('keydown', this._handleKeyDown);

    this.explodeButton?.addEventListener('click', this._handleExplodeClick);
    this.collapseButton?.addEventListener('click', this._handleCollapseClick);
    this.backButton?.addEventListener('click', this._handleBackClick);
  }

  /**
   * Ekran (client) koordinatlarını Three.js NDC (-1..+1) aralığına çevirir.
   * @param {number} clientX
   * @param {number} clientY
   */
  _updatePointerNDC(clientX, clientY) {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  _handlePointerMove(event) {
    this._updatePointerNDC(event.clientX, event.clientY);
    this.isPointerActive = true;

    if (this._downPos) {
      const dx = event.clientX - this._downPos.x;
      const dy = event.clientY - this._downPos.y;
      if (Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
        this.isDragging = true;
      }
    }
  }

  _handlePointerLeave() {
    this.isPointerActive = false;
  }

  _handlePointerDown(event) {
    if (event.button !== 0) return;
    this._downPos = { x: event.clientX, y: event.clientY };
    this.isDragging = false;
  }

  _handlePointerUp(event) {
    if (event.button !== 0 || !this._downPos) return;

    const dx = event.clientX - this._downPos.x;
    const dy = event.clientY - this._downPos.y;
    const movedDistance = Math.hypot(dx, dy);
    this._downPos = null;
    this.isDragging = false;

    // OrbitControls sürüklemelerini tıklama olarak algılama (6px eşiği)
    if (movedDistance < DRAG_THRESHOLD_PX) {
      this._updatePointerNDC(event.clientX, event.clientY);
      this.onSelect?.({ x: this.pointer.x, y: this.pointer.y });
    }
  }

  _handlePointerCancel() {
    this._downPos = null;
    this.isDragging = false;
  }

  _handleKeyDown(event) {
    const targetTag = event.target?.tagName?.toLowerCase();
    if (targetTag === 'input' || targetTag === 'textarea' || event.target?.isContentEditable) {
      return;
    }

    if (event.key === 'e' || event.key === 'E') {
      this.onExplode?.();
    } else if (event.key === 'c' || event.key === 'C') {
      this.onCollapse?.();
    } else if (event.key === 'Escape' || event.key === 'Backspace') {
      if (event.key === 'Backspace') {
        event.preventDefault();
      }
      this.onBack?.();
    }
  }

  /**
   * Tüm olay dinleyicilerini temizler.
   */
  dispose() {
    this.domElement.removeEventListener('pointermove', this._handlePointerMove);
    this.domElement.removeEventListener('pointerleave', this._handlePointerLeave);
    this.domElement.removeEventListener('pointerdown', this._handlePointerDown);
    this.domElement.removeEventListener('pointerup', this._handlePointerUp);
    this.domElement.removeEventListener('pointercancel', this._handlePointerCancel);
    window.removeEventListener('keydown', this._handleKeyDown);

    this.explodeButton?.removeEventListener('click', this._handleExplodeClick);
    this.collapseButton?.removeEventListener('click', this._handleCollapseClick);
    this.backButton?.removeEventListener('click', this._handleBackClick);
  }
}
