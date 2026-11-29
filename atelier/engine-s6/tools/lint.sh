#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <scene> [look] [pal]" >&2
  exit 1
fi

SCENE="$1"
LOOK="${2:-plate}"
PAL="${3:-}"

node - "$ROOT" "$SCENE" "$LOOK" "$PAL" <<'NODE'
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { pathToFileURL } = require('node:url');

const [root, scene, look, pal] = process.argv.slice(2);

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

// S.data('#rrggbb') is the one legal raw colour (the colour is the data): counted apart.
const DATA_CALL = /\b(?:S|Ink)\.data\(\s*['"]#[0-9a-fA-F]{6}['"]\s*\)/g;

function countDataColours(scenePath) {
  const clean = stripComments(fs.readFileSync(scenePath, 'utf8'));
  return (clean.match(DATA_CALL) || []).length;
}

function countRawColours(scenePath) {
  const src = fs.readFileSync(scenePath, 'utf8');
  const clean = stripComments(src).replace(DATA_CALL, '');
  const hexMatches = clean.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  const fnMatches = clean.match(/\b(?:rgb|rgba|hsl|hsla)\s*\(/gi) || [];
  return hexMatches.length + fnMatches.length;
}

async function main() {
  // Chrome under load sometimes stalls at page start: one retry on any exception.
  try {
    await runOnce();
  } catch (err) {
    console.error(`lint: first attempt failed (${err.message || err}); retrying once`);
    await runOnce();
  }
}

async function runOnce() {
  const scenePath = path.join(root, 'scenes', `${scene}.js`);
  if (!fs.existsSync(scenePath)) {
    throw new Error(`Scene not found: ${scenePath}`);
  }
  const rawColour = countRawColours(scenePath);
  const dataColours = countDataColours(scenePath);

  const u = pathToFileURL(path.join(root, 'scene.html'));
  u.searchParams.set('scene', scene);
  u.searchParams.set('look', look);
  if (pal) u.searchParams.set('pal', pal);
  u.searchParams.set('ui', '0');
  u.searchParams.set('t', '0');

  const { resolveChrome, chromeSandboxArgs, chromeTmpRoot, chromeSpawnEnv } = await import(pathToFileURL(path.join(root, 'tools', 'chrome.mjs')).href);
  const tmpDir = fs.mkdtempSync(path.join(chromeTmpRoot(), 'inkpress-lint-'));
  const CHROME = resolveChrome();
  const proc = cp.spawn(CHROME, [
    '--headless=new',
    ...chromeSandboxArgs(),
    `--user-data-dir=${tmpDir}`,
    '--window-size=1920,1080',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--mute-audio',
    '--allow-file-access-from-files',
    '--run-all-compositor-stages-before-draw',
    '--remote-debugging-port=0',
    u.toString(),
  ], { stdio: ['ignore', 'pipe', 'pipe'], env: chromeSpawnEnv() });
  proc.stdout.resume();

  try {
    const port = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Chrome startup timeout')), 30000);
      let buf = '';
      proc.stderr.on('data', (d) => {
        buf += d.toString();
        const m = buf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
        if (m) {
          clearTimeout(timer);
          resolve(Number(m[1]));
        }
      });
      proc.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Chrome exited (${code}): ${buf}`));
      });
    });

    let pageTarget = null;
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`);
        const list = await res.json();
        pageTarget = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (pageTarget) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 80));
    }
    if (!pageTarget) throw new Error('No page target in Chrome');

    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    let nextId = 1;
    const pending = new Map();
    const errors = [];

    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error('CDP WebSocket error'));
    });

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        errors.push(JSON.stringify(msg.params.args));
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(JSON.stringify(msg.params));
      }
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
      }
    };

    const send = (method, params = {}) => new Promise((res, rej) => {
      const id = nextId++;
      pending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });

    const evaluate = async (expression) => {
      const out = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (out.exceptionDetails) {
        throw new Error(`Page JS error: ${JSON.stringify(out.exceptionDetails)}`);
      }
      return out.result?.value;
    };

    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
    });

    // Generous wait: up to 30 s for the page to expose __ink, then up to 60 s for ready.
    let seen = false;
    for (let i = 0; i < 300; i++) {
      try {
        if (await evaluate('Boolean(window.__ink && window.__ink.ready)')) { seen = true; break; }
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!seen) throw new Error(`page never exposed window.__ink${errors.length ? ': ' + errors.join('; ').slice(0, 400) : ''}`);
    const ok = await evaluate('Promise.race([window.__ink.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 60000))])');
    if (!ok) throw new Error('window.__ink.ready timed out');

    const data = await evaluate(`(() => {
      const dur = window.__ink.dur;
      const samples = [];
      for (let t = 0; t <= dur + 1e-6; t += 0.5) {
        const tt = Math.min(dur, Math.round(t * 100) / 100);
        samples.push(Ink.probe(tt));
      }
      // What was really drawn: a parked or unknown look/palette falls back to plate / rose.
      const lk = Ink.look(${JSON.stringify(look)});
      const pl = Ink.palette(${JSON.stringify(pal)} || lk.defaultPalettes[0]);
      return { dur, lookUsed: lk.id, palUsed: pl.id, samples };
    })()`);

    try { ws.close(); } catch {}

    const samples = data.samples;
    let minFont = Infinity;
    let maxWords = 0;
    let textOverlap = 0;
    let outOfSafe = 0;
    let peakArea = -1;
    let peakSample = null;

    for (const s of samples) {
      if (s.minFont != null && s.minFont < minFont) minFont = s.minFont;
      if (s.words > maxWords) maxWords = s.words;
      textOverlap += s.textOverlap;
      outOfSafe += s.outOfSafe;
      if (s.inkBox) {
        const area = s.inkBox.w * s.inkBox.h;
        if (area > peakArea) {
          peakArea = area;
          peakSample = s;
        }
      }
    }
    if (minFont === Infinity) minFont = 0;

    let heroCentre = { cx: 0, cy: 0, width: 0, t: 0, pass: false };
    if (peakSample && peakSample.inkBox) {
      const b = peakSample.inkBox;
      const cx = (b.x + b.w * 0.5) / 1920;
      const cy = (b.y + b.h * 0.5) / 1080;
      const width = b.w / 1920;
      heroCentre = {
        cx: Number(cx.toFixed(3)),
        cy: Number(cy.toFixed(3)),
        width: Number(width.toFixed(3)),
        t: peakSample.t,
        pass: cx >= 0.40 && cx <= 0.60 && cy >= 0.36 && cy <= 0.64 && width >= 0.50,
      };
    }

    const cutoff = Math.max(0.5, data.dur - 1.5);
    let motionSteps = 0;
    let changedSteps = 0;
    for (let i = 1; i < samples.length; i++) {
      if (samples[i].t > cutoff + 1e-6) break;
      motionSteps += 1;
      if (samples[i].hash !== samples[i - 1].hash) changedSteps += 1;
    }
    const motion = motionSteps > 0 ? Number((changedSteps / motionSteps).toFixed(3)) : 0;

    const pass = (
      minFont >= 34 &&
      maxWords <= 12 &&
      textOverlap === 0 &&
      outOfSafe === 0 &&
      heroCentre.pass &&
      motion >= 0.70 &&
      rawColour === 0 &&
      errors.length === 0
    );

    const report = {
      scene,
      look: data.lookUsed,
      pal: data.palUsed,
      minFont,
      maxWords,
      textOverlap,
      outOfSafe,
      heroCentre,
      motion,
      rawColour,
      dataColours,
      consoleErrors: errors.length,
      pass,
    };

    console.log(JSON.stringify(report, null, 2));
    if (!pass) process.exitCode = 1;
  } finally {
    try { proc.kill('SIGTERM'); } catch {}
    await new Promise((r) => setTimeout(r, 100));
    try { proc.kill('SIGKILL'); } catch {}
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
NODE
