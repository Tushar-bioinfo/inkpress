import cp from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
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
const DEFAULT_CDP_TIMEOUT_MS = 30_000;
const DEFAULT_LOCK_TIMEOUT_MS = 120_000;
const WS_OPEN = typeof WebSocket !== 'undefined' && WebSocket.OPEN != null ? WebSocket.OPEN : 1;

export function resolveCdpTimeoutMs(opts = {}, env = process.env) {
  const optVal = opts && opts.cdpTimeoutMs != null ? Number(opts.cdpTimeoutMs) : NaN;
  if (Number.isFinite(optVal) && optVal > 0) return optVal;
  const envVal = env && env.INKPRESS_CDP_TIMEOUT_MS ? Number(env.INKPRESS_CDP_TIMEOUT_MS) : NaN;
  if (Number.isFinite(envVal) && envVal > 0) return envVal;
  return DEFAULT_CDP_TIMEOUT_MS;
}

function readLinuxSwapTotalBytes() {
  try {
    const meminfo = fs.readFileSync('/proc/meminfo', 'utf8');
    const m = /^SwapTotal:\s*(\d+)\s*kB/m.exec(meminfo);
    return m ? Number(m[1]) * 1024 : 0;
  } catch {
    return 0;
  }
}

export function defaultMaxBrowsers({
  platform = process.platform,
  totalMemBytes = os.totalmem(),
  swapTotalBytes = (platform === 'linux' ? readLinuxSwapTotalBytes() : 1),
  env = process.env,
} = {}) {
  const envRaw = env && env.INKPRESS_MAX_BROWSERS != null ? Number(env.INKPRESS_MAX_BROWSERS) : NaN;
  if (Number.isFinite(envRaw) && envRaw >= 1) return Math.floor(envRaw);
  if (platform === 'linux' && (totalMemBytes < 16 * 1024 * 1024 * 1024 || swapTotalBytes === 0)) {
    return 1;
  }
  return 2;
}

function defaultLockDir(env = process.env) {
  if (env && env.INKPRESS_CHROME_LOCK_DIR && env.INKPRESS_CHROME_LOCK_DIR.trim()) {
    return env.INKPRESS_CHROME_LOCK_DIR.trim();
  }
  if (process.platform === 'linux' && fs.existsSync('/tmp')) {
    return '/tmp/inkpress-chrome-locks';
  }
  return path.join(chromeTmpRoot(env), 'inkpress-chrome-locks');
}

function linuxLockSocketAddr(dir, slot) {
  const digest = crypto.createHash('sha256').update(path.resolve(dir)).digest('hex').slice(0, 24);
  return `\0inkpress-chrome-${digest}-slot-${slot}`;
}

function tryAcquireLinuxAbstractSocket(sockAddr) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    let settled = false;
    const onError = (err) => {
      if (settled) return;
      settled = true;
      if (err && err.code === 'EADDRINUSE') {
        resolve({ ok: false, server: null });
        return;
      }
      reject(err);
    };
    server.once('error', onError);
    server.listen(sockAddr, () => {
      if (settled) {
        try { server.close(); } catch {}
        return;
      }
      settled = true;
      server.removeListener('error', onError);
      server.unref();
      resolve({ ok: true, server });
    });
  });
}

