// Headless Chrome over the DevTools protocol (remote-debugging pipe; zero npm deps).
// Supports Network.setBlockedURLs, CDP event listeners, pointer drag/click/move, and beyond-viewport screenshots.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync, existsSync, readdirSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const TMP = process.env.FABLE_LECTURE_TMP || process.env.FABLE_TMP || tmpdir();

const CHROME_CANDIDATES = [
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome-stable',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

export function resolveChrome(spec = process.env.CHROME_PATH) {
  const tryOne = (s) => {
    if (!s) return null;
    if (s.includes('/')) return existsSync(s) ? s : null;
    for (const d of (process.env.PATH || '').split(':').filter(Boolean)) {
      const p = join(d, s);
      if (existsSync(p)) return p;
    }
    return null;
  };
  if (spec) return tryOne(spec);
  for (const c of CHROME_CANDIDATES) {
    const found = tryOne(c);
    if (found) return found;
  }
  for (const bin of ['google-chrome', 'chromium', 'chromium-browser']) {
    const found = tryOne(bin);
    if (found) return found;
  }
  return null;
}

export const CHROME = resolveChrome() || (process.env.CHROME_PATH || '/usr/bin/google-chrome');
const live = new Set();
export const children = new Set();
export const cleanups = new Set();
export const temps = new Set();

export function trackProc(p) {
  hook();
  children.add(p);
  const drop = () => children.delete(p);
  p.once('close', drop);
  p.once('error', drop);
  return p;
}
export function onCleanup(fn) {
  hook();
  cleanups.add(fn);
  return () => cleanups.delete(fn);
}

export function killAll() {
  for (const b of [...live]) b.kill();
  for (const p of [...children]) {
    try { process.kill(-p.pid, 'SIGKILL'); } catch {}
    try { p.kill('SIGKILL'); } catch {}
    children.delete(p);
  }
  for (const fn of [...cleanups]) { try { fn(); } catch {} }
  for (const d of [...temps]) { try { rmSync(d, { recursive: true, force: true }); } catch {} temps.delete(d); }
}

function sweepOldTemps() {
  const cutoff = Date.now() - 86400000;
  for (const dir of new Set(['/tmp', TMP])) {
    let entries;
    try { entries = readdirSync(dir); } catch { continue; }
    for (const name of entries) {
      if (!/^fable[-_]/.test(name)) continue;
      const p = join(dir, name);
      if (temps.has(p)) continue;
      try {
        const st = lstatSync(p);
        if (st.isDirectory() && st.mtimeMs < cutoff) rmSync(p, { recursive: true, force: true });
      } catch {}
    }
  }
}

let hooked = false;
function hook() {
  if (hooked) return;
  hooked = true;
  sweepOldTemps();
  process.on('exit', killAll);
  for (const [s, code] of Object.entries({ SIGINT: 130, SIGTERM: 143, SIGHUP: 129 })) {
    process.on(s, () => { killAll(); process.exit(code); });
  }
}

export function tempDir(prefix) {
  hook();
  mkdirSync(TMP, { recursive: true });
  const d = mkdtempSync(join(TMP, prefix));
  temps.add(d);
  return d;
}
export function dropTemp(d) {
  try { rmSync(d, { recursive: true, force: true }); } catch {}
  temps.delete(d);
}

export class EnvError extends Error {}

export async function launch() {
  hook();
  const exe = resolveChrome();
  if (!exe) throw new EnvError(`no Chrome found | fix: install google-chrome/chromium or set CHROME_PATH=/path/to/chrome`);
  const ud = tempDir('fable_lecture_chrome-');
  const args = [
    '--headless=new', '--disable-dev-shm-usage', '--no-sandbox', '--disable-gpu',
    '--user-data-dir=' + ud,
    '--window-size=1440,900', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--mute-audio', '--allow-file-access-from-files',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-component-update', '--disable-sync', '--remote-debugging-pipe',
    ...(process.env.FABLE_CHROME_ARGS || '').split(/\s+/).filter(Boolean),
    'about:blank'
  ];
  const env = { ...process.env };
  const ct = mkdtempSync(join(TMP.length + 60 > 107 ? '/tmp' : TMP, 'fable-lec-'));
  temps.add(ct);
  env.TMPDIR = ct;
  const p = spawn(exe, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], detached: true, env });
  let err = '';
  p.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
  const b = new Browser(p, ud, () => err);
  b.ct = ct;
  live.add(b);
  try { await b.ready(); } catch (e) {
    b.kill();
    throw new EnvError('Chrome did not start: ' + String(e.message).split('\n')[0] + ' | fix: check CHROME_PATH, or FABLE_CHROME_ARGS');
  }
  return b;
}

