/*
question:  How do Helper T, Killer T, and Regulatory T cells differ, and how do they clear an infection without destroying healthy tissue?
hook:      A patch of 8 body cells (2 infected, 6 healthy) bathed in tissue fluid, each displaying protein scraps on MHC surface trays.
wrong:     Send one fierce Killer T straight into the patch alone; without Helper's growth signal it stays 1 cell while virus spreads from 2 to 4 infected cells.
toy:       8 body cells (2 infected, 6 healthy), IL-2 cytokine level 0..80 (division threshold 30), Killer T count 1 -> 4 -> 1, Killer rim 3 receptors vs Treg rim 12 traps, simulated over 10 days via K.sim (SIM_NORMAL, SIM_NO_HELPER, SIM_NO_TREG).
picture:   Three distinct lymphocyte cousins sharing one curved bean-shaped nucleus (pink Helper with 1-arm CD4, violet Killer with 2-prong CD8 and dark lytic granules, ringed Treg crowned with 12 IL-2 trap cups) acting around an 8-cell patch and a flowing pink IL-2 stream.
anatomy:
  - *Curved kidney-bean lymphocyte nucleus* (shared family silhouette across all three T cells)
  - *TCR* (Y-fork receptor reading the viral fragment)
  - *CD4 clasp* (slender 1-arm co-receptor on Helper & Treg matching MHC-II)
  - *CD8 clasp* (twin-prong co-receptor on Killer matching MHC-I)
  - *Lytic granules & perforin pores* (granules migrate to the synapse and punch transmembrane pores)
  - *High-affinity IL-2 trap cups* (12 curved catcher cups on Treg vs 3 receptors on Killer)
  - *MHC-I (1-stem tray on body cells) & MHC-II (2-stem cradle on dendritic scout)*
  - *Epithelial body cells* (plump rounded mosaic) & *star-branched dendritic scout cell*
medium:    Interstitial tissue fluid carrying dissolved IL-2 cytokine; silent at rest, streams fast outward from Helper T toward Killer T along streamlines, then physically bends into Treg's dense trap crown as a hydrodynamic sink, draining downwind concentration below threshold 30.
scales:    wide (8-cell patch in tissue fluid) · close (cell-to-cell docking, division, IL-2 stream capture) · micro (L.lens on MHC-I vs MHC-II trays, CD4/MHC-II lock, CD8/MHC-I perforin pores, dual lenses comparing 3 Killer receptors vs 12 Treg traps).
chain:
  - present -> viral scrap rises onto MHC-I/II surface trays (mhc1, mhc2)
  - dock    -> Helper CD4 locks 2-stem MHC-II on dendritic scout (cd4dock)
  - pour    -> Helper vesicles release flowing pink IL-2 stream (cytokine)
  - divide  -> Killer drinks IL-2 above 30, pinches and splits 1 -> 4 (expand)
  - lock    -> Killer CD8 locks 1-stem MHC-I on infected cell, skips round self scrap (cd8lock)
  - punch   -> lytic granules migrate to membrane and fire perforin pores, target shrinks (perforin)
  - drain   -> Treg 12 traps bend IL-2 stream into sink, dropping level 80 -> 12 below 30 (cups, drain)
  - calm    -> extra Killers stand down 4 -> 1, leaving all 6 healthy cells intact (drain, settle)
doubts:
  - Why can't one Killer T handle it alone? -> wrong (1 stays 1, virus spreads 2 -> 4)
  - How does a T cell see a virus hiding inside a cell? -> mhc1 (L.lens shows viral scrap lifted onto MHC-I)
  - Why doesn't Helper T kill the scout it locks onto? -> cytokine (lean on Helper showing vesicles, no dark granules)
  - How does Helper reach Killer across tissue fluid? -> expand (L.flow IL-2 stream reaches Killer, driving 1 -> 4 split)
  - How does Killer avoid harming healthy neighbours? -> cd8lock & perforin (round self scraps skipped; pores punch only across locked CD8/MHC-I synapse)
  - Why don't Killers stop by themselves when virus hits 0? -> predict & tregEnter (lingering IL-2 at 80 keeps Killers armed toward healthy cells)
  - How does Treg stop Killers without killing them? -> cups & drain (dual lens 3 vs 12 cups; hydrodynamic sink bends IL-2 flow below 30)
  - What breaks if Helper or Treg is missing? -> breakH (no IL-2 -> 7 of 8 infected) & breakR (IL-2 stuck at 80 -> 6 to 2 healthy)
moments:
  - patch:   lone Killer clears 1 cell while virus spreads 2 -> 4 around it
  - trays:   side-by-side L.lens on 1-stem MHC-I vs 2-stem MHC-II loading viral scraps
  - helper:  CD4 snapping onto MHC-II in L.lens, then pink IL-2 flow erupting across fluid
  - expand:  1 Killer T physically pinching and splitting into 4 armed copies in the stream
  - strike:  lytic granules sliding to the synapse and perforin punching visible pores in L.lens
  - cups:    dual L.lens side-by-side showing 3 Killer receptors vs 12 Treg cups pulling IL-2 dots
  - drain:   the hydrodynamic sink visually bending live IL-2 streamlines into Treg's rim as IL-2 drops 80 -> 12
  - curve:   riding dots sweeping day 0 -> 10 across the plain K.sim dynamics plot
  - breaks:  twin 8-cell patches failing oppositely when Helper vs Treg is removed
terms:
  - MHC: surface display tray (1-stem MHC-I on body cells, 2-stem MHC-II on scouts)
  - CD4+ HELPER: the signaler T cell with 1-arm CD4 clasp
  - CYTOKINE / IL-2: the flowing growth messenger
  - CD8+ KILLER: the striker T cell with 2-prong CD8 clasp and lytic granules
  - TREG: regulatory T cell, the brake crowned with 12 IL-2 trap cups
breaks:    Removing Helper T locks IL-2 at 0 (virus claims 7 of 8 cells); removing Treg locks IL-2 at 80 (6 Killers shred healthy cells from 6 to 2).
remember:  Helper T raises the signal, Killer T clears the infected, and Regulatory T drains the signal so healthy tissue survives.
*/
(function () {
  var F = Fable, K = F.kit, G = F.geo;
  var fmt = K.fmt, words = K.words;

  // --- Computed Toy Numbers & Deterministic Simulation (K.sim) ---
  var TOTAL_CELLS = 8, INF0 = 2, HEALTHY0 = 6, KILLER0 = 1;
  var THRESH = 30, KILLER_CUPS = 3, TREG_CUPS = 12;
  var DAYS = 10, STEPS = 40, DT = DAYS / STEPS;

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function immuneSim(hasHelper, hasTreg) {
    return K.sim({ day: 0, inf: INF0, hlth: HEALTHY0, killer: KILLER0, il2: 0, treg: 0 }, function (s, k) {
      var day = (k + 1) * DT;
      var activeHelper = hasHelper && s.inf > 0.05;
      var tregBuild = hasTreg && (s.il2 > THRESH || s.treg > 0.1) && day >= 3.5 ? clamp(s.treg + 0.12, 0, 1) : 0;
      var il2Prod = activeHelper ? (1 - 0.85 * tregBuild) * 9.5 : 0;
      var il2Drain = hasTreg ? (0.4 + 6.7 * tregBuild) * (s.il2 / 80) : 0.3 * (s.il2 / 80);
      var il2 = clamp(s.il2 + il2Prod - il2Drain, 0, 80);
      if (!hasTreg && hasHelper && day >= 3.0) il2 = 80;
      var killerRate = il2 > THRESH ? (hasTreg ? 0.36 : 0.45) * ((il2 - THRESH) / 50) : -0.32;
      var killerCap = hasTreg ? 4.0 : 6.0;
      var killer = clamp(s.killer + killerRate, 1, killerCap);
      var spread = s.inf > 0.01 ? 0.27 * (1 - s.inf / TOTAL_CELLS) * s.inf : 0;
      var clear = s.inf > 0.01 ? 0.22 * s.killer : 0;
      var inf = clamp(s.inf + spread - clear, 0, 7.0);
      var friendlyFire = (!hasTreg && s.inf < 0.2 && s.killer > 3) ? 0.056 * (s.killer - 3) : 0;
      var hlth = clamp(hasHelper ? (hasTreg ? HEALTHY0 : s.hlth - friendlyFire) : (TOTAL_CELLS - inf), 0, HEALTHY0);
      return { day: day, inf: inf, hlth: hlth, killer: killer, il2: il2, treg: tregBuild };
    }, STEPS);
  }

  var SIM_NORMAL = immuneSim(true, true);
  var SIM_NO_HELPER = immuneSim(false, true);
  var SIM_NO_TREG = immuneSim(true, false);

  function maxOf(arr, key) {
    return arr.reduce(function (m, s) { return Math.max(m, s[key]); }, 0);
  }
  function simAt(arr, day) {
    var f = clamp(day / DT, 0, STEPS);
    var i0 = Math.floor(f), i1 = Math.min(STEPS, i0 + 1), u = f - i0;
    var a = arr[i0], b = arr[i1];
    return {
      day: day,
      inf: lerp(a.inf, b.inf, u),
      hlth: lerp(a.hlth, b.hlth, u),
      killer: lerp(a.killer, b.killer, u),
      il2: lerp(a.il2, b.il2, u),
      treg: lerp(a.treg, b.treg, u)
    };
  }

  var SPREAD_ALONE = Math.round(SIM_NO_HELPER[8].inf);
  var IL2_PEAK = Math.round(maxOf(SIM_NORMAL, 'il2'));
  var IL2_CALM = Math.round(SIM_NORMAL[STEPS].il2);
  var KILLER_PEAK = Math.round(maxOf(SIM_NORMAL, 'killer'));
  var KILLER_END = Math.round(SIM_NORMAL[STEPS].killer);
  var CLEAR_DAY = Math.ceil(SIM_NORMAL.find(function (s) { return s.inf < 0.05; }).day);
  var NO_H_INF = Math.round(SIM_NO_HELPER[STEPS].inf);
  var NO_R_HLTH = Math.round(SIM_NO_TREG[STEPS].hlth);
  var NO_R_KILL = Math.round(SIM_NO_TREG[STEPS].killer);

  // --- Pure Geometry & Biological Figure Helpers (ADV.md §5) ---

  // 1. organicCircle: deterministic organic closed cell outline
  function organicCircle(r, n, amp, phase) {
    var pts = [], k;
    for (k = 0; k < n; k++) {
      var a = (k / n) * Math.PI * 2;
      var rad = r * (1 + amp * Math.cos(2 * a + phase) + 0.55 * amp * Math.sin(3 * a - phase));
      pts.push([rad * Math.cos(a), rad * Math.sin(a)]);
    }
    return pts;
  }

  // Kidney-bean nucleus centered toward -x, concave notch facing active pole (+x)
  function beanNucleusPts(scale) {
    var pts = [], n = 28, k;
    for (k = 0; k < n; k++) {
      var a = (k / n) * Math.PI * 2;
      var x = -22 + 40 * Math.cos(a) - 18 * Math.exp(-Math.pow(Math.sin(a), 2) * 3.5) * (Math.cos(a) > 0 ? Math.cos(a) : 0);
      var y = 52 * Math.sin(a);
      pts.push([x * scale, y * scale]);
    }
    return pts;
  }

  // Sharp notched viral peptide triangle vs smooth self-scrap circle
  function viralScrapPts(cx, cy, r) {
    return [
      [cx - r, cy - r * 0.72],
      [cx + r * 1.05, cy],
      [cx - r * 0.25, cy + r * 0.12],
      [cx - r, cy + r * 0.78]
    ];
  }

  function cupShapePts(rBase, angDeg, widthDeg, depth) {
    var rad = angDeg * Math.PI / 180, hw = widthDeg * Math.PI / 180;
    var a0 = rad - hw, a1 = rad + hw;
    var x0 = rBase * Math.cos(a0), y0 = rBase * Math.sin(a0);
    var x1 = (rBase + depth) * Math.cos(a0 - hw * 0.35), y1 = (rBase + depth) * Math.sin(a0 - hw * 0.35);
    var xm = (rBase + depth * 0.32) * Math.cos(rad), ym = (rBase + depth * 0.32) * Math.sin(rad);
    var x2 = (rBase + depth) * Math.cos(a1 + hw * 0.35), y2 = (rBase + depth) * Math.sin(a1 + hw * 0.35);
    var x3 = rBase * Math.cos(a1), y3 = rBase * Math.sin(a1);
    return [[x1, y1], [x0, y0], [xm, ym], [x3, y3], [x2, y2]];
  }

  // 2. tCellFigure: unified Helper, Killer, and Regulatory T cell family
  function tCellFigure(S, kind, pose, opts) {
    var L = F.look;
    opts = opts || {};
    var R = 90, seed = opts.seed || ('tc-' + kind);
    return L.figure(S, seed, pose, function (P) {
      var phase = kind === 'helper' ? 0.3 : kind === 'killer' ? 1.5 : 2.6;
      var bodyLocal = organicCircle(R, 44, 0.045, phase);
      var body = P(bodyLocal);

      if (kind === 'helper') {
        L.path(S, body, { fill: 'a1', stroke: false, seed: seed + '-b' });
      } else if (kind === 'killer') {
        L.path(S, body, { fill: 'a2', stroke: false, seed: seed + '-b' });
      } else {
        L.path(S, body, { fill: { color: 'a2', tone: 0.72 }, stroke: false, seed: seed + '-b' });
      }

      L.within(S, body, function () {
        if (kind === 'treg') {
          L.path(S, P(organicCircle(73, 40, 0.03, phase)), { color: 'paper', w: P.len(7), closed: true });
        }
        var nucPts = P(beanNucleusPts(kind === 'treg' ? 0.9 : 1.0));
        if (kind === 'helper') {
          L.path(S, nucPts, { fill: { color: 'a2', tone: 0.76 }, stroke: false, seed: seed + '-n' });
        } else if (kind === 'killer') {
          L.path(S, nucPts, { fill: 'ink', color: 'paper', w: P.len(4), closed: true, seed: seed + '-n' });
        } else {
          L.path(S, nucPts, { fill: 'a2', stroke: false, seed: seed + '-n' });
        }

        // Helper secretory vesicles (pale paper bubbles, NO dark lytic granules)
        if (kind === 'helper') {
          var vShift = opts.vesicleShift || 0;
          var vSpots = [[32, -30], [46, -10], [50, 14], [34, 34], [20, 6], [62, -22], [60, 22]];
          vSpots.forEach(function (pt, idx) {
            var vx = pt[0] + vShift * (74 - pt[0]) * 0.55;
            var vy = pt[1] * (1 - 0.3 * vShift);
            var vp = P([[vx, vy]])[0];
            L.disc(S, vp[0], vp[1], P.len(idx % 2 === 0 ? 8.5 : 6.8), { color: 'paper' });
          });
        }

        // Killer dark lytic granules migrating toward contact pole (+x)
        if (kind === 'killer') {
          var gShift = opts.granuleShift || 0;
          var gSpots = [[24, -42], [38, -22], [36, 20], [22, 42], [48, 2], [12, -14], [14, 16]];
          gSpots.forEach(function (pt, idx) {
            var gx = lerp(pt[0], 76 - (idx % 2) * 8, gShift);
            var gy = lerp(pt[1], (idx - 3) * 8.5, gShift);
            var gp = P([[gx, gy]])[0];
            L.disc(S, gp[0], gp[1], P.len(7.5), { color: 'ink' });
            if (P.k > 1.0) L.disc(S, gp[0], gp[1], P.len(3.5), { color: 'paper' });
          });
        }

        if (P.k > 1.1) {
          L.texture(S, body, 'stipple', { n: 22, size: P.len(2.2), color: 'paper' });
        }
      });

      // --- Exterior Receptors ---
      var recColor = 'a2';
      // 1. TCR Y-fork at 0 deg (unless cupArc mode hides non-cup edge)
      if (!opts.cupArc) {
        L.path(S, P([[88, 0], [114, 0]]), { color: recColor, w: P.len(6.5) });
        L.path(S, P([[128, -16], [114, 0], [128, 16]]), { color: recColor, w: P.len(6) });
      }

      // 2. Co-receptor at -28 deg: Helper & Treg = slender 1-arm CD4; Killer = twin-prong CD8
      if (!opts.cupArc) {
        var cAng = -28 * Math.PI / 180;
        var ca = Math.cos(cAng), sa = Math.sin(cAng);
        var nx = -sa, ny = ca;
        if (kind === 'killer') {
          [-6, 6].forEach(function (off) {
            L.path(S, P([
              [86 * ca + off * nx, 86 * sa + off * ny],
              [132 * ca + off * nx, 132 * sa + off * ny]
            ]), { color: recColor, w: P.len(5.5) });
          });
          L.path(S, P([
            [128 * ca - 10 * nx, 128 * sa - 10 * ny],
            [136 * ca, 136 * sa],
            [128 * ca + 10 * nx, 128 * sa + 10 * ny]
          ]), { color: recColor, w: P.len(5) });
        } else {
          L.path(S, P([
            [86 * ca, 86 * sa],
            [126 * ca, 126 * sa],
            [134 * ca - 8 * nx, 134 * sa - 8 * ny]
          ]), { color: recColor, w: P.len(5.5) });
        }
      }

      // 3. IL-2 receptor cups: 3 sparse on Killer vs 12 dense crown on Treg
      if (kind === 'killer' && opts.cups !== false) {
        var kAngles = opts.cupArc ? [-42, 0, 42] : [96, -96, 150];
        kAngles.forEach(function (deg) {
          L.path(S, P(cupShapePts(R - 1, deg, 6.5, 16)), { color: 'a2', w: P.len(5) });
        });
      }
      if (kind === 'treg' && opts.cups !== false) {
        var nCups = opts.cupArc ? 9 : TREG_CUPS;
        var i;
        for (i = 0; i < nCups; i++) {
          var deg = opts.cupArc ? (-48 + i * 12) : (15 + i * 30);
          var cPts = cupShapePts(R - 1, deg, 4.2, 16);
          L.path(S, P(cPts), { color: 'a2', w: P.len(4.8) });
          if (opts.captured && i % 2 === 0) {
            var rad = deg * Math.PI / 180;
            var dp = P([[(R + 8) * Math.cos(rad), (R + 8) * Math.sin(rad)]])[0];
            L.disc(S, dp[0], dp[1], P.len(5.5), { color: 'a1' });
          }
        }
      }

      L.shade(S, body, { light: 135, color: kind === 'helper' ? 'a2' : 'a1', depth: 0.14 });
      L.shine(S, body, { light: 135, kind: 'glint' });
    });
  }

  // 3. bodyCellFigure: epithelial body cell with 1-stem MHC-I tray and optional perforin pores
  function bodyCellFigure(S, pose, opts) {
    var L = F.look;
    opts = opts || {};
    var sc = 1 - 0.62 * (opts.shrink || 0);
    var R = 76 * sc, seed = opts.seed || 'bcell';
    return L.figure(S, seed, pose, function (P) {
      var body = P(organicCircle(R, 36, 0.065, opts.phase || 0.7));
      var inf = !!opts.infected;

      L.path(S, body, { fill: inf ? 'a1' : { color: 'a2', tone: 0.36 }, stroke: false, seed: seed + '-b' });
      L.within(S, body, function () {
        var nuc = P(organicCircle(28 * sc, 24, 0.09, 1.1));
        L.path(S, nuc, { fill: { color: 'a2', tone: inf ? 0.48 : 0.65 }, stroke: false, seed: seed + '-n' });
        if (inf && P.k > 0.6) {
          var specks = [[-30, -24], [28, -32], [24, 30], [-28, 28], [0, -44]];
          specks.forEach(function (sp, idx) {
            L.path(S, P(viralScrapPts(sp[0] * sc, sp[1] * sc, 5.5 * sc)), { fill: 'paper', stroke: false, seed: seed + '-v' + idx });
          });
        }
        if (inf && P.k > 1.1) {
          L.texture(S, body, 'stipple', { n: 26, size: P.len(2.4), color: 'paper' });
        }
      });

      // 1-stem MHC-I tray
      if (!opts.hideMhc && sc > 0.45) {
        var ang = (opts.mhcAngle || 0) * Math.PI / 180;
        var ca = Math.cos(ang), sa = Math.sin(ang);
        var nx = -sa, ny = ca;
        var baseR = R - 2, tipR = R + 24 * sc;
        L.path(S, P([[baseR * ca, baseR * sa], [tipR * ca, tipR * sa]]), { color: 'a2', w: P.len(5.5) });
        L.path(S, P([
          [(tipR + 6) * ca - 12 * nx, (tipR + 6) * sa - 12 * ny],
          [tipR * ca - 9 * nx, tipR * sa - 9 * ny],
          [tipR * ca + 9 * nx, tipR * sa + 9 * ny],
          [(tipR + 6) * ca + 12 * nx, (tipR + 6) * sa + 12 * ny]
        ]), { color: 'a2', w: P.len(5) });

        var present = opts.present !== undefined ? opts.present : 1;
        var cargoR = lerp(R - 22, tipR + 8, present);
        var cx = cargoR * ca, cy = cargoR * sa;
        if (inf) {
          L.path(S, P(G.turn(viralScrapPts(cx, cy, 10 * sc), cx, cy, opts.mhcAngle || 0)), { fill: 'a1', stroke: false, seed: seed + '-pep' });
        } else {
          L.path(S, P(G.move(organicCircle(8.5 * sc, 16, 0.02, 0), cx, cy)), { fill: { color: 'a2', tone: 0.72 }, stroke: false, seed: seed + '-self' });
        }
      }

      // Perforin transmembrane pores + entering enzyme dots
      if (opts.pores > 0.05 && sc > 0.45) {
        var pBase = (opts.mhcAngle || 0);
        [-18, 0, 18].forEach(function (dAng, idx) {
          var a = (pBase + dAng) * Math.PI / 180;
          var ca2 = Math.cos(a), sa2 = Math.sin(a), nx2 = -sa2, ny2 = ca2;
          var rIn = R - 16 * opts.pores, rOut = R + 9 * opts.pores;
          var pw = 5.5 * opts.pores;
          L.path(S, P([[rIn * ca2, rIn * sa2], [rOut * ca2, rOut * sa2]]), { color: 'paper', w: P.len(pw * 1.9) });
          [-pw, pw].forEach(function (off) {
            L.path(S, P([
              [rIn * ca2 + off * nx2, rIn * sa2 + off * ny2],
              [rOut * ca2 + off * nx2, rOut * sa2 + off * ny2]
            ]), { color: 'a2', w: P.len(3.8) });
          });
          if (opts.enzymes > 0.05) {
            var ezR = lerp(R + 12, R - 34, opts.enzymes);
            var ep = P([[ezR * ca2, ezR * sa2]])[0];
            L.disc(S, ep[0], ep[1], P.len(4.8), { color: 'a2' });
          }
        });
      }

      L.shade(S, body, { light: 135, color: 'a2', depth: 0.13 });
      L.shine(S, body, { light: 135, kind: 'glint' });
    });
  }

  // 4. scoutCellFigure: star-branched dendritic cell with 2-stem MHC-II cradle
  function scoutCellFigure(S, pose, opts) {
    var L = F.look;
    opts = opts || {};
    var seed = opts.seed || 'scout';
    return L.figure(S, seed, pose, function (P) {
      var pts = [], n = 56, k;
      for (k = 0; k < n; k++) {
        var a = (k / n) * Math.PI * 2;
        var arm0 = Math.exp(-Math.pow(Math.sin(a * 0.5), 2) * 14) * 56;
        var arms = Math.pow(Math.max(0, Math.cos(6 * a + 0.5)), 2) * 40;
        var rad = 58 + Math.max(arm0, arms);
        pts.push([rad * Math.cos(a), rad * Math.sin(a)]);
      }
      var body = P(pts);
      L.path(S, body, { fill: { color: 'a2', tone: 0.52 }, stroke: false, seed: seed + '-b' });
      L.within(S, body, function () {
        L.path(S, P(organicCircle(32, 26, 0.14, 0.4)), { fill: { color: 'a2', tone: 0.85 }, stroke: false, seed: seed + '-n' });
        if (P.k > 0.9) L.texture(S, body, 'stipple', { n: 30, size: P.len(2.4), color: 'paper' });
      });

      // 2-stem MHC-II cradle at presenting arm tip (+x = 114)
      var baseX = 110, tipX = 138;
      [-7, 7].forEach(function (yy) {
        L.path(S, P([[baseX, yy], [tipX, yy]]), { color: 'a2', w: P.len(5.2) });
      });
      L.path(S, P([[tipX + 8, -15], [tipX, -11], [tipX, 11], [tipX + 8, 15]]), { color: 'a2', w: P.len(5.2) });

      var load = opts.load !== undefined ? opts.load : 1;
      var cx = lerp(66, tipX + 8, load);
      L.path(S, P(viralScrapPts(cx, 0, 10.5)), { fill: 'a1', stroke: false, seed: seed + '-pep' });

      L.shade(S, body, { light: 135, color: 'a1', depth: 0.14 });
      L.shine(S, body, { light: 135, kind: 'glint' });
    });
  }

  // 5. cytokineField & cytokineStreams: pure 2D IL-2 vector field & hydrodynamic sink
  function cytokineField(cfg) {
    var hx = cfg.hx, hy = cfg.hy, emit = cfg.emit || 0, sink = cfg.sink || 0;
    var tx = cfg.tx, ty = cfg.ty;
    return function (x, y) {
      if (emit <= 0.02) return [0, 0];
      var dxH = Math.max(20, x - hx);
      var spreadY = (y - hy) * 0.24 * clamp(1 - dxH / 700, 0, 1);
      var damp = (sink > 0.02 && tx !== undefined) ? (1 - 0.60 * sink * smoothstep(tx - 40, tx + 220, x)) : 1;
      var baseSpeed = (120 + 250 * emit) * damp;
      var vx = baseSpeed, vy = spreadY;
      if (sink > 0.02 && tx !== undefined) {
        var sx = tx - x, sy = ty - y;
        var r = Math.hypot(sx, sy);
        if (r < 84 * (0.65 + 0.35 * sink)) return [0, 0];
        var r2 = sx * sx + sy * sy + 3200;
        var pull = sink * 185000 / r2;
        vx += pull * (sx / Math.max(1, r));
        vy += pull * (sy / Math.max(1, r));
      }
      return [vx, vy];
    };
  }

  function cytokineStreams(cfg) {
    if (cfg.emit <= 0.02) return [];
    var f = cytokineField(cfg);
    var rake = K.rake(cfg.rx0, cfg.ry0, cfg.rx0, cfg.ry1, cfg.lines || 8);
    var b = cfg.box;
    var boxObj = Array.isArray(b) ? G.box(b[0], b[1], b[2] - b[0], b[3] - b[1]) : b;
    var lines = K.streams(f, rake, { n: cfg.steps || 200, box: boxObj });
    if (!Array.isArray(b)) return lines;
    return lines.map(function (ln) {
      return ln.filter(function (pt) {
        return pt[0] >= b[0] && pt[0] <= b[2] && pt[1] >= b[1] && pt[1] <= b[3];
      });
    }).filter(function (ln) { return ln.length >= 2; });
  }

  // Shared horizontal IL-2 gauge helper
  function drawIl2Gauge(S, level, x, y, w) {
    var L = F.look;
    var x0 = x - w / 2;
    L.line(S, x0, y, x0 + w, y, { color: 'faint', w: 12 });
    var fillW = w * clamp(level / 80, 0, 1);
    if (fillW > 2) L.line(S, x0, y, x0 + fillW, y, { color: 'a1', w: 14 });
    var tx = x0 + w * (THRESH / 80);
    L.line(S, tx, y - 22, tx, y + 22, { color: 'a2', w: 4 });
    L.label(S, 'IL-2  ' + fmt(Math.round(level), 0), x0 - 30, y, { size: 46, color: 'a1', anchor: 'end' });
    L.label(S, 'LIMIT ' + fmt(THRESH, 0), tx, y + 50, { size: 44, color: 'a2' });
  }

  // --- Scene 1: patchScene (hook, wrong) ---
  var PATCH_POS = [
    [600, 415], [840, 400], [1080, 420], [1320, 405],
    [620, 695], [860, 710], [1100, 690], [1340, 705]
  ];
  function patchScene(S, c) {
    var L = F.look;
    var strike = c.v('strike', 0);
    var dropOne = c.v('dropOne', 0);
    var spread = c.v('spread', 0);

    c.part('patch:hlth', function () {
      [3, 6, 7].forEach(function (idx) {
        bodyCellFigure(S, { x: PATCH_POS[idx][0], y: PATCH_POS[idx][1], k: 1.12 }, {
          infected: false, mhcAngle: 180, phase: idx * 0.8, seed: 'ph-' + idx
        });
      });
    });

    c.part('patch:inf', function () {
      // Cell 0 starts infected, cleared by lone Killer during dropOne
      bodyCellFigure(S, { x: PATCH_POS[0][0], y: PATCH_POS[0][1], k: 1.12 }, {
        infected: dropOne < 0.9, shrink: dropOne, pores: dropOne > 0.1 && dropOne < 0.9 ? 0.8 : 0,
        mhcAngle: 180, phase: 0.2, seed: 'pi-0'
      });
      // Cell 4 starts infected and stays infected
      bodyCellFigure(S, { x: PATCH_POS[4][0], y: PATCH_POS[4][1], k: 1.12 }, {
        infected: true, mhcAngle: 180, phase: 1.4, seed: 'pi-4'
      });
      // Cells 1, 2, 5 turn pink infected when virus spreads (2 - 1 + 3 = 4 infected)
      [1, 2, 5].forEach(function (idx, order) {
        var infOn = spread > 0.2 + order * 0.2;
        bodyCellFigure(S, { x: PATCH_POS[idx][0], y: PATCH_POS[idx][1], k: 1.12 }, {
          infected: infOn, mhcAngle: 180, phase: idx * 0.9, seed: 'pi-' + idx
        });
      });
    });

    c.part('lone', function (q) {
      var kx = lerp(230, 415, strike) + (1 - q) * -80;
      var ky = lerp(550, 415, strike);
      tCellFigure(S, 'killer', { x: kx, y: ky, k: 1.12, turn: 0 }, {
        granuleShift: strike * (1 - dropOne * 0.6), seed: 'lone-k'
      });
    });

    c.part('count', function () {
      L.label(S, fmt(INF0, 0) + ' OF ' + fmt(TOTAL_CELLS, 0) + ' INFECTED', 960, 140, { size: 52, color: 'a1' });
    });

    c.part('spreadCount', function () {
      L.label(S, fmt(KILLER0, 0) + ' KILLER  ·  ' + fmt(SPREAD_ALONE, 0) + ' INFECTED', 960, 140, { size: 52, color: 'a1' });
    });
  }

  // --- Scene 2: traysScene (mhc1, mhc2) ---
  function traysScene(S, c) {
    var L = F.look;
    var load1 = c.v('load1', 0);
    var load2 = c.v('load2', 0);

    c.part('cell', function () {
      bodyCellFigure(S, { x: 280, y: 400, k: 1.45 }, {
        infected: true, mhcAngle: 0, present: load1, seed: 'tr-cell'
      });
    });

    c.part('scout', function () {
      scoutCellFigure(S, { x: 1600, y: 400, k: 1.25, turn: 180 }, {
        load: load2, seed: 'tr-scout'
      });
    });

    c.part('lens1', function () {
      L.lens(S, { at: [418, 400], r: 44, to: [510, 675], R: 200 }, function (Z) {
        bodyCellFigure(S, Z.pose({ x: 280, y: 400, k: 1.45 }), {
          infected: true, mhcAngle: 0, present: load1, seed: 'tr-cell-z'
        });
      });
    });

    c.part('lens2', function () {
      L.lens(S, { at: [1415, 400], r: 44, to: [1340, 675], R: 200 }, function (Z) {
        scoutCellFigure(S, Z.pose({ x: 1600, y: 400, k: 1.25, turn: 180 }), {
          load: load2, seed: 'tr-scout-z'
        });
      });
    });

    c.part('term:mhc', function () {
      L.term(S, 'MHC', 960, 145, { size: 54 });
    });
  }

  // --- Scene 3: helperScene (cd4dock, cytokine) ---
  function helperScene(S, c) {
    var L = F.look;
    var approach = c.v('approach', 0);
    var lock4 = c.v('lock4', 0);
    var emit = c.v('emit', 0);
    var hx = lerp(1100, 818, approach) + lerp(0, 12, lock4);
    var hy = 540;

    c.part('scout', function () {
      scoutCellFigure(S, { x: 460, y: 540, k: 1.32, turn: 0 }, { load: 1, seed: 'hlp-scout' });
    });

    c.part('helper', function () {
      tCellFigure(S, 'helper', { x: hx, y: hy, k: 1.32, turn: 180 }, {
        vesicleShift: emit, seed: 'hlp-cell'
      });
    });

    c.part('dockLens', function () {
      L.lens(S, { at: [648, 520], r: 46, to: [1420, 540], R: 225 }, function (Z) {
        scoutCellFigure(S, Z.pose({ x: 460, y: 540, k: 1.32, turn: 0 }), { load: 1, seed: 'hlp-scout-z' });
        tCellFigure(S, 'helper', Z.pose({ x: hx, y: hy, k: 1.32, turn: 180 }), { vesicleShift: emit, seed: 'hlp-cell-z' });
      });
    });

    c.part('vesicles', function () {
      L.label(S, 'VESICLES · NO GRANULES', hx, 240, { size: 46, color: 'a2' });
      L.arrow(S, hx, 280, hx - 20, 405, { color: 'a2', w: 5 });
    });

    c.part('stream', function () {
      var lines = cytokineStreams({
        hx: hx, hy: hy, emit: Math.max(0.05, emit), sink: 0,
        rx0: hx + 115, ry0: 360, ry1: 720, lines: 8, box: [hx + 95, 265, 1760, 825]
      });
      L.flow(S, lines, { t: c.now, color: 'a1', w: 6.5, dash: 0.24, every: 0.85, dots: true });
    });

    c.part('term:helper', function () {
      L.term(S, 'CD4+ HELPER', 960, 140, { size: 54 });
    });

    c.part('term:cyto', function () {
      L.term(S, 'CYTOKINE', 1240, 140, { size: 52 });
      L.label(S, 'IL-2', 1490, 140, { size: 52, color: 'a1', anchor: 'start' });
    });
  }

  // --- Scene 4: expandScene (expand) ---
  function expandScene(S, c) {
    var L = F.look, ease = F.filmEase;
    var div = c.v('div', 0);
    var u1 = clamp(div * 2, 0, 1);
    var u2 = clamp((div - 0.5) * 2, 0, 1);

    c.part('stream', function () {
      var lines = cytokineStreams({
        hx: 80, hy: 540, emit: 1, sink: 0,
        rx0: 150, ry0: 320, ry1: 760, lines: 8, box: [130, 270, 790, 810]
      });
      L.flow(S, lines, { t: c.now, color: 'a1', w: 6.5, dash: 0.24, every: 0.85, dots: true });
    });

    c.part('army', function () {
      var dy = 148 * ease(u1);
      var dx = 152 * ease(u2);
      var pairs = [
        [960 - dx, 540 - dy], [960 + dx, 540 - dy],
        [960 - dx, 540 + dy], [960 + dx, 540 + dy]
      ];
      if (u1 > 0.08 && u1 < 0.58) {
        L.line(S, 960, 540 - dy * 0.6, 960, 540 + dy * 0.6, { color: 'a2', w: 68 * (1 - u1 / 0.58) });
      }
      if (u2 > 0.08 && u2 < 0.58) {
        var bw = 58 * (1 - u2 / 0.58);
        L.line(S, 960 - dx * 0.6, 540 - dy, 960 + dx * 0.6, 540 - dy, { color: 'a2', w: bw });
        L.line(S, 960 - dx * 0.6, 540 + dy, 960 + dx * 0.6, 540 + dy, { color: 'a2', w: bw });
      }
      var countShow = div < 0.05 ? 1 : (div < 0.5 ? 2 : 4);
      var positions = countShow === 1 ? [[960, 540]] : (countShow === 2 ? [[960, 540 - dy], [960, 540 + dy]] : pairs);
      positions.forEach(function (pos, i) {
        tCellFigure(S, 'killer', { x: pos[0], y: pos[1], k: 1.02, turn: 180 }, { seed: 'exp-k-' + i });
      });
    });

    c.part('kcount', function () {
      var shownN = div < 0.2 ? 1 : (div < 0.72 ? 2 : KILLER_PEAK);
      L.num(S, fmt(shownN, 0), 1590, 500, { size: 220, color: 'a2' });
      L.label(S, 'KILLERS', 1590, 650, { size: 46, color: 'a2' });
    });

    c.part('term:killer', function () {
      L.term(S, 'CD8+ KILLER', 960, 140, { size: 54 });
    });
  }

  // --- Scene 5: strikeScene (cd8lock, perforin) ---
  function strikeScene(S, c) {
    var L = F.look;
    var approach = c.v('approach', 0);
    var lock8 = c.v('lock8', 0);
    var gran = c.v('gran', 0);
    var pores = c.v('pores', 0);
    var clear = c.v('clear', 0);
    var kx = lerp(520, 725, approach) + lerp(0, 10, lock8);
    var ky = 415;

    c.part('killer', function () {
      tCellFigure(S, 'killer', { x: kx, y: ky, k: 1.32, turn: 0 }, {
        granuleShift: gran, seed: 'str-k'
      });
    });

    c.part('cells:target', function () {
      bodyCellFigure(S, { x: 1030, y: 415, k: 1.32 }, {
        infected: true, mhcAngle: 180, present: 1, pores: pores, enzymes: clear, shrink: clear, seed: 'str-inf'
      });
    });

    c.part('cells:safe', function () {
      bodyCellFigure(S, { x: 1030, y: 760, k: 1.24 }, {
        infected: false, mhcAngle: 180, present: 1, seed: 'str-hlth'
      });
    });

    c.part('synLens', function () {
      L.lens(S, { at: [872, 415], r: 48, to: [1485, 540], R: 235 }, function (Z) {
        tCellFigure(S, 'killer', Z.pose({ x: kx, y: ky, k: 1.32, turn: 0 }), {
          granuleShift: gran, seed: 'str-k-z'
        });
        bodyCellFigure(S, Z.pose({ x: 1030, y: 415, k: 1.32 }), {
          infected: true, mhcAngle: 180, present: 1, pores: pores, enzymes: clear, shrink: clear, seed: 'str-inf-z'
        });
      });
    });
  }

  // --- Scene 6: brakeScene (predict, tregEnter) ---
  var BRAKE_KILLERS = [[860, 410], [860, 680], [1080, 410], [1080, 680]];
  var HEALTHY_POS = [[1450, 340], [1660, 340], [1450, 545], [1660, 545], [1450, 750], [1660, 750]];

  function brakeScene(S, c) {
    var L = F.look;
    var drift = c.v('drift', 0);
    var tregIn = c.v('tregIn', 0);

    c.part('flow:gauge', function () {
      drawIl2Gauge(S, IL2_PEAK, 1020, 125, 640);
    });

    c.part('flow:stream', function () {
      var lines = cytokineStreams({
        hx: 80, hy: 540, tx: 540, ty: 540, emit: 1, sink: tregIn * 0.45,
        rx0: 150, ry0: 320, ry1: 760, lines: 8, box: [130, 265, 1250, 835]
      });
      L.flow(S, lines, { t: c.now, color: 'a1', w: 6.5, dash: 0.24, every: 0.85, dots: true });
    });

    c.part('tissue:killers', function () {
      BRAKE_KILLERS.forEach(function (pos, i) {
        tCellFigure(S, 'killer', { x: pos[0] + 150 * drift, y: pos[1], k: 0.96, turn: 0 }, { seed: 'brk-k-' + i });
      });
    });

    c.part('tissue:healthy', function () {
      HEALTHY_POS.forEach(function (pos, i) {
        bodyCellFigure(S, { x: pos[0], y: pos[1], k: 0.88 }, { infected: false, mhcAngle: 180, phase: i * 0.7, seed: 'brk-h-' + i });
      });
    });

    c.part('treg', function () {
      var tx = lerp(420, 540, tregIn), ty = lerp(220, 540, tregIn);
      tCellFigure(S, 'treg', { x: tx, y: ty, k: 1.24, turn: 0 }, { captured: tregIn > 0.6, seed: 'brk-treg' });
      L.term(S, 'TREG', tx, 920, { size: 52 });
    });
  }

  // --- Scene 7: cupsScene (cups) ---
  function cupsScene(S, c) {
    var L = F.look;
    c.part('left:rim', function () {
      tCellFigure(S, 'killer', { x: 300, y: 290, k: 0.98, turn: 0 }, { cupArc: true, seed: 'cup-k' });
      L.lens(S, { at: [385, 290], r: 52, to: [560, 570], R: 235 }, function (Z) {
        tCellFigure(S, 'killer', Z.pose({ x: 300, y: 290, k: 0.98, turn: 0 }), { cupArc: true, seed: 'cup-k-z' });
        var lines = [[430, 190], [450, 290], [430, 390]].map(function (st) { return [st, [st[0] + 160, st[1]]]; });
        L.flow(S, lines, { t: c.now, color: 'a1', w: 4.5, dash: 0.25, every: 0.9, dots: true, speed: 60, via: Z });
      });
    });

    c.part('left:label', function () {
      L.label(S, fmt(KILLER_CUPS, 0) + ' RECEPTORS', 560, 905, { size: 48, color: 'a2' });
    });

    c.part('right:rim', function () {
      tCellFigure(S, 'treg', { x: 1620, y: 290, k: 0.98, turn: 180 }, { cupArc: true, captured: true, seed: 'cup-r' });
      L.lens(S, { at: [1535, 290], r: 52, to: [1360, 570], R: 235 }, function (Z) {
        tCellFigure(S, 'treg', Z.pose({ x: 1620, y: 290, k: 0.98, turn: 180 }), { cupArc: true, captured: true, seed: 'cup-r-z' });
        var lines = [190, 230, 270, 310, 350, 390].map(function (yy) {
          return [[1390, yy], [1470, 290 + (yy - 290) * 0.45], [1518, 290 + (yy - 290) * 0.22]];
        });
        L.flow(S, lines, { t: c.now, color: 'a1', w: 4.5, dash: 0.28, every: 0.7, dots: true, speed: 75, via: Z });
      });
    });

    c.part('right:label', function () {
      L.label(S, fmt(TREG_CUPS, 0) + ' TRAP CUPS', 1360, 905, { size: 48, color: 'a2' });
    });
  }

  // --- Scene 8: drainScene (drain) ---
  function drainScene(S, c) {
    var L = F.look;
    var sink = c.v('sink', 0);
    var il2 = c.v('il2', IL2_PEAK);
    var calm = c.v('calm', 0);

    c.part('signal:gauge', function () {
      drawIl2Gauge(S, il2, 1020, 125, 640);
    });

    c.part('signal:stream', function () {
      var lines = cytokineStreams({
        hx: 80, hy: 540, tx: 590, ty: 540, emit: 1, sink: sink,
        rx0: 140, ry0: 310, ry1: 770, lines: 9, box: [130, 265, 1250, 835]
      });
      L.flow(S, lines, { t: c.now, color: 'a1', w: 6.5, dash: 0.24, every: 0.85, dots: true });
    });

    c.part('cells:treg', function () {
      tCellFigure(S, 'treg', { x: 590, y: 540, k: 1.3, turn: 180 }, { captured: sink > 0.35, seed: 'drn-treg' });
    });

    c.part('cells:killers', function () {
      var keptPos = [lerp(980, 1120, calm), lerp(410, 540, calm)];
      tCellFigure(S, 'killer', { x: keptPos[0], y: keptPos[1], k: 0.96, turn: 0 }, { seed: 'drn-k0' });
      var fadeAlpha = 1 - calm;
      if (fadeAlpha > 0.04) {
        c.dim(fadeAlpha, function () {
          [[980, 680], [1190, 410], [1190, 680]].forEach(function (pos, i) {
            tCellFigure(S, 'killer', { x: pos[0], y: pos[1], k: 0.96 * (1 - 0.35 * calm), turn: 0 }, { seed: 'drn-kx-' + i });
          });
        });
      }
      HEALTHY_POS.forEach(function (pos, i) {
        bodyCellFigure(S, { x: pos[0] + 40, y: pos[1], k: 0.84 }, { infected: false, mhcAngle: 180, phase: i * 0.7, seed: 'drn-h-' + i });
      });
    });
  }

  // --- Scene 9: curveScene (wave, settle) ---
  var AX_BOX = { x: 240, y: 200, w: 1240, h: 630 };
  function curveScene(S, c) {
    var L = F.look;
    var day = c.v('day', 0);
    var ax = L.axes(S, AX_BOX, {
      measure: true,
      x: { dom: [0, DAYS], ticks: [0, 2, 4, 6, 8, 10], label: 'DAY' },
      y: { dom: [0, 8], ticks: [0, 2, 4, 6, 8], label: 'CELLS' }
    });

    c.part('axes', function () {
      L.axes(S, AX_BOX, {
        x: { dom: [0, DAYS], ticks: [0, 2, 4, 6, 8, 10], label: 'DAY' },
        y: { dom: [0, 8], ticks: [0, 2, 4, 6, 8], label: 'CELLS' }
      });
    });

    c.part('curves', function () {
      var infPts = SIM_NORMAL.map(function (s) { return [ax.sx(s.day), ax.sy(s.inf)]; });
      var il2Pts = SIM_NORMAL.map(function (s) { return [ax.sx(s.day), ax.sy(s.il2 / 10)]; });
      var killPts = SIM_NORMAL.map(function (s) { return [ax.sx(s.day), ax.sy(s.killer)]; });
      var hlthPts = SIM_NORMAL.map(function (s) { return [ax.sx(s.day), ax.sy(s.hlth)]; });

      L.path(S, il2Pts, { color: 'a1', w: 4, dash: [14, 10] });
      L.path(S, infPts, { color: 'a1', w: 'data' });
      L.path(S, hlthPts, { color: 'a2', w: 4, tone: 0.5 });
      L.path(S, killPts, { color: 'a2', w: 'data' });

      // Clear-space right-margin labels with matching line keys, well clear of DAY and curves
      var lx = 1540, tx = 1585;
      var entries = [
        { y: ax.sy(7.3), txt: 'IL-2', color: 'a1', dash: [10, 7], w: 4 },
        { y: ax.sy(6.0), txt: 'HEALTHY', color: 'a2', tone: 0.5, w: 4 },
        { y: ax.sy(2.6), txt: 'KILLER', color: 'a2', w: 7 },
        { y: ax.sy(1.4), txt: 'INFECTED', color: 'a1', w: 7 }
      ];
      entries.forEach(function (e) {
        L.line(S, lx, e.y, lx + 32, e.y, { color: e.color, w: e.w, dash: e.dash, tone: e.tone });
        L.label(S, e.txt, tx, e.y, { size: 42, color: e.color, anchor: 'start' });
      });
    });

    c.part('dots', function () {
      var st = simAt(SIM_NORMAL, day);
      var gx = ax.sx(day);
      L.line(S, gx, AX_BOX.y, gx, AX_BOX.y + AX_BOX.h, { color: 'faint', w: 'guide' });
      L.disc(S, gx, ax.sy(st.il2 / 10), 13, { color: 'a1', hollow: true });
      L.disc(S, gx, ax.sy(st.inf), 17, { color: 'a1' });
      L.disc(S, gx, ax.sy(st.killer), 17, { color: 'a2' });
    });
  }

  // --- Scene 10: circuitScene (circuit) ---
  function circuitScene(S, c) {
    var L = F.look;
    c.part('col:h', function () {
      tCellFigure(S, 'helper', { x: 380, y: 290, k: 0.95, turn: 0 }, { vesicleShift: 0.7, seed: 'cir-h' });
      L.label(S, 'CD4+', 380, 520, { size: 78, color: 'a1' });
      L.label(S, 'HELPER', 380, 645, { size: 48, color: 'a2' });
    });

    c.part('col:k', function () {
      tCellFigure(S, 'killer', { x: 960, y: 290, k: 0.95, turn: 0 }, { granuleShift: 0.5, seed: 'cir-k' });
      L.label(S, 'CD8+', 960, 520, { size: 78, color: 'a2' });
      L.label(S, 'KILLER', 960, 645, { size: 48, color: 'a2' });
    });

    c.part('col:r', function () {
      tCellFigure(S, 'treg', { x: 1540, y: 290, k: 0.95, turn: 180 }, { captured: true, seed: 'cir-r' });
      L.label(S, 'TREG', 1540, 520, { size: 78, color: 'a2' });
      L.label(S, 'BRAKE', 1540, 645, { size: 48, color: 'a2' });
    });

    c.part('driveArrow', function (q) {
      var x1 = lerp(520, 810, q);
      L.arrow(S, 520, 290, x1, 290, { color: 'a1', w: 9 });
      L.label(S, 'IL-2', 665, 220, { size: 48, color: 'a1' });
    });

    c.part('brakeBar', function (q) {
      var pts = [[1540, 720], [1540, 855], [665, 855], [665, lerp(855, 345, q)]];
      L.path(S, pts, { color: 'a2', w: 8 });
      if (q > 0.85) L.line(S, 635, 345, 695, 345, { color: 'a2', w: 10 });
    });
  }

  // --- Scene 11: breaksScene (breakH, breakR) ---
  function drawMiniPatch(S, cx, cy, totalCells, infectedCount, missingHealthy, seedPrefix, spacing, kScale) {
    var k = 0;
    var cols = totalCells === 6 ? 3 : 4;
    spacing = spacing || 145;
    kScale = kScale || 0.72;
    for (var row = 0; row < 2; row++) {
      for (var col = 0; col < cols; col++) {
        var px = cx + (col - (cols - 1) / 2) * spacing;
        var py = cy + (row - 0.5) * 155;
        var isInf = k < infectedCount;
        var isGone = !isInf && k >= (totalCells - missingHealthy);
        if (!isGone) {
          bodyCellFigure(S, { x: px, y: py, k: kScale }, {
            infected: isInf, mhcAngle: 180, phase: k * 0.6, seed: seedPrefix + '-' + k
          });
        }
        k++;
      }
    }
  }

  function breaksScene(S, c) {
    var L = F.look;
    var runH = c.v('runH', 0);
    var spreadH = c.v('spreadH', 0);
    var runR = c.v('runR', 0);
    var shredR = c.v('shredR', 0);

    L.line(S, 960, 150, 960, 910, { color: 'faint', w: 'thin' });

    c.part('noHelper', function () {
      L.label(S, 'NO HELPER', 490, 140, { size: 52, color: 'a1' });
      var infShow = Math.round(lerp(INF0, NO_H_INF, spreadH));
      drawMiniPatch(S, 540, 515, TOTAL_CELLS, infShow, 0, 'bh', 140, 0.7);
      tCellFigure(S, 'killer', { x: 200, y: 515, k: 0.74, turn: 0 }, { seed: 'bh-k' });
      L.label(S, fmt(infShow, 0) + ' INFECTED', 490, 865, { size: 50, color: 'a1' });
    });

    c.part('noTreg', function () {
      L.label(S, 'NO TREG', 1430, 140, { size: 52, color: 'a2' });
      var gone = Math.round(lerp(0, HEALTHY0 - NO_R_HLTH, shredR));
      drawMiniPatch(S, 1545, 515, HEALTHY0, 0, gone, 'br', 142, 0.68);
      var kCount = Math.round(lerp(1, NO_R_KILL, runR));
      for (var i = 0; i < kCount; i++) {
        var kx = 1090 + (i % 2) * 92;
        var ky = 305 + Math.floor(i / 2) * 205;
        tCellFigure(S, 'killer', { x: kx, y: ky, k: 0.58, turn: 0 }, { granuleShift: shredR, seed: 'br-k-' + i });
      }
      var hlthLeft = HEALTHY0 - gone;
      L.label(S, fmt(hlthLeft, 0) + ' HEALTHY', 1430, 865, { size: 50, color: 'a2' });
    });
  }

  // --- Scene 12: homeScene (home) ---
  function homeScene(S, c) {
    var L = F.look;
    var settle = c.v('settle', 0);

    c.part('patch', function () {
      HEALTHY_POS.forEach(function (pos, i) {
        bodyCellFigure(S, { x: pos[0] - 40, y: pos[1], k: 0.9 }, {
          infected: false, mhcAngle: 180, phase: i * 0.7, seed: 'hm-h-' + i
        });
      });
    });

    c.part('trio', function () {
      tCellFigure(S, 'helper', { x: 260, y: 340, k: 1.0, turn: 0 }, { vesicleShift: 0.4, seed: 'hm-hlp' });
      tCellFigure(S, 'treg', { x: 640, y: 540, k: 1.12, turn: 180 }, { captured: settle > 0.3, seed: 'hm-reg' });
      tCellFigure(S, 'killer', { x: 960, y: 740, k: 0.96, turn: 0 }, { seed: 'hm-kil' });
    });

    c.part('flow', function () {
      var lines = cytokineStreams({
        hx: 260, hy: 340, tx: 640, ty: 540, emit: 0.8, sink: 1.15 * settle,
        rx0: 365, ry0: 270, ry1: 530, lines: 8, box: [350, 230, 1080, 690]
      });
      L.flow(S, lines, { t: c.now, color: 'a1', w: 5.5, dash: 0.24, every: 0.85, dots: true });
    });
  }

  F.film({
    id: 'tcells',
    name: 'How Three T Cells Work Together',
    voice: 'af_heart',
    shots: [
      { id: 'title', card: true,
        say: 'How do three T cells stop a virus safely?',
        draw: function (S) { F.look.card(S, ['Three', 'T cells']); } },

      { id: 'hook', scene: 'patch', draw: patchScene, beats: [
        { say: 'Here is a patch of ' + words(fmt(TOTAL_CELLS, 0)) + ' body cells.',
          show: ['patch', 'count'], focus: 'patch', cam: 'wide' },
        { say: words(fmt(INF0, 0)) + ' cells are infected inside.',
          focus: ['patch:inf', 'count'] },
        { say: 'Why not send ' + words(fmt(KILLER0, 0)) + ' Killer T right now?',
          hide: 'count', show: 'lone', focus: 'lone', cam: { on: 'lone', z: 1.4 } } ] },

      { id: 'wrong', scene: 'patch', draw: patchScene, beats: [
        { say: 'Watch that lone Killer rush in.',
          cam: 'wide', set: { strike: { to: 1, over: 1.1, as: 'ease' } }, focus: ['lone', 'patch:inf'] },
        { say: 'It kills ' + words(fmt(KILLER0, 0)) + ' cell, yet stays ' + words(fmt(KILLER0, 0)) + ' cell.',
          set: { dropOne: { to: 1, over: 0.8, as: 'spring' } }, focus: 'lone' },
        { say: 'Meanwhile, virus spreads to ' + words(fmt(SPREAD_ALONE, 0)) + ' cells.',
          set: { spread: { to: 1, over: 1.2, as: 'ease' } }, show: 'spreadCount', focus: ['patch:inf', 'spreadCount'], pause: 0.3 } ] },

      { id: 'mhc1', scene: 'trays', draw: traysScene, beats: [
        { say: 'T cells cannot see inside a wall.',
          show: ['cell', 'scout'], focus: 'cell', cam: 'wide' },
        { say: 'So the cell lifts viral scraps onto a tray.',
          set: { load1: { to: 1, over: 1.1, as: 'ease' } }, show: 'lens1', focus: ['cell', 'lens1'] },
        { say: 'That tray is an M H C molecule.',
          show: 'term:mhc', focus: ['lens1', 'term:mhc'], pause: 0.3 } ] },

      { id: 'mhc2', scene: 'trays', draw: traysScene, beats: [
        { say: 'A scout loads scraps onto two stemmed M H C two.',
          hide: 'term:mhc', set: { load2: { to: 1, over: 1.1, as: 'ease' } }, show: 'lens2', focus: ['scout', 'lens2'], cam: { on: [1450, 530], z: 1.35 } },
        { say: 'One stem marks targets; two call for help.',
          focus: ['lens1', 'lens2'], cam: 'wide', pause: 0.3 } ] },

      { id: 'cd4dock', scene: 'helper', draw: helperScene, beats: [
        { say: 'A signaler T cell glides to the scout.',
          show: ['scout', 'helper'], set: { approach: { to: 1, over: 1.0, as: 'ease' } }, focus: 'helper', cam: 'wide' },
        { say: 'Its slender C D four clasp snaps onto M H C two.',
          show: 'dockLens', set: { lock4: { to: 1, over: 0.9, as: 'spring' } }, focus: 'dockLens', cam: { on: [1080, 540], z: 1.32 } },
        { say: 'That activates the C D four Helper T cell.',
          show: 'term:helper', focus: ['dockLens', 'term:helper'], cam: 'wide', pause: 0.2 } ] },

      { id: 'cytokine', scene: 'helper', draw: helperScene, beats: [
        { say: 'Helper packs pale bubbles, with no dark granules.',
          hide: ['dockLens', 'term:helper'], show: 'vesicles', focus: ['helper', 'vesicles'], cam: { on: 'helper', z: 1.38 } },
        { say: 'It pours a pink stream of I L two.',
          hide: 'vesicles', show: 'stream', set: { emit: { to: 1, over: 1.2, as: 'ease' } }, focus: ['helper', 'stream'], cam: 'wide' },
        { say: 'That messenger is a cytokine called I L two.',
          show: 'term:cyto', focus: ['stream', 'term:cyto'], pause: 0.3 } ] },

      { id: 'expand', scene: 'expand', draw: expandScene, beats: [
        { say: 'Flowing I L two washes across one Killer T.',
          show: ['stream', 'army'], focus: ['stream', 'army'], cam: { on: 'army', z: 1.35 } },
        { say: 'Above threshold ' + words(fmt(THRESH, 0)) + ', it pinches and splits into ' + words(fmt(KILLER_PEAK, 0)) + '.',
          show: 'kcount', set: { div: { to: 1, over: 2.4, as: 'ease' } }, focus: ['army', 'kcount'], cam: 'wide', pause: 0.2 },
        { say: 'Now an army of C D eight Killers is ready.',
          show: 'term:killer', focus: ['army', 'term:killer'], pause: 0.3 } ] },

      { id: 'cd8lock', scene: 'strike', draw: strikeScene, beats: [
        { say: 'An armed Killer meets an infected cell and neighbour.',
          show: ['killer', 'cells'], set: { approach: { to: 1, over: 1.0, as: 'ease' } }, focus: ['killer', 'cells:target'], cam: 'wide' },
        { say: 'Its twin pronged C D eight clasp clamps M H C one.',
          show: 'synLens', set: { lock8: { to: 1, over: 0.8, as: 'spring' } }, focus: 'synLens', cam: { on: [1120, 490], z: 1.3 } },
        { say: 'It skips the healthy neighbour holding smooth self scraps.',
          hide: 'synLens', focus: 'cells:safe', cam: 'wide', pause: 0.2 } ] },

      { id: 'perforin', scene: 'strike', draw: strikeScene, beats: [
        { say: 'Dark granules slide straight to the contact rim.',
          show: 'synLens', set: { gran: { to: 1, over: 1.0, as: 'in' } }, focus: 'synLens', cam: { on: [1120, 490], z: 1.3 } },
        { say: 'Perforin barrels punch open pores across the wall.',
          set: { pores: { to: 1, over: 0.8, as: 'spring' } }, focus: 'synLens' },
        { say: 'Enzymes enter, and the infected cell collapses cleanly.',
          hide: 'synLens', cam: 'wide', set: { clear: { to: 1, over: 1.1, as: 'ease' } }, focus: ['killer', 'cells:target'], pause: 0.3 } ] },

      { id: 'predict', scene: 'brake', draw: brakeScene, min: 5.5, beats: [
        { say: 'Virus is gone, yet I L two stays ' + words(fmt(IL2_PEAK, 0)) + ': what stops them?',
          show: ['tissue', 'flow'], focus: ['flow:stream', 'flow:gauge'], cam: 'wide', pause: 1.3 } ] },

      { id: 'tregEnter', scene: 'brake', draw: brakeScene, beats: [
        { say: 'With no brake, Killers drift toward healthy cells.',
          set: { drift: { to: 1, over: 1.1, as: 'ease' } }, focus: ['tissue:killers', 'tissue:healthy'] },
        { say: 'Then a Regulatory T cell, T reg, enters the stream.',
          show: 'treg', set: { tregIn: { to: 1, over: 1.0, as: 'spring' }, drift: { to: 0, over: 0.8 } }, focus: 'treg', cam: { on: 'treg', z: 1.35 }, pause: 0.2 } ] },

      { id: 'cups', scene: 'cups', draw: cupsScene, beats: [
        { say: 'Compare their rims: Killer holds ' + words(fmt(KILLER_CUPS, 0)) + ' receptors.',
          show: 'left', focus: 'left', cam: { on: 'left', fit: 0.72 } },
        { say: 'T reg wears ' + words(fmt(TREG_CUPS, 0)) + ' trap cups seizing passing I L two.',
          show: 'right', focus: 'right', cam: 'wide', pause: 0.3 } ] },

      { id: 'drain', scene: 'drain', draw: drainScene, beats: [
        { say: 'Twelve traps bend I L two straight into T reg.',
          show: ['signal', 'cells'], set: { sink: { to: 1, over: 1.6, as: 'ease' } }, focus: ['signal:stream', 'cells:treg'], cam: 'wide' },
        { say: 'Fluid drops from ' + words(fmt(IL2_PEAK, 0)) + ' to ' + words(fmt(IL2_CALM, 0)) + ', below ' + words(fmt(THRESH, 0)) + '.',
          set: { il2: { to: IL2_CALM, over: 1.5, as: 'linear' } }, focus: ['cells:treg', 'signal:gauge'] },
        { say: 'Extra Killers stand down to ' + words(fmt(KILLER_END, 0)) + ', sparing all ' + words(fmt(HEALTHY0, 0)) + ' healthy cells.',
          hide: ['signal', 'cells:treg'], set: { calm: { to: 1, over: 1.2, as: 'ease' } }, focus: 'cells:killers', cam: { on: 'cells:killers', fit: 0.68 }, pause: 0.3 } ] },

      { id: 'wave', scene: 'curve', draw: curveScene, beats: [
        { say: 'Trace all ' + words(fmt(DAYS, 0)) + ' days on one timeline.',
          show: ['axes', 'curves'], focus: ['axes', 'curves'], cam: 'wide' },
        { say: 'I L two lifts Killers to ' + words(fmt(KILLER_PEAK, 0)) + ' by day four.',
          show: 'dots', set: { day: { to: 4, over: 1.4, as: 'linear' } }, focus: ['curves', 'dots'] },
        { say: 'Killers drive infected cells to zero by day ' + words(fmt(CLEAR_DAY, 0)) + '.',
          set: { day: { to: CLEAR_DAY, over: 1.1, as: 'linear' } }, focus: ['curves', 'dots'] } ] },

      { id: 'settle', scene: 'curve', draw: curveScene, beats: [
        { say: 'T reg drains I L two, so Killers settle to ' + words(fmt(KILLER_END, 0)) + '.',
          set: { day: { to: DAYS, over: 1.5, as: 'linear' } }, focus: ['curves', 'dots'] },
        { say: 'All ' + words(fmt(HEALTHY0, 0)) + ' healthy cells stay safe.',
          focus: ['curves', 'dots'], pause: 0.3 } ] },

      { id: 'circuit', scene: 'circuit', draw: circuitScene, beats: [
        { say: 'Here is the whole team as one circuit.',
          show: 'col', focus: 'col', cam: 'wide' },
        { say: 'C D four Helper turns it on with I L two.',
          show: 'driveArrow', focus: ['col:h', 'driveArrow'] },
        { say: 'C D eight Killer clears infected cells.',
          focus: 'col:k', cam: 'wide' },
        { say: 'T reg caps I L two to shut it off.',
          show: 'brakeBar', focus: ['col:r', 'brakeBar'], cam: 'wide', pause: 0.4 } ] },

      { id: 'breakH', scene: 'breaks', draw: breaksScene, beats: [
        { say: 'Remove either partner and watch the patch fail.',
          show: ['noHelper', 'noTreg'], focus: ['noHelper', 'noTreg'], cam: 'wide' },
        { say: 'Without Helper, I L two stays zero and Killers stay ' + words(fmt(KILLER0, 0)) + '.',
          hide: 'noTreg', set: { runH: { to: 1, over: 1.0, as: 'ease' } }, focus: 'noHelper', cam: { on: 'noHelper', fit: 0.78 } },
        { say: 'Virus spreads until ' + words(fmt(NO_H_INF, 0)) + ' of ' + words(fmt(TOTAL_CELLS, 0)) + ' cells fall.',
          set: { spreadH: { to: 1, over: 1.2, as: 'ease' } }, focus: 'noHelper', pause: 0.3 } ] },

      { id: 'breakR', scene: 'breaks', draw: breaksScene, beats: [
        { say: 'Without T reg, I L two locks at ' + words(fmt(IL2_PEAK, 0)) + '.',
          show: 'noTreg', cam: 'wide', set: { runR: { to: 1, over: 1.1, as: 'ease' } }, focus: 'noTreg' },
        { say: words(fmt(NO_R_KILL, 0)) + ' Killers keep firing after virus clears.',
          hide: 'noHelper', cam: { on: 'noTreg', fit: 0.78 }, focus: 'noTreg' },
        { say: 'They shred healthy cells from ' + words(fmt(HEALTHY0, 0)) + ' down to ' + words(fmt(NO_R_HLTH, 0)) + '.',
          set: { shredR: { to: 1, over: 1.2, as: 'ease' } }, focus: 'noTreg', pause: 0.3 } ] },

      { id: 'home', scene: 'home', draw: homeScene, beats: [
        { say: 'Helper, Killer, and T reg work as one team.',
          show: 'trio', focus: 'trio', cam: { on: [610, 540], z: 1.32 }, set: { settle: { to: 1, over: 1.2, as: 'ease' } } },
        { say: 'Helper raises signal, Killer clears virus, T reg drains signal.',
          show: ['patch', 'flow'], focus: ['trio', 'flow'], cam: 'wide', pause: 0.6 } ] },

      { id: 'end', card: true,
        say: 'Helper, Killer, and Regulatory T cells.',
        draw: function (S) { F.look.card(S, ['Helper, Killer,', 'Regulatory', 'T cells']); } }
    ]
  });
})();
