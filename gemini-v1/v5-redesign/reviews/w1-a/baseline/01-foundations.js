(function () {
  'use strict';

  const ATLAS = (typeof window !== 'undefined' && window.ATLAS) || null;
  if (!ATLAS || typeof ATLAS.registerSection !== 'function') return;

  // Fallback palettes matching engine/tokens.json if Ink.palette is unavailable.
  const FALLBACK_PALETTES = {
    rose: {
      id: 'rose', kind: 'light, 2-ink', dark: false,
      paper: '#F4ECDD', paper2: '#EADFCB', ink: '#2B1A4F', mute: '#7A6A93',
      c1: '#EE4C8B', c2: '#6A4BA8', c3: '#D4276F', c4: '#4E3A9E',
      cat1: '#EE4C8B', cat2: '#7E5DBD', cat3: '#AD0255', cat4: '#433193',
    },
    night: {
      id: 'night', kind: 'dark', dark: true,
      paper: '#15122B', paper2: '#1F1A3D', ink: '#F5EAD3', mute: '#9D94BC',
      c1: '#45D9C8', c2: '#FF5C9A', c3: '#FFD23F', c4: '#A58BFF',
      cat1: '#45D9C8', cat2: '#FF5C9A', cat3: '#FFD23F', cat4: '#A58BFF',
    },
  };

  function getInk() {
    return (typeof window !== 'undefined' && window.Ink) || {};
  }

  function resolvePal(arg1, arg2) {
    const Ink = getInk();
    const candidates = [arg1, arg2];
    for (const c of candidates) {
      if (!c) continue;
      if (c.paper && c.ink) return c;
      if (c.palObj && c.palObj.paper) return c.palObj;
      if (c.pal && typeof c.pal === 'object' && c.pal.paper) return c.pal;
      if (typeof c.pal === 'string' && typeof Ink.palette === 'function') return Ink.palette(c.pal);
      if (typeof c === 'string' && typeof Ink.palette === 'function') return Ink.palette(c);
    }
    if (typeof Ink.palette === 'function') return Ink.palette('rose');
    return FALLBACK_PALETTES.rose;
  }

  function hexToRgb(hex) {
    const h = String(hex || '#000000').replace('#', '');
    const full = h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h.slice(0, 6);
    const n = parseInt(full, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function hexToRgba(hex, alpha) {
    const [r, g, b] = hexToRgb(hex);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function relLuminance(hex) {
    const rgb = hexToRgb(hex).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }

  function contrastRatio(hexA, hexB) {
    const la = relLuminance(hexA);
    const lb = relLuminance(hexB);
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  function contrastTextOn(bgHex) {
    return relLuminance(bgHex) > 0.34 ? '#15122B' : '#F5EAD3';
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function makeDomRenderer(fn) {
    return function renderDom(elOrCtx, arg2, arg3) {
      const isEl = Boolean(elOrCtx && typeof elOrCtx === 'object' && elOrCtx.nodeType === 1);
      const host = isEl ? elOrCtx : document.createElement('div');
      const ctx = isEl ? (arg2 || {}) : (elOrCtx || {});
      const palObj = resolvePal(ctx, arg3);
      host.innerHTML = fn(palObj, ctx);
      if (!isEl) return host;
    };
  }

  function cardShellStyle(palObj) {
    return [
      'font-family:"Space Grotesk",system-ui,sans-serif',
      'background:' + palObj.paper,
      'color:' + palObj.ink,
      'border:1px solid ' + hexToRgba(palObj.mute, 0.35),
      'border-radius:10px',
      'padding:14px',
      'box-sizing:border-box',
    ].join(';');
  }

  function badgeHtml(text, bg, fg) {
    return '<span style="display:inline-block;padding:2px 7px;border-radius:4px;font-family:\'Space Mono\',monospace;font-size:11px;font-weight:700;letter-spacing:0.05em;background:' + bg + ';color:' + fg + ';text-transform:uppercase;">' + escapeHtml(text) + '</span>';
  }

  // ---------- 1. Palettes & True Stains (renderDom) ----------

  const TOKEN_ROLES = [
    { key: 'paper', role: 'primary ground' },
    { key: 'paper2', role: 'tooth / secondary ground' },
    { key: 'ink', role: 'primary ink & frames' },
    { key: 'mute', role: 'secondary rules & captions' },
    { key: 'c1', role: 'data accent 1 / hero patch' },
    { key: 'c2', role: 'data accent 2' },
    { key: 'c3', role: 'focus / hero number' },
    { key: 'c4', role: 'deep accent / plate shadow' },
    { key: 'cat1', role: 'category shade 1' },
    { key: 'cat2', role: 'category shade 2' },
    { key: 'cat3', role: 'category shade 3' },
    { key: 'cat4', role: 'category shade 4' },
  ];

  const renderPalTokens = makeDomRenderer((palObj) => {
    const Ink = getInk();
    const altId = palObj.id === 'night' ? 'rose' : 'night';
    const altPal = (typeof Ink.palette === 'function' ? Ink.palette(altId) : null) || FALLBACK_PALETTES[altId];

    const cards = TOKEN_ROLES.map(({ key, role }) => {
      const hex = palObj[key] || '#000000';
      const cPaper = contrastRatio(hex, palObj.paper).toFixed(2);
      const cPaper2 = contrastRatio(hex, palObj.paper2).toFixed(2);
      const onSwatch = contrastTextOn(hex);
      const wcagPass = parseFloat(cPaper) >= 4.5 ? 'AA' : (parseFloat(cPaper) >= 3.0 ? 'LG' : 'BASE');
      return '<div style="background:' + palObj.paper2 + ';border:1px solid ' + hexToRgba(palObj.ink, 0.14) + ';border-radius:8px;overflow:hidden;display:flex;flex-direction:column;">'
        + '<div style="height:44px;background:' + hex + ';color:' + onSwatch + ';display:flex;align-items:flex-end;justify-content:space-between;padding:6px 8px;border-bottom:1px solid ' + hexToRgba(palObj.ink, 0.15) + ';">'
        + '<span style="font-family:\'Space Mono\',monospace;font-size:12px;font-weight:700;">' + escapeHtml(key) + '</span>'
        + '<span style="font-family:\'Space Mono\',monospace;font-size:11px;opacity:0.9;">' + escapeHtml(hex) + '</span>'
        + '</div>'
        + '<div style="padding:7px 8px;display:flex;flex-direction:column;gap:3px;">'
        + '<div style="font-size:11px;color:' + palObj.mute + ';line-height:1.25;">' + escapeHtml(role) + '</div>'
        + '<div style="font-family:\'Space Mono\',monospace;font-size:11px;display:flex;justify-content:space-between;align-items:center;">'
        + '<span>paper ' + cPaper + ':1 · p2 ' + cPaper2 + ':1</span>'
        + badgeHtml(wcagPass, hexToRgba(palObj.c4, 0.18), palObj.ink)
        + '</div>'
        + '</div>'
        + '</div>';
    }).join('');

    const altStrip = TOKEN_ROLES.slice(0, 8).map(({ key }) => (
      '<span style="display:inline-flex;align-items:center;gap:4px;font-family:\'Space Mono\',monospace;font-size:10px;">'
      + '<span style="width:11px;height:11px;border-radius:3px;background:' + altPal[key] + ';border:1px solid ' + hexToRgba(palObj.ink, 0.25) + ';"></span>'
      + escapeHtml(key)
      + '</span>'
    )).join('');

    return '<div style="' + cardShellStyle(palObj) + '">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:6px;">'
      + '<div style="font-family:\'Space Mono\',monospace;font-size:12px;font-weight:700;">ACTIVE: ' + escapeHtml(palObj.id.toUpperCase()) + ' (' + escapeHtml(palObj.kind || (palObj.dark ? 'dark' : 'light')) + ')</div>'
      + badgeHtml(palObj.dark ? 'DARK MODE' : 'LIGHT 2-INK', hexToRgba(palObj.c1, 0.22), palObj.ink)
      + '</div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:8px;">' + cards + '</div>'
      + '<div style="margin-top:10px;padding-top:8px;border-top:1px dashed ' + hexToRgba(palObj.mute, 0.4) + ';display:flex;align-items:center;gap:10px;flex-wrap:wrap;">'
      + '<span style="font-family:\'Space Mono\',monospace;font-size:11px;color:' + palObj.mute + ';">Counterpart (' + escapeHtml(altPal.id) + '):</span>'
      + altStrip
      + '</div>'
      + '</div>';
  });

  const FALLBACK_TRUE = {
    he: { glass: '#FBF4F6', stroma: '#F3C6D8', eosin: '#E597BC', fibre: '#DD7FA8', hema: '#4B3B8F', hemaDark: '#2E2366', mucin: '#E2E4F1', rbc: '#D3365C' },
    dab: { glass: '#F7F2EC', brown: '#8A5428', light: '#C99A6B', hema: '#5162A8' },
    fluo: { dark: '#08080F', dapi: '#4D6BFF', gfp: '#3FDF7B', rfp: '#FF4D6A', far: '#E05CFF' },
  };

  const renderTrueStains = makeDomRenderer((palObj) => {
    const Ink = getInk();
    const TRUE = Ink.TRUE || FALLBACK_TRUE;

    const setBlocks = Object.keys(TRUE).map((setKey) => {
      const entries = Object.entries(TRUE[setKey]);
      const swatches = entries.map(([name, hex]) => {
        const tok = 'true:' + setKey + '.' + name;
        const fg = contrastTextOn(hex);
        return '<div style="background:' + palObj.paper2 + ';border:1px solid ' + hexToRgba(palObj.ink, 0.16) + ';border-radius:7px;overflow:hidden;">'
          + '<div style="height:36px;background:' + hex + ';color:' + fg + ';display:flex;align-items:center;justify-content:space-between;padding:0 8px;font-family:\'Space Mono\',monospace;font-size:11px;font-weight:700;">'
          + '<span>' + escapeHtml(name) + '</span><span>' + escapeHtml(hex) + '</span>'
          + '</div>'
          + '<div style="padding:4px 8px;font-family:\'Space Mono\',monospace;font-size:10px;color:' + palObj.mute + ';">' + escapeHtml(tok) + '</div>'
          + '</div>';
      }).join('');
      return '<div style="margin-bottom:10px;">'
        + '<div style="font-family:\'Space Mono\',monospace;font-size:11px;font-weight:700;margin-bottom:6px;display:flex;align-items:center;gap:8px;">'
        + '<span>true:' + escapeHtml(setKey) + '.*</span>'
        + badgeHtml(entries.length + ' stains', hexToRgba(palObj.c2, 0.2), palObj.ink)
        + '</div>'
        + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:6px;">' + swatches + '</div>'
        + '</div>';
    }).join('');

    const dataSamples = [
      { hex: '#FF6B35', label: '589 nm sodium D' },
      { hex: '#2B9EB3', label: '488 nm cyan laser' },
      { hex: '#A8E05F', label: '525 nm FITC emission' },
    ].map((d) => {
      const tok = typeof Ink.data === 'function' ? Ink.data(d.hex) : ('data:' + d.hex.toLowerCase());
      return '<div style="display:flex;align-items:center;gap:8px;background:' + palObj.paper2 + ';padding:6px 8px;border-radius:7px;border:1px solid ' + hexToRgba(palObj.ink, 0.16) + ';">'
        + '<span style="width:24px;height:24px;border-radius:5px;background:' + d.hex + ';border:1px solid ' + hexToRgba(palObj.ink, 0.3) + ';flex:none;"></span>'
        + '<div style="min-width:0;">'
        + '<div style="font-family:\'Space Mono\',monospace;font-size:11px;font-weight:700;">' + escapeHtml(tok) + '</div>'
        + '<div style="font-size:11px;color:' + palObj.mute + ';">S.data(\'' + d.hex + '\') · ' + escapeHtml(d.label) + '</div>'
        + '</div>'
        + '</div>';
    }).join('');

    return '<div style="' + cardShellStyle(palObj) + '">'
      + setBlocks
      + '<div style="padding-top:8px;border-top:1px dashed ' + hexToRgba(palObj.mute, 0.4) + ';">'
      + '<div style="font-family:\'Space Mono\',monospace;font-size:11px;font-weight:700;margin-bottom:6px;">S.data(\'#rrggbb\') — legal raw-wavelength tokens</div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px;">' + dataSamples + '</div>'
      + '</div>'
      + '</div>';
  });

  // ---------- 2. Looks & Plate Grounds (live Ink.mount scenes) ----------

  function makeLookPlateScene() {
    return {
      id: 'atlas-01-look-plate',
      dur: 6,
      seed: 7,
      static: true,
      draw(S) {
        S.label(960, 148, 'PLATE LOOK · V4 OIL-PASTEL + DOUBLE FRAME', {
          size: 46, c: 'ink', font: 'display',
        });

        // S.plotBox feeds opts.figs -> paintPastelBg paints the calm cream band behind it.
        S.plotBox(320, 230, 1280, 610, { seed: 7 });

        S.label(960, 320, 'S.plotBox(320, 230, 1280, 610)', { size: 42, c: 'c4' });
        S.label(960, 395, 'Oil-pastel sky thins near figure boxes + blurred cream calm band', {
          size: 36, c: 'ink', preserveCase: true, font: 'hand',
        });

        S.line(430, 470, 1490, 470, { c: 'mute', w: 2.5, dash: '10 8' });
        S.label(560, 565, 'safeMargin: 110 px', { size: 38, c: 'c1' });
        S.label(1320, 565, 'capsDisplay: true', { size: 38, c: 'c2' });
        S.label(560, 650, 'Display/Label: Space Mono 700', { size: 36, c: 'ink', preserveCase: true });
        S.label(1320, 650, 'Hero: Big Shoulders 900', { size: 36, c: 'c3', preserveCase: true });

        S.note(430, 765, '36 px outer + 50 px inner frame', { size: 36, c: 'ink', to: [120, 960] });
        S.note(1460, 765, 'Corner ticks + (18,22) reg targets', { size: 36, c: 'c2', to: [1790, 960] });
      },
    };
  }

  function makeLookPosterScene() {
    return {
      id: 'atlas-01-look-poster',
      dur: 6,
      seed: 11,
      static: true,
      // Leave wide left room so poster.bg places the halftone disc cleanly on the left edge.
      heroBox: { x: 540, y: 200, w: 1220, h: 680 },
      draw(S) {
        const isPoster = S.look && S.look.id === 'poster';
        S.label(1150, 152, 'POSTER LOOK · COTTON TOOTH + HALFTONE EDGE DISC', {
          size: 46, c: 'ink', font: 'display',
        });

        // Specimen plotBox on the right side (leaves left edge clear for poster disc)
        S.plotBox(540, 230, 1220, 640, { seed: 11 });

        if (!isPoster) {
          // When viewed under plate look, render a clear halftone edge-disc demo inside left margin
          S.rect(140, 230, 340, 640, { c: 'mute', fc: 'paper2', fill: 'solid', w: 3, off: false, reg: true });
          S.circle(175, 550, 220, { c: 'c1', fc: 'c1', fill: 'dots3', w: 0, off: false, reg: true });
          S.label(310, 820, 'POSTER EDGE DISC', { size: 34, c: 'c1' });
        } else {
          S.note(350, 300, 'Ink.look("poster").bg edge disc', { size: 36, c: 'c1', to: [180, 440] });
        }

        S.label(1150, 330, 'Ink.look("poster").bg', { size: 42, c: 'c1', preserveCase: true });
        S.label(1150, 415, 'Cotton paper tooth (9500 paper2 + 4500 ink speckles)', {
          size: 36, c: 'ink', preserveCase: true,
        });
        S.label(1150, 495, 'Edge disc: pitch 14 px · angle 22° · radius 460–600 px', {
          size: 36, c: 'c2', preserveCase: true,
        });
        S.label(1150, 575, 'Stops 36 px short of inkBox (120–340 px visible)', {
          size: 36, c: 'ink', preserveCase: true,
        });
        S.label(1150, 675, 'Display: Big Shoulders Display 900 · Label: Space Grotesk 600', {
          size: 36, c: 'c3', preserveCase: true,
        });
        S.label(1150, 765, 'safeMargin: 70 px · capsDisplay: false · ornament: none', {
          size: 36, c: 'mute', preserveCase: true,
        });
      },
    };
  }

  function makeLookQuietScene() {
    return {
      id: 'atlas-01-look-quiet',
      dur: 6,
      seed: 4,
      quiet: true,
      static: true,
      draw(S) {
        S.label(960, 152, 'QUIET GROUND · PAPER + COTTON TOOTH ONLY', {
          size: 46, c: 'ink', font: 'display',
        });

        S.plotBox(280, 240, 1360, 580, { seed: 4 });

        S.label(960, 360, 'scene.quiet = true  (or seed % 4 === 0)', {
          size: 44, c: 'c3', preserveCase: true,
        });
        S.label(960, 460, 'Skips oil-pastel sky & poster halftone edge disc', {
          size: 38, c: 'ink', preserveCase: true,
        });
        S.label(960, 550, 'Keeps pal.paper + 9500 paper2 tooth + ink/pit grain', {
          size: 38, c: 'c2', preserveCase: true,
        });
        S.note(960, 680, 'Reserved for dense equations & calm reading plates', {
          size: 38, c: 'ink',
        });
      },
    };
  }

  function makePlotBoxAnatomyScene() {
    return {
      id: 'atlas-01-plot-box-anatomy',
      dur: 6,
      seed: 13,
      static: true,
      draw(S) {
        S.label(960, 148, 'S.PLOTBOX ANATOMY · SHADOW + STOCK + 4B EDGES', {
          size: 46, c: 'ink', font: 'display',
        });

        // Main anatomy box
        S.plotBox(360, 260, 920, 500, { seed: 13 });

        S.label(820, 370, 'RisoPens.plotFill', { size: 44, c: 'ink', preserveCase: true });
        S.label(820, 440, '512 px Soft Pastel stock tile + paper tooth', {
          size: 36, c: 'mute', preserveCase: true,
        });

        // Highlight corner overshoot inside the box
        S.circle(360, 260, 26, { c: 'c1', w: 3, dash: '6 5', wobble: 0.4, overshoot: 0 });
        S.note(600, 585, '4B edges() overshoot: 8 px', { size: 36, c: 'c1', to: [366, 268] });

        // Arrow to 12px down-right shadow
        S.note(1020, 680, '12 px plateShadow (c4 / #070512)', { size: 36, c: 'c4', to: [1288, 768] });

        // Secondary plotBox with edges: false
        S.plotBox(1400, 340, 340, 320, { seed: 19, edges: false });
        S.label(1570, 475, 'edges: false', { size: 38, c: 'c2', preserveCase: true });
        S.label(1570, 540, 'stock + shadow', { size: 34, c: 'mute', preserveCase: true });
      },
    };
  }

  // ---------- 3. Typography, KaTeX & Hand Notes ----------

  const LOCKED_FONTS = [
    {
      name: 'Big Shoulders Display',
      weight: 900,
      tracking: '0.01em',
      roles: 'plate.num · poster.display · poster.num',
      scale: 'Hero 140–240 px · Display 56–88 px',
      specimen: '0123456789% −9.42 SOFTMAX',
    },
    {
      name: 'Space Mono',
      weight: 700,
      tracking: '0.08em',
      roles: 'plate.display · plate.label · plate.mono · poster.mono',
      scale: 'Floor 34 px · Outside 34–36 px · Label 40–56 px',
      specimen: 'PLATE 01 · AXIS TICK 0.75 · LOGITS',
    },
    {
      name: 'Space Grotesk',
      weight: 600,
      tracking: '0em',
      roles: 'poster.label · atlas UI',
      scale: 'Label 40–56 px · Companion captions',
      specimen: 'Gradient flows cleanly through normalized probabilities.',
    },
    {
      name: 'Shantell Sans',
      weight: 600,
      tracking: '0em',
      roles: 'plate.hand · poster.hand (pencilizeHandText)',
      scale: 'Hand note 36–38 px · Gutter >= 160 px',
      specimen: 'Soft 4B graphite pass over every hand note',
    },
  ];

  const renderFontsLocked = makeDomRenderer((palObj) => {
    const rows = LOCKED_FONTS.map((fnt) => (
      '<div style="background:' + palObj.paper2 + ';border:1px solid ' + hexToRgba(palObj.ink, 0.16) + ';border-radius:8px;padding:12px;">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">'
      + '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">'
      + '<span style="font-family:\'Space Mono\',monospace;font-size:12px;font-weight:700;">' + escapeHtml(fnt.name) + '</span>'
      + badgeHtml('w' + fnt.weight, hexToRgba(palObj.c1, 0.22), palObj.ink)
      + badgeHtml('track ' + fnt.tracking, hexToRgba(palObj.c4, 0.2), palObj.ink)
      + '</div>'
      + '<span style="font-family:\'Space Mono\',monospace;font-size:11px;color:' + palObj.mute + ';">' + escapeHtml(fnt.roles) + '</span>'
      + '</div>'
      + '<div style="font-family:\'' + fnt.name + '\',sans-serif;font-weight:' + fnt.weight + ';letter-spacing:' + fnt.tracking + ';font-size:26px;line-height:1.2;color:' + palObj.ink + ';margin:4px 0 6px;">'
      + escapeHtml(fnt.specimen)
      + '</div>'
      + '<div style="font-family:\'Space Mono\',monospace;font-size:11px;color:' + palObj.c2 + ';">V4 scale: ' + escapeHtml(fnt.scale) + '</div>'
      + '</div>'
    )).join('');

    return '<div style="' + cardShellStyle(palObj) + '">'
      + '<div style="display:flex;flex-direction:column;gap:8px;">' + rows + '</div>'
      + '<div style="margin-top:10px;font-family:\'Space Mono\',monospace;font-size:11px;color:' + palObj.mute + ';">'
      + 'V4 tokens.type: floor 34 · outsideLabel 34–36 · handNote 36–38 · label 40–56 · companionEq 60–72 · equation 80–120 · hero 140–240'
      + '</div>'
      + '</div>';
  });

  const PARKED_FONTS = [
    { name: 'Bricolage Grotesque', weight: 800, tracking: '-0.02em', look: 'sheet (parked)', specimen: 'Sheet Display & Hero 24.8' },
    { name: 'Fraunces', weight: 800, tracking: '-0.02em', look: 'medallion (parked)', specimen: 'Medallion Serif 1.618' },
    { name: 'Inter Tight', weight: 600, tracking: '0em', look: 'board.label (parked)', specimen: 'Board tight UI label 600' },
    { name: 'Inter Tight', weight: 800, tracking: '-0.02em', look: 'board.display (parked)', specimen: 'Board Display Heading 800' },
    { name: 'JetBrains Mono', weight: 600, tracking: '-0.055em', look: 'board.num / mono (parked)', specimen: '0042.85eV -0.055em' },
  ];

  const renderFontsParked = makeDomRenderer((palObj) => {
    const rows = PARKED_FONTS.map((fnt) => (
      '<div style="background:' + palObj.paper2 + ';border:1px dashed ' + hexToRgba(palObj.mute, 0.45) + ';border-radius:8px;padding:11px;">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">'
      + '<div style="display:flex;align-items:center;gap:8px;">'
      + '<span style="font-family:\'Space Mono\',monospace;font-size:12px;font-weight:700;">' + escapeHtml(fnt.name) + ' · ' + fnt.weight + '</span>'
      + badgeHtml('parked', hexToRgba(palObj.mute, 0.25), palObj.ink)
      + '</div>'
      + '<span style="font-family:\'Space Mono\',monospace;font-size:11px;color:' + palObj.mute + ';">' + escapeHtml(fnt.look) + ' · track ' + escapeHtml(fnt.tracking) + '</span>'
      + '</div>'
      + '<div style="font-family:\'' + fnt.name + '\',sans-serif;font-weight:' + fnt.weight + ';letter-spacing:' + fnt.tracking + ';font-size:24px;line-height:1.25;color:' + palObj.ink + ';">'
      + escapeHtml(fnt.specimen)
      + '</div>'
      + '</div>'
    )).join('');

    return '<div style="' + cardShellStyle(palObj) + '">'
      + '<div style="font-family:\'Space Mono\',monospace;font-size:11px;color:' + palObj.mute + ';margin-bottom:8px;">Shipped in engine/vendor/fonts.css for engine/parked.js looks (medallion, sheet, board)</div>'
      + '<div style="display:flex;flex-direction:column;gap:8px;">' + rows + '</div>'
      + '</div>';
  });

  function makeKatexMathScene() {
    return {
      id: 'atlas-01-katex-math',
      dur: 6,
      seed: 17,
      static: true,
      draw(S) {
        S.label(960, 148, 'KATEX MATH · EQUATIONS, GREEK & MATRICES', {
          size: 46, c: 'ink', font: 'display',
        });

        // Standalone 92 px equation on pastel sky
        S.label(960, 215, '92 px standalone equation', { size: 34, c: 'mute', preserveCase: true });
        S.math(960, 325, '\\dfrac{e^{z_k}}{\\sum_j e^{z_j}}', { size: 92, c: 'ink' });

        // Bottom specimen grounds
        S.plotBox(180, 470, 740, 420, { seed: 17 });
        S.plotBox(980, 470, 760, 420, { seed: 18 });

        // Companion 66 px formula + Greek glyphs
        S.label(550, 525, '66 px companion formula', { size: 34, c: 'mute', preserveCase: true });
        S.math(550, 635, '\\ca{p_k} = \\operatorname{softmax}(\\cb{z})_k', { size: 66, c: 'ink' });

        S.label(550, 755, 'Greek tokens', { size: 34, c: 'mute', preserveCase: true });
        S.math(550, 825, '\\eta,\\; \\lambda,\\; \\theta,\\; \\sigma', { size: 54, c: 'c2' });

        // Stacked 2x2 matrix
        S.label(1360, 525, 'Stacked 2×2 matrix', { size: 34, c: 'mute', preserveCase: true });
        S.math(1360, 695, '\\mathbf{W} = \\begin{bmatrix} w_{11} & w_{12} \\\\ w_{21} & w_{22} \\end{bmatrix}', { size: 62, c: 'ink' });
      },
    };
  }

  function makeHandPencilizedScene() {
    return {
      id: 'atlas-01-hand-pencilized',
      dur: 6,
      seed: 29,
      static: true,
      draw(S) {
        S.label(960, 148, 'HAND NOTES · SHANTELL SANS 600 PENCILIZED', {
          size: 46, c: 'ink', font: 'display',
        });

        // Central plotBox leaving 380 px left/right gutters (>= 160 px rule)
        S.plotBox(500, 240, 920, 600, { seed: 29 });

        const P = S.axes({
          x: 610, y: 310, w: 700, h: 430,
          xr: [0, 4], yr: [0, 1.2],
          xt: [0, 1, 2, 3, 4], yt: [0, 0.5, 1.0],
          xl: 'x', yl: 'y',
        });
        P.curve((x) => 1 - Math.exp(-x), { c: 'c1', w: 5 });

        // Left >= 160 px gutter: S.label(font:'hand') + S.note
        S.label(295, 340, 'Shantell Sans 600', {
          size: 38, font: 'hand', preserveCase: true, c: 'ink',
        });
        S.note(295, 480, 'pencilizeHandText', {
          size: 38, c: 'c2', to: [720, 470],
        });
        S.label(295, 650, '38 px handNote', {
          size: 36, font: 'hand', preserveCase: true, c: 'mute',
        });

        // Right >= 160 px gutter
        S.note(1625, 360, 'gutter >= 160 px', {
          size: 38, c: 'ink', to: [1250, 370],
        });
        S.label(1625, 530, '4B graphite grain', {
          size: 38, font: 'hand', preserveCase: true, c: 'c1',
        });
        S.label(1625, 650, 'cached per glyph run', {
          size: 36, font: 'hand', preserveCase: true, c: 'mute',
        });
      },
    };
  }

  // ---------- 4. All 11 Riso Pen & Stroke Variants (11 individual renderDom cards) ----------

  const PEN_VARIANTS = [
    { fam: 'sketch', variant: 'base', id: 'pen-sketch-base', title: 'sketch / base', badge: '2 passes' },
    { fam: 'sketch', variant: 'hb', id: 'pen-sketch-hb', title: 'sketch / hb', badge: 'fine HB' },
    { fam: 'sketch', variant: 'loose', id: 'pen-sketch-loose', title: 'sketch / loose', badge: '3 passes' },
    { fam: 'sketch', variant: 'soft', id: 'pen-sketch-soft', title: 'sketch / soft', badge: 'V4 LOCKED 4B' },
    { fam: 'brush', variant: 'base', id: 'pen-brush-base', title: 'brush / base', badge: 'taper ribbon' },
    { fam: 'brush', variant: 'fine', id: 'pen-brush-fine', title: 'brush / fine', badge: 'fine liner' },
    { fam: 'brush', variant: 'bold', id: 'pen-brush-bold', title: 'brush / bold', badge: 'chisel nib' },
    { fam: 'brush', variant: 'dry', id: 'pen-brush-dry', title: 'brush / dry', badge: 'dry bristles' },
    { fam: 'felt', variant: 'base', id: 'pen-felt-base', title: 'felt / base', badge: 'wobbled felt' },
    { fam: 'colour', variant: 'base', id: 'pen-colour-base', title: 'colour / base', badge: 'coloured pencil' },
    { fam: 'crayon', variant: 'base', id: 'pen-crayon-base', title: 'crayon / base', badge: 'wax core + 7' },
  ];

  function buildCurvePts(x0, y0, x1, amp, n) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      pts.push([x0 + (x1 - x0) * u, y0 + Math.sin(u * Math.PI * 2) * amp]);
    }
    return pts;
  }

  function buildClosedHexPts(cx, cy, rx, ry) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    return pts;
  }

  function makePenCardItem(spec) {
    return {
      id: spec.id,
      title: spec.title + (spec.fam === 'sketch' && spec.variant === 'soft' ? ' (V4 Locked 4B)' : ''),
      subtitle: 'Ink.riso.draw(\'' + spec.fam + '\', \'' + spec.variant + '\', pts, { c, w: 6, seed: 7 })',
      renderDom: makeDomRenderer((palObj) => {
        const Ink = getInk();
        const R = Ink.riso || (typeof window !== 'undefined' && window.RisoPens);
        const linePts = [[24, 38], [220, 38]];
        const curvePts = buildCurvePts(24, 102, 220, 22, 18);
        const closedPts = buildClosedHexPts(332, 72, 54, 44);

        let svgBody = '';
        if (R && typeof R.draw === 'function') {
          svgBody += R.draw(spec.fam, spec.variant, linePts, {
            c: palObj.ink, w: 6, seed: 7, paper: palObj.paper,
          });
          svgBody += R.draw(spec.fam, spec.variant, curvePts, {
            c: palObj.c1, w: 6, seed: 7, paper: palObj.paper,
          });
          svgBody += R.draw(spec.fam, spec.variant, closedPts, {
            c: palObj.c2, w: 6, seed: 7, closed: true, paper: palObj.paper,
          });
        } else {
          svgBody = '<text x="20" y="75" fill="' + palObj.ink + '" font-size="14">Ink.riso.draw unavailable</text>';
        }

        const vMeta = (R && R.VARIANTS && R.VARIANTS[spec.fam] && R.VARIANTS[spec.fam][spec.variant]) || {};
        const vName = vMeta.name || spec.title.toUpperCase();
        const isLocked = spec.fam === 'sketch' && spec.variant === 'soft';

        return '<div style="' + cardShellStyle(palObj) + '">'
          + '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px;">'
          + '<span style="font-family:\'Space Mono\',monospace;font-size:12px;font-weight:700;">' + escapeHtml(spec.fam + '/' + spec.variant) + ' · ' + escapeHtml(vName) + '</span>'
          + badgeHtml(spec.badge, isLocked ? palObj.c3 : hexToRgba(palObj.c1, 0.22), isLocked ? contrastTextOn(palObj.c3) : palObj.ink)
          + '</div>'
          + '<svg viewBox="0 0 420 144" style="width:100%;height:auto;display:block;background:' + palObj.paper2 + ';border-radius:7px;border:1px solid ' + hexToRgba(palObj.ink, 0.14) + ';">'
          + svgBody
          + '<text x="24" y="20" fill="' + palObj.mute + '" font-family="Space Mono,monospace" font-size="10">STRAIGHT (ink, w:6)</text>'
          + '<text x="24" y="72" fill="' + palObj.mute + '" font-family="Space Mono,monospace" font-size="10">CURVE (c1, w:6)</text>'
          + '<text x="332" y="18" text-anchor="middle" fill="' + palObj.mute + '" font-family="Space Mono,monospace" font-size="10">CLOSED (c2)</text>'
          + '</svg>'
          + '</div>';
      }),
    };
  }

  // ---------- 5. Fills, Textures & V4 Bodies (live Ink.mount scenes) ----------

  function makeHalftoneGridScene(id, title, fillPrefix) {
    return {
      id: 'atlas-01-' + id,
      dur: 6,
      seed: fillPrefix === 'tone' ? 21 : 22,
      static: true,
      draw(S) {
        S.label(960, 146, title, { size: 46, c: 'ink', font: 'display' });
        S.plotBox(200, 210, 1520, 700, { seed: fillPrefix === 'tone' ? 21 : 22 });

        const cols = ['1', '2', '3', '4'];
        const rows = ['c1', 'c2', 'c3', 'c4'];
        const xStart = 430;
        const dx = 285;
        const yStart = 320;
        const dy = 140;

        cols.forEach((n, ci) => {
          S.label(xStart + ci * dx + 105, 265, (fillPrefix + n).toUpperCase(), { size: 36, c: 'ink' });
        });

        rows.forEach((tok, ri) => {
          const y = yStart + ri * dy;
          S.label(295, y + 48, tok.toUpperCase(), { size: 38, c: tok });
          cols.forEach((n, ci) => {
            const x = xStart + ci * dx;
            S.rect(x, y, 210, 96, {
              c: 'ink',
              fc: tok,
              fill: fillPrefix + n,
              w: 3,
              r: 10,
              reg: true,
              wobble: 0.4,
            });
          });
        });
      },
    };
  }

  function makeFillsSolidShadeHatchCrayonScene() {
    return {
      id: 'atlas-01-fills-solid-shade-hatch-crayon',
      dur: 6,
      seed: 23,
      static: true,
      draw(S) {
        S.label(960, 146, 'FILLS · SOLID, SHADE, HATCH (-45°) & S.CRAYON (-24°)', {
          size: 46, c: 'ink', font: 'display',
        });

        S.plotBox(170, 220, 1580, 660, { seed: 23 });

        // 1. solid
        S.rect(250, 320, 290, 260, { c: 'ink', fc: 'c1', fill: 'solid', w: 4, r: 16 });
        S.label(395, 650, 'solid', { size: 42, c: 'c1', preserveCase: true });
        S.label(395, 710, '+8,+8 misregister', { size: 34, c: 'mute', preserveCase: true });

        // 2. shade (3-band dot gradient)
        S.circle(785, 450, 132, {
          c: 'ink', fc: 'c2', fill: 'shade', w: 4, shadeDir: 45, shadeStart: 0.42,
        });
        S.label(785, 650, 'shade', { size: 42, c: 'c2', preserveCase: true });
        S.label(785, 710, '3-band dot gradient', { size: 34, c: 'mute', preserveCase: true });

        // 3. hatch (-45 deg)
        S.rect(1020, 320, 290, 260, { c: 'ink', fc: 'c3', fill: 'hatch', w: 4, r: 16 });
        S.label(1165, 650, 'hatch (-45°)', { size: 42, c: 'c3', preserveCase: true });
        S.label(1165, 710, 'negative / absent', { size: 34, c: 'mute', preserveCase: true });

        // 4. S.crayon (-24 deg wax strokes + flecks)
        const polyPts = [
          [1430, 330], [1660, 315], [1690, 460], [1640, 585], [1415, 570], [1390, 445],
        ];
        S.crayon(polyPts, { c: 'c4', seed: 17 });
        S.poly(polyPts, { c: 'ink', fill: null, w: 4 });
        S.label(1540, 650, 'S.crayon()', { size: 42, c: 'c4', preserveCase: true });
        S.label(1540, 710, '-24° wax + flecks', { size: 34, c: 'mute', preserveCase: true });
      },
    };
  }

  function fallbackBlobPts(cx, cy, r, seed, n) {
    const out = [];
    const k = n || 12;
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2;
      const rr = r * (1 + 0.1 * Math.sin(2 * a + seed) + 0.05 * Math.cos(3 * a + seed * 1.7));
      out.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
    }
    return out;
  }

  function makeBodiesCellBlobScene() {
    return {
      id: 'atlas-01-bodies-cell-blob',
      dur: 6,
      seed: 24,
      static: true,
      draw(S) {
        S.label(960, 146, 'S.CELL & INK.RISO.BLOBPTS · PALETTE + TRUE STAINS', {
          size: 46, c: 'ink', font: 'display',
        });

        S.plotBox(180, 215, 1560, 690, { seed: 24 });

        const R = (typeof window !== 'undefined' && window.Ink && window.Ink.riso) || null;
        const mkBlob = (R && typeof R.blobPts === 'function') ? R.blobPts : fallbackBlobPts;

        const topRow = [
          { x: 400, c: 'c1', label: 'c1 cell', seed: 101 },
          { x: 770, c: 'c2', label: 'c2 cell', seed: 102 },
          { x: 1140, c: 'c3', label: 'c3 cell', seed: 103 },
          { x: 1510, c: 'c4', label: 'c4 cell', seed: 104 },
        ];
        topRow.forEach((b) => {
          S.cell(mkBlob(b.x, 365, 84, b.seed, 12), { c: b.c, seed: b.seed });
          S.label(b.x, 505, b.label, { size: 36, c: b.c, preserveCase: true });
        });

        const botRow = [
          { x: 400, c: 'true:he.hema', label: 'true:he.hema', seed: 201, hollow: false },
          { x: 770, c: 'true:he.eosin', label: 'true:he.eosin', seed: 202, hollow: false },
          { x: 1140, c: 'true:he.rbc', label: 'true:he.rbc', seed: 203, hollow: false },
          { x: 1510, c: 'c2', label: 'hollow: true', seed: 204, hollow: true },
        ];
        botRow.forEach((b) => {
          S.cell(mkBlob(b.x, 670, 84, b.seed, 12), {
            c: b.c, seed: b.seed, hollow: b.hollow,
          });
          S.label(b.x, 815, b.label, { size: 34, c: b.hollow ? 'c2' : 'ink', preserveCase: true });
        });
      },
    };
  }

  function makeBodiesPipDotScene() {
    return {
      id: 'atlas-01-bodies-pip-dot',
      dur: 6,
      seed: 25,
      static: true,
      draw(S) {
        S.label(960, 146, 'S.PIP (FILLED VS HOLLOW) & S.DOT (WOBBLED VS REG)', {
          size: 46, c: 'ink', font: 'display',
        });

        S.plotBox(180, 220, 740, 660, { seed: 25 });
        S.plotBox(1000, 220, 740, 660, { seed: 26 });

        // Left: S.pip filled vs hollow
        S.label(550, 285, 'S.pip(x, y, r, opts)', { size: 40, c: 'ink', preserveCase: true });
        const pipFilled = [
          { x: 350, r: 22, c: 'c1', seed: 41 },
          { x: 540, r: 34, c: 'c2', seed: 42 },
          { x: 740, r: 46, c: 'c3', seed: 43 },
        ];
        pipFilled.forEach((p) => S.pip(p.x, 420, p.r, { c: p.c, filled: true, seed: p.seed }));
        S.label(550, 515, 'filled: true (crayon + 4B rim)', { size: 34, c: 'c1', preserveCase: true });

        const pipHollow = [
          { x: 350, r: 22, c: 'c4', seed: 51 },
          { x: 540, r: 34, c: 'c1', seed: 52 },
          { x: 740, r: 46, c: 'ink', seed: 53 },
        ];
        pipHollow.forEach((p) => S.pip(p.x, 650, p.r, { c: p.c, filled: false, seed: p.seed }));
        S.label(550, 755, 'filled: false (hollow paper rim)', { size: 34, c: 'c4', preserveCase: true });

        // Right: S.dot + wobbled vs reg:true
        S.label(1370, 285, 'S.dot & reg:true', { size: 40, c: 'ink', preserveCase: true });

        // Hand-wobbled circle + offset vs reg:true S.dot
        S.circle(1220, 430, 52, { c: 'ink', fc: 'c1', fill: 'solid', w: 4, wobble: 1.8 });
        S.dot(1220, 430, 12, { c: 'ink', fc: 'c3' });
        S.label(1220, 540, 'hand-wobbled', { size: 34, c: 'c1', preserveCase: true });

        S.g({ reg: true, wobble: 0 }, () => {
          S.circle(1520, 430, 52, { c: 'ink', fc: 'c2', fill: 'solid', w: 4, reg: true, wobble: 0 });
          S.dot(1520, 430, 12, { c: 'ink', fc: 'c3', reg: true });
        });
        S.label(1520, 540, 'reg: true', { size: 34, c: 'c2', preserveCase: true });

        // Crisp particle row via S.dot
        for (let i = 0; i < 6; i++) {
          S.dot(1145 + i * 90, 670, 16, { c: 'ink', fc: i % 2 ? 'c1' : 'c3', w: 3, reg: true });
        }
        S.label(1370, 755, 'S.dot particles (zero wobble)', { size: 34, c: 'mute', preserveCase: true });
      },
    };
  }

  function makeHeroStampDotpatchScene() {
    return {
      id: 'atlas-01-hero-stamp-dotpatch',
      dur: 6,
      seed: 26,
      static: true,
      draw(S) {
        S.label(960, 146, 'HERO STAMP · BIG SHOULDERS 900 + DOTPATCH', {
          size: 46, c: 'ink', font: 'display',
        });

        S.plotBox(200, 220, 1520, 650, { seed: 26 });

        S.num(660, 470, 94.2, { size: 180, dec: 1, unit: '%', c: 'c3', hero: true, id: 'hero1' });
        S.num(1330, 470, -1.38, { size: 164, dec: 2, c: 'c1', hero: true, id: 'hero2' });

        S.note(430, 730, 'c1 dotPatch (paper knockout + dots3)', { size: 36, c: 'c1', to: [560, 560] });
        S.note(1320, 730, 'True minus U+2212 + 0.08H tint copy', { size: 36, c: 'c3', to: [1280, 550] });
      },
    };
  }

  function makeRegVsHandScene() {
    return {
      id: 'atlas-01-reg-vs-hand',
      dur: 6,
      seed: 27,
      static: true,
      draw(S) {
        S.label(960, 146, 'DEFAULT HAND MISREGISTER VS S.G({ REG: TRUE })', {
          size: 46, c: 'ink', font: 'display',
        });

        // Left panel: default hand-wobbled + +8,+8 print offset
        S.plotBox(180, 220, 740, 660, { seed: 27 });
        S.label(550, 285, 'DEFAULT (wobble 1.4, +8/+8 off)', { size: 36, c: 'c1' });
        S.circle(400, 460, 86, { c: 'ink', fc: 'c1', fill: 'solid', w: 4 });
        S.rect(570, 380, 190, 160, { c: 'ink', fc: 'c2', fill: 'tone3', w: 4, r: 12 });
        S.poly([[320, 740], [550, 620], [740, 740]], { c: 'ink', fc: 'c3', fill: 'solid', w: 4 });
        S.label(550, 815, 'Overprint plate shift visible', { size: 34, c: 'mute', preserveCase: true });

        // Right panel: S.g({ reg: true, wobble: 0 }) crisp registration
        S.plotBox(1000, 220, 740, 660, { seed: 28 });
        S.label(1370, 285, 'S.G({ REG: TRUE, WOBBLE: 0 })', { size: 36, c: 'c2' });
        S.g({ reg: true, wobble: 0 }, () => {
          S.circle(1220, 460, 86, { c: 'ink', fc: 'c1', fill: 'solid', w: 4 });
          S.rect(1390, 380, 190, 160, { c: 'ink', fc: 'c2', fill: 'tone3', w: 4, r: 12 });
          S.poly([[1140, 740], [1370, 620], [1560, 740]], { c: 'ink', fc: 'c3', fill: 'solid', w: 4 });
        });
        S.label(1370, 815, 'Zero offset & zero wobble', { size: 34, c: 'mute', preserveCase: true });
      },
    };
  }

  // ---------- Register Section 01 ----------

  ATLAS.registerSection({
    id: '01-foundations',
    order: 1,
    title: 'Foundations: Tokens, Looks, Fonts, Riso Pens & Fills',
    subtitle: 'Palettes, true stains, plate/poster looks, fonts, KaTeX, all 11 Riso pen variants, fills, cells & hero stamps',
    groups: [
      {
        id: 'palettes-true-stains',
        title: 'Palettes & True Stains',
        subtitle: 'Active palette tokens with contrast ratios, plus Ink.TRUE stains & S.data() wavelength tokens',
        items: [
          {
            id: 'pal-tokens',
            title: 'Active Theme Tokens (paper, paper2, ink, mute, c1..c4, cat1..cat4)',
            subtitle: 'Hex codes & WCAG contrast ratios against paper and paper2',
            renderDom: renderPalTokens,
          },
          {
            id: 'true-stains',
            title: 'Ink.TRUE Stain Sets (he, dab, fluo) & S.data()',
            subtitle: 'All 17 specimen stain colors + S.data(\'#rrggbb\') raw-wavelength tokens',
            renderDom: renderTrueStains,
          },
        ],
      },
      {
        id: 'looks-plate-grounds',
        title: 'Looks & Plate Grounds',
        subtitle: 'Live Ink.mount scenes keeping safeMargin: 110 across plate, poster, quiet & S.plotBox',
        items: [
          {
            id: 'look-plate',
            title: 'plate Look (V4 Oil-Pastel Sky + Calm Band + Double Frame)',
            subtitle: 'Default V4 look with 36/50 px frames, corner ticks & registration targets',
            look: 'plate',
            makeScene: makeLookPlateScene,
          },
          {
            id: 'look-poster',
            title: 'poster Look (Cotton Tooth + Halftone Edge Disc)',
            subtitle: 'Ink.look(\'poster\').bg edge disc avoiding heroBox by 36 px',
            look: 'poster',
            makeScene: makeLookPosterScene,
          },
          {
            id: 'look-quiet',
            title: 'Quiet Ground (quiet: true Paper + Tooth Only)',
            subtitle: 'Scene quiet: true (or seed % 4 === 0) suppresses sky & edge discs',
            makeScene: makeLookQuietScene,
          },
          {
            id: 'plot-box-anatomy',
            title: 'S.plotBox(x, y, w, h, opts) Anatomy',
            subtitle: '12 px plateShadow + RisoPens.plotFill Soft Pastel stock + 4B edges() overshoot 8',
            makeScene: makePlotBoxAnatomyScene,
          },
        ],
      },
      {
        id: 'typography-katex-hand',
        title: 'Typography, KaTeX & Hand Notes',
        subtitle: 'Locked & parked fonts, KaTeX equations/matrices, and pencilized Shantell Sans hand notes',
        items: [
          {
            id: 'fonts-locked',
            title: 'Locked Look Fonts (Big Shoulders 900, Space Mono 700, Space Grotesk 600, Shantell Sans 600)',
            subtitle: 'Active plate & poster font specimens, weights, tracking & V4 scale notes',
            renderDom: renderFontsLocked,
          },
          {
            id: 'fonts-parked',
            title: 'Parked Look Fonts (Bricolage Grotesque, Fraunces, Inter Tight, JetBrains Mono)',
            subtitle: 'Bundled in fonts.css for parked looks (medallion, sheet, board)',
            renderDom: renderFontsParked,
          },
          {
            id: 'katex-math',
            title: 'KaTeX Math (S.math 92 px, 66 px, Greek & 2x2 Matrix)',
            subtitle: 'Standalone softmax, companion formula, Greek symbols & stacked matrix',
            makeScene: makeKatexMathScene,
          },
          {
            id: 'hand-pencilized',
            title: 'Hand Pencilized Notes (Shantell Sans 600 in >= 160 px Gutters)',
            subtitle: 'S.note + S.label(..., { font: \'hand\' }) processed by RisoPens.pencilizeHandText',
            makeScene: makeHandPencilizedScene,
          },
        ],
      },
      {
        id: 'riso-pen-variants',
        title: 'All 11 Riso Pen & Stroke Variants',
        subtitle: 'Individual Ink.riso.draw specimens: straight line (ink), curve (c1) & closed shape (c2) at w: 6, seed: 7',
        items: PEN_VARIANTS.map(makePenCardItem),
      },
      {
        id: 'fills-textures-bodies',
        title: 'Fills, Textures & V4 Bodies',
        subtitle: 'Live Ink.mount scenes for tone1..4, dots1..4, solid/shade/hatch/crayon, cell, pip, dot, hero & reg',
        items: [
          {
            id: 'fills-tone',
            title: 'Halftone Tones (tone1..tone4 across c1..c4)',
            subtitle: 'Tint backing + progressive dot radii inside S.plotBox',
            makeScene: () => makeHalftoneGridScene('fills-tone', 'HALFTONE TONES · TONE1–TONE4 ACROSS C1–C4', 'tone'),
          },
          {
            id: 'fills-dots',
            title: 'Pure Halftone Dots (dots1..dots4 across c1..c4)',
            subtitle: 'Pure dot screens with zero flat tint underneath',
            makeScene: () => makeHalftoneGridScene('fills-dots', 'PURE HALFTONE DOTS · DOTS1–DOTS4 ACROSS C1–C4', 'dots'),
          },
          {
            id: 'fills-solid-shade-hatch-crayon',
            title: 'solid, shade (3-band), hatch (-45°) & S.crayon() (-24°)',
            subtitle: 'Core fill modes contrasted side by side inside S.plotBox',
            makeScene: makeFillsSolidShadeHatchCrayonScene,
          },
          {
            id: 'bodies-cell-blob',
            title: 'S.cell() & Ink.riso.blobPts() (Palette + True Stains)',
            subtitle: 'Organic crayon+4B bodies across c1..c4, true:he.hema/eosin/rbc & hollow',
            makeScene: makeBodiesCellBlobScene,
          },
          {
            id: 'bodies-pip-dot',
            title: 'S.pip() (Filled vs Hollow) & S.dot() (Wobbled vs reg: true)',
            subtitle: 'Small body pips and particle dots in both registration modes',
            makeScene: makeBodiesPipDotScene,
          },
          {
            id: 'hero-stamp-dotpatch',
            title: 'Hero Stamp & dotPatch (S.num size: 180, hero: true)',
            subtitle: 'Dual-plate Big Shoulders Display 900 + c1 dotPatch + true minus U+2212',
            makeScene: makeHeroStampDotpatchScene,
          },
          {
            id: 'reg-vs-hand',
            title: 'Hand-Wobbled Misregister vs S.g({ reg: true })',
            subtitle: 'Side-by-side comparison of default overprint shift vs crisp alignment',
            makeScene: makeRegVsHandScene,
          },
        ],
      },
    ],
  });
})();
