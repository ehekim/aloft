/**
 * Aloft — "Nasıl Çalışır?" 3 Sekmeli Etkileşimli Panel
 *
 * - Rehberli tur: soyut SVG blok şeması + parça vurgusu + "Neden böyle?" + sinyal yolu
 * - Senaryo: sürüklenebilir joystick + diferansiyel sürüş + radyo failsafe / robot engel kaydırıcısı
 * - Kontrol: 3 kısa soru + 1 tohumlu hesaplama sorusu (src/lessons/calc/generators.js)
 *
 * Açılırken kamera ve patlatma durumunu kaydeder, kapanırken eksiksiz geri yükler.
 */

import { generateQuestion, checkAnswer } from '../../lessons/calc/generators.js';
import {
  mixDifferentialDrive,
  evaluateRobotObstacle,
  evaluateRadioLink
} from './scenarioMath.js';
import { HOW_IT_WORKS_DATA } from './tourData.js';

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

export class HowItWorksPanel {
  constructor({ getContext, rootEl = document.body } = {}) {
    this.getContext = getContext;
    this.rootEl = rootEl;
    this.isOpen = false;
    this.activeTab = 'tour';
    this.stepIdx = 0;
    this.deviceId = null;

    // Senaryo durumu
    this._joyX = 0;
    this._joyY = 0;
    this._packetLoss = 0;
    this._linkLost = false;
    this._robotDist = 55;
    this._robotThresh = 25;
    this._espLedOn = true;

    // Kontrol durumu
    this._quizAnswers = new Map();
    this._calcSeed = 1;
    this._calcQuestion = null;
    this._calcFeedback = null;

    // Açılış anlık görüntüsü (kapanışta geri yüklenecek)
    this._snapshot = null;
    this._joyDragging = false;
    this._buildDom();
  }

  _buildDom() {
    if (typeof document === 'undefined' || !this.rootEl) return;
    const panel = createEl('aside', 'how-panel');
    panel.hidden = true;
    panel.setAttribute('aria-label', 'Nasıl Çalışır');

    const head = createEl('div', 'how-head');
    this._titleEl = createEl('span', '', 'Nasıl Çalışır?');
    const closeBtn = createEl('button', 'signal-bar-btn', 'Kapat');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => this.close());
    head.append(this._titleEl, closeBtn);

