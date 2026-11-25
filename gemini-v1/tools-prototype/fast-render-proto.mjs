#!/usr/bin/env node
/**
 * Parallel multi-tab CDP renderer prototype:
 *  - 4 tabs in 1 Chrome instance
 *  - 1 requestAnimationFrame settle instead of 3
 *  - Frame-hash deduplication for static/hold frames
 *  - Direct lesson.html / fig.html load instead of writing a 1.4 MB temp bundle
 */
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { resolveChrome, chromeSandboxArgs } = await import(pathToFileURL(path.join(ROOT, 'tools', 'chrome.mjs')).href);

function sampleChromeRssKb() {
  if (process.platform !== 'linux') return 0;
  try {
    let sum = 0;
    for (const p of fs.readdirSync('/proc')) {
      if (!/^\d+$/.test(p)) continue;
      try {
        const st = fs.readFileSync(`/proc/${p}/status`, 'utf8');
        const nm = st.match(/^Name:\s+(\S+)/m);
        if (!nm || !/chrome|chromium/i.test(nm[1])) continue;
        const rm = st.match(/^VmRSS:\s+(\d+)\s+kB/m);
        if (rm) sum += Number(rm[1]) || 0;
      } catch {}
    }
    return sum;
  } catch {
    return 0;
  }
}

async function launchFastChrome() {
  const chromePath = resolveChrome();
  const baseTmp = (process.platform === 'linux' && (process.env.TMPDIR || os.tmpdir()).length > 50 && fs.existsSync('/tmp'))
    ? '/tmp'
    : (process.env.TMPDIR || os.tmpdir());
  const tmpDir = fs.mkdtempSync(path.join(baseTmp, 'ink-fast-chrome-'));
  const proc = cp.spawn(chromePath, [
    '--headless=new',
    ...chromeSandboxArgs(),
    `--user-data-dir=${tmpDir}`,
    '--window-size=1920,1080',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--mute-audio',
    '--allow-file-access-from-files',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--run-all-compositor-stages-before-draw',
    '--remote-debugging-port=0',
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, TMPDIR: baseTmp } });
  proc.stdout.resume();

  const browserWsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome startup timeout')), 30_000);
    let stderrBuf = '';
    proc.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString();
      const m = stderrBuf.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[^\s]+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    proc.once('error', (e) => { clearTimeout(timer); reject(e); });
    proc.once('exit', (c) => { clearTimeout(timer); reject(new Error(`Chrome exited (${c}): ${stderrBuf}`)); });
  });

  const ws = new WebSocket(browserWsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('CDP WS failed')); });

  const pending = new Map();
  let nextId = 1;
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej, timer } = pending.get(msg.id);
      clearTimeout(timer);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
      else res(msg.result);
    }
  };
  ws.onclose = () => {
    for (const [id, { rej, timer }] of pending) {
      clearTimeout(timer);
      rej(new Error(`CDP socket closed waiting for id=${id}`));
    }
    pending.clear();
  };

  const send = (method, params = {}, sessionId = undefined, timeoutMs = 30_000) => new Promise((res, rej) => {
    const id = nextId++;
    const timer = setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        rej(new Error(`CDP timeout after ${timeoutMs}ms on ${method}`));
      }
    }, timeoutMs);
    pending.set(id, { res, rej, timer });
    ws.send(JSON.stringify(sessionId ? { id, sessionId, method, params } : { id, method, params }));
  });

  const openTab = async (urlStr, { width = 1920, height = 1080, newWindow = true } = {}) => {
    let targetId;
    try {
      ({ targetId } = await send('Target.createTarget', { url: 'about:blank', width, height, newWindow }));
    } catch {
      ({ targetId } = await send('Target.createTarget', { url: 'about:blank' }));
    }
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const sSend = (m, p = {}, timeoutMs = 30_000) => send(m, p, sessionId, timeoutMs);
    const evalExpr = async (expression, timeoutMs = 30_000) => {
      const out = await sSend('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, timeoutMs);
      if (out.exceptionDetails) throw new Error(JSON.stringify(out.exceptionDetails));
      return out.result?.value;
    };
    await sSend('Page.enable');
    await sSend('Runtime.enable');
    await sSend('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await sSend('Page.navigate', { url: urlStr });
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      if (await evalExpr('Boolean(window.__ink && window.__ink.ready)')) break;
      await new Promise((r) => setTimeout(r, 40));
    }
    await evalExpr('window.__ink.ready');
    await evalExpr('new Promise(r => requestAnimationFrame(() => r(true)))');
    return {
      evalExpr,
      async seekAndHash(t, isLesson) {
        return evalExpr(`(function () {
          if (window.Ink && Ink._activeCtrl && typeof Ink._activeCtrl.pause === 'function') Ink._activeCtrl.pause();
          ${isLesson
            ? `if (window.__lesson && window.__lesson.show) window.__lesson.show(${t}); else window.__ink.seek(${t});`
            : `window.__ink.seek(${t});`
          }
          return new Promise(function (r) {
            requestAnimationFrame(function () {
              var panes = Array.from(document.querySelectorAll('.ink-layer-pane'));
              var paneSig = panes.map(function (p) {
                var fg = p.querySelector('.ink-fg');
                var math = p.querySelector('.ink-layer-math');
                return [
                  p.style.display || '',
                  p.style.opacity || '',
                  p.style.transform || '',
                  p.style.clipPath || '',
                  fg ? fg.innerHTML : '',
                  math ? math.innerHTML : '',
                ].join('~');
              }).join('||');
              var content = document.querySelector('.ink-layer-content');
              var orn = document.querySelector('.ink-layer-orn');
              var sig = paneSig
                + '|' + (content ? content.style.clipPath || '' : '')
                + '|' + (orn ? orn.innerHTML : '');
              var h = 2166136261 >>> 0;
              for (var i = 0; i < sig.length; i++) {
                h ^= sig.charCodeAt(i);
                h = Math.imul(h, 16777619) >>> 0;
              }
              r(h.toString(16) + ':' + sig.length);
            });
          });
        })()`);
      },
      async capturePng() {
        const shot = await sSend('Page.captureScreenshot', { format: 'png' });
        return Buffer.from(shot.data, 'base64');
      },
      async close() {
        try { await send('Target.closeTarget', { targetId }); } catch {}
      },
    };
  };

  const cleanup = async () => {
    try { ws.close(); } catch {}
    try { proc.kill('SIGTERM'); } catch {}
    await new Promise((r) => setTimeout(r, 150));
    try { proc.kill('SIGKILL'); } catch {}
    fs.rmSync(tmpDir, { recursive: true, force: true });
  };

  return { openTab, cleanup };
}

