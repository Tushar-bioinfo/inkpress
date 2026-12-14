// Multi-viewport headless Chrome audit + 4 proof contact sheets (< 15s, parallel CDP, zero npm deps).
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, tempDir, dropTemp } from './chrome.mjs';
import { assertSafeTree, assertSafeWritePath } from './safe.mjs';
import { KIT, needLecture, parseLectureSource, resolveTheme, logRun } from './source.mjs';
import { buildPreviewHtml } from './build.mjs';

const LINT_SRC = readFileSync(join(KIT, 'kernel', 'svg-lint.js'), 'utf8');
const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* Zero-dep contact sheet tiler running inside warm Chrome (mirrors plugin-fable film.mjs tiles()). */
async function renderTiles(pg, items, outPng, title, o = {}) {
  if (!items.length) return null;
  const cols = Math.min(o.cols || 4, items.length);
  const tw = o.tw || 460;
  const gap = 14;
  const W = cols * tw + (cols + 1) * gap;
  const th = o.th || Math.round(tw * 9 / 16);
  const html = `<!doctype html><meta charset="utf-8"><title>sheet</title><style>
    html,body{margin:0;background:#16131c;color:#f3efe8;font:18px/1.3 system-ui,"DejaVu Sans",sans-serif}
    body{width:${W}px}
    h1{font-size:18px;font-weight:700;margin:0;padding:${gap}px ${gap}px 2px;opacity:.88;letter-spacing:.02em}
    .g{display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:${gap}px;padding:${gap}px}
    .card{background:#211d2a;border:1px solid rgba(255,255,255,.08);padding:8px}
    img{width:100%;height:${th}px;object-fit:contain;background:#0e0c13;display:block}
    .h{display:flex;justify-content:space-between;gap:8px;font-size:15px;font-weight:700;margin-top:6px}
    .ok{color:#8fe3a0}.bad{color:#ff8f8f}.warn{color:#ffd479}
    .w{font-size:13px;color:#d6d0c8;opacity:.85;margin-top:2px}
  </style><h1>${escH(title)}</h1><div class="g">${items.map((it) => `<div class="card"><img src="${pathToFileURL(it.png).href}"><div class="h"><span>${escH(it.head)}</span><span class="${it.tag === 'FAIL' ? 'bad' : it.tag === 'WARN' ? 'warn' : 'ok'}">${escH(it.tag || 'OK')}</span></div>${it.note ? `<div class="w">${escH(it.note)}</div>` : ''}</div>`).join('')}</div>
  <script>Promise.all([...document.images].map((i) => i.decode().catch(() => 0))).then(() => { document.title = 'READY'; });</script>`;
  const d = tempDir('fable_lec_sheet-');
  const hf = join(d, 'sheet.html');
  writeFileSync(hf, html);
  try {
    await pg.size(W, 300);
    await pg.goto(pathToFileURL(hf).href);
    const H = await pg.eval('Math.ceil(document.body.getBoundingClientRect().bottom) + 8');
    await pg.size(W, H);
    const buf = await pg.shotClip({ x: 0, y: 0, width: W, height: H, scale: 1 });
    assertSafeWritePath(outPng);
    const tmp = `${outPng}.tmp-${process.pid}`;
    writeFileSync(tmp, buf);
    renameSync(tmp, outPng);
    return { path: outPng, w: W, h: H, tiles: items.length };
  } finally {
    await pg.size(1440, 900).catch(() => {});
    dropTemp(d);
  }
}

const INIT_AUDIT_JS = `
  window.__AUDIT = { errors: [], consoleErrors: [] };
  window.__TEX_REC__ = {};
  window.addEventListener('error', function (e) {
    window.__AUDIT.errors.push(String(e.message || (e.error && e.error.message) || 'error'));
  });
  window.addEventListener('unhandledrejection', function (e) {
    window.__AUDIT.errors.push(String(e.reason || 'unhandledrejection'));
  });
  var origErr = console.error;
  console.error = function () {
    window.__AUDIT.consoleErrors.push(Array.prototype.slice.call(arguments).map(String).join(' '));
    return origErr.apply(console, arguments);
  };
  var origRender = null;
  Object.defineProperty(window, 'katex', {
    configurable: true,
    get: function () { return this.__katexObj; },
    set: function (val) {
      if (val && typeof val.renderToString === 'function' && !val.__wrapped) {
        origRender = val.renderToString.bind(val);
        val.renderToString = function (tex, opts) {
          var effOpts = Object.assign({ output: 'html' }, opts || {});
          var html = origRender(tex, effOpts);
          if (!(window.Booster && window.Booster._inTex)) {
            var key = 'K:' + (effOpts.displayMode ? 'D:' : 'I:') + tex;
            window.__TEX_REC__[key] = html;
          }
          return html;
        };
        val.__wrapped = true;
      }
      this.__katexObj = val;
    }
  });
`;

async function openAuditedPage(pg, url, vw, vh) {
  const netReqs = [];
  const netFails = [];
  const runtimeErrs = [];
  const consoleErrs = [];

  await pg.blockNetwork(['http://*', 'https://*']);
  const offReq = pg.on('Network.requestWillBeSent', (p) => {
    const u = p && p.request ? p.request.url : '';
    if (/^https?:/i.test(u)) netReqs.push(u);
  });
  const offFail = pg.on('Network.loadingFailed', (p) => {
    if (p && p.blockedReason) return;
    netFails.push(p ? (p.errorText || 'loadingFailed') : 'loadingFailed');
  });
  const offEx = pg.on('Runtime.exceptionThrown', (p) => {
    const d = p && p.exceptionDetails;
    runtimeErrs.push((d && ((d.exception && d.exception.description) || d.text)) || 'exception');
  });
  const offCon = pg.on('Runtime.consoleAPICalled', (p) => {
    if (p && p.type === 'error') {
      consoleErrs.push((p.args || []).map((a) => a.value || a.description || '').join(' '));
    }
  });

  await pg.size(vw, vh);
  await pg.openUrl(url, { initScript: INIT_AUDIT_JS });
  await new Promise((r) => setTimeout(r, 120));

  return {
    netReqs, netFails, runtimeErrs, consoleErrs,
    detach() { offReq(); offFail(); offEx(); offCon(); }
  };
}

function addRule(bucket, sev, rule, msg, fix, extra = {}) {
  bucket.push({ sev, rule, msg, fix, ...extra });
}

