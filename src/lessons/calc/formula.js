/**
 * Aloft — Hafif Kendi Formül Biçimlendiricisi (Dış Kütüphanesiz)
 *
 * Desteklenen sözdizimi:
 * - Üst indis: `I^2`, `10^{-3}`
 * - Alt indis: `R_1`, `V_{out}`, `X_C`
 * - Kesir: `frac(a, b)`
 * - Karekök: `sqrt(x)`
 * - Semboller: `pi`, `ohm`, `omega`, `rho`, `tau`, `mu`, `phi`, `Delta`, `*`, `approx`
 */

const SYMBOL_MAP = Object.freeze({
  approx: '≈',
  Delta: 'Δ',
  omega: 'ω',
  Omega: 'Ω',
  ohm: 'Ω',
  rho: 'ρ',
  tau: 'τ',
  phi: 'φ',
  pi: 'π',
  mu: 'µ'
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function replaceSymbols(text) {
  let out = escapeHtml(text);
  for (const [token, glyph] of Object.entries(SYMBOL_MAP)) {
    const re = new RegExp(`\\b${token}\\b`, 'g');
    out = out.replace(re, glyph);
  }
  out = out.replace(/\*/g, '·');
  return out;
}

function readBalancedArgs(str, openIdx, openChar = '(', closeChar = ')') {
  let depth = 0;
  for (let i = openIdx; i < str.length; i++) {
    if (str[i] === openChar) depth += 1;
    else if (str[i] === closeChar) {
      depth -= 1;
      if (depth === 0) {
        return { inner: str.slice(openIdx + 1, i), endIdx: i };
      }
    }
  }
  return null;
}

function splitTopLevelComma(str) {
  let depth = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(' || ch === '{') depth += 1;
    else if (ch === ')' || ch === '}') depth -= 1;
    else if (ch === ',' && depth === 0) {
      return [str.slice(0, i).trim(), str.slice(i + 1).trim()];
    }
  }
  return [str.trim(), ''];
}

/**
 * Formülü güvenli AST düğümlerine ayrıştırır.
 * @param {string} expr
 */
export function parseFormula(expr) {
  const s = String(expr ?? '');
  const nodes = [];
  let i = 0;
  let textBuf = '';

  const flushText = () => {
    if (textBuf.length > 0) {
      nodes.push({ type: 'text', value: textBuf });
      textBuf = '';
    }
  };

  while (i < s.length) {
    if (s.startsWith('frac(', i)) {
      const grp = readBalancedArgs(s, i + 4, '(', ')');
      if (grp) {
        flushText();
        const [num, den] = splitTopLevelComma(grp.inner);
        nodes.push({ type: 'frac', num: parseFormula(num), den: parseFormula(den) });
        i = grp.endIdx + 1;
        continue;
      }
    }

    if (s.startsWith('sqrt(', i)) {
      const grp = readBalancedArgs(s, i + 4, '(', ')');
      if (grp) {
        flushText();
        nodes.push({ type: 'sqrt', body: parseFormula(grp.inner) });
        i = grp.endIdx + 1;
        continue;
      }
    }

    if ((s[i] === '^' || s[i] === '_') && i + 1 < s.length) {
      const kind = s[i] === '^' ? 'sup' : 'sub';
      if (s[i + 1] === '{') {
        const grp = readBalancedArgs(s, i + 1, '{', '}');
        if (grp) {
          flushText();
          nodes.push({ type: kind, body: parseFormula(grp.inner) });
          i = grp.endIdx + 1;
          continue;
        }
      } else {
        const m = s.slice(i + 1).match(/^([A-Za-z0-9+-]+)/);
        if (m) {
          flushText();
          nodes.push({ type: kind, body: [{ type: 'text', value: m[1] }] });
          i += 1 + m[1].length;
          continue;
        }
      }
    }

    textBuf += s[i];
    i += 1;
  }

  flushText();
  return nodes;
}

function nodesToHtml(nodes) {
  let html = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      html += replaceSymbols(node.value);
    } else if (node.type === 'sup') {
      html += `<sup>${nodesToHtml(node.body)}</sup>`;
    } else if (node.type === 'sub') {
      html += `<sub>${nodesToHtml(node.body)}</sub>`;
    } else if (node.type === 'frac') {
      html += `<span class="lsn-frac"><span class="lsn-frac-num">${nodesToHtml(node.num)}</span><span class="lsn-frac-den">${nodesToHtml(node.den)}</span></span>`;
    } else if (node.type === 'sqrt') {
      html += `<span class="lsn-sqrt"><span class="lsn-sqrt-rad">√</span><span class="lsn-sqrt-body">${nodesToHtml(node.body)}</span></span>`;
    }
  }
  return html;
}

export function formulaToHtml(expr) {
  return nodesToHtml(parseFormula(expr));
}

export function renderFormula(expr, doc = document) {
  const span = doc.createElement('span');
  span.className = 'lsn-formula';
  span.innerHTML = formulaToHtml(expr);
  return span;
}
