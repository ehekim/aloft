/**
 * Aloft — "Nasıl Çalışır?" Paneli (Faz 1 geçici kabuk, Faz 5'te doldurulacak)
 */

export class HowItWorksPanel {
  constructor({ getContext } = {}) {
    this.getContext = getContext;
    this.isOpen = false;
  }

  toggle() {
    this.isOpen = !this.isOpen;
    return this.isOpen;
  }

  open() {
    this.isOpen = true;
  }

  close() {
    this.isOpen = false;
  }

  update() {}

  dispose() {
    this.isOpen = false;
  }
}