/* Worker 1: 1440x900 desktop full DOM + spreads + SVG lint + hit targets + knobs/3D/hover + 1920x1080 */
async function runDesktopWorker(b, previewUrl, theme, tileDir, opts) {
  const pg = await b.page();
  const net = await openAuditedPage(pg, previewUrl, 1440, 900);
  const fails = [];
  const warns = [];
  const deskTiles = [];
  const frameTiles = [];
  const interTiles = [];

  const snap = async (arr, name, head, tag, note) => {
    if (opts.skipSheets) return;
    const jpg = join(tileDir, `${name}.jpg`);
    writeFileSync(jpg, await pg.shotViewport('jpeg', 88));
    arr.push({ png: jpg, head, tag, note });
  };

  try {
    // 1. Integrity, theme lock, centering, overflow, HTML contrast, broken links
    const domAudit = await pg.eval(`(() => {
      var audit = window.__AUDIT || { errors: [], consoleErrors: [] };
      var resources = performance.getEntriesByType('resource').map((r) => r.name);
      var extRes = resources.filter((u) => !/^(file|data|blob):/i.test(u));
      var extDom = [];
      document.querySelectorAll('link[href],script[src],img[src],source[src]').forEach((el) => {
        var u = el.getAttribute('href') || el.getAttribute('src') || '';
        if (/^(https?:)?\\/\\//i.test(u)) extDom.push(u);
      });
      var katexErrs = document.querySelectorAll('.katex-error, .tex-fallback, .katex [style*="#cc0000"], .katex [style*="rgb(204, 0, 0)"]').length;
      var bodyText = document.body.innerText || '';
      var unresolved = bodyText.match(/@[A-Z][A-Z0-9_]*@/g) || [];
      // Detect unrendered LaTeX macros/delimiters in visible prose (skipping code/pre/katex/input/data-no-math)
      var rawTexHits = [];
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      var tn;
      while ((tn = w.nextNode())) {
        var p = tn.parentElement;
        if (!p || p.closest('script,style,code,pre,textarea,input,svg,.katex,[data-no-math]')) continue;
        var s = tn.nodeValue || '';
        if (/\\\\(?:dfrac|frac|sqrt|sum|sym|s\\{|yc|yhc|yh|norm)/.test(s) || /(?:^|\\s)(?:\\$\\$[^$]+\\$\\$|\\$[^$\\n]*[\\\\_^][^$\\n]*\\$)(?:\\s|[.,;!?]|$)/.test(s)) {
          rawTexHits.push(s.trim().slice(0, 60));
        }
      }

      var de = document.documentElement;
      var switchEls = document.querySelectorAll('.switch-strip, [data-set-paper], [data-set-eq]').length;
      var eqBump = getComputedStyle(de).getPropertyValue('--eq-bump').trim();
      var activeTheme = de.dataset.theme || '';
      var quizInputs = [];
      document.querySelectorAll('.bk-fig button, .bk-fig input, .bk-fig select, .bk-fig textarea').forEach((el) => {
        if (!el.closest('.bk-cam-bar')) quizInputs.push(el.tagName);
      });
      var liveFilters = document.querySelectorAll('feTurbulence, feDisplacementMap').length;

      // Duplicate IDs inside/across <svg>
      var svgIds = {}, dupSvgIds = [];
      document.querySelectorAll('svg [id], svg[id]').forEach((el) => {
        var id = el.getAttribute('id');
        if (svgIds[id]) dupSvgIds.push(id);
        svgIds[id] = 1;
      });

      var sw = de.scrollWidth, iw = window.innerWidth;
      var hOverflow = Math.max(0, sw - iw, (document.body ? document.body.scrollWidth : 0) - iw, (document.querySelector('.mono') ? document.querySelector('.mono').scrollWidth : 0) - iw);

      // Clipped text & equation overflow
      var eqOverflows = [], clipped = [];
      document.querySelectorAll('.katex-display').forEach((el) => {
        if (el.scrollWidth > el.clientWidth + 2) eqOverflows.push(el.textContent.slice(0, 40));
      });
      document.querySelectorAll('.masthead h1, .sec-title h2, .bk-step p, .pm p, .bk-table').forEach((el) => {
        var cs = getComputedStyle(el);
        if (cs.overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 2) clipped.push(el.textContent.slice(0, 40));
      });

      // Symmetrical centering at 1440
      var mid = iw / 2, maxDelta = 0, skewItems = [];
      ['.mono > p', '.masthead', '.bk-instrument', '.bk-spread-body'].forEach((sel) => {
        var el = document.querySelector(sel);
        if (!el) return;
        var r = el.getBoundingClientRect();
        if (r.width <= 0) return;
        var d = Math.abs((r.left + r.right) / 2 - mid);
        if (d > maxDelta) maxDelta = d;
        if (d > 3) skewItems.push({ sel, delta: Math.round(d * 100) / 100 });
      });

      // HTML text contrast & pink text ban
      function parseRgb(c) {
        var m = String(c || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
        if (!m) return null;
        return { r: +m[1], g: +m[2], b: +m[3], a: m[4] != null ? +m[4] : 1 };
      }
      function lum(rgb) {
        return [rgb.r, rgb.g, rgb.b].reduce((acc, v, idx) => {
          v /= 255;
          var lin = v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
          return acc + lin * [0.2126, 0.7152, 0.0722][idx];
        }, 0);
      }
      function cr(fg, bg) {
        var l1 = lum(fg), l2 = lum(bg);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      }
      var paperRgb = parseRgb(getComputedStyle(document.body).backgroundColor) || { r: 239, g: 228, b: 204, a: 1 };
      var lowHtmlContrast = [];
      var cw = document.createTreeWalker(document.querySelector('.mono') || document.body, NodeFilter.SHOW_TEXT);
      var ctn;
      while ((ctn = cw.nextNode())) {
        var txtVal = (ctn.nodeValue || '').trim();
        if (!txtVal) continue;
        var el = ctn.parentElement;
        if (!el || el.closest('script,style,svg,.katex,.bk-card')) continue;
        var cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || (el.offsetParent === null && cs.position !== 'fixed')) continue;
        var fg = parseRgb(cs.color);
        if (!fg || fg.a === 0) continue;
        if (Math.abs(fg.r - 255) <= 2 && Math.abs(fg.g - 79) <= 2 && Math.abs(fg.b - 139) <= 2) {
          lowHtmlContrast.push({ reason: 'pinkText', text: txtVal.slice(0, 40) });
          continue;
        }
        var bg = paperRgb;
        for (var anc = el; anc && anc !== document.documentElement; anc = anc.parentElement) {
          var acs = getComputedStyle(anc);
          var abg = parseRgb(acs.backgroundColor);
          if (abg && abg.a >= 0.5) { bg = abg; break; }
        }
        var ratio = cr(fg, bg);
        var sz = parseFloat(cs.fontSize) || 16;
        var thr = sz >= 24 ? 3.0 : 4.5;
        if (ratio < thr) lowHtmlContrast.push({ reason: 'wcag', ratio: Math.round(ratio * 100) / 100, text: txtVal.slice(0, 40) });
      }

      // Broken symbols, figures, parts
      var reg = window.Booster ? window.Booster.symbols() : {};
      var figs = window.Booster ? window.Booster.figs : {};
      var brokenLinks = [];
      document.querySelectorAll('[data-sym]').forEach((el) => {
        var id = el.getAttribute('data-sym');
        if (!reg[id]) brokenLinks.push('sym:' + id);
      });
      document.querySelectorAll('[data-fig][data-part]').forEach((el) => {
        var fid = el.getAttribute('data-fig'), part = el.getAttribute('data-part');
        var fig = figs[fid];
        if (!fig || !fig.svg) { brokenLinks.push('fig:' + fid); return; }
        if (part) {
          var toks = part.trim().split(/\\s+/).filter(Boolean);
          var hit = false;
          fig.svg.querySelectorAll('[data-part]').forEach((n) => {
            var val = (n.getAttribute('data-part') || '').split(/\\s+/);
            if (toks.some((t) => val.indexOf(t) >= 0)) hit = true;
          });
          if (!hit) brokenLinks.push('part:' + fid + ':' + part);
        }
      });

      // Taste WARNs
      var underlineWarns = 0;
      document.querySelectorAll('p').forEach((p) => {
        if (p.querySelectorAll('.link-word').length > 2) underlineWarns++;
        p.querySelectorAll('.link-word .katex').forEach(() => { underlineWarns++; });
      });
      var tallSteps = 0;
      document.querySelectorAll('.bk-step').forEach((st) => {
        var words = (st.innerText || '').trim().split(/\\s+/).filter(Boolean).length;
        if (words > 180 || st.getBoundingClientRect().height > 1.25 * window.innerHeight) tallSteps++;
      });

      // Test link-word hover state
      var linkHoverBroken = [];
      document.querySelectorAll('.link-word[data-fig][data-part]').forEach((lw, idx) => {
        if (idx >= 6) return;
        lw.dispatchEvent(new PointerEvent('pointerenter', { bubbles: true }));
        var fig = figs[lw.getAttribute('data-fig')];
        var lit = fig && fig.svg && fig.svg.querySelector('[data-lit="true"]');
        if (!lit) linkHoverBroken.push(lw.getAttribute('data-fig') + ':' + lw.getAttribute('data-part'));
        lw.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }));
      });

      return {
        errors: audit.errors,
        consoleErrors: audit.consoleErrors,
        extRes, extDom, katexErrs, unresolved, rawTexHits,
        switchEls, eqBump, activeTheme, quizInputs, liveFilters, dupSvgIds,
        hOverflow, eqOverflows, clipped, maxDelta, skewItems,
        lowHtmlContrast, brokenLinks, linkHoverBroken,
        underlineWarns, tallSteps
      };
    })()`);

    for (const e of [...domAudit.errors, ...net.runtimeErrs]) addRule(fails, 'fail', 'pageError', e, 'fix JS exception on load');
    for (const e of [...domAudit.consoleErrors, ...net.consoleErrs]) addRule(fails, 'fail', 'consoleError', e, 'fix console.error on load');
    for (const u of [...new Set([...net.netReqs, ...domAudit.extRes, ...domAudit.extDom])]) {
      addRule(fails, 'fail', 'externalRequest', `external request blocked/detected: ${u}`, 'remove external URL; vendor locally');
    }
    for (const f of net.netFails) addRule(fails, 'fail', 'failedLoad', f, 'fix missing local asset');
    if (domAudit.katexErrs > 0) addRule(fails, 'fail', 'katexError', `${domAudit.katexErrs} .katex-error / .tex-fallback node(s)`, 'fix invalid LaTeX expression');
    if (domAudit.rawTexHits.length) addRule(fails, 'fail', 'rawTex', `unrendered TeX in text: ${domAudit.rawTexHits[0]}`, 'wrap in $...$ or data-tex');
    if (domAudit.unresolved.length) addRule(fails, 'fail', 'unresolvedKey', `unresolved placeholder ${domAudit.unresolved[0]}`, 'define key in Booster.boot({ numbers })');
    if (domAudit.switchEls > 0 || domAudit.activeTheme !== theme || domAudit.eqBump !== '4px') {
      addRule(fails, 'fail', 'themeLeak', `switchers=${domAudit.switchEls}, theme=${domAudit.activeTheme}/${theme}, eqBump=${domAudit.eqBump}`, 'remove review switchers and lock --eq-bump: 4px');
    }
    if (domAudit.quizInputs.length) addRule(fails, 'fail', 'quizInFigure', `quiz element(s) inside figure: ${domAudit.quizInputs.join(',')}`, 'remove button/input inside figure host');
    if (domAudit.liveFilters > 0) addRule(fails, 'fail', 'liveSvgFilter', `${domAudit.liveFilters} live SVG filter(s)`, 'keep draft: true in Booster.figure');
    if (domAudit.dupSvgIds.length) addRule(fails, 'fail', 'dupSvgId', `duplicate SVG id(s): ${domAudit.dupSvgIds.slice(0, 3).join(',')}`, 'use unique figure IDs');
    if (domAudit.hOverflow > 1) addRule(fails, 'fail', 'hOverflow', `1440px horizontal overflow ${domAudit.hOverflow}px`, 'widen track or clip overflowing element');
    if (domAudit.eqOverflows.length) addRule(fails, 'fail', 'eqOverflow', `equation overflow: ${domAudit.eqOverflows[0]}`, 'let fitMath() shrink or split equation');
    if (domAudit.clipped.length) addRule(fails, 'fail', 'clippedText', `clipped text: ${domAudit.clipped[0]}`, 'widen container or shorten label');
    if (domAudit.skewItems.length) addRule(fails, 'fail', 'centeringSkew', `1440px off-center (${domAudit.skewItems[0].sel}: ${domAudit.skewItems[0].delta}px)`, 'check symmetrical .mono grid tracks');
    if (domAudit.lowHtmlContrast.length) addRule(fails, 'fail', 'lowContrast', `HTML low contrast/pink text: ${domAudit.lowHtmlContrast[0].text}`, 'use --ink or --ink-body for text; never #FF4F8B pink');
    for (const bLink of [...domAudit.brokenLinks, ...domAudit.linkHoverBroken]) {
      addRule(fails, 'fail', 'brokenLink', `broken link ${bLink}`, 'ensure [data-sym], [data-fig], [data-part] match symbols/figures');
    }
    if (domAudit.underlineWarns > 0) addRule(warns, 'warn', 'underlineBudget', `${domAudit.underlineWarns} paragraph(s) exceed 2 .link-word triggers or wrap math`, 'keep <= 2 .link-word links per paragraph');
    if (domAudit.tallSteps > 0) addRule(warns, 'warn', 'tallStep', `${domAudit.tallSteps} tall .bk-step (> 180 words or > 1.25x vh)`, 'split long step into two steps');

    // Capture desktop top & middle/bottom tiles
    await pg.eval('window.scrollTo(0, 0)');
    await new Promise((r) => setTimeout(r, 40));
    await snap(deskTiles, 'd-top', '1440 Masthead & Lede', domAudit.hOverflow || domAudit.skewItems.length ? 'FAIL' : 'OK', `center Δ=${domAudit.maxDelta.toFixed(2)}px`);

    const docH = await pg.eval('document.documentElement.scrollHeight');
    if (docH > 1200) {
      await pg.eval(`window.scrollTo(0, ${Math.round(docH * 0.35)})`);
      await new Promise((r) => setTimeout(r, 40));
      await snap(deskTiles, 'd-mid', '1440 Section & Plates', 'OK', '');
      await pg.eval(`window.scrollTo(0, ${Math.max(0, docH - 900)})`);
      await new Promise((r) => setTimeout(r, 40));
      await snap(deskTiles, 'd-bot', '1440 Check-in & Colophon', 'OK', '');
    }

    // 2. Folio Spread Frames + Split/Mode checks + SVG Lint + Hit Targets
    await pg.eval(LINT_SRC);

    const frameInfos = await pg.eval(`(() => {
      var list = [];
      document.querySelectorAll('.bk-frame').forEach((fr, idx) => {
        var fid = fr.getAttribute('data-frame');
        var host = fr.querySelector('.bk-fig');
        list.push({ index: idx, frame: fid, figId: host ? host.getAttribute('data-fig-id') : null });
      });
      return list;
    })()`);

    // Activate spread step by step and collect frame tiles + SVG lint + hit target checks
    const lintedFigIds = new Set();
    const hitIssues = { tiny: [], small: [], minPx: Infinity, minName: '' };

    const checkHitTargetsAndLint = async (onlyFrameId) => {
      const res = await pg.eval(`((onlyFrameId) => {
        var figs = [];
        document.querySelectorAll('.bk-fig').forEach((host) => {
          var fr = host.closest('.bk-frame');
          var frId = fr ? fr.getAttribute('data-frame') : null;
          if (onlyFrameId === null && frId !== null) return;
          if (onlyFrameId !== null && frId !== onlyFrameId) return;
          var figId = host.getAttribute('data-fig-id');
          var svg = host.querySelector('svg');
          if (!svg) return;
          var lint = window.SvgLint.auditSvg(svg);

          // Hover coverage & crowded figure
          var primaryParts = 0, hoverParts = 0;
          svg.querySelectorAll('g.bk-still > g[data-part], g.bk-live > g[data-part]').forEach((g) => {
            primaryParts++;
            if (g.hasAttribute('data-hk') || g.querySelector('[data-hk]')) hoverParts++;
          });
          var textCount = svg.querySelectorAll('text, foreignObject').length;

          // Hit targets
          var vb = svg.viewBox.baseVal;
          var sr = svg.getBoundingClientRect();
          var pxPerUnit = vb && vb.width > 0 && sr.width > 0 ? sr.width / vb.width : 1;
          var hits = [];
          svg.querySelectorAll('[data-hk]').forEach((g) => {
            var box = null;
            for (var c = 0; c < g.children.length; c++) {
              if (g.children[c].classList && g.children[c].classList.contains('bk-hits')) { box = g.children[c]; break; }
            }
            var mEl = box || g;
            var r = mEl.getBoundingClientRect();
            var maxW = r.width, maxH = r.height;
            if (box) {
              box.querySelectorAll('.bk-hit').forEach((el) => {
                var er = el.getBoundingClientRect();
                var sw = parseFloat(el.getAttribute('stroke-width')) || 0;
                var ew = er.width, eh = er.height;
                if (el.tagName.toLowerCase() !== 'rect' && sw > 0) {
                  ew = Math.max(ew, sw * pxPerUnit);
                  eh = Math.max(eh, sw * pxPerUnit);
                }
                if (ew > maxW) maxW = ew;
                if (eh > maxH) maxH = eh;
              });
            }
            hits.push({ part: g.getAttribute('data-part'), min: Math.round(Math.min(maxW, maxH) * 10) / 10 });
          });

          figs.push({ figId, lint, primaryParts, hoverParts, textCount, hits });
        });
        return figs;
      })(${JSON.stringify(onlyFrameId)})`);

      for (const f of res) {
        if (lintedFigIds.has(f.figId)) continue;
        lintedFigIds.add(f.figId);
        for (const iss of f.lint.fails) {
          addRule(fails, 'fail', iss.rule, `${f.figId}: ${iss.text || iss.figure || iss.line || ''} (${iss.rule})`, 'nudge SVG label or element away from collision');
        }
        for (const iss of f.lint.warns) {
          addRule(warns, 'warn', iss.rule, `${f.figId}: ${iss.text || iss.ratio || ''} (${iss.rule})`, 'adjust spacing or plot aspect ratio');
        }
        if (f.primaryParts >= 2 && f.hoverParts / f.primaryParts < 0.6) {
          addRule(warns, 'warn', 'hoverCoverage', `${f.figId} hover coverage ${Math.round(100 * f.hoverParts / f.primaryParts)}% (< 60%)`, 'add { sym } or { tip } to primary S.part() marks');
        }
        if (f.textCount > 28) {
          addRule(warns, 'warn', 'crowdedFigure', `${f.figId} has ${f.textCount} text labels (> 28)`, 'split into sequential Folio frames');
        }
        for (const ht of f.hits) {
          if (ht.min < hitIssues.minPx) { hitIssues.minPx = ht.min; hitIssues.minName = `${f.figId}:${ht.part}`; }
          if (ht.min < 16) hitIssues.tiny.push({ fig: f.figId, part: ht.part, min: ht.min });
          else if (ht.min < 24) hitIssues.small.push({ fig: f.figId, part: ht.part, min: ht.min });
        }
      }
    };

    // Standalone (non-spread) figures first
    await checkHitTargetsAndLint(null);

    // Spread frames & modes
    for (const fi of frameInfos) {
      await pg.eval(`(() => {
        var steps = Array.prototype.slice.call(document.querySelectorAll('.bk-step'));
        var idx = steps.findIndex((s) => s.getAttribute('data-frame') === ${JSON.stringify(fi.frame)});
        if (idx >= 0) {
          var top = steps[idx].getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.44 + 8;
          window.scrollTo(0, top);
        }
        window.dispatchEvent(new Event('resize'));
      })()`);
      await new Promise((r) => setTimeout(r, 280));
      await checkHitTargetsAndLint(fi.frame);
      await snap(frameTiles, `fr-${fi.frame}`, `Frame ${fi.frame}`, 'OK', fi.figId || '');
    }

    // Spread modes (Split 25%, Figure full, Text full)
    const spreadCheck = await pg.eval(`(() => {
      var sp = document.querySelector('.bk-spread');
      if (!sp) return null;
      var rootSp = (window.__BOOT__ && Object.values(window.__BOOT__.spreads)[0]) || null;
      return { hasSpread: true, hasApi: !!rootSp };
    })()`);

    if (spreadCheck && spreadCheck.hasSpread) {
      const modes = [
        ['split25', () => `var s=document.querySelector('.bk-spread'); s.style.setProperty('--split','25%'); s.scrollIntoView({ block: 'start' }); window.Booster.fitMath();`],
        ['figure', () => `var s=document.querySelector('.bk-spread'); var b=s.querySelector('[data-set-mode="figure"]'); if(b) b.click(); s.scrollIntoView({ block: 'start' });`],
        ['text', () => `var s=document.querySelector('.bk-spread'); var b=s.querySelector('[data-set-mode="text"]'); if(b) b.click(); s.scrollIntoView({ block: 'start' });`]
      ];
      for (const [mName, script] of modes) {
        await pg.eval(script());
        await new Promise((r) => setTimeout(r, 260));
        const ov = await pg.eval(`(() => {
          var iw = window.innerWidth;
          var h = Math.max(0, document.documentElement.scrollWidth - iw, (document.body ? document.body.scrollWidth : 0) - iw, (document.querySelector('.mono') ? document.querySelector('.mono').scrollWidth : 0) - iw);
          var eq = [];
          document.querySelectorAll('.bk-spread .katex-display').forEach((el) => {
            if (el.offsetParent !== null && el.scrollWidth > el.clientWidth + 2) eq.push(el.textContent.slice(0, 30));
          });
          return { h, eq };
        })()`);
        if (ov.h > 1) addRule(fails, 'fail', 'hOverflow', `spread mode ${mName} overflow ${ov.h}px`, 'fix spread width in CSS');
        if (ov.eq.length) addRule(fails, 'fail', 'eqOverflow', `spread mode ${mName} equation overflow`, 'shorten or let fitMath shrink equation');
        await snap(frameTiles, `mode-${mName}`, `Spread ${mName}`, ov.h || ov.eq.length ? 'FAIL' : 'OK', '');
      }
      await pg.eval(`var b=document.querySelector('.bk-spread [data-set-mode="split"]'); if(b) b.click(); var s=document.querySelector('.bk-spread'); if(s) s.style.setProperty('--split','58%'); window.Booster.fitMath();`);
      await new Promise((r) => setTimeout(r, 80));
    }

    for (const t of hitIssues.tiny) {
      addRule(fails, 'fail', 'tinyHitTarget', `${t.fig}:${t.part} hit target ${t.min}px (< 16px)`, 'remove hitPad: false or enlarge shape');
    }
    for (const s of hitIssues.small) {
      addRule(warns, 'warn', 'smallHitTarget', `${s.fig}:${s.part} hit target ${s.min}px (< 24px)`, 'enlarge target or let padTinyHits pad it');
    }

    // 3. Sweep unique symbols & tips at home state to record __TEX_REC__ BEFORE knob sweeps
    await pg.eval(`(() => {
      if (!window.Booster || !window.Booster.tex) return;
      var B = window.Booster;
      function warmInline(s) {
        if (typeof s !== 'string' || s.indexOf('$') < 0) return;
        s.split(/\\$([^$]+)\\$/).forEach(function (t, i) { if (i % 2 && t.trim()) B.tex(t, false); });
      }
      var reg = B.symbols ? B.symbols() : {};
      Object.keys(reg).forEach(function (k) {
        var e = reg[k];
        if (!e) return;
        if (e.tex) B.tex(e.tex, false);
        warmInline(e.name);
        warmInline(e.role);
        warmInline(e.foot);
        var val = typeof e.value === 'function' ? e.value() : e.value;
        if (typeof val === 'string') warmInline(val);
        else if (val && typeof val === 'object') { warmInline(val.text); warmInline(val.chip); }
      });
      var seenTips = {};
      document.querySelectorAll('[data-tip]').forEach(function (n) {
        var tp = n.getAttribute('data-tip') || '';
        if (!tp || seenTips[tp]) return;
        seenTips[tp] = 1;
        warmInline(tp);
      });
    })()`);
    const staticTexCount = await pg.eval(`Object.keys(window.__TEX_REC__ || {}).length`);

    // 4. Interactive smoke: range sliders (warmup + 8 steps), presets, 3D orbit, 2 open hover cards
    const sliderRes = await pg.eval(`(() => {
      var sliders = Array.prototype.slice.call(document.querySelectorAll('input[type="range"]'));
      var bad = [], times = [];
      sliders.forEach((sl, sIdx) => {
        var min = parseFloat(sl.min || '0'), max = parseFloat(sl.max || '1'), orig = sl.value;
        // 2 warmup ticks so cold V8/DOM JIT does not skew median sync timing
        sl.value = String((min + max) / 2);
        sl.dispatchEvent(new Event('input', { bubbles: true }));
        sl.value = orig;
        sl.dispatchEvent(new Event('input', { bubbles: true }));
        for (var k = 0; k < 8; k++) {
          var v = min + (max - min) * (k / 7);
          sl.value = String(v);
          var t0 = performance.now();
          sl.dispatchEvent(new Event('input', { bubbles: true }));
          times.push(performance.now() - t0);
          document.querySelectorAll('.bk-wit-num, output, .bk-fig svg text').forEach((n) => {
            var txt = n.textContent || '';
            if (/\\bNaN\\b|\\bInfinity\\b|\\bundefined\\b/.test(txt)) bad.push('slider[' + sIdx + ']@' + v.toFixed(2) + ':' + txt);
          });
        }
        sl.value = orig;
        sl.dispatchEvent(new Event('input', { bubbles: true }));
      });
      times.sort((a, b) => a - b);
      var medianMs = times.length ? times[Math.floor(times.length / 2)] : 0;
      return { count: sliders.length, ticks: times.length, avgMs: medianMs, bad };
    })()`);

    if (sliderRes.bad.length) {
      addRule(fails, 'fail', 'interactiveError', `slider produced invalid value: ${sliderRes.bad[0]}`, 'guard edge values (like a=0 or division by 0) in transform()/live()');
    }
    if (sliderRes.avgMs >= 20) {
      addRule(fails, 'fail', 'interactiveError', `slider update avg ${sliderRes.avgMs.toFixed(1)}ms (>= 20ms)`, 'move static axes/marks from live() into draw()');
    }

    // Preset clicks + extreme captures
    const presetCount = await pg.eval(`document.querySelectorAll('.bk-pill[data-preset], .bk-stops .bk-pill').length`);
    if (presetCount > 0) {
      await pg.eval(`var el = document.querySelector('.bk-instrument') || document.querySelector('input[type="range"]'); if (el) el.scrollIntoView({ block: 'center' });`);
      await new Promise((r) => setTimeout(r, 80));
      await snap(interTiles, 'int-home', 'Instrument Home', 'OK', `avg ${sliderRes.avgMs.toFixed(2)}ms`);

      const clicked = await pg.eval(`(() => {
        var btns = Array.prototype.slice.call(document.querySelectorAll('.bk-pill[data-preset], .bk-stops .bk-pill')).filter((b) => !/reset/i.test(b.textContent) && !b.classList.contains('quiet'));
        var mid = btns[Math.min(1, btns.length - 1)], ext = btns[btns.length - 1];
        if (mid) { mid.click(); }
        return { hasMid: !!mid, midLabel: mid ? mid.textContent.trim() : '', hasExt: !!ext && ext !== mid, extLabel: ext ? ext.textContent.trim() : '' };
      })()`);
      if (clicked.hasMid) {
        await new Promise((r) => setTimeout(r, 60));
        await snap(interTiles, 'int-mid', `Preset: ${clicked.midLabel}`, 'OK', '');
      }
      if (clicked.hasExt) {
        await pg.eval(`var btns = Array.prototype.slice.call(document.querySelectorAll('.bk-pill[data-preset], .bk-stops .bk-pill')).filter((b) => !/reset/i.test(b.textContent) && !b.classList.contains('quiet')); var ext = btns[btns.length - 1]; if (ext) ext.click();`);
        await new Promise((r) => setTimeout(r, 60));
        await snap(interTiles, 'int-ext', `Preset: ${clicked.extLabel}`, 'OK', '');
      }
      await pg.eval(`var b = document.querySelector('.bk-pill[data-preset="match"], .bk-pill[data-preset="reset"], .bk-stops .bk-pill.quiet'); if (b) b.click();`);
    }

    // 3D orbit drag if any [data-cam3d="true"] figure exists
    const camFrame = await pg.eval(`(() => {
      var w = document.querySelector('.bk-fig[data-cam3d="true"]');
      if (!w) return null;
      var fr = w.closest('.bk-frame');
      if (fr) {
        var fid = fr.getAttribute('data-frame');
        var steps = Array.prototype.slice.call(document.querySelectorAll('.bk-step'));
        var idx = steps.findIndex((s) => s.getAttribute('data-frame') === fid);
        if (idx >= 0) {
          var top = steps[idx].getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.44 + 8;
          window.scrollTo(0, top);
        }
      } else {
        w.scrollIntoView({ block: 'center' });
      }
      return w.getAttribute('data-fig-id');
    })()`);

    if (camFrame) {
      await new Promise((r) => setTimeout(r, 220));
      const camInfo = await pg.eval(`((id) => {
        var w = document.querySelector('.bk-fig[data-fig-id="' + id + '"]');
        var svg = w.querySelector('svg');
        var r = svg.getBoundingClientRect();
        var cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
        var hitEl = document.elementFromPoint(cx, cy);
        var fig = window.Booster && window.Booster.figs[id];
        return { id: id, x: cx, y: cy, hitOk: !!(hitEl && w.contains(hitEl)), cam: fig && fig.cam ? fig.cam() : null };
      })(${JSON.stringify(camFrame)})`);
      await pg.drag(camInfo.x, camInfo.y, camInfo.x + 90, camInfo.y + 40, 6);
      await new Promise((r) => setTimeout(r, 100));
      const afterCam = await pg.eval(`window.Booster.figs[${JSON.stringify(camInfo.id)}].cam()`);
      if (!afterCam || (Math.abs(afterCam.yaw - camInfo.cam.yaw) < 3 && Math.abs(afterCam.pitch - camInfo.cam.pitch) < 3)) {
        addRule(fails, 'fail', 'interactiveError', `3D orbit drag on ${camInfo.id} did not change camera (hitOk=${camInfo.hitOk})`, 'verify cam3d drag handler in Booster.figure');
      }
      await snap(interTiles, 'int-3d', `3D Orbit (${camInfo.id})`, 'OK', `yaw ${afterCam ? afterCam.yaw.toFixed(0) : '?'}°`);
      await pg.eval(`var b = document.querySelector('.bk-fig[data-cam3d="true"] .bk-cam-bar .bk-pill.quiet'); if (b) b.click();`);
      await new Promise((r) => setTimeout(r, 90));
    }

    // Open 2 hover cards (1 [data-sym], 1 [data-hk]) to verify viewport containment & Escape close
    const hoverTargets = await pg.eval(`(() => {
      var s = document.querySelector('.bk-sym[data-sym]');
      var h = document.querySelector('.bk-fig svg [data-hk]');
      return { hasSym: !!s, hasHk: !!h };
    })()`);
    if (hoverTargets.hasSym) {
      const cardInfo = await pg.eval(`(() => {
        var s = document.querySelector('.bk-sym[data-sym]');
        s.scrollIntoView({ block: 'center' });
        window.Booster.card.show(s, true);
        var c = document.getElementById('bk-card');
        var r = c.getBoundingClientRect();
        return { hidden: c.hidden, side: c.dataset.side, inView: r.left >= 0 && r.right <= window.innerWidth + 1 && r.top >= 0 && r.bottom <= window.innerHeight + 1 };
      })()`);
      await new Promise((r) => setTimeout(r, 60));
      await snap(interTiles, 'int-card-sym', 'Hover Card (Symbol)', cardInfo.hidden || !cardInfo.inView ? 'WARN' : 'OK', cardInfo.side || '');
      await pg.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));`);
    }
    if (hoverTargets.hasHk) {
      const hkInfo = await pg.eval(`(() => {
        var h = null;
        document.querySelectorAll('.bk-fig').forEach((f) => {
          if (h) return;
          var fr = f.closest('.bk-frame');
          if (fr && !fr.classList.contains('is-on')) return;
          h = f.querySelector('svg [data-hk]');
        });
        if (!h) return null;
        h.scrollIntoView({ block: 'center' });
        window.Booster.card.show(h, true);
        var c = document.getElementById('bk-card');
        var r = c.getBoundingClientRect();
        return { hidden: c.hidden, inView: r.left >= 0 && r.right <= window.innerWidth + 1 };
      })()`);
      if (hkInfo) {
        await new Promise((r) => setTimeout(r, 60));
        await snap(interTiles, 'int-card-hk', 'Hover Card (Figure)', hkInfo.hidden || !hkInfo.inView ? 'WARN' : 'OK', '');
        await pg.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));`);
      }
    }

    // Check dynamic TeX & used KaTeX font faces
    const texInfo = await pg.eval(`(() => {
      var rec = window.__TEX_REC__ || {};
      var keys = Object.keys(rec);
      var usedFonts = [];
      if (document.fonts && document.fonts.forEach) {
        document.fonts.forEach((f) => {
          if (/^KaTeX_/i.test(f.family) && f.status === 'loaded') {
            usedFonts.push(f.family + ':' + f.style + ':' + f.weight);
          }
        });
      }
      return { totalTex: keys.length, texCache: rec, usedFonts: Array.from(new Set(usedFonts)) };
    })()`);

    const hasDynamicTex = texInfo.totalTex > staticTexCount;

    // 5. 1920x1080 check
    await pg.size(1920, 1080);
    await pg.eval(`window.dispatchEvent(new Event('resize')); new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));`);
    await new Promise((r) => setTimeout(r, 80));
    const wideRes = await pg.eval(`(() => {
      var de = document.documentElement, iw = window.innerWidth, mid = iw / 2;
      var hOverflow = Math.max(0, de.scrollWidth - iw, (document.body ? document.body.scrollWidth : 0) - iw, (document.querySelector('.mono') ? document.querySelector('.mono').scrollWidth : 0) - iw);
      var maxDelta = 0;
      ['.mono > p', '.masthead', '.bk-instrument', '.bk-spread-body'].forEach((sel) => {
        var el = document.querySelector(sel);
        if (!el) return;
        var r = el.getBoundingClientRect();
        if (r.width > 0) maxDelta = Math.max(maxDelta, Math.abs((r.left + r.right) / 2 - mid));
      });
      return { hOverflow, maxDelta: Math.round(maxDelta * 100) / 100 };
    })()`);
    if (wideRes.hOverflow > 1) addRule(fails, 'fail', 'hOverflow', `1920px overflow ${wideRes.hOverflow}px`, 'fix wide layout overflow');
    if (wideRes.maxDelta > 3) addRule(fails, 'fail', 'centeringSkew', `1920px off-center ${wideRes.maxDelta}px`, 'fix symmetrical .mono grid tracks');

    return {
      pg, fails, warns, deskTiles, frameTiles, interTiles,
      metrics: {
        centerDelta1440: Math.round(domAudit.maxDelta * 100) / 100,
        centerDelta1920: wideRes.maxDelta,
        minHitPx: Number.isFinite(hitIssues.minPx) ? hitIssues.minPx : null,
        minHitTarget: hitIssues.minName,
        sliderAvgMs: Math.round(sliderRes.avgMs * 100) / 100,
        figuresChecked: lintedFigIds.size
      },
      hasDynamicTex,
      texCache: texInfo.texCache,
      usedKatexFonts: texInfo.usedFonts
    };
  } finally {
    net.detach();
  }
}