export async function renderFramesFast({ urlStr, isLesson = false, totalFrames = 150, fps = 30, numTabs = 4, dedup = true }) {
  const t0 = performance.now();
  const chrome = await launchFastChrome();
  let peakChromeRssKb = 0;
  const poll = setInterval(() => {
    const r = sampleChromeRssKb();
    if (r > peakChromeRssKb) peakChromeRssKb = r;
  }, 200);

  const frames = new Array(totalFrames);
  const frameHashes = new Array(totalFrames);
  let capturedCount = 0, dedupedCount = 0;

  try {
    const tabs = await Promise.all(Array.from({ length: numTabs }, () => chrome.openTab(urlStr)));
    const tCap0 = performance.now();
    const chunk = Math.ceil(totalFrames / numTabs);
    await Promise.all(tabs.map(async (tab, ti) => {
      const start = ti * chunk;
      const end = Math.min(totalFrames, start + chunk);
      let prevHash = null, prevPng = null;
      for (let f = start; f < end; f++) {
        const hash = await tab.seekAndHash(f / fps, isLesson);
        frameHashes[f] = hash;
        if (dedup && prevHash === hash && prevPng) {
          frames[f] = prevPng;
          dedupedCount += 1;
        } else {
          prevPng = await tab.capturePng();
          prevHash = hash;
          frames[f] = prevPng;
          capturedCount += 1;
        }
      }
      await tab.close();
    }));

    const captureLoopMs = performance.now() - tCap0;
    return {
      totalFrames, numTabs, capturedCount, dedupedCount,
      totalMs: Number((performance.now() - t0).toFixed(1)),
      captureLoopMs: Number(captureLoopMs.toFixed(1)),
      msPerFrame: Number((captureLoopMs / totalFrames).toFixed(2)),
      effectiveFps: Number((totalFrames / (captureLoopMs / 1000)).toFixed(2)),
      peakChromeRssMb: Number((peakChromeRssKb / 1024).toFixed(2)),
      frames, frameHashes,
    };
  } finally {
    clearInterval(poll);
    await chrome.cleanup();
  }
}
