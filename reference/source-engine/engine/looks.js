(function (global) {
  'use strict';

  const Ink = (global.Ink = global.Ink || {});

  // LOCKED SET: two looks (plate, poster) x two palettes (rose light, night dark).
  // Everything else is parked, not deleted: engine/parked.js registers looks medallion, sheet,
  // board and palettes press, mint, pitch, plum. Add <script src="engine/parked.js"> after this
  // file to bring them back.
  const DEFAULT_LOOK = 'plate';
  const DEFAULT_PAL = 'rose';

  const PALETTES = {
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
      cat1: '#6A4BA8',
      cat2: '#FF5FA2',
      cat3: '#C9A0FF',
      cat4: '#D9C2FF',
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
      cat1: '#F8348D',
      cat2: '#6880F1',
      cat3: '#4CC9F0',
      cat4: '#B95AF7',
    },
  };
  // engine/tokens.json is the single source for these colours: when engine/tokens.js is loaded
  // first (every page does), its palettes replace the copy above. The copy only serves pages that
  // skip tokens.js; test/story.test.mjs fails when the two differ.
  if (Ink.tokens && Ink.tokens.palettes) {
    for (const k of Object.keys(Ink.tokens.palettes)) PALETTES[k] = { ...Ink.tokens.palettes[k] };
  }

  function hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function paintPaperAndGrain(ctx, pal, rnd) {
    const W = 1920;
    const H = 1080;
    ctx.save();
    ctx.fillStyle = pal.paper;
    ctx.fillRect(0, 0, W, H);

    // Subtle cotton-paper tooth using tiny deterministic speckles (no pixel reads).
    const n1 = 9500;
    ctx.fillStyle = hexToRgba(pal.paper2, pal.dark ? 0.22 : 0.34);
    for (let i = 0; i < n1; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const s = 1 + rnd() * 1.4;
      ctx.fillRect(x, y, s, s);
    }

    const n2 = 4500;
    ctx.fillStyle = hexToRgba(pal.ink, pal.dark ? 0.028 : 0.026);
    for (let i = 0; i < n2; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const s = 1 + rnd() * 1.1;
      ctx.fillRect(x, y, s, s);
    }
    ctx.restore();
  }

  function isQuietBg(opts) {
    if (opts && opts.quiet !== undefined) return Boolean(opts.quiet);
    const seed = opts && opts.seed != null ? opts.seed : 1;
    return Math.abs(seed | 0) % 4 === 0;
  }

  function paintHalftoneGrid(ctx, opts) {
    const {
      x0, y0, x1, y1,
      pitch, angleDeg, color, alpha,
      dotRadiusFn, clipFn,
    } = opts;
    const rad = (angleDeg * Math.PI) / 180;
    const ca = Math.cos(rad);
    const sa = Math.sin(rad);
    const cx = (x0 + x1) * 0.5;
    const cy = (y0 + y1) * 0.5;
    const corners = [
      [x0 - cx, y0 - cy],
      [x1 - cx, y0 - cy],
      [x0 - cx, y1 - cy],
      [x1 - cx, y1 - cy],
    ];
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const [dx, dy] of corners) {
      const u = dx * ca + dy * sa;
      const v = -dx * sa + dy * ca;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }

    const uStart = Math.floor(minU / pitch) * pitch;
    const vStart = Math.floor(minV / pitch) * pitch;

    ctx.save();
    if (clipFn) clipFn(ctx);
    ctx.fillStyle = hexToRgba(color, alpha);
    ctx.beginPath();
    for (let u = uStart; u <= maxU + pitch; u += pitch) {
      for (let v = vStart; v <= maxV + pitch; v += pitch) {
        const px = cx + u * ca - v * sa;
        const py = cy + u * sa + v * ca;
        if (px < x0 - 10 || px > x1 + 10 || py < y0 - 10 || py > y1 + 10) continue;
        const r = dotRadiusFn(px, py);
        if (r > 0.35) {
          ctx.moveTo(px + r, py);
          ctx.arc(px, py, r, 0, Math.PI * 2);
        }
      }
    }
    ctx.fill();
    ctx.restore();
  }

  function paintRadialBloom(ctx, cx, cy, R, color, pitch, angleDeg, maxR, alpha) {
    paintHalftoneGrid(ctx, {
      x0: Math.max(0, cx - R),
      y0: Math.max(0, cy - R),
      x1: Math.min(1920, cx + R),
      y1: Math.min(1080, cy + R),
      pitch,
      angleDeg,
      color,
      alpha,
      dotRadiusFn(px, py) {
        const d = Math.hypot(px - cx, py - cy);
        if (d >= R) return 0;
        return maxR * Math.pow(1 - d / R, 1.35);
      },
    });
  }

  // Hand-drawn stadium: straight sides, semicircular ends, low-frequency seeded wobble.
  function paintStadium(ctx, x0, y0, x1, y1, rnd, fill) {
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 4 || h <= 4) return;
    const horiz = w >= h;
    const r = (horiz ? h : w) * 0.5;
    const cxm = (x0 + x1) * 0.5;
    const cym = (y0 + y1) * 0.5;
    const half = (horiz ? w : h) * 0.5 - r;
    // Outline as (point, outward normal), walked once around.
    const pts = [];
    const step = 10;
    const push = (px, py, nx, ny) => pts.push([px, py, nx, ny]);
    const arc = (ccx, ccy, a0, a1) => {
      const n = Math.max(8, Math.ceil((Math.abs(a1 - a0) * r) / step));
      for (let i = 0; i < n; i++) {
        const a = a0 + ((a1 - a0) * i) / n;
        push(ccx + r * Math.cos(a), ccy + r * Math.sin(a), Math.cos(a), Math.sin(a));
      }
    };
    const side = (ax, ay, bx, by, nx, ny) => {
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
      for (let i = 0; i < n; i++) push(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, nx, ny);
    };
    if (horiz) {
      side(cxm - half, y0, cxm + half, y0, 0, -1);
      arc(cxm + half, cym, -Math.PI / 2, Math.PI / 2);
      side(cxm + half, y1, cxm - half, y1, 0, 1);
      arc(cxm - half, cym, Math.PI / 2, (3 * Math.PI) / 2);
    } else {
      side(x1, cym - half, x1, cym + half, 1, 0);
      arc(cxm, cym + half, 0, Math.PI);
      side(x0, cym + half, x0, cym - half, -1, 0);
      arc(cxm, cym - half, Math.PI, 2 * Math.PI);
    }
    const n = pts.length;
    const p1 = rnd('stadP1') * Math.PI * 2;
    const p2 = rnd('stadP2') * Math.PI * 2;
    const k1 = 3 + Math.floor(rnd('stadK') * 3);
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const u = (i / n) * Math.PI * 2;
      const d = 5.5 * Math.sin(k1 * u + p1) + 2.5 * Math.sin((k1 * 2 + 1) * u + p2);
      const [px, py, nx, ny] = pts[i];
      if (i === 0) ctx.moveTo(px + nx * d, py + ny * d);
      else ctx.lineTo(px + nx * d, py + ny * d);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function defaultTitle(S, text, opts) {
    const o = opts || {};
    const look = S.look;
    const str = look.capsDisplay ? String(text).toUpperCase() : String(text);
    const a = o.a != null ? o.a : 1;
    if (o.solo) {
      const x = o.x != null ? o.x : 960;
      const y = o.y != null ? o.y : 520;
      const size = Math.max(64, o.size || 88);
      // Exclusive centered V3 title: crisp 2-pass display type with +3,+3 tint shadow,
      // no heroPatch halftone dots, and a thin centered 120px c3 rule 44px below baseline.
      S.label(x, y, str, {
        size,
        c: o.c || 'ink',
        anchor: o.anchor || 'middle',
        font: 'display',
        tracking: look.fonts.displayTracking || '0em',
        a,
        live: o.live,
        hero: false,
        shadow: true,
        shadowOff: 3,
        _kind: 'title',
        _soloTitle: true,
      });
      const ruleY = y + Math.round(size * 0.36) + 44;
      S.line(x - 60, ruleY, x + 60, ruleY, {
        c: 'c3',
        w: 3,
        wobble: 0,
        off: false,
        reg: true,
        a,
        _isTitleDecor: true,
      });
      return;
    }
    const x = o.x != null ? o.x : 960;
    const y = o.y != null ? o.y : 120;
    const size = Math.max(56, o.size || 72);
    // V5 (gemini-v1/v5-redesign/reviews/w1-a/DECISION.md section 2): accent 'pill' (default) = crisp display type
    // with the +3,+3 tint copy and a 220 px c3 Soft Pastel pill bar (padY 7) centred 22 px under the title box.
    // accent false = the V4 hero word (the hero number's three layers: patch, tint copy, front).
    const accent = o.accent === false || o.accent === 'none' || typeof S.tagBody !== 'function' ? false : 'pill';
    const box = S.label(x, y, str, {
      size,
      c: o.c || 'ink',
      anchor: o.anchor || 'middle',
      font: 'display',
      tracking: look.fonts.displayTracking || '0em',
      a,
      live: o.live,
      hero: !accent,
      shadow: Boolean(accent),
      shadowOff: accent ? 3 : undefined,
      _kind: 'title',
    });
    if (accent && box) {
      const cx = box.x + box.w / 2;
      S.tagBody({ x: cx - 110, y: box.y + box.h + 22, w: 220, h: 0 }, { c: o.accentC || 'c3', padX: 0, padY: 7, a, _isTitleDecor: true, id: 'title-accent' });
    }
  }

  const LOOKS = {
    plate: {
      id: 'plate',
      defaultPalettes: ['rose', 'night'],
      fonts: {
        display: "'Space Mono', monospace",
        label: "'Space Mono', monospace",
        labelVideo: "'Space Mono', monospace",
        tabular: "'JetBrains Mono', monospace",
        // Hero numbers: heavy condensed grotesque (ref/hero-number-target.jpg).
        num: "'Big Shoulders Display', sans-serif",
        hand: "'Shantell Sans', cursive, sans-serif",
        mono: "'Space Mono', monospace",
        handWeight: 600, // fonts.css ships Shantell Sans 600 only; 700 would be faux-bold
        displayWeight: 700,
        labelWeight: 700,
        labelVideoWeight: 700,
        tabularWeight: 600,
        numWeight: 900,
        displayTracking: '0.08em',
        labelTracking: '0.08em',
        labelVideoTracking: '0em',
        tabularTracking: '0em',
        labelVideoPreserveCase: true,
        tabularPreserveCase: true,
        numTracking: '0.01em',
      },
      caps: true,
      capsLabel: true,
      capsDisplay: true,
      safeMargin: 110,
      usesInkBox: false, // plate.bg never reads opts.inkBox (it reads opts.figs, the plot boxes)
      screen: { pitch: 14, angle: 18 },
      // V6 v3 lock (docs/branch1/user-visuals-locked.md): oil-pastel at pi = 0.42 (Rose & Night), NO calm band
      // behind figures (figs: []), so text and figures sit straight on textured paper. opts.quiet === true: paper + tooth only.
      pastel: true,
      calmBand: false,
      bg(ctx, pal, rnd, opts) {
        const o = opts || {};
        const R = Ink.riso;
        if (R && typeof R.paintPastelBg === 'function') {
          const seed = o.seed != null ? (o.seed | 0) : 0;
          R.paintPastelBg(ctx, pal, { figs: [], seed, pi: o.pi != null ? o.pi : 0.42, quiet: o.quiet === true });
          return;
        }
        // No engine/riso.js (or no canvas, e.g. a Node VM): plain paper and tooth.
        paintPaperAndGrain(ctx, pal, rnd);
      },
      ornament(S) {
        // Original plate frame geometry, redrawn with the wax crayon pen (V6 v3 lock).
        const P = { pen: 'crayon' };
        // Thick outer hand-drawn frame inset 36 px
        S.rect(36, 36, 1848, 1008, { c: 'ink', w: 6.5, r: 4, wobble: 1.25, ...P });
        // Thin second inner line inset 50 px
        S.rect(50, 50, 1820, 980, { c: 'mute', w: 2.6, r: 2, a: 0.65, wobble: 0.7, ...P });

        // Corner hatch ticks inside the frame (double diagonal strokes)
        const d1 = 22, off = 14;
        const corners = [
          [56, 56, 1, 1],
          [1864, 56, -1, 1],
          [56, 1024, 1, -1],
          [1864, 1024, -1, -1],
        ];
        for (const [cx, cy, sx, sy] of corners) {
          S.line(cx + sx * d1, cy, cx, cy + sy * d1, { c: 'ink', w: 3.8, wobble: 0.5, ...P });
          S.line(cx + sx * (d1 + off), cy, cx, cy + sy * (d1 + off), { c: 'ink', w: 3.8, wobble: 0.5, ...P });
        }

        // Registration targets outside the frame (top-left & bottom-left)
        const targets = [[18, 22], [18, 1058]];
        for (const [tx, ty] of targets) {
          S.circle(tx, ty, 9, { c: 'ink', w: 2.4, overshoot: 0, wobble: 0.25, ...P });
          S.line(tx - 15, ty, tx + 15, ty, { c: 'ink', w: 2.2, wobble: 0.2, ...P });
          S.line(tx, ty - 15, tx, ty + 15, { c: 'ink', w: 2.2, wobble: 0.2, ...P });
        }
      },
      title: defaultTitle,
      num: null,
      tag: null,
    },

    poster: {
      id: 'poster',
      defaultPalettes: ['rose', 'night'],
      fonts: {
        display: "'Big Shoulders Display', sans-serif",
        label: "'Space Grotesk', sans-serif",
        labelVideo: "'Space Mono', monospace",
        tabular: "'JetBrains Mono', monospace",
        num: "'Big Shoulders Display', sans-serif",
        hand: "'Shantell Sans', cursive, sans-serif",
        mono: "'Space Mono', monospace",
        handWeight: 600,
        displayWeight: 900,
        labelWeight: 600,
        labelVideoWeight: 700,
        tabularWeight: 600,
        numWeight: 900,
        displayTracking: '0.01em',
        labelVideoTracking: '0em',
        tabularTracking: '0em',
        labelVideoPreserveCase: true,
        tabularPreserveCase: true,
        numTracking: '0.01em',
      },
      caps: false,
      capsLabel: false,
      capsDisplay: false,
      safeMargin: 70,
      usesInkBox: true, // the disc is placed clear of the scene's ink box
      screen: { pitch: 14, angle: 22 },
      bg(ctx, pal, rnd, opts) {
        paintPaperAndGrain(ctx, pal, rnd);
        if (isQuietBg(opts)) return;
        // One huge disc that comes in from the left, right or bottom edge, most of it off stage.
        // It enters on the side where the scene's ink box (hero, labels, hero number) leaves the
        // most room and stops 36 px short of that box: a disc under the hero number put two dot
        // screens on top of each other (disc + number patch) and they fought. Never the top
        // edge: the opening title sits there. It shows 120 px at least (when the ink box leaves
        // no room) and 340 px at most, so it stays an edge shape.
        const box = (opts && opts.inkBox) || { x: 330, y: 130, w: 1260, h: 820 };
        const room = [
          ['left', box.x],
          ['right', 1920 - (box.x + box.w)],
          ['bottom', 1080 - (box.y + box.h)],
        ].sort((a, b) => b[1] - a[1]);
        // The roomiest side, or (seeded) the next one when it is nearly as roomy.
        const side = room[1][1] >= room[0][1] * 0.75 && rnd('posterPos') > 0.5 ? room[1] : room[0];
        const R = 460 + rnd('posterR') * 140;
        const depth = Math.min(Math.max(side[1] - 36, 120), 340);
        const along = 0.22 + rnd('posterJx') * 0.56;
        const pos = side[0] === 'left'
          ? [depth - R, 1080 * along]
          : side[0] === 'right'
            ? [1920 - depth + R, 1080 * along]
            : [1920 * along, 1080 - depth + R];
        const col = rnd('posterCol') > 0.45 ? pal.c1 : pal.c2;
        paintHalftoneGrid(ctx, {
          x0: Math.max(0, pos[0] - R),
          y0: Math.max(0, pos[1] - R),
          x1: Math.min(1920, pos[0] + R),
          y1: Math.min(1080, pos[1] + R),
          pitch: 14,
          angleDeg: 22,
          color: col,
          alpha: pal.dark ? 0.19 : 0.24,
          dotRadiusFn(px, py) {
            return Math.hypot(px - pos[0], py - pos[1]) <= R ? 3.5 : 0;
          },
        });
      },
      ornament() {},
      title: defaultTitle,
      num: null,
      tag: null,
    },
  };

  // Look-building helpers, shared with engine/parked.js (and any look added later).
  Ink._lookKit = {
    hexToRgba, paintPaperAndGrain, isQuietBg, paintHalftoneGrid, paintRadialBloom,
    paintStadium, roundRectPath, defaultTitle,
  };

  Ink._palettes = PALETTES;
  Ink._looks = LOOKS;
  Ink.defaultLook = DEFAULT_LOOK;
  Ink.defaultPalette = DEFAULT_PAL;

  // An unknown or parked name never throws: one console.warn per name, then the default.
  const warned = {};
  function fallback(kind, id, def) {
    const k = kind + ':' + id;
    if (!warned[k]) {
      warned[k] = true;
      if (typeof console !== 'undefined' && console.warn) {
        console.warn(`Inkpress: ${kind} "${id}" is not loaded (unknown, or parked in engine/parked.js); using "${def}".`);
      }
    }
    return def;
  }

  // Ink.palette(id) looks one up; Ink.palette({id, ...}) registers one (same for Ink.look).
  Ink.palette = function (defOrId) {
    if (defOrId && typeof defOrId === 'object') {
      if (!defOrId.id) throw new Error('Ink.palette requires { id, paper, ink, ... }');
      PALETTES[defOrId.id] = defOrId;
      return defOrId;
    }
    return PALETTES[defOrId] || PALETTES[fallback('palette', defOrId, DEFAULT_PAL)];
  };
  Ink.look = function (defOrId) {
    if (defOrId && typeof defOrId === 'object') {
      if (!defOrId.id || typeof defOrId.bg !== 'function') throw new Error('Ink.look requires { id, fonts, bg, ... }');
      LOOKS[defOrId.id] = defOrId;
      return defOrId;
    }
    return LOOKS[defOrId] || LOOKS[fallback('look', defOrId, DEFAULT_LOOK)];
  };
  Ink.palettes = function () {
    return Object.keys(PALETTES);
  };
  Ink.looks = function () {
    return Object.keys(LOOKS);
  };
})(typeof window !== 'undefined' ? window : globalThis);