class Browser {
  constructor(proc, ud, err) {
    this.p = proc; this.ud = ud; this.err = err;
    this.id = 0; this.wait = new Map(); this.subs = []; this.listeners = []; this.dead = false;
    let buf = Buffer.alloc(0);
    proc.stdio[4].on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      let k;
      while ((k = buf.indexOf(0)) >= 0) {
        const raw = buf.subarray(0, k).toString('utf8');
        buf = buf.subarray(k + 1);
        let msg;
        try { msg = JSON.parse(raw); } catch { continue; }
        this.onMsg(msg);
      }
    });
    proc.on('exit', (code, sig) => {
      const tail = this.err().slice(-200).replace(/\s+/g, ' ').trim();
      this._failAll(new EnvError(`chrome exited (${(sig || code) ?? 'unknown'})${tail ? ': ' + tail : ''} | fix: check CHROME_PATH and re-run`));
    });
    proc.on('error', (e) => {
      this._failAll(new EnvError(`chrome error: ${e.message} | fix: check CHROME_PATH`));
    });
    proc.stdio[3].on('error', () => {});
  }
  _failAll(err) {
    if (this.dead) return;
    this.dead = true;
    for (const [, w] of this.wait) w.rej(err);
    this.wait.clear();
    for (const s of this.subs.splice(0)) s.rej(err);
    this.listeners.length = 0;
  }
  onMsg(m) {
    if (m.id != null && this.wait.has(m.id)) {
      const w = this.wait.get(m.id);
      this.wait.delete(m.id);
      if (m.error) w.rej(new Error(w.method + ': ' + m.error.message));
      else w.res(m.result);
    } else if (m.method) {
      for (const l of [...this.listeners]) {
        if (l.method === m.method && (!l.session || l.session === m.sessionId)) {
          try { l.fn(m.params); } catch {}
        }
      }
      const rest = [];
      for (const s of this.subs) {
        if (s.method === m.method && s.session === m.sessionId) s.res(m.params);
        else rest.push(s);
      }
      this.subs = rest;
    }
  }
  on(method, session, fn) {
    const entry = { method, session, fn };
    this.listeners.push(entry);
    return () => {
      const idx = this.listeners.indexOf(entry);
      if (idx >= 0) this.listeners.splice(idx, 1);
    };
  }
  send(method, params = {}, session, timeout = 60000) {
    if (this.dead) return Promise.reject(new EnvError('chrome is not running | fix: check Chrome and re-run'));
    const id = ++this.id, msg = { id, method, params };
    if (session) msg.sessionId = session;
    return new Promise((res, rej) => {
      const t = setTimeout(() => {
        this.wait.delete(id);
        rej(new EnvError(method + ': timeout | fix: check for an infinite loop or hung render in the lecture'));
      }, timeout);
      this.wait.set(id, { method, res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
      try {
        this.p.stdio[3].write(JSON.stringify(msg) + '\0');
      } catch (e) {
        clearTimeout(t); this.wait.delete(id);
        rej(new EnvError(`chrome pipe closed: ${e.message} | fix: check Chrome and re-run`));
      }
    });
  }
  once(method, session, timeout = 60000) {
    if (this.dead) return Promise.reject(new EnvError('chrome is not running | fix: check Chrome and re-run'));
    return new Promise((res, rej) => {
      let sub;
      const t = setTimeout(() => {
        this.subs = this.subs.filter((s) => s !== sub);
        rej(new EnvError(`${method}: timeout | fix: check for an infinite loop or hung render in the lecture`));
      }, timeout);
      sub = {
        method, session,
        res: (v) => { clearTimeout(t); res(v); },
        rej: (e) => { clearTimeout(t); rej(e); },
      };
      this.subs.push(sub);
    });
  }
  async ready() { await this.send('Browser.getVersion', {}, null, 30000); }
  async page() {
    const { targetInfos } = await this.send('Target.getTargets');
    let t = targetInfos.find((x) => x.type === 'page');
    if (!t) t = { targetId: (await this.send('Target.createTarget', { url: 'about:blank' })).targetId };
    const { sessionId } = await this.send('Target.attachToTarget', { targetId: t.targetId, flatten: true });
    const pg = new Page(this, sessionId);
    await pg.send('Page.enable');
    await pg.send('Runtime.enable');
    await pg.size(1440, 900);
    return pg;
  }
  kill() {
    if (!live.has(this)) return;
    live.delete(this);
    try { process.kill(-this.p.pid, 'SIGKILL'); } catch {}
    try { this.p.kill('SIGKILL'); } catch {}
    dropTemp(this.ud);
    if (this.ct) dropTemp(this.ct);
  }
  async close() {
    if (!live.has(this)) return;
    const gone = new Promise((res) => (this.dead ? res() : this.p.once('exit', res)));
    try { await Promise.race([this.send('Browser.close', {}, null, 3000), gone]); } catch {}
    await Promise.race([gone, new Promise((r) => setTimeout(r, 3000))]);
    this.kill();
  }
}

class Page {
  constructor(b, s) { this.b = b; this.s = s; }
  send(m, p, t) { return this.b.send(m, p, this.s, t); }
  on(m, fn) { return this.b.on(m, this.s, fn); }
  size(w, h) {
    return this.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  }
  async blockNetwork(urls = ['http://*', 'https://*']) {
    await this.send('Network.enable');
    await this.send('Network.setBlockedURLs', { urls });
  }
  async openUrl(url, opts = {}) {
    const timeout = opts.timeout || +(process.env.FABLE_GOTO_MS || 45000);
    let scriptId = null;
    if (opts.initScript) {
      const r = await this.send('Page.addScriptToEvaluateOnNewDocument', { source: opts.initScript });
      scriptId = r && r.identifier;
    }
    const deadline = Date.now() + timeout;
    const left = () => Math.max(1, deadline - Date.now());
    const loaded = this.b.once('Page.loadEventFired', this.s, left());
    loaded.catch(() => {});
    await this.send('Page.navigate', { url }, left());
    await loaded;
    await this.eval(`(async () => {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    })()`, left());
    if (scriptId) {
      await this.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId }).catch(() => {});
    }
  }
  async goto(url, timeout = +(process.env.FABLE_GOTO_MS || 45000)) {
    const deadline = Date.now() + timeout;
    const left = () => Math.max(1, deadline - Date.now());
    const loaded = this.b.once('Page.loadEventFired', this.s, left());
    loaded.catch(() => {});
    await this.send('Page.navigate', { url }, left());
    await loaded;
    while ((await this.eval('document.title', left())) !== 'READY') {
      if (Date.now() >= deadline) throw new EnvError('page load timeout: ' + url);
      await new Promise((r) => setTimeout(r, 25));
    }
  }
  async eval(expr, timeout) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, timeout);
    if (r.exceptionDetails) {
      throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    }
    return r.result.value;
  }
  async move(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(x), y: Math.round(y), button: 'none', buttons: 0 });
  }
  async clickAt(x, y) {
    const rx = Math.round(x), ry = Math.round(y);
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rx, y: ry, button: 'none', buttons: 0 });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rx, y: ry, button: 'left', buttons: 1, clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rx, y: ry, button: 'left', buttons: 0, clickCount: 1 });
  }
  async drag(x0, y0, x1, y1, steps = 6) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(x0), y: Math.round(y0), button: 'none', buttons: 0 });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: Math.round(x0), y: Math.round(y0), button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      await this.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: Math.round(x0 + (x1 - x0) * t),
        y: Math.round(y0 + (y1 - y0) * t),
        button: 'left',
        buttons: 1
      });
      await new Promise((r) => setTimeout(r, 12));
    }
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: Math.round(x1), y: Math.round(y1), button: 'left', buttons: 0, clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0, button: 'none', buttons: 0 });
  }
  async shotViewport(format = 'png', quality) {
    await this.eval('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    const o = { format, optimizeForSpeed: true };
    if (format === 'jpeg') o.quality = quality || 92;
    const r = await this.send('Page.captureScreenshot', o);
    return Buffer.from(r.data, 'base64');
  }
  async shotClip(clip, opts = {}) {
    const o = {
      format: opts.format || 'png',
      captureBeyondViewport: opts.beyond !== false,
      optimizeForSpeed: true,
      clip: { x: clip.x, y: clip.y, width: clip.width, height: clip.height, scale: clip.scale || 1 }
    };
    if (o.format === 'jpeg') o.quality = opts.quality || 92;
    const r = await this.send('Page.captureScreenshot', o);
    return Buffer.from(r.data, 'base64');
  }
  async shot(format = 'png', quality, w = 1440, h = 900) {
    return this.shotClip({ x: 0, y: 0, width: w, height: h, scale: 1 }, { format, quality, beyond: false });
  }
}
