#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <scene> [look] [pal] [out.png] [--t <sec>] [--n <frames>] [--page <file.html>]" >&2
  exit 1
fi

SCENE="$1"
shift

POSITIONAL=()
TIME_T=""
FRAMES_N="6"
PAGE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --t)
      TIME_T="$2"
      shift 2
      ;;
    --n)
      FRAMES_N="$2"
      shift 2
      ;;
    --page)
      PAGE="$2"
      shift 2
      ;;
    *)
      POSITIONAL+=("$1")
      shift
      ;;
  esac
done

LOOK="${POSITIONAL[0]:-plate}"
PAL="${POSITIONAL[1]:-}"
OUT="${POSITIONAL[2]:-}"

if [[ -z "$OUT" ]]; then
  mkdir -p "$ROOT/out/strips"
  OUT="$ROOT/out/strips/${SCENE}_${LOOK}_${PAL:-default}.png"
else
  mkdir -p "$(dirname "$OUT")"
fi

node - "$ROOT" "$SCENE" "$LOOK" "$PAL" "$OUT" "$TIME_T" "$FRAMES_N" "$PAGE" <<'NODE'
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { pathToFileURL } = require('node:url');

const [root, scene, look, pal, outPath, timeT, framesN, page] = process.argv.slice(2);

async function main() {
  const { resolveChrome, chromeSandboxArgs, chromeTmpRoot, chromeSpawnEnv } = await import(pathToFileURL(path.join(root, 'tools', 'chrome.mjs')).href);
  const CHROME = resolveChrome();
  // --page <file.html>: any page that sets window.__ink (e.g. parts.html, the catalogue).
  const targetFile = page ? page : (timeT !== '' ? 'scene.html' : 'strip.html');
  const u = pathToFileURL(path.join(root, targetFile));
  u.searchParams.set('scene', scene);
  u.searchParams.set('look', look);
  if (pal) u.searchParams.set('pal', pal);
  if (timeT !== '') {
    u.searchParams.set('t', timeT);
    u.searchParams.set('ui', '0');
  } else {
    u.searchParams.set('n', framesN);
  }

  const tmpDir = fs.mkdtempSync(path.join(chromeTmpRoot(), 'inkpress-shot-'));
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

    for (let i = 0; i < 300; i++) {
      try {
        if (await evaluate('Boolean(window.__ink && window.__ink.ready)')) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    await evaluate('window.__ink.ready');
    await evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');

    if (errors.length > 0) {
      throw new Error(`Console/page errors: ${errors.join('; ')}`);
    }

    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const buf = Buffer.from(shot.data, 'base64');
    fs.writeFileSync(outPath, buf);
    try { ws.close(); } catch {}
    console.log(`Saved ${outPath} (${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)})`);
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