function tryAcquireFlockChild(lockPath) {
  const py = [
    'import fcntl, os, sys',
    'fd = os.open(sys.argv[1], os.O_CREAT | os.O_RDWR, 0o666)',
    'try:',
    '    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)',
    'except OSError:',
    '    sys.exit(2)',
    'sys.stdout.write("OK\\n")',
    'sys.stdout.flush()',
    'try:',
    '    sys.stdin.read()',
    'except Exception:',
    '    pass',
  ].join('\n');
  return new Promise((resolve, reject) => {
    const proc = cp.spawn('python3', ['-c', py, lockPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let out = '';
    let errOut = '';
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      fn(val);
    };
    proc.stdout.on('data', (chunk) => {
      out += chunk.toString();
      if (out.includes('OK\n')) {
        proc.stdout.destroy();
        proc.stderr.destroy();
        proc.unref();
        proc.stdin?.unref?.();
        finish(resolve, {
          ok: true,
          release: async () => {
            await new Promise((res) => {
              if (proc.exitCode !== null || proc.signalCode !== null) {
                res();
                return;
              }
              const killer = setTimeout(() => {
                try { proc.kill('SIGKILL'); } catch {}
              }, 300);
              killer.unref?.();
              proc.once('exit', () => {
                clearTimeout(killer);
                res();
              });
              try { proc.stdin?.end(); } catch {}
              try { proc.kill('SIGTERM'); } catch {}
            });
          },
        });
      }
    });
    proc.stderr.on('data', (chunk) => { errOut += chunk.toString(); });
    proc.once('error', (err) => finish(reject, err));
    proc.once('exit', (code) => {
      if (settled) return;
      if (code === 2) finish(resolve, { ok: false, release: async () => {} });
      else finish(reject, new Error(`Flock lock helper failed (${code}): ${errOut.trim()}`));
    });
  });
}

export async function acquireBrowserLock({
  maxBrowsers,
  lockDir,
  lockTimeoutMs,
  pollMs = 50,
  env = process.env,
} = {}) {
  const max = Math.max(1, maxBrowsers != null ? Math.floor(Number(maxBrowsers)) || 1 : defaultMaxBrowsers({ env }));
  const dir = lockDir || defaultLockDir(env);
  const envTimeout = env && env.INKPRESS_LOCK_TIMEOUT_MS ? Number(env.INKPRESS_LOCK_TIMEOUT_MS) : NaN;
  const timeout = lockTimeoutMs != null && Number.isFinite(Number(lockTimeoutMs)) && Number(lockTimeoutMs) > 0
    ? Number(lockTimeoutMs)
    : (Number.isFinite(envTimeout) && envTimeout > 0 ? envTimeout : DEFAULT_LOCK_TIMEOUT_MS);

  const useLinuxSocket = process.platform === 'linux';
  if (!useLinuxSocket) fs.mkdirSync(dir, { recursive: true });
  const deadline = Date.now() + timeout;

  while (true) {
    for (let slot = 0; slot < max; slot++) {
      if (useLinuxSocket) {
        const sockAddr = linuxLockSocketAddr(dir, slot);
        const res = await tryAcquireLinuxAbstractSocket(sockAddr);
        if (res.ok) {
          let released = false;
          const release = async () => {
            if (released) return;
            released = true;
            await new Promise((done) => {
              try {
                res.server.close(() => done());
              } catch {
                done();
              }
            });
          };
          return { slot, lockPath: sockAddr, release };
        }
      } else {
        const lockPath = path.join(dir, `slot-${slot}.lock`);
        const res = await tryAcquireFlockChild(lockPath);
        if (res.ok) {
          let released = false;
          const release = async () => {
            if (released) return;
            released = true;
            await res.release();
          };
          return { slot, lockPath, release };
        }
      }
    }
    if (Date.now() >= deadline) {
      throw new Error(`Timed out waiting for Chrome browser lock slot (${max} max) in ${dir} after ${timeout} ms`);
    }
    await new Promise((r) => setTimeout(r, Math.max(5, pollMs)));
  }
}

export function createCdpSender(ws, { timeoutMs = DEFAULT_CDP_TIMEOUT_MS, onTimeout = null, onSessionDetached = null, sessionListeners = new Map() } = {}) {
  const pending = new Map();
  let closed = false;
  let nextId = 1;

  const closePending = (reason = 'Chrome connection closed') => {
    closed = true;
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.rej(new Error(reason));
    }
    pending.clear();
    sessionListeners.clear();
  };

  const closeSessionPending = (targetSessionId, reason = 'CDP session closed') => {
    if (!targetSessionId) return;
    for (const [id, entry] of pending.entries()) {
      if (entry.sessionId !== targetSessionId) continue;
      clearTimeout(entry.timer);
      pending.delete(id);
      entry.rej(new Error(reason));
    }
    sessionListeners.delete(targetSessionId);
  };

  ws.onmessage = (ev) => {
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (msg.id && pending.has(msg.id)) {
      const entry = pending.get(msg.id);
      clearTimeout(entry.timer);
      pending.delete(msg.id);
      if (msg.error) entry.rej(new Error(msg.error.message || JSON.stringify(msg.error)));
      else entry.res(msg.result);
      return;
    }
    if (msg.method === 'Target.detachedFromTarget' && msg.params?.sessionId) {
      const detachedId = msg.params.sessionId;
      const reason = 'CDP session closed (Target.detachedFromTarget)';
      closeSessionPending(detachedId, reason);
      if (onSessionDetached) {
        try { onSessionDetached(detachedId, reason, msg.params); } catch {}
      }
      return;
    }
    if (msg.method && msg.sessionId) {
      if (msg.method === 'Inspector.detached') {
        const why = msg.params?.reason ? `: ${msg.params.reason}` : '';
        const reason = `CDP session closed (Inspector.detached${why})`;
        closeSessionPending(msg.sessionId, reason);
        if (onSessionDetached) {
          try { onSessionDetached(msg.sessionId, reason, msg.params); } catch {}
        }
        return;
      }
      const handler = sessionListeners.get(msg.sessionId);
      if (handler) handler(msg.method, msg.params);
    }
  };

  ws.onclose = () => {
    closePending('CDP WebSocket closed unexpectedly');
  };

  const send = (method, params = {}, sessionId = undefined, cmdTimeoutMs = timeoutMs) => new Promise((res, rej) => {
    if (closed || !ws || ws.readyState !== WS_OPEN) {
      rej(new Error('CDP WebSocket is not open'));
      return;
    }
    const id = nextId++;
    const ms = Math.max(1, Number(cmdTimeoutMs) || timeoutMs);
    const timer = setTimeout(() => {
      if (!pending.has(id)) return;
      pending.delete(id);
      const err = new Error(`CDP command "${method}" timed out after ${ms} ms`);
      Promise.resolve()
        .then(() => (onTimeout ? onTimeout(err, { sessionId, method, ms }) : undefined))
        .catch(() => {})
        .finally(() => rej(err));
    }, ms);
    pending.set(id, { res, rej, timer, method, sessionId });
    const payload = sessionId ? { id, sessionId, method, params } : { id, method, params };
    try {
      ws.send(JSON.stringify(payload));
    } catch (sendErr) {
      clearTimeout(timer);
      pending.delete(id);
      rej(sendErr);
    }
  });

  return { send, closePending, closeSessionPending };
}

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

