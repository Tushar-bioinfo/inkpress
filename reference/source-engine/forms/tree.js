(function (global) { // tree: a hierarchy grown from its root (top-down, branch probabilities) or a dendrogram cut into clusters.
  'use strict';
  const Ink = global.Ink;
  const NAME = { type: 'string', max: 14 };
  const LEVELS = 4, LEAVES = 12;
  // Levels 1-3 may have children; a 4th-level node's children are accepted here and refused in compute with the limit.
  const node = (lv) => ({ type: 'object', req: { name: NAME }, opt: { p: { type: 'number', min: 0, max: 1 },
    children: lv < LEVELS ? { type: 'array', of: node(lv + 1), min: 1, max: LEAVES } : {} } });
  const SCHEMA = {
    topdown: { type: 'object', req: { root: node(1) }, opt: { path: { type: 'array', of: NAME, min: 2, max: LEVELS } } },
    dendrogram: { type: 'object', req: { leaves: { type: 'array', of: NAME, min: 2, max: LEAVES },
      merges: { type: 'array', min: 1, max: LEAVES - 1, of: { type: 'array', of: { type: 'number', min: 0 }, min: 3, max: 3 } } } },
  };
  const decOf = (vs) => Math.max(0, ...vs.map((v) => (String(v).split('.')[1] || '').length));
  function ticks(lo, hi) {   // 2-3 round ticks inside [lo, hi] (as forms/plot.js)
    for (let e = Math.floor(Math.log10(hi - lo || 1)) - 1; ; e++) {
      for (const m of [1, 2, 5]) {
        const s = m * Math.pow(10, e), a = Math.ceil(lo / s - 1e-9), b = Math.floor(hi / s + 1e-9);
        if (b - a + 1 <= 3) return { vals: Array.from({ length: b - a + 1 }, (_, k) => +((a + k) * s).toFixed(10)), dec: Math.max(0, -Math.floor(Math.log10(s) + 1e-9)) };
      }
    }
  }
  // Breadth-first order from the root; x = leaf slot (leaves left to right), parents centred over their children.
  function order(nodes, root) {
    const items = [], q = [root];
    while (q.length) { const i = q.shift(); items.push(i); q.push(...nodes[i].kids); }
    let slot = 0;
    const place = (i) => { const k = nodes[i].kids; if (!k.length) nodes[i].x = slot++; else { k.forEach(place); nodes[i].x = (nodes[k[0]].x + nodes[k[k.length - 1]].x) / 2; } };
    place(root);
    nodes.forEach((d) => { d.x = (d.x + 0.5) / slot; });
    return items;
  }

  function topdown(data, nums) {
    const nodes = [], q = [{ n: data.root, at: 'data.root', depth: 0, parent: -1 }];
    while (q.length) {
      const e = q.shift(), i = nodes.length, kids = e.n.children || [];
      if (e.depth >= LEVELS - 1 && kids.length) throw new Error(`${e.at}.children: too deep; at most ${LEVELS} levels (the root is level 1)`);
      nodes.push({ i, id: 'n' + i, name: e.n.name, p: e.n.p, depth: e.depth, parent: e.parent, at: e.at, kids: [] });
      if (e.parent >= 0) nodes[e.parent].kids.push(i);
      kids.forEach((ch, k) => q.push({ n: ch, at: `${e.at}.children[${k}]`, depth: e.depth + 1, parent: i }));
    }
    const leaves = nodes.filter((d) => !d.kids.length);
    if (leaves.length > LEAVES) throw new Error(`data.root: ${leaves.length} leaves; at most ${LEAVES}`);
    const seen = {}; leaves.forEach((d) => { if (seen[d.name]) throw new Error(`${d.at}.name: duplicate leaf name "${d.name}"`); seen[d.name] = 1; });
    const hasP = nodes.slice(1).some((d) => d.p != null);
    const g = { nodes, depth: Math.max(...nodes.map((d) => d.depth)), hasP, path: [] };
    if (hasP) {
      nodes.slice(1).forEach((d) => { if (d.p == null) throw new Error(`${d.at}.p: required (once one branch has p, every branch needs it)`); });
      nodes.forEach((d) => { const s = d.kids.reduce((t, k) => t + nodes[k].p, 0);
        if (d.kids.length && Math.abs(s - 1) > 1e-6) throw new Error(`${d.at}.children: branch p values sum to ${+s.toFixed(6)}; expected 1`); });
      const pd = decOf(nodes.slice(1).map((d) => d.p));
      nodes.forEach((d) => {
        d.prob = d.parent < 0 ? 1 : nodes[d.parent].prob * d.p;
        d.dec = d.parent < 0 ? 0 : nodes[d.parent].dec + decOf([d.p]);
        if (d.parent >= 0) nums['p:' + d.id] = { value: d.p, dec: pd, shown: false };
      });
      g.dec = Math.min(3, Math.max(2, ...leaves.map((d) => d.dec)));
    }
    if (data.path) {
      if (!hasP) throw new Error('data.path: needs p on every branch');
      if (data.path[0] !== data.root.name) throw new Error(`data.path[0]: expected the root "${data.root.name}", got "${data.path[0]}"`);
      let cur = nodes[0]; g.path = [0];
      data.path.slice(1).forEach((name, k) => {
        const nx = cur.kids.map((i) => nodes[i]).find((d) => d.name === name);
        if (!nx) throw new Error(`data.path[${k + 1}]: "${name}" is not a child of "${cur.name}"`);
        g.path.push(nx.i); cur = nx;
      });
      if (cur.kids.length) throw new Error(`data.path: ends at "${cur.name}", which is not a leaf`);
      nums.path = { value: cur.prob, dec: g.dec, shown: true };
    }
    const end = g.path.length ? g.path[g.path.length - 1] : -1;
    g.leafVals = hasP && leaves.length <= 8;   // more leaves than 8: no room for their values at the floor size
    if (hasP) leaves.forEach((d) => { nums['leaf:' + d.name] = { value: d.prob, dec: g.dec, shown: g.leafVals && d.i !== end }; });
    const items = order(nodes, 0).map((i) => nodes[i].id);
    return { nums, readout: data.path ? 'path' : null, readoutLabel: data.path ? 'P' : null, broken: false, items, geom: g,
      steps: g.path.map((i, k) => ({ focus: nodes[i].id, num: k ? 'p:' + nodes[i].id : null })) };
  }
  function dendrogram(data, params, nums) {
    const L = data.leaves, n = L.length, M = data.merges;
    if (M.length !== n - 1) throw new Error(`data.merges: expected ${n - 1} merges (one fewer than leaves), got ${M.length}`);
    const nodes = L.map((name, i) => ({ i, id: 'n' + i, name, h: 0, kids: [] })), used = [];
    M.forEach(([a, b, h], k) => {
      [a, b].forEach((x, s) => { const at = `data.merges[${k}][${s}]`;
        if (!Number.isInteger(x)) throw new Error(`${at}: expected a whole number, got ${x}`);
        if (x >= n + k || used[x]) throw new Error(x >= n + k ? `${at}: index ${x} is not formed yet (0..${n + k - 1})` : `${at}: index ${x} is already merged`);
        used[x] = 1; });
      const low = Math.max(nodes[a].h, nodes[b].h);
      if (h < low) throw new Error(`data.merges[${k}][2]: height ${h} is below the height of its parts (${low})`);
      nodes.push({ i: n + k, id: 'n' + (n + k), h, kids: [a, b] });
    });
    const root = nodes.length - 1, cut = params.cut, top = nodes[root].h, items = order(nodes, root).map((i) => nodes[i].id);
    let k = 0;   // clusters: the highest nodes at or below the cut, coloured apart left to right
    const paint = (i, cl) => { const d = nodes[i]; if (cl < 0 && d.h <= cut) cl = k++; d.cl = cl; d.kids.forEach((j) => paint(j, cl)); };
    paint(root, -1);
    const tops = nodes.filter((d) => d.cl >= 0 && (d.i === root || nodes.find((p) => p.kids.includes(d.i)).cl < 0)).sort((a, b) => a.x - b.x);
    const toneOf = {}; tops.forEach((d, j) => { toneOf[d.cl] = j % 2; });
    nodes.forEach((d) => { if (d.cl >= 0) d.tone = toneOf[d.cl]; });
    nums.clusters = { value: k, dec: 0, shown: true };
    nums.cut = { value: cut, dec: Math.min(2, decOf([cut])), shown: true };
    const t = ticks(0, top);
    const yt = t.vals.map((v, i) => { nums['ht' + i] = { value: v, dec: t.dec, shown: false }; return { id: 'ht' + i, v }; });
    return { nums, readout: 'clusters', readoutLabel: 'k', steps: [], broken: false, items, geom: { nodes, root, top, cut, yt } };
  }
  const words = (s) => s.trim().split(/\s+/).length;
  const fits = (name, room, L, pad = 78) => name.length * 0.69 * L + Math.max(1.08 * L, pad + 0.55 * L) <= room;   // pad 78: tag swatch + right spill, >= 0.55 L apart
  const has = (S, k) => S && typeof S[k] === 'function';
  // The Soft Pastel ground: the form box kept inside the plate's safe area; insetBox shrinks a box on every side.
  const groundBox = (box, fig) => {
    const safe = fig.ctx.look === 'plate' ? Ink.tokens.safe.plate : Ink.tokens.safe.margin;
    const x = Math.max(box.x, safe + 24), y = Math.max(box.y, safe + 24);
    const x2 = Math.min(box.x + box.w, Ink.tokens.stage.w - safe - 32), y2 = Math.min(box.y + box.h, Ink.tokens.stage.h - safe - 32);
    return { x, y, w: Math.max(0, x2 - x), h: Math.max(0, y2 - y) };
  };
  const insetBox = (b, m) => ({ x: b.x + m, y: b.y + m, w: Math.max(160, b.w - 2 * m), h: Math.max(160, b.h - 2 * m) });
  // A node or leaf body: an organic S.pip (crayon + soft 4B rim); a registered circle when riso is absent.
  const pip = (S, x, y, r, c, a) => (has(S, 'pip') ? S.pip(x, y, r, { c, a }) : S.circle(x, y, r, { c: 'ink', fc: c, fill: 'crayon', w: 3, a, off: false }));
  const pathUp = (nodes, i, key) => { const out = []; for (let j = i; j >= 0 && j != null; j = nodes[j][key]) out.push(j); return out; };

  const DRAW = {
    topdown(S, box, g, d, L, main, P, live, mark, fi, mf, fig, state, bm) {
      const m = bm || { sc: 1, pip: (r) => r, w: (k) => k, lerp: (_a, b) => b, tagPadX: 24, tagPadY: 10 };
      const nodes = g.nodes, leaves = nodes.filter((e) => !e.kids.length).sort((a, b) => a.x - b.x);
      const minX = Math.min(...leaves.map((e) => e.x)), maxX = Math.max(...leaves.map((e) => e.x));
      const spanX = (l) => {
        const lh = leaves[0].name.length * 0.34 * l + 28, rh = leaves[leaves.length - 1].name.length * 0.34 * l + 50;
        const padL = Math.max(18, lh + (g.path.includes(leaves[0].i) ? 62 : 0)), padR = Math.max(18, rh);
        return { xL: box.x + padL, xR: box.x + box.w - padR };
      };
      const Xfor = (sp) => (e) => (maxX > minX ? sp.xL + ((e.x - minX) / (maxX - minX)) * (sp.xR - sp.xL) : (sp.xL + sp.xR) / 2);
      const roomAt = (l) => {
        const Xf = Xfor(spanX(l));
        return (e) => Math.min(...nodes.filter((o) => o !== e && o.depth === e.depth).map((o) => Math.abs(Xf(o) - Xf(e))), box.w);
      };
      const fitN = (l) => { const r = roomAt(l); return nodes.filter((e) => fits(e.name, r(e), l)).length; };
      let baseN = fitN(L);
      // Every node keeps its pill when a smaller size (never under minFont) lets them all fit; else grow while none is lost.
      if (baseN < nodes.length) for (let l = L - 2; l >= mf; l -= 2) if (fitN(l) === nodes.length) { L = l; baseN = nodes.length; break; }
      if (baseN < nodes.length || L >= 44) for (let l = 64; l > L; l -= 2) if (fitN(l) >= baseN) { L = l; break; }
      const X = Xfor(spanX(L)), room = roomAt(L);
      // Leaf values: one line under the leaves, shrunk to fit their spacing; never on alternating heights.
      const gapX = Math.min(box.w, ...leaves.slice(1).map((e, k) => X(e) - X(leaves[k]))), Lv0 = gapX / (0.62 * (g.dec + 2) + 0.6), Lv = Math.max(mf, Math.min(L, Lv0));
      if (g.leafVals && Lv0 < mf) S.issue('tree: the leaf values do not fit on one line', `use fewer leaves (now ${leaves.length}) or fewer decimals`);
      const topPad = box.h >= 480 && g.depth <= 2 ? Math.min(box.h * 0.18, Math.max(100, L * 2.15)) : Math.max(18, L * 0.9);
      const y0 = box.y + topPad, y1 = box.y + box.h - (g.leafVals ? L * 2.0 + 8 : Math.max(18, L * 0.9)), Y = (e) => y0 + (g.depth ? e.depth / g.depth : 0) * (y1 - y0);
      const rank = (e) => (g.path.includes(e.i) ? 0 : e.i === 0 ? 1 : !e.kids.length ? 2 : 3);
      let budget = 11; const tag = new Set();   // local: draw never writes into computed
      [...nodes].sort((a, b) => rank(a) - rank(b) || a.i - b.i).forEach((e) => { if (fits(e.name, room(e), L) && words(e.name) <= budget) { tag.add(e.i); budget -= words(e.name); } });
      const end = (e) => (tag.has(e.i) ? L * 0.62 : Math.round(m.lerp(16, 24)));
      const onPath = new Set(fi >= 0 ? pathUp(nodes, fi, 'parent') : g.path);
      const edge = (e, st) => {
        const pa = nodes[e.parent], ax = X(pa), ay = Y(pa), bx = X(e), by = Y(e), t0 = end(pa) / (by - ay), t1 = 1 - end(e) / (by - ay);
        S.line(ax + (bx - ax) * t0, ay + (by - ay) * t0, ax + (bx - ax) * t1, ay + (by - ay) * t1, st);
      };
      const brOff = Math.round(m.lerp(11, 18)), rNode = m.pip(17);
      nodes.forEach((e) => {
        const p = P(e.i);
        if (p <= 0) return;
        const pa = e.parent < 0 ? 1 : Math.min(1, p * 2), pn = e.parent < 0 ? p : Math.max(0, p * 2 - 1);
        if (e.parent >= 0) {
          if (onPath.has(e.i)) S.dim(false, () => edge(e, { c: 'c3', w: m.w('hero'), draw: pa }));
          else edge(e, { w: m.w('mark'), draw: pa });
          if (g.hasP && room(e) > 3.6 * 0.68 * L) {   // its branch probability, beside the middle of the edge
            const pr = nodes[e.parent], dx = X(e) - X(pr), side = dx < -1 ? -1 : 1;
            S.val('p:' + e.id, (X(pr) + X(e)) / 2 + side * brOff, (Y(pr) + Y(e)) / 2 - (Math.abs(dx) < 2 ? 0 : L * 0.2), { size: L, c: onPath.has(e.i) ? 'c3' : 'mute', anchor: side < 0 ? 'end' : 'start', a: pa });
          }
        }
        if (pn <= 0) return;
        S.g({ live: live(e.i) }, () => {
          // Straight (rot 0) pastel pills; untagged nodes are organic pips, never flat discs.
          const tagOpts = { c: onPath.has(e.i) ? 'c3' : main, size: L, rot: 0, a: pn };
          if (m.sc < 0.9) { tagOpts.padX = m.tagPadX; tagOpts.padY = m.tagPadY; }
          if (tag.has(e.i)) S.tag(X(e), Y(e), e.name, tagOpts);
          else pip(S, X(e), Y(e), rNode, onPath.has(e.i) ? 'c3' : main, pn);
        });
        // No 1-2-3 step badges: the c3 path already shows the order (and the badge disc broke registration).
      });
      leaves.forEach((e, k) => {
        const id = 'leaf:' + e.name;
        if (g.leafVals && P(e.i) > 0.5 && !(g.path.length && e.i === g.path[g.path.length - 1])) S.val(id, X(e), y1 + L * 1.5, { size: Lv, c: main, a: Math.min(1, P(e.i) * 2 - 1) });
      });
    },
    dendrogram(S, box, g, d, L, main, P, live, mark, fi, mfHard, fig, state) {
      const nodes = g.nodes, cols = [main, main === 'c1' ? 'c2' : 'c1'], n = (nodes.length + 1) / 2;
      const L0 = Math.max(L, Math.min(60, Math.floor(Math.min(box.w, box.h) * 0.066)));
      const leaves = nodes.slice(0, n).sort((a, b) => a.x - b.x);
      const maxTickC = Math.max(1, ...g.yt.map((t) => String(t.v).length));

      const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
      const mixRgb = (fg, bg, a) => fg.map((v, i) => v * a + bg[i] * (1 - a));
      const apcaAbs = (txt, bg) => {
        const lum = (rgb) => 0.2126729 * Math.pow(rgb[0] / 255, 2.4) + 0.7151522 * Math.pow(rgb[1] / 255, 2.4) + 0.0721750 * Math.pow(rgb[2] / 255, 2.4);
        const cl = (y) => (y > 0.022 ? y : y + Math.pow(0.022 - y, 1.414));
        const yt = cl(lum(txt)), yb = cl(lum(bg));
        const s = yb > yt ? (Math.pow(yb, 0.56) - Math.pow(yt, 0.57)) * 1.14 : (Math.pow(yb, 0.65) - Math.pow(yt, 0.62)) * 1.14;
        return Math.max(0, (Math.abs(s) - 0.027) * 100);
      };
      const palObj = fig && Ink.tokens && Ink.tokens.palettes && Ink.tokens.palettes[fig.ctx.pal];
      const refPal = Ink.tokens && Ink.tokens.palettes && Ink.tokens.palettes.rose;
      const trailAlpha = (tok, baseA) => {
        if (!palObj || !palObj.dark || !refPal || !palObj[tok] || !refPal[tok]) return baseA;
        const rBg = hexRgb(refPal.paper), target = apcaAbs(mixRgb(hexRgb(refPal[tok]), rBg, baseA), rBg);
        const nFg = hexRgb(palObj[tok]), nBg = hexRgb(palObj.paper);
        let lo = baseA, hi = 0.90;
        for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (apcaAbs(mixRgb(nFg, nBg, m), nBg) < target) lo = m; else hi = m; }
        return +((lo + hi) / 2).toFixed(2);
      };

      const trail = Array.isArray(state && state.trail) ? state.trail : [];
      const trailCuts = trail.map((tr, idx) => {
        const v = tr.params && tr.params.cut != null ? tr.params.cut : tr.value;
        const dec = tr.dec != null ? tr.dec : Math.min(2, decOf([v]));
        const tok = tr.c || 'c4';
        return { id: 'tc' + idx, cut: v, dec, str: v.toFixed(dec), c: tok, a: trailAlpha(tok, tr.a != null ? tr.a : 0.45) };
      });
      const heroCutDec = Math.min(2, decOf([g.cut]));
      const cutStrs = [Math.max(g.top, g.cut).toFixed(heroCutDec), g.cut.toFixed(heroCutDec), ...trailCuts.map((t) => t.str)];
      const maxCutStr = cutStrs.reduce((a, b) => (b.length > a.length ? b : a), '');
      const tickW = (sz) => maxTickC * 0.56 * sz;
      const cutW = (s, sz) => [...s].reduce((a, ch) => a + (ch === '.' ? 0.28 : 0.55) * sz, 0);
      // Leaf names: always horizontal on one baseline, with >= 1.0 x font size gap between names; axis/cut type may shrink to floor alongside names.
      const layoutAt = (la, ln) => {
        const padL = box.x <= 126 ? 16 : 8;
        const xAxis = box.x + Math.max(40, 22 + padL + Math.ceil(tickW(la)));
        const hl = leaves[0].name.length * 0.35 * ln, hr = leaves[n - 1].name.length * 0.35 * ln;
        const xLeft = Math.max(xAxis + 28, xAxis + Math.max(18, ln * 0.52) + hl);
        const xRight = box.x + box.w - Math.max(hr + 8, 36 + Math.ceil(cutW(maxCutStr, la)) + 8);
        const pitch = (xRight - xLeft) / Math.max(1, n - 1);
        const ok = pitch > 0 && leaves.slice(1).every((e, k) => (leaves[k].name.length + e.name.length) * 0.355 * ln + 1.08 * ln <= pitch);
        return { xAxis, xLeft, xRight, pitch, ok };
      };
      let Ln = 0, La = L0, lay = layoutAt(L0, L0);
      for (let ln = L0; ln >= mfHard; ln -= 1) {
        const tryA = ln < L0 ? [L0, Math.max(mfHard, ln)] : [L0];
        let found = null;
        for (const la of tryA) {
          const cand = layoutAt(la, ln);
          if (cand.ok) { found = { la, cand }; break; }
        }
        if (found) { Ln = ln; La = found.la; lay = found.cand; break; }
      }
      const { xAxis, xLeft, xRight } = lay;
      const flat = Ln >= mfHard;
      if (!flat && box.w >= 700) {
        const fl = layoutAt(mfHard, mfHard);
        const maxLen = Math.max(...leaves.map((e) => e.name.length));
        const unit = maxLen * 0.71 * mfHard + 1.08 * mfHard, maxLeaves = Math.max(2, Math.floor((fl.xRight - fl.xLeft) / unit) + 1);
        S.issue(`tree: the leaf names do not fit horizontally on one line (longest "${leaves.reduce((m, e) => (e.name.length > m.length ? e.name : m), '')}")`, `at most ${maxLeaves} leaves fit at this width, or shorten leaf names`);
      }
      const minX = Math.min(...leaves.map((e) => e.x)), maxX = Math.max(...leaves.map((e) => e.x));
      const base = box.y + box.h - (flat ? Ln * 1.45 : 22), topY = box.y + Math.max(18, La * 0.7);
      const hTop = Math.max(1e-6, Math.max(g.top, g.cut, ...trailCuts.map((t) => t.cut)) * 1.06);
      const X = (e) => (maxX > minX ? xLeft + ((e.x - minX) / (maxX - minX)) * (xRight - xLeft) : (xLeft + xRight) / 2);
      const Y = (h) => base - 24 - (h / hTop) * (base - 24 - topY);
      const col = (e) => (e.cl >= 0 ? cols[e.tone] : 'ink'), wd = (e) => (e.cl >= 0 ? 'hero' : 'mark');
      const parent = []; nodes.forEach((e) => e.kids.forEach((k) => { parent[k] = e.i; }));
      const a0 = Math.min(1, P(0) * 3);
      S.line(xAxis, base - 24, xAxis, topY, { w: 'mark', draw: a0 });   // height axis
      g.yt.forEach((t) => { S.line(xAxis - 10, Y(t.v), xAxis + 10, Y(t.v), { w: 'guide', a: a0 }); S.val(t.id, xAxis - 22, Y(t.v), { size: La, c: 'mute', anchor: 'end', a: a0 }); });
      const riser = (k, h, st) => {   // a child's vertical up to its parent's bar, in its cluster colour up to the cut
        const e = nodes[k], yc = Y(Math.min(g.cut, h));
        if (e.cl >= 0 && h > g.cut) { S.line(X(e), Y(e.h), X(e), yc, { ...st, c: col(e), w: 'hero' }); S.line(X(e), yc, X(e), Y(h), { ...st, c: 'ink', w: 'mark' }); } else S.line(X(e), Y(e.h), X(e), Y(h), { ...st, c: col(e), w: wd(e) });
      };
      let budget = 11;
      nodes.forEach((e) => {
        const p = P(e.i);
        if (p <= 0) return;
        S.g({ live: live(e.i) }, () => {
          if (!e.kids.length) return pip(S, X(e), base - 24, 15, col(e), p);
          const [a, b] = e.kids.map((k) => nodes[k]);
          S.line(X(a), Y(e.h), X(b), Y(e.h), { c: col(e), w: wd(e), draw: p });
          e.kids.forEach((k) => riser(k, e.h, { draw: p }));
        });
      });
      leaves.forEach((e, k) => {
        if (!flat || P(e.i) <= 0 || words(e.name) > budget) return;
        budget -= words(e.name);
        S.label(X(e), base + Ln * 0.6, e.name, { size: Ln, c: col(e) === 'ink' ? 'ink' : col(e), a: P(e.i) });
      });
      if (fi >= 0) S.dim(false, () => {   // the focused node's way up to the root
        for (let j = fi; parent[j] != null; j = parent[j]) {
          const pj = parent[j];
          S.line(X(nodes[j]), Y(nodes[j].h), X(nodes[j]), Y(nodes[pj].h), { c: 'c3', w: 'hero' });
          S.line(X(nodes[j]), Y(nodes[pj].h), X(nodes[pj]), Y(nodes[pj].h), { c: 'c3', w: 'hero' });
        }
      });
      trailCuts.forEach((tc) => {
        if (Math.abs(tc.cut - g.cut) <= 1e-6) return;
        const yt = Y(Math.min(tc.cut, hTop));
        S.line(xAxis, yt, xRight + 16, yt, { c: tc.c, w: 'guide', dash: true, a: tc.a * a0 });
        S.withNums({ ns: tc.id, nums: { cut: { value: tc.cut, dec: tc.dec } } }, () => {
          S.val('cut', xRight + 36, yt, { size: La, c: tc.c, anchor: 'start', a: tc.a * a0, spotDimmed: true });
        });
      });
      const yc = Y(Math.min(g.cut, hTop));   // the hero cut, full strength
      S.line(xAxis, yc, xRight + 16, yc, { c: 'c4', w: 'mark', dash: true, draw: a0 });   // dashed: apart from the c2 cluster
      S.val('cut', xRight + 36, yc, { size: La, c: 'c4', anchor: 'start', a: a0 });
    },
  };

  Ink.form('tree', {
    ops: ['hierarchy', 'sequence'], inputs: ['tree'],
    use: 'a hierarchy grown from its root: branch probabilities multiplied along a path, or a dendrogram cut into clusters',
    not: 'more than 4 levels or 12 leaves, or a plain sequence with no branching (use flow)',
    variants: {
      topdown: { use: 'root at top; with p on the branches each leaf gets the product along its path' },
      dendrogram: { still: 'overlay', use: 'leaves joined at their merge heights; the cut line sets the clusters' },
    },
    schema: (variant) => SCHEMA[variant],
    params: { cut: { min: 0, max: 1000, default: 1, dec: 2 } },
    example: { variant: 'topdown', data: { root: { name: 'people', children: [
      { name: 'ill', p: 0.1, children: [{ name: 'hit', p: 0.9 }, { name: 'miss', p: 0.1 }] },
      { name: 'well', p: 0.9, children: [{ name: 'alarm', p: 0.2 }, { name: 'clear', p: 0.8 }] }] }, path: ['people', 'ill', 'hit'] }, params: {}, driver: { param: 'cut', from: 4.6, to: 1 } },   // driver: the dendrogram example's cut sweep (ink init)
    compute(data, params, variant) { const nums = {}; return variant === 'dendrogram' ? dendrogram(data, params, nums) : topdown(data, nums); },
    draw(S, box, fig, state) {
      const c = state.computed, items = c.items, n = items.length, g = c.geom;
      const compScale = (state && state.compScale) || (fig && fig.spec && fig.spec.fit && fig.spec.fit.scale);
      const bm = Ink.boxMetrics ? Ink.boxMetrics(box, fig.ctx, { scale: compScale }) : {
        sc: 1, L: Math.max(44, fig.ctx.minFont), lerp: (_a, b) => b, pip: (r) => r, w: (k) => k, tagPadX: 24, tagPadY: 10,
      };
      const L = state.variant === 'dendrogram' ? Math.max(44, fig.ctx.minFont) : bm.L;
      const main = state.role === 'b' ? 'c2' : 'c1';
      const idx = (e) => items.indexOf(e.id);   // node i -> its place in reveal order
      const P = (i) => Ink.itemP(state.reveal, idx(g.nodes[i]), n);
      const fi = state.focus == null ? -1 : g.nodes.findIndex((e) => e.id === state.focus || idx(e) === state.focus);
      const live = (i) => (i === fi ? (state.liveP != null ? state.liveP : 1) : undefined);
      const mark = (i, x, y) => { if (state.mark) state.mark(idx(g.nodes[i]), x, y); };
      // V4 lock: the tree stands on Soft Pastel stock (S.plotBox), arriving with the root.
      // The content sits 18 px (scaled down smoothly in small boxes) inside the ground on every side.
      const ground = Math.min(1, Math.max(0, state.reveal) * n * 2), gb = groundBox(box, fig), inner = insetBox(gb, Math.round(bm.lerp(10, 18)));
      if (has(S, 'plotBox') && ground > 0.002 && gb.w > 40 && gb.h > 40) S.plotBox(gb.x, gb.y, gb.w, gb.h, { a: ground });
      DRAW[state.variant](S, inner, g, state.data, L, main, P, live, mark, fi, fig.ctx.minFont, fig, state, bm);
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
