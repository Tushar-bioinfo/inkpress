// Vendor-neutral external command TTS provider (zero vendor SDKs, zero credentials read by the plugin).
// Protocol (stdin JSON -> stdout optional JSON, WAV files written to each job.out):
//   stdin:  { protocol: 1, profile, filmId, voice, pronounce, profileConfig, jobs: [{ id, key, scene, shot, shotIndex, beat, rawText, text, out }] }
//   stdout: optional JSON summary (ignored if plain text); every job.out must be a valid RIFF/WAVE file.
// Safety: Fable hands each job a unique temp .wav path, validates exit 0 + file exists + valid WAV/ffprobe duration,
// and only then atomically renames into the cache (removing all temp files in finally on any error).
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, openSync, readSync, closeSync, renameSync, rmSync, statSync } from 'node:fs';
import { trackProc, EnvError } from '../chrome.mjs';

export const DEFAULT_COMMAND_TIMEOUT_MS = 300000; /* 5 min */

const SECRET_PATTERNS = [
  /\bBearer\s+[^\s"'`]+/gi,
  /\bya29\.[A-Za-z0-9._-]+/g,
  /AIza[A-Za-z0-9._-]+/g,
  /\bsk-[A-Za-z0-9._-]+/g,
];

export function redactSecrets(str) {
  let out = String(str || '');
  for (const re of SECRET_PATTERNS) out = out.replace(re, '[REDACTED]');
  return out;
}

export function validWav(p) {
  let fd;
  try {
    if (statSync(p).size <= 44) return false;
    const hdr = Buffer.alloc(12);
    fd = openSync(p, 'r');
    const n = readSync(fd, hdr, 0, 12, 0);
    return n === 12 && hdr.toString('ascii', 0, 4) === 'RIFF' && hdr.toString('ascii', 8, 12) === 'WAVE';
  } catch { return false; }
  finally { if (fd != null) try { closeSync(fd); } catch {} }
}

export function tryProbe(wav) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav], { encoding: 'utf8', timeout: 15000 });
  const v = parseFloat(r.stdout);
  return r.status === 0 && v > 0 ? v : null;
}

/* Split a command string into argv tokens (handles simple single/double quotes and backslash escapes). */
export function splitCmdString(str) {
  const s = String(str || '').trim();
  if (!s) return [];
  const out = [];
  let cur = '', quote = null, esc = false, hasTok = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (esc) { cur += ch; esc = false; hasTok = true; continue; }
    if (ch === '\\' && quote !== "'") { esc = true; continue; }
    if (quote) {
      if (ch === quote) quote = null;
      else { cur += ch; hasTok = true; }
      continue;
    }
    if (ch === "'" || ch === '"') { quote = ch; hasTok = true; continue; }
    if (/\s/.test(ch)) {
      if (hasTok) { out.push(cur); cur = ''; hasTok = false; }
      continue;
    }
    cur += ch; hasTok = true;
  }
  if (hasTok) out.push(cur);
  return out;
}

/* Stable fingerprint of a command provider spec so cache entries invalidate when command/model/voice/style/ver changes. */
export function commandFingerprint(spec) {
  const payload = {
    cmd: spec.cmd,
    ver: Number(spec.ver || 1),
    model: spec.options?.model ?? null,
    voice: spec.options?.voice ?? null,
    style: spec.options?.style ?? null,
    sceneMode: spec.options?.sceneMode ?? null,
    onsetTrim: spec.options?.onsetTrim ?? null,
    targetRmsDb: spec.options?.targetRmsDb ?? null,
  };
  return createHash('sha1').update(JSON.stringify(payload)).digest('hex').slice(0, 12);
}

/* Distinct cache key for external command providers (never collides with Kokoro keys). */
export function commandKeyOf(provider, rawText, voice) {
  return createHash('sha1')
    .update(JSON.stringify(['command', provider.profile, provider.fingerprint, rawText, voice || '', Number(provider.ver || 1)]))
    .digest('hex')
    .slice(0, 16);
}

