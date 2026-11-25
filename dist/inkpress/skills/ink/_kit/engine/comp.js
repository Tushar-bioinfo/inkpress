(function (global) {
  'use strict';

  // Ink.comp: 3-LOD reusable component registry with scene-level params, cue proxy, focus lifting & adapters.
  const Ink = (global.Ink = global.Ink || {});
  Ink._comps = Ink._comps || {};

  const ALLOWED_ROLE_TOKENS = new Set([
    'ink', 'mute', 'paper', 'paper2', 'c1', 'c2', 'c3', 'c4', 'cat1', 'cat2', 'cat3', 'cat4',
  ]);

  const STROKE_BASE_PX = { hair: 1.25, fine: 2, guide: 3, mark: 6, hero: 9 };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function validateSchema(schema, params, compId) {
    if (!schema || typeof schema !== 'object') return;
    for (const [k, typ] of Object.entries(schema)) {
      const val = params[k];
      if (val === undefined) continue;
      if (typ === 'number' && (typeof val !== 'number' || !Number.isFinite(val))) {
        throw new Error(`Ink.comp(${compId}): param "${k}" expected number`);
      } else if (typ === 'int' && (!Number.isInteger(val))) {
        throw new Error(`Ink.comp(${compId}): param "${k}" expected integer`);
      } else if (typ === 'bool' && typeof val !== 'boolean') {
        throw new Error(`Ink.comp(${compId}): param "${k}" expected boolean`);
      } else if (typ === 'string' && typeof val !== 'string') {
        throw new Error(`Ink.comp(${compId}): param "${k}" expected string`);
      } else if (typ === 'grid' && typeof val !== 'string' && !Array.isArray(val)) {
        throw new Error(`Ink.comp(${compId}): param "${k}" expected grid name or 2D array`);
      }
    }
  }

  function define(id, spec) {
    if (!id || typeof id !== 'string') throw new Error('Ink.comp.define requires string id');
    if (!spec || typeof spec.draw !== 'function') throw new Error(`Ink.comp.define(${id}) requires draw(S, box, p, ctx)`);
    if (!spec.domain) throw new Error(`Ink.comp.define(${id}) requires domain`);

    const normalized = {
      id,
      domain: spec.domain,
      tags: Array.isArray(spec.tags) ? spec.tags.slice() : [],
      summary: spec.summary || '',
      params: spec.params || {},
      defaults: spec.defaults || {},
      states: spec.states || {},
      driverParam: spec.driverParam || null,
      lod: spec.lod || { s: 200, m: 560, l: 900 },
      minBox: spec.minBox || null,
      parts: Array.isArray(spec.parts) ? spec.parts.slice() : [],
      recompute: spec.recompute || null,
      draw: spec.draw,
      adapter: Boolean(spec.adapter),
    };
    Ink._comps[id] = normalized;
    return normalized;
  }

  function get(id) {
    const c = Ink._comps[id];
    if (!c) throw new Error(`Unknown component: ${id}`);
    return c;
  }

  function has(id) {
    return Boolean(Ink._comps[id]);
  }

  function list(filter) {
    const f = filter || {};
    return Object.values(Ink._comps)
      .filter((c) => {
        if (f.domain && c.domain !== f.domain) return false;
        if (f.tag && !c.tags.includes(f.tag)) return false;
        if (f.flagship && c.adapter) return false;
        return true;
      })
      .map((c) => ({
        id: c.id,
        domain: c.domain,
        tags: c.tags,
        summary: c.summary,
        parts: c.parts,
        states: Object.keys(c.states),
        adapter: c.adapter,
      }));
  }

  function pickLod(box, sizeOpt, specLod) {
    if (sizeOpt === 's' || sizeOpt === 'm' || sizeOpt === 'l') return sizeOpt;
    const sLim = (specLod && specLod.s) || 200;
    const mLim = (specLod && specLod.m) || 560;
    const w = box && box.w != null ? box.w : 600;
    if (w <= sLim) return 's';
    if (w <= mLim) return 'm';
    return 'l';
  }

  function resolvePaletteRoles(palOpt) {
    const defaults = { subject: 'c1', opposer: 'c2', answer: 'c3', control: 'c4' };
    const out = Object.assign({}, defaults);
    if (palOpt && typeof palOpt === 'object') {
      for (const [role, tok] of Object.entries(palOpt)) {
        if (typeof tok !== 'string' || !ALLOWED_ROLE_TOKENS.has(tok)) {
          throw new Error(`Ink.comp: palette role "${role}" must use token, got ${JSON.stringify(tok)}`);
        }
        out[role] = tok;
      }
    }
    return out;
  }

  function transformPt(x, y, tx, ty, sc, originX, originY) {
    return [
      originX + (x - originX) * sc + tx,
      originY + (y - originY) * sc + ty,
    ];
  }

  function transformPair(pair, tx, ty, sc, ox, oy) {
    return Array.isArray(pair) && pair.length >= 2 && typeof pair[0] === 'number'
      ? transformPt(pair[0], pair[1], tx, ty, sc, ox, oy)
      : pair;
  }

  function transformAnchorItem(item, tx, ty, sc, ox, oy) {
    if (!item || (tx === 0 && ty === 0 && sc === 1)) return item;
    const out = Object.assign({}, item);
    if (item.cx != null && item.cy != null) {
      const [nx, ny] = transformPt(item.cx, item.cy, tx, ty, sc, ox, oy);
      out.cx = nx; out.cy = ny;
    }
    if (item.r != null) out.r = item.r * sc;
    if (item.box) {
      const [x0, y0] = transformPt(item.box.x, item.box.y, tx, ty, sc, ox, oy);
      out.box = { x: x0, y: y0, w: item.box.w * sc, h: item.box.h * sc };
    }
    if (item.x != null && item.y != null && item.w != null && item.h != null) {
      const [x0, y0] = transformPt(item.x, item.y, tx, ty, sc, ox, oy);
      out.x = x0; out.y = y0; out.w = item.w * sc; out.h = item.h * sc;
    }
    if (item.x1 != null && item.y1 != null && item.x2 != null && item.y2 != null) {
      const [nx1, ny1] = transformPt(item.x1, item.y1, tx, ty, sc, ox, oy);
      const [nx2, ny2] = transformPt(item.x2, item.y2, tx, ty, sc, ox, oy);
      out.x1 = nx1; out.y1 = ny1; out.x2 = nx2; out.y2 = ny2;
    }
    if (Array.isArray(item.pts)) {
      out.pts = item.pts.map(([px, py]) => transformPt(px, py, tx, ty, sc, ox, oy));
    }
    for (const ptKey of ['tip', 'apex', 'a', 'b', 'from', 'to', 'proj', 'start', 'end']) {
      if (item[ptKey]) out[ptKey] = transformPair(item[ptKey], tx, ty, sc, ox, oy);
    }
    return out;
  }

  function normalizeParts(rawParts, tx, ty, sc, ox, oy) {
    const out = {};
    if (!rawParts) return out;
    for (const [k, v] of Object.entries(rawParts)) {
      if (!v) continue;
      const base = Object.assign({ id: k }, v);
      if (base.box == null && base.x != null && base.y != null && base.w != null && base.h != null) {
        base.box = { x: base.x, y: base.y, w: base.w, h: base.h };
      } else if (base.box != null && base.x == null) {
        base.x = base.box.x; base.y = base.box.y; base.w = base.box.w; base.h = base.box.h;
      } else if (base.box == null && base.cx != null && base.cy != null) {
        const r = base.r != null ? base.r : 16;
        base.box = { x: base.cx - r, y: base.cy - r, w: r * 2, h: r * 2 };
      }
      if (base.cx == null && base.box) {
        base.cx = base.box.x + base.box.w * 0.5;
        base.cy = base.box.y + base.box.h * 0.5;
      }
      out[k] = transformAnchorItem(base, tx, ty, sc, ox, oy);
    }
    return out;
  }

  function prefixAnchors(prefix, anchors) {
    const out = {};
    if (!anchors) return out;
    for (const [k, v] of Object.entries(anchors)) {
      out[`${prefix}.${k}`] = Object.assign({}, v, { id: `${prefix}.${k}` });
    }
    return out;
  }

  function resolveStrokePx(wVal, defaultPx, dark) {
    if (wVal === 0 || wVal === false) return 0;
    if (wVal === undefined || wVal === null) return defaultPx;
    if (typeof wVal === 'string') {
      if (wVal === 'hair') return dark ? 1.5 : 1.25;
      return STROKE_BASE_PX[wVal] != null ? STROKE_BASE_PX[wVal] : defaultPx;
    }
    const n = Number(wVal);
    return Number.isFinite(n) ? n : defaultPx;
  }

  /** Parse a single-subpath SVG path string (M/L/H/V/Q/T/C/S/A/Z, abs/rel, incl. compact arc flags) into { pts, closed }. */
  function parseSvgPathToPoints(d) {
    if (!d || typeof d !== 'string') return null;
    const pts = [];
    let closed = false;
    let cx = 0, cy = 0, sx = 0, sy = 0;
    let lastCtrlX = null, lastCtrlY = null, lastCmd = '';
    let cmd = '';
    let pos = 0;
    const len = d.length;
    const skipSep = () => { while (pos < len && /[\s,]/.test(d[pos])) pos++; };
    const peekCmd = () => { skipSep(); return pos < len && /[a-zA-Z]/.test(d[pos]) ? d[pos] : ''; };
    const readNum = () => {
      skipSep();
      const rest = d.slice(pos);
      const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(rest);
      if (!m) return null;
      pos += m[0].length;
      return Number(m[0]);
    };
    const readFlag = () => {
      skipSep();
      if (pos < len && (d[pos] === '0' || d[pos] === '1')) return Number(d[pos++]);
      return null;
    };
    const SEG = 16;
    while (pos < len) {
      const nextC = peekCmd();
      if (nextC) {
        cmd = nextC;
        pos++;
        if (cmd === 'Z' || cmd === 'z') {
          closed = true;
          cx = sx; cy = sy;
          lastCtrlX = null; lastCtrlY = null; lastCmd = cmd;
          continue;
        }
      }
      if (!cmd) break;
      if (cmd === 'M' || cmd === 'm' || cmd === 'L' || cmd === 'l') {
        const x = readNum(), y = readNum();
        if (x == null || y == null) break;
        cx = cmd === 'm' || cmd === 'l' ? cx + x : x;
        cy = cmd === 'm' || cmd === 'l' ? cy + y : y;
        if (cmd === 'M' || cmd === 'm') {
          if (pts.length > 0) return null;
          sx = cx; sy = cy; lastCmd = cmd;
          cmd = cmd === 'm' ? 'l' : 'L';
        } else {
          lastCmd = cmd;
        }
        lastCtrlX = null; lastCtrlY = null;
        pts.push([cx, cy]);
      } else if (cmd === 'H' || cmd === 'h') {
        const x = readNum();
        if (x == null) break;
        cx = cmd === 'h' ? cx + x : x;
        lastCtrlX = null; lastCtrlY = null; lastCmd = cmd;
        pts.push([cx, cy]);
      } else if (cmd === 'V' || cmd === 'v') {
        const y = readNum();
        if (y == null) break;
        cy = cmd === 'v' ? cy + y : y;
        lastCtrlX = null; lastCtrlY = null; lastCmd = cmd;
        pts.push([cx, cy]);
      } else if (cmd === 'Q' || cmd === 'q' || cmd === 'T' || cmd === 't') {
        let qx, qy, x, y;
        if (cmd === 'Q' || cmd === 'q') {
          qx = readNum(); qy = readNum(); x = readNum(); y = readNum();
          if (qx == null || qy == null || x == null || y == null) break;
          if (cmd === 'q') { qx += cx; qy += cy; x += cx; y += cy; }
        } else {
          x = readNum(); y = readNum();
          if (x == null || y == null) break;
          qx = (/[QqTt]/.test(lastCmd) && lastCtrlX != null) ? 2 * cx - lastCtrlX : cx;
          qy = (/[QqTt]/.test(lastCmd) && lastCtrlY != null) ? 2 * cy - lastCtrlY : cy;
          if (cmd === 't') { x += cx; y += cy; }
        }
        const x0 = cx, y0 = cy;
        for (let s = 1; s <= SEG; s++) {
          const u = s / SEG, om = 1 - u;
          pts.push([om * om * x0 + 2 * om * u * qx + u * u * x, om * om * y0 + 2 * om * u * qy + u * u * y]);
        }
        lastCtrlX = qx; lastCtrlY = qy; lastCmd = cmd;
        cx = x; cy = y;
      } else if (cmd === 'C' || cmd === 'c' || cmd === 'S' || cmd === 's') {
        let x1, y1, x2, y2, x, y;
        if (cmd === 'C' || cmd === 'c') {
          x1 = readNum(); y1 = readNum(); x2 = readNum(); y2 = readNum(); x = readNum(); y = readNum();
          if (x1 == null || y1 == null || x2 == null || y2 == null || x == null || y == null) break;
          if (cmd === 'c') { x1 += cx; y1 += cy; x2 += cx; y2 += cy; x += cx; y += cy; }
        } else {
          x2 = readNum(); y2 = readNum(); x = readNum(); y = readNum();
          if (x2 == null || y2 == null || x == null || y == null) break;
          x1 = (/[CcSs]/.test(lastCmd) && lastCtrlX != null) ? 2 * cx - lastCtrlX : cx;
          y1 = (/[CcSs]/.test(lastCmd) && lastCtrlY != null) ? 2 * cy - lastCtrlY : cy;
          if (cmd === 's') { x2 += cx; y2 += cy; x += cx; y += cy; }
        }
        const x0 = cx, y0 = cy;
        for (let s = 1; s <= SEG; s++) {
          const u = s / SEG, om = 1 - u;
          pts.push([
            om * om * om * x0 + 3 * om * om * u * x1 + 3 * om * u * u * x2 + u * u * u * x,
            om * om * om * y0 + 3 * om * om * u * y1 + 3 * om * u * u * y2 + u * u * u * y,
          ]);
        }
        lastCtrlX = x2; lastCtrlY = y2; lastCmd = cmd;
        cx = x; cy = y;
      } else if (cmd === 'A' || cmd === 'a') {
        let rx = readNum(), ry = readNum();
        const phiDeg = readNum(), largeArcF = readFlag(), sweepF = readFlag();
        let x = readNum(), y = readNum();
        if (rx == null || ry == null || phiDeg == null || largeArcF == null || sweepF == null || x == null || y == null) break;
        rx = Math.abs(rx); ry = Math.abs(ry);
        const phi = (phiDeg * Math.PI) / 180;
        const largeArc = largeArcF !== 0;
        const sweep = sweepF !== 0;
        if (cmd === 'a') { x += cx; y += cy; }
        const x1 = cx, y1 = cy;
        if (rx < 1e-6 || ry < 1e-6 || (Math.hypot(x - x1, y - y1) < 1e-6)) {
          pts.push([x, y]);
        } else {
          const cosP = Math.cos(phi), sinP = Math.sin(phi);
          const dx2 = (x1 - x) / 2, dy2 = (y1 - y) / 2;
          const x1p = cosP * dx2 + sinP * dy2;
          const y1p = -sinP * dx2 + cosP * dy2;
          const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
          if (lam > 1) { const sl = Math.sqrt(lam); rx *= sl; ry *= sl; }
          const rx2 = rx * rx, ry2 = ry * ry, x1p2 = x1p * x1p, y1p2 = y1p * y1p;
          const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
          const den = Math.max(1e-9, rx2 * y1p2 + ry2 * x1p2);
          const coef = (largeArc === sweep ? -1 : 1) * Math.sqrt(num / den);
          const cxp = coef * (rx * y1p / ry);
          const cyp = coef * (-ry * x1p / rx);
          const acx = cosP * cxp - sinP * cyp + (x1 + x) / 2;
          const acy = sinP * cxp + cosP * cyp + (y1 + y) / 2;
          const ang = (ux, uy, vx, vy) => {
            const dot = ux * vx + uy * vy;
            const l = Math.max(1e-9, Math.hypot(ux, uy) * Math.hypot(vx, vy));
            const a0 = Math.acos(clamp(dot / l, -1, 1));
            return (ux * vy - uy * vx) < 0 ? -a0 : a0;
          };
          const ux = (x1p - cxp) / rx, uy = (y1p - cyp) / ry;
          const vx = (-x1p - cxp) / rx, vy = (-y1p - cyp) / ry;
          const theta1 = ang(1, 0, ux, uy);
          let dTheta = ang(ux, uy, vx, vy);
          if (!sweep && dTheta > 0) dTheta -= 2 * Math.PI;
          if (sweep && dTheta < 0) dTheta += 2 * Math.PI;
          const arcSteps = Math.max(SEG, Math.ceil((Math.abs(dTheta) / (Math.PI / 2)) * 12));
          for (let s = 1; s <= arcSteps; s++) {
            const th = theta1 + dTheta * (s / arcSteps);
            const px = rx * Math.cos(th), py = ry * Math.sin(th);
            pts.push([cosP * px - sinP * py + acx, sinP * px + cosP * py + acy]);
          }
        }
        lastCtrlX = null; lastCtrlY = null; lastCmd = cmd;
        cx = x; cy = y;
      } else {
        return null;
      }
    }
    return pts.length >= 2 ? { pts, closed } : null;
  }

  /** Wrap S so scale invariance (including default widths & string paths), cue draw, and fillA apply uniformly. */
  // Focus culling. The lifted (clipped) pass keeps only the calls whose box meets the focus clip, and the dimmed
  // base pass drops the text whose anchor the lift redraws, so no label is drawn twice and no glow is spent on
  // marks the clip hides. Boxes are read from the call's own arguments; a call with no readable box is kept.
  const CULL_TEXT = new Set(['text', 'label', 'num', 'math', 'tag', 'val']);
  const finiteNums = (arr) => arr.every((v) => Number.isFinite(Number(v)));
  function boxOfPts(pts) {
    if (!Array.isArray(pts) || !pts.length) return null;
    const P = pts.map((q) => (Array.isArray(q) ? q : (q && q.x != null ? [q.x, q.y] : null))).filter((q) => q && finiteNums(q));
    if (!P.length) return null;
    const xs = P.map((q) => Number(q[0])), ys = P.map((q) => Number(q[1]));
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  function callBox(k, a) {
    const n = (i) => Number(a[i]);
    if (k === 'val') return finiteNums([a[1], a[2]]) ? { x: n(1), y: n(2), w: 0, h: 0 } : null;
    if (CULL_TEXT.has(k)) return finiteNums([a[0], a[1]]) ? { x: n(0), y: n(1), w: 0, h: 0 } : null;
    if (k === 'line' || k === 'arrow') {
      if (!finiteNums(a.slice(0, 4))) return null;
      return { x: Math.min(n(0), n(2)), y: Math.min(n(1), n(3)), w: Math.abs(n(2) - n(0)), h: Math.abs(n(3) - n(1)) };
    }
    if (k === 'rect' || k === 'plotBox' || k === 'bar') return finiteNums(a.slice(0, 4)) ? { x: n(0), y: n(1), w: n(2), h: n(3) } : null;
    if (k === 'circle' || k === 'arc' || k === 'dot' || k === 'pip') {
      return finiteNums(a.slice(0, 3)) ? { x: n(0) - n(2), y: n(1) - n(2), w: 2 * n(2), h: 2 * n(2) } : null;
    }
    if (k === 'brace') return finiteNums(a.slice(0, 3)) ? { x: Math.min(n(0), n(1)), y: n(2) - 40, w: Math.abs(n(1) - n(0)), h: 80 } : null;
    if (k === 'poly' || k === 'crayon' || k === 'cell' || k === 'path') return boxOfPts(a[0]);
    if (k === 'tagBody') return a[0] && finiteNums([a[0].x, a[0].y, a[0].w, a[0].h]) ? a[0] : null;
    return null;
  }
  const CULL_KEYS = new Set([...CULL_TEXT, 'line', 'arrow', 'rect', 'plotBox', 'bar', 'circle', 'arc', 'dot', 'pip', 'brace', 'poly', 'crayon', 'cell', 'path', 'tagBody']);
  const meets = (b, c) => b.x <= c.x + c.w && b.x + b.w >= c.x && b.y <= c.y + c.h && b.y + b.h >= c.y;
  // keepFn(kind, box) -> false drops the call. Writes and non-drawing members pass straight to the target.
  function cullProxy(base, keepFn) {
    return new Proxy(base, {
      get(t, k) {
        const v = Reflect.get(t, k);
        if (typeof v !== 'function' || !CULL_KEYS.has(k)) return v;
        return (...args) => {
          const b = callBox(k, args);
          if (b && !keepFn(CULL_TEXT.has(k) ? 'text' : 'shape', b)) return null;
          return v.apply(t, args);
        };
      },
    });
  }
  // Draws nothing: runs every callback so spec.draw can return its parts box before the real passes.
  const DRY_BOX = Object.freeze({ x: 0, y: 0, w: 0, h: 0 });
  function dryProxy(base) {
    return new Proxy(base, {
      get(t, k) {
        const v = Reflect.get(t, k);
        if (typeof v !== 'function') return v;
        return (...args) => {
          const fn = args.find((x) => typeof x === 'function');
          return fn ? fn() : Object.assign({ tip: [0, 0] }, DRY_BOX);
        };
      },
    });
  }

  function makeCueProxy(S, sc, drawP, fillA, dark) {
    const camSc = clamp(Number(S && S._cameraScale) || 1, 0.45, 2.5);
    const rawSc = Math.abs(sc) > 1e-6 ? Math.abs(sc) : 1;
    const absSc = clamp(rawSc * camSc, 0.45, 2.5);
    if (Math.abs(absSc - 1) < 1e-6 && drawP >= 0.999 && fillA >= 0.999) return S;
    const proxy = Object.create(S);
    proxy._compScaleProxy = sc;
    const patchStyle = (st, opts) => {
      const o = opts || {};
      const defaultW = o.defaultW != null ? o.defaultW : 6;
      const scalePow = o.scalePow != null ? o.scalePow : 1;
      const s = Object.assign({}, st || {});
      if (Math.abs(absSc - 1) > 1e-6) {
        const baseW = resolveStrokePx(s.w, defaultW, dark);
        if (baseW > 0) s.w = baseW / Math.pow(absSc, scalePow);
        else if (s.w !== undefined) s.w = 0;
      }
      if (drawP < 0.999) {
        s.draw = (s.draw != null ? s.draw : 1) * drawP;
      }
      if (fillA < 0.999 && s.fill) {
        const baseFa = s.fillAlpha != null ? s.fillAlpha : (s.fill === 'solid' ? 0.94 : 1);
        s.fillAlpha = baseFa * fillA;
      }
      return s;
    };

    const stIndices = {
      line: 4, arrow: 4, rect: 4, wave: 4,
      circle: 3, ring: 3, dot: 3, brace: 3,
      wedge: 5, arc: 5,
      poly: 1, path: 1,
    };

    for (const [fnName, stIdx] of Object.entries(stIndices)) {
      if (typeof S[fnName] !== 'function') continue;
      if (fnName === 'path') {
        proxy.path = function (pointsOrD, rawSt) {
          if (typeof pointsOrD === 'string') {
            const stObj = rawSt || {};
            const effDraw = clamp((stObj.draw != null ? stObj.draw : 1) * drawP, 0, 1);
            if (effDraw <= 0.002) return;
            if (effDraw < 0.999) {
              const subpaths = pointsOrD.match(/M[^M]*/gi) || [];
              if (subpaths.length > 1) {
                const keep = Math.round(subpaths.length * effDraw);
                if (keep <= 0) return;
                const patched = patchStyle(stObj, { defaultW: 6, scalePow: 2 });
                return S.path(subpaths.slice(0, keep).join(''), patched);
              }
              const sampled = parseSvgPathToPoints(pointsOrD);
              if (sampled) {
                const patchedSampled = patchStyle(stObj, { defaultW: 6, scalePow: 1 });
                return S.path(sampled.pts, Object.assign(patchedSampled, {
                  closed: sampled.closed,
                  wobble: 0,
                  reg: true,
                  draw: effDraw,
                }));
              }
              const patchedFade = patchStyle(stObj, { defaultW: 6, scalePow: 2 });
              patchedFade.a = (patchedFade.a != null ? patchedFade.a : 1) * effDraw;
              patchedFade.draw = effDraw;
              return S.path(pointsOrD, patchedFade);
            }
            return S.path(pointsOrD, patchStyle(stObj, { defaultW: 6, scalePow: 2 }));
          }
          return S.path(pointsOrD, patchStyle(rawSt, { defaultW: 6, scalePow: 1 }));
        };
      } else if (fnName === 'dot') {
        proxy.dot = function (x, y, r, rawSt) {
          const effDraw = clamp(((rawSt && rawSt.draw != null) ? rawSt.draw : 1) * drawP, 0, 1);
          if (effDraw <= 0.002) return;
          return S.dot(x, y, r, patchStyle(rawSt, { defaultW: 0, scalePow: 1 }));
        };
      } else {
        proxy[fnName] = function () {
          const args = Array.prototype.slice.call(arguments);
          args[stIdx] = patchStyle(args[stIdx], { defaultW: 6, scalePow: 1 });
          return S[fnName].apply(S, args);
        };
      }
    }
    return proxy;
  }

  function render(S, id, boxOrOpts, maybeOpts) {
    const spec = get(id);
    const box = (boxOrOpts && boxOrOpts.w != null)
      ? boxOrOpts
      : { x: 260, y: 120, w: 900, h: 720 };
    const o = (boxOrOpts && boxOrOpts.w != null ? maybeOpts : boxOrOpts) || {};

    const cueSt = o.cueState || {};
    if (cueSt.visible === false) {
      return { id, lod: pickLod(box, o.size, spec.lod), box, parts: {}, anchors: {}, readouts: {} };
    }

    const lod = pickLod(box, o.size, spec.lod);
    if (o.strictLod && spec.minBox && spec.minBox[lod]) {
      const req = spec.minBox[lod];
      const minW = typeof req === 'number' ? req : (req.w != null ? req.w : 0);
      const minH = typeof req === 'number' ? req : (req.h != null ? req.h : 0);
      if ((minW > 0 && box.w < minW) || (minH > 0 && box.h < minH)) {
        if (S && typeof S.issue === 'function') {
          S.issue('lod-fit', `${id} LOD "${lod}" box (${Math.round(box.w)}x${Math.round(box.h)}) below minBox (${minW}x${minH})`);
        }
      }
    }
    const palette = resolvePaletteRoles(o.palette);
    const mute = Boolean(o.mute || (S && S._inkMute) || global.__inkMute);
    const dark = Boolean(S && S.pal && S.pal.dark);

    const params = Object.assign({}, spec.defaults);
    if (o.state != null) {
      if (typeof o.state === 'string' && spec.states[o.state]) {
        Object.assign(params, spec.states[o.state]);
      } else if (typeof o.state === 'number' && spec.driverParam) {
        params[spec.driverParam] = o.state;
      } else if (typeof o.state === 'object') {
        Object.assign(params, o.state);
      }
    }
    if (o.params && typeof o.params === 'object') Object.assign(params, o.params);
    for (const k of Object.keys(spec.params || {})) {
      if (o[k] !== undefined) params[k] = o[k];
    }
    if (o.q != null && params.q === undefined) params.q = o.q;
    validateSchema(spec.params, params, id);

    const seedKey = `${id}:${o.instanceId != null ? o.instanceId : (o.seed != null ? o.seed : 1)}`;
    const rnd = (key) => {
      if (typeof Ink.hash01 === 'function') return Ink.hash01(`${seedKey}:${key}`, 17);
      let h = 2166136261 >>> 0;
      const str = `${seedKey}:${key}`;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
      }
      return (h >>> 0) / 4294967296;
    };

    const tx = (o.transform && o.transform.x) || 0;
    const ty = (o.transform && o.transform.y) || 0;
    const sc = (o.transform && o.transform.scale != null ? o.transform.scale : (cueSt.scale != null ? cueSt.scale : 1));
    const ox = box.x + box.w * 0.5;
    const oy = box.y + box.h * 0.5;
    const a = (o.a != null ? o.a : 1) * (cueSt.hasLiveChild ? 1 : (cueSt.a != null ? cueSt.a : 1));
    const baseLive = cueSt.hasLiveChild ? 0 : (cueSt.live || 0);
    const drawP = cueSt.draw != null ? cueSt.draw : 1;
    const fillA = cueSt.fillA != null ? cueSt.fillA : 1;
    const wipeP = cueSt.wipe != null ? cueSt.wipe : 1;

    const focusIds = Array.isArray(o.focus) ? o.focus : (o.focus ? [o.focus] : []);
    const SDraw = makeCueProxy(S, sc, drawP, fillA, dark);

    const makeCtx = (curS, muteFlag) => ({
      id,
      lod,
      dark,
      mute: muteFlag,
      palette,
      pal: palette,
      rnd,
      scale: sc,
      strokeScale: sc,
      focus: o.focus || null,
      accent(fn) {
        if (!fn) return;
        curS.g({ reg: false }, fn);
      },
      label(x, y, text, lOpts) {
        if (muteFlag || text == null || text === '') return null;
        const lo = lOpts || {};
        if (Ink.micro && typeof Ink.micro.label === 'function') {
          return Ink.micro.label(curS, String(text), [x, y], Object.assign({}, lo, {
            size: Math.max(34, Number(lo.size) || 34),
            mute: muteFlag,
          }));
        }
        return curS.label(x, y, String(text), Object.assign({}, lo, {
          size: Math.max(34, Number(lo.size) || 34),
        }));
      },
      math(x, y, tex, mOpts) {
        if (muteFlag || tex == null || tex === '') return null;
        const mo = mOpts || {};
        if (Ink.micro && typeof Ink.micro.label === 'function') {
          return Ink.micro.label(curS, String(tex), [x, y], Object.assign({}, mo, {
            math: true,
            size: Math.max(34, Number(mo.size) || 38),
            mute: muteFlag,
          }));
        }
        return curS.math(x, y, String(tex), Object.assign({}, mo, {
          size: Math.max(34, Number(mo.size) || 38),
        }));
      },
      num(x, y, val, nOpts) {
        if (muteFlag || val == null) return null;
        const no = nOpts || {};
        return curS.num(x, y, Number(val), Object.assign({}, no, {
          size: Math.max(34, Number(no.size) || 140),
        }));
      },
    });

    // A component rendered inside another component's draw (composition, e.g. attentionGeometry ->
    // attentionMap) inherits the parent's live level instead of resetting it to 0, so a focus lift reaches it.
    const nested = Boolean(S && S._inkCompDepth > 0);
    const runDrawPass = (curS, alphaVal, liveVal, muteFlag) => {
      const grpOpts = { reg: true, a: alphaVal };
      if (!(nested && !liveVal)) grpOpts.live = liveVal;
      if (tx || ty || sc !== 1) {
        grpOpts.x = ox + tx - ox * sc;
        grpOpts.y = oy + ty - oy * sc;
        grpOpts.scale = sc;
      }
      let outRes = null;
      const invoke = () => {
        curS.g(grpOpts, () => {
          if (S) S._inkCompDepth = (S._inkCompDepth || 0) + 1;
          try {
            outRes = spec.draw(curS, box, params, makeCtx(curS, muteFlag)) || {};
          } finally {
            if (S) S._inkCompDepth = Math.max(0, (S._inkCompDepth || 1) - 1);
          }
        });
      };
      if (wipeP < 0.999 && typeof curS.clip === 'function') {
        const absSc = Math.abs(sc);
        const gx0 = ox + tx + (box.x - ox) * sc;
        const gy0 = oy + ty + (box.y - oy) * sc;
        const gx1 = ox + tx + (box.x + box.w - ox) * sc;
        const gy1 = oy + ty + (box.y + box.h - oy) * sc;
        const clipX = Math.min(gx0, gx1);
        const clipY = Math.min(gy0, gy1);
        const clipW = Math.max(0.5, box.w * wipeP) * absSc;
        const clipH = box.h * absSc;
        curS.clip({ x: clipX, y: clipY, w: clipW, h: clipH }, invoke);
      } else {
        invoke();
      }
      return outRes;
    };

    const prevMute = S ? S._inkMute : false;
    if (S && mute) S._inkMute = true;

    let rawResult = null;
    try {
      // Base pass: if direct focus targets a named part, dim base pass to 0.25 on both rose & night (Sol P1 #3b)
      const hasDeclParts = Array.isArray(spec.parts) && spec.parts.length > 0;
      const isDirectFocus = focusIds.length > 0 && focusIds[0] !== 'tcells'
        && (!hasDeclParts || focusIds.some((fid) => spec.parts.includes(fid)));
      // Focus clip boxes (stage coordinates) and the same boxes in draw coordinates (before the comp transform).
      const gx = ox + tx - ox * sc, gy = oy + ty - oy * sc, isc = Math.abs(sc) > 1e-6 ? sc : 1;
      const clipOf = (pb) => (pb ? { x: pb.x - 12, y: pb.y - 12, w: pb.w + 24, h: pb.h + 24 } : null);
      const toDraw = (c) => {
        const x0 = (c.x - gx) / isc, x1 = (c.x + c.w - gx) / isc, y0 = (c.y - gy) / isc, y1 = (c.y + c.h - gy) / isc;
        return { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
      };
      const inside = (b, c) => b.x >= c.x && b.y >= c.y && b.x + b.w <= c.x + c.w && b.y + b.h <= c.y + c.h;
      let baseS = SDraw;
      if (isDirectFocus && typeof S.clip === 'function') {
        // Dry run (draws nothing) to learn the focus boxes, so the dim pass can leave their labels to the lift.
        const savedOccD = S._microOcc, depth0 = S._inkCompDepth;
        let dry = null;
        try {
          if (savedOccD) S._microOcc = { labels: [], boxes: [], lines: [], within: savedOccD.within, overlaps: [] };
          dry = runDrawPass(dryProxy(SDraw), a, 0, mute);
        } catch (e) {
          dry = null;
        } finally {
          S._microOcc = savedOccD;
          S._inkCompDepth = depth0;
        }
        const dryParts = normalizeParts((dry && dry.parts) || {}, tx, ty, sc, ox, oy);
        const holes = focusIds.map((fid) => dryParts[fid] && dryParts[fid].box).filter((fb) => fb && fb.w > 0 && fb.h > 0).map((fb) => toDraw(clipOf(fb)));
        if (holes.length) baseS = cullProxy(SDraw, (kind, b) => kind !== 'text' || !holes.some((c) => inside(b, c)));
      }
      rawResult = runDrawPass(baseS, isDirectFocus ? a * 0.25 : a, isDirectFocus ? 0 : baseLive, mute);
      let rawParts = (rawResult && rawResult.parts) || {};
      let matchedFocus = focusIds.filter((fid) => Boolean(rawParts[fid]));
      if (isDirectFocus && matchedFocus.length === 0) {
        rawResult = runDrawPass(SDraw, a, baseLive, mute);
        rawParts = (rawResult && rawResult.parts) || {};
        matchedFocus = focusIds.filter((fid) => Boolean(rawParts[fid]));
      }
      if (matchedFocus.length > 0 && focusIds[0] !== 'tcells') {
        const savedOcc = S ? S._microOcc : null;
        try {
          for (const fid of matchedFocus) {
            const pb = normalizeParts({ [fid]: rawParts[fid] }, tx, ty, sc, ox, oy)[fid];
            const fb = pb && pb.box;
            if (!fb) continue;
            const clipBox = clipOf(fb);
            const cd = toDraw(clipBox);
            const liftS = cullProxy(SDraw, (kind, b) => (kind === 'text' ? inside(b, cd) : meets(b, cd)));
            if (typeof S.clip === 'function') {
              if (S && savedOcc) {
                S._microOcc = { labels: [], boxes: [], lines: [], within: savedOcc.within, overlaps: [] };
              }
              // V5 (W1 C1 glow): the focused part is lifted at full opacity with live = 1 on rose AND night;
              // the filter-free glow ladder carries the focus (no felt circle around the part).
              S.clip(clipBox, () => {
                runDrawPass(liftS, a, 1, mute);
              });
            }
          }
        } finally {
          if (S && savedOcc !== undefined) S._microOcc = savedOcc;
        }
      }
    } finally {
      if (S) S._inkMute = prevMute;
    }

    const parts = normalizeParts(rawResult && rawResult.parts, tx, ty, sc, ox, oy);
    const anchors = parts;
    const readouts = (rawResult && rawResult.readouts) || {};

    // Route component-level annotations uniformly via Ink.cue on stage-coordinate anchors
    if (Ink.cue && Array.isArray(o.annotations) && o.annotations.length) {
      const cues = [];
      for (const item of o.annotations) {
        if (Array.isArray(item) && item.length >= 2 && parts[item[0]]) {
          cues.push(['annotate', item[0], item[1], Object.assign({ dur: 0.01 }, item[2] || {})]);
        }
      }
      if (cues.length > 0) {
        const plan = Ink.cue.compile(cues, { allowManyMoves: true });
        Ink.cue.overlay(S, plan, 1.0, anchors, { mute, readouts });
      }
    }

    return {
      id,
      lod,
      box: transformAnchorItem({ x: box.x, y: box.y, w: box.w, h: box.h }, tx, ty, sc, ox, oy),
      parts,
      anchors,
      readouts,
      focusDimmed: focusIds.length > 0,
    };
  }

  let builtinsRegistered = false;
  function registerBuiltins() {
    if (builtinsRegistered) return;
    builtinsRegistered = true;

    if (Ink.detail) {
      const detailDomains = {
        encoder: 'dl', decoder: 'dl', unet: 'dl', layer: 'dl',
        vector: 'dl', tokens: 'dl', grid: 'dl', net: 'dl', attention: 'dl',
        image: 'bio', mask: 'bio', map: 'bio', field: 'bio', overlay: 'bio',
      };
      for (const [name, fn] of Object.entries(Ink.detail)) {
        if (typeof fn !== 'function') continue;
        const compId = `detail.${name}`;
        if (has(compId)) continue;
        define(compId, {
          domain: detailDomains[name] || 'core',
          tags: ['detail', name],
          summary: `Adapter for Ink.detail.${name}`,
          adapter: true,
          defaults: { q: 1 },
          draw(S, box, p, ctx) {
            const res = fn(S, box, Object.assign({}, p, { main: p.main || ctx.palette.subject })) || {};
            return { parts: res.parts || {}, readouts: {} };
          },
        });
      }
    }

    if (Ink._tiles) {
      for (const [name, tile] of Object.entries(Ink._tiles)) {
        if (!tile || typeof tile.draw !== 'function') continue;
        const compId = `tile.${name}`;
        if (has(compId)) continue;
        define(compId, {
          domain: tile.pack || 'core',
          tags: ['tile', name],
          summary: tile.use || `Adapter for Ink.tile.${name}`,
          adapter: true,
          defaults: { q: 1 },
          draw(S, box, p, ctx) {
            const cx = box.x + box.w * 0.5;
            const cy = box.y + box.h * 0.5;
            const T = Math.min(box.w / (tile.w || 1), box.h / (tile.h || 1));
            const nums = typeof tile.nums === 'function' ? tile.nums(p, p.subject) : {};
            S.g({ x: cx, y: cy }, () => {
              S.withNums({ nums }, () => {
                tile.draw(S, p, T, p.q != null ? p.q : 1, {
                  main: ctx.palette.subject,
                  minFont: 34,
                  subject: p.subject,
                  val(idVal, x, y, opts) {
                    if (ctx.mute) return null;
                    return S.val(idVal, x, y, opts);
                  },
                });
              });
            });
            return {
              parts: { body: { id: 'body', x: box.x, y: box.y, w: box.w, h: box.h } },
              readouts: nums,
            };
          },
        });
      }
    }

    if (Ink._parts) {
      for (const [name, fn] of Object.entries(Ink._parts)) {
        if (typeof fn !== 'function') continue;
        const compId = `part.${name}`;
        if (has(compId)) continue;
        define(compId, {
          domain: 'parts',
          tags: ['part', name],
          summary: `Adapter for Ink.part("${name}")`,
          adapter: true,
          defaults: { draw: 1 },
          draw(S, box, p, ctx) {
            const cx = box.x + box.w * 0.5;
            const cy = box.y + box.h * 0.5;
            const sz = Math.min(box.w, box.h);
            ctx.accent(() => {
              S.g({ x: cx, y: cy }, () => fn(S, Object.assign({ c: ctx.palette.subject }, p), sz));
            });
            return {
              parts: { body: { id: 'body', x: box.x, y: box.y, w: box.w, h: box.h } },
              readouts: {},
            };
          },
        });
      }
    }
  }

  Ink.comp = {
    define,
    get,
    has,
    list,
    pickLod,
    render,
    prefixAnchors,
    registerBuiltins,
  };
})(typeof window !== 'undefined' ? window : globalThis);
