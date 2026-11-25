// W4-A Stage 2 capture: ONE Chrome (tools/chrome.mjs withBrowser), ONE load of stage2.html (production Ink.comp.render),
// 4 sheet PNGs trimmed to sectionH + 40, plus stage2-gates.json.
// Run: flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node stage2-capture.mjs
import path from 'node:path';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const W = 3008, H = 2900;
// Keep the first `rows` scanlines of a non-interlaced PNG. PNG filters only look at the row above,
// so truncating the inflated scanlines stays valid without re-filtering.
function trimPng(buf, rows) {
  const chunks = []; let off = 8, ihdr = null; const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString('ascii', off + 4, off + 8), data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') ihdr = Buffer.from(data); else if (type === 'IDAT') idat.push(data); else if (type !== 'IEND') chunks.push([type, data]);
    off += 12 + len;
  }
  const w = ihdr.readUInt32BE(0), h = ihdr.readUInt32BE(4), depth = ihdr[8], ct = ihdr[9], interlace = ihdr[12];
  if (interlace || rows >= h) return buf;
  const chans = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct];
  const stride = 1 + Math.ceil((w * chans * depth) / 8);
  const raw = zlib.inflateSync(Buffer.concat(idat)).subarray(0, rows * stride);
  ihdr.writeUInt32BE(rows, 4);
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const t = Buffer.from(type, 'ascii'), out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length, 0); t.copy(out, 4); data.copy(out, 8); out.writeUInt32BE(crc(Buffer.concat([t, data])), 8 + data.length); return out; };
  return Buffer.concat([buf.subarray(0, 8), chunk('IHDR', ihdr), ...chunks.map(([t, d]) => chunk(t, d)), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const BIO = ['tissue-specimen', 'phase-portrait', 'toggle-switch'];

await withBrowser(async (browser) => {
  const p = await browser.page(path.join(here, 'stage2.html'), { width: W, height: H });
  let info;
  try { info = await p.eval('window.__s2'); } catch (e) { console.log('s2 wait failed', e.message, JSON.stringify(await p.eval('window.__s2prog'))); throw e; }
  const checks = await p.eval(`(() => {
    const vps = Array.from(document.querySelectorAll('.vp'));
    const html = vps.map((v) => v.innerHTML).join('');
    const styled = Array.from(document.querySelectorAll('.vp *')).filter((n) => n.style && n.style.filter && n.style.filter !== 'none').length;
    return {
      stages: vps.length,
      filters: (html.match(/<filter\\b|\\sfilter=|filter:\\s*(drop-shadow|blur)/g) || []).length + styled,
      tonePatterns: (html.match(/url\\(#[^)]*-(tone|dots)[1-4]\\)|url\\(#[^)]*-hatch\\)/g) || []).length,
      mathItems: document.querySelectorAll('.vp .ink-math-item').length,
    };
  })()`);
  checks.source = Object.fromEntries(BIO.map((f) => {
    const src = fs.readFileSync(path.join(root, `engine/comps/bio/${f}.js`), 'utf8');
    const card = fs.readFileSync(path.join(root, `engine/comps/bio/${f}.card.md`), 'utf8').trimEnd().split('\n').length;
    return [f, { rawColour: (src.match(/#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/g) || []).length, mathRandom: (src.match(/\bMath\.random\b/g) || []).length, cardLines: card }];
  }));
  const G = info.gates || {};
  const keys = ['smallText', 'textOverlap', 'onLine', 'outOfSafe', 'toneBehindText', 'flatBodies', 'flatCards', 'ungroundedPlots', 'unpenciledHand', 'inlineSlashFraction', 'regViolations'];
  const totals = Object.fromEntries(keys.map((k) => [k, Object.values(G).reduce((s, g) => s + (g[k] || 0), 0)]));
  totals.glowLeak = Object.values(G).some((g) => g.glowLeak);
  totals.minFont = Math.min(...Object.values(G).map((g) => g.minFont ?? 999));
  totals.issues = Object.values(G).reduce((s, g) => s + (g.issues || []).length, 0);
  const nonzero = Object.fromEntries(Object.entries(G).map(([id, g]) => [id, Object.fromEntries(keys.filter((k) => g[k]).map((k) => [k, g[k]]).concat(g.issues.length ? [['issues', g.issues]] : []))]).filter(([, v]) => Object.keys(v).length));
  const summary = { pageErrors: p.errors, errors: info.errors, stages: info.stages, lodCounts: info.lodCounts, facts: info.facts, checks, totals, nonzero };
  fs.writeFileSync(path.join(here, 'stage2-gates.json'), JSON.stringify({ ...summary, gates: G }, null, 1));
  console.log(JSON.stringify(summary, null, 1));
  const names = { s1: 'w4a-s2-1-tissue-hero.png', s2: 'w4a-s2-2-tissue-states-lod.png', s3: 'w4a-s2-3-toggle.png', s4: 'w4a-s2-4-phase.png' };
  for (const g of Object.keys(names)) {
    const h = await p.eval(`(async () => { document.body.dataset.show = '${g}'; window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return document.getElementById('${g}').getBoundingClientRect().height; })()`);
    const buf = trimPng(await p.png(), Math.min(H, Math.ceil(h) + 40));
    const file = path.join(here, names[g]);
    fs.writeFileSync(file, buf);
    console.log('wrote', path.relative(root, file), buf.length, 'sectionH', Math.round(h));
  }
  await p.close();
});
