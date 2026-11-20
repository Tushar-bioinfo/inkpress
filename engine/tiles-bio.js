(function (global) {
  'use strict';

  const Ink = (global.Ink = global.Ink || {});
  Ink.detail = Ink.detail || {};

  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const seg = (q, a, b) => clamp((q - a) / (b - a), 0, 1);
  const mix = (a, b, t) => a + (b - a) * t;

  const BASE_COL = { A: 'cat1', T: 'cat2', U: 'cat2', G: 'cat3', C: 'cat4' };
  const PURINE = new Set(['A', 'G']);
  const BEAD_COLS = ['cat1', 'cat4', 'cat2', 'cat3'];

  function makeRng(seed) {
    let a = ((seed == null ? 5 : seed) >>> 0) || 1;
    return function next() {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function ellPts(cx, cy, rx, ry, ang, n, jit, rnd) {
    const c = Math.cos(ang || 0);
    const s = Math.sin(ang || 0);
    const k = n || 24;
    const out = [];
    for (let i = 0; i < k; i++) {
      const t = (TAU * i) / k;
      const q = jit && rnd ? 1 + (rnd() - 0.5) * jit : 1;
      const x = rx * q * Math.cos(t);
      const y = ry * q * Math.sin(t);
      out.push([cx + x * c - y * s, cy + x * s + y * c]);
    }
    return out;
  }

  // Base code: the four category shades at full strength (they differ in lightness as well as hue, so A, T/U, G, C
  // part in greyscale too), plus the textbook cue: a purine rung (A, G) is longer than its pyrimidine partner.
  function baseStyle(base) {
    const ch = String(base || 'A').toUpperCase();
    const tok = BASE_COL[ch] || 'cat1';
    return { tok, fillAlpha: 0.94, border: tok, bw: 2.0, backPaper: true, purine: PURINE.has(ch) };
  }

  // Standard genetic code (all 64 RNA codons -> 20 three-letter amino acids or null for stop).
  const CODON_TABLE = {
    UUU: 'Phe', UUC: 'Phe', UUA: 'Leu', UUG: 'Leu',
    UCU: 'Ser', UCC: 'Ser', UCA: 'Ser', UCG: 'Ser',
    UAU: 'Tyr', UAC: 'Tyr', UAA: null,  UAG: null,
    UGU: 'Cys', UGC: 'Cys', UGA: null,  UGG: 'Trp',
    CUU: 'Leu', CUC: 'Leu', CUA: 'Leu', CUG: 'Leu',
    CCU: 'Pro', CCC: 'Pro', CCA: 'Pro', CCG: 'Pro',
    CAU: 'His', CAC: 'His', CAA: 'Gln', CAG: 'Gln',
    CGU: 'Arg', CGC: 'Arg', CGA: 'Arg', CGG: 'Arg',
    AUU: 'Ile', AUC: 'Ile', AUA: 'Ile', AUG: 'Met',
    ACU: 'Thr', ACC: 'Thr', ACA: 'Thr', ACG: 'Thr',
    AAU: 'Asn', AAC: 'Asn', AAA: 'Lys', AAG: 'Lys',
    AGU: 'Ser', AGC: 'Ser', AGA: 'Arg', AGG: 'Arg',
    GUU: 'Val', GUC: 'Val', GUA: 'Val', GUG: 'Val',
    GCU: 'Ala', GCC: 'Ala', GCA: 'Ala', GCG: 'Ala',
    GAU: 'Asp', GAC: 'Asp', GAA: 'Glu', GAG: 'Glu',
    GGU: 'Gly', GGC: 'Gly', GGA: 'Gly', GGG: 'Gly',
  };

  const COMPLEMENT = { A: 'T', T: 'A', G: 'C', C: 'G' };

  function cleanSeq(raw, allowedRe, what) {
    const s = String(raw == null ? '' : raw).toUpperCase().replace(/\s+/g, '');
    if (!s) throw new Error(`${what}: empty sequence`);
    for (let i = 0; i < s.length; i++) {
      if (!allowedRe.test(s[i])) throw new Error(`${what}: unexpected base "${s[i]}"`);
    }
    return s;
  }

  Ink.genetic = {
    complement(dna) {
      const s = cleanSeq(dna, /^[ACGT]$/, 'complement');
      let out = '';
      for (let i = 0; i < s.length; i++) out += COMPLEMENT[s[i]];
      return out;
    },
    transcribe(dna) {
      const s = cleanSeq(dna, /^[ACGT]$/, 'transcribe');
      return s.replace(/T/g, 'U');
    },
    translate(rna) {
      const s = cleanSeq(rna, /^[ACGTU]$/, 'translate').replace(/T/g, 'U');
      const out = [];
      for (let i = 0; i + 3 <= s.length; i += 3) {
        const aa = CODON_TABLE[s.slice(i, i + 3)];
        if (aa === null) break;
        out.push(aa);
      }
      return out;
    },
  };

  function minFontOf(ctxOrOpts) {
    return Math.max(34, ctxOrOpts && ctxOrOpts.minFont != null ? Number(ctxOrOpts.minFont) : 34);
  }

  function resolveDnaSeq(p, ctx) {
    const sub = (p && p.subject) || (ctx && ctx.subject);
    const raw = p && p.seq != null ? p.seq : (sub && sub.dna ? sub.dna : 'ATGGCC');
    return cleanSeq(raw, /^[ACGT]$/, 'helix.seq');
  }

  function resolveRnaSeq(p, ctx) {
    const sub = (p && p.subject) || (ctx && ctx.subject);
    if (p && p.seq != null) return cleanSeq(p.seq, /^[ACGU]$/, 'strand.seq');
    if (sub && sub.rna) return cleanSeq(sub.rna, /^[ACGU]$/, 'subject.rna');
    if (sub && sub.dna) return Ink.genetic.transcribe(sub.dna);
    return 'AUGGCC';
  }

  function resolveProteinSeq(p, ctx) {
    const sub = (p && p.subject) || (ctx && ctx.subject);
    if (p && Array.isArray(p.seq) && p.seq.length) return p.seq.slice(0, 6);
    if (sub && sub.dna) {
      const aa = Ink.genetic.translate(Ink.genetic.transcribe(sub.dna));
      if (aa.length) return aa.slice(0, 6);
    }
    if (sub && sub.rna) {
      const aa = Ink.genetic.translate(sub.rna);
      if (aa.length) return aa.slice(0, 6);
    }
    return ['Met', 'Ala', 'Trp'];
  }

  function drawBaseBar(S, x, y0, y1, barW, base, isDark, pDraw) {
    const top = Math.min(y0, y1);
    const len = Math.abs(y1 - y0);
    if (len < 1 || pDraw <= 0.005) return;
    const hCur = len * clamp(pDraw, 0, 1);
    const yCur = y1 >= y0 ? top : y0 - hCur;
    const st = baseStyle(base, isDark);
    const r = Math.min(barW * 0.42, hCur * 0.35);
    if (st.backPaper) {
      S.rect(x - barW / 2, yCur, barW, hCur, {
        r, w: 0, fill: 'solid', fc: 'paper', fillAlpha: 0.96, wobble: 0,
      });
    }
    S.rect(x - barW / 2, yCur, barW, hCur, {
      r, c: st.border, w: st.bw, fill: 'solid', fc: st.tok, fillAlpha: st.fillAlpha, wobble: 0.15,
    });
  }

  // ---------- 1. helix (DNA double helix) ----------
  function helixGeom(box, opts) {
    const o = opts || {};
    const seq = resolveDnaSeq(o, o);
    const comp = Ink.genetic.complement(seq);
    const n = seq.length;
    const openFrac = clamp(Number(o.open || 0), 0, 1);
    const mf = minFontOf(o);
    const L = Math.max(mf, Math.min(40, Math.round(0.13 * box.h)));

    const letterY = box.y + box.h - L * 0.50;
    const letterTop = letterY - 0.48 * L;
    const topPad = Math.max(5, 0.04 * box.h);
    const letterGap = Math.max(17, 0.48 * L);
    const frontW = clamp(box.h * 0.036, 6.5, 11.5);
    const backW = frontW * 0.65;
    const rungW = clamp(box.h * 0.036, 6, 10.5);

    const helixTop = box.y + topPad;
    const helixBot = letterTop - letterGap;
    const cy = (helixTop + helixBot) / 2;
    const amp = Math.min(0.32 * box.h, Math.max(18, (helixBot - helixTop) / 2 - frontW / 2));

    const span = 0.92 * box.w;
    const x0 = box.x + (box.w - span) / 2;
    const rungSpan = 0.84 * box.w;
    const rungStart = box.x + (box.w - rungSpan) / 2;
    const minPitch = 1.08 * mf;
    const maxBases = Math.max(1, Math.floor(rungSpan / minPitch) + 1);
    const showLetters = n <= maxBases;

    const uSplit = 1 - openFrac;
    const ph = TAU * 0.38;
    const turns = n <= 5 ? 0.95 : n <= 9 ? 1.15 : Math.min(2.2, n / 10.5);
    const dTheta = turns * TAU;

    const baseUs = [];
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) : 0.5;
      const bx = rungStart + t * rungSpan;
      baseUs.push((bx - x0) / span);
    }

    // Pick phase so both ends stay wide open and every base pair avoids a crossing.
    let bestPhi0 = 0.42 * Math.PI;
    let bestScore = -1;
    for (let p = 0; p < 120; p++) {
      const phi = (TAU * p) / 120;
      const sep0 = Math.abs(Math.sin(phi) - Math.sin(phi + ph));
      const sep1 = Math.abs(Math.sin(phi + dTheta) - Math.sin(phi + dTheta + ph));
      if (Math.min(sep0, sep1) < 1.15) continue;
      let minSep = Infinity;
      for (let i = 0; i < baseUs.length; i++) {
        const u = baseUs[i];
        const s = Math.abs(Math.sin(phi + dTheta * u) - Math.sin(phi + dTheta * u + ph));
        if (s < minSep) minSep = s;
      }
      if (minSep > bestScore) {
        bestScore = minSep;
        bestPhi0 = phi;
      }
    }

    const xOf = (u) => x0 + u * span;
    const openBlend = (u) => (openFrac <= 0.001 || u <= uSplit ? 0 : clamp((u - uSplit) / Math.max(0.14, openFrac * 0.45), 0, 1));
    const yA = (u) => {
      const w = openBlend(u);
      const yWave = cy - amp * Math.sin(bestPhi0 + dTheta * u);
      return mix(yWave, cy - amp * 0.96, w * w * (3 - 2 * w));
    };
    const yB = (u) => {
      const w = openBlend(u);
      const yWave = cy + amp * Math.sin(bestPhi0 + dTheta * u + ph - Math.PI);
      // Mirror phase notation cleanly: detail2 uses sin(kx) & sin(kx + ph) -> keep yB = cy - amp * sin(bestPhi0 + dTheta*u + ph)
      return mix(cy - amp * Math.sin(bestPhi0 + dTheta * u + ph), cy + amp * 0.96, w * w * (3 - 2 * w));
    };
    // Keep z consistently opposite in crossings when using y1 = cy - amp*sin(t), y2 = cy - amp*sin(t + ph)
    const zA = (u) => (openBlend(u) > 0.25 ? 1 : Math.cos(bestPhi0 + dTheta * u));
    const zB = (u) => (openBlend(u) > 0.25 ? 1 : Math.cos(bestPhi0 + dTheta * u + ph));

    const parts = {};
    const backPts1 = [];
    const backPts2 = [];
    for (let k = 0; k <= 24; k++) {
      const u = k / 24;
      backPts1.push([xOf(u), yA(u)]);
      backPts2.push([xOf(u), yB(u)]);
    }
    parts['backbone-1'] = { cx: x0 + span / 2, cy, pts: backPts1, box: { x: x0, y: cy - amp, w: span, h: 2 * amp } };
    parts['backbone-2'] = { cx: x0 + span / 2, cy, pts: backPts2, box: { x: x0, y: cy - amp, w: span, h: 2 * amp } };

    const rungs = baseUs.map((u, i) => {
      const bx = xOf(u);
      const ya = yA(u);
      const yb = yB(u);
      const dir = yb >= ya ? 1 : -1;
      const spanY = Math.abs(yb - ya);
      const inset = Math.min(spanY * 0.07, frontW * 0.30);
      const yaIn = ya + dir * inset;
      const ybIn = yb - dir * inset;
      const avail = Math.max(0, Math.abs(ybIn - yaIn));
      const isOpen = openFrac > 0.001 && u > uSplit + 0.04;
      const cBase = seq[i];
      const tBase = comp[i];
      const cPur = PURINE.has(cBase);
      const tPur = PURINE.has(tBase);

      let cBar = null;
      let tBar = null;
      let hBonds = 0;
      const hDots = [];

      if (avail > 2) {
        if (isOpen) {
          const cFrac = cPur ? 0.36 : 0.26;
          const tFrac = tPur ? 0.36 : 0.26;
          cBar = { x: bx, y0: yaIn, y1: yaIn + dir * avail * cFrac, base: cBase };
          tBar = { x: bx, y0: ybIn, y1: ybIn - dir * avail * tFrac, base: tBase };
        } else {
          const hGap = clamp(avail * 0.16, 5.2, 15);
          const barTotal = Math.max(4, avail - hGap);
          const cFrac = cPur ? 0.58 : 0.42;
          const tFrac = tPur ? 0.58 : 0.42;
          const cLen = barTotal * cFrac;
          const tLen = barTotal * tFrac;
          const cEnd = yaIn + dir * cLen;
          const tEnd = ybIn - dir * tLen;
          cBar = { x: bx, y0: yaIn, y1: cEnd, base: cBase };
          tBar = { x: bx, y0: ybIn, y1: tEnd, base: tBase };
          hBonds = cBase === 'G' || cBase === 'C' ? 3 : 2;
          const ym = (cEnd + tEnd) * 0.5;
          const dotStep = Math.min(5.2, Math.abs(tEnd - cEnd) / (hBonds + 0.4));
          const dotR = clamp(Math.min(box.h * 0.007, dotStep * 0.36), 1.35, 2.2);
          for (let q = 0; q < hBonds; q++) {
            hDots.push({ x: bx, y: ym + (q - (hBonds - 1) / 2) * dotStep, r: dotR });
          }
        }
      }

      const id = `pair-${String(i + 1).padStart(2, '0')}`;
      parts[id] = {
        cx: bx,
        cy: (ya + yb) * 0.5,
        box: { x: bx - rungW * 0.6, y: Math.min(ya, yb), w: rungW * 1.2, h: Math.max(1, spanY) },
        base: cBase,
        comp: tBase,
        hBonds,
        open: isOpen,
      };
      if (cBar) {
        parts[`${id}/coding`] = {
          cx: bx,
          cy: (cBar.y0 + cBar.y1) * 0.5,
          box: { x: bx - rungW * 0.5, y: Math.min(cBar.y0, cBar.y1), w: rungW, h: Math.abs(cBar.y1 - cBar.y0) },
          base: cBase,
        };
      }
      if (tBar) {
        parts[`${id}/template`] = {
          cx: bx,
          cy: (tBar.y0 + tBar.y1) * 0.5,
          box: { x: bx - rungW * 0.5, y: Math.min(tBar.y0, tBar.y1), w: rungW, h: Math.abs(tBar.y1 - tBar.y0) },
          base: tBase,
        };
      }

      return { i, u, x: bx, ya, yb, cBase, tBase, cBar, tBar, hDots, hBonds, isOpen };
    });

    return {
      box, seq, comp, n, openFrac, mf, L, showLetters, maxBases,
      x0, span, cy, amp, yA, yB, zA, zB, xOf,
      frontW, backW, rungW, letterY, rungs, parts,
    };
  }

  Ink.detail.helix = function drawHelix(S, box, opts) {
    const o = opts || {};
    const g = helixGeom(box, o);
    const progress = clamp(o.q == null ? 1 : o.q, 0, 1);
    const isDark = Boolean(S && S.pal && S.pal.dark);
    if (progress <= 0.002) return { parts: g.parts };

    if (!g.showLetters && typeof S.issue === 'function') {
      S.issue(`helix: at most ${g.maxBases} bases at this size`, `use at most ${g.maxBases} bases, or draw the tile larger`);
    }

    const qStrands = seg(progress, 0, 0.38);
    const collectRuns = (yf, zf, front) => {
      const out = [];
      let cur = [];
      const steps = 72;
      const uMax = Math.min(1, qStrands);
      for (let i = 0; i <= steps; i++) {
        const u = (i / steps) * uMax;
        if (u > 0 && u < uMax - 1e-6 && ((zf(u) > 0) !== (zf(Math.max(0, u - 1 / steps)) > 0))) {
          cur.push([g.xOf(u), yf(u)]);
          if (cur.length > 1) out.push(cur);
          cur = [[g.xOf(u), yf(u)]];
          continue;
        }
        if ((zf(u) > 0) === front) {
          cur.push([g.xOf(u), yf(u)]);
        } else if (cur.length) {
          if (cur.length > 1) out.push(cur);
          cur = [];
        }
      }
      if (cur.length > 1) out.push(cur);
      return out;
    };

    const beadR = clamp(g.frontW * 0.40, 2.6, 4.8);
    const beadStep = clamp(g.span / Math.max(8, g.n * 2), 14, 28);

    S.g({ reg: true }, () => {
      // 1. Back strand segments at alpha 0.35 (depth cue without knocking out rungs)
      if (qStrands > 0.005) {
        collectRuns(g.yA, g.zA, false).forEach((r) => S.path(r, { c: 'ink', w: g.backW, wobble: 0.3, a: 0.35 }));
        collectRuns(g.yB, g.zB, false).forEach((r) => S.path(r, { c: 'ink', w: g.backW, wobble: 0.3, a: 0.35 }));
      }

      // 2. Split base-pair rungs with purine/pyrimidine ratio & central H-bond dots
      g.rungs.forEach((rg, i) => {
        const startQ = 0.30 + (i / g.n) * 0.54;
        const endQ = Math.min(1, startQ + 0.54 / g.n + 0.14);
        const pi = seg(progress, startQ, endQ);
        if (pi <= 0.005) return;

        if (rg.cBar) drawBaseBar(S, rg.x, rg.cBar.y0, rg.cBar.y1, g.rungW, rg.cBase, isDark, pi);
        if (rg.tBar) drawBaseBar(S, rg.x, rg.tBar.y0, rg.tBar.y1, g.rungW, rg.tBase, isDark, pi);

        const da = seg(pi, 0.45, 1);
        if (da > 0.01 && rg.hDots.length) {
          rg.hDots.forEach((d) => S.dot(d.x, d.y, d.r, { c: 'ink', a: da * 0.88 }));
        }
      });

      // 3. Heavy front backbones + paper phosphate beads
      if (qStrands > 0.005) {
        collectRuns(g.yA, g.zA, true).forEach((r) => S.path(r, { c: 'ink', w: g.frontW, wobble: 0.3 }));
        collectRuns(g.yB, g.zB, true).forEach((r) => S.path(r, { c: 'ink', w: g.frontW, wobble: 0.3 }));

        const xLimit = g.xOf(Math.min(1, qStrands));
        for (let bx = g.x0 + 10; bx <= xLimit - 4; bx += beadStep) {
          const u = (bx - g.x0) / g.span;
          if (g.zA(u) > 0.15) S.dot(bx, g.yA(u), beadR, { c: 'paper' });
          if (g.zB(u) > 0.15) S.dot(bx, g.yB(u), beadR, { c: 'paper' });
        }
      }
    });

    // 4. Coding-strand letters on one horizontal baseline below the helix
    if (g.showLetters) {
      g.rungs.forEach((rg, i) => {
        const startQ = 0.30 + (i / g.n) * 0.54;
        const endQ = Math.min(1, startQ + 0.54 / g.n + 0.14);
        const pi = seg(progress, startQ, endQ);
        const la = seg(pi, 0.25, 1);
        if (la > 0.01) {
          S.label(rg.x, g.letterY, rg.cBase, {
            size: g.L, c: BASE_COL[rg.cBase], font: 'num', preserveCase: true, a: la,
          });
        }
      });
    }

    return { parts: g.parts };
  };

  Ink.tile('helix', {
    pack: 'bio',
    use: 'DNA double helix with split base-pair rungs, H-bonds and coding letters',
    w: 1.6,
    h: 1,
    schema: {
      type: 'object',
      opt: {
        seq: { type: 'string', max: 9 },
      },
    },
    draw(S, p, T, q, ctx) {
      const W = 1.6 * T;
      const box = { x: -W / 2, y: -T / 2, w: W, h: T };
      Ink.detail.helix(S, box, {
        ...(p || {}),
        q,
        minFont: minFontOf(ctx),
        subject: ctx && ctx.subject,
        seed: ctx && ctx.index,
      });
    },
  });

  // ---------- 2. strand (single-stranded RNA) ----------
  function strandGeom(box, opts) {
    const o = opts || {};
    const seq = resolveRnaSeq(o, o);
    const n = seq.length;
    const mf = minFontOf(o);
    const L = Math.max(mf, Math.min(40, Math.round(0.13 * box.h)));

    const letterY = box.y + box.h - L * 0.50;
    const letterTop = letterY - 0.48 * L;
    const letterGap = Math.max(17, 0.50 * L);

    const rungSpan = 0.84 * box.w;
    const rungStart = box.x + (box.w - rungSpan) / 2;
    const minPitch = 1.08 * mf;
    const maxBases = Math.max(1, Math.floor(rungSpan / minPitch) + 1);
    const showLetters = n <= maxBases;

    const span = 0.92 * box.w;
    const x0 = box.x + (box.w - span) / 2;
    const amp = clamp(0.055 * box.h, 6, 18);
    const backW = clamp(box.h * 0.036, 6.5, 11.5);
    const toothW = clamp(box.h * 0.038, 6.5, 11.0);
    const maxBottom = letterTop - letterGap;
    const yBase = box.y + Math.max(22, 0.24 * box.h);
    const availTooth = Math.max(18, maxBottom - (yBase + amp));
    const purineLen = Math.min(clamp(0.40 * box.h, 32, 122), availTooth);
    const pyrLen = purineLen * (42 / 58);

    const xOf = (u) => x0 + u * span;
    const yBack = (u) => yBase - amp * Math.sin(TAU * u);

    const parts = {
      backbone: {
        cx: x0 + span / 2,
        cy: yBase,
        pts: Array.from({ length: 25 }, (_, i) => {
          const u = i / 24;
          return [xOf(u), yBack(u)];
        }),
        box: { x: x0, y: yBase - amp, w: span, h: 2 * amp },
      },
    };

    const teeth = [];
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) : 0.5;
      const bx = rungStart + t * rungSpan;
      const u = (bx - x0) / span;
      const yb = yBack(u);
      const ch = seq[i];
      const len = Math.min(maxBottom - yb, PURINE.has(ch) ? purineLen : pyrLen);
      const yTip = yb + Math.max(12.2, len);
      const id = `base-${String(i + 1).padStart(2, '0')}`;
      parts[id] = {
        cx: bx,
        cy: (yb + yTip) * 0.5,
        box: { x: bx - toothW / 2, y: yb, w: toothW, h: yTip - yb },
        base: ch,
      };
      teeth.push({ i, u, x: bx, yb, yTip, base: ch });
    }

    return {
      box, seq, n, mf, L, showLetters, maxBases,
      x0, span, yBase, amp, backW, toothW, purineLen, pyrLen,
      letterY, xOf, yBack, teeth, parts,
    };
  }

  Ink.detail.strand = function drawStrand(S, box, opts) {
    const o = opts || {};
    const g = strandGeom(box, o);
    const progress = clamp(o.q == null ? 1 : o.q, 0, 1);
    const isDark = Boolean(S && S.pal && S.pal.dark);
    if (progress <= 0.002) return { parts: g.parts };

    if (!g.showLetters && typeof S.issue === 'function') {
      S.issue(`strand: at most ${g.maxBases} bases at this size`, `use at most ${g.maxBases} bases, or draw the tile larger`);
    }

    const qBack = seg(progress, 0, 0.38);
    const beadR = clamp(g.backW * 0.40, 2.6, 4.8);
    const beadStep = clamp(g.span / Math.max(8, g.n * 2), 14, 28);

    S.g({ reg: true }, () => {
      // 1. Base teeth using the same 4-base code and purine/pyrimidine lengths
      g.teeth.forEach((th, i) => {
        const startQ = 0.32 + (i / g.n) * 0.52;
        const endQ = Math.min(1, startQ + 0.52 / g.n + 0.14);
        const pi = seg(progress, startQ, endQ);
        if (pi <= 0.005) return;
        drawBaseBar(S, th.x, th.yb, th.yTip, g.toothW, th.base, isDark, pi);
      });

      // 2. Single level wavy RNA backbone + paper phosphate beads
      if (qBack > 0.005) {
        const steps = 48;
        const pts = [];
        for (let i = 0; i <= steps; i++) {
          const u = (i / steps) * qBack;
          pts.push([g.xOf(u), g.yBack(u)]);
        }
        if (pts.length > 1) S.path(pts, { c: 'ink', w: g.backW, wobble: 0.3 });

        const xLimit = g.xOf(qBack);
        for (let bx = g.x0 + 10; bx <= xLimit - 4; bx += beadStep) {
          const u = (bx - g.x0) / g.span;
          S.dot(bx, g.yBack(u), beadR, { c: 'paper' });
        }
      }
    });

    // 3. RNA letters below on one baseline
    if (g.showLetters) {
      g.teeth.forEach((th, i) => {
        const startQ = 0.32 + (i / g.n) * 0.52;
        const endQ = Math.min(1, startQ + 0.52 / g.n + 0.14);
        const pi = seg(progress, startQ, endQ);
        const la = seg(pi, 0.28, 1);
        if (la > 0.01) {
          S.label(th.x, g.letterY, th.base, {
            size: g.L, c: BASE_COL[th.base], font: 'num', preserveCase: true, a: la,
          });
        }
      });
    }

    return { parts: g.parts };
  };

  Ink.tile('strand', {
    pack: 'bio',
    use: 'single-stranded RNA backbone with beads, coloured base teeth and letters',
    w: 1.6,
    h: 1,
    schema: {
      type: 'object',
      opt: {
        seq: { type: 'string', max: 9 },
      },
    },
    draw(S, p, T, q, ctx) {
      const W = 1.6 * T;
      const box = { x: -W / 2, y: -T / 2, w: W, h: T };
      Ink.detail.strand(S, box, {
        ...(p || {}),
        q,
        minFont: minFontOf(ctx),
        subject: ctx && ctx.subject,
        seed: ctx && ctx.index,
      });
    },
  });

  // ---------- 3. chain (folded protein chain) ----------
  const AROMATIC_AA = new Set(['Phe', 'Trp', 'Tyr', 'His']);
  const CHARGED_AA = new Set(['Lys', 'Arg', 'Asp', 'Glu']);

  function chainLayout(n, box) {
    const T = Math.min(box.w / 1.2, box.h);
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const layouts = {
      1: { pts: [[0, 0]], r: 0.25 },
      2: { pts: [[-0.27, -0.21], [0.27, 0.21]], r: 0.258 },
      3: { pts: [[-0.32, -0.21], [0.32, -0.19], [-0.01, 0.23]], r: 0.24 },
      4: { pts: [[-0.32, -0.21], [0.31, -0.23], [0.30, 0.22], [-0.31, 0.23]], r: 0.19 },
      5: { pts: [[-0.43, -0.22], [0.0, -0.25], [0.43, -0.20], [0.25, 0.23], [-0.25, 0.23]], r: 0.155 },
      6: { pts: [[-0.43, -0.24], [0.0, -0.24], [0.43, -0.24], [0.43, 0.24], [0.0, 0.24], [-0.43, 0.24]], r: 0.155 },
    };
    const spec = layouts[clamp(n, 1, 6)];
    const pts = spec.pts.map(([px, py]) => [cx + px * T, cy + py * T]);
    const r = Math.min(64, spec.r * T);
    return { pts, r, T, cx, cy };
  }

  function curvedLink(p0, p1, r, bendDir) {
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const d = Math.hypot(dx, dy);
    if (d <= 2 * r + 2) return null;
    const ux = dx / d;
    const uy = dy / d;
    const nx = -uy;
    const ny = ux;
    const ax = p0[0] + ux * (r - 1);
    const ay = p0[1] + uy * (r - 1);
    const bx = p1[0] - ux * (r - 1);
    const by = p1[1] - uy * (r - 1);
    const gap = d - 2 * r;
    const bulge = Math.min(20, Math.max(4, gap * 0.18)) * bendDir;
    const mx = (ax + bx) * 0.5 + nx * bulge;
    const my = (ay + by) * 0.5 + ny * bulge;
    return { pts: [[ax, ay], [mx, my], [bx, by]], a: [ax, ay], b: [bx, by] };
  }

  function chainGeom(box, opts) {
    const o = opts || {};
    const seq = resolveProteinSeq(o, o);
    const n = seq.length;
    const mf = minFontOf(o);
    const { pts, r, T, cx, cy } = chainLayout(n, box);

    const minR = 1.15 * mf;
    const showLabels = r >= minR;
    let maxN = 0;
    if (!showLabels) {
      for (let k = 6; k >= 2; k--) {
        if (chainLayout(k, box).r >= minR) { maxN = k; break; }
      }
    }

    const linkW = clamp(T * 0.022, 3.0, 5.5);
    const rimW = 2.2;
    const labelSize = Math.max(mf, Math.min(44, Math.round(r * 0.70)));
    const stubLen = clamp(r * 0.30, 8, 18);
    const padBox = 6;

    const parts = {};
    const bonds = [];
    for (let i = 1; i < n; i++) {
      const link = curvedLink(pts[i - 1], pts[i], r, i % 2 === 1 ? -1 : 1);
      bonds.push(link);
      if (link) {
        const bid = `bond-${String(i).padStart(2, '0')}`;
        parts[bid] = {
          cx: link.pts[1][0],
          cy: link.pts[1][1],
          pts: link.pts,
        };
      }
    }

    const beads = pts.map(([bx, by], i) => {
      const aa = String(seq[i]).slice(0, 3);
      const col = BEAD_COLS[i % 4];
      const id = `bead-${String(i + 1).padStart(2, '0')}`;

      // Choose outward R-group direction farthest from neighbor link vectors and centroid
      const blockDirs = [];
      if (i > 0) {
        const dx = pts[i - 1][0] - bx, dy = pts[i - 1][1] - by;
        blockDirs.push(Math.atan2(dy, dx));
      }
      if (i + 1 < n) {
        const dx = pts[i + 1][0] - bx, dy = pts[i + 1][1] - by;
        blockDirs.push(Math.atan2(dy, dx));
      }
      const angDiff = (a, b) => {
        let d = (a - b) % TAU;
        if (d > Math.PI) d -= TAU;
        if (d < -Math.PI) d += TAU;
        return Math.abs(d);
      };
      let bestAng = Math.atan2(by - cy, bx - cx);
      let bestClear = -1;
      for (let k = 0; k < 24; k++) {
        const cand = (TAU * k) / 24;
        const tipX = bx + (r + stubLen + 5) * Math.cos(cand);
        const tipY = by + (r + stubLen + 5) * Math.sin(cand);
        if (tipX < box.x + padBox || tipX > box.x + box.w - padBox || tipY < box.y + padBox || tipY > box.y + box.h - padBox) continue;
        let clr = blockDirs.length ? Math.min(...blockDirs.map((b) => angDiff(cand, b))) : Math.PI;
        for (let j = 0; j < n; j++) {
          if (j === i) continue;
          const dOther = Math.hypot(tipX - pts[j][0], tipY - pts[j][1]) - r;
          if (dOther < 8) clr -= 2;
        }
        if (clr > bestClear) {
          bestClear = clr;
          bestAng = cand;
        }
      }
      const ux = Math.cos(bestAng);
      const uy = Math.sin(bestAng);
      const maxReachX = ux > 1e-3 ? (box.x + box.w - padBox - bx) / ux : ux < -1e-3 ? (box.x + padBox - bx) / ux : 1e6;
      const maxReachY = uy > 1e-3 ? (box.y + box.h - padBox - by) / uy : uy < -1e-3 ? (box.y + padBox - by) / uy : 1e6;
      const reach = Math.max(r + 4, Math.min(r + stubLen, maxReachX - 4, maxReachY - 4));
      const sx0 = bx + ux * r;
      const sy0 = by + uy * r;
      const sx1 = bx + ux * reach;
      const sy1 = by + uy * reach;
      const kind = AROMATIC_AA.has(aa) ? 'ring' : CHARGED_AA.has(aa) ? 'polar' : 'fork';
      const tipR = clamp(r * 0.12, 3.2, 5.5);

      parts[id] = { cx: bx, cy: by, r, box: { x: bx - r, y: by - r, w: 2 * r, h: 2 * r }, aa };
      parts[`${id}/rgroup`] = { cx: sx1, cy: sy1, r: tipR, aa };

      return { i, bx, by, r, aa, col, sx0, sy0, sx1, sy1, ux, uy, tipR, kind };
    });

    return {
      box, seq, n, T, mf, r, showLabels, maxN, linkW, rimW, labelSize,
      beads, bonds, parts,
    };
  }

  Ink.detail.chain = function drawChain(S, box, opts) {
    const o = opts || {};
    const g = chainGeom(box, o);
    const progress = clamp(o.q == null ? 1 : o.q, 0, 1);
    const isDark = Boolean(S && S.pal && S.pal.dark);
    if (progress <= 0.002) return { parts: g.parts };

    if (!g.showLabels && typeof S.issue === 'function') {
      if (g.maxN >= 2) {
        S.issue(`chain: at most ${g.maxN} amino acids at this size`, `use at most ${g.maxN} amino acids, or draw the tile larger`);
      } else {
        S.issue('chain: too small for amino-acid codes at this size', 'draw the tile larger');
      }
    }

    S.g({ reg: true }, () => {
      for (let i = 0; i < g.n; i++) {
        const pi = seg(progress, i / g.n, (i + 1) / g.n);
        if (pi <= 0.005) continue;

        // 1. Short peptide bond link before this bead
        if (i > 0 && g.bonds[i - 1]) {
          const link = g.bonds[i - 1];
          S.path(link.pts, { c: 'ink', w: g.linkW, wobble: 0.25, draw: seg(pi, 0, 0.48) });
          const ja0 = seg(pi, 0, 0.30);
          const ja1 = seg(pi, 0.25, 0.55);
          if (ja0 > 0.01) S.dot(link.a[0], link.a[1], g.linkW * 0.42, { c: 'ink', fill: 'solid', a: ja0 });
          if (ja1 > 0.01) S.dot(link.b[0], link.b[1], g.linkW * 0.42, { c: 'ink', fill: 'solid', a: ja1 });
        }

        const pBead = seg(pi, i === 0 ? 0.06 : 0.20, 1);
        if (pBead <= 0.005) continue;
        const b = g.beads[i];

        // 2. Side-chain R-group stub extending outside the bead
        const pStub = seg(pBead, 0.25, 0.90);
        if (pStub > 0.01 && Math.hypot(b.sx1 - b.sx0, b.sy1 - b.sy0) >= 3) {
          S.line(b.sx0, b.sy0, b.sx1, b.sy1, { c: 'ink', w: 2.0, wobble: 0.15, draw: pStub });
          if (pStub > 0.45) {
            const ta = seg(pStub, 0.45, 1);
            if (b.kind === 'ring') {
              const hex = ellPts(b.sx1 + b.ux * b.tipR * 0.5, b.sy1 + b.uy * b.tipR * 0.5, b.tipR * 1.15, b.tipR * 1.15, Math.atan2(b.uy, b.ux), 6);
              S.poly(hex, { c: 'ink', fc: b.col, fill: 'solid', fillAlpha: 0.45 * ta, w: 1.8, wobble: 0.15 });
            } else if (b.kind === 'polar') {
              S.circle(b.sx1, b.sy1, b.tipR, { c: 'ink', fc: b.col, fill: 'solid', fillAlpha: 0.65 * ta, w: 1.8, overshoot: 0, wobble: 0.15 });
            } else {
              const nx = -b.uy, ny = b.ux;
              const fl = b.tipR * 0.95;
              S.line(b.sx1, b.sy1, b.sx1 + (b.ux * 0.7 + nx * 0.7) * fl, b.sy1 + (b.uy * 0.7 + ny * 0.7) * fl, { c: b.col, w: 2.0, wobble: 0.1, a: ta });
              S.line(b.sx1, b.sy1, b.sx1 + (b.ux * 0.7 - nx * 0.7) * fl, b.sy1 + (b.uy * 0.7 - ny * 0.7) * fl, { c: b.col, w: 2.0, wobble: 0.1, a: ta });
            }
          }
        }

        // 3. Amino-acid bead as registered circle (2.2 px outline, solid fillAlpha tint)
        S.circle(b.bx, b.by, b.r, {
          w: 0, fill: 'solid', fc: 'paper', fillAlpha: 1, overshoot: 0, wobble: 0.20, a: pBead,
        });
        S.circle(b.bx, b.by, b.r, {
          c: 'ink', fc: b.col, fill: 'solid', fillAlpha: isDark ? 0.30 : 0.22,
          w: g.rimW, overshoot: 0, wobble: 0.25, draw: pBead,
        });
        if (b.r >= 24) {
          S.circle(b.bx, b.by, b.r * 0.84, {
            c: b.col, fill: null, w: 1.2, overshoot: 0, wobble: 0.20, a: 0.50 * pBead,
          });
        }
      }
    });

    // 4. 3-letter amino-acid codes centered inside each bead
    if (g.showLabels) {
      g.beads.forEach((b, i) => {
        const pi = seg(progress, i / g.n, (i + 1) / g.n);
        const pBead = seg(pi, i === 0 ? 0.06 : 0.20, 1);
        const la = seg(pBead, 0.35, 1);
        if (la > 0.01) {
          S.label(b.bx, b.by, b.aa, {
            size: g.labelSize, c: 'ink', font: 'label', preserveCase: true, tracking: '-0.02em', a: la,
          });
        }
      });
    }

    return { parts: g.parts };
  };

  Ink.tile('chain', {
    pack: 'bio',
    use: 'folded protein chain of registered amino-acid beads, side chains and codes',
    w: 1.2,
    h: 1,
    schema: {
      type: 'object',
      opt: {
        seq: {
          type: 'array',
          min: 2,
          max: 6,
          of: { type: 'string', max: 3 },
        },
      },
    },
    draw(S, p, T, q, ctx) {
      const W = 1.2 * T;
      const box = { x: -W / 2, y: -T / 2, w: W, h: T };
      Ink.detail.chain(S, box, {
        ...(p || {}),
        q,
        minFont: minFontOf(ctx),
        subject: ctx && ctx.subject,
        seed: ctx && ctx.index,
      });
    },
  });

  // ---------- 4. cell (cell cycle G1 / S / G2 / M) ----------
  function chromatidGeom(cx, cy, len, angleDeg, bow, col, rodW) {
    const rad = (angleDeg * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const nx = -uy;
    const ny = ux;
    const pts = [];
    for (let i = 0; i <= 4; i++) {
      const u = i / 4 - 0.5;
      pts.push([cx + ux * (u * len) + nx * bow * (1 - 4 * u * u), cy + uy * (u * len) + ny * bow * (1 - 4 * u * u)]);
    }
    return { pts, col, rodW };
  }

  function chromosomeSpec(id, cx, cy, len, angleDeg, col, rodW, doubled) {
    const spread = doubled ? 24 : 0;
    const branches = doubled
      ? [
          chromatidGeom(cx, cy, len, angleDeg - spread, 0, col, rodW),
          chromatidGeom(cx, cy, len, angleDeg + spread, 0, col, rodW),
        ]
      : [chromatidGeom(cx, cy, len, angleDeg, len * 0.05, col, rodW)];
    const cenR = clamp(rodW * (doubled ? 0.58 : 0.48), 2.4, 5.2);
    return { id, cx, cy, len, doubled, col, cenR, branches };
  }

  function cellGeom(box, opts) {
    const o = opts || {};
    const phase = o.phase || 'G1';
    const seed = o.seed != null ? o.seed : 5;
    const r = makeRng(seed);

    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const sMin = Math.min(box.w, box.h);
    const isSmall = sMin < 220;
    const isFull = sMin >= 360;

    let rx, ry;
    if (phase === 'M') {
      rx = Math.min(box.w * 0.48, box.h * 0.52);
      ry = Math.min(box.h * 0.35, box.w * 0.40);
    } else if (phase === 'G2') {
      rx = Math.min(box.w * 0.46, box.h * 0.50);
      ry = Math.min(box.h * 0.44, box.w * 0.46);
    } else {
      rx = Math.min(box.w * 0.40, box.h * 0.44);
      ry = Math.min(box.h * 0.38, box.w * 0.40);
    }

    const outline = [];
    const innerMembrane = [];
    const kMem = 72;
    for (let i = 0; i < kMem; i++) {
      const t = (TAU * i) / kMem;
      const pinch = phase === 'M' ? (1 - 0.14 * Math.pow(Math.sin(t), 4)) : 1;
      const mod = 1 + 0.024 * Math.sin(3 * t + 1) + 0.016 * Math.cos(5 * t - 0.4);
      const px = cx + rx * mod * Math.cos(t);
      const py = cy + ry * pinch * mod * Math.sin(t);
      outline.push([px, py]);
      innerMembrane.push([cx + (px - cx) * 0.945, cy + (py - cy) * 0.945]);
    }

    const parts = {
      membrane: { cx, cy, r: (rx + ry) * 0.5, pts: outline, box: { x: cx - rx, y: cy - ry, w: 2 * rx, h: 2 * ry } },
    };

    const outerMemW = o.main ? 'hero' : 'mark';
    const innerMemW = clamp(sMin * 0.007, 1.5, 2.2);
    const rodW = clamp(sMin * 0.019, 3.0, 6.2);

    // Organelle placement strictly inside inner membrane and clear of nucleus
    const mitoLen = clamp(rx * 0.25, 25, 76);
    const mitoThick = clamp(mitoLen * 0.46, 12.4, 34);
    const mitos = [];
    const lysoR = clamp(rx * 0.062, 6.4, 14);
    const lysos = [];
    let nucleus = null;
    let erArcs = [];
    let golgi = null;
    let spindle = null;
    const chromosomes = [];

    if (phase === 'M') {
      const poleX = rx * 0.72;
      const chrYs = isSmall ? [-ry * 0.22, ry * 0.22] : [-ry * 0.28, 0, ry * 0.28];
      const chrLen = clamp(ry * (isSmall ? 0.34 : 0.28), 16, 62);
      chrYs.forEach((dy, idx) => {
        const cid = `chromosome-${String(idx + 1).padStart(2, '0')}`;
        const spec = chromosomeSpec(cid, cx, cy + dy, chrLen, 0, idx % 2 === 0 ? 'c1' : 'c2', rodW, true);
        chromosomes.push(spec);
        parts[cid] = { cx, cy: cy + dy, r: chrLen * 0.5 };
      });
      const poleR = clamp(sMin * 0.016, 4.0, 8.5);
      const fibreTargets = chromosomes.map((c) => [c.cx, c.cy]);
      spindle = {
        leftPole: [cx - poleX, cy],
        rightPole: [cx + poleX, cy],
        poleR,
        targets: fibreTargets,
        w: clamp(sMin * 0.007, 1.3, 2.2),
      };
      parts['pole-1'] = { cx: cx - poleX, cy, r: poleR };
      parts['pole-2'] = { cx: cx + poleX, cy, r: poleR };
      parts.spindle = { cx, cy, box: { x: cx - poleX, y: cy - ry * 0.35, w: 2 * poleX, h: ry * 0.70 } };

      const mitoSpots = [
        [cx - rx * 0.42, cy - ry * 0.56, 0.28],
        [cx + rx * 0.42, cy + ry * 0.56, 0.28],
      ];
      mitoSpots.forEach(([mx, my, rot], idx) => {
        const id = `mito-${String(idx + 1).padStart(2, '0')}`;
        mitos.push({ id, x: mx, y: my, w: mitoLen, h: mitoThick, rot });
        parts[id] = { cx: mx, cy: my, r: mitoLen * 0.5 };
      });
      if (!isSmall) {
        [[cx + rx * 0.48, cy - ry * 0.50], [cx - rx * 0.48, cy + ry * 0.50]].forEach(([lx, ly], idx) => {
          const id = `lyso-${String(idx + 1).padStart(2, '0')}`;
          lysos.push({ id, x: lx, y: ly, r: lysoR });
          parts[id] = { cx: lx, cy: ly, r: lysoR };
        });
      }
    } else {
      // Interphase (G1, S, G2): nucleus slightly left so ER + Golgi have clean room on the right
      const nx = cx - rx * (isSmall ? 0.14 : 0.18);
      const ny = cy + ry * 0.03;
      const nFrac = phase === 'G2' ? 0.41 : phase === 'S' ? 0.39 : 0.37;
      const nrx = rx * (isSmall ? nFrac + 0.03 : nFrac);
      const nry = ry * (isSmall ? nFrac + 0.05 : nFrac + 0.04);
      const nucOuter = ellPts(nx, ny, nrx, nry, 0, 56);
      const nucInner = ellPts(nx, ny, nrx * 0.91, nry * 0.91, 0, 56);
      const poreCount = isSmall ? 10 : isFull ? 16 : 12;
      const pores = [];
      for (let q = 0; q < poreCount; q++) {
        const t = (TAU * q) / poreCount + 0.15;
        pores.push([nx + nrx * 0.955 * Math.cos(t), ny + nry * 0.955 * Math.sin(t)]);
      }
      const chromBlobs = [];
      const blobCount = isSmall ? 0 : isFull ? 7 : 4;
      for (let q = 0; q < blobCount; q++) {
        const t = r() * TAU;
        const d = 0.25 + r() * 0.45;
        chromBlobs.push(ellPts(
          nx + nrx * d * Math.cos(t),
          ny + nry * d * Math.sin(t),
          nrx * (0.08 + r() * 0.07),
          nry * (0.06 + r() * 0.06),
          r() * Math.PI,
          12,
          0.4,
          r,
        ));
      }
      const nucleolusR = clamp(nrx * 0.19, 6.2, 22);
      const nlx = nx + nrx * 0.34;
      const nly = ny - nry * 0.36;
      const nucleolusPts = ellPts(nlx, nly, nucleolusR, nucleolusR * 0.90, 0, 22);
      nucleus = { nx, ny, nrx, nry, nucOuter, nucInner, pores, chromBlobs, nucleolusPts, nlx, nly, nucleolusR, poreR: clamp(sMin * 0.011, 2.2, 3.6) };
      parts.nucleus = { cx: nx, cy: ny, r: (nrx + nry) * 0.5, pts: nucOuter, box: { x: nx - nrx, y: ny - nry, w: 2 * nrx, h: 2 * nry } };
      parts['nucleus/nucleolus'] = { cx: nlx, cy: nly, r: nucleolusR, pts: nucleolusPts };

      // Phase-diagnostic chromosomes inside nucleus
      const chrLen = nry * 0.88;
      if (phase === 'G1') {
        chromosomes.push(chromosomeSpec('chromosome-01', nx - nrx * 0.24, ny + nry * 0.05, chrLen, -78, 'c1', rodW, false));
        chromosomes.push(chromosomeSpec('chromosome-02', nx + nrx * 0.18, ny + nry * 0.14, chrLen * 0.84, 78, 'c2', rodW, false));
      } else if (phase === 'S') {
        chromosomes.push(chromosomeSpec('chromosome-01', nx - nrx * 0.24, ny + nry * 0.05, chrLen, -86, 'c1', rodW, true));
        chromosomes.push(chromosomeSpec('chromosome-02', nx + nrx * 0.22, ny + nry * 0.14, chrLen * 0.84, 82, 'c2', rodW, false));
      } else {
        chromosomes.push(chromosomeSpec('chromosome-01', nx - nrx * 0.26, ny + nry * 0.05, chrLen, -86, 'c1', rodW, true));
        chromosomes.push(chromosomeSpec('chromosome-02', nx + nrx * 0.18, ny + nry * 0.12, chrLen * 0.86, 86, 'c2', rodW, true));
      }
      chromosomes.forEach((c) => { parts[c.id] = { cx: c.cx, cy: c.cy, r: c.len * 0.5 }; });

      if (isSmall) {
        // Small T: only membrane, nucleus + nucleolus + chromosomes, and 2 mitochondria
        const smallMitos = [
          [cx + rx * 0.53, cy - ry * 0.30, 0.72],
          [cx + rx * 0.50, cy + ry * 0.36, -0.68],
        ];
        smallMitos.forEach(([mx, my, rot], idx) => {
          const id = `mito-${String(idx + 1).padStart(2, '0')}`;
          mitos.push({ id, x: mx, y: my, w: mitoLen, h: mitoThick, rot });
          parts[id] = { cx: mx, cy: my, r: mitoLen * 0.5 };
        });
      } else {
        // Large T: rough ER, Golgi with vesicles, 3-5 mitochondria with cristae, 2-3 lysosomes
        const erMults = isFull ? [1.24, 1.40, 1.56] : [1.24, 1.40];
        erArcs = erMults.map((m, j) => {
          const pts = [];
          const ribs = [];
          for (let t = -1.10; t <= 1.10; t += 0.08) {
            const w = 1 + 0.035 * Math.sin(t * 16 + j);
            pts.push([nx + nrx * m * w * Math.cos(t), ny + nry * m * w * Math.sin(t)]);
          }
          for (let q = 1; q < pts.length - 1; q += 2) {
            const [px, py] = pts[q];
            const d = Math.max(1, Math.hypot(px - nx, py - ny));
            ribs.push([px + ((px - nx) / d) * clamp(rx * 0.025, 3.2, 6), py + ((py - ny) / d) * clamp(rx * 0.025, 3.2, 6)]);
          }
          return { pts, ribs };
        });
        parts.er = { cx: nx + nrx * 1.38, cy: ny, box: { x: nx + nrx * 1.05, y: ny - nry * 1.4, w: nrx * 0.55, h: nry * 2.8 } };

        const gx = cx + rx * 0.56;
        const gy = cy - ry * 0.16;
        const gScale = rx * 0.0022;
        const nCis = isFull ? 4 : 3;
        const cisternae = [];
        for (let j = 0; j < nCis; j++) {
          const rr = (34 + j * 16) * gScale * 1.35;
          const pts = [];
          for (let t = 2.25; t <= 4.05; t += 0.10) {
            pts.push([gx + 54 * gScale + rr * Math.cos(t), gy + rr * Math.sin(t) * 0.88]);
          }
          cisternae.push(pts);
        }
        const vesicles = [
          [gx - 18 * gScale, gy - 54 * gScale],
          [gx - 26 * gScale, gy + 50 * gScale],
          [gx - 4 * gScale, gy - 66 * gScale],
        ];
        if (isFull) vesicles.push([gx - 36 * gScale, gy + 34 * gScale]);
        golgi = {
          cisternae,
          vesicles,
          cw: clamp(sMin * 0.012, 2.2, 5.2),
          vr: clamp(rx * 0.022, 3.0, 5.8),
        };
        parts.golgi = { cx: gx, cy: gy, r: rx * 0.16 };

        const mitoDefs = isFull
          ? [
              [cx + rx * 0.18, cy + ry * 0.58, 0.25],
              [cx + rx * 0.62, cy + ry * 0.34, -0.78],
              [cx - rx * 0.62, cy - ry * 0.50, 0.50],
              [cx + rx * 0.08, cy - ry * 0.68, -0.15],
              [cx - rx * 0.64, cy + ry * 0.44, -0.40],
            ]
          : [
              [cx + rx * 0.24, cy + ry * 0.58, 0.22],
              [cx - rx * 0.60, cy - ry * 0.48, 0.52],
              [cx + rx * 0.60, cy + ry * 0.34, -0.75],
            ];
        mitoDefs.forEach(([mx, my, rot], idx) => {
          const id = `mito-${String(idx + 1).padStart(2, '0')}`;
          mitos.push({ id, x: mx, y: my, w: mitoLen, h: mitoThick, rot });
          parts[id] = { cx: mx, cy: my, r: mitoLen * 0.5 };
        });

        const lysoDefs = isFull
          ? [
              [cx + rx * 0.64, cy - ry * 0.46],
              [cx - rx * 0.28, cy + ry * 0.70],
              [cx + rx * 0.74, cy + ry * 0.02],
            ]
          : [
              [cx + rx * 0.64, cy - ry * 0.46],
              [cx - rx * 0.56, cy + ry * 0.46],
            ];
        lysoDefs.forEach(([lx, ly], idx) => {
          const id = `lyso-${String(idx + 1).padStart(2, '0')}`;
          lysos.push({ id, x: lx, y: ly, r: lysoR });
          parts[id] = { cx: lx, cy: ly, r: lysoR };
        });
      }
    }

    return {
      box, phase, seed, cx, cy, sMin, isSmall, isFull, rx, ry,
      outline, innerMembrane, outerMemW, innerMemW,
      nucleus, erArcs, golgi, mitos, lysos, spindle, chromosomes, parts,
    };
  }

  function drawChromosomes(S, chromosomes, rodW, qChr) {
    if (qChr <= 0.005) return;
    chromosomes.forEach((chr, i) => {
      const pi = seg(qChr, i * 0.14, Math.min(1, i * 0.14 + 0.78));
      if (pi <= 0.005) return;
      const outW = rodW + clamp(rodW * 0.65, 2.2, 4.0);
      chr.branches.forEach((br) => {
        S.path(br.pts, { c: 'ink', w: outW, wobble: 0.25, draw: pi });
        S.path(br.pts, { c: chr.col, w: rodW, wobble: 0.25, draw: pi });
      });
      const ca = seg(pi, 0.45, 1);
      if (ca > 0.01) {
        S.dot(chr.cx, chr.cy, chr.cenR, { c: 'ink', fc: 'paper', fill: 'solid', w: 1.8, a: ca });
      }
    });
  }

  Ink.detail.cell = function drawCell(S, box, opts) {
    const o = opts || {};
    const g = cellGeom(box, o);
    const progress = clamp(o.q == null ? 1 : o.q, 0, 1);
    const isDark = Boolean(S && S.pal && S.pal.dark);
    if (progress <= 0.002) return { parts: g.parts };

    if (g.sMin < 100 && typeof S.issue === 'function') {
      S.issue('cell: tile is too small to show chromosomes clearly', 'draw the cell tile at T >= 100');
    }

    const qMem = seg(progress, 0, 0.34);
    const qNuc = seg(progress, 0.18, 0.56);
    const qOrg = seg(progress, 0.34, 0.80);
    const qChr = seg(progress, 0.50, 1);

    // Inside frame: all organelles and fills strictly registered (zero offset inside)
    S.g({ reg: true }, () => {
      if (qMem > 0.005) {
        S.poly(g.outline, { w: 0, fill: 'solid', fc: 'c1', fillAlpha: isDark ? 0.16 : 0.13, wobble: 0.3, draw: qMem });
      }

      if (qOrg > 0.005) {
        // Rough ER with ribosomes (large T)
        if (g.erArcs.length) {
          const erW = clamp(g.sMin * 0.009, 2.0, 3.0);
          const ribR = clamp(g.sMin * 0.006, 1.5, 2.4);
          g.erArcs.forEach((arc, j) => {
            const pj = seg(qOrg, j * 0.12, Math.min(1, j * 0.12 + 0.72));
            if (pj <= 0.005) return;
            S.path(arc.pts, { c: 'c2', w: erW, wobble: 0.25, draw: pj });
            const ra = seg(pj, 0.4, 1);
            if (ra > 0.01) arc.ribs.forEach(([rxp, ryp]) => S.dot(rxp, ryp, ribR, { c: 'ink', a: ra }));
          });
        }

        // Golgi apparatus with vesicles (large T)
        if (g.golgi) {
          g.golgi.cisternae.forEach((pts, j) => {
            const pj = seg(qOrg, 0.1 + j * 0.10, Math.min(1, 0.65 + j * 0.10));
            if (pj > 0.005) S.path(pts, { c: 'c3', w: g.golgi.cw, wobble: 0.2, draw: pj });
          });
          const va = seg(qOrg, 0.45, 1);
          if (va > 0.01) {
            g.golgi.vesicles.forEach(([vx, vy]) => S.circle(vx, vy, g.golgi.vr, { c: 'c3', w: 2.2, overshoot: 0, wobble: 0.2, a: va }));
          }
        }
      }

      // Nucleus (G1, S, G2) or Spindle (M)
      if (g.nucleus && qNuc > 0.005) {
        const nuc = g.nucleus;
        S.poly(nuc.nucOuter, {
          c: 'ink', w: clamp(g.sMin * 0.009, 2.2, 3.2),
          fill: 'solid', fc: 'c4', fillAlpha: isDark ? 0.22 : 0.16, wobble: 0.28, draw: qNuc,
        });
        const ia = seg(qNuc, 0.35, 1);
        if (ia > 0.01) {
          S.poly(nuc.nucInner, { c: 'c4', w: 1.5, wobble: 0.25, a: 0.55 * ia });
          nuc.pores.forEach(([px, py]) => S.dot(px, py, nuc.poreR, { c: 'paper', a: ia }));
          nuc.chromBlobs.forEach((pts) => S.poly(pts, { w: 0, fill: 'solid', fc: 'c4', fillAlpha: 0.35 * ia, wobble: 0.25 }));
          S.poly(nuc.nucleolusPts, {
            c: 'ink', w: 1.5, fill: 'solid', fc: 'c4', fillAlpha: 0.86 * ia, wobble: 0.20,
          });
        }
      }

      if (g.spindle && qNuc > 0.005) {
        const sp = g.spindle;
        const [lx, ly] = sp.leftPole;
        const [rxp, ryp] = sp.rightPole;
        S.path([[lx, ly], [g.cx, g.cy - g.ry * 0.14], [rxp, ryp]], { c: 'mute', w: sp.w, wobble: 0.2, a: 0.55, draw: qNuc });
        S.path([[lx, ly], [g.cx, g.cy + g.ry * 0.14], [rxp, ryp]], { c: 'mute', w: sp.w, wobble: 0.2, a: 0.55, draw: qNuc });
        sp.targets.forEach(([tx, ty]) => {
          S.line(lx, ly, tx, ty, { c: 'mute', w: sp.w, wobble: 0.15, a: 0.55, draw: qNuc });
          S.line(rxp, ryp, tx, ty, { c: 'mute', w: sp.w, wobble: 0.15, a: 0.55, draw: qNuc });
        });
        const pa = seg(qNuc, 0.15, 0.65);
        if (pa > 0.01) {
          S.dot(lx, ly, sp.poleR, { c: 'ink', fc: 'ink', fill: 'solid', w: 1.4, a: pa });
          S.dot(rxp, ryp, sp.poleR, { c: 'ink', fc: 'ink', fill: 'solid', w: 1.4, a: pa });
        }
      }

      // Mitochondria with folded cristae
      if (qOrg > 0.005) {
        g.mitos.forEach((m, idx) => {
          const pm = seg(qOrg, idx * 0.08, Math.min(1, idx * 0.08 + 0.7));
          if (pm <= 0.005) return;
          const hw = m.w * 0.5, hh = m.h * 0.5;
          const zig = [
            [-hw * 0.70, hh * 0.56], [-hw * 0.45, -hh * 0.56], [-hw * 0.20, hh * 0.56],
            [0.05 * hw, -hh * 0.56], [hw * 0.30, hh * 0.56], [hw * 0.55, -hh * 0.56], [hw * 0.72, hh * 0.24],
          ];
          S.g({ x: m.x, y: m.y, rot: m.rot * 57.2958 }, () => {
            S.rect(-hw, -hh, m.w, m.h, {
              r: hh, c: 'ink', w: clamp(g.sMin * 0.008, 2.0, 2.6),
              fill: 'solid', fc: 'c3', fillAlpha: isDark ? 0.26 : 0.22, wobble: 0.2, draw: pm,
            });
            if (pm > 0.3) S.path(zig, { c: 'c3', w: clamp(g.sMin * 0.005, 1.4, 2.0), wobble: 0.1, a: 0.60, draw: seg(pm, 0.3, 1) });
          });
        });

        // Lysosomes (large T only)
        g.lysos.forEach((ly, idx) => {
          const pl = seg(qOrg, 0.2 + idx * 0.12, 1);
          if (pl <= 0.01) return;
          S.circle(ly.x, ly.y, ly.r, {
            c: 'c2', w: 2.2, fill: 'solid', fc: 'c2', fillAlpha: 0.28 * pl, overshoot: 0, wobble: 0.2,
          });
          const ir = Math.max(1.2, ly.r * 0.14);
          [[-0.32, -0.22], [0.30, 0.10], [-0.08, 0.36]].forEach(([dx, dy]) => {
            S.dot(ly.x + dx * ly.r, ly.y + dy * ly.r, ir, { c: 'c2', a: pl });
          });
        });
      }

      // Chromosomes (single or sister chromatids joined at a centromere)
      drawChromosomes(S, g.chromosomes, clamp(g.sMin * 0.019, 3.0, 6.2), qChr);

      // Inner membrane leaflet
      if (qMem > 0.005) {
        S.poly(g.innerMembrane, { c: 'c2', w: g.innerMemW, wobble: 0.28, a: 0.62, draw: qMem });
      }
    });

    // Outer plasma membrane frame keeps the kit look
    if (qMem > 0.005) {
      S.poly(g.outline, { c: 'ink', w: g.outerMemW, wobble: 0.4, draw: qMem });
    }

    return { parts: g.parts };
  };

  Ink.tile('cell', {
    pack: 'bio',
    use: 'cell in G1, S, G2, or M with double membrane, organelles and chromosomes',
    w: 1,
    h: 1,
    schema: {
      type: 'object',
      opt: {
        phase: { enum: ['G1', 'S', 'G2', 'M'] },
      },
    },
    draw(S, p, T, q, ctx) {
      const box = { x: -T / 2, y: -T / 2, w: T, h: T };
      Ink.detail.cell(S, box, {
        ...(p || {}),
        q,
        seed: 5 + ((ctx && ctx.index) || 0) * 13,
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
