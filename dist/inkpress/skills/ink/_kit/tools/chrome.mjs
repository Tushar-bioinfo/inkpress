import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cp from 'node:child_process';
import { pathToFileURL } from 'node:url';

const DEFAULT_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const CHROME_CANDIDATES = [
  DEFAULT_CHROME,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
];

export function resolveChrome() {
  const envChrome = (process.env.INKPRESS_CHROME && process.env.INKPRESS_CHROME.trim())
    || (process.env.CHROME_PATH && process.env.CHROME_PATH.trim());
  if (envChrome) return envChrome;
  for (const cand of CHROME_CANDIDATES) {
    if (fs.existsSync(cand)) return cand;
  }
  return DEFAULT_CHROME;
}

export function chromeSandboxArgs() {
  if (process.platform !== 'linux') return [];
  const args = ['--disable-dev-shm-usage'];
  if (process.env.CHROME_NO_SANDBOX === '0') return args;
  let needNoSandbox = process.env.CHROME_NO_SANDBOX === '1' || (typeof process.getuid === 'function' && process.getuid() === 0);
  if (!needNoSandbox) {
    try {
      needNoSandbox = fs.readFileSync('/proc/sys/kernel/apparmor_restrict_unprivileged_userns', 'utf8').trim() === '1';
    } catch {}
  }
  if (needNoSandbox) args.push('--no-sandbox');
  return args;
}

const LINUX_SUN_PATH_MAX = 108; // sizeof(sockaddr_un.sun_path) including NUL terminator
// Worst-case suffix Chrome or inkpress appends inside TMPDIR:
// '/com.google.Chrome.XXXXXX/SingletonSocket' (41 bytes) / '/inkpress-render-XXXXXX/SingletonSocket' (39 bytes)
const CHROME_SOCKET_SUFFIX_BYTES = 48;

function exceedsLinuxSocketLimit(dir) {
  return Buffer.byteLength(dir, 'utf8') + CHROME_SOCKET_SUFFIX_BYTES + 1 > LINUX_SUN_PATH_MAX;
}

function resolveEnvTmpdir(baseEnv = process.env) {
  return baseEnv.TMPDIR || baseEnv.TMP || baseEnv.TEMP || os.tmpdir();
}

export function chromeTmpRoot(baseEnv = process.env) {
  const base = resolveEnvTmpdir(baseEnv);
  if (process.platform === 'linux' && exceedsLinuxSocketLimit(base) && fs.existsSync('/tmp')) {
    return '/tmp';
  }
  return base;
}

export function chromeSpawnEnv(baseEnv = process.env) {
  if (process.platform !== 'linux' || !fs.existsSync('/tmp')) return baseEnv;
  const base = resolveEnvTmpdir(baseEnv);
  const needTmpdir = exceedsLinuxSocketLimit(base);
  const needTmp = Boolean(baseEnv.TMP && exceedsLinuxSocketLimit(baseEnv.TMP));
  const needTemp = Boolean(baseEnv.TEMP && exceedsLinuxSocketLimit(baseEnv.TEMP));
  if (!needTmpdir && !needTmp && !needTemp) return baseEnv;
  const out = { ...baseEnv };
  if (needTmpdir) out.TMPDIR = '/tmp';
  if (needTmp) out.TMP = '/tmp';
  if (needTemp) out.TEMP = '/tmp';
  return out;
}

const READY_TIMEOUT_MS = 60_000;
const STARTUP_TIMEOUT_MS = 30_000;

function formatConsoleArg(arg) {
  if (!arg) return '';
  if (arg.value !== undefined) return String(arg.value);
  if (arg.description) return String(arg.description);
  return String(arg.type || '');
}

function formatException(details) {
  if (!details) return 'Unknown page exception';
  const ex = details.exception;
  if (ex && ex.description) return String(ex.description);
  if (details.text) {
    return ex && ex.value !== undefined ? `${details.text}: ${ex.value}` : String(details.text);
  }
  return JSON.stringify(details);
}

function resolvePageUrl(url) {
  if (url instanceof URL) return url.toString();
  const s = String(url);
  if (/^(?:file|https?|about|data):/i.test(s)) return s;
  return pathToFileURL(path.resolve(s)).toString();
}