    const tabs = createEl('div', 'how-tabs');
    this._tabBtns = {};
    for (const [id, label] of [
      ['tour', 'Rehberli tur'],
      ['scenario', 'Senaryo'],
      ['check', 'Kontrol']
    ]) {
      const btn = createEl('button', 'signal-bar-btn', label);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        this.activeTab = id;
        this._render();
      });
      this._tabBtns[id] = btn;
      tabs.appendChild(btn);
    }

    this._bodyEl = createEl('div', 'how-body');
    this._footEl = createEl('div', 'how-foot');

    panel.append(head, tabs, this._bodyEl, this._footEl);
    this.rootEl.appendChild(panel);
    this._panelEl = panel;
  }

  _ctx() {
    return this.getContext?.() || {};
  }

  _captureSnapshot() {
    const ctx = this._ctx();
    const cam = ctx.sceneCtx?.camera;
    const ctrl = ctx.sceneCtx?.controls;
    const exp = ctx.explodeController;
    this._snapshot = {
      camPos: cam ? cam.position.clone() : null,
      target: ctrl ? ctrl.target.clone() : null,
      levelId: exp?.getCurrentLevelId?.() || null,
      state: exp?.getCurrentState?.() || 'COLLAPSED'
    };
  }

  _restoreSnapshot() {
    const ctx = this._ctx();
    ctx.stopSignalPath?.();
    ctx.sceneCtx?.setHoveredPart?.(null);
    ctx.animHooks?.setWheelSpeeds?.(0, 0);
    ctx.animHooks?.setJoystick?.(0, 0);

    const snap = this._snapshot;
    this._snapshot = null;
    if (!snap) return;

    const exp = ctx.explodeController;
    if (exp && snap.levelId) {
      exp.jumpToLevel?.(snap.levelId);
      if (snap.state === 'EXPLODED' || snap.state === 'EXPLODING') {
        exp.explode?.(snap.levelId);
      } else {
        exp.collapse?.(snap.levelId);
      }
    }
    const cam = ctx.sceneCtx?.camera;
    const ctrl = ctx.sceneCtx?.controls;
    if (cam && snap.camPos) cam.position.copy(snap.camPos);
    if (ctrl && snap.target) {
      ctrl.target.copy(snap.target);
      ctrl.update?.();
    }
  }

  toggle() {
    if (this.isOpen) {
      this.close();
      return false;
    }
    this.open();
    return true;
  }

  open() {
    const ctx = this._ctx();
    const nextId = ctx.devicePkg?.id || 'esp32';
    if (!this.isOpen) {
      this._captureSnapshot();
    }
    this.isOpen = true;
    if (this.deviceId !== nextId) {
      this.deviceId = nextId;
      this.stepIdx = 0;
      this._quizAnswers.clear();
      this._calcSeed = 1;
      this._calcQuestion = null;
      this._calcFeedback = null;
    }
    if (this._panelEl) this._panelEl.hidden = false;
    this._render();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this._joyDragging = false;
    if (this._panelEl) this._panelEl.hidden = true;
    this._restoreSnapshot();
  }

  _getData() {
    const ctx = this._ctx();
    const id = ctx.devicePkg?.id || 'esp32';
    return HOW_IT_WORKS_DATA[id] || HOW_IT_WORKS_DATA.esp32;
  }

  _applyTourStep(data) {
    const ctx = this._ctx();
    const step = data.steps[this.stepIdx];
    if (!step) return;
    if (ctx.explodeController) {
      const rootId = ctx.explodeController.rootId;
      if (step.explode) ctx.explodeController.explode?.(rootId);
      else ctx.explodeController.collapse?.(rootId);
      ctx.frameCurrentLevel?.();
    }
    if (step.partId && ctx.partNodes?.has(step.partId)) {
      ctx.sceneCtx?.setHoveredPart?.(ctx.partNodes?.get(step.partId) || null);
    } else {
      ctx.sceneCtx?.setHoveredPart?.(null);
    }
    const paths = ctx.devicePkg?.signalPaths?.paths || [];
    if (Number.isInteger(step.signalPathIndex) && paths[step.signalPathIndex]) {
      ctx.startSignalPath?.(paths[step.signalPathIndex]);
    } else {
      ctx.stopSignalPath?.();
    }
  }

  _renderDiagram(blocks, activePartId) {
    const ns = 'http://www.w3.org/2000/svg';
    const count = blocks.length;
    const gap = 10;
    const bw = Math.max(46, Math.floor((330 - gap * (count - 1)) / count));
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${count * bw + (count - 1) * gap} 52`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Sistem blok şeması');
    svg.style.width = '100%';
    svg.style.height = 'auto';

    blocks.forEach((b, i) => {
      const x = i * (bw + gap);
      const isActive = b.id === activePartId;
      const isRadio = b.role === 'radio';
      const rect = document.createElementNS(ns, 'rect');
      rect.setAttribute('x', String(x));
      rect.setAttribute('y', '10');
      rect.setAttribute('width', String(bw));
      rect.setAttribute('height', '32');
      rect.setAttribute('rx', '6');
      rect.setAttribute('fill', isActive ? '#2c6482' : isRadio ? '#ebe8f6' : 'rgba(30,30,28,0.06)');
      rect.setAttribute('stroke', isActive ? '#2c6482' : isRadio ? '#5c4ea6' : 'rgba(30,30,28,0.2)');
      if (isRadio) rect.setAttribute('stroke-dasharray', '4 3');
      svg.appendChild(rect);

      const text = document.createElementNS(ns, 'text');
      text.setAttribute('x', String(x + bw / 2));
      text.setAttribute('y', '30');
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('font-size', count >= 6 ? '8.5' : '9.5');
      text.setAttribute('fill', isActive ? '#ffffff' : '#1e1e1c');
      text.textContent = b.label;
      svg.appendChild(text);

      if (i < count - 1) {
        const line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', String(x + bw));
        line.setAttribute('y1', '26');
        line.setAttribute('x2', String(x + bw + gap));
        line.setAttribute('y2', '26');
        line.setAttribute('stroke', isRadio ? '#5c4ea6' : 'rgba(30,30,28,0.35)');
        line.setAttribute('stroke-width', '1.4');
        svg.appendChild(line);
      }
    });

    return svg;
  }

  _renderTour(data) {
    const step = data.steps[this.stepIdx] || data.steps[0];
    this._bodyEl.appendChild(this._renderDiagram(data.diagramBlocks, step.partId));

    const card = createEl('div', 'how-step-card');
    card.style.padding = '10px 12px';
    card.style.borderRadius = '10px';
    card.style.background = 'rgba(30,30,28,0.04)';
    card.style.border = '1px solid rgba(30,30,28,0.08)';
    card.append(
      createEl('strong', '', step.title),
      createEl('p', '', step.body)
    );
    const why = createEl('div', '', `Neden böyle: ${step.why}`);
    why.style.marginTop = '8px';
    why.style.padding = '7px 9px';
    why.style.borderLeft = '2px solid #2c6482';
    why.style.fontSize = '12px';
    why.style.color = 'rgba(30,30,28,0.82)';
    card.appendChild(why);
    this._bodyEl.appendChild(card);

    const prevBtn = createEl('button', 'signal-bar-btn', 'Önceki');
    prevBtn.type = 'button';
    prevBtn.disabled = this.stepIdx <= 0;
    prevBtn.addEventListener('click', () => {
      this.stepIdx = Math.max(0, this.stepIdx - 1);
      this._render();
    });

    const counter = createEl('span', 'signal-bar-counter', `${this.stepIdx + 1} / ${data.steps.length}`);

    const nextBtn = createEl('button', 'signal-bar-btn', 'Sonraki');
    nextBtn.type = 'button';
    nextBtn.disabled = this.stepIdx >= data.steps.length - 1;
    nextBtn.addEventListener('click', () => {
      this.stepIdx = Math.min(data.steps.length - 1, this.stepIdx + 1);
      this._render();
    });

    this._footEl.append(prevBtn, counter, nextBtn);
    this._applyTourStep(data);
  }

  _applyCarScenario(outBox) {
    const ctx = this._ctx();
    const mix = mixDifferentialDrive(this._joyX, this._joyY);
    const radio = evaluateRadioLink(mix.left, mix.right, this._packetLoss, this._linkLost);
    ctx.animHooks?.setJoystick?.(mix.x, mix.y);
    ctx.animHooks?.setWheelSpeeds?.(radio.outLeft, radio.outRight);

    if (!outBox) return;
    outBox.replaceChildren();
    const table = createEl('table', 'how-table');
    const tbody = document.createElement('tbody');
    const rows = [
      ['Manevra', mix.maneuver],
      ['İstenen Sol / Sağ', `%${Math.round(mix.left * 100)} / %${Math.round(mix.right * 100)}`],
      ['İletilen paket', `%${radio.deliveredPct}`],
      ['Motor çıkışı (Sol / Sağ)', `%${Math.round(radio.outLeft * 100)} / %${Math.round(radio.outRight * 100)}`]
    ];
    for (const [k, v] of rows) {
      const tr = document.createElement('tr');
      const th = createEl('th', '', k);
      const td = createEl('td', '', v);
      tr.append(th, td);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    const status = createEl('p', '', radio.status);
    status.style.margin = '6px 0 0';
    status.style.fontSize = '12px';
    status.style.color = radio.failsafe ? '#9b2c2c' : 'rgba(30,30,28,0.8)';
    outBox.append(table, status);
  }

  _renderScenario() {
    const id = this._ctx().devicePkg?.id || 'esp32';
    this._ctx().stopSignalPath?.();
    this._ctx().sceneCtx?.setHoveredPart?.(null);

    if (id === 'rc-car' || id === 'rc-remote' || id === 'car-remote') {
      const intro = createEl(
        'p',
        '',
        'Kolu sürükleyerek tank tipi sürüşü ve radyo paket kaybının etkisini deneyin.'
      );
      intro.style.margin = '0';
      const pad = createEl('div', 'joy-pad');
      const knob = createEl('div', 'joy-knob');
      pad.appendChild(knob);

      const outBox = createEl('div');
      const syncKnob = () => {
        knob.style.left = `${50 + this._joyX * 38}%`;
        knob.style.top = `${50 - this._joyY * 38}%`;
      };
      const updateFromEvent = (ev) => {
        const rect = pad.getBoundingClientRect();
        const nx = (ev.clientX - (rect.left + rect.width / 2)) / (rect.width * 0.42);
        const ny = ((rect.top + rect.height / 2) - ev.clientY) / (rect.height * 0.42);
        const len = Math.hypot(nx, ny);
        const scale = len > 1 ? 1 / len : 1;
        this._joyX = nx * scale;
        this._joyY = ny * scale;
        syncKnob();
        this._applyCarScenario(outBox);
      };

      pad.addEventListener('pointerdown', (ev) => {
        this._joyDragging = true;
        pad.setPointerCapture?.(ev.pointerId);
        updateFromEvent(ev);
      });
      pad.addEventListener('pointermove', (ev) => {
        if (!this._joyDragging) return;
        updateFromEvent(ev);
      });
      const release = () => {
        this._joyDragging = false;
      };
      pad.addEventListener('pointerup', release);
      pad.addEventListener('pointercancel', release);

      const lossLabel = createEl('label', '', `Paket kaybı: %${this._packetLoss}`);
      lossLabel.style.display = 'flex';
      lossLabel.style.flexDirection = 'column';
      lossLabel.style.gap = '4px';
      const lossRange = document.createElement('input');
      lossRange.type = 'range';
      lossRange.min = '0';
      lossRange.max = '100';
      lossRange.value = String(this._packetLoss);
      lossRange.addEventListener('input', () => {
        this._packetLoss = Number(lossRange.value);
        lossLabel.firstChild.textContent = `Paket kaybı: %${this._packetLoss}`;
        this._applyCarScenario(outBox);
      });
      lossLabel.appendChild(lossRange);

      const cutWrap = createEl('label', '');
      cutWrap.style.display = 'flex';
      cutWrap.style.alignItems = 'center';
      cutWrap.style.gap = '8px';
      const cutChk = document.createElement('input');
      cutChk.type = 'checkbox';
      cutChk.checked = this._linkLost;
      cutChk.addEventListener('change', () => {
        this._linkLost = cutChk.checked;
        this._applyCarScenario(outBox);
      });
      cutWrap.append(cutChk, createEl('span', '', 'Bağlantıyı kes (failsafe testi)'));

      const resetBtn = createEl('button', 'signal-bar-btn', 'Kolu ortala');
      resetBtn.type = 'button';
      resetBtn.addEventListener('click', () => {
        this._joyX = 0;
        this._joyY = 0;
        this._packetLoss = 0;
        this._linkLost = false;
        lossRange.value = '0';
        cutChk.checked = false;
        lossLabel.firstChild.textContent = 'Paket kaybı: %0';
        syncKnob();
        this._applyCarScenario(outBox);
      });

      syncKnob();
      this._applyCarScenario(outBox);
      this._bodyEl.append(intro, pad, lossLabel, cutWrap, outBox);
      this._footEl.appendChild(resetBtn);
      return;
    }

    if (id === 'robot') {
      const intro = createEl(
        'p',
        '',
        'Engel uzaklığını ve karar eşiğini değiştirerek yankı süresini ve kaçış davranışını izleyin.'
      );
      intro.style.margin = '0';
      const outBox = createEl('div');
      const applyRobot = () => {
        const res = evaluateRobotObstacle(this._robotDist, this._robotThresh);
        this._ctx().animHooks?.setWheelSpeeds?.(res.left, res.right);
        outBox.replaceChildren();
        const table = createEl('table', 'how-table');
        const tbody = document.createElement('tbody');
        for (const [k, v] of [
          ['Engel uzaklığı', `${res.distanceCm} cm`],
          ['Eşik değer', `${res.thresholdCm} cm`],
          ['Yankı süresi (t)', `${res.echoUs} µs`],
          ['Karar', res.blocked ? 'Dur ve yerinde dön' : 'İleri sür'],
          ['Motorlar (Sol / Sağ)', `%${Math.round(res.left * 100)} / %${Math.round(res.right * 100)}`]
        ]) {
          const tr = document.createElement('tr');
          tr.append(createEl('th', '', k), createEl('td', '', v));
          tbody.appendChild(tr);
        }
        table.appendChild(tbody);
        const note = createEl('p', '', res.summary);
        note.style.margin = '6px 0 0';
        note.style.fontSize = '12px';
        outBox.append(table, note);
      };

      const dLabel = createEl('label', '', `Engel uzaklığı: ${this._robotDist} cm`);
      dLabel.style.display = 'flex';
      dLabel.style.flexDirection = 'column';
      const dRange = document.createElement('input');
      dRange.type = 'range';
      dRange.min = '5';
      dRange.max = '120';
      dRange.value = String(this._robotDist);
      dRange.addEventListener('input', () => {
        this._robotDist = Number(dRange.value);
        dLabel.firstChild.textContent = `Engel uzaklığı: ${this._robotDist} cm`;
        applyRobot();
      });
      dLabel.appendChild(dRange);

      const tLabel = createEl('label', '', `Kaçış eşiği: ${this._robotThresh} cm`);
      tLabel.style.display = 'flex';
      tLabel.style.flexDirection = 'column';
      const tRange = document.createElement('input');
      tRange.type = 'range';
      tRange.min = '10';
      tRange.max = '60';
      tRange.value = String(this._robotThresh);
      tRange.addEventListener('input', () => {
        this._robotThresh = Number(tRange.value);
        tLabel.firstChild.textContent = `Kaçış eşiği: ${this._robotThresh} cm`;
        applyRobot();
      });
      tLabel.appendChild(tRange);

      applyRobot();
      this._bodyEl.append(intro, dLabel, tLabel, outBox);
      this._footEl.appendChild(createEl('span', 'signal-bar-counter', 'd = t · 343 / 2'));
      return;
    }

    // ESP32 sade etkileşim
    const desc = createEl(
      'p',
      '',
      'ESP32 kartında 5 V USB girişi regülatör üzerinden 3.3 V seviyesine düşürülür; işlemci GPIO piniyle durum LED’ini yönetebilir.'
    );
    desc.style.margin = '0';
    const stateEl = createEl(
      'p',
      '',
      this._espLedOn ? 'Durum LED çıkışı: Açık (lojik 1).' : 'Durum LED çıkışı: Kapalı (lojik 0).'
    );
    const toggleBtn = createEl(
      'button',
      'signal-bar-btn',
      this._espLedOn ? 'LED çıkışını kapat' : 'LED çıkışını aç'
    );
    toggleBtn.type = 'button';
    toggleBtn.addEventListener('click', () => {
      this._espLedOn = !this._espLedOn;
      const c = this._ctx();
      c.sceneCtx?.setHoveredPart?.(
        c.partNodes?.get(this._espLedOn ? 'status_led' : 'voltage_regulator') || null
      );
      this._render();
    });
    const pathBtn = createEl('button', 'signal-bar-btn', 'Sinyal yolunu oynat');
    pathBtn.type = 'button';
    pathBtn.addEventListener('click', () => {
      const ctx = this._ctx();
      const first = ctx.devicePkg?.signalPaths?.paths?.[0];
      if (first) ctx.startSignalPath?.(first);
    });
    this._bodyEl.append(desc, stateEl, toggleBtn);
    this._footEl.appendChild(pathBtn);
  }

  _renderCheck(data) {
    this._ctx().stopSignalPath?.();
    data.quizzes.forEach((qz, qi) => {
      const box = createEl('div');
      box.style.padding = '9px 10px';
      box.style.borderRadius = '10px';
      box.style.background = 'rgba(30,30,28,0.035)';
      box.style.border = '1px solid rgba(30,30,28,0.08)';
      const title = createEl('div', '', `${qi + 1}. ${qz.q}`);
      title.style.fontWeight = '600';
      title.style.marginBottom = '6px';
      box.appendChild(title);

      const chosen = this._quizAnswers.get(qi);
      qz.options.forEach((opt, oi) => {
        const btn = createEl('button', 'signal-bar-btn', opt);
        btn.type = 'button';
        btn.style.display = 'block';
        btn.style.width = '100%';
        btn.style.textAlign = 'left';
        btn.style.marginBottom = '4px';
        if (chosen === oi) {
          btn.style.borderColor = oi === qz.answerIdx ? '#2f855a' : '#9b2c2c';
          btn.style.background =
            oi === qz.answerIdx ? 'rgba(47,133,90,0.12)' : 'rgba(155,44,44,0.1)';
        }
        btn.addEventListener('click', () => {
          this._quizAnswers.set(qi, oi);
          this._render();
        });
        box.appendChild(btn);
      });

      if (chosen !== undefined) {
        const fb = createEl(
          'div',
          '',
          `${chosen === qz.answerIdx ? 'Doğru.' : 'Tekrar dene.'} ${qz.explain}`
        );
        fb.style.fontSize = '11.8px';
        fb.style.marginTop = '4px';
        fb.style.color = chosen === qz.answerIdx ? '#276749' : '#822727';
        box.appendChild(fb);
      }

      this._bodyEl.appendChild(box);
    });

    // 1 tohumlu hesaplama sorusu
    if (!this._calcQuestion && data.calcTemplateId) {
      this._calcQuestion = generateQuestion(data.calcTemplateId, this._calcSeed);
    }
    if (this._calcQuestion) {
      const cBox = createEl('div');
      cBox.style.padding = '10px';
      cBox.style.borderRadius = '10px';
      cBox.style.background = 'rgba(44,100,130,0.06)';
      cBox.style.border = '1px solid rgba(44,100,130,0.18)';
      const cTitle = createEl('strong', '', 'Hesaplama alıştırması');
      const cPrompt = createEl('p', '', this._calcQuestion.prompt);
      cPrompt.style.margin = '4px 0 8px';
      cPrompt.style.fontSize = '12.2px';
      const input = document.createElement('input');
      input.type = 'text';
      input.placeholder = `Cevap (${this._calcQuestion.defaultInputUnit || ''})`;
      input.style.width = '100%';
      input.style.padding = '6px 8px';
      input.style.marginBottom = '6px';
      input.style.borderRadius = '7px';
      input.style.border = '1px solid rgba(30,30,28,0.22)';
      const row = createEl('div');
      row.style.display = 'flex';
      row.style.gap = '6px';
      const checkBtn = createEl('button', 'signal-bar-btn', 'Kontrol et');
      checkBtn.type = 'button';
      checkBtn.addEventListener('click', () => {
        this._calcFeedback = checkAnswer(this._calcQuestion, input.value);
        this._render();
      });
      const renewBtn = createEl('button', 'signal-bar-btn', 'Yeni sayılar');
      renewBtn.type = 'button';
      renewBtn.addEventListener('click', () => {
        this._calcSeed += 1;
        this._calcQuestion = generateQuestion(data.calcTemplateId, this._calcSeed);
        this._calcFeedback = null;
        this._render();
      });
      row.append(checkBtn, renewBtn);
      cBox.append(cTitle, cPrompt, input, row);
      if (this._calcFeedback) {
        const fb = createEl(
          'p',
          '',
          this._calcFeedback.correct
            ? 'Doğru sonuç.'
            : this._calcFeedback.hint || 'Sonucu birimle tekrar kontrol et.'
        );
        fb.style.margin = '6px 0 0';
        fb.style.fontSize = '12px';
        fb.style.color = this._calcFeedback.correct ? '#276749' : '#822727';
        cBox.appendChild(fb);
      }
      this._bodyEl.appendChild(cBox);
    }

    this._footEl.appendChild(createEl('span', 'signal-bar-counter', 'İçerik öz-değerlendirme'));
  }

  _render() {
    if (!this._panelEl || !this.isOpen) return;
    const data = this._getData();
    this._titleEl.textContent = `Nasıl Çalışır? — ${data.ad}`;
    for (const [id, btn] of Object.entries(this._tabBtns)) {
      btn.setAttribute('aria-pressed', String(id === this.activeTab));
      btn.style.fontWeight = id === this.activeTab ? '600' : '400';
      btn.style.borderColor = id === this.activeTab ? '#2c6482' : '';
    }
    this._bodyEl.replaceChildren();
    this._footEl.replaceChildren();

    if (this.activeTab === 'tour') this._renderTour(data);
    else if (this.activeTab === 'scenario') this._renderScenario();
    else this._renderCheck(data);
  }

  update() {}

  dispose() {
    this.close();
    this._panelEl?.remove?.();
    this._panelEl = null;
  }
}
