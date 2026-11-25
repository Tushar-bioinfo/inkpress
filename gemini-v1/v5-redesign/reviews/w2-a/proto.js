// W2-A Stage 1 prototype layer (NOT engine code). Three candidate V5 treatments (A / B / C) for the Ink.cue
// overlays that the atlas flagged: glow, spotlight, annotate, travel. Everything is drawn through the live
// engine (S.* and Ink.micro.* with the Wave 1 APIs): palette tokens only, seeded, no filters, no Math.random.
// Each scene is a frozen frame (cue strength p given), so A / B / C compare like for like in rose and night.
(function (global) {
  'use strict';
  const P = (global.W2A = {});
  const M = () => Ink.micro;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const WITHIN = { x: 74, y: 74, w: 1772, h: 932 };

  // ---------- shared bits ----------
  const center = (b) => [b.x + b.w / 2, b.y + b.h / 2];
  const grow = (b, px, py) => ({ x: b.x - px, y: b.y - (py == null ? px : py), w: b.w + 2 * px, h: b.h + 2 * (py == null ? px : py) });
  const scaleBox = (b, k) => { const [cx, cy] = center(b); return { x: cx - b.w * k / 2, y: cy - b.h * k / 2, w: b.w * k, h: b.h * k }; };
  function header(S, key, name, verb) {
    M().beginFrame(S, { within: WITHIN });   // fresh label registry per frame (else a redraw collides with itself)
    S.label(110, 104, `${key} · ${name}`, { size: 44, font: 'display', anchor: 'start', preserveCase: true });
  }
  // A card = Soft Pastel stock (S.plotBox) + one word. `live` lights the rim (C1 ladder) and the word.
  function card(S, b, text, o) {
    o = o || {};
    S.plotBox(b.x, b.y, b.w, b.h, { seed: o.seed || 7, live: o.live || undefined, focusTok: o.tok || 'c3' });
    const [cx, cy] = center(b);
    S.g({ live: o.live || 0 }, () => S.label(cx, cy, text, { size: o.size || 46, c: o.c || 'ink', preserveCase: true }));
  }
  // Overlay marks must never dim with the rest of the frame: they are the focus.
  const keep = (S, fn) => S.g({ dim: false }, fn);

  // ======================================================================================
  // GROUP 1 · glow + spotlight
  // ======================================================================================
  // How each option lights ONE target. kind: 'card' | 'pip' | 'tag' | 'math'. `draw(live)` draws the target itself.
  // A · NEON ONLY: just the Wave 1 C1 ladder (live) on the target; everything else dims to 0.45 by the engine.
  // B · NEON + FOCUS FRAME: A + the W1 micro.marker 'focus' frame (crisp ink frame + crayon drop strips) on
  //     containers, the W1 wax 'underline' bar under small objects.
  // C · NEON + PASTEL STAGE: A + a Soft Pastel plate (the S.tag pill body, c3 tint, plate shadow) behind the
  //     target, so the lit thing stands on its own little stage.
  const LIGHT = {
    A(S, kind, box, p, draw) { draw(p); },
    B(S, kind, box, p, draw) {
      draw(p);
      keep(S, () => {
        if (kind === 'card') M().marker(S, grow(box, 10), { kind: 'focus', c: 'c3', a: p, draw: p, within: WITHIN });
        else M().marker(S, box, { kind: 'underline', c: 'c3', a: p, draw: p, within: WITHIN });
      });
    },
    C(S, kind, box, p, draw) {
      keep(S, () => {
        const pad = kind === 'card' ? 26 : kind === 'pip' ? 20 : 18;
        const round = kind === 'pip';
        S.tagBody(box, { c: 'c3', padX: pad, padY: pad, r: round ? (box.w / 2 + pad) : (kind === 'card' ? 30 : undefined), a: p, live: 0 });
      });
      draw(p);
    },
  };

  P.glowScene = function (key, name) {
    const L = LIGHT[key];
    return {
      id: 'w2a-glow-' + key, dur: 1, seed: 31, static: true,
      draw(S) {
        header(S, key, name, 'CUE: GLOW');
        // containers: the active card glows, the idle card dims
        const act = { x: 130, y: 210, w: 520, h: 300 }, idle = { x: 760, y: 210, w: 520, h: 300 };
        L(S, 'card', act, 1, (p) => card(S, act, 'ACTIVE NODE', { live: p, seed: 11 }));
        card(S, idle, 'IDLE NODE', { seed: 12 });
        // standalone bodies: an active and an idle pip
        const pa = { x: 1430 - 60, y: 330 - 60, w: 120, h: 120 };
        L(S, 'pip', pa, 1, (p) => S.g({ live: p }, () => S.pip(1430, 330, 60, { c: 'c1', seed: 21 })));
        S.pip(1680, 330, 60, { c: 'c2', seed: 22 });
        S.label(1430, 460, 'ON', { size: 38 });
        S.label(1680, 460, 'OFF', { size: 38 });
        // ramp: the same glow at cue strength p = 0.25 / 0.6 / 1
        S.label(560, 610, 'RAMP  p', { size: 36, c: 'mute' });
        [0.25, 0.6, 1].forEach((p, i) => {
          const x = 260 + i * 300, y = 740;
          const tb = { x: x - 92, y: y - 34, w: 184, h: 68 };
          L(S, 'tag', tb, p, (q) => S.tag(x, y, 'TOKEN', { c: 'c1', size: 42, live: q }));
          S.label(x, 860, p.toFixed(2), { size: 36, c: 'mute', font: 'num' });
        });
        // standalone formula glows (KaTeX: night lit glyphs, rose hue pool)
        const mb = { x: 1290, y: 660, w: 400, h: 150 };
        L(S, 'math', mb, 1, (p) => S.g({ live: p }, () => S.math(1490, 735, 'p_i = \\dfrac{e^{z_i}}{\\sum_j e^{z_j}}', { size: 64, live: p })));
        S.label(960, 985, 'GLOW · REST DIMS TO 0.45 · NO RINGS · NO FILTERS', { size: 34, c: 'mute' });
      },
    };
  };

  P.spotScene = function (key, name) {
    const L = LIGHT[key];
    const PUSH = 1.12;
    return {
      id: 'w2a-spot-' + key, dur: 1, seed: 32, static: true,
      draw(S) {
        header(S, key, name, 'CUE: SPOTLIGHT');
        const cards = [
          { b: { x: 150, y: 230, w: 460, h: 270 }, t: 'LAYER 1' },
          { b: { x: 730, y: 230, w: 460, h: 270 }, t: 'ATTENTION', hit: true },
          { b: { x: 1310, y: 230, w: 460, h: 270 }, t: 'LAYER 3' },
        ];
        cards.forEach((c, i) => {
          if (!c.hit) { card(S, c.b, c.t, { seed: 40 + i }); return; }
          const pb = scaleBox(c.b, PUSH);
          L(S, 'card', pb, 1, (p) => card(S, pb, c.t, { live: p, seed: 40 + i, size: 50 }));
        });
        // standalone tokens: spotlight one word in a row
        const words = [['THE', 420], ['CAT', 760], ['SAT', 1100], ['ON', 1420]];
        words.forEach(([w, x]) => {
          if (w !== 'CAT') { S.tag(x, 760, w, { c: 'c2', size: 46 }); return; }
          const tb = { x: x - 70 * PUSH, y: 760 - 36 * PUSH, w: 140 * PUSH, h: 72 * PUSH };
          L(S, 'tag', tb, 1, (p) => S.g({ x, y: 760, scale: PUSH }, () => S.tag(0, 0, w, { c: 'c1', size: 46, live: p })));
        });
        S.label(960, 985, `SPOTLIGHT · PUSH ${PUSH} · SAME DIM 0.45 IN ROSE AND NIGHT`, { size: 34, c: 'mute' });
      },
    };
  };

  // ======================================================================================
  // GROUP 2 · annotate + travel
  // ======================================================================================
  // ANNOTATE
  // A · PAPER PILL CALLOUT: W1 micro.leader with `within` + its paper knockout pill (c3 rim, ink text). No accent.
  // B · PASTEL TAG CALLOUT: the note is an S.tag Soft Pastel pill; a straight 4 px c3 leader lands on its edge;
  //     the target gets the W1 wax 'underline'.
  // C · LIT CALLOUT: A's paper pill leader, and the target lights (C1 ladder); the rest of the frame dims.
  function annotate(S, key, tb, text, pos, o) {
    o = o || {};
    const math = Boolean(o.math);
    keep(S, () => {
      if (key === 'B') {
        const tag = S.tag(pos[0], pos[1], text, { c: 'c3', size: 44, math, preserveCase: true });
        const end = Math.abs(pos[1] - (tb.y + tb.h / 2)) > Math.abs(pos[0] - (tb.x + tb.w / 2)) * 0.6
          ? (pos[1] < tb.y ? tag.anchors.bottom : tag.anchors.top)
          : (pos[0] > tb.x + tb.w ? tag.anchors.left : tag.anchors.right);
        M().leader(S, tb, [end[0], end[1] + (pos[1] < tb.y ? 4 : pos[1] > tb.y + tb.h ? -4 : 0)], { c: 'c3', label: null, within: WITHIN });
        M().marker(S, tb, { kind: 'underline', c: 'c3', within: WITHIN });
      } else {
        M().leader(S, tb, pos, {
          c: 'c3', labelC: 'ink', label: text, math, size: 44, within: WITHIN,
          knockout: { rimC: 'c3', rimW: 2.4, padX: 16, padY: 8 },
        });
      }
    });
  }

  P.annotateScene = function (key, name) {
    return {
      id: 'w2a-ann-' + key, dur: 1, seed: 33, static: true,
      draw(S) {
        header(S, key, name, 'CUE: ANNOTATE');
        const left = { x: 150, y: 330, w: 420, h: 220 }, mid = { x: 750, y: 330, w: 420, h: 220 }, right = { x: 1350, y: 330, w: 420, h: 220 };
        const lit = key === 'C' ? 1 : 0;
        card(S, left, 'INPUT', { seed: 51 });
        card(S, mid, 'w = 0.84', { seed: 52, live: lit, size: 50 });
        card(S, right, 'OUTPUT', { seed: 53 });
        annotate(S, key, mid, 'KEY WEIGHT', [960, 215]);
        // standalone body with a math note to the side
        const pip = { x: 520 - 46, y: 790 - 46, w: 92, h: 92 };
        S.g({ live: lit }, () => S.pip(520, 790, 46, { c: 'c1', seed: 54 }));
        S.pip(1500, 790, 46, { c: 'c2', seed: 55 });
        S.label(1500, 890, 'IDLE', { size: 36, c: 'mute' });
        annotate(S, key, pip, '\\sigma(z) = 0.89', [930, 790], { math: true });
        S.label(960, 985, 'BOUNDED LEADER (within) · CLEAR OF CARDS · 44 PX NOTE', { size: 34, c: 'mute' });
      },
    };
  };

  // TRAVEL (user note: too small, too fast, Y hard to see)
  // A · BADGE IS THE TOKEN: the carried value rides as an S.tag pill (56 px) on a dashed guide; a tapering wake
  //     of crayon pips trails it; arrival lights the target rim (C1 ladder) and lands the pill on the card.
  // B · PACKET + FLAG: a 30 px crayon packet on a paper ring, a paper knockout flag above it (c3 rim, 54 px);
  //     a tapered crayon ribbon wake; arrival = W1 micro.marker 'focus' frame on the target.
  // C · LIT WIRE: a solid wire between the cards; the travelled part turns c3 and glows (S.focusGlow on the path);
  //     the head is a small crayon bead with the value on a pill riding just above the wire; arrival lights the rim.
  // Proposed timing for all three: dur 0.8 s -> 1.4 s (io), 0.35 s arrival hold.
  function quad(p0, c, p1) {
    return (u) => { const t = clamp(u, 0, 1), m = 1 - t; return [m * m * p0[0] + 2 * m * t * c[0] + t * t * p1[0], m * m * p0[1] + 2 * m * t * c[1] + t * t * p1[1]]; };
  }
  function lane(S, key, src, dst, srcT, dstT, carry, u, seed) {
    const p0 = [src.x + src.w + 14, src.y + src.h / 2], p1 = [dst.x - 14, dst.y + dst.h / 2];
    const ctrl = [(p0[0] + p1[0]) / 2, Math.min(p0[1], p1[1]) - 130];
    const at = quad(p0, ctrl, p1);
    const arrive = clamp((u - 0.86) / 0.14, 0, 1);
    const guide = []; for (let i = 0; i <= 40; i++) guide.push(at(i / 40));
    const done = []; for (let i = 0; i <= 40; i++) done.push(at(u * i / 40));
    const [hx, hy] = at(u);
    const live = key === 'B' ? 0 : arrive;
    card(S, src, srcT, { seed, c: 'ink' });
    keep(S, () => {
      card(S, dst, dstT, { seed: seed + 1, live: live || 0 });
      if (key === 'A') {
        S.path(guide, { c: 'mute', w: 4, dash: [10, 12], a: 0.7, wobble: 0, off: false, reg: true });
        for (let k = 8; k >= 1; k--) {
          const uu = u - k * 0.032;
          if (uu <= 0.01) continue;
          const [tx, ty] = at(uu);
          S.pip(tx, ty, Math.max(5, 20 - k * 1.9), { c: 'c3', a: clamp(1 - k * 0.1, 0.15, 1), seed: seed + 10 + k });
        }
        if (arrive < 0.6) S.tag(hx, hy, carry, { c: 'c3', size: 56, preserveCase: true });
        if (arrive > 0) {
          const [cx] = center(dst);
          S.tag(cx, dst.y + dst.h + 60, carry, { c: 'c3', size: 64, preserveCase: true, a: Math.min(1, arrive * 1.4) });
        }
      } else if (key === 'B') {
        S.path(guide, { c: 'mute', w: 3, dash: [6, 10], a: 0.55, wobble: 0, off: false, reg: true });
        // tapered crayon ribbon over the last stretch behind the head
        const u0 = Math.max(0.02, u - 0.32), N = 22, L = [], R = [];
        for (let i = 0; i <= N; i++) {
          const uu = u0 + (u - u0) * i / N, [x, y] = at(uu), [x2, y2] = at(Math.min(1, uu + 0.01));
          const dx = x2 - x, dy = y2 - y, d = Math.hypot(dx, dy) || 1, half = 2 + 13 * (i / N);
          L.push([x - dy / d * half, y + dx / d * half]); R.push([x + dy / d * half, y - dx / d * half]);
        }
        if (u > 0.05) S.crayon(L.concat(R.reverse()), { c: 'c3', seed: seed + 20 });
        if (arrive < 0.6) {
          S.pip(hx, hy, 38, { c: 'paper', seed: seed + 21 });
          S.pip(hx, hy, 30, { c: 'c3', seed: seed + 22 });
          S.line(hx, hy - 40, hx, hy - 64, { c: 'ink', w: 4, wobble: 0, off: false, reg: true, noCut: true });
          M().label(S, carry, [hx, hy - 100], { size: 54, c: 'ink', anchor: 'middle', fixed: true, knockoutPill: { padX: 18, padY: 8, rimC: 'c3', rimW: 2.4 } });
        }
        if (arrive > 0) {
          M().marker(S, grow(dst, 8), { kind: 'focus', c: 'c3', a: arrive, draw: arrive, within: WITHIN });
          const [cx] = center(dst);
          M().label(S, carry, [cx, dst.y + dst.h + 70], { size: 60, c: 'ink', anchor: 'middle', fixed: true, a: Math.min(1, arrive * 1.4), knockoutPill: { padX: 18, padY: 8, rimC: 'c3', rimW: 2.4 } });
        }
      } else {
        S.path(guide, { c: 'mute', w: 6, a: 0.55, wobble: 0, off: false, reg: true });
        S.path(done, { c: 'c3', w: 6, wobble: 0, off: false, reg: true });
        S.focusGlow(done, { tok: 'c3', live: 0.85 });
        const flag = key === 'CF';   // picked: C's lit wire + B's paper flag (stem + paper knockout pill, c3 rim)
        const flagPill = { padX: 18, padY: 8, rimC: 'c3', rimW: 2.4 };
        if (arrive < 0.6) {
          if (flag) {
            S.line(hx, hy - 22, hx, hy - 50, { c: 'ink', w: 4, wobble: 0, off: false, reg: true, noCut: true });
            M().label(S, carry, [hx, hy - 88], { size: 54, c: 'ink', anchor: 'middle', fixed: true, knockoutPill: flagPill });
          } else {
            S.tag(hx, hy - 58, carry, { c: 'c3', size: 56, preserveCase: true });
          }
          S.pip(hx, hy, 20, { c: 'paper', seed: seed + 31 }); S.pip(hx, hy, 14, { c: 'c3', seed: seed + 30 });
        }
        if (arrive > 0) {
          const [cx] = center(dst);
          const la = Math.min(1, arrive * 1.4);
          if (flag) M().label(S, carry, [cx, dst.y + dst.h + 70], { size: 60, c: 'ink', anchor: 'middle', fixed: true, a: la, knockoutPill: flagPill });
          else S.tag(cx, dst.y + dst.h + 60, carry, { c: 'c3', size: 64, preserveCase: true, a: la });
        }
      }
    });
  }

  P.travelScene = function (key, name) {
    return {
      id: 'w2a-travel-' + key, dur: 1, seed: 34, static: true,
      draw(S) {
        header(S, key[0], name, 'CUE: TRAVEL');
        lane(S, key, { x: 130, y: 260, w: 340, h: 190 }, { x: 1450, y: 260, w: 340, h: 190 }, 'SOURCE', 'TARGET', 'p = 0.78', 0.52, 61);
        S.label(960, 470, 'MID-FLIGHT  u = 0.52', { size: 34, c: 'mute' });
        lane(S, key, { x: 130, y: 640, w: 340, h: 190 }, { x: 1450, y: 640, w: 340, h: 190 }, 'x', 'ŷ', 'Y', 0.97, 71);
        S.label(960, 850, 'ARRIVAL  u = 0.97', { size: 34, c: 'mute' });
        S.label(960, 985, 'DUR 0.8 S → 1.4 S · CARRY ≥ 48 PX ON A PILL', { size: 34, c: 'mute' });
      },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
