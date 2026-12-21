/**
 * Aloft — Tohumlu Hesaplama Sorusu Widget'ı (`calcPractice`)
 *
 * Her soruda SI önekli giriş (`mA`, `kΩ`, `µF`), toleranslı denetim,
 * hata tanı ipucu, adım adım çözüm ve yeni sayı üretimi sunar.
 */

import { generateQuestion, checkAnswer } from '../../calc/generators.js';
import { renderFormula } from '../../calc/formula.js';
import { formatSI } from '../../calc/units.js';

export function mountCalcPracticeWidget(container, config = {}) {
  const templates = Array.isArray(config.sorular) && config.sorular.length > 0
    ? config.sorular
    : [config.sablon || 'e1_charge_current'];

  const seeds = templates.map((_, i) => (Number(config.tohum) || 100) + i * 17);
  const solved = templates.map(() => false);
  let activeIdx = 0;
  let showSteps = false;
  let lastResult = null;

  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  const tabsEl = document.createElement('div');
  tabsEl.className = 'lsn-calc-tabs';

  const promptEl = document.createElement('p');
  promptEl.className = 'lsn-prose';

  const formulaBox = document.createElement('div');
  formulaBox.className = 'lsn-calc-formula-box';

  const inputRow = document.createElement('div');
  inputRow.className = 'lsn-calc-input-row';

  const inputEl = document.createElement('input');
  inputEl.type = 'text';
  inputEl.className = 'lsn-calc-input';
  inputEl.autocomplete = 'off';

  const checkBtn = document.createElement('button');
  checkBtn.type = 'button';
  checkBtn.className = 'lsn-btn lsn-btn-primary';
  checkBtn.textContent = 'Kontrol et';

  inputRow.append(inputEl, checkBtn);

  const actionRow = document.createElement('div');
  actionRow.className = 'lsn-widget-toggle-row';

  const stepBtn = document.createElement('button');
  stepBtn.type = 'button';
  stepBtn.className = 'lsn-chip-btn';
  stepBtn.textContent = 'Çözüm adımlarını göster';

  const regenBtn = document.createElement('button');
  regenBtn.type = 'button';
  regenBtn.className = 'lsn-chip-btn';
  regenBtn.textContent = 'Yeni sayılar üret';

  actionRow.append(stepBtn, regenBtn);

  const feedbackEl = document.createElement('p');
  feedbackEl.className = 'lsn-calc-feedback';
  feedbackEl.hidden = true;

  const stepsEl = document.createElement('ol');
  stepsEl.className = 'lsn-calc-steps';
  stepsEl.hidden = true;

  wrap.append(tabsEl, promptEl, formulaBox, inputRow, actionRow, feedbackEl, stepsEl);
  container.appendChild(wrap);

  let currentQ = null;

  const render = () => {
    currentQ = generateQuestion(templates[activeIdx], seeds[activeIdx]);

    tabsEl.innerHTML = '';
    if (templates.length > 1) {
      templates.forEach((_, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `lsn-calc-tab${idx === activeIdx ? ' is-active' : ''}${solved[idx] ? ' is-solved' : ''}`;
        b.textContent = solved[idx] ? `Soru ${idx + 1} · Tamam` : `Soru ${idx + 1}`;
        b.addEventListener('click', () => {
          activeIdx = idx;
          showSteps = false;
          lastResult = null;
          inputEl.value = '';
          render();
        });
        tabsEl.appendChild(b);
      });
    }

    promptEl.textContent = currentQ.prompt;
    formulaBox.innerHTML = '';
    formulaBox.appendChild(renderFormula(currentQ.formula));

    const unitHint = currentQ.defaultInputUnit || currentQ.expectedBaseUnit;
    inputEl.placeholder = `Örn: ${formatSI(currentQ.answerSI, currentQ.expectedBaseUnit).replace(/^[\d.,-]+/, '…')} (${unitHint})`;
    inputEl.setAttribute('aria-label', `Soru ${activeIdx + 1} cevabı`);

    if (lastResult) {
      feedbackEl.hidden = false;
      feedbackEl.className = `lsn-calc-feedback ${lastResult.correct ? 'is-ok' : 'is-err'}`;
      feedbackEl.textContent = lastResult.hint;
    } else {
      feedbackEl.hidden = true;
    }

    stepBtn.textContent = showSteps ? 'Çözümü gizle' : 'Çözüm adımlarını göster';
    stepsEl.hidden = !showSteps;
    stepsEl.innerHTML = '';
    if (showSteps) {
      for (const s of currentQ.steps || []) {
        const li = document.createElement('li');
        li.textContent = s.text;
        if (s.formula) {
          li.append(' ', renderFormula(s.formula));
        }
        stepsEl.appendChild(li);
      }
    }
  };

  const evaluate = () => {
    if (!currentQ) return;
    lastResult = checkAnswer(currentQ, inputEl.value);
    if (lastResult.correct) {
      solved[activeIdx] = true;
      showSteps = true;
    }
    render();
  };

  const onKeyDown = (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      evaluate();
    }
  };

  checkBtn.addEventListener('click', evaluate);
  inputEl.addEventListener('keydown', onKeyDown);
  stepBtn.addEventListener('click', () => {
    showSteps = !showSteps;
    render();
  });
  regenBtn.addEventListener('click', () => {
    seeds[activeIdx] += 1;
    solved[activeIdx] = false;
    showSteps = false;
    lastResult = null;
    inputEl.value = '';
    render();
  });

  render();
  return () => {
    checkBtn.removeEventListener('click', evaluate);
    inputEl.removeEventListener('keydown', onKeyDown);
  };
}
