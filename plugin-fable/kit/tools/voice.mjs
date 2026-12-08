// Narration orchestrator: local Kokoro ONNX by default (zero network), plus opt-in external command providers via
// explicit per-command CLI flag (--voice-provider <profile> from $FABLE_HOME/config.json).
//   out/<id>/audio/<hash>.wav, audio/index.json, out/<id>/durations.json + durations.js (for the player).
// Policy: Kokoro is ALWAYS the default. FABLE_VOICE_PROVIDER accepts only "kokoro" (lock for tests/cold runs).
// Config files define named profiles only and never override Kokoro as a standing default.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { EnvError } from './chrome.mjs';
import {
  DEFAULT_VOICE, DEFAULT_SPEED, VOICE_VER, SENTENCE_PAUSE, VOICE, UsageError,
  normalizeForSpeech, normalizeRawForSpeech, isKokoroVoiceId, voiceMissing, kokoroKeyOf, runKokoroSynth, kokoroDoctorChecks,
} from './providers/kokoro.mjs';
import {
  redactSecrets, splitCmdString, commandFingerprint, commandKeyOf, runCommandSynth, checkCommandDoctor, validWav, tryProbe,
} from './providers/command.mjs';

export {
  DEFAULT_VOICE, DEFAULT_SPEED, VOICE_VER, SENTENCE_PAUSE, VOICE, UsageError,
  normalizeForSpeech, normalizeRawForSpeech, isKokoroVoiceId, voiceMissing, kokoroDoctorChecks,
  redactSecrets, splitCmdString, commandFingerprint, commandKeyOf, runCommandSynth, checkCommandDoctor,
};

export function countSpokenWords(text) {
  const s = String(text || '').trim();
  return s ? s.split(/[\s-]+/).filter(Boolean).length : 0;
}

/* split one beat's say into sentences: never inside decimals (63.2), capital initials (J. Smith, U.S.), common abbreviations
   (Dr., e.g., vs.) or an ellipsis; a sentence under minWords words joins its neighbour */
