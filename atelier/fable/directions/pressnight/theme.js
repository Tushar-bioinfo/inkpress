/* FABLE PRESS · NIGHT (`pressnight`) — the night twin of directions/press/theme.js.
   Same role, pen, fill and helper names as `press`, so a page or lesson renders in either theme unchanged.
   The helper kit Fable.press lives in ../press/theme.js; this file loads it when it is missing.

   Palette: paper #14112B; pink #F8348D (before / wrong); cyan #4CC9F0 takes violet's job (after / the answer,
   print lines and print text); violet #B95AF7 quiet fills (role a3); cream #F5EAD3 chalk takes graphite's job
   (the tutor's pencil). No glow anywhere: no blur, no screen blending. Inks lie side by side (normal blend);
   large fills print at alpha 0.72 or as halftone / hatch, so nothing floods the dark paper. */
(function () {
  'use strict';
  var F = window.Fable;
  var PAPER = '#14112B', PINK = '#F8348D', PINKT = '#FF6AA8', CYAN = '#4CC9F0', VIOLET = '#B95AF7', PLUM = '#E6A0F2';
  var CREAM = '#F5EAD3', CREAMS = '#BDB3C8', CR1 = '#FF77AE', CR2 = '#B9A0FF';

  /* the kit (and the day theme) come from ../press/theme.js */
  function need(rel) {
    var me = document.currentScript && document.currentScript.src, src = me ? me.replace(/pressnight\/[^\/]+$/, rel) : 'directions/' + rel;
    if (document.readyState === 'loading') { document.write('<script src="' + src + '"><\/script>'); return; }
    var x = new XMLHttpRequest(); x.open('GET', src, false); x.send(); (0, eval)(x.responseText);
  }
  F.pressNeed = need;

  var T = {
    id: 'pressnight', name: 'Fable Press Night', kind: 'dark',
    paper: { color: PAPER, tooth: { freq: 0.8, depth: 0.5, k: 1.06 },
      blotch: [{ color: '#2A2358', alpha: 0.45, freq: 0.0024, gain: 4, bias: -1.9, seed: 5 }] },
    ink: { ink: CYAN, soft: '#8FB0E6', faint: '#3F3A72', paper: PAPER, a1: PINK, a1t: PINKT, a2: CYAN, a3: VIOLET, a4: VIOLET,
      plum: PLUM, pencil: CREAM, pencilSoft: CREAMS, cr1: CR1, cr2: CR2, math: CYAN },
    fonts: {
      display: { family: "'Big Shoulders Display'", weight: 900, caps: true, tracking: 0.01, size: 112 },
      num: { family: "'Big Shoulders Display'", weight: 900, size: 240 },
      label: { family: "'Space Mono'", weight: 700, caps: true, tracking: 0.04, size: 28 },
      mono: { family: "'Space Mono'", weight: 700, size: 28 },
      body: { family: "'Space Grotesk'", weight: 600, size: 32 },
      hand: { family: "'Shantell Sans'", weight: 600, size: 32 },
      vr: { family: "'KaTeX_Math'", style: 'italic', weight: 400, size: 34 },
      math: { size: 52, bold: true }
    },
    blend: null,
    tex: {
      inkV: { freq: 0.95, oct: 2, gain: 1.35, bias: 1.55, disp: 0.9 },
      inkP: { freq: 0.95, oct: 2, gain: 1.35, bias: 1.55, disp: 0.9, seed: 11 },
      inkBigV: { freq: 0.8, oct: 3, gain: 1.05, bias: 1.4, disp: 1.1 },
      inkBigP: { freq: 0.8, oct: 3, gain: 1.05, bias: 1.4, disp: 1.1, seed: 11 },
      dotV: { freq: 0.8, oct: 2, gain: 1.5, bias: 1.6 },
      dotP: { freq: 0.8, oct: 2, gain: 1.5, bias: 1.6, seed: 11 },
      inkT: { freq: 1.0, oct: 2, gain: 0.8, bias: 1.3, disp: 0.5 },
      wax: { freq: 0.42, oct: 3, disp: 2.6, gain: 2.3, bias: 1.95, stretch: [0.22, 1.9] },
      lead: { freq: 0.95, oct: 2, disp: 0.5, gain: 1.0, bias: 1.45 }
    },
    texText: 'inkT', texDisplay: 'inkBigV',
    pens: {
      print: { w: 10, amp: 0.45, freq: 0.5, tex: 'inkV', cap: 'butt', color: 'a2' },
      printThin: { w: 5, amp: 0.35, freq: 0.5, tex: 'inkV', cap: 'butt', color: 'a2' },
      pencil: { w: 3, amp: 1.3, freq: 1.4, tex: 'chalk', ribbon: true, pressure: 0.45, taper: 0.8, taperLen: 22, color: 'pencil' },
      construct: { w: 1.9, amp: 0.6, freq: 0.5, tex: 'pencil', ribbon: true, pressure: 0.55, taper: 0.9, taperLen: 80, color: 'pencilSoft', alpha: 0.6 },
      crayon: { w: 15, amp: 1.8, freq: 0.7, tex: 'wax', ribbon: true, pressure: 0.5, taper: 0.85, taperLen: 70, color: 'cr1', alpha: 0.9 },
      wax: { w: 6.5, amp: 0.9, freq: 1.6, step: 9, tex: 'wax', ribbon: true, pressure: 0.6, taper: 0.55, taperLen: 12, color: 'cr1' },
      outline: { w: 6, amp: 0.45, freq: 0.5, tex: 'inkV', cap: 'butt', color: 'a2' },
      data: { w: 10, amp: 0.45, freq: 0.5, tex: 'inkV', cap: 'butt', color: 'a2' },
      guide: { w: 4, amp: 0.35, freq: 0.5, tex: 'inkV', cap: 'butt', color: 'a2' },
      hair: { w: 2.4, amp: 0.3, freq: 0.5, tex: 'inkV', cap: 'butt', color: 'a2' },
      hand: { w: 3, amp: 1.3, freq: 1.4, tex: 'chalk', ribbon: true, pressure: 0.45, taper: 0.8, taperLen: 22, color: 'pencil' },
      accent: { w: 15, amp: 1.8, freq: 0.7, tex: 'wax', ribbon: true, pressure: 0.5, taper: 0.85, taperLen: 70, color: 'cr1', alpha: 0.9 }
    },
    shadow: null,
    bases: { A: 'a1', T: 'a2', U: 'a2', G: 'a3', C: 'plum' },
    safe: 56, floor: 28,
    press: {
      pinks: [PINK, PINKT, CR1].map(function (s) { return s.toLowerCase(); }),
      under: { a2: 'a3', ink: 'a1', a1: 'a3', a1t: 'a3', a3: 'a1', plum: 'a1', soft: 'a3' },
      textSafe: { a1: 'a1t', cr1: 'a1t' },
      mis: [7, 6], dotK: 0.72, fillAlpha: 0.72, hatchAlpha: 0.72, dim: 0.4
    },
    furniture: function (S, m) { F.press.furniture(S, m); }
  };
  /* fills come from the same factory as the day theme (defined in ../press/theme.js); until it has loaded,
     F.theme() gets a placeholder and the real fills are installed the moment the kit is available */
  F.theme(T);
  if (F.pressFills) T.fills = Object.assign({}, T.fills, F.pressFills(T));
  else { T.press.needFills = true; need('press/theme.js'); }
})();