/* Worker 2: 1024x768 + 768x1024 */
async function runLaptopTabletWorker(b, previewUrl, tileDir, opts) {
  const pg = await b.page();
  const net = await openAuditedPage(pg, previewUrl, 1024, 768);
  const fails = [], deskExtra = [], mobExtra = [];
  try {
    for (const [vw, vh, tag] of [[1024, 768, '1024'], [768, 1024, '768']]) {
      await pg.size(vw, vh);
      await pg.eval(`window.scrollTo(0, 0); window.dispatchEvent(new Event('resize'));`);
      await new Promise((r) => setTimeout(r, 90));
      const res = await pg.eval(`(() => {
        var de = document.documentElement, iw = window.innerWidth;
        var hOverflow = Math.max(0, de.scrollWidth - iw, (document.body ? document.body.scrollWidth : 0) - iw, (document.querySelector('.mono') ? document.querySelector('.mono').scrollWidth : 0) - iw);
        var eqOverflows = [];
        document.querySelectorAll('.katex-display').forEach((el) => {
          if (el.offsetParent !== null && el.scrollWidth > el.clientWidth + 2) eqOverflows.push(el.textContent.slice(0, 30));
        });
        return { hOverflow, eqOverflows };
      })()`);
      if (res.hOverflow > 1) addRule(fails, 'fail', 'hOverflow', `${vw}px overflow ${res.hOverflow}px`, `fix overflow at ${vw}px breakpoint`);
      if (res.eqOverflows.length) addRule(fails, 'fail', 'eqOverflow', `${vw}px equation overflow`, `shrink or wrap equation at ${vw}px`);
      if (!opts.skipSheets) {
        const jpg = join(tileDir, `vp-${tag}.jpg`);
        writeFileSync(jpg, await pg.shotViewport('jpeg', 88));
        (tag === '1024' ? deskExtra : mobExtra).push({ png: jpg, head: `${vw}×${vh}`, tag: res.hOverflow || res.eqOverflows.length ? 'FAIL' : 'OK', note: `ov=${res.hOverflow}px` });
      }
    }
    return { pg, fails, deskExtra, mobExtra };
  } finally {
    net.detach();
  }
}

