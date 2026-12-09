#!/usr/bin/env node
// Measure room, margins, name gaps, object gaps, and smallest text across every example, recipe, and pair.
// Read-only probe survey; writes a tab-separated table (default: out/blocks-review/r2/room.tsv).
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROOT, loadKit, loadPairs, writeFigScript } from '../cli/kit.mjs';
import { withBrowser } from './chrome.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  let out = path.join(ROOT, 'out', 'blocks-review', 'r2', 'room.tsv');
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && i + 1 < argv.length) out = path.resolve(argv[++i]);
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  return { out };
}

function boxDist(a, b) {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.hypot(dx, dy);
}

function unionBox(boxes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function measureRoom(probe, fig, tokens) {
  const W = tokens.stage.w, H = tokens.stage.h;
  const look = (fig.ctx && fig.ctx.look) || 'plate';
  const m = look === 'plate' ? tokens.safe.plate : tokens.safe.margin;
  const ink = probe.inkBox;
  const inkW = ink && ink.w > 0 ? (ink.w / W).toFixed(3) : '';
  const inkH = ink && ink.h > 0 ? (ink.h / H).toFixed(3) : '';
  const marginL = ink ? Math.round(ink.x - m) : '';
  const marginR = ink ? Math.round((W - m) - (ink.x + ink.w)) : '';
  const marginT = ink ? Math.round(ink.y - m) : '';
  const marginB = ink ? Math.round((H - m) - (ink.y + ink.h)) : '';

  const wordLabels = (probe.items || []).filter((it) =>
    it && it.box && it.box.w > 0 && it.box.h > 0
    && (it.kind === 'label' || it.kind === 'tag' || it.kind === 'cell')
    && !it.heroWord
    && /[A-Za-z]{2,}/.test(it.str || '')
    && !/\d/.test(it.str || ''),
  );
  let minNameGap = Infinity;
  for (let i = 0; i < wordLabels.length; i++) {
    const a = wordLabels[i];
    for (let j = i + 1; j < wordLabels.length; j++) {
      const b = wordLabels[j];
      const vOverlap = Math.min(a.box.y + a.box.h, b.box.y + b.box.h) - Math.max(a.box.y, b.box.y);
      if (vOverlap < 0.30 * Math.min(a.box.h, b.box.h)) continue;
      const dx = Math.max(0, a.box.x - (b.box.x + b.box.w), b.box.x - (a.box.x + a.box.w));
      const sz = Math.max(1, Math.min(a.size || a.box.h, b.size || b.box.h));
      minNameGap = Math.min(minNameGap, dx / sz);
    }
  }
  const nameGap = Number.isFinite(minNameGap) ? minNameGap.toFixed(2) : '';

  const rawShapes = (probe.shapes || []).filter((b) => b && (b.w > 0 || b.h > 0));
  let objGap = '';
  if (rawShapes.length > 1) {
    const parent = rawShapes.map((_, i) => i);
    const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    const unite = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; };
    for (let i = 0; i < rawShapes.length; i++) {
      for (let j = i + 1; j < rawShapes.length; j++) {
        if (boxDist(rawShapes[i], rawShapes[j]) <= 6) unite(i, j);
      }
    }
    const groups = new Map();
    for (let i = 0; i < rawShapes.length; i++) {
      const r = find(i);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(rawShapes[i]);
    }
    const objs = [...groups.values()].map(unionBox);
    if (objs.length > 1) {
      let minObjRatio = Infinity;
      for (let i = 0; i < objs.length; i++) {
        let bestD = Infinity, bestJ = -1;
        for (let j = 0; j < objs.length; j++) {
          if (i === j) continue;
          const d = boxDist(objs[i], objs[j]);
          if (d < bestD) { bestD = d; bestJ = j; }
        }
        if (bestJ >= 0) {
          const shortA = Math.min(objs[i].w, objs[i].h), shortB = Math.min(objs[bestJ].w, objs[bestJ].h);
          const denom = Math.max(1, Math.min(shortA, shortB));
          minObjRatio = Math.min(minObjRatio, bestD / denom);
        }
      }
      if (Number.isFinite(minObjRatio)) objGap = minObjRatio.toFixed(2);
    }
  }

  const heights = (probe.items || []).filter((it) => it && it.box && it.box.h > 0).map((it) => it.box.h);
  const minText = heights.length ? String(Math.round(Math.min(...heights))) : '';
  return { inkW, inkH, marginL, marginR, marginT, marginB, nameGap, objGap, minText };
}

