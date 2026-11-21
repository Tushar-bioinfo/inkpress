#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cp from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveChrome, chromeSandboxArgs, chromeTmpRoot, chromeSpawnEnv } from './chrome.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = resolveChrome();

function parseArgs(argv) {
  const pos = [];
  let fps = 30;
  let out = '';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--fps' && argv[i + 1]) {
      fps = Math.max(1, Number(argv[++i]) || 30);
    } else if (argv[i] === '--out' && argv[i + 1]) {
      out = argv[++i];
    } else {
      pos.push(argv[i]);
    }
  }
  if (pos.length < 1) {
    console.error('Usage: tools/render.mjs <scene> [look] [pal] [--fps 30] [--out <path>]');
    process.exit(1);
  }
  const scene = pos[0];
  const look = pos[1] || 'plate';
  const pal = pos[2] || '';
  const outPath = out || path.join(ROOT, 'out', `${scene}_${look}_${pal || 'default'}.mp4`);
  return { scene, look, pal, fps, outPath };
}

async function openPage(urlStr) {
  const tmpDir = fs.mkdtempSync(path.join(chromeTmpRoot(), 'inkpress-render-'));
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
    urlStr,
  ], { stdio: ['ignore', 'pipe', 'pipe'], env: chromeSpawnEnv() });
  proc.stdout.resume();

  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome startup timeout')), 15000);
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

  for (let i = 0; i < 120; i++) {
    if (await evaluate('Boolean(window.__ink && window.__ink.ready)')) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  await evaluate('window.__ink.ready');

  async function renderFrame(t) {
    await evaluate(`(async () => {
      window.__ink.seek(${t});
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    })()`);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    return Buffer.from(shot.data, 'base64');
  }

  async function close() {
    try { ws.close(); } catch {}
    try { proc.kill('SIGTERM'); } catch {}
    await new Promise((r) => setTimeout(r, 100));
    try { proc.kill('SIGKILL'); } catch {}
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
  }

  return { evaluate, renderFrame, errors, close };
}

async function main() {
  const { scene, look, pal, fps, outPath } = parseArgs(process.argv.slice(2));
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const u = pathToFileURL(path.join(ROOT, 'scene.html'));
  u.searchParams.set('scene', scene);
  u.searchParams.set('look', look);
  if (pal) u.searchParams.set('pal', pal);
  u.searchParams.set('ui', '0');
  u.searchParams.set('t', '0');

  const page = await openPage(u.toString());
  try {
    const dur = await page.evaluate('window.__ink.dur');
    const totalFrames = Math.max(1, Math.round(dur * fps));

    const ff = cp.spawn('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'image2pipe', '-vcodec', 'png', '-r', String(fps),
      '-i', 'pipe:0',
      '-c:v', 'libx264',
      '-profile:v', 'high',
      '-crf', '18',
      '-preset', 'fast',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      outPath,
    ], { stdio: ['pipe', 'ignore', 'pipe'] });

    let ffErr = '';
    ff.stderr.on('data', (d) => { ffErr += d.toString(); });
    const ffDone = new Promise((res, rej) => {
      ff.once('exit', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exited ${code}: ${ffErr}`))));
    });

    for (let f = 0; f < totalFrames; f++) {
      const png = await page.renderFrame(f / fps);
      if (!ff.stdin.write(png)) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
      if ((f + 1) % 60 === 0 || f === totalFrames - 1) {
        console.log(`frame ${f + 1}/${totalFrames}`);
      }
    }
    if (page.errors.length > 0) {
      throw new Error(`Console/page errors: ${page.errors.join('; ')}`);
    }
    ff.stdin.end();
    await ffDone;
    console.log(`Rendered ${outPath}`);
  } finally {
    await page.close();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