const ABBR = new Set(['dr', 'mr', 'mrs', 'ms', 'prof', 'st', 'vs', 'etc', 'approx', 'cf', 'e.g', 'i.e']);
const nWords = (x) => x.trim().split(/[\s-]+/).filter(Boolean).length;
export function splitSentences(text, minWords = 3) {
  const s = String(text || '').trim().replace(/\s+/g, ' '), raw = [];
  const re = /([.!?]+)(["'”’)\]]*) (?=["'“‘(\[]?(?:\p{Lu}|\p{Ll}{1,3}\p{Lu}))/gu;
  let from = 0, m;
  while ((m = re.exec(s))) {
    if (/^\.{2,}$/.test(m[1])) continue;                       // ellipsis
    if (m[1] === '.') {
      const w = (s.slice(from, m.index).match(/[\p{L}.]+$/u) || [''])[0];
      if ((w.length === 1 && /^\p{Lu}$/u.test(w)) || /^(?:\p{L}\.)+\p{L}$/u.test(w) || ABBR.has(w.toLowerCase())) continue;
    }
    const end = m.index + m[1].length + m[2].length;
    raw.push(s.slice(from, end)); from = end + 1;
  }
  if (from < s.length) raw.push(s.slice(from));
  const out = [];
  for (const seg of raw) {
    if (out.length && (nWords(seg) < minWords || nWords(out[out.length - 1]) < minWords)) out[out.length - 1] += ' ' + seg;
    else out.push(seg);
  }
  return out;
}

/* what Kokoro speaks for one beat: its sentences, each normalized; speak() and freshDurations() both use this */
export function speechSegments(say, pronounce) {
  const segments = splitSentences(say).map((seg) => normalizeForSpeech(seg, pronounce)).filter(Boolean);
  return { segments, spokenText: segments.join(' ') };
}

/* stamp of the film's pronounce table, written into durations.js so the player sees a pronounce change */
export function pronounceStamp(pronounce) {
  const p = pronounce && typeof pronounce === 'object' ? pronounce : {};
  const o = {};
  for (const k of Object.keys(p).sort()) o[k] = p[k];
  return JSON.stringify(o);
}

/* ------------------------------------------------------------------ config & strict opt-in provider resolution */
function homeDirOf(env) {
  if (env && env.FABLE_HOME) return resolve(env.FABLE_HOME);
  if (env && env.HOME) return join(resolve(env.HOME), '.fable');
  return join(homedir(), '.fable');
}
export function configPath(env = process.env) {
  return join(homeDirOf(env), 'config.json');
}

/* Read named voice profiles from $FABLE_HOME/config.json (supports voiceProfiles.<name> and audio.providers.<name>).
   Never returns a standing default provider; surfaces a warning if config attempts to set one. */
export function loadVoiceConfig(env = process.env, { strict = false } = {}) {
  const file = configPath(env);
  if (!existsSync(file)) return { file, exists: false, profiles: {}, ignoredDefault: null };
  let cfg;
  try { cfg = JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) {
    if (strict) throw new UsageError(`${file} is not valid JSON (${e.message}) | fix: repair ${file}`);
    return { file, exists: true, profiles: {}, ignoredDefault: null, parseError: e.message };
  }
  if (!cfg || typeof cfg !== 'object') return { file, exists: true, profiles: {}, ignoredDefault: null };
  let ignoredDefault = null;
  const standing = (cfg.audio && typeof cfg.audio === 'object' ? cfg.audio.provider : null) || cfg.voiceProvider || null;
  if (typeof standing === 'string' && standing.trim() && standing.trim() !== 'kokoro') ignoredDefault = standing.trim();
  const profiles = {};
  if (cfg.audio && cfg.audio.providers && typeof cfg.audio.providers === 'object') {
    for (const [k, v] of Object.entries(cfg.audio.providers)) if (v && typeof v === 'object') profiles[k] = v;
  }
  if (cfg.voiceProfiles && typeof cfg.voiceProfiles === 'object') {
    for (const [k, v] of Object.entries(cfg.voiceProfiles)) if (v && typeof v === 'object') profiles[k] = v;
  }
  return { file, exists: true, profiles, ignoredDefault };
}

export function listVoiceProfiles(env = process.env) {
  return loadVoiceConfig(env, { strict: false }).profiles;
}

function parseProfileCmd(name, entry, file) {
  let cmd = [];
  if (Array.isArray(entry.cmd) && entry.cmd.length) cmd = entry.cmd.map((x) => String(x)).filter(Boolean);
  else if (typeof entry.cmd === 'string' && entry.cmd.trim()) cmd = splitCmdString(entry.cmd);
  else if (typeof entry.bin === 'string' && entry.bin.trim()) {
    cmd = [entry.bin.trim(), ...(Array.isArray(entry.args) ? entry.args.map(String) : [])];
  }
  if (!cmd.length) {
    throw new UsageError(`voice profile "${name}" in ${file} needs "cmd" or "bin" | fix: set voiceProfiles.${name}.cmd in ${file}`);
  }
  return cmd;
}

let warnedStandingDefault = false;

/* Resolve active voice provider.
   1. FABLE_VOICE_PROVIDER env var accepts ONLY "kokoro" (lock); any other value exits 2 (UsageError).
   2. Explicit --voice-provider <profile> opts in for that one command (unless locked by env).
   3. Otherwise ALWAYS Kokoro (config.json never sets a standing default). */
export function resolveVoiceProvider(o = {}, env = process.env) {
  const envVal = env && env.FABLE_VOICE_PROVIDER !== undefined ? String(env.FABLE_VOICE_PROVIDER).trim() : '';
  const lockedKokoro = envVal === 'kokoro';
  if (envVal && !lockedKokoro) {
    throw new UsageError(
      `FABLE_VOICE_PROVIDER="${envVal}" is not allowed (only "kokoro" is accepted in env; external providers are per-command opt-in) | fix: unset FABLE_VOICE_PROVIDER and pass --voice-provider <profile>`
    );
  }
  const flagProv = o && o['voice-provider'] !== undefined ? String(o['voice-provider']).trim() : null;

  if (lockedKokoro && flagProv !== null && flagProv !== 'kokoro') {
    throw new UsageError(
      'FABLE_VOICE_PROVIDER=kokoro locks this run to Kokoro (cannot override with --voice-provider) | fix: unset FABLE_VOICE_PROVIDER or drop --voice-provider'
    );
  }

  const cfg = loadVoiceConfig(env, { strict: flagProv !== null && flagProv !== 'kokoro' });
  if (cfg.ignoredDefault && !warnedStandingDefault) {
    warnedStandingDefault = true;
    console.error(`warning: ignoring standing provider "${cfg.ignoredDefault}" in ${cfg.file} (Kokoro is always the default; pass --voice-provider <profile> per command)`);
  }

  if (flagProv !== null) {
    if (!flagProv) throw new UsageError('--voice-provider needs a profile name | fix: pass --voice-provider kokoro or a profile in ~/.fable/config.json');
    if (flagProv === 'kokoro') return { kind: 'kokoro', profile: 'kokoro' };
    const entry = cfg.profiles[flagProv];
    if (!entry) {
      const names = Object.keys(cfg.profiles);
      const avail = names.length ? ` (available: ${names.join(', ')})` : '';
      throw new UsageError(
        `unknown voice provider "${flagProv}"${avail} | fix: define voiceProfiles.${flagProv} in ${cfg.file} or use --voice-provider kokoro`
      );
    }
    const cmd = parseProfileCmd(flagProv, entry, cfg.file);
    const ver = Number(entry.ver || 1);
    const voice = typeof entry.voice === 'string' && entry.voice.trim() ? entry.voice.trim() : null;
    const spec = { kind: 'command', profile: flagProv, cmd, ver, voice, doctorCmd: entry.doctorCmd || null, options: entry };
    spec.fingerprint = commandFingerprint(spec);
    return spec;
  }

  return { kind: 'kokoro', profile: 'kokoro' };
}

/* ------------------------------------------------------------------ WAV & notice helpers */
const RUNNERS = new Set(['node', 'nodejs', 'python', 'python3', 'sh', 'bash', 'zsh', 'env', 'bun', 'deno']);
const EVAL_FLAGS = new Set(['-e', '-c', '--eval', '-p']);
export function providerExecLabel(cmd) {
  if (!Array.isArray(cmd) || !cmd.length) return 'command';
  let idx = 0;
  while (idx < cmd.length - 1 && RUNNERS.has(basename(cmd[idx]).toLowerCase())) {
    const nextTok = String(cmd[idx + 1]);
    if (EVAL_FLAGS.has(nextTok)) break;
    let next = idx + 1;
    while (next < cmd.length && String(cmd[next]).startsWith('-')) next++;
    if (next < cmd.length) idx = next;
    else break;
  }
  return basename(cmd[idx]) || cmd[0];
}
function providerNoticeLabel(provider) {
  return `profile "${provider.profile}" (${providerExecLabel(provider.cmd)})`;
}
function prevProviderLabel(oldIndex) {
  const sample = Object.values(oldIndex || {}).find((e) => e && typeof e === 'object' && e.key);
  if (!sample) return null;
  if (sample.provider === 'command') return sample.profile ? `command:${sample.profile}` : 'command';
  return 'kokoro';
}

function cleanStaleTemps(dir) {
  for (const fn of readdirSync(dir)) {
    const m = fn.match(/\.wav\.tmp(?:\.(\d+)|-(\d+)-\d+\.wav)$/);
    if (!m) continue;
    const pid = +(m[1] || m[2]);
    let alive = false;
    try { process.kill(pid, 0); alive = true; } catch {}
    if (!alive) try { rmSync(join(dir, fn), { force: true }); } catch {}
  }
}

/* ------------------------------------------------------------------ speak */
/* speak every beat of info (Fable.filmInfo); returns { spoken, cached, pruned, seconds, voice, speed, beats, provider, profile, missing } */
export async function speak(outDir, info, providerSpec = null) {
  const provider = providerSpec || { kind: 'kokoro', profile: 'kokoro' };
  const speed = +(info.speed != null ? info.speed : DEFAULT_SPEED);
  if (!Number.isFinite(speed) || speed <= 0 || speed > 4) {
    throw new UsageError(`invalid speed "${info.speed}" in Fable.film | fix: set speed between 0.5 and 2.0`);
  }

  if (provider.kind === 'kokoro') {
    const missing = voiceMissing();
    if (missing.length) return { missing };
    const voice = info.voice || DEFAULT_VOICE;
    if (typeof voice !== 'string' || !voice.trim()) throw new UsageError('invalid voice in Fable.film | fix: set voice (e.g. af_heart)');
    const dir = join(outDir, 'audio');
    mkdirSync(dir, { recursive: true });
    cleanStaleTemps(dir);
    let old = {};
    try { old = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')); } catch {}
    const prevProv = prevProviderLabel(old);
    if (prevProv && prevProv !== 'kokoro') {
      console.log(`voice: audio on disk came from ${prevProv}; re-voicing with kokoro`);
    }
    const known = {};
    for (const e of Object.values(old)) if (e && e.key && e.sec > 0 && e.size > 44) known[e.key] = { sec: e.sec, size: e.size };
    const pronounce = info.pronounce || null;
    const lang = voice.startsWith('b') ? 'en-gb' : 'en-us';
    const jobs = new Map(), index = {};
    let cached = 0;
    for (const s of info.shots) for (const b of s.beats) {
      const text = String(b.say || '').trim();
      if (!text) continue;
      const { segments, spokenText } = speechSegments(text, pronounce);
      if (!segments.length) continue;
      const key = kokoroKeyOf(segments, voice, speed), file = `audio/${key}.wav`, wav = join(dir, key + '.wav');
      index[b.key] = { key, text, spokenText, segments, voice, speed, ver: VOICE_VER, sec: 0, size: 0, file };
      if (validWav(wav)) { cached++; continue; }
      if (!jobs.has(key)) jobs.set(key, { segments, pause: SENTENCE_PAUSE, voice, speed, lang, out: wav });
    }
    await runKokoroSynth([...jobs.values()], voice);

    const retry = new Map();
    let spoken = jobs.size;
    for (const e of Object.values(index)) {
      const wav = join(dir, e.key + '.wav');
      let sz = 0;
      try { sz = statSync(wav).size; } catch {}
      if (jobs.has(e.key)) {
        const v = tryProbe(wav);
        if (!(v > 0)) throw new EnvError(`ffprobe could not read ${wav} | fix: remove ${wav} and run fable voice`);
        e.sec = +v.toFixed(3); e.size = sz;
      } else if (known[e.key] && known[e.key].size === sz) {
        e.sec = known[e.key].sec; e.size = sz;
      } else {
        const v = tryProbe(wav);
        if (v > 0) { e.sec = +v.toFixed(3); e.size = sz; }
        else {
          try { rmSync(wav, { force: true }); } catch {}
          if (!retry.has(e.key)) {
            retry.set(e.key, { segments: e.segments, pause: SENTENCE_PAUSE, voice, speed, lang, out: wav });
            cached = Math.max(0, cached - 1);
          }
        }
      }
    }
    if (retry.size) {
      await runKokoroSynth([...retry.values()], voice);
      spoken += retry.size;
      for (const e of Object.values(index)) {
        if (!retry.has(e.key)) continue;
        const wav = join(dir, e.key + '.wav');
        const v = tryProbe(wav);
        if (!(v > 0)) throw new EnvError(`ffprobe could not read ${wav} | fix: check kokoro and ffmpeg installation`);
        e.sec = +v.toFixed(3); e.size = statSync(wav).size;
      }
    }
    const used = new Set(Object.values(index).map((e) => e.key + '.wav'));
    let pruned = 0;
    for (const fn of readdirSync(dir)) if (/^[0-9a-f]{16}\.wav$/.test(fn) && !used.has(fn)) { rmSync(join(dir, fn)); pruned++; }
    const durations = {}, audio = {};
    let seconds = 0;
    for (const [k, e] of Object.entries(index)) {
      durations[k] = e.sec;
      audio[k] = { file: e.file, text: e.text, spokenText: e.spokenText, voice: e.voice, speed: e.speed, ver: e.ver };
      seconds += e.sec;
    }
    const cfg = { provider: 'kokoro', profile: 'kokoro', voice, speed, ver: VOICE_VER };
    writeAudioOutputs(outDir, dir, info.id, index, durations, audio, pronounce, cfg);
    return { spoken, cached, pruned, seconds, voice, speed, beats: Object.keys(index).length, provider: 'kokoro', profile: 'kokoro' };
  }

  /* External opt-in command provider */
  const dir = join(outDir, 'audio');
  mkdirSync(dir, { recursive: true });
  cleanStaleTemps(dir);
  let old = {};
  try { old = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')); } catch {}
  const prevProv = prevProviderLabel(old);
  const curProv = `command:${provider.profile}`;
  if (prevProv && prevProv !== curProv) {
    console.log(`voice: audio on disk came from ${prevProv}; re-voicing with ${providerNoticeLabel(provider)}`);
  }
  const known = {};
  for (const e of Object.values(old)) if (e && e.key && e.sec > 0 && e.size > 44) known[e.key] = { sec: e.sec, size: e.size };
  const pronounce = info.pronounce || null;
  let filmVoice = null;
  if (typeof info.voice === 'string' && info.voice.trim()) {
    if (isKokoroVoiceId(info.voice)) {
      console.log(`voice ${providerNoticeLabel(provider)}: ignoring Kokoro voice "${info.voice}" from film; using profile default`);
    } else {
      filmVoice = info.voice.trim();
    }
  }
  const effectiveVoice = filmVoice || provider.voice || provider.profile;
  const jobs = new Map(), index = {};
  let cached = 0;
  for (const s of info.shots) for (const b of s.beats) {
    const text = String(b.say || '').trim();
    if (!text) continue;
    const rawText = normalizeRawForSpeech(text, pronounce);
    if (!rawText) continue;
    const key = commandKeyOf(provider, rawText, effectiveVoice), file = `audio/${key}.wav`, wav = join(dir, key + '.wav');
    index[b.key] = {
      key, text, spokenText: rawText,
      provider: 'command', profile: provider.profile, fingerprint: provider.fingerprint,
      voice: effectiveVoice, speed, ver: provider.ver, sec: 0, size: 0, file,
    };
    if (validWav(wav)) { cached++; continue; }
    if (!jobs.has(key)) {
      jobs.set(key, {
        id: b.key, key, scene: s.scene || null, shot: s.id, shotIndex: s.i, beat: b.m,
        rawText, text: rawText, out: wav,
      });
    }
  }
  let meta = null, synthDurs = {}, synthSizes = {};
  if (jobs.size > 0) {
    console.log(`voice ${providerNoticeLabel(provider)}: sending ${jobs.size} beat${jobs.size === 1 ? '' : 's'} to external command`);
    const r = await runCommandSynth(provider, {
      protocol: 1,
      profile: provider.profile,
      filmId: info.id,
      voice: filmVoice,
      pronounce: pronounce || {},
      profileConfig: provider.options || {},
      jobs: [...jobs.values()],
    });
    meta = r.meta;
    synthDurs = r.durations || {};
    synthSizes = r.sizes || {};
  }

  const retry = new Map();
  let spoken = jobs.size;
  for (const [bKey, e] of Object.entries(index)) {
    const wav = join(dir, e.key + '.wav');
    let sz = 0;
    try { sz = statSync(wav).size; } catch {}
    if (jobs.has(e.key)) {
      const v = synthDurs[e.key] > 0 ? synthDurs[e.key] : tryProbe(wav);
      if (!(v > 0)) throw new EnvError(`ffprobe could not read ${wav} after voice provider "${provider.profile}" | fix: check the provider command output`);
      e.sec = +v.toFixed(3); e.size = synthSizes[e.key] || sz;
    } else if (known[e.key] && known[e.key].size === sz) {
      e.sec = known[e.key].sec; e.size = sz;
    } else {
      const v = tryProbe(wav);
      if (v > 0) { e.sec = +v.toFixed(3); e.size = sz; }
      else {
        try { rmSync(wav, { force: true }); } catch {}
        if (!retry.has(e.key)) {
          const shotObj = info.shots.find((sh) => sh.beats.some((bt) => bt.key === bKey));
          const beatObj = shotObj ? shotObj.beats.find((bt) => bt.key === bKey) : null;
          retry.set(e.key, {
            id: bKey, key: e.key, scene: shotObj?.scene || null, shot: shotObj?.id || null,
            shotIndex: shotObj?.i ?? 0, beat: beatObj?.m ?? 0,
            rawText: e.spokenText, text: e.spokenText, out: wav,
          });
          cached = Math.max(0, cached - 1);
        }
      }
    }
  }
  if (retry.size) {
    console.log(`voice ${providerNoticeLabel(provider)}: retrying ${retry.size} beat${retry.size === 1 ? '' : 's'} via external command`);
    const rr = await runCommandSynth(provider, {
      protocol: 1,
      profile: provider.profile,
      filmId: info.id,
      voice: filmVoice,
      pronounce: pronounce || {},
      profileConfig: provider.options || {},
      jobs: [...retry.values()],
    });
    const retryDurs = rr.durations || {}, retrySizes = rr.sizes || {};
    spoken += retry.size;
    for (const e of Object.values(index)) {
      if (!retry.has(e.key)) continue;
      const wav = join(dir, e.key + '.wav');
      const v = retryDurs[e.key] > 0 ? retryDurs[e.key] : tryProbe(wav);
      if (!(v > 0)) throw new EnvError(`ffprobe could not read ${wav} | fix: check voice provider "${provider.profile}" and ffmpeg`);
      e.sec = +v.toFixed(3); e.size = retrySizes[e.key] || statSync(wav).size;
    }
  }

  const used = new Set(Object.values(index).map((e) => e.key + '.wav'));
  let pruned = 0;
  for (const fn of readdirSync(dir)) if (/^[0-9a-f]{16}\.wav$/.test(fn) && !used.has(fn)) { rmSync(join(dir, fn)); pruned++; }
  const durations = {}, audio = {};
  let seconds = 0;
  for (const [k, e] of Object.entries(index)) {
    durations[k] = e.sec;
    audio[k] = {
      file: e.file, text: e.text, spokenText: e.spokenText, voice: e.voice, speed: e.speed, ver: e.ver,
      provider: e.provider, profile: e.profile, fingerprint: e.fingerprint,
    };
    seconds += e.sec;
  }
  const cfg = {
    provider: 'command', profile: provider.profile, fingerprint: provider.fingerprint,
    voice: effectiveVoice, speed, ver: provider.ver,
  };
  writeAudioOutputs(outDir, dir, info.id, index, durations, audio, pronounce, cfg);
  return { spoken, cached, pruned, seconds, voice: effectiveVoice, speed, beats: Object.keys(index).length, provider: 'command', profile: provider.profile, meta };
}

function writeAudioOutputs(outDir, dir, id, index, durations, audio, pronounce, cfg) {
  writeFileSync(join(dir, 'index.json'), JSON.stringify(index, null, 1));
  writeFileSync(join(outDir, 'durations.json'), JSON.stringify(durations, null, 1));
  writeFileSync(
    join(outDir, 'durations.js'),
    `/* written by fable voice: audio seconds and file per beat ("<shotId>.<beat>") */\n` +
    `window.FABLE_DURATIONS = window.FABLE_DURATIONS || {};\nwindow.FABLE_DURATIONS[${JSON.stringify(id)}] = ${JSON.stringify(durations)};\n` +
    `window.FABLE_AUDIO = window.FABLE_AUDIO || {};\nwindow.FABLE_AUDIO[${JSON.stringify(id)}] = ${JSON.stringify(audio)};\n` +
    `window.FABLE_PRONOUNCE = window.FABLE_PRONOUNCE || {};\nwindow.FABLE_PRONOUNCE[${JSON.stringify(id)}] = ${JSON.stringify(pronounceStamp(pronounce))};\n` +
    `window.FABLE_AUDIO_CFG = window.FABLE_AUDIO_CFG || {};\nwindow.FABLE_AUDIO_CFG[${JSON.stringify(id)}] = ${JSON.stringify(cfg)};\n`
  );
}

/* fresh audio only: provider, text, normalization, voice, speed/fingerprint and version match the film and wav is valid */
export function freshDurations(outDir, info, providerSpec = null) {
  const provider = providerSpec || { kind: 'kokoro', profile: 'kokoro' };
  const shots = Array.isArray(info) ? info : info.shots;
  const pronounce = !Array.isArray(info) ? (info.pronounce || null) : null;
  const ixf = join(outDir, 'audio', 'index.json'), durations = {}, files = {}, stale = [], missing = [];
  let ix = {};
  try { ix = JSON.parse(readFileSync(ixf, 'utf8')); } catch {}

  if (provider.kind === 'kokoro') {
    const wantVoice = (!Array.isArray(info) && info.voice) || DEFAULT_VOICE;
    const wantSpeed = +(!Array.isArray(info) && info.speed != null ? info.speed : DEFAULT_SPEED);
    for (const s of shots) for (const b of s.beats) {
      if (!b.say) continue;
      const e = ix[b.key];
      const wav = e && e.file ? join(outDir, e.file) : null;
      const eProvider = (e && e.provider) || 'kokoro';
      const wantSpoken = speechSegments(b.say, pronounce).spokenText;
      const spokenOk = e && e.ver === VOICE_VER && e.spokenText === wantSpoken;
      if (e && e.file && eProvider === 'kokoro' && e.text === b.say && spokenOk && e.voice === wantVoice && Number(e.speed) === wantSpeed && e.sec > 0 && validWav(wav)) {
        durations[b.key] = e.sec; files[b.key] = wav;
      } else if (e && e.file) stale.push(b.key);
      else missing.push(b.key);
    }
    return { durations, files, stale, missing };
  }

  /* command provider freshness */
  const rawFilmVoice = !Array.isArray(info) && typeof info.voice === 'string' && info.voice.trim() ? info.voice.trim() : null;
  const filmVoice = rawFilmVoice && !isKokoroVoiceId(rawFilmVoice) ? rawFilmVoice : null;
  const wantVoice = filmVoice || provider.voice || provider.profile;
  for (const s of shots) for (const b of s.beats) {
    if (!b.say) continue;
    const e = ix[b.key];
    const wav = e && e.file ? join(outDir, e.file) : null;
    const wantSpoken = normalizeRawForSpeech(b.say, pronounce);
    const provOk = e && e.provider === 'command' && e.profile === provider.profile && e.fingerprint === provider.fingerprint && Number(e.ver) === Number(provider.ver);
    if (e && e.file && provOk && e.text === b.say && e.spokenText === wantSpoken && e.voice === wantVoice && e.sec > 0 && validWav(wav)) {
      durations[b.key] = e.sec; files[b.key] = wav;
    } else if (e && e.file) stale.push(b.key);
    else missing.push(b.key);
  }
  return { durations, files, stale, missing };
}
