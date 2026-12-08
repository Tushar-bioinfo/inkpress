// Vendor-neutral external command TTS provider (zero vendor SDKs, zero credentials read by the plugin).
// Protocol (stdin JSON -> stdout optional JSON, WAV files written to each job.out):
//   stdin:  { protocol: 1, profile, filmId, voice, pronounce, profileConfig, jobs: [{ id, key, scene, shot, shotIndex, beat, rawText, text, out }] }
//   stdout: optional JSON summary (ignored if plain text); every job.out must be a valid RIFF/WAVE file.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { trackProc, EnvError } from '../chrome.mjs';

const SECRET_PATTERNS = [
  /AIza[A-Za-z0-9_-]{20,}/g,
  /\bsk-[A-Za-z0-9_-]{20,}\b/g,
];

export function redactSecrets(str) {
  let out = String(str || '');
  for (const re of SECRET_PATTERNS) out = out.replace(re, '[REDACTED]');
  return out;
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
  if (!payload.jobs || !payload.jobs.length) return { meta: null };
  const [bin, ...args] = provider.cmd;
  const res = await new Promise((ok) => {
    const p = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'], detached: true });
    trackProc(p);
    let out = '', err = '';
    p.stdout.on('data', (d) => { out = (out + d).slice(-16000); });
    p.stderr.on('data', (d) => { err = (err + d).slice(-8000); });
    p.stdin.on('error', () => {});
    p.on('error', (e) => ok({ code: -1, out, err: String(e.message) }));
    p.on('close', (code) => ok({ code, out, err }));
    p.stdin.end(JSON.stringify(payload));
  });
  if (res.code !== 0) {
    const safeErr = redactSecrets(res.err || res.out).trim().split('\n').slice(-3).join(' / ');
    throw new EnvError(`voice provider "${provider.profile}" failed (${res.code}): ${safeErr || 'no error output'} | fix: check the provider command or run fable doctor`);
  }
  let meta = null;
  const trimmed = res.out.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try { meta = JSON.parse(trimmed); } catch {}
  }
  return { meta };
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
    return { name, ok: r.status === 0, detail: `${status} (${doctorCmd.join(' ')})` };
  }
  const cmd = Array.isArray(entry?.cmd) ? entry.cmd : typeof entry?.cmd === 'string' ? splitCmdString(entry.cmd) : entry?.bin ? [String(entry.bin)] : [];
  if (!cmd.length) return { name, ok: false, detail: 'invalid profile (missing cmd)' };
  const bin = cmd[0];
  const exists = bin.includes('/') ? existsSync(bin) : spawnSync('which', [bin], { encoding: 'utf8' }).status === 0;
  return { name, ok: exists, detail: `${exists ? 'configured' : 'missing executable'} (${cmd.join(' ')})` };
}