async function launchChrome() {
  const chromePath = resolveChrome();
  const tmpDir = fs.mkdtempSync(path.join(chromeTmpRoot(), 'inkpress-chrome-'));
  const proc = cp.spawn(chromePath, [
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
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'], env: chromeSpawnEnv() });
  proc.stdout.resume();

  let ws = null;
  let closed = false;
  const pending = new Map();
  const sessionListeners = new Map();
  let nextId = 1;

  const cleanup = async () => {
    if (closed) return;
    closed = true;
    for (const { rej } of pending.values()) {
      rej(new Error('Chrome connection closed'));
    }
    pending.clear();
    sessionListeners.clear();
    try { ws?.close(); } catch {}
    if (proc.exitCode === null && !proc.killed) {
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          try { proc.kill('SIGKILL'); } catch {}
          resolve();
        }, 400);
        proc.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
        try { proc.kill('SIGTERM'); } catch {
          clearTimeout(timer);
          resolve();
        }
      });
    }
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
  };

  try {
    const browserWsUrl = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Chrome startup timeout')), STARTUP_TIMEOUT_MS);
      let stderrBuf = '';
      const onData = (chunk) => {
        stderrBuf += chunk.toString();
        const m = stderrBuf.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[^\s]+)/);
        if (m) {
          clearTimeout(timer);
          proc.stderr.off('data', onData);
          resolve(m[1]);
        }
      };
      proc.stderr.on('data', onData);
      proc.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      proc.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Chrome exited (${code}): ${stderrBuf}`));
      });
    });

    ws = new WebSocket(browserWsUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error('CDP WebSocket connection failed'));
    });

    ws.onmessage = (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
        return;
      }
      if (msg.method && msg.sessionId) {
        const handler = sessionListeners.get(msg.sessionId);
        if (handler) handler(msg.method, msg.params);
      }
    };

    ws.onclose = () => {
      for (const { rej } of pending.values()) {
        rej(new Error('CDP WebSocket closed unexpectedly'));
      }
      pending.clear();
    };

    const send = (method, params = {}, sessionId = undefined) => new Promise((res, rej) => {
      if (closed || !ws || ws.readyState !== WebSocket.OPEN) {
        rej(new Error('CDP WebSocket is not open'));
        return;
      }
      const id = nextId++;
      pending.set(id, { res, rej });
      const payload = sessionId ? { id, sessionId, method, params } : { id, method, params };
      ws.send(JSON.stringify(payload));
    });

    return { send, sessionListeners, cleanup };
  } catch (err) {
    await cleanup();
    throw err;
  }
}

/**
 * Run a callback with a single headless system Chrome instance across one or more pages.
 * Retries once on Chrome startup failure and always closes Chrome and removes its temp profile.
 * @template T
 * @param {(browser: {page: (url: string|URL, opts?: {width?: number, height?: number}) => Promise<object>}) => Promise<T>} fn
 * @returns {Promise<T>}
 */
export async function withBrowser(fn) {
  let conn;
  try {
    conn = await launchChrome();
  } catch (firstErr) {
    try {
      conn = await launchChrome();
    } catch (secondErr) {
      throw new Error(`Chrome failed to start after retry: ${secondErr.message || secondErr} (first: ${firstErr.message || firstErr})`);
    }
  }

  const openPages = new Set();

  const browser = {
    async page(url, { width = 1920, height = 1080 } = {}) {
      const targetUrl = resolvePageUrl(url);
      const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
      let sessionId;
      let pageClosed = false;
      const errors = [];

      const closePage = async () => {
        if (pageClosed) return;
        pageClosed = true;
        openPages.delete(closePage);
        if (sessionId) conn.sessionListeners.delete(sessionId);
        try {
          await conn.send('Target.closeTarget', { targetId });
        } catch {}
      };
      openPages.add(closePage);

      try {
        const attached = await conn.send('Target.attachToTarget', { targetId, flatten: true });
        sessionId = attached.sessionId;

        conn.sessionListeners.set(sessionId, (method, params) => {
          if (method === 'Runtime.consoleAPICalled' && params?.type === 'error') {
            const text = (params.args || []).map(formatConsoleArg).filter(Boolean).join(' ');
            errors.push(text || 'console.error');
          } else if (method === 'Runtime.exceptionThrown') {
            errors.push(formatException(params?.exceptionDetails));
          }
        });

        const sendSession = (method, params = {}) => conn.send(method, params, sessionId);

        const evalExpr = async (expr) => {
          const out = await sendSession('Runtime.evaluate', {
            expression: String(expr),
            awaitPromise: true,
            returnByValue: true,
          });
          if (out.exceptionDetails) {
            throw new Error(`Page JS error: ${formatException(out.exceptionDetails)}`);
          }
          return out.result?.value;
        };

        await sendSession('Page.enable');
        await sendSession('Runtime.enable');
        await sendSession('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: false,
        });

        const nav = await sendSession('Page.navigate', { url: targetUrl });
        if (nav?.errorText) {
          throw new Error(`Navigation error (${nav.errorText}) for ${targetUrl}`);
        }

        const deadline = Date.now() + READY_TIMEOUT_MS;
        let seen = false;
        while (Date.now() < deadline) {
          try {
            if (await evalExpr('Boolean(window.__ink && window.__ink.ready)')) {
              seen = true;
              break;
            }
          } catch {}
          await new Promise((r) => setTimeout(r, 100));
        }
        if (!seen) {
          const errNote = errors.length ? `: ${errors.join('; ').slice(0, 400)}` : '';
          throw new Error(`Page never exposed window.__ink within 60 s (${targetUrl})${errNote}`);
        }

        const remaining = Math.max(100, deadline - Date.now());
        const readyOk = await evalExpr(
          `Promise.race([window.__ink.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), ${remaining}))])`,
        );
        if (!readyOk) {
          throw new Error(`window.__ink.ready timed out (${targetUrl})`);
        }
        await evalExpr('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');

        const pauseIfPlaying = 'if (window.Ink && Ink._activeCtrl && typeof Ink._activeCtrl.pause === "function") Ink._activeCtrl.pause();';

        const pageObj = {
          errors,
          eval: evalExpr,
          async seek(t) {
            await evalExpr(
              `(() => { ${pauseIfPlaying} window.__ink.seek(${Number(t)}); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))); })()`,
            );
          },
          async probe(t) {
            const arg = t === undefined ? '' : String(Number(t));
            return evalExpr(`(() => { ${pauseIfPlaying} return Ink.probe(${arg}); })()`);
          },
          async meta() {
            return evalExpr('(window.__ink && window.__ink.meta) ?? null');
          },
          async png() {
            await evalExpr('new Promise((r) => requestAnimationFrame(() => r(true)))');
            const shot = await sendSession('Page.captureScreenshot', { format: 'png' });
            return Buffer.from(shot.data, 'base64');
          },
          close: closePage,
        };

        return pageObj;
      } catch (err) {
        await closePage();
        throw err;
      }
    },
  };

  try {
    return await fn(browser);
  } finally {
    for (const closeFn of Array.from(openPages)) {
      await closeFn();
    }
    await conn.cleanup();
  }
}