async function launchChrome({ cdpTimeoutMs = DEFAULT_CDP_TIMEOUT_MS } = {}) {
  const chromePath = resolveChrome();
  const tmpDir = fs.mkdtempSync(path.join(chromeTmpRoot(), 'inkpress-chrome-'));
  const proc = cp.spawn(chromePath, [
    '--headless=new',
    ...chromeSandboxArgs(),
    ...(process.platform === 'linux' ? ['--disable-gpu'] : []),
    `--user-data-dir=${tmpDir}`,
    '--window-size=1920,1080',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--mute-audio',
    '--allow-file-access-from-files',
    '--run-all-compositor-stages-before-draw',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--remote-debugging-port=0',
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'], env: chromeSpawnEnv() });
  proc.stdout.resume();

  let ws = null;
  let cdp = null;
  let cleanupPromise = null;
  const sessionListeners = new Map();
  const sessionTimeoutHandlers = new Map();
  const sessionDetachHandlers = new Map();

  const cleanup = () => {
    if (cleanupPromise) return cleanupPromise;
    cleanupPromise = (async () => {
      sessionTimeoutHandlers.clear();
      sessionDetachHandlers.clear();
      if (cdp) cdp.closePending('Chrome connection closed');
      else sessionListeners.clear();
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
    })();
    return cleanupPromise;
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
      const hsTimer = setTimeout(() => {
        try { ws.close(); } catch {}
        reject(new Error(`CDP WebSocket handshake timed out after ${cdpTimeoutMs} ms`));
      }, cdpTimeoutMs);
      ws.onopen = () => {
        clearTimeout(hsTimer);
        resolve();
      };
      ws.onerror = () => {
        clearTimeout(hsTimer);
        reject(new Error('CDP WebSocket connection failed'));
      };
    });

    cdp = createCdpSender(ws, {
      timeoutMs: cdpTimeoutMs,
      onTimeout: (err, ctx) => {
        if (ctx && ctx.sessionId) {
          const fn = sessionTimeoutHandlers.get(ctx.sessionId);
          if (fn) return fn(err);
          cdp?.closeSessionPending(ctx.sessionId, err.message);
          return undefined;
        }
        return cleanup();
      },
      onSessionDetached: (detachedSessionId, reason, params) => {
        const fn = sessionDetachHandlers.get(detachedSessionId);
        if (fn) fn(reason, params);
      },
      sessionListeners,
    });

    return {
      send: cdp.send,
      closeSessionPending: cdp.closeSessionPending,
      sessionListeners,
      sessionTimeoutHandlers,
      sessionDetachHandlers,
      cleanup,
    };
  } catch (err) {
    await cleanup();
    throw err;
  }
}