function initPairSpecs(tmpDir) {
  const pairs = loadPairs(ROOT);
  const env = {
    ...process.env,
    INKPRESS_STATE_DIR: path.join(tmpDir, 'state'),
    INKPRESS_PROFILE: path.join(tmpDir, 'profile.json'),
    INKPRESS_LIBRARY: path.join(tmpDir, 'lib'),
  };
  const specs = [];
  let n = 0;
  for (const entry of pairs) {
    const form = entry.form, variant = entry.variant;
    for (const pat of entry.patterns || []) {
      n++;
      const vtag = !variant || variant === '*' ? 'default' : variant;
      const outPath = path.join(tmpDir, `${String(n).padStart(2, '0')}-${form}-${vtag}-${pat}.json`);
      const args = [path.join(ROOT, 'bin', 'ink'), 'init', '--form', form, '--pattern', pat, '--out', outPath, '--vary', '0'];
      if (variant && variant !== '*') args.push('--variant', variant);
      const r = cp.spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', env });
      if (r.status !== 0) throw new Error(`ink init failed for ${entry.key} ${pat}: ${r.stdout} ${r.stderr}`);
      specs.push({ source: 'pair', spec: JSON.parse(fs.readFileSync(outPath, 'utf8')), filePath: outPath });
    }
  }
  return specs;
}

async function main() {
  const { out } = parseArgs(process.argv.slice(2));
  const kit = loadKit();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inkpress-room-'));
  const entries = [];
  for (const relDir of ['examples', 'recipes']) {
    const dir = path.join(ROOT, relDir);
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
    for (const f of files) {
      const fp = path.join(dir, f);
      const spec = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (/-tour$/.test(spec.id || path.basename(f, '.json'))) continue;
      entries.push({ source: relDir.slice(0, -1), spec, filePath: fp });
    }
  }
  entries.push(...initPairSpecs(tmpDir));

  const createdScripts = new Set();
  const rows = [['id', 'source', 'inkW', 'inkH', 'marginL', 'marginR', 'marginT', 'marginB', 'nameGap', 'objGap', 'minText'].join('\t')];
  try {
    await withBrowser(async (browser) => {
      for (const item of entries) {
        const res = kit.Ink.resolve(item.spec, { comp: 'static', target: 'still' });
        if (!res.ok) throw new Error(`resolve failed for ${item.source}:${item.spec.id}: ${res.errors[0]}`);
        const fig = res.fig;
        const scriptPath = writeFigScript(fig, { sourceLabel: `tools/room.mjs from ${path.basename(item.filePath)}` });
        createdScripts.add(scriptPath);
        const u = pathToFileURL(path.join(ROOT, 'fig.html'));
        u.searchParams.set('scene', fig.id);
        u.searchParams.set('look', fig.ctx.look);
        u.searchParams.set('pal', fig.ctx.pal);
        u.searchParams.set('ui', '0');
        u.searchParams.set('t', '0');
        const page = await browser.page(u.toString());
        try {
          const probe = await page.probe(0);
          const m = measureRoom(probe, fig, kit.Ink.tokens);
          rows.push([
            fig.id, item.source, m.inkW, m.inkH, m.marginL, m.marginR, m.marginT, m.marginB, m.nameGap, m.objGap, m.minText,
          ].join('\t'));
        } finally {
          await page.close();
          if (fs.existsSync(scriptPath)) fs.unlinkSync(scriptPath);
          createdScripts.delete(scriptPath);
        }
      }
    });
  } finally {
    for (const sp of createdScripts) {
      try { if (fs.existsSync(sp)) fs.unlinkSync(sp); } catch {}
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, rows.join('\n') + '\n', 'utf8');
  console.log(`wrote ${rows.length - 1} rows to ${path.relative(ROOT, out)}`);
}

main().catch((err) => {
  console.error(err.stack || err.message || String(err));
  process.exit(1);
});
