// Inkpress class shell (V4 Set 7, locked): the Class reading mode of a lesson, shared by every class page.
// Pair with engine/class-shell.css. One call builds the page:
//
//   const shell = InkClassShell.mount({
//     root: '#lesson',                       // element or selector; built into, or a <main> is made
//     pal: Ink.tokens.palettes.rose,         // cream paper + inks (never bright white)
//     colors: { cz, ce, cs, cp, ... },       // keyed symbol colours: written as --cz ... and used by the .z .e .s .p spans
//     cover: { kick, title, lead, legend: [['cz', 'z', 'raw scores'], ...] },
//     scenes: [{ kick, title, notes?, steps: [
//       { id, fig, say(c, h) },                        // a teacher line; fig = which figure move it shows (1..moves)
//       { id, fig, hold?, think: { q(c, h), a(c, h) } },  // a think stop; hold = the figure waits on its answer
//       { id, fig, knobs: true, say(c, h) },            // the "Try it" line: points at the sliders + one reset link
//     ] }],
//     notes: { lead, moves: [[label, tex]], rows: [[symTex, meaning, now(c, h)]] },  // optional: appends "Keep this"
//     next: '<b>Next lesson →</b> ...',
//     knobs: [{ id, label, min, max, step, value, color }], onKnob(id, v), resetLabel,
//     calc: () => c,                         // the live numbers every say / think line is built from
//     stage: { mount(el), draw(ST), fontsIn(), fonts: [...] },  // the figure: ST = { step, u, paused, formula, active, ... }
//     formulaStep: 'formula',                // the figure keeps its formula hidden until this step (Set 7 Decision #6)
//     animDur: (fig) => seconds,             // the move-in animation per figure move (default 0.9 s)
//   });
//
// h (the helpers every say / think gets): K(tex, display), M(tex, {cap, sm}), card([{cap, tex}]), terms([[tex, meaning]]),
// sp(cls, text), tc(colorKey, tex), mask(id, value) ('?' until think stop id is answered), revealed(id), vec(a, fmt).
// URL: ?at=<step id>  ?<knob id>=v  ?still=1 (no animation, no kept split; for capture)  ?check  ?split=0.3..0.8|fig|text  ?reveal=<id,id>
(function () {
  'use strict';
  const VERSION = '1.0.0';
  const hex = (h) => { const s = String(h || '#000').replace('#', ''); const n = parseInt(s.length === 3 ? s.replace(/./g, '$&$&') : s.slice(0, 6), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mixHex = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const call = (v, ...a) => (typeof v === 'function' ? v(...a) : v == null ? '' : String(v));
  const decimals = (step) => { const s = String(step); const i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; };

  function mount(cfg) {
    cfg = cfg || {};
    const doc = document, Q = new URLSearchParams(location.search);
    const STILL = Q.get('still') === '1';
    const CHECK = /[?&]check\b/.test(location.search);
    const fallbackPal = (window.Ink && Ink.tokens && Ink.tokens.palettes && Ink.tokens.palettes.rose) || { paper: '#F4ECDD', paper2: '#EADFCB', ink: '#2B1A4F', c1: '#EE4C8B', c2: '#6A4BA8', c3: '#D4276F', c4: '#4E3A9E' };
    const PAL = Object.assign({}, fallbackPal, cfg.pal || {});
    const warnings = [];

    // ---------------- tokens: one cream theme; every symbol keeps one colour in the text, the maths and the figure ----------------
    const COL = Object.assign({ cz: PAL.c1, ce: PAL.c2, cs: mixHex(PAL.c3, PAL.c4, 0.55), cp: PAL.c3 }, cfg.colors || {});
    const R0 = doc.documentElement.style;
    doc.documentElement.classList.add('icls-page');
    if (STILL) doc.documentElement.classList.add('icls-still');   // capture: no fades caught half-way
    ['paper', 'paper2', 'ink', 'c1', 'c2', 'c3', 'c4'].forEach((k) => PAL[k] && R0.setProperty('--' + k, PAL[k]));
    Object.entries(COL).forEach(([k, v]) => R0.setProperty('--' + k, v));
    R0.setProperty('--soft', mixHex(PAL.ink, PAL.paper, 0.32)); R0.setProperty('--accent', PAL.c1);
    R0.setProperty('--card', mixHex(PAL.paper, PAL.paper2, 0.6)); R0.setProperty('--line', mixHex(PAL.paper, PAL.ink, 0.16));
    R0.setProperty('--c1s', PAL.c1 + '55'); R0.setProperty('--c1t', PAL.c1 + '2a'); R0.setProperty('--c3t', mixHex(PAL.paper, PAL.c3, 0.07));

    // ---------------- helpers for the lines ----------------
    const revealed = new Set((Q.get('reveal') || '').split(',').filter(Boolean));
    const K = (t, disp) => (window.katex ? katex.renderToString(String(t), { throwOnError: false, strict: false, displayMode: !!disp, trust: false }) : String(t));
    const tc = (c, t) => `\\textcolor{${COL[c] || PAL[c] || c}}{${t}}`;
    const h = {
      K, tc, mixHex,
      M: (tex, o) => `<div class="mb${o && o.sm ? ' sm' : ''}">${o && o.cap ? `<span class="cap">${o.cap}</span>` : ''}${K(tex, true)}</div>`,
      card: (parts) => `<div class="mb">${parts.map((p) => `${p.cap ? `<span class="cap">${p.cap}</span>` : ''}${K(p.tex, true)}`).join('')}</div>`,
      terms: (rows) => `<dl class="terms">${rows.map(([t, m]) => `<dt>${K(t)}</dt><dd>${m}</dd>`).join('')}</dl>`,
      AL: (rows, gap) => `\\begin{aligned}${rows.join(` \\\\[${gap || 10}pt] `)}\\end{aligned}`,
      sp: (cls, t) => `<span class="${cls}">${t}</span>`,
      vec: (a, f) => `[${a.map(f || String).join(', ')}]`,
      revealed: (id) => revealed.has(id),
      mask: (id, v) => (revealed.has(id) ? v : '?'),
    };
    const calc = () => (cfg.calc ? cfg.calc() : {});

    // ---------------- the lesson: scenes of steps ----------------
    const SCENES = (cfg.scenes || []).map((sc) => Object.assign({}, sc, { steps: (sc.steps || []).slice() }));
    if (cfg.notes) SCENES.push({ kick: 'Notes', title: 'Keep this', notes: true, steps: [{ id: 'notes', fig: cfg.notes.fig, say: (c) => notesHTML(c) }] });
    const STEPS = [];
    SCENES.forEach((sc) => sc.steps.forEach((st) => STEPS.push(st)));
    if (!STEPS.length) throw new Error('InkClassShell.mount: no steps');
    const MOVES = cfg.moves || Math.max(1, ...STEPS.map((s) => s.fig || 1));
    STEPS.forEach((s, i) => { if (!s.id) s.id = 'step-' + (i + 1); if (!s.fig) s.fig = i ? STEPS[i - 1].fig : 1; });
    const FORMULA_AT = cfg.formulaStep !== undefined ? cfg.formulaStep : (STEPS.some((s) => s.id === 'formula') ? 'formula' : null);
    function notesHTML(c) {
      const n = cfg.notes;
      return `<div class="say">${call(n.lead, c, h)}</div>`
        + (n.moves && n.moves.length ? `<div class="moves">${n.moves.map(([b, tex]) => `<div><b>${b}</b>${K(tex)}</div>`).join('')}</div>` : '')
        + (n.rows && n.rows.length ? (() => { const now = n.rows.some((r) => r[2] != null);
          return `<table><thead><tr><th>Symbol</th><th>Meaning</th>${now ? '<th class="r">Now</th>' : ''}</tr></thead><tbody>`
            + n.rows.map(([a, b, v]) => `<tr><td class="sym">${K(a)}</td><td>${b}</td>${now ? `<td class="now">${call(v, c, h)}</td>` : ''}</tr>`).join('') + '</tbody></table>'; })() : '');
    }

    // ---------------- DOM ----------------
    let root = typeof cfg.root === 'string' ? doc.querySelector(cfg.root) : cfg.root;
    if (!root) { root = doc.createElement('main'); root.id = 'lesson'; doc.body.appendChild(root); }
    root.classList.add('icls');
    const cv = cfg.cover || {};
    root.innerHTML = (cv.title ? `<div class="cover">${cv.kick ? `<div class="kick">${cv.kick}</div>` : ''}<h1>${cv.title}</h1>${cv.lead ? `<p>${cv.lead}</p>` : ''}`
      + (cv.legend ? `<div class="legend">${cv.legend.map(([c, s, n]) => `<span style="--c:var(--${c})"><i></i><b style="color:var(--${c})">${s}</b>&nbsp;${n}</span>`).join('')}</div>` : '') + '</div>' : '')
      + `<div class="fb"><div class="ffig"><div class="fg"><div class="plate"><div class="stagebox" id="${cfg.stageId || 'stage'}"></div></div>`
      + '<div class="controls"></div>'
      + `<div class="stage"><button type="button" class="sb back" aria-label="Back">‹</button><span class="dots">${Array.from({ length: MOVES }, (_, i) => `<button type="button" class="sdot" aria-label="move ${i + 1}"></button>`).join('')}</span><button type="button" class="sb next" aria-label="Next">›</button></div>`
      + '</div></div><div class="fside"></div></div>';
    const fb = root.querySelector('.fb'), text = root.querySelector('.fside'), stageEl = root.querySelector('.stagebox');
    const ctls = root.querySelector('.controls'), bar = root.querySelector('.stage'), fgCol = root.querySelector('.fg');

    // ---------------- the figure's state ----------------
    const ST = { step: 1, u: 1, paused: false, formula: !FORMULA_AT, active: null, still: STILL, revealed, mask: h.mask, knobs: {} };
    const stage = cfg.stage || {};
    if (stage.mount) stage.mount(stageEl, ST);
    const draw = () => { if (stage.draw) stage.draw(ST); };

    // ---------------- reading column ----------------
    const stepBody = (st, c) => st.think
      ? `<span class="tag">Think</span><p class="say">${call(st.think.q, c, h)}</p><button type="button" class="tb" data-show="${st.id}">Show answer</button><div class="ta">${call(st.think.a, c, h)}</div>`
      : `<div class="say">${call(st.say, c, h)}</div>${st.knobs && KNOBS.length ? `<button type="button" class="rs" data-reset="1">${cfg.resetLabel || 'put the sliders back'}</button>` : ''}`;
    // locked: fractions stack (\frac), never an inline slash between numbers in the prose
    const SLASH = /(?:\d|[a-z]\b)\s*\/\s*(?:\d|[a-z]\b)/i;
    function checkSlash() {
      text.querySelectorAll('.say, .ta').forEach((el) => {
        const t = [...el.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.classList && n.classList.contains('katex') ? '' : n.textContent)).join(' ');
        if (SLASH.test(t)) { const msg = 'class-shell: inline slash fraction in prose — stack it with \\frac: ' + t.trim().slice(0, 60); if (!warnings.includes(msg)) { warnings.push(msg); console.warn(msg); } }
      });
    }
    function buildText() {
      const c = calc();
      text.innerHTML = SCENES.map((sc) => `<section class="scene${sc.notes ? ' notes' : ''}"><h2>${sc.kick || ''}<b>${sc.title || ''}</b></h2>`
        + sc.steps.map((st) => `<div class="st${st.think ? ' think' : ''}${revealed.has(st.id) ? ' open' : ''}" data-id="${st.id}">${stepBody(st, c)}</div>`).join('') + '</section>').join('')
        + (cfg.next ? `<div class="nextl">${call(cfg.next, c, h)}</div>` : '');
      text.querySelectorAll('[data-show]').forEach((b) => { b.onclick = () => reveal(b.dataset.show); });
      text.querySelectorAll('[data-reset]').forEach((b) => { b.onclick = resetKnobs; });
      checkSlash();
    }
    function reveal(id) {
      if (revealed.has(id)) return; revealed.add(id);
      const el = text.querySelector(`.st[data-id="${CSS.escape(id)}"]`); if (el) el.classList.add('open');
      refreshLive(); apply();
    }
    // a slider moves (or a think stop opens): every line that holds a number follows; the sliders themselves stay put
    function refreshLive() {
      const c = calc();
      text.querySelectorAll('.st').forEach((el) => {
        const st = STEPS.find((s) => s.id === el.dataset.id);
        if (!st || st.knobs) return;
        if (st.think) { el.querySelector('.say').innerHTML = call(st.think.q, c, h); el.querySelector('.ta').innerHTML = call(st.think.a, c, h); return; }
        if (st.id === 'notes' && cfg.notes) { el.innerHTML = stepBody(st, c); return; }
        el.querySelector('.say').innerHTML = call(st.say, c, h);
      });
      if (cfg.next) { const n = text.querySelector('.nextl'); if (n) n.innerHTML = call(cfg.next, c, h); }
      checkSlash();
      draw();
    }

    // ---------------- sliders under the figure (label | track | value), URL follows them (0.1-snapped) ----------------
    const KNOBS = (cfg.knobs || []).map((k) => Object.assign({ step: 0.1 }, k));
    ctls.innerHTML = KNOBS.map((k) => `<div class="ctl"${k.color ? ` style="--kc:${COL[k.color] || PAL[k.color] || k.color}"` : ''}><span class="clab">${k.tex ? K(k.color ? tc(k.color, k.tex) : k.tex) : (k.label || k.id)}</span>`
      + `<input id="ctl-${k.id}" type="range" min="${k.min}" max="${k.max}" step="${k.step}" value="${k.value}" aria-label="${k.aria || k.id}"><output for="ctl-${k.id}"></output></div>`).join('');
    const inpOf = (k) => ctls.querySelector(`#ctl-${CSS.escape(k.id)}`);
    const setKnob = (k, v) => {
      const inp = inpOf(k); inp.value = v; v = +inp.value; ST.knobs[k.id] = v;
      inp.nextElementSibling.textContent = v.toFixed(k.digits != null ? k.digits : Math.max(1, decimals(k.step)));
      inp.style.setProperty('--fill', ((v - k.min) / (k.max - k.min) * 100) + '%');
      if (cfg.onKnob) cfg.onKnob(k.id, v, ST);
    };
    let urlT = 0;
    const urlKeep = () => { if (STILL || CHECK || !history.replaceState) return; clearTimeout(urlT); urlT = setTimeout(() => {
      const u = new URL(location.href);
      KNOBS.forEach((k) => { const v = ST.knobs[k.id], snap = +(Math.round(v / 0.1) * 0.1).toFixed(Math.max(1, decimals(k.step))); if (Math.abs(v - k.value) < 1e-9) u.searchParams.delete(k.id); else u.searchParams.set(k.id, String(snap)); });
      try { history.replaceState(history.state, '', u); } catch (e) { /* file:// or sandboxed: not kept */ }
    }, 120); };
    let liveRaf = 0;
    KNOBS.forEach((k) => {
      const q = parseFloat(Q.get(k.id)); setKnob(k, Number.isFinite(q) ? clamp(q, k.min, k.max) : k.value);
      inpOf(k).addEventListener('input', () => { setKnob(k, inpOf(k).value); urlKeep(); if (!liveRaf) liveRaf = requestAnimationFrame(() => { liveRaf = 0; refreshLive(); }); });
    });
    function resetKnobs() { KNOBS.forEach((k) => setKnob(k, k.value)); if (cfg.onReset) cfg.onReset(ST); urlKeep(); refreshLive(); }

    // ---------------- Back, a dot per move, Next: each goes to the first step of that move, and the text scrolls there ----------------
    const bs = bar.querySelectorAll('.sb'), ds = [...bar.querySelectorAll('.sdot')];
    const firstOf = (m) => (STEPS.find((s) => s.fig === m) || STEPS.find((s) => s.fig > m) || STEPS[STEPS.length - 1]).id;
    const goMove = (m) => { m = clamp(m, 1, MOVES); goTo(firstOf(m)); onScroll(true); };
    const asking = () => { const st = STEPS.find((q) => q.id === active); return !!(st && st.hold && !revealed.has(st.id)); };
    bs[0].onclick = () => goMove(ST.step - 1);
    bs[1].onclick = () => (asking() ? reveal(active) : goMove(ST.step + 1));   // Next answers a waiting think stop first
    ds.forEach((d, q) => { d.onclick = () => goMove(q + 1); });
    const setBar = (m) => {
      bs[0].disabled = m === 1; bs[1].disabled = m === MOVES && !asking();
      ds.forEach((d, q) => { d.classList.toggle('on', q + 1 < m); d.classList.toggle('now', q + 1 === m); d.setAttribute('aria-current', q + 1 === m ? 'step' : 'false'); });
    };

    // ---------------- the reading line (45% down) alone sets the active step; no hover ever moves the figure ----------------
    let active = null, goId = null, goY = 0;
    function onScroll(force) {
      const line = innerHeight * 0.45;
      let id = STEPS[0].id;
      text.querySelectorAll('.st').forEach((el) => { if (el.getBoundingClientRect().top < line) id = el.dataset.id; });
      // a step the page cannot scroll onto the line (the first under the cover, the last at the end) stays the one asked for
      // until the reader scrolls away from where Back / Next / a dot / ?at= put the page
      if (goId) { if (Math.abs(scrollY - goY) < 2) id = goId; else goId = null; }
      if (id !== active || force) {
        active = id; const at = STEPS.findIndex((w) => w.id === id);
        STEPS.forEach((q, k) => { if (q.hold && k < at) reveal(q.id); });   // scrolled past a think stop: its answer shows
        apply();
      }
    }
    function apply() {
      const id = active, at = Math.max(0, STEPS.findIndex((s) => s.id === id)), st = STEPS[at];
      text.querySelectorAll('.st').forEach((el) => el.classList.toggle('now', el.dataset.id === id));
      ST.active = st.id; ST.at = at;
      ST.paused = !!(st.hold && !revealed.has(st.id));
      ST.formula = !FORMULA_AT || at >= STEPS.findIndex((s) => s.id === FORMULA_AT);
      if (ST.step !== st.fig) { ST.step = st.fig; ST.u = STILL ? 1 : 0; animate(); } else draw();
      setBar(ST.step);
      if (cfg.onStep) cfg.onStep(st, ST);
    }
    let raf = 0, last = 0;
    function animate() {
      cancelAnimationFrame(raf); last = 0;
      const dur = Math.max(0.05, cfg.animDur ? +cfg.animDur(ST.step) || 0.9 : 0.9);
      const tick = (ts) => { const dt = last ? (ts - last) / 1000 : 0; last = ts; ST.u = Math.min(1, ST.u + dt / dur); draw(); if (ST.u < 1) raf = requestAnimationFrame(tick); };
      if (ST.u >= 1) draw(); else raf = requestAnimationFrame(tick);
    }
    function goTo(id) {
      const el = text.querySelector(`.st[data-id="${CSS.escape(id)}"]`); if (!el) return false;
      window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - innerHeight * 0.45 + 12), behavior: 'auto' });
      goId = id; goY = scrollY;
      return true;
    }

    // ---------------- the split (class kit N6): drag, ←/→ 5%, Home/End cover, dblclick/Enter back to 70 / 30, kept per page ----------------
    const FIG = 520, SIDE = 300, GAP = 20;
    const SPLIT_KEY = 'vizos-split:' + location.pathname, SPLIT_FIG = 300, SPLIT_SIDE = 240, SPLIT_STEP = 0.05;
    const SPLIT_OFF = CHECK || STILL;   // a capture neither reads nor writes a kept split
    const parseSplit = (v) => (v === 'fig' || v === 'text' ? v : v && +v > 0 && +v < 1 ? +v : null);
    let SPLIT = null;   // null: 70 / 30; a number: the figure's share; 'fig' or 'text': that side covers the other
    try { SPLIT = SPLIT_OFF ? null : parseSplit(localStorage.getItem(SPLIT_KEY)); } catch (e) { /* storage blocked */ }
    if (Q.get('split')) SPLIT = parseSplit(Q.get('split'));
    const splitKeep = () => { if (SPLIT_OFF) return; try { if (SPLIT == null) localStorage.removeItem(SPLIT_KEY); else localStorage.setItem(SPLIT_KEY, String(SPLIT)); } catch (e) { /* not kept */ } };
    const sideOf = (W) => Math.max(SIDE, Math.ceil(W * 0.3));
    const splitOf = (W, fw) => (fw < SPLIT_FIG ? 'text' : W - fw - GAP < SPLIT_SIDE ? 'fig' : +(fw / W).toFixed(4));
    const split = doc.createElement('div');
    split.className = 'fsplit'; split.innerHTML = '<span class="fgrip"></span>';
    Object.entries({ role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': 'Split between figure and text', title: 'Drag to resize; double-click to reset' }).forEach(([k, v]) => split.setAttribute(k, v));
    fb.appendChild(split);
    let FW = null;
    function place() {
      // the sliders + bar height, so the figure column (figure + sliders + bar) scales with the viewport height together
      const chrome = (ctls.offsetHeight ? ctls.offsetHeight + 14 : 0) + bar.offsetHeight + 8;
      if (chrome > 8) R0.setProperty('--chrome-h', Math.round(chrome) + 'px');
      const W = fb.clientWidth, side = sideOf(W), beside = W - side - GAP >= FIG;
      fb.classList.toggle('beside', beside);
      const Sv = beside ? SPLIT : null, def = W - side - GAP;
      const fw = typeof Sv === 'number' ? Math.max(SPLIT_FIG, Math.min(W - GAP - SPLIT_SIDE, Math.round(W * Sv))) : Sv === 'fig' ? W : def;
      fb.classList.toggle('split', Sv != null); fb.classList.toggle('cover-fig', Sv === 'fig'); fb.classList.toggle('cover-text', Sv === 'text');
      fb.querySelector('.ffig').inert = Sv === 'text'; text.inert = Sv === 'fig';
      FW = beside ? (typeof Sv === 'number' ? fw : def) : null;
      fb.style.setProperty('--fig', (beside ? (Sv === 'fig' ? def : fw) : W) + 'px');
      split.style.left = (Sv === 'text' ? 0 : Sv === 'fig' ? W - GAP : fw) + 'px';
      const v = Sv === 'text' ? 0 : Sv === 'fig' ? 100 : Math.round((FW || def) / W * 100);
      fb.classList.toggle('unpin', beside && fgCol.offsetHeight > innerHeight - 48);
      split.setAttribute('aria-valuenow', v); split.setAttribute('aria-valuetext', Sv === 'text' ? 'text covers the figure' : Sv === 'fig' ? 'figure covers the text' : `figure ${v}%`);
    }
    const resplit = (v) => { if (v === SPLIT) return; SPLIT = v; place(); onScroll(true); };
    const splitDone = () => { splitKeep(); doc.dispatchEvent(new CustomEvent('vizos-split')); };
    const fwNow = () => { const W = fb.clientWidth; return SPLIT === 'text' ? SPLIT_FIG - 1 : SPLIT === 'fig' ? W - GAP - SPLIT_SIDE + 1 : FW || W - sideOf(W) - GAP; };
    let dragOn = false, dragX = 0, dragRaf = 0;
    const follow = () => { dragRaf = 0; if (dragOn) { const r = fb.getBoundingClientRect(); resplit(splitOf(r.width, dragX - r.left - GAP / 2)); } };
    split.addEventListener('pointerdown', (ev) => { if (ev.button !== 0) return; ev.preventDefault(); split.setPointerCapture(ev.pointerId); dragOn = true; dragX = ev.clientX; split.classList.add('on'); doc.documentElement.classList.add('splitting'); });
    split.addEventListener('pointermove', (ev) => { if (!dragOn) return; dragX = ev.clientX; if (!dragRaf) dragRaf = requestAnimationFrame(follow); });
    // a move still waiting for its frame is laid out now, so letting go keeps where the pointer was
    const up = () => { if (!dragOn) return; if (dragRaf) { cancelAnimationFrame(dragRaf); follow(); } dragOn = false; dragRaf = 0; split.classList.remove('on'); doc.documentElement.classList.remove('splitting'); splitDone(); };
    split.addEventListener('pointerup', up); split.addEventListener('pointercancel', up); split.addEventListener('lostpointercapture', up);
    split.addEventListener('dblclick', () => { resplit(null); splitDone(); });
    split.addEventListener('keydown', (ev) => {
      const W = fb.clientWidth, k = ev.key; let v;
      if (k === 'ArrowLeft' || k === 'ArrowRight') v = splitOf(W, fwNow() + (k === 'ArrowLeft' ? -1 : 1) * Math.max(1, Math.round(W * SPLIT_STEP)));
      else if (k === 'Home') v = 'text'; else if (k === 'End') v = 'fig'; else if (k === 'Enter') v = null; else return;
      ev.preventDefault(); ev.stopPropagation(); resplit(v); splitDone(); split.focus({ preventScroll: true });
    });

    // ---------------- boot ----------------
    buildText(); place();
    addEventListener('scroll', () => onScroll(), { passive: true });
    addEventListener('resize', () => { place(); onScroll(true); });
    const fonts = (stage.fonts || ["600 40px 'Shantell Sans'", "900 40px 'Big Shoulders Display'", "700 40px 'Space Mono'", "430 19px 'Inter Read'"]);
    const ready = Promise.all(fonts.map((f) => (doc.fonts && doc.fonts.load ? doc.fonts.load(f).catch(() => null) : null)))
      .then(() => (doc.fonts ? doc.fonts.ready : null))
      .then(() => (stage.ready ? stage.ready : null))
      .then(() => {
        if (stage.fontsIn) stage.fontsIn();
        place();
        if (Q.get('at')) goTo(Q.get('at'));
        onScroll(true); ST.u = 1; draw();
        return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))));
      });
    const api = {
      version: VERSION, ST, STEPS, SCENES, revealed, warnings, ready, helpers: h,
      goTo, reveal, refresh: refreshLive, rebuild: () => { buildText(); onScroll(true); }, place, goMove, resetKnobs,
      setKnob: (id, v) => { const k = KNOBS.find((q) => q.id === id); if (!k) return false; setKnob(k, v); refreshLive(); return true; },
      // capture helper: go to a step, settle the figure (no move-in), and wait two frames
      show: (id) => { if (!goTo(id)) return Promise.resolve(false); onScroll(true); cancelAnimationFrame(raf); ST.u = 1; draw(); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))); },
      get split() { return SPLIT; }, set split(v) { resplit(parseSplit(v)); },
      get active() { return active; },
    };
    if (cfg.expose !== false) {
      // keep getters live (Object.assign would freeze them at their current value)
      const L = window.__lesson || (window.__lesson = {});
      Object.defineProperties(L, Object.getOwnPropertyDescriptors({ class: api, ST, STEPS, goTo, revealed, show: api.show, warnings, get split() { return SPLIT; }, get active() { return active; } }));
      if (!window.__ink) window.__ink = {};
      try { Object.defineProperty(window.__ink, 'ready', { value: ready, configurable: true, writable: true, enumerable: true }); } catch (e) { /* a frozen __ink keeps its own ready */ }
    }
    return api;
  }

  window.InkClassShell = { mount, mixHex, version: VERSION };
})();