/**
 * Run a callback with a single headless system Chrome instance across one or more pages.
 * Serialized across processes via a host-wide file-lock semaphore and bounded by CDP deadlines.
 * @template T
 * @param {(browser: {page: (url: string|URL, opts?: {width?: number, height?: number, cdpTimeoutMs?: number}) => Promise<object>}) => Promise<T>} fn
 * @param {{cdpTimeoutMs?: number, maxBrowsers?: number, lockDir?: string, lockTimeoutMs?: number}} [opts]
 * @returns {Promise<T>}
 */
export async function withBrowser(fn, opts = {}) {
  const cdpTimeoutMs = resolveCdpTimeoutMs(opts);
  const lock = await acquireBrowserLock(opts);
  try {
    let conn;
    try {
      conn = await launchChrome({ cdpTimeoutMs });
    } catch (firstErr) {
      try {
        conn = await launchChrome({ cdpTimeoutMs });
      } catch (secondErr) {
        throw new Error(`Chrome failed to start after retry: ${secondErr.message || secondErr} (first: ${firstErr.message || firstErr})`);
      }
    }

    const openPages = new Set();

    const browser = {
      async page(url, { width = 1920, height = 1080, cdpTimeoutMs: pageCdpTimeoutMs } = {}) {
        const cmdTimeout = pageCdpTimeoutMs != null
          ? resolveCdpTimeoutMs({ cdpTimeoutMs: pageCdpTimeoutMs })
          : cdpTimeoutMs;
        const targetUrl = resolvePageUrl(url);
        const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank', newWindow: true }, undefined, cmdTimeout);
        let sessionId;
        let pageClosed = false;
        let closeReason = null;
        const errors = [];

        const closePage = async (reason = 'CDP session closed: Page closed', { closeTarget = true } = {}) => {
          if (pageClosed) return;
          pageClosed = true;
          const why = typeof reason === 'string' && reason ? reason : 'CDP session closed: Page closed';
          closeReason = why;
          openPages.delete(closePage);
          if (sessionId) {
            conn.sessionTimeoutHandlers.delete(sessionId);
            conn.sessionDetachHandlers?.delete(sessionId);
            conn.closeSessionPending(sessionId, why);
          }
          if (closeTarget) {
            try {
              await conn.send('Target.closeTarget', { targetId }, undefined, Math.min(cmdTimeout, 5000));
            } catch {}
          }
        };
        openPages.add(closePage);

        try {
          const attached = await conn.send('Target.attachToTarget', { targetId, flatten: true }, undefined, cmdTimeout);
          sessionId = attached.sessionId;
          conn.sessionTimeoutHandlers.set(sessionId, (err) => {
            const reason = `CDP session closed after timeout: ${err?.message || err}`;
            return closePage(reason);
          });
          conn.sessionDetachHandlers?.set(sessionId, (reason) => {
            if (pageClosed) return;
            const alreadyDetached = /Target\.detachedFromTarget/.test(String(reason || ''));
            void closePage(reason || 'CDP session closed (detached)', { closeTarget: !alreadyDetached });
          });

          conn.sessionListeners.set(sessionId, (method, params) => {
            if (method === 'Runtime.consoleAPICalled' && params?.type === 'error') {
              const text = (params.args || []).map(formatConsoleArg).filter(Boolean).join(' ');
              errors.push(text || 'console.error');
            } else if (method === 'Runtime.exceptionThrown') {
              errors.push(formatException(params?.exceptionDetails));
            }
          });

          const sendSession = (method, params = {}, timeoutMs = cmdTimeout) => {
            if (pageClosed) {
              return Promise.reject(new Error(closeReason || 'CDP session closed: Page closed'));
            }
            return conn.send(method, params, sessionId, timeoutMs);
          };

          const evalExpr = async (expr, timeoutMs = cmdTimeout, userGesture = false) => {
            const out = await sendSession('Runtime.evaluate', {
              expression: String(expr),
              awaitPromise: true,
              returnByValue: true,
              ...(userGesture ? { userGesture: true } : {}),
            }, timeoutMs);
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
            if (pageClosed) {
              throw new Error(closeReason || 'CDP session closed: Page closed');
            }
            try {
              if (await evalExpr('Boolean(window.__ink && window.__ink.ready)')) {
                seen = true;
                break;
              }
            } catch {
              if (pageClosed) {
                throw new Error(closeReason || 'CDP session closed: Page closed');
              }
            }
            await new Promise((r) => setTimeout(r, 100));
          }
          if (!seen) {
            const errNote = errors.length ? `: ${errors.join('; ').slice(0, 400)}` : '';
            throw new Error(`Page never exposed window.__ink within 60 s (${targetUrl})${errNote}`);
          }

          const remaining = Math.max(100, Math.min(deadline - Date.now(), Math.max(100, cmdTimeout - 500)));
          const readyOk = await evalExpr(
            `Promise.race([window.__ink.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), ${remaining}))])`,
          );
          if (!readyOk) {
            throw new Error(`window.__ink.ready timed out (${targetUrl})`);
          }
          await evalExpr('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');

          const pauseIfPlaying = 'if (window.Ink && Ink._activeCtrl && typeof Ink._activeCtrl.pause === "function") Ink._activeCtrl.pause();';
          let frameFlushed = true;

          const pageObj = {
            errors,
            async eval(expr, evalOpts) {
              frameFlushed = false;
              return evalExpr(expr, evalOpts?.timeoutMs, Boolean(evalOpts?.userGesture));
            },
            async seek(t) {
              await evalExpr(
                `(async () => { ${pauseIfPlaying} window.__ink.seek(${Number(t)}); if (window.__ink && window.__ink.frameReady) await window.__ink.frameReady; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))); return true; })()`,
              );
              frameFlushed = true;
            },
            async probe(t) {
              const arg = t === undefined ? '' : String(Number(t));
              frameFlushed = false;
              return evalExpr(`(() => { ${pauseIfPlaying} return Ink.probe(${arg}); })()`);
            },
            async meta() {
              return evalExpr('(window.__ink && window.__ink.meta) ?? null');
            },
            async png({ skipRaf = false, timeoutMs } = {}) {
              if (!skipRaf || !frameFlushed) {
                await evalExpr(
                  `(async () => { const hadPending = Boolean(window.__ink && window.__ink.pendingAssets > 0); if (window.__ink && window.__ink.frameReady) await window.__ink.frameReady; if (${!skipRaf} || hadPending) await new Promise((r) => requestAnimationFrame(() => r(true))); return true; })()`,
                  timeoutMs,
                );
              }
              frameFlushed = false;
              const shot = await sendSession('Page.captureScreenshot', { format: 'png', fromSurface: true }, timeoutMs);
              return Buffer.from(shot.data, 'base64');
            },
            async jpeg({ quality = 92, skipRaf = false, timeoutMs } = {}) {
              if (!skipRaf || !frameFlushed) {
                await evalExpr(
                  `(async () => { const hadPending = Boolean(window.__ink && window.__ink.pendingAssets > 0); if (window.__ink && window.__ink.frameReady) await window.__ink.frameReady; if (${!skipRaf} || hadPending) await new Promise((r) => requestAnimationFrame(() => r(true))); return true; })()`,
                  timeoutMs,
                );
              }
              frameFlushed = false;
              const shot = await sendSession('Page.captureScreenshot', { format: 'jpeg', quality, fromSurface: true }, timeoutMs);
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
  } finally {
    await lock.release();
  }
}