/* Worker 3: 390x844 mobile */
async function runMobileWorker(b, previewUrl, tileDir, opts) {
  const pg = await b.page();
  const net = await openAuditedPage(pg, previewUrl, 390, 844);
  const fails = [], mobTiles = [];
  try {
    await pg.eval(`window.Booster && window.Booster.fitMath && window.Booster.fitMath();`);
    await new Promise((r) => setTimeout(r, 90));
    const res = await pg.eval(`(() => {
      var de = document.documentElement, iw = window.innerWidth;
      var hOverflow = Math.max(0, de.scrollWidth - iw, (document.body ? document.body.scrollWidth : 0) - iw, (document.querySelector('.mono') ? document.querySelector('.mono').scrollWidth : 0) - iw);
      var eqOverflows = [];
      document.querySelectorAll('.katex-display').forEach((el) => {
        if (el.offsetParent !== null && el.scrollWidth > el.clientWidth + 2) eqOverflows.push(el.textContent.slice(0, 30));
      });
      var bodyPx = parseFloat(getComputedStyle(document.body).fontSize) || 0;
      var docH = de.scrollHeight;
      return { hOverflow, eqOverflows, bodyPx, docH };
    })()`);
    if (res.hOverflow > 1) addRule(fails, 'fail', 'hOverflow', `390px mobile overflow ${res.hOverflow}px`, 'wrap wide tables/equations or check 390px CSS grid');
    if (res.eqOverflows.length) addRule(fails, 'fail', 'eqOverflow', `390px equation overflow: ${res.eqOverflows[0]}`, 'let fitMath() fit equation at 390px');
    if (!opts.skipSheets) {
      for (const [k, frac, label] of [['m-top', 0, '390 Top'], ['m-mid', 0.4, '390 Mid'], ['m-low', 0.8, '390 Lower']]) {
        await pg.eval(`window.scrollTo(0, ${Math.round(Math.max(0, res.docH - 844) * frac)})`);
        await new Promise((r) => setTimeout(r, 280));
        const jpg = join(tileDir, `${k}.jpg`);
        writeFileSync(jpg, await pg.shotViewport('jpeg', 88));
        mobTiles.push({ png: jpg, head: label, tag: res.hOverflow ? 'FAIL' : 'OK', note: `body ${res.bodyPx.toFixed(0)}px` });
      }
    }
    return { pg, fails, mobTiles };
  } finally {
    net.detach();
  }
}