export async function runCommandSynth(provider, payload) {
  if (!payload.jobs || !payload.jobs.length) return { meta: null, durations: {}, sizes: {} };
  const [bin, ...args] = provider.cmd;
  const timeoutMs = Number(provider.timeoutMs) > 0 ? Number(provider.timeoutMs) : DEFAULT_COMMAND_TIMEOUT_MS;
  const staged = payload.jobs.map((job, idx) => ({
    job,
    tmp: `${job.out}.tmp-${process.pid}-${idx}.wav`,
  }));
  const wirePayload = {
    ...payload,
    jobs: staged.map(({ job, tmp }) => ({ ...job, out: tmp })),
  };

  try {
    for (const { tmp } of staged) try { rmSync(tmp, { force: true }); } catch {}
    const res = await new Promise((ok) => {
      const p = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'], detached: true });
      trackProc(p);
      let out = '', err = '', timedOut = false, settled = false;
      const done = (r) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        ok(r);
      };
      const timer = setTimeout(() => {
        timedOut = true;
        try { process.kill(-p.pid, 'SIGKILL'); } catch { try { p.kill('SIGKILL'); } catch {} }
        done({ code: -1, out, err, timedOut: true });
      }, timeoutMs);
      p.stdout.on('data', (d) => { out = (out + d).slice(-16000); });
      p.stderr.on('data', (d) => { err = (err + d).slice(-8000); });
      p.stdin.on('error', () => {});
      p.on('error', (e) => done({ code: -1, out, err: String(e.message), timedOut }));
      p.on('close', (code) => done({ code, out, err, timedOut }));
      p.stdin.end(JSON.stringify(wirePayload));
    });
    if (res.timedOut) {
      throw new EnvError(`voice provider "${provider.profile}" timed out after ${Math.round(timeoutMs / 1000)}s | fix: check the provider command or run fable doctor`);
    }
    if (res.code !== 0) {
      const safeErr = redactSecrets(res.err || res.out).trim().split('\n').slice(-3).join(' / ');
      throw new EnvError(`voice provider "${provider.profile}" failed (${res.code}): ${safeErr || 'no error output'} | fix: check the provider command or run fable doctor`);
    }

    /* Validate every staged temp file (exists + RIFF/WAVE header + ffprobe duration > 0) before renaming ANY into cache. */
    const durations = {}, sizes = {};
    for (const { job, tmp } of staged) {
      if (!existsSync(tmp)) {
        throw new EnvError(`voice provider "${provider.profile}" did not write output for ${job.id} | fix: check the provider command`);
      }
      if (!validWav(tmp)) {
        throw new EnvError(`voice provider "${provider.profile}" wrote invalid WAV for ${job.id} | fix: check the provider command output`);
      }
      const dur = tryProbe(tmp);
      if (!(dur > 0)) {
        throw new EnvError(`ffprobe could not read output from voice provider "${provider.profile}" for ${job.id} | fix: check the provider command output`);
      }
      durations[job.key] = +dur.toFixed(3);
      sizes[job.key] = statSync(tmp).size;
    }

    /* Atomic rename only after every job passed validation. */
    for (const { job, tmp } of staged) {
      renameSync(tmp, job.out);
    }

    let meta = null;
    const trimmed = res.out.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try { meta = JSON.parse(trimmed); } catch {}
    }
    return { meta, durations, sizes };
  } finally {
    for (const { tmp } of staged) {
      try { rmSync(tmp, { force: true }); } catch {}
    }
  }
}

/* Offline-safe doctor check for an opt-in profile; never fails fable doctor (reported as "opt"). */
export function checkCommandDoctor(name, entry) {
  const doctorCmd = Array.isArray(entry?.doctorCmd) && entry.doctorCmd.length
    ? entry.doctorCmd.map(String)
    : typeof entry?.doctorCmd === 'string' && entry.doctorCmd.trim()
      ? splitCmdString(entry.doctorCmd)
      : null;
  if (doctorCmd) {
    const r = spawnSync(doctorCmd[0], doctorCmd.slice(1), { encoding: 'utf8', timeout: 15000 });
    const status = r.status === 0 ? 'ready' : 'not ready';
    const cmdStr = redactSecrets(doctorCmd.join(' '));
    const errSnippet = r.status !== 0 ? redactSecrets(r.stderr || r.stdout || r.error?.message || '').trim().split('\n')[0] : '';
    return {
      name,
      ok: r.status === 0,
      detail: `${status} (${cmdStr})${errSnippet ? `: ${errSnippet.slice(0, 120)}` : ''}`,
    };
  }
  const cmd = Array.isArray(entry?.cmd) ? entry.cmd : typeof entry?.cmd === 'string' ? splitCmdString(entry.cmd) : entry?.bin ? [String(entry.bin)] : [];
  if (!cmd.length) return { name, ok: false, detail: 'invalid profile (missing cmd)' };
  const bin = cmd[0];
  const exists = bin.includes('/') ? existsSync(bin) : spawnSync('which', [bin], { encoding: 'utf8', timeout: DEFAULT_COMMAND_TIMEOUT_MS }).status === 0;
  return { name, ok: exists, detail: `${exists ? 'configured' : 'missing executable'} (${redactSecrets(cmd.join(' '))})` };
}
