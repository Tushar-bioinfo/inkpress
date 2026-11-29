// Inkpress class shell (V5.5 L3+ Notebook & V4 Set 7 compatible): the Class reading mode of a lesson.
// Pair with engine/class-shell.css. One call builds the page:
//
//   const shell = InkClassShell.mount({
//     root: '#lesson',                       // element or selector; built into, or a <main> is made
//     pal: 'rose' | 'night' | paletteObj,    // cream Rose by default (never OS auto-dark)
//     colors: { cz, ce, cs, cp, ... },       // keyed symbol colours written as --cz ...
//     cover: { kick, title, lead, legend: [['cz', 'z', 'raw scores'], ...] },
//     scenes: [{ kick, title, layout?, notes?, steps: [
//       { id, fig, layout?, say(c, h), clauses?, more?, formulaOrigin?, audioBeat? },
//       { id, fig, hold?, think: { q(c, h), a(c, h), kind? } },
//       { id, fig, knobs: true, say(c, h) },
//     ] }],
//     l3: {                                  // Optional full 9-section L3+ structure (or episode.class.l3)
//       knows: 0 | { concept: level },
//       answer: { kick?, title?, say, fig?, audioBeat?, clauses? },
//       refreshers: [{ id?, concept?, knows?, kick?, title, body, tex? }],
//       moves: [...],                        // used if scenes omitted, or merged with episode.class.moves
//       worked: { kick?, title?, lead?, formulaOrigin?, rows: [...] },
//       breaks: { kick?, title?, say, moveId?, fig?, errata? },
//       errata: [...],
//       doNotConfuse: { leftHeader?, rightHeader?, rows: [...] },
//       examAngles: [{ id?, kind?, fig?, hold?, q, a }],
//       ruleSentence: { kick?, text, tex? } | string,
//       symbolLedger: [{ key?, sym, name, now, unit?, color? }],
//       readNext: string | fn,
//       provenance: { claim, evidence, uncertainty, unknown },
//       sources: [{ title, where? } | string],
//     },
//     audioClips: { [beatOrStepId]: { src|dataUri, durSec, clauses: [{ index, beatStartSec, beatEndSec, text }] } },
//     knobs: [{ id, label, min, max, step, value, color }], onKnob(id, v), resetLabel,
//     calc: () => c,
//     stage: { mount(el, ST), draw(ST), setActiveClause?(idx, cl, st, ST), getActiveAnchorBox?(ST), resize?(el, ST) },
//   });
(function () {
  'use strict';
  const VERSION = '2.0.0';

  const DEFAULT_PALETTES = {
    rose: {
      id: 'rose',
      kind: 'light, 2-ink',
      dark: false,
      paper: '#F4ECDD',
      paper2: '#EADFCB',
      ink: '#2B1A4F',
      mathInk: '#2B1A4F',
      mute: '#7B6E88',
      c1: '#6A4BA8',
      c2: '#FF5FA2',
      c3: '#C9A0FF',
      c4: '#D9C2FF',
    },
    night: {
      id: 'night',
      kind: 'dark',
      dark: true,
      paper: '#15122B',
      paper2: '#1F1A3D',
      ink: '#F5EAD3',
      mathInk: '#F5EAD3',
      mute: '#9D94BC',
      c1: '#6880F1',
      c2: '#4CC9F0',
      c3: '#F8348D',
      c4: '#B95AF7',
    },
  };

  const hex = (h) => {
    const s = String(h || '#000').replace('#', '');
    const n = parseInt(s.length === 3 ? s.replace(/./g, '$&$&') : s.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const mixHex = (a, b, t) => {
    const A = hex(a);
    const B = hex(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const call = (v, ...a) => (typeof v === 'function' ? v(...a) : v == null ? '' : String(v));
  const decimals = (step) => {
    const s = String(step);
    const i = s.indexOf('.');
    return i < 0 ? 0 : s.length - i - 1;
  };
  const escHtml = (s) => String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const escAttr = (s) => escHtml(s).replace(/'/g, '&#39;');
  const cssEscape = (s) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(String(s)) : String(s).replace(/[^a-zA-Z0-9_-]/g, '\\$&'));

  function fmtTime(sec) {
    const n = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(n / 60);
    const r = n % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function ensureCrayonFilter(doc) {
    if (typeof window !== 'undefined' && window.Ink && typeof window.Ink.ensureCrayonFilter === 'function') {
      return window.Ink.ensureCrayonFilter(doc);
    }
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d) return null;
    if (d.documentElement && d.documentElement.style && typeof d.documentElement.style.setProperty === 'function') {
      d.documentElement.style.setProperty('--ink-crayon-filter', 'url(#crayon-c1-0)');
    }
    if (!d.body) return null;
    if (d.__inkFxDefs) return d.__inkFxDefs;
    if (typeof d.getElementById === 'function' && d.getElementById('crayon-c1-0')) {
      return d.getElementById('crayon-c1-0');
    }
    if (typeof d.querySelector === 'function') {
      const existing = d.querySelector('#crayon-c1-0');
      if (existing) return existing;
    }
    if (typeof d.createElementNS !== 'function') return null;
    const svg = d.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ink-fx-defs');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';
    svg.innerHTML = '<defs>'
      + '<filter id="crayon-c1-0" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">'
      + '<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="3" result="wob"/>'
      + '<feDisplacementMap in="SourceGraphic" in2="wob" scale="1.25" xChannelSelector="R" yChannelSelector="G" result="d"/>'
      + '<feTurbulence type="fractalNoise" baseFrequency="1.15 1.6" numOctaves="2" seed="7" result="t"/>'
      + '<feColorMatrix in="t" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="tA"/>'
      + '<feComponentTransfer in="tA" result="holes"><feFuncA type="linear" slope="-14" intercept="8.85"/></feComponentTransfer>'
      + '<feComposite in="d" in2="holes" operator="in"/>'
      + '</filter>'
      + '</defs>';
    d.body.appendChild(svg);
    d.__inkFxDefs = svg;
    return svg;
  }

  function wrapNoWrapMasks(html) {
    const src = String(html || '');
    if (!src.includes('(?)')) return src;
    // Split on HTML tags and avoid double-wrapping inside .icls-mask-nowrap or .katex
    const parts = src.split(/(<[^>]+>)/g);
    let maskDepth = 0;
    let katexDepth = 0;
    return parts.map((part) => {
      if (!part) return '';
      if (part[0] === '<') {
        if (/^<span\b[^>]*class=["'][^"']*icls-mask-nowrap/i.test(part)) maskDepth += 1;
        else if (/^<\/span>/i.test(part) && maskDepth > 0) maskDepth -= 1;
        if (/^<span\b[^>]*class=["'][^"']*\bkatex\b/i.test(part)) katexDepth += 1;
        else if (/^<\/span>/i.test(part) && katexDepth > 0) katexDepth -= 1;
        return part;
      }
      if (maskDepth > 0 || katexDepth > 0 || !part.includes('(?)')) return part;
      return part.replace(/\(\?\)/g, '<span class="icls-mask-nowrap">(?)</span>');
    }).join('');
  }

  function resolveLayoutAttr(obj) {
    const raw = obj && (obj.layout || obj.variant);
    if (!raw) return '';
    const v = String(raw).trim().toLowerCase();
    return ['standard', 'spacious', 'compact', 'callout', 'comparison', 'solo-hero'].includes(v) ? v : '';
  }

  function mount(cfg) {
    cfg = cfg || {};
    const doc = document;
    const Q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
    const STILL = Q.get('still') === '1';
    const CHECK = /[?&]check\b/.test(typeof location !== 'undefined' ? location.search : '');
    ensureCrayonFilter(doc);

    const paletteLookup = (id) => {
      const key = id === 'night' ? 'night' : 'rose';
      if (typeof window !== 'undefined' && window.Ink && window.Ink.tokens && window.Ink.tokens.palettes && window.Ink.tokens.palettes[key]) {
        return window.Ink.tokens.palettes[key];
      }
      return DEFAULT_PALETTES[key];
    };

    const resolvePal = (spec) => {
      if (typeof spec === 'string') {
        return Object.assign({}, paletteLookup(spec));
      }
      if (spec && typeof spec === 'object') {
        const key = spec.id === 'night' || spec.dark ? 'night' : 'rose';
        return Object.assign({}, paletteLookup(key), spec);
      }
      const qPal = Q.get('pal');
      return Object.assign({}, paletteLookup(qPal === 'night' ? 'night' : 'rose'));
    };

    let PAL = resolvePal(cfg.pal);
    let HTML_INK = { c1: PAL.c1, c2: PAL.c2, c3: PAL.c3, c4: PAL.c4 };
    let COL = {};
    const warnings = [];

    const roseUnder = (slot, fallback) => {
      const riso = typeof window !== 'undefined' && window.Ink && window.Ink.riso;
      const pens = riso && (riso.ROSE_PENS || (riso.ROSE_FOCUS && riso.ROSE_FOCUS.pens));
      if (Array.isArray(pens) && pens[slot] && pens[slot].under) return pens[slot].under;
      return fallback;
    };

    doc.documentElement.classList.add('icls-page');
    if (STILL) doc.documentElement.classList.add('icls-still');

    // ---------------- root element ----------------
    let root = typeof cfg.root === 'string' ? doc.querySelector(cfg.root) : cfg.root;
    if (!root) {
      root = doc.createElement('main');
      root.id = 'lesson';
      doc.body.appendChild(root);
    }
    root.classList.add('icls');

    const applyCssTokens = () => {
      const isDark = Boolean(PAL.dark || PAL.id === 'night');
      const palId = isDark ? 'night' : 'rose';
      if (isDark) {
        HTML_INK = { c1: PAL.c1, c2: PAL.c2, c3: PAL.c3, c4: PAL.c4 };
        COL = Object.assign({ cz: PAL.c1, ce: PAL.c2, cs: mixHex(PAL.c3, PAL.c4, 0.55), cp: PAL.c3 }, cfg.colors || {});
      } else {
        const htmlC1 = PAL.c1;
        const htmlC2 = roseUnder(1, '#6B0F2E');
        const htmlC3 = roseUnder(2, '#3D1E7A');
        const htmlC4 = roseUnder(3, '#C2187E');
        HTML_INK = { c1: htmlC1, c2: htmlC2, c3: htmlC3, c4: htmlC4 };
        COL = Object.assign({ cz: htmlC1, ce: htmlC2, cs: htmlC3, cp: htmlC4 }, cfg.colors || {});
      }
      const warm = PAL.mathInk || (isDark ? '#F5EAD3' : '#2B1A4F');
      const mathEdge = isDark ? '0.5px 0.5px 0 rgba(7, 5, 18, 0.55)' : '0.4px 0.4px 0 rgba(43, 26, 79, 0.14)';
      const vars = {
        '--paper': PAL.paper,
        '--paper2': PAL.paper2,
        '--ink': PAL.ink,
        '--ink-warm': warm,
        '--math-edge': mathEdge,
        '--c1': HTML_INK.c1,
        '--c2': HTML_INK.c2,
        '--c3': HTML_INK.c3,
        '--c4': HTML_INK.c4,
        '--c1-top': PAL.c1,
        '--c2-top': PAL.c2,
        '--c3-top': PAL.c3,
        '--c4-top': PAL.c4,
        '--soft': PAL.mute || mixHex(PAL.ink, PAL.paper, 0.32),
        '--accent': PAL.c1,
        '--card': isDark ? mixHex(PAL.paper, PAL.paper2, 0.45) : mixHex(PAL.paper, PAL.paper2, 0.6),
        '--line': isDark ? mixHex(PAL.paper2, PAL.ink, 0.18) : mixHex(PAL.paper, PAL.ink, 0.16),
        '--c1s': isDark ? '#070512cc' : (PAL.c1 + '55'),
        '--c1t': isDark ? (PAL.c1 + '38') : (PAL.c1 + '2a'),
        '--c3t': isDark ? mixHex(PAL.paper, PAL.c3, 0.16) : mixHex(PAL.paper, PAL.c3, 0.07),
        '--c4t': isDark ? mixHex(PAL.paper, PAL.c4, 0.18) : mixHex(PAL.paper, PAL.c4, 0.08),
        '--pill-bg': isDark ? mixHex(PAL.c1, PAL.paper2, 0.72) : mixHex(PAL.c1, PAL.paper, 0.66),
      };
      Object.entries(COL).forEach(([k, v]) => { vars['--' + k] = v; });
      [doc.documentElement.style, root.style].forEach((st) => {
        Object.entries(vars).forEach(([k, v]) => { if (v != null) st.setProperty(k, String(v)); });
      });
      doc.documentElement.classList.toggle('icls-dark', isDark);
      root.classList.toggle('ink-dark', isDark);
      root.setAttribute('data-pal', palId);
    };
    applyCssTokens();

    // ---------------- helpers & symbol registry ----------------
    const revealed = new Set((Q.get('reveal') || '').split(',').filter(Boolean));
    const K = (t, disp) => (typeof window !== 'undefined' && window.katex
      ? window.katex.renderToString(String(t), { throwOnError: false, strict: false, displayMode: !!disp, trust: false })
      : escHtml(String(t)));
    const tc = (c, t) => `\\textcolor{${COL[c] || HTML_INK[c] || PAL[c] || c}}{${t}}`;
    const colorOf = (c) => {
      if (!c) return null;
      if (COL[c]) return COL[c];
      if (HTML_INK[c]) return HTML_INK[c];
      if (PAL[c]) return PAL[c];
      if (/^#[0-9a-f]{3,8}$/i.test(String(c))) return String(c);
      return null;
    };
    const cssColorOf = (c) => {
      if (!c) return null;
      if (c in COL || c in HTML_INK) return `var(--${c})`;
      return colorOf(c);
    };

    const L3 = cfg.l3 || (cfg.episode && cfg.episode.class && cfg.episode.class.l3) || null;
    const rawCover = Object.assign({}, (L3 && L3.cover) || {}, cfg.cover || {});
    const symbolMap = new Map();

    const registerSymbol = (entry) => {
      if (!entry) return;
      const key = String(entry.key || entry.id || entry.sym || entry.tex || '').trim();
      if (!key) return;
      const prev = symbolMap.get(key) || {};
      symbolMap.set(key, Object.assign(prev, entry, { key }));
    };

    if (Array.isArray(rawCover.legend)) {
      rawCover.legend.forEach((item) => {
        if (Array.isArray(item)) {
          registerSymbol({ key: item[3] || item[1], color: item[0], sym: item[1], name: item[2] });
        } else if (item && typeof item === 'object') {
          registerSymbol(item);
        }
      });
    }
    if (Array.isArray(cfg.symbols)) cfg.symbols.forEach(registerSymbol);
    else if (cfg.symbols && typeof cfg.symbols === 'object') {
      Object.entries(cfg.symbols).forEach(([k, v]) => registerSymbol(Object.assign({ key: k }, typeof v === 'string' ? { name: v } : v)));
    }
    const ledgerRowsRaw = L3 && Array.isArray(L3.symbolLedger)
      ? L3.symbolLedger
      : (L3 && L3.symbolLedger && Array.isArray(L3.symbolLedger.rows) ? L3.symbolLedger.rows : []);
    ledgerRowsRaw.forEach((row) => {
      if (Array.isArray(row)) {
        registerSymbol({ key: row[0], sym: row[0], name: row[1], now: row[2], unit: row[3], color: row[4] });
      } else if (row && typeof row === 'object') {
        registerSymbol(row);
      }
    });

    const h = {
      K,
      tc,
      mixHex,
      M: (tex, o) => `<div class="mb${o && o.sm ? ' sm' : ''}">${o && o.cap ? `<span class="cap">${o.cap}</span>` : ''}${K(tex, true)}</div>`,
      card: (parts) => `<div class="mb">${parts.map((p) => `${p.cap ? `<span class="cap">${p.cap}</span>` : ''}${K(p.tex, true)}`).join('')}</div>`,
      terms: (rows) => `<dl class="terms">${rows.map(([t, m]) => `<dt>${K(t)}</dt><dd>${m}</dd>`).join('')}</dl>`,
      AL: (rows, gap) => `\\begin{aligned}${rows.join(` \\\\[${gap || 10}pt] `)}\\end{aligned}`,
      sp: (cls, t) => `<span class="${cls}">${t}</span>`,
      vec: (a, f) => `[${a.map(f || String).join(', ')}]`,
      revealed: (id) => revealed.has(id),
      mask: (id, v) => (revealed.has(id) ? v : '?'),
      maskHtml: (id, v, placeholder) => `<span class="icls-mask-nowrap">${revealed.has(id) ? v : (placeholder || '(?)')}</span>`,
      sym: (key, label) => {
        const entry = symbolMap.get(String(key));
        const col = entry && entry.color ? cssColorOf(entry.color) : null;
        const inner = label || (entry ? (entry.tex ? K(entry.tex) : escHtml(entry.sym || key)) : escHtml(key));
        return `<button type="button" class="icls-sym-ref" data-sym-key="${escAttr(key)}"${col ? ` style="--sc:${escAttr(col)}"` : ''}>${inner}</button>`;
      },
    };
    const calc = () => (cfg.calc ? cfg.calc() : {});

    // ---------------- audio clips map & normalization ----------------
    const audioClipsRaw = cfg.audioClips || null;
    const findAudioClip = (st) => {
      if (!audioClipsRaw || !st) return null;
      if (Array.isArray(audioClipsRaw)) {
        if (st.beat != null && audioClipsRaw[st.beat]) return audioClipsRaw[st.beat];
        if (st.audioIndex != null && audioClipsRaw[st.audioIndex]) return audioClipsRaw[st.audioIndex];
        return null;
      }
      for (const k of [st.audioBeat, st.beatId, st.moveId, st.id, st.beat != null ? String(st.beat) : null]) {
        if (k != null && audioClipsRaw[k]) return audioClipsRaw[k];
      }
      return null;
    };

    const normalizeClauses = (rawClauses) => (Array.isArray(rawClauses) ? rawClauses : []).map((cl, i) => {
      if (typeof cl === 'string') return { index: i, text: cl, startSec: 0, endSec: Infinity };
      const idx = cl.index != null ? Number(cl.index) : i;
      const startSec = Number(cl.beatStartSec ?? cl.startSec ?? cl.start ?? cl.t0 ?? 0);
      const endRaw = cl.beatEndSec ?? cl.endSec ?? cl.end ?? cl.t1;
      const endSec = endRaw != null && Number.isFinite(Number(endRaw)) ? Number(endRaw) : Infinity;
      return Object.assign({}, cl, { index: idx, startSec, endSec });
    });

    // ---------------- build scenes (preserving legacy calls AND adding full 9-section L3+) ----------------
    const SCENES = [];
    const workedBindings = [];
    const ledgerBindings = [];

    const pushScene = (sc) => {
      if (!sc) return;
      SCENES.push(Object.assign({}, sc, { steps: (sc.steps || []).slice() }));
    };

    const renderRichBlock = (content, c) => {
      if (!content) return '';
      if (typeof content === 'function') return String(content(c, h) || '');
      if (typeof content === 'string') return content;
      return String(content.html || content.say || content.text || content.body || '');
    };

    const renderFold = (kind, item, c) => {
      if (!item) return '';
      const cls = kind === 'more' ? 'icls-fold icls-more' : 'icls-fold icls-refresher';
      const defaultKick = kind === 'more' ? 'Go deeper' : 'Refresher';
      const kick = escHtml(item.kick || defaultKick);
      const title = item.title || item.q || item.summary || (kind === 'more' ? 'Where this formula comes from' : 'Background');
      const knowsRaw = item.knows != null
        ? item.knows
        : (L3 && L3.knows && typeof L3.knows === 'object'
          ? (L3.knows[item.concept || item.id] ?? 0)
          : (L3 && L3.knows != null ? L3.knows : cfg.knows));
      const autoOpen = kind === 'refresher' ? (knowsRaw == null ? true : Number(knowsRaw) <= 1) : Boolean(item.open);
      const bodyHtml = wrapNoWrapMasks(renderRichBlock(item.body != null ? item.body : (item.say != null ? item.say : item), c))
        + (item.tex ? h.M(item.tex) : '');
      return `<details class="${cls}"${autoOpen ? ' open' : ''}${item.concept ? ` data-concept="${escAttr(item.concept)}"` : ''}>`
        + `<summary class="icls-fold-sum"><span class="icls-fold-arrow" aria-hidden="true">▸</span><span class="icls-fold-kick">${kick}</span><span class="icls-fold-title">${title}</span></summary>`
        + `<div class="icls-fold-body">${bodyHtml}</div></details>`;
    };

    const renderExtras = (st, c) => {
      const bits = [];
      if (st.eq) {
        const texStr = typeof st.eq === 'function' ? st.eq(c, h) : st.eq;
        if (texStr) bits.push(h.M(texStr, { cap: st.eqCap }));
      }
      if (st.callout) {
        const co = typeof st.callout === 'string' ? { text: st.callout } : st.callout;
        const col = co.tone ? cssColorOf(co.tone) : null;
        bits.push(`<div class="icls-callout"${col ? ` style="--kc:${escAttr(col)}"` : ''}>${co.title ? `<div class="icls-callout-title">${escHtml(co.title)}</div>` : ''}<div class="icls-prose">${wrapNoWrapMasks(renderRichBlock(co.text || co, c))}</div></div>`);
      }
      if (Array.isArray(st.comparison) && st.comparison.length) {
        bits.push(`<div class="icls-comp-grid">${st.comparison.map((card) => {
          const col = card.tone ? cssColorOf(card.tone) : null;
          return `<div class="icls-comp-card"${col ? ` style="--kc:${escAttr(col)}"` : ''}>${card.title ? `<h4>${escHtml(card.title)}</h4>` : ''}<div class="icls-prose">${wrapNoWrapMasks(renderRichBlock(card.text || card.body || card, c))}</div></div>`;
        }).join('')}</div>`);
      }
      if (st.diagram) {
        bits.push(`<div class="icls-diagram">${escHtml(call(st.diagram, c, h))}</div>`);
      }
      if (st.table && Array.isArray(st.table.rows)) {
        const hdrs = Array.isArray(st.table.headers) ? st.table.headers : [];
        bits.push(`<div class="icls-table-wrap"><table class="icls-table">${hdrs.length ? `<thead><tr>${hdrs.map((x) => `<th>${escHtml(x)}</th>`).join('')}</tr></thead>` : ''}<tbody>${st.table.rows.map((r) => `<tr>${r.map((cell) => `<td>${wrapNoWrapMasks(String(cell))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      }
      return bits.join('');
    };

    const renderMoveFolds = (st, c) => {
      const folds = [];
      if (st.refresher) folds.push(renderFold('refresher', st.refresher, c));
      const moreItems = [].concat(st.formulaOrigin || [], st.more || []).filter(Boolean);
      moreItems.forEach((m) => {
        const item = typeof m === 'string' ? { title: 'Where this formula comes from', body: m } : m;
        folds.push(renderFold('more', Object.assign({ kick: st.formulaOrigin && !item.kick ? 'Formula origin' : item.kick }, item), c));
      });
      return folds.join('');
    };

    if (L3) {
      // Section 1: Answer lead
      if (L3.answer) {
        const ans = typeof L3.answer === 'string' ? { say: L3.answer } : L3.answer;
        pushScene({
          section: 'answer',
          kick: ans.kick || '01 · Answer',
          title: ans.title || 'The short answer',
          layout: ans.layout || 'standard',
          steps: [{
            id: ans.id || 'l3-answer',
            fig: ans.fig || 1,
            audioBeat: ans.audioBeat || ans.beatId,
            beat: ans.beat,
            clauses: ans.clauses,
            say: ans.say || ans.text || '',
            layout: ans.layout,
          }],
        });
      }

      // Section 2: Need First (Refreshers)
      const refreshers = Array.isArray(L3.refreshers) ? L3.refreshers : [];
      if (refreshers.length) {
        pushScene({
          section: 'refreshers',
          kick: L3.refresherKick || '02 · Need first',
          title: L3.refresherTitle || 'Before we start',
          layout: 'compact',
          steps: [{
            id: 'l3-refreshers',
            fig: 1,
            staticHtml: true,
            render: (c) => refreshers.map((r) => renderFold('refresher', r, c)).join(''),
          }],
        });
      }

      // Section 3: Interactive Moves (from cfg.scenes or L3.moves or episode.class.moves)
      if (Array.isArray(cfg.scenes) && cfg.scenes.length) {
        cfg.scenes.forEach(pushScene);
      } else {
        const rawMoves = Array.isArray(L3.moves) ? L3.moves : (cfg.episode && cfg.episode.class && Array.isArray(cfg.episode.class.moves) ? cfg.episode.class.moves : []);
        if (rawMoves.length) {
          pushScene({
            section: 'moves',
            kick: L3.movesKick || '03 · How it works',
            title: L3.movesTitle || 'Move by move',
            steps: rawMoves.map((mv, idx) => Object.assign({}, mv, {
              id: mv.id || `move-${idx + 1}`,
              fig: mv.fig != null ? Number(mv.fig) : idx + 1,
              audioBeat: mv.audioBeat || mv.beatId || mv.id,
            })),
          });
        }
      }

      // Section 4: Worked Calculation Breakdown
      const workedCfg = L3.worked && !Array.isArray(L3.worked) ? L3.worked : (Array.isArray(L3.worked) ? { rows: L3.worked } : null);
      if (workedCfg && Array.isArray(workedCfg.rows) && workedCfg.rows.length) {
        const workedId = workedCfg.id || 'l3-worked';
        const computeRowVals = (c) => {
          const computed = typeof workedCfg.compute === 'function' ? (workedCfg.compute(c, ST) || {}) : {};
          return workedCfg.rows.map((row, idx) => {
            const ov = (row.id && computed[row.id]) || computed[idx] || {};
            const texRaw = ov.tex != null ? ov.tex : (row.pluggedTex != null ? call(row.pluggedTex, c, h, ST) : (row.formulaTex != null ? call(row.formulaTex, c, h, ST) : call(row.tex, c, h, ST)));
            const resRaw = ov.result != null ? ov.result : (typeof row.format === 'function' ? row.format(c, h, ST) : call(row.result, c, h, ST));
            return { tex: texRaw, res: resRaw };
          });
        };
        pushScene({
          section: 'worked',
          kick: workedCfg.kick || '04 · Worked breakdown',
          title: workedCfg.title || 'Every step with numbers plugged in',
          layout: workedCfg.layout || 'spacious',
          steps: [{
            id: workedId,
            fig: workedCfg.fig || undefined,
            customWorked: true,
            render: (c) => {
              const vals = computeRowVals(c);
              const leadHtml = workedCfg.lead ? `<div class="say">${wrapNoWrapMasks(call(workedCfg.lead, c, h))}</div>` : '';
              const foldHtml = workedCfg.formulaOrigin ? renderFold('more', Object.assign({ kick: 'Formula origin' }, typeof workedCfg.formulaOrigin === 'string' ? { title: 'Where this formula comes from', body: workedCfg.formulaOrigin } : workedCfg.formulaOrigin), c) : '';
              const rowsHtml = workedCfg.rows.map((row, idx) => {
                const col = row.color ? cssColorOf(row.color) : null;
                const styleAttr = col ? ` style="--kc:${escAttr(col)}"` : '';
                const v = vals[idx];
                const prefixHtml = row.prefix ? `<span class="icls-worked-prefix">${escHtml(row.prefix)}</span>` : '';
                const noteHtml = row.note ? `<div class="icls-worked-note">${wrapNoWrapMasks(call(row.note, c, h))}</div>` : '';
                return `<tr data-worked-row="${idx}"${styleAttr}>`
                  + `<td class="icls-worked-step">${escHtml(row.step || row.label || String(idx + 1))}</td>`
                  + `<td class="icls-worked-mid">${prefixHtml}<div class="mb sm icls-worked-eq" data-worked-eq="${idx}">${v.tex ? K(v.tex, true) : ''}</div>${noteHtml}</td>`
                  + `<td class="icls-worked-res" data-worked-res="${idx}">${escHtml(v.res)}</td>`
                  + '</tr>';
              }).join('');
              return `${leadHtml}${foldHtml}<div class="icls-table-wrap"><table class="icls-table icls-worked"><thead><tr><th>Step</th><th>What we do</th><th class="r">Result</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
            },
            updateLive: (el, c) => {
              if (typeof workedCfg.lead === 'function') {
                const leadEl = el.querySelector(':scope > .say');
                if (leadEl) leadEl.innerHTML = wrapNoWrapMasks(call(workedCfg.lead, c, h));
              }
              const vals = computeRowVals(c);
              vals.forEach((v, idx) => {
                const eqEl = el.querySelector(`[data-worked-eq="${idx}"]`);
                const resEl = el.querySelector(`[data-worked-res="${idx}"]`);
                if (eqEl) eqEl.innerHTML = v.tex ? K(v.tex, true) : '';
                if (resEl) resEl.textContent = String(v.res ?? '');
                const noteFn = workedCfg.rows[idx] && workedCfg.rows[idx].note;
                if (typeof noteFn === 'function') {
                  const noteEl = el.querySelector(`[data-worked-row="${idx}"] .icls-worked-note`);
                  if (noteEl) noteEl.innerHTML = wrapNoWrapMasks(call(noteFn, c, h));
                }
              });
            },
          }],
        });
        workedBindings.push(workedId);
      }

      // Section 5: Where It Breaks + Course/Convention Errata
      const brkCfg = L3.breaks ? (typeof L3.breaks === 'string' ? { say: L3.breaks } : L3.breaks) : null;
      const errataRows = Array.isArray(L3.errata)
        ? L3.errata
        : (brkCfg && Array.isArray(brkCfg.errata) ? brkCfg.errata : (L3.errata && Array.isArray(L3.errata.rows) ? L3.errata.rows : []));
      if (brkCfg || errataRows.length) {
        pushScene({
          section: 'breaks',
          kick: (brkCfg && brkCfg.kick) || '05 · Where it breaks',
          title: (brkCfg && brkCfg.title) || 'Limits and course conventions',
          layout: (brkCfg && brkCfg.layout) || 'callout',
          steps: [{
            id: (brkCfg && brkCfg.id) || 'l3-breaks',
            fig: (brkCfg && brkCfg.fig) || undefined,
            say: (brkCfg && (brkCfg.say || brkCfg.prose)) || 'Watch where the rule bends under real course conventions.',
            afterHtml: (c) => {
              const bits = [];
              if (brkCfg && (brkCfg.moveId || brkCfg.stepId || brkCfg.moveFig)) {
                const targetStep = brkCfg.moveId || brkCfg.stepId || '';
                const targetFig = brkCfg.moveFig || '';
                bits.push(`<button type="button" class="icls-move-link" data-jump-step="${escAttr(targetStep)}" data-jump-fig="${escAttr(targetFig)}">${escHtml(brkCfg.moveLabel || 'Jump to figure move →')}</button>`);
              }
              if (errataRows.length) {
                bits.push(`<div class="icls-table-wrap"><table class="icls-table icls-errata"><thead><tr><th>Course says</th><th>Convention</th><th>What we use here</th></tr></thead><tbody>`
                  + errataRows.map((row) => `<tr><td><span class="icls-errata-star" aria-hidden="true">*</span>${wrapNoWrapMasks(call(row.courseSays || row.course, c, h))}</td><td>${wrapNoWrapMasks(call(row.convention, c, h))}</td><td>${wrapNoWrapMasks(call(row.whatWeUse || row.ours, c, h))}</td></tr>`).join('')
                  + '</tbody></table></div>');
              }
              return bits.join('');
            },
          }],
        });
      }

      // Section 6: Do Not Confuse
      const dncRaw = L3.doNotConfuse;
      const dncCfg = Array.isArray(dncRaw) ? { rows: dncRaw } : (dncRaw && Array.isArray(dncRaw.rows) ? dncRaw : null);
      if (dncCfg && dncCfg.rows.length) {
        pushScene({
          section: 'do-not-confuse',
          kick: dncCfg.kick || '06 · Do not confuse',
          title: dncCfg.title || 'Keep these separate',
          layout: dncCfg.layout || 'comparison',
          steps: [{
            id: dncCfg.id || 'l3-dnc',
            staticHtml: true,
            render: (c) => {
              const lh = escHtml(dncCfg.leftHeader || 'This');
              const rh = escHtml(dncCfg.rightHeader || 'That');
              const body = dncCfg.rows.map((r) => {
                const left = Array.isArray(r) ? r[0] : (r.this != null ? r.this : r.left);
                const right = Array.isArray(r) ? r[1] : (r.that != null ? r.that : r.right);
                const lbl = !Array.isArray(r) && r.label ? `<div class="kick" style="margin-bottom:4px;">${escHtml(r.label)}</div>` : '';
                return `<tr><td>${lbl}${wrapNoWrapMasks(call(left, c, h))}</td><td class="icls-dnc-neq" aria-hidden="true">≠</td><td>${wrapNoWrapMasks(call(right, c, h))}</td></tr>`;
              }).join('');
              return `<div class="icls-table-wrap"><table class="icls-table icls-dnc"><thead><tr><th>${lh}</th><th aria-label="not equal">≠</th><th>${rh}</th></tr></thead><tbody>${body}</tbody></table></div>`;
            },
          }],
        });
      }

      // Section 7: Exam Angles (Think stops with REVERSED / EDGE CASE / CONFUSABLE / TRANSFER)
      const examRaw = L3.examAngles;
      const examList = Array.isArray(examRaw) ? examRaw : (examRaw && Array.isArray(examRaw.items) ? examRaw.items : []);
      if (examList.length) {
        pushScene({
          section: 'exam-angles',
          kick: (examRaw && examRaw.kick) || '07 · Exam angles',
          title: (examRaw && examRaw.title) || 'Predict before revealing',
          steps: examList.map((ex, idx) => ({
            id: ex.id || `exam-${idx + 1}`,
            fig: ex.fig || undefined,
            hold: ex.hold !== false,
            layout: ex.layout,
            think: {
              kind: ex.kind || ex.angle || 'TRANSFER',
              q: ex.q,
              a: ex.a,
            },
          })),
        });
      }

      // Section 8: Symbol Ledger ("Keep this") + Rule Sentence
      if (ledgerRowsRaw.length || L3.ruleSentence) {
        const ledgerId = 'l3-symbol-ledger';
        const rsObj = L3.ruleSentence ? (typeof L3.ruleSentence === 'string' ? { text: L3.ruleSentence } : L3.ruleSentence) : null;
        pushScene({
          section: 'symbol-ledger',
          kick: (L3.symbolLedger && L3.symbolLedger.kick) || '08 · Keep this',
          title: (L3.symbolLedger && L3.symbolLedger.title) || 'Rule sentence and symbol ledger',
          notes: true,
          steps: [{
            id: ledgerId,
            fig: (L3.symbolLedger && L3.symbolLedger.fig) || undefined,
            customLedger: true,
            render: (c) => {
              const rsHtml = rsObj ? `<div class="icls-rule-sentence"><div class="icls-rule-sentence-kick">${escHtml(rsObj.kick || 'Rule sentence')}</div><div class="say">${wrapNoWrapMasks(call(rsObj.text || rsObj.say, c, h))}</div>${rsObj.tex ? h.M(rsObj.tex, { sm: true }) : ''}</div>` : '';
              if (!ledgerRowsRaw.length) return rsHtml;
              const rowsHtml = ledgerRowsRaw.map((row, idx) => {
                const r = Array.isArray(row) ? { key: row[0], sym: row[0], name: row[1], now: row[2], unit: row[3], color: row[4] } : row;
                const key = String(r.key || r.id || r.sym || r.tex || idx);
                const col = r.color ? cssColorOf(r.color) : null;
                const symMarkup = r.tex ? K(r.tex) : (r.sym ? K(r.sym) : escHtml(key));
                const liveNow = r.now != null ? call(r.now, c, h, ST) : (r.value != null ? call(r.value, c, h, ST) : '');
                return `<tr><td class="sym icls-sym-cell"><button type="button" class="icls-sym-ref" data-sym-key="${escAttr(key)}"${col ? ` style="--sc:${escAttr(col)}"` : ''}>${symMarkup}</button></td>`
                  + `<td>${wrapNoWrapMasks(call(r.name || r.meaning || '', c, h))}</td>`
                  + `<td class="now" data-ledger-now="${idx}">${escHtml(liveNow)}</td>`
                  + `<td class="unit">${escHtml(r.unit || '')}</td></tr>`;
              }).join('');
              return `${rsHtml}<div class="icls-table-wrap"><table class="icls-table icls-ledger"><thead><tr><th>Symbol</th><th>Full name</th><th class="r">Now</th><th>Unit</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
            },
            updateLive: (el, c) => {
              ledgerRowsRaw.forEach((row, idx) => {
                const r = Array.isArray(row) ? { now: row[2] } : row;
                const cell = el.querySelector(`[data-ledger-now="${idx}"]`);
                if (cell) {
                  const val = r.now != null ? call(r.now, c, h, ST) : (r.value != null ? call(r.value, c, h, ST) : '');
                  cell.textContent = String(val ?? '');
                }
              });
            },
          }],
        });
        ledgerBindings.push(ledgerId);
      }

      // Section 9: Read Next + Provenance (Claim / Evidence / Uncertainty / Unknown) + Sources
      const prov = L3.provenance || null;
      const sources = Array.isArray(L3.sources) ? L3.sources : [];
      const readNext = L3.readNext != null ? L3.readNext : cfg.next;
      if (prov || sources.length || readNext) {
        pushScene({
          section: 'provenance',
          kick: '09 · Read next & provenance',
          title: 'What this rests on',
          steps: [{
            id: 'l3-provenance',
            staticHtml: true,
            render: (c) => {
              const bits = [];
              if (readNext) bits.push(`<div class="nextl">${wrapNoWrapMasks(call(readNext, c, h))}</div>`);
              if (prov) {
                const rows = [
                  ['Claim', prov.claim],
                  ['Evidence', prov.evidence],
                  ['Uncertainty', prov.uncertainty],
                  ['Unknown', prov.unknown],
                ].filter(([, v]) => v != null && v !== '');
                if (rows.length) {
                  bits.push(`<div class="icls-table-wrap"><table class="icls-table icls-provenance"><thead><tr><th>Axis</th><th>Record</th></tr></thead><tbody>`
                    + rows.map(([k, v]) => `<tr><td class="pk">${escHtml(k)}</td><td>${wrapNoWrapMasks(call(v, c, h))}</td></tr>`).join('')
                    + '</tbody></table></div>');
                }
              }
              if (sources.length) {
                bits.push(`<ul class="icls-sources">${sources.map((s) => {
                  if (typeof s === 'string') return `<li>${escHtml(s)}</li>`;
                  const title = escHtml(s.title || s.name || '');
                  const where = s.where || s.locator ? ` — <span style="color:var(--soft)">${escHtml(s.where || s.locator)}</span>` : '';
                  return `<li><b>${title}</b>${where}</li>`;
                }).join('')}</ul>`);
              }
              return bits.join('');
            },
          }],
        });
      }
    } else {
      (cfg.scenes || []).forEach(pushScene);
      if (cfg.notes) {
        pushScene({
          kick: 'Notes',
          title: 'Keep this',
          notes: true,
          steps: [{ id: 'notes', fig: cfg.notes.fig, say: (c) => notesHTML(c) }],
        });
      }
    }

    const STEPS = [];
    SCENES.forEach((sc) => sc.steps.forEach((st) => STEPS.push(st)));
    if (!STEPS.length) throw new Error('InkClassShell.mount: no steps');
    const MOVES = cfg.moves || Math.max(1, ...STEPS.map((s) => s.fig || 1));
    STEPS.forEach((s, i) => {
      if (!s.id) s.id = 'step-' + (i + 1);
      if (!s.fig) s.fig = i ? STEPS[i - 1].fig : 1;
    });
    const FORMULA_AT = cfg.formulaStep !== undefined ? cfg.formulaStep : (STEPS.some((s) => s.id === 'formula') ? 'formula' : null);

    function notesHTML(c) {
      const n = cfg.notes;
      return `<div class="say">${call(n.lead, c, h)}</div>`
        + (n.moves && n.moves.length ? `<div class="moves">${n.moves.map(([b, tex]) => `<div><b>${b}</b>${K(tex)}</div>`).join('')}</div>` : '')
        + (n.rows && n.rows.length ? (() => {
          const now = n.rows.some((r) => r[2] != null);
          return `<table><thead><tr><th>Symbol</th><th>Meaning</th>${now ? '<th class="r">Now</th>' : ''}</tr></thead><tbody>`
            + n.rows.map(([a, b, v]) => `<tr><td class="sym">${K(a)}</td><td>${b}</td>${now ? `<td class="now">${call(v, c, h)}</td>` : ''}</tr>`).join('')
            + '</tbody></table>';
        })() : '');
    }

    // ---------------- DOM ----------------
    const hasAudioClips = Boolean(audioClipsRaw && (Array.isArray(audioClipsRaw) ? audioClipsRaw.some(Boolean) : Object.keys(audioClipsRaw).length));
    const showPalToggle = cfg.paletteToggle !== false && (Boolean(rawCover.title) || Boolean(L3) || cfg.paletteToggle === true);

    const legendHtml = Array.isArray(rawCover.legend) && rawCover.legend.length
      ? `<div class="legend">${rawCover.legend.map((entry) => {
        const c = Array.isArray(entry) ? entry[0] : (entry.color || 'c1');
        const sym = Array.isArray(entry) ? entry[1] : (entry.sym || entry.key || '');
        const desc = Array.isArray(entry) ? entry[2] : (entry.name || entry.meaning || '');
        const key = Array.isArray(entry) ? (entry[3] || sym) : (entry.key || sym);
        const col = cssColorOf(c) || 'var(--c1)';
        if (L3 || cfg.symbolChips) {
          return `<button type="button" class="icls-sym-chip" data-sym-key="${escAttr(key)}" style="--c:${escAttr(col)};--sc:${escAttr(col)}"><i></i><b style="color:${escAttr(col)}">${sym}</b>&nbsp;${desc}</button>`;
        }
        return `<span style="--c:var(--${c})"><i></i><b style="color:var(--${c})">${sym}</b>&nbsp;${desc}</span>`;
      }).join('')}</div>`
      : '';

    const toolsHtml = (showPalToggle || hasAudioClips)
      ? `<div class="icls-cover-tools">`
        + (hasAudioClips ? `<button type="button" class="icls-auto-btn" aria-pressed="false">Auto-advance: off</button>` : '')
        + (showPalToggle ? `<button type="button" class="icls-pal-btn" aria-label="Toggle reading paper theme">${PAL.dark ? 'Rose paper' : 'Night paper'}</button>` : '')
        + `</div>`
      : '';

    const coverHtml = rawCover.title
      ? `<div class="cover">`
        + `<div class="icls-cover-top">${rawCover.kick ? `<div class="kick">${rawCover.kick}</div>` : '<span></span>'}${toolsHtml}</div>`
        + `<h1>${rawCover.title}</h1>`
        + (rawCover.lead ? `<p>${wrapNoWrapMasks(rawCover.lead)}</p>` : '')
        + legendHtml
        + `</div>`
      : (toolsHtml ? `<div class="icls-toolbar">${toolsHtml}</div>` : '');

    root.innerHTML = coverHtml
      + `<div class="fb"><div class="ffig"><div class="fg"><div class="plate"><div class="stagebox" id="${escAttr(cfg.stageId || 'stage')}"></div></div>`
      + '<div class="controls"></div>'
      + `<div class="stage"><button type="button" class="sb back" aria-label="Back">‹</button><span class="dots">${Array.from({ length: MOVES }, (_, i) => `<button type="button" class="sdot" aria-label="move ${i + 1}"></button>`).join('')}</span><button type="button" class="sb next" aria-label="Next">›</button><button type="button" class="icls-expand-btn" aria-label="Expand figure">⤢ Expand figure</button></div>`
      + '</div></div><div class="fside"></div></div>'
      + `<div class="icls-chip-pop" role="dialog" aria-live="polite" hidden></div>`
      + `<div class="icls-expand-sheet" role="dialog" aria-modal="true" aria-label="Expanded figure view" hidden>`
      + `<div class="icls-expand-head"><button type="button" class="icls-expand-close">‹ Back to reading</button><span class="icls-expand-hint">Scroll or pinch to inspect</span></div>`
      + `<div class="icls-expand-viewport"><div class="icls-expand-stage-wrap"></div></div>`
      + `</div>`;

    const fb = root.querySelector('.fb');
    const plateEl = root.querySelector('.plate');
    const text = root.querySelector('.fside');
    const stageEl = root.querySelector('.stagebox');
    const ctls = root.querySelector('.controls');
    const bar = root.querySelector('.stage');
    const fgCol = root.querySelector('.fg');
    const palBtn = root.querySelector('.icls-pal-btn');
    const autoBtn = root.querySelector('.icls-auto-btn');
    const chipPop = root.querySelector('.icls-chip-pop');
    const expandBtn = root.querySelector('.icls-expand-btn');
    const expandSheet = root.querySelector('.icls-expand-sheet');
    const expandClose = root.querySelector('.icls-expand-close');
    const expandViewport = root.querySelector('.icls-expand-viewport');
    const expandWrap = root.querySelector('.icls-expand-stage-wrap');

    // ---------------- the figure's state ----------------
    const ST = {
      step: 1,
      u: 1,
      paused: false,
      formula: !FORMULA_AT,
      active: null,
      still: STILL,
      revealed,
      mask: h.mask,
      knobs: {},
      pal: PAL,
      dark: Boolean(PAL.dark),
      activeClause: null,
      audioStep: null,
      audioTime: 0,
    };

    const ensureSvgPreserveAspect = () => {
      if (!stageEl) return;
      for (const child of Array.from(stageEl.children)) {
        if (child.tagName && child.tagName.toLowerCase() === 'svg' && child.hasAttribute('viewBox') && !child.hasAttribute('preserveAspectRatio')) {
          child.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        }
      }
    };

    const stage = cfg.stage || {};
    if (stage.mount) stage.mount(stageEl, ST);
    ensureSvgPreserveAspect();
    const draw = () => {
      if (stage.draw) stage.draw(ST);
      ensureSvgPreserveAspect();
    };

    // ---------------- reading column ----------------
    const buildClauseHtml = (st, c, clip) => {
      const clauses = Array.isArray(st.clauses) ? st.clauses : null;
      if (clauses && clauses.length) {
        return clauses.map((cl, idx) => {
          const txt = typeof cl === 'string'
            ? cl
            : (typeof cl === 'function' ? call(cl, c, h) : call((cl && (cl.text || cl.say)) || '', c, h));
          return `<span class="icls-clause" data-clause-idx="${idx}">${wrapNoWrapMasks(txt)}</span>`;
        }).join(' ');
      }
      const rawSay = wrapNoWrapMasks(call(st.say, c, h));
      if (!clip || !Array.isArray(clip.clauses) || !clip.clauses.length) return rawSay;
      // Best-effort wrap matching plain-text clauses if rawSay didn't explicitly provide .icls-clause.
      // Supports live slider number changes via number-tolerant regex fallback when exact text drifts.
      let out = rawSay;
      let cursor = 0;
      const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const numWordsRe = /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty)\b|\d+(?:\.\d+)?/gi;
      clip.clauses.forEach((cl, idx) => {
        const needle = String(cl && cl.text ? cl.text : '').trim();
        if (!needle || needle.length < 4 || out.includes(`data-clause-idx="${idx}"`)) return;
        const exactPos = out.indexOf(needle, cursor);
        if (exactPos >= 0) {
          const wrapped = `<span class="icls-clause" data-clause-idx="${idx}">${needle}</span>`;
          out = out.slice(0, exactPos) + wrapped + out.slice(exactPos + needle.length);
          cursor = exactPos + wrapped.length;
          return;
        }
        // Number-tolerant match across live slider updates (allowing HTML tags/numbers where digits changed)
        const parts = needle.split(numWordsRe);
        if (parts.length > 1) {
          const pat = parts.map((p) => escRe(p).replace(/\s+/g, '\\s+')).join('(?:<[^>]+>|[^<.,;:!?]){1,48}?');
          try {
            const re = new RegExp(pat, 'i');
            const tail = out.slice(cursor);
            const m = re.exec(tail);
            if (m && m[0]) {
              const hitPos = cursor + m.index;
              const wrapped = `<span class="icls-clause" data-clause-idx="${idx}">${m[0]}</span>`;
              out = out.slice(0, hitPos) + wrapped + out.slice(hitPos + m[0].length);
              cursor = hitPos + wrapped.length;
            }
          } catch {}
        }
      });
      return out;
    };

    const stepBody = (st, c) => {
      if (typeof st.render === 'function') return st.render(c, h, ST);
      const clip = findAudioClip(st);
      const listenPill = clip
        ? `<button type="button" class="icls-listen-btn" data-listen="${escAttr(st.id)}">▶ ${clip.durSec ? fmtTime(clip.durSec) : 'Listen'}</button>`
        : '';

      if (st.think) {
        const kick = st.think.kind ? `Think · ${String(st.think.kind).toUpperCase()}` : 'Think';
        return `<div class="icls-step-head"><span class="tag">${escHtml(kick)}</span>${listenPill}</div>`
          + `<p class="say"><span class="icls-say-body">${wrapNoWrapMasks(call(st.think.q, c, h))}</span></p>`
          + `<button type="button" class="tb" data-show="${escAttr(st.id)}">Show answer</button>`
          + `<div class="ta">${wrapNoWrapMasks(call(st.think.a, c, h))}</div>`;
      }

      const head = listenPill ? `<div class="icls-step-head"><span></span>${listenPill}</div>` : '';
      const sayInner = buildClauseHtml(st, c, clip);
      const after = st.afterHtml ? call(st.afterHtml, c, h) : '';
      return `${head}<div class="say"><span class="icls-say-body">${sayInner}</span></div>`
        + renderExtras(st, c)
        + renderMoveFolds(st, c)
        + after
        + (st.knobs && KNOBS.length ? `<button type="button" class="rs" data-reset="1">${cfg.resetLabel || 'put the sliders back'}</button>` : '');
    };

    // locked: fractions stack (\frac), never an inline slash between numbers in the prose
    const SLASH = /(?:\d|[a-z]\b)\s*\/\s*(?:\d|[a-z]\b)/i;
    const plainProseText = (node) => {
      if (!node) return '';
      if (node.nodeType === 3) return node.textContent || '';
      if (node.nodeType !== 1) return '';
      if (node.classList && (node.classList.contains('katex') || node.classList.contains('katex-display'))) return '';
      return [...node.childNodes].map(plainProseText).join(' ');
    };
    function checkSlash() {
      text.querySelectorAll('.say, .ta').forEach((el) => {
        const t = plainProseText(el);
        if (SLASH.test(t)) {
          const msg = 'class-shell: inline slash fraction in prose — stack it with \\frac: ' + t.trim().slice(0, 60);
          if (!warnings.includes(msg)) {
            warnings.push(msg);
            console.warn(msg);
          }
        }
      });
    }

    function buildText() {
      const c = calc();
      text.innerHTML = SCENES.map((sc) => {
        const scLay = resolveLayoutAttr(sc);
        const secAttr = sc.section ? ` data-section="${escAttr(sc.section)}"` : '';
        const layAttr = scLay ? ` data-layout="${escAttr(scLay)}"` : '';
        return `<section class="scene${sc.notes ? ' notes' : ''}"${secAttr}${layAttr}>`
          + `<h2>${sc.kick || ''}<b>${sc.title || ''}</b></h2>`
          + sc.steps.map((st) => {
            const stLay = resolveLayoutAttr(st);
            const stLayAttr = stLay ? ` data-layout="${escAttr(stLay)}"` : '';
            return `<div class="st${st.think ? ' think' : ''}${revealed.has(st.id) ? ' open' : ''}" data-id="${escAttr(st.id)}"${stLayAttr}>${stepBody(st, c)}</div>`;
          }).join('')
          + '</section>';
      }).join('')
        + (!L3 && cfg.next ? `<div class="nextl">${call(cfg.next, c, h)}</div>` : '');

      text.querySelectorAll('[data-show]').forEach((b) => { b.onclick = () => reveal(b.dataset.show); });
      text.querySelectorAll('[data-reset]').forEach((b) => { b.onclick = resetKnobs; });
      text.querySelectorAll('[data-jump-step], [data-jump-fig]').forEach((b) => {
        b.onclick = () => {
          const sid = b.dataset.jumpStep;
          const figNum = Number(b.dataset.jumpFig);
          if (sid && goTo(sid)) { onScroll(true); return; }
          if (Number.isFinite(figNum) && figNum >= 1) goMove(figNum);
        };
      });
      text.querySelectorAll('[data-listen]').forEach((b) => {
        b.onclick = () => toggleStepAudio(b.dataset.listen);
      });
      checkSlash();
    }

    function reveal(id) {
      if (revealed.has(id)) return;
      revealed.add(id);
      const el = text.querySelector(`.st[data-id="${cssEscape(id)}"]`);
      if (el) el.classList.add('open');
      refreshLive();
      apply();
    }

    function refreshLive() {
      const c = calc();
      text.querySelectorAll('.st').forEach((el) => {
        const st = STEPS.find((s) => s.id === el.dataset.id);
        if (!st || st.knobs || st.staticHtml) return;
        if (typeof st.updateLive === 'function') {
          st.updateLive(el, c, h, ST);
          return;
        }
        if (st.think) {
          const sb = el.querySelector('.icls-say-body') || el.querySelector('.say');
          const ta = el.querySelector('.ta');
          if (sb) sb.innerHTML = wrapNoWrapMasks(call(st.think.q, c, h));
          if (ta) ta.innerHTML = wrapNoWrapMasks(call(st.think.a, c, h));
          return;
        }
        if (st.id === 'notes' && cfg.notes) {
          el.innerHTML = stepBody(st, c);
          return;
        }
        const sayBody = el.querySelector('.icls-say-body');
        if (sayBody) {
          sayBody.innerHTML = buildClauseHtml(st, c, findAudioClip(st));
        } else {
          const sayEl = el.querySelector('.say');
          if (sayEl) sayEl.innerHTML = buildClauseHtml(st, c, findAudioClip(st));
        }
      });
      if (!L3 && cfg.next) {
        const n = text.querySelector('.nextl');
        if (n) n.innerHTML = call(cfg.next, c, h);
      }
      updateChipPopoverContent();
      checkSlash();
      draw();
    }

    // ---------------- tap-to-explain symbol chip popover ----------------
    let activeChipKey = null;
    let activeChipAnchor = null;

    const resolveSymbolLive = (entry, c) => {
      if (!entry) return '';
      if (entry.now != null) return call(entry.now, c, h, ST);
      if (entry.value != null) return call(entry.value, c, h, ST);
      if (ST.knobs && entry.key in ST.knobs) return String(ST.knobs[entry.key]);
      if (c && entry.key in c) return String(c[entry.key]);
      return '';
    };

    function updateChipPopoverContent() {
      if (!activeChipKey || chipPop.hidden) return;
      const entry = symbolMap.get(activeChipKey);
      if (!entry) return;
      const c = calc();
      const col = entry.color ? cssColorOf(entry.color) : null;
      const symStr = entry.tex ? K(entry.tex) : escHtml(entry.sym || activeChipKey);
      const liveVal = resolveSymbolLive(entry, c);
      const unit = entry.unit ? ` ${escHtml(entry.unit)}` : '';
      chipPop.style.setProperty('--sc', col || 'var(--c1)');
      chipPop.innerHTML = `<div class="icls-chip-pop-head"><span class="icls-chip-pop-sym">${symStr}</span>`
        + (liveVal !== '' ? `<span class="icls-chip-pop-now">${escHtml(liveVal)}${unit}</span>` : '')
        + `</div><div class="icls-chip-pop-name">${wrapNoWrapMasks(call(entry.name || entry.meaning || activeChipKey, c, h))}</div>`;
    }

    function positionChipPopover(anchorEl) {
      if (!anchorEl || chipPop.hidden) return;
      const r = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth || 1024;
      const vh = window.innerHeight || 768;
      const pw = Math.min(320, Math.max(180, chipPop.offsetWidth || 260));
      const ph = chipPop.offsetHeight || 86;
      const left = clamp(r.left, 12, Math.max(12, vw - pw - 12));
      const belowTop = r.bottom + 8;
      const top = belowTop + ph <= vh - 12 ? belowTop : Math.max(12, r.top - ph - 8);
      chipPop.style.left = Math.round(left) + 'px';
      chipPop.style.top = Math.round(top) + 'px';
    }

    function openChip(key, anchorEl) {
      const k = String(key || '').trim();
      if (!k) return;
      if (!chipPop.hidden && activeChipKey === k && activeChipAnchor === anchorEl) {
        closeChip();
        return;
      }
      if (!symbolMap.has(k)) {
        registerSymbol({ key: k, sym: k, name: anchorEl && anchorEl.dataset ? (anchorEl.dataset.symName || k) : k });
      }
      activeChipKey = k;
      activeChipAnchor = anchorEl;
      chipPop.hidden = false;
      updateChipPopoverContent();
      positionChipPopover(anchorEl);
    }

    function closeChip() {
      activeChipKey = null;
      activeChipAnchor = null;
      chipPop.hidden = true;
    }

    root.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-sym-key]') : null;
      if (btn && root.contains(btn)) {
        ev.stopPropagation();
        openChip(btn.dataset.symKey, btn);
        return;
      }
      if (!chipPop.hidden && ev.target && !chipPop.contains(ev.target)) {
        closeChip();
      }
    });
    doc.addEventListener('click', (ev) => {
      if (!chipPop.hidden && ev.target && !root.contains(ev.target)) closeChip();
    });

    // ---------------- unified per-move Listen audio + clause .mk sync ----------------
    let audioEl = null;
    let playingStepId = null;
    let lastClauseIdx = null;
    let autoAdvance = false;
    let audioRaf = 0;

    const ensureAudioEl = () => {
      if (audioEl) return audioEl;
      if (typeof cfg.audioFactory === 'function') audioEl = cfg.audioFactory();
      else if (typeof Audio !== 'undefined') audioEl = new Audio();
      else audioEl = { paused: true, currentTime: 0, duration: 0, src: '', play: () => Promise.resolve(), pause() {}, addEventListener() {} };
      if (typeof audioEl.addEventListener === 'function') {
        audioEl.addEventListener('timeupdate', () => {
          if (playingStepId) syncAudioTime(playingStepId, Number(audioEl.currentTime) || 0);
        });
        audioEl.addEventListener('ended', () => {
          const finishedId = playingStepId;
          clearAudioHighlights();
          playingStepId = null;
          if (autoAdvance && finishedId) {
            const idx = STEPS.findIndex((s) => s.id === finishedId);
            const nextSt = STEPS.slice(idx + 1).find((s) => Boolean(findAudioClip(s)));
            if (nextSt) playStep(nextSt.id);
          }
        });
        audioEl.addEventListener('pause', () => {
          if (playingStepId && audioEl.ended !== true) {
            const btn = text.querySelector(`.icls-listen-btn[data-listen="${cssEscape(playingStepId)}"]`);
            const st = STEPS.find((s) => s.id === playingStepId);
            const clip = findAudioClip(st);
            if (btn && clip) {
              btn.classList.remove('playing');
              btn.textContent = `▶ ${clip.durSec ? fmtTime(clip.durSec) : 'Listen'}`;
            }
            cancelAnimationFrame(audioRaf);
          }
        });
      }
      return audioEl;
    };

    function clearAudioHighlights() {
      cancelAnimationFrame(audioRaf);
      text.querySelectorAll('.icls-clause.mk').forEach((n) => n.classList.remove('mk'));
      text.querySelectorAll('.st.listening').forEach((n) => {
        n.classList.remove('listening');
        n.style.removeProperty('--listen-frac');
      });
      text.querySelectorAll('.icls-listen-btn').forEach((b) => {
        b.classList.remove('playing');
        const st = STEPS.find((s) => s.id === b.dataset.listen);
        const clip = findAudioClip(st);
        b.textContent = `▶ ${clip && clip.durSec ? fmtTime(clip.durSec) : 'Listen'}`;
      });
      if (ST.activeClause != null) {
        ST.activeClause = null;
        if (typeof stage.setActiveClause === 'function') stage.setActiveClause(null, null, null, ST);
        draw();
      }
      lastClauseIdx = null;
      ST.audioStep = null;
      ST.audioTime = 0;
    }

    function syncAudioTime(stepId, sec) {
      const st = STEPS.find((s) => s.id === stepId);
      const clip = findAudioClip(st);
      if (!st || !clip) return;
      const stepEl = text.querySelector(`.st[data-id="${cssEscape(stepId)}"]`);
      const dur = Number(clip.durSec || (audioEl && Number.isFinite(audioEl.duration) ? audioEl.duration : 0) || 0);
      const frac = dur > 0 ? clamp(sec / dur, 0, 1) : 0;

      if (stepEl) {
        stepEl.classList.add('listening');
        stepEl.style.setProperty('--listen-frac', frac.toFixed(4));
        const btn = stepEl.querySelector(`.icls-listen-btn[data-listen="${cssEscape(stepId)}"]`);
        if (btn) {
          btn.classList.add('playing');
          btn.textContent = `❚❚ ${fmtTime(sec)}${dur ? ' / ' + fmtTime(dur) : ''}`;
        }
      }

      const clauses = normalizeClauses(clip.clauses);
      let matched = null;
      for (const cl of clauses) {
        if (sec >= cl.startSec && sec < cl.endSec) {
          matched = cl;
          break;
        }
      }
      if (!matched && clauses.length && sec >= clauses[clauses.length - 1].startSec) {
        matched = clauses[clauses.length - 1];
      }
      const nextIdx = matched ? matched.index : null;
      text.querySelectorAll('.icls-clause.mk').forEach((n) => n.classList.remove('mk'));
      if (stepEl && nextIdx != null) {
        const targetClause = stepEl.querySelector(`.icls-clause[data-clause-idx="${cssEscape(String(nextIdx))}"]`);
        if (targetClause) targetClause.classList.add('mk');
      }

      ST.audioStep = stepId;
      ST.audioTime = sec;
      if (nextIdx !== lastClauseIdx || ST.active !== stepId) {
        lastClauseIdx = nextIdx;
        ST.activeClause = nextIdx;
        if (typeof stage.setActiveClause === 'function') stage.setActiveClause(nextIdx, matched, st, ST);
        if (typeof cfg.onClauseChange === 'function') cfg.onClauseChange({ step: st, clauseIndex: nextIdx, clause: matched, time: sec, ST });
        draw();
      }
    }

    function playStep(stepId) {
      const st = STEPS.find((s) => s.id === stepId);
      const clip = findAudioClip(st);
      if (!st || !clip) return false;
      const src = clip.src || clip.dataUri || clip.url || '';
      const player = ensureAudioEl();
      clearAudioHighlights();
      playingStepId = stepId;
      goTo(stepId);
      onScroll(true);
      if (src && player.src !== src) {
        player.src = src;
        player.currentTime = 0;
      }
      syncAudioTime(stepId, Number(player.currentTime) || 0);
      if (typeof player.play === 'function') {
        Promise.resolve(player.play()).catch(() => {});
      }
      const tickAudio = () => {
        if (playingStepId !== stepId || player.paused) return;
        syncAudioTime(stepId, Number(player.currentTime) || 0);
        audioRaf = requestAnimationFrame(tickAudio);
      };
      audioRaf = requestAnimationFrame(tickAudio);
      return true;
    }

    function pauseAudio() {
      if (audioEl && typeof audioEl.pause === 'function') audioEl.pause();
      cancelAnimationFrame(audioRaf);
    }

    function toggleStepAudio(stepId) {
      const player = ensureAudioEl();
      if (playingStepId === stepId && player && !player.paused) {
        pauseAudio();
        return;
      }
      playStep(stepId);
    }

    if (autoBtn) {
      autoBtn.onclick = () => {
        autoAdvance = !autoAdvance;
        autoBtn.setAttribute('aria-pressed', String(autoAdvance));
        autoBtn.textContent = autoAdvance ? 'Auto-advance: on' : 'Auto-advance: off';
      };
    }

    // ---------------- sliders under the figure (label | track | value), URL follows them ----------------
    const KNOBS = (cfg.knobs || []).map((k) => Object.assign({ step: 0.1 }, k));
    ctls.innerHTML = KNOBS.map((k) => `<div class="ctl"${k.color ? ` style="--kc:${escAttr(cssColorOf(k.color))}"` : ''}><span class="clab">${k.tex ? K(k.color ? tc(k.color, k.tex) : k.tex) : (k.label || k.id)}</span>`
      + `<input id="ctl-${k.id}" type="range" min="${k.min}" max="${k.max}" step="${k.step}" value="${k.value}" aria-label="${k.aria || k.id}"><output for="ctl-${k.id}"></output></div>`).join('');
    const inpOf = (k) => ctls.querySelector(`#ctl-${cssEscape(k.id)}`);
    const setKnob = (k, v) => {
      const inp = inpOf(k);
      inp.value = v;
      v = +inp.value;
      ST.knobs[k.id] = v;
      inp.nextElementSibling.textContent = v.toFixed(k.digits != null ? k.digits : Math.max(1, decimals(k.step)));
      inp.style.setProperty('--fill', ((v - k.min) / (k.max - k.min) * 100) + '%');
      if (cfg.onKnob) cfg.onKnob(k.id, v, ST);
    };
    let urlT = 0;
    const urlKeep = () => {
      if (STILL || CHECK || typeof history === 'undefined' || !history.replaceState) return;
      clearTimeout(urlT);
      urlT = setTimeout(() => {
        const u = new URL(location.href);
        KNOBS.forEach((k) => {
          const v = ST.knobs[k.id];
          const snap = +(Math.round(v / 0.1) * 0.1).toFixed(Math.max(1, decimals(k.step)));
          if (Math.abs(v - k.value) < 1e-9) u.searchParams.delete(k.id);
          else u.searchParams.set(k.id, String(snap));
        });
        try { history.replaceState(history.state, '', u); } catch (e) { /* file:// or sandboxed */ }
      }, 120);
    };
    let liveRaf = 0;
    KNOBS.forEach((k) => {
      const q = parseFloat(Q.get(k.id));
      setKnob(k, Number.isFinite(q) ? clamp(q, k.min, k.max) : k.value);
      inpOf(k).addEventListener('input', () => {
        setKnob(k, inpOf(k).value);
        urlKeep();
        if (!liveRaf) liveRaf = requestAnimationFrame(() => { liveRaf = 0; refreshLive(); });
      });
    });
    function resetKnobs() {
      KNOBS.forEach((k) => setKnob(k, k.value));
      if (cfg.onReset) cfg.onReset(ST);
      urlKeep();
      refreshLive();
    }

    // ---------------- Back, a dot per move, Next ----------------
    const bs = bar.querySelectorAll('.sb');
    const ds = [...bar.querySelectorAll('.sdot')];
    const firstOf = (m) => (STEPS.find((s) => s.fig === m) || STEPS.find((s) => s.fig > m) || STEPS[STEPS.length - 1]).id;
    const goMove = (m) => { m = clamp(m, 1, MOVES); goTo(firstOf(m)); onScroll(true); };
    const asking = () => { const st = STEPS.find((q) => q.id === active); return !!(st && st.hold && !revealed.has(st.id)); };
    bs[0].onclick = () => goMove(ST.step - 1);
    bs[1].onclick = () => (asking() ? reveal(active) : goMove(ST.step + 1));
    ds.forEach((d, q) => { d.onclick = () => goMove(q + 1); });
    const setBar = (m) => {
      bs[0].disabled = m === 1;
      bs[1].disabled = m === MOVES && !asking();
      ds.forEach((d, q) => {
        d.classList.toggle('on', q + 1 < m);
        d.classList.toggle('now', q + 1 === m);
        d.setAttribute('aria-current', q + 1 === m ? 'step' : 'false');
      });
    };

    // ---------------- the reading line (45% down) alone sets the active step ----------------
    let active = null, goId = null, goY = 0;
    function onScroll(force) {
      const line = innerHeight * 0.45;
      let id = STEPS[0].id;
      text.querySelectorAll('.st').forEach((el) => { if (el.getBoundingClientRect().top < line) id = el.dataset.id; });
      if (goId) { if (Math.abs(scrollY - goY) < 2) id = goId; else goId = null; }
      if (id !== active || force) {
        active = id;
        const at = STEPS.findIndex((w) => w.id === id);
        STEPS.forEach((q, k) => { if (q.hold && k < at) reveal(q.id); });
        apply();
      }
      if (!chipPop.hidden && activeChipAnchor) positionChipPopover(activeChipAnchor);
    }
    function apply() {
      const id = active;
      const at = Math.max(0, STEPS.findIndex((s) => s.id === id));
      const st = STEPS[at];
      text.querySelectorAll('.st').forEach((el) => el.classList.toggle('now', el.dataset.id === id));
      ST.active = st.id;
      ST.at = at;
      ST.paused = !!(st.hold && !revealed.has(st.id));
      ST.formula = !FORMULA_AT || at >= STEPS.findIndex((s) => s.id === FORMULA_AT);
      if (ST.step !== st.fig) {
        ST.step = st.fig;
        ST.u = STILL ? 1 : 0;
        animate();
      } else {
        draw();
      }
      setBar(ST.step);
      if (cfg.onStep) cfg.onStep(st, ST);
    }
    let raf = 0, last = 0;
    function animate() {
      cancelAnimationFrame(raf);
      last = 0;
      const dur = Math.max(0.05, cfg.animDur ? +cfg.animDur(ST.step) || 0.9 : 0.9);
      const tick = (ts) => {
        const dt = last ? (ts - last) / 1000 : 0;
        last = ts;
        ST.u = Math.min(1, ST.u + dt / dur);
        draw();
        if (ST.u < 1) raf = requestAnimationFrame(tick);
      };
      if (ST.u >= 1) draw();
      else raf = requestAnimationFrame(tick);
    }
    function goTo(id) {
      const el = text.querySelector(`.st[data-id="${cssEscape(id)}"]`);
      if (!el) return false;
      window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - innerHeight * 0.45 + 12), behavior: 'auto' });
      goId = id;
      goY = scrollY;
      return true;
    }

    // ---------------- palette toggle API ----------------
    function setPalette(palSpec) {
      PAL = resolvePal(palSpec);
      ST.pal = PAL;
      ST.dark = Boolean(PAL.dark || PAL.id === 'night');
      applyCssTokens();
      if (palBtn) palBtn.textContent = ST.dark ? 'Rose paper' : 'Night paper';
      if (typeof stage.setPalette === 'function') stage.setPalette(ST.dark ? 'night' : 'rose', PAL, ST);
      if (typeof cfg.onPaletteChange === 'function') cfg.onPaletteChange(ST.dark ? 'night' : 'rose', PAL, ST);
      refreshLive();
      return PAL;
    }
    if (palBtn) {
      palBtn.onclick = () => setPalette(ST.dark ? 'rose' : 'night');
    }

    // ---------------- mobile Expand figure full-screen sheet (M8 fix) ----------------
    let isExpanded = false;
    let stagePlaceholder = null;
    let savedBodyOverflow = '';

    function centerExpandedOnAnchor() {
      if (!isExpanded || !expandViewport || !stageEl) return;
      const w = stageEl.clientWidth || expandWrap.clientWidth || 840;
      const hPx = stageEl.clientHeight || Math.round(w * 9 / 16);
      const vw = expandViewport.clientWidth || 390;
      const vh = expandViewport.clientHeight || 700;
      const box = typeof stage.getActiveAnchorBox === 'function' ? stage.getActiveAnchorBox(ST) : null;
      if (box && Number.isFinite(box.x) && Number.isFinite(box.y)) {
        const cx = ((box.x + (box.w || 0) * 0.5) / 1920) * w;
        const cy = ((box.y + (box.h || 0) * 0.5) / 1080) * hPx;
        expandViewport.scrollLeft = Math.max(0, Math.min(Math.max(0, expandViewport.scrollWidth - vw), Math.round(cx - vw * 0.5)));
        expandViewport.scrollTop = Math.max(0, Math.min(Math.max(0, expandViewport.scrollHeight - vh), Math.round(cy - vh * 0.5)));
      } else {
        expandViewport.scrollLeft = Math.max(0, Math.round((expandViewport.scrollWidth - vw) * 0.5));
        expandViewport.scrollTop = Math.max(0, Math.round((expandViewport.scrollHeight - vh) * 0.5));
      }
    }

    function openExpand() {
      if (isExpanded) return;
      isExpanded = true;
      closeChip();
      stagePlaceholder = doc.createElement('div');
      stagePlaceholder.className = 'icls-stage-placeholder';
      stagePlaceholder.textContent = 'Figure expanded';
      plateEl.replaceChild(stagePlaceholder, stageEl);
      expandWrap.appendChild(stageEl);
      savedBodyOverflow = doc.body.style.overflow || '';
      doc.body.style.overflow = 'hidden';
      expandSheet.hidden = false;
      expandSheet.classList.add('open');
      if (typeof stage.resize === 'function') stage.resize(stageEl, ST);
      draw();
      if (typeof window !== 'undefined' && typeof Event === 'function') window.dispatchEvent(new Event('resize'));
      requestAnimationFrame(() => {
        if (typeof stage.resize === 'function') stage.resize(stageEl, ST);
        centerExpandedOnAnchor();
      });
      if (expandClose && typeof expandClose.focus === 'function') expandClose.focus({ preventScroll: true });
    }

    function closeExpand() {
      if (!isExpanded) return;
      isExpanded = false;
      expandSheet.classList.remove('open');
      expandSheet.hidden = true;
      if (stagePlaceholder && stagePlaceholder.parentNode === plateEl) {
        plateEl.replaceChild(stageEl, stagePlaceholder);
      } else {
        plateEl.appendChild(stageEl);
      }
      stagePlaceholder = null;
      doc.body.style.overflow = savedBodyOverflow;
      place();
      if (typeof stage.resize === 'function') stage.resize(stageEl, ST);
      draw();
      if (typeof window !== 'undefined' && typeof Event === 'function') window.dispatchEvent(new Event('resize'));
      if (expandBtn && typeof expandBtn.focus === 'function') expandBtn.focus({ preventScroll: true });
    }

    if (expandBtn) expandBtn.onclick = openExpand;
    if (expandClose) expandClose.onclick = closeExpand;
    doc.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      if (isExpanded) {
        ev.preventDefault();
        closeExpand();
      } else if (!chipPop.hidden) {
        closeChip();
      }
    });

    // ---------------- the split (class kit N6) ----------------
    const FIG = 520, SIDE = 300, GAP = 20;
    const SPLIT_KEY = 'vizos-split:' + (typeof location !== 'undefined' ? location.pathname : ''), SPLIT_FIG = 300, SPLIT_SIDE = 240, SPLIT_STEP = 0.05;
    const SPLIT_OFF = STILL || CHECK;
    const parseSplit = (v) => (v === 'fig' || v === 'text' ? v : v && +v > 0 && +v < 1 ? +v : null);
    let SPLIT = null;
    try { SPLIT = SPLIT_OFF ? null : parseSplit(localStorage.getItem(SPLIT_KEY)); } catch (e) { /* storage blocked */ }
    if (Q.get('split')) SPLIT = parseSplit(Q.get('split'));
    const splitKeep = () => {
      if (SPLIT_OFF) return;
      try {
        if (SPLIT == null) localStorage.removeItem(SPLIT_KEY);
        else localStorage.setItem(SPLIT_KEY, String(SPLIT));
      } catch (e) { /* not kept */ }
    };
    const sideOf = (W) => Math.max(SIDE, Math.ceil(W * 0.3));
    const splitOf = (W, fw) => (fw < SPLIT_FIG ? 'text' : W - fw - GAP < SPLIT_SIDE ? 'fig' : +(fw / W).toFixed(4));
    const split = doc.createElement('div');
    split.className = 'fsplit';
    split.innerHTML = '<span class="fgrip"></span>';
    Object.entries({
      role: 'separator',
      tabindex: '0',
      'aria-orientation': 'vertical',
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-label': 'Split between figure and text',
      title: 'Drag to resize; double-click to reset',
    }).forEach(([k, v]) => split.setAttribute(k, v));
    fb.appendChild(split);
    let FW = null;
    function place() {
      const chrome = (ctls.offsetHeight ? ctls.offsetHeight + 14 : 0) + bar.offsetHeight + 8;
      if (chrome > 8) {
        doc.documentElement.style.setProperty('--chrome-h', Math.round(chrome) + 'px');
        root.style.setProperty('--chrome-h', Math.round(chrome) + 'px');
      }
      const W = fb.clientWidth, side = sideOf(W), beside = W - side - GAP >= FIG;
      fb.classList.toggle('beside', beside);
      const Sv = beside ? SPLIT : null, def = W - side - GAP;
      const fw = typeof Sv === 'number' ? Math.max(SPLIT_FIG, Math.min(W - GAP - SPLIT_SIDE, Math.round(W * Sv))) : Sv === 'fig' ? W : def;
      fb.classList.toggle('split', Sv != null);
      fb.classList.toggle('cover-fig', Sv === 'fig');
      fb.classList.toggle('cover-text', Sv === 'text');
      fb.querySelector('.ffig').inert = Sv === 'text';
      text.inert = Sv === 'fig';
      FW = beside ? (typeof Sv === 'number' ? fw : def) : null;
      fb.style.setProperty('--fig', (beside ? (Sv === 'fig' ? def : fw) : W) + 'px');
      split.style.left = (Sv === 'text' ? 0 : Sv === 'fig' ? W - GAP : fw) + 'px';
      const v = Sv === 'text' ? 0 : Sv === 'fig' ? 100 : Math.round((FW || def) / Math.max(1, W) * 100);
      fb.classList.toggle('unpin', beside && fgCol.offsetHeight > innerHeight - 48);
      split.setAttribute('aria-valuenow', v);
      split.setAttribute('aria-valuetext', Sv === 'text' ? 'text covers the figure' : Sv === 'fig' ? 'figure covers the text' : `figure ${v}%`);
    }
    const resplit = (v) => { if (v === SPLIT) return; SPLIT = v; place(); onScroll(true); };
    const splitDone = () => { splitKeep(); doc.dispatchEvent(new CustomEvent('vizos-split')); };
    const fwNow = () => { const W = fb.clientWidth; return SPLIT === 'text' ? SPLIT_FIG - 1 : SPLIT === 'fig' ? W - GAP - SPLIT_SIDE + 1 : FW || W - sideOf(W) - GAP; };
    let dragOn = false, dragX = 0, dragRaf = 0;
    const follow = () => { dragRaf = 0; if (dragOn) { const r = fb.getBoundingClientRect(); resplit(splitOf(r.width, dragX - r.left - GAP / 2)); } };
    split.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      if (split.setPointerCapture) { try { split.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic pointer */ } }
      dragOn = true;
      dragX = ev.clientX;
      split.classList.add('on');
      doc.documentElement.classList.add('splitting');
    });
    split.addEventListener('pointermove', (ev) => {
      if (!dragOn) return;
      dragX = ev.clientX;
      if (!dragRaf) dragRaf = requestAnimationFrame(follow);
    });
    const up = () => {
      if (!dragOn) return;
      if (dragRaf) { cancelAnimationFrame(dragRaf); follow(); }
      dragOn = false;
      dragRaf = 0;
      split.classList.remove('on');
      doc.documentElement.classList.remove('splitting');
      splitDone();
    };
    split.addEventListener('pointerup', up);
    split.addEventListener('pointercancel', up);
    split.addEventListener('lostpointercapture', up);
    split.addEventListener('dblclick', () => { resplit(null); splitDone(); });
    split.addEventListener('keydown', (ev) => {
      const W = fb.clientWidth, k = ev.key;
      let v;
      if (k === 'ArrowLeft' || k === 'ArrowRight') v = splitOf(W, fwNow() + (k === 'ArrowLeft' ? -1 : 1) * Math.max(1, Math.round(W * SPLIT_STEP)));
      else if (k === 'Home') v = 'text';
      else if (k === 'End') v = 'fig';
      else if (k === 'Enter') v = null;
      else return;
      ev.preventDefault();
      ev.stopPropagation();
      resplit(v);
      splitDone();
      split.focus({ preventScroll: true });
    });

    // ---------------- boot ----------------
    buildText();
    place();
    addEventListener('scroll', () => onScroll(), { passive: true });
    addEventListener('resize', () => { place(); onScroll(true); if (!chipPop.hidden && activeChipAnchor) positionChipPopover(activeChipAnchor); });
    const fonts = (stage.fonts || ["600 40px 'Shantell Sans'", "900 40px 'Big Shoulders Display'", "700 40px 'Space Mono'", "600 18px 'JetBrains Mono'", "430 19px 'Inter Read'"]);
    const ready = Promise.all(fonts.map((f) => (doc.fonts && doc.fonts.load ? doc.fonts.load(f).catch(() => null) : null)))
      .then(() => (doc.fonts ? doc.fonts.ready : null))
      .then(() => (stage.ready ? stage.ready : null))
      .then(() => {
        if (stage.fontsIn) stage.fontsIn();
        place();
        if (Q.get('at')) goTo(Q.get('at'));
        onScroll(true);
        ST.u = 1;
        draw();
        return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))));
      });

    const api = {
      version: VERSION,
      ST,
      STEPS,
      SCENES,
      revealed,
      warnings,
      ready,
      helpers: h,
      goTo,
      reveal,
      refresh: refreshLive,
      rebuild: () => { buildText(); onScroll(true); },
      place,
      goMove,
      resetKnobs,
      setKnob: (id, v) => { const k = KNOBS.find((q) => q.id === id); if (!k) return false; setKnob(k, v); refreshLive(); return true; },
      show: (id) => {
        if (!goTo(id)) return Promise.resolve(false);
        onScroll(true);
        cancelAnimationFrame(raf);
        ST.u = 1;
        draw();
        return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))));
      },
      setPalette,
      get pal() { return ST.dark ? 'night' : 'rose'; },
      openExpand,
      closeExpand,
      get expanded() { return isExpanded; },
      playStep,
      pauseAudio,
      syncAudioTime,
      get autoAdvance() { return autoAdvance; },
      set autoAdvance(v) {
        autoAdvance = Boolean(v);
        if (autoBtn) {
          autoBtn.setAttribute('aria-pressed', String(autoAdvance));
          autoBtn.textContent = autoAdvance ? 'Auto-advance: on' : 'Auto-advance: off';
        }
      },
      closeChip,
      ensureCrayonFilter,
      get split() { return SPLIT; },
      set split(v) { resplit(parseSplit(v)); },
      get active() { return active; },
    };

    if (cfg.expose !== false) {
      const L = window.__lesson || (window.__lesson = {});
      Object.defineProperties(L, Object.getOwnPropertyDescriptors({
        class: api,
        ST,
        STEPS,
        goTo,
        revealed,
        show: api.show,
        warnings,
        get split() { return SPLIT; },
        get active() { return active; },
      }));
      if (!window.__ink) window.__ink = {};
      try {
        Object.defineProperty(window.__ink, 'ready', { value: ready, configurable: true, writable: true, enumerable: true });
      } catch (e) { /* frozen __ink keeps its own ready */ }
    }
    return api;
  }

  window.InkClassShell = { mount, mixHex, ensureCrayonFilter, version: VERSION };
})();