export async function checkLecture(fp, o = {}) {
  const t0 = Date.now();
  needLecture(fp);
  assertSafeTree(fp.out);
  mkdirSync(fp.out, { recursive: true });

  const raw = readFileSync(fp.file, 'utf8');
  const parsed = parseLectureSource(raw, fp.file);
  const theme = resolveTheme(o.theme, parsed.brief.theme);

  // Build ephemeral preview bundle (keeps raw defects intact for adversarial audit)
  const previewHtml = buildPreviewHtml(fp, { theme, parsed });
  assertSafeWritePath(fp.preview);
  writeFileSync(fp.preview, previewHtml, 'utf8');
  const previewUrl = pathToFileURL(fp.preview).href;

  const only = o.only ? new Set(String(o.only).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)) : null;
  const runDesktop = !only || only.has('v1440') || only.has('v1920') || only.has('desktop') || only.has('frames') || only.has('interactive');
  const runLaptop = !only || only.has('v1024') || only.has('v768');
  const runMobile = !only || only.has('v390') || only.has('mobile');
  const maxWorkers = Math.max(1, Math.min(3, o.workers || 3));

  const tileDir = tempDir('fable_lec_tiles-');
  const needBrowsers = maxWorkers === 1 ? 1 : [runDesktop, runLaptop, runMobile].filter(Boolean).length || 1;
  const browsers = await Promise.all(Array.from({ length: Math.min(maxWorkers, needBrowsers) }, () => launch()));

  let deskOut = { fails: [], warns: [], deskTiles: [], frameTiles: [], interTiles: [], metrics: {}, hasDynamicTex: false, texCache: {}, usedKatexFonts: [], pg: null };
  let lapOut = { fails: [], deskExtra: [], mobExtra: [], pg: null };
  let mobOut = { fails: [], mobTiles: [], pg: null };

  try {
    const tasks = [];
    if (maxWorkers === 1) {
      if (runDesktop) deskOut = await runDesktopWorker(browsers[0], previewUrl, theme, tileDir, o);
      if (runLaptop) lapOut = await runLaptopTabletWorker(browsers[0], previewUrl, tileDir, o);
      if (runMobile) mobOut = await runMobileWorker(browsers[0], previewUrl, tileDir, o);
    } else {
      let bi = 0;
      if (runDesktop) { const b = browsers[bi++ % browsers.length]; tasks.push(runDesktopWorker(b, previewUrl, theme, tileDir, o).then((r) => { deskOut = r; })); }
      if (runLaptop) { const b = browsers[bi++ % browsers.length]; tasks.push(runLaptopTabletWorker(b, previewUrl, tileDir, o).then((r) => { lapOut = r; })); }
      if (runMobile) { const b = browsers[bi++ % browsers.length]; tasks.push(runMobileWorker(b, previewUrl, tileDir, o).then((r) => { mobOut = r; })); }
      await Promise.all(tasks);
    }

    const fails = [...deskOut.fails, ...lapOut.fails, ...mobOut.fails];
    const reportedExt = new Set(fails.filter((f) => f.rule === 'externalRequest').map((f) => f.msg));
    for (const u of parsed.externalUrls || []) {
      if (![...reportedExt].some((m) => m.includes(u))) {
        addRule(fails, 'fail', 'externalRequest', `external request detected in source: ${u}`, 'remove external URL and inline or vendor locally');
      }
    }
    const warns = [...deskOut.warns];
    const sheets = [];

    const seenBrowsers = new Set();
    const sheetPages = [deskOut.pg, lapOut.pg, mobOut.pg].filter((p) => p && !seenBrowsers.has(p.b) && seenBrowsers.add(p.b));
    if (!o.skipSheets && sheetPages.length) {
      const wantSheet = (k) => !only || only.has(k) || !only.size || (only.has('v1440') && k === 'desktop') || (only.has('v390') && k === 'mobile');
      const dItems = [...deskOut.deskTiles, ...lapOut.deskExtra];
      const fItems = [...deskOut.frameTiles];
      const iItems = [...deskOut.interTiles];
      const mItems = [...mobOut.mobTiles, ...lapOut.mobExtra];

      const sheetJobs = [];
      if (dItems.length && wantSheet('desktop')) {
        sheetJobs.push([0, dItems, join(fp.out, 'sheet-desktop.png'), `${fp.id} · Desktop (${theme})`, { cols: 4, tw: 460 }]);
      }
      if (fItems.length && wantSheet('frames')) {
        sheetJobs.push([1, fItems, join(fp.out, 'sheet-frames.png'), `${fp.id} · Spread Frames & Modes (${theme})`, { cols: 4, tw: 440 }]);
      }
      if (iItems.length && wantSheet('interactive')) {
        sheetJobs.push([2, iItems, join(fp.out, 'sheet-interactive.png'), `${fp.id} · Knobs, 3D & Hover Cards (${theme})`, { cols: 3, tw: 480 }]);
      }
      if (mItems.length && wantSheet('mobile')) {
        sheetJobs.push([3, mItems, join(fp.out, 'sheet-mobile.png'), `${fp.id} · Mobile 390 & Tablet 768 (${theme})`, { cols: 4, tw: 320, th: 520 }]);
      }
      const results = new Array(sheetJobs.length);
      let cursor = 0;
      await Promise.all(sheetPages.map(async (pg) => {
        while (cursor < sheetJobs.length) {
          const idx = cursor++;
          const [, items, outPng, title, optsTile] = sheetJobs[idx];
          results[idx] = await renderTiles(pg, items, outPng, title, optsTile);
        }
      }));
      for (const s of results) if (s) sheets.push(s);
    }

    const meta = {
      theme,
      ok: fails.length === 0,
      hasDynamicTex: deskOut.hasDynamicTex,
      texCache: deskOut.texCache,
      usedKatexFonts: deskOut.usedKatexFonts,
      metrics: deskOut.metrics,
      fails,
      warns,
      sheets: sheets.map((s) => s.path)
    };
    assertSafeWritePath(fp.meta);
    writeFileSync(fp.meta, JSON.stringify(meta));

    const ms = Date.now() - t0;
    logRun(fp.out, { cmd: 'check', theme, ok: meta.ok, fails: fails.length, warns: warns.length, ...deskOut.metrics, sheets: sheets.length, ms });

    const lines = [];
    lines.push(`check ${fp.id} [theme: ${theme}] :: ${fails.length ? `FAIL (${fails.length} fail, ${warns.length} warn)` : warns.length ? `PASS (${warns.length} warn)` : 'PASS'} (${ms} ms)`);
    if (deskOut.metrics.figuresChecked != null) {
      lines.push(`  metrics: figs=${deskOut.metrics.figuresChecked} | center1440=${deskOut.metrics.centerDelta1440}px | center1920=${deskOut.metrics.centerDelta1920}px | minHit=${deskOut.metrics.minHitPx ?? '-'}px (${deskOut.metrics.minHitTarget || 'none'}) | slider=${deskOut.metrics.sliderAvgMs ?? 0}ms`);
    }
    if (sheets.length) lines.push(`  sheets: ${sheets.map((s) => s.path).join(', ')}`);
    for (const f of fails) lines.push(`  FAIL [${f.rule}] ${f.msg} | fix: ${f.fix}`);
    for (const w of warns) lines.push(`  WARN [${w.rule}] ${w.msg} | fix: ${w.fix}`);

    if (!o.quiet) {
      const cap = o.verbose ? lines.length : 40;
      for (const l of lines.slice(0, cap)) console.log(l);
      if (lines.length > cap) console.log(`  ... +${lines.length - cap} more`);
    }

    return meta;
  } finally {
    await Promise.all(browsers.map((br) => br.close().catch(() => {})));
    dropTemp(tileDir);
    if (!process.env.FABLE_KEEP_PREVIEW && existsSync(fp.preview)) {
      try { rmSync(fp.preview, { force: true }); } catch {}
    }
  }
}
