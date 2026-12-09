import cp from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, getStateDir } from './kit.mjs';
import { encodeWav, readWav, trimSilence } from './audio-sfx.mjs';

export const AUDIO_SAMPLE_RATE = 48000;

export const VOICE_PRESETS = Object.freeze({
  kokoro: { tutor: 'af_heart', warm: 'af_bella', crisp: 'am_michael', british: 'bm_george', host: 'am_michael', guest: 'af_heart' },
  edge: { tutor: 'en-US-AndrewMultilingualNeural', warm: 'en-US-EmmaMultilingualNeural', crisp: 'en-US-BrianMultilingualNeural', british: 'en-GB-RyanNeural', host: 'en-US-AndrewMultilingualNeural', guest: 'en-US-EmmaMultilingualNeural' },
  piper: { tutor: 'en_US-lessac-medium', warm: 'en_US-amy-medium', crisp: 'en_US-ryan-medium', british: 'en_GB-alba-medium', host: 'en_US-lessac-medium', guest: 'en_US-amy-medium' },
  gemini: { tutor: 'Kore', warm: 'Aoede', crisp: 'Charon', british: 'Puck', host: 'Kore', guest: 'Puck' },
  openai: { tutor: 'coral', warm: 'sage', crisp: 'ash', british: 'fable', host: 'coral', guest: 'ash' },
  elevenlabs: { tutor: '21m00Tcm4TlvDq8ikWAM', warm: 'EXAVITQu4vr4xnSDxMaL', crisp: 'ErXwobaYiN019PkySvjV', british: 'onwK4e9ZLuTAKqWW03F9', host: 'ErXwobaYiN019PkySvjV', guest: '21m00Tcm4TlvDq8ikWAM' },
  say: { tutor: 'Daniel', warm: 'Samantha', crisp: 'Daniel', british: 'Daniel', host: 'Daniel', guest: 'Samantha' },
  espeak: { tutor: 'en-us', warm: 'en-us+f3', crisp: 'en-us', british: 'en-gb', host: 'en-us', guest: 'en-gb+f3' },
});

export const PRESET_NAMES = Object.freeze(['tutor', 'warm', 'crisp', 'british', 'host', 'guest']);
export const ALL_ENGINES = Object.freeze(['kokoro', 'edge', 'say', 'piper', 'gemini', 'openai', 'elevenlabs', 'espeak']);

function inkpressHome() {
  return process.env.INKPRESS_HOME ? path.resolve(process.env.INKPRESS_HOME) : path.join(os.homedir(), '.inkpress');
}

/** Resolve the SHA-256 audio cache dir (`cacheDir` override > `INKPRESS_STATE_DIR` > `INKPRESS_HOME` > `~/.inkpress/state/audio-cache`). */
export function getAudioCacheDir(cacheDirOverride = '') {
  if (typeof cacheDirOverride === 'string' && cacheDirOverride.trim()) {
    return path.resolve(cacheDirOverride);
  }
  if (process.env.INKPRESS_STATE_DIR && process.env.INKPRESS_STATE_DIR.trim()) {
    return path.join(path.resolve(process.env.INKPRESS_STATE_DIR), 'audio-cache');
  }
  if (process.env.INKPRESS_HOME && process.env.INKPRESS_HOME.trim()) {
    return path.join(path.resolve(process.env.INKPRESS_HOME), 'state', 'audio-cache');
  }
  return path.join(getStateDir(), 'audio-cache');
}

function hasCmd(cmd) {
  const res = cp.spawnSync('sh', ['-c', 'command -v "$1"', '_', cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return res.status === 0 ? res.stdout.trim() : null;
}

function getKokoroPaths() {
  const base = inkpressHome();
  const venvPy = process.env.INKPRESS_KOKORO_PYTHON || path.join(base, 'venvs', 'kokoro', 'bin', 'python');
  const modelDir = process.env.INKPRESS_KOKORO_DIR || path.join(base, 'models', 'kokoro');
  const model = path.join(modelDir, 'kokoro-v1.0.onnx');
  const voices = path.join(modelDir, 'voices-v1.0.bin');
  const script = path.join(ROOT, 'tools', 'kokoro_synth.py');
  return { venvPy, modelDir, model, voices, script };
}

function getPiperPaths() {
  const base = inkpressHome();
  const venvBin = path.join(base, 'venvs', 'piper', 'bin', 'piper');
  const bin = fs.existsSync(venvBin) ? venvBin : hasCmd('piper');
  const modelDir = process.env.INKPRESS_PIPER_DIR || path.join(base, 'models', 'piper');
  let models = [];
  if (fs.existsSync(modelDir)) {
    models = fs.readdirSync(modelDir).filter((f) => f.endsWith('.onnx')).map((f) => path.join(modelDir, f));
  }
  return { venvBin, bin, modelDir, models };
}

/** Detect installed TTS engines, model files, ffmpeg, and BYOK API key booleans (never values). */
export function detectEngines() {
  const kok = getKokoroPaths();
  const pip = getPiperPaths();
  const edgeBin = hasCmd('edge-tts');
  const espeakBin = hasCmd('espeak-ng') || hasCmd('espeak');
  const ffmpegBin = hasCmd('ffmpeg');
  const ffprobeBin = hasCmd('ffprobe');
  const isDarwin = process.platform === 'darwin';
  const sayBin = isDarwin ? hasCmd('say') : null;

  return {
    ffmpeg: Boolean(ffmpegBin),
    ffprobe: Boolean(ffprobeBin),
    kokoro: {
      available: fs.existsSync(kok.venvPy) && fs.existsSync(kok.model) && fs.existsSync(kok.voices) && fs.existsSync(kok.script),
      offline: true,
      python: fs.existsSync(kok.venvPy) ? kok.venvPy : null,
      modelDir: kok.modelDir,
    },
    edge: {
      available: Boolean(edgeBin),
      offline: false,
      bin: edgeBin,
    },
    piper: {
      available: Boolean(pip.bin) && pip.models.length > 0,
      offline: true,
      bin: pip.bin,
      models: pip.models.map((m) => path.basename(m, '.onnx')),
      modelDir: pip.modelDir,
    },
    say: {
      available: Boolean(sayBin),
      offline: true,
    },
    gemini: {
      available: Boolean(process.env.GEMINI_API_KEY),
      offline: false,
      keySet: Boolean(process.env.GEMINI_API_KEY),
    },
    openai: {
      available: Boolean(process.env.OPENAI_API_KEY),
      offline: false,
      keySet: Boolean(process.env.OPENAI_API_KEY),
    },
    elevenlabs: {
      available: Boolean(process.env.ELEVENLABS_API_KEY),
      offline: false,
      keySet: Boolean(process.env.ELEVENLABS_API_KEY),
    },
    espeak: {
      available: Boolean(espeakBin),
      offline: true,
      bin: espeakBin,
    },
  };
}

/** Resolve local-first engine priority: kokoro -> say -> piper -> espeak (network/BYOK engines are opt-in only). */
export function resolveEngine({ engine = 'auto', offline = false, profile = null } = {}) {
  const det = detectEngines();
  const req = engine || profile?.audioEngine || 'auto';

  if (req !== 'auto') {
    if (!ALL_ENGINES.includes(req)) {
      throw new Error(`Unknown audio engine "${req}" | fix: use auto, ${ALL_ENGINES.join(', ')}`);
    }
    if (offline && !det[req]?.offline) {
      throw new Error(`Engine "${req}" requires network access, which conflicts with --offline | fix: use kokoro, piper, or espeak`);
    }
    if (!det[req]?.available) {
      if (req === 'kokoro' || req === 'piper') {
        throw new Error(`Local engine "${req}" is not installed | fix: run ink audio setup ${req}`);
      }
      if (req === 'gemini' || req === 'openai' || req === 'elevenlabs') {
        const envName = req === 'gemini' ? 'GEMINI_API_KEY' : req === 'openai' ? 'OPENAI_API_KEY' : 'ELEVENLABS_API_KEY';
        throw new Error(`Engine "${req}" needs ${envName} set in your environment | fix: export ${envName} or use --engine auto`);
      }
      throw new Error(`Audio engine "${req}" is unavailable on this host | fix: run ink audio doctor`);
    }
    return { engine: req, detected: det, fallbackWarn: null };
  }

  const order = ['kokoro', 'say', 'piper', 'espeak'];

  for (const candidate of order) {
    if (det[candidate]?.available) {
      const fallbackWarn = candidate === 'espeak'
        ? 'using espeak robotic fallback (run `ink audio setup kokoro` for local neural voices, or pass `--engine edge` explicitly)'
        : null;
      return { engine: candidate, detected: det, fallbackWarn };
    }
  }
  throw new Error('No local TTS engine found on this host | fix: run `ink audio setup kokoro` or install espeak-ng');
}

export function resolveVoice(presetOrVoice, engine) {
  const table = VOICE_PRESETS[engine] || VOICE_PRESETS.espeak;
  const raw = String(presetOrVoice || 'tutor').trim() || 'tutor';
  const lower = raw.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(table, raw)) return table[raw];
  if (Object.prototype.hasOwnProperty.call(table, lower)) return table[lower];
  return raw;
}

function ffmpegTo48kWav(inputPath, outputWav) {
  const res = cp.spawnSync('ffmpeg', [
    '-v', 'error', '-y', '-i', inputPath,
    '-ac', '1', '-ar', String(AUDIO_SAMPLE_RATE),
    '-c:a', 'pcm_s16le', outputWav,
  ], { encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`ffmpeg audio decode failed: ${res.stderr || res.status}`);
  }
}

function finalizeWavAndCache(rawWavOrMedia, cacheWavPath) {
  const tmpWav = `${cacheWavPath}.tmp.${process.pid}.wav`;
  ffmpegTo48kWav(rawWavOrMedia, tmpWav);
  const { samples } = readWav(tmpWav);
  fs.rmSync(tmpWav, { force: true });
  const trimmed = trimSilence(samples, Math.round(AUDIO_SAMPLE_RATE * 0.05), -50);
  const finalSamples = trimmed.length > 0 ? trimmed : samples;
  const buf = encodeWav(finalSamples, AUDIO_SAMPLE_RATE);
  fs.mkdirSync(path.dirname(cacheWavPath), { recursive: true });
  fs.writeFileSync(cacheWavPath, buf);
  return {
    wavPath: cacheWavPath,
    samples: finalSamples,
    sampleRate: AUDIO_SAMPLE_RATE,
    durationSec: finalSamples.length / AUDIO_SAMPLE_RATE,
  };
}

function runEdgeSync(text, voiceId, rate, outMp3) {
  const pct = Math.round((Number(rate || 1.0) - 1.0) * 100);
  const rateArg = `${pct >= 0 ? '+' : ''}${pct}%`;
  const res = cp.spawnSync('edge-tts', [
    '--voice', voiceId,
    `--rate=${rateArg}`,
    '--text', text,
    '--write-media', outMp3,
  ], { encoding: 'utf8', timeout: 60000 });
  if (res.status !== 0) {
    throw new Error(`edge-tts failed: ${res.stderr || res.stdout || res.status}`);
  }
}

function runPiperSync(text, voiceId, rate, outWav, det) {
  const pip = getPiperPaths();
  let modelFile = pip.models.find((m) => path.basename(m, '.onnx') === voiceId);
  if (!modelFile && pip.models.length > 0) modelFile = pip.models[0];
  if (!modelFile) throw new Error(`No Piper .onnx model found in ${det.piper.modelDir}`);
  const lenScale = (1.0 / Math.max(0.5, Math.min(2.0, Number(rate || 1.0)))).toFixed(3);
  const res = cp.spawnSync(det.piper.bin, [
    '--model', modelFile,
    '--length_scale', lenScale,
    '--output_file', outWav,
  ], { input: text, encoding: 'utf8', timeout: 60000 });
  if (res.status !== 0) {
    throw new Error(`piper failed: ${res.stderr || res.status}`);
  }
}

function runEspeakSync(text, voiceId, rate, outWav, det) {
  const wpm = Math.max(80, Math.min(320, Math.round(155 * Number(rate || 1.0))));
  const res = cp.spawnSync(det.espeak.bin, [
    '-v', voiceId || 'en-us',
    '-s', String(wpm),
    '-w', outWav,
    text,
  ], { encoding: 'utf8', timeout: 30000 });
  if (res.status !== 0) {
    throw new Error(`espeak failed: ${res.stderr || res.status}`);
  }
}

function runSaySync(text, voiceId, rate, outAiff) {
  const wpm = Math.max(90, Math.min(300, Math.round(170 * Number(rate || 1.0))));
  const res = cp.spawnSync('say', ['-v', voiceId || 'Daniel', '-r', String(wpm), '-o', outAiff, text], { encoding: 'utf8', timeout: 60000 });
  if (res.status !== 0) {
    throw new Error(`say failed: ${res.stderr || res.status}`);
  }
}

async function runGeminiTts(text, voiceId, outWav) {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.INKPRESS_GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const body = {
    contents: [{ parts: [{ text }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceId || 'Kore' } },
      },
    },
  };
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': key,
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    throw new Error(`Gemini TTS HTTP ${resp.status}: ${(await resp.text()).slice(0, 240)}`);
  }
  const data = await resp.json();
  const part = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
  if (!part) throw new Error('Gemini TTS returned no audio data');
  const pcmBuf = Buffer.from(part.inlineData.data, 'base64');
  const samples = new Int16Array(pcmBuf.buffer, pcmBuf.byteOffset, Math.floor(pcmBuf.byteLength / 2));
  fs.writeFileSync(outWav, encodeWav(samples, 24000));
}

async function runOpenAiTts(text, voiceId, rate, outMp3) {
  const key = process.env.OPENAI_API_KEY;
  const model = process.env.INKPRESS_OPENAI_TTS_MODEL || 'gpt-4o-mini-tts';
  const resp = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      voice: voiceId || 'coral',
      input: text,
      speed: Number(rate || 1.0),
      instructions: 'Speak clearly and warmly, like a sharp technical tutor.',
      response_format: 'mp3',
    }),
  });
  if (!resp.ok) {
    throw new Error(`OpenAI TTS HTTP ${resp.status}: ${(await resp.text()).slice(0, 240)}`);
  }
  fs.writeFileSync(outMp3, Buffer.from(await resp.arrayBuffer()));
}

async function runElevenLabsTts(text, voiceId, outMp3) {
  const key = process.env.ELEVENLABS_API_KEY;
  const vid = voiceId || '21m00Tcm4TlvDq8ikWAM';
  const resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(vid)}`, {
    method: 'POST',
    headers: {
      'xi-api-key': key,
      'Content-Type': 'application/json',
      'Accept': 'audio/mpeg',
    },
    body: JSON.stringify({
      text,
      model_id: 'eleven_flash_v2_5',
    }),
  });
  if (!resp.ok) {
    throw new Error(`ElevenLabs TTS HTTP ${resp.status}: ${(await resp.text()).slice(0, 240)}`);
  }
  fs.writeFileSync(outMp3, Buffer.from(await resp.arrayBuffer()));
}

/** Synthesize a batch of utterances using SHA-256 cache under stateDir/audio-cache. */
export async function synthesizeBatch(items, opts = {}) {
  const {
    engine: reqEngine = 'auto',
    voice: defaultVoice = 'tutor',
    rate: defaultRate = 1.0,
    offline = false,
    profile = null,
    cacheDir: cacheDirOpt,
    sampleRate = AUDIO_SAMPLE_RATE,
    synth = null,
  } = opts;

  const cacheDir = getAudioCacheDir(cacheDirOpt);
  const targetSampleRate = Number(sampleRate) > 0 ? Number(sampleRate) : AUDIO_SAMPLE_RATE;
  const useCustomSynth = typeof synth === 'function';

  let engine;
  let detected = null;
  let fallbackWarn = null;
  if (useCustomSynth) {
    engine = reqEngine === 'auto' ? 'mock' : reqEngine;
  } else {
    ({ engine, detected, fallbackWarn } = resolveEngine({ engine: reqEngine, offline, profile }));
  }
  fs.mkdirSync(cacheDir, { recursive: true });

  const fallbackRate = Number.isFinite(Number(defaultRate)) && Number(defaultRate) > 0 ? Number(defaultRate) : 1.0;

  const prepared = items.map((it, idx) => {
    const text = String(it.spoken || it.text || '').trim();
    const itemRateRaw = it.rate != null ? Number(it.rate) : NaN;
    const rate = Number.isFinite(itemRateRaw) && itemRateRaw > 0 ? itemRateRaw : fallbackRate;
    const rawVoice = it.voice || defaultVoice;
    let voiceId = VOICE_PRESETS[engine] ? resolveVoice(rawVoice, engine) : resolveVoice(rawVoice, 'kokoro');
    if (engine === 'piper' && detected && Array.isArray(detected.piper.models) && detected.piper.models.length > 0 && !detected.piper.models.includes(voiceId)) {
      const actual = detected.piper.models[0];
      if (!fallbackWarn) fallbackWarn = `piper voice "${voiceId}" not installed; using "${actual}"`;
      voiceId = actual;
    }
    const hash = crypto.createHash('sha256').update(JSON.stringify({
      v: 1, engine, voiceId, rate, text, sampleRate: targetSampleRate,
    })).digest('hex');
    const cacheWavPath = path.join(cacheDir, `${hash}.wav`);
    return { idx, text, rate, voiceId, hash, cacheWavPath };
  });

  const results = new Array(prepared.length);
  const uncached = [];
  const uncachedByHash = new Map();

  for (const p of prepared) {
    if (fs.existsSync(p.cacheWavPath)) {
      const wav = readWav(p.cacheWavPath);
      const sr = wav.sampleRate || targetSampleRate;
      results[p.idx] = {
        wavPath: p.cacheWavPath,
        samples: wav.samples,
        sampleRate: sr,
        durationSec: wav.samples.length / sr,
        voice: p.voiceId,
        cached: true,
      };
    } else if (uncachedByHash.has(p.hash)) {
      uncachedByHash.get(p.hash).indices.push(p.idx);
    } else {
      const entry = { item: p, indices: [p.idx] };
      uncachedByHash.set(p.hash, entry);
      uncached.push(entry);
    }
  }

  const assignUncachedResult = (entry, fin) => {
    for (let i = 0; i < entry.indices.length; i++) {
      results[entry.indices[i]] = { ...fin, cached: i > 0 };
    }
  };

  if (uncached.length > 0) {
    if (useCustomSynth) {
      for (let k = 0; k < uncached.length; k++) {
        const entry = uncached[k];
        const p = entry.item;
        const synthRes = await synth({
          text: p.text,
          voice: p.voiceId,
          rate: p.rate,
          engine,
          sampleRate: targetSampleRate,
          index: p.idx,
        });
        const rawSamples = synthRes instanceof Int16Array
          ? synthRes
          : Int16Array.from(synthRes?.samples || []);
        const itemSr = Number(synthRes?.sampleRate) > 0 ? Number(synthRes.sampleRate) : targetSampleRate;
        const itemVoice = synthRes?.voice || p.voiceId;
        const tmpCache = `${p.cacheWavPath}.tmp.${process.pid}.${k}`;
        fs.writeFileSync(tmpCache, encodeWav(rawSamples, itemSr));
        fs.renameSync(tmpCache, p.cacheWavPath);
        assignUncachedResult(entry, {
          wavPath: p.cacheWavPath,
          samples: rawSamples,
          sampleRate: itemSr,
          durationSec: rawSamples.length / itemSr,
          voice: itemVoice,
        });
      }
    } else {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-audio-synth-'));
      try {
        if (engine === 'kokoro') {
          const kok = getKokoroPaths();
          const jobs = uncached.map((entry, k) => ({
            text: entry.item.text,
            voice: entry.item.voiceId,
            speed: entry.item.rate,
            lang: entry.item.voiceId.startsWith('b') ? 'en-gb' : 'en-us',
            out: path.join(tmpDir, `k_${k}.wav`),
          }));
          const res = cp.spawnSync(kok.venvPy, [kok.script], {
            input: JSON.stringify({ model: kok.model, voices: kok.voices, jobs }),
            encoding: 'utf8',
            timeout: 300000,
          });
          if (res.status !== 0) {
            throw new Error(`kokoro_synth.py failed: ${res.stderr || res.stdout || res.status}`);
          }
          for (let k = 0; k < uncached.length; k++) {
            const entry = uncached[k];
            const fin = finalizeWavAndCache(jobs[k].out, entry.item.cacheWavPath);
            assignUncachedResult(entry, { ...fin, voice: entry.item.voiceId });
          }
        } else {
          for (let k = 0; k < uncached.length; k++) {
            const entry = uncached[k];
            const p = entry.item;
            let rawPath;
            if (engine === 'edge') {
              rawPath = path.join(tmpDir, `e_${k}.mp3`);
              runEdgeSync(p.text, p.voiceId, p.rate, rawPath);
            } else if (engine === 'piper') {
              rawPath = path.join(tmpDir, `p_${k}.wav`);
              runPiperSync(p.text, p.voiceId, p.rate, rawPath, detected);
            } else if (engine === 'espeak') {
              rawPath = path.join(tmpDir, `s_${k}.wav`);
              runEspeakSync(p.text, p.voiceId, p.rate, rawPath, detected);
            } else if (engine === 'say') {
              rawPath = path.join(tmpDir, `m_${k}.aiff`);
              runSaySync(p.text, p.voiceId, p.rate, rawPath);
            } else if (engine === 'gemini') {
              rawPath = path.join(tmpDir, `g_${k}.wav`);
              await runGeminiTts(p.text, p.voiceId, rawPath);
            } else if (engine === 'openai') {
              rawPath = path.join(tmpDir, `o_${k}.mp3`);
              await runOpenAiTts(p.text, p.voiceId, p.rate, rawPath);
            } else if (engine === 'elevenlabs') {
              rawPath = path.join(tmpDir, `l_${k}.mp3`);
              await runElevenLabsTts(p.text, p.voiceId, rawPath);
            }
            const fin = finalizeWavAndCache(rawPath, p.cacheWavPath);
            assignUncachedResult(entry, { ...fin, voice: p.voiceId });
          }
        }
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    }
  }

  return { engine, fallbackWarn, items: results };
}

/** Encode a 48 kHz WAV file into mp3/m4a/wav with optional EBU R128 loudness normalization. */
export function encodeAudioFile(wavPath, outPath, { format, bitrate = '96k', normalize = true } = {}) {
  const fmt = (format || path.extname(outPath).replace(/^\./, '') || 'mp3').toLowerCase();
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const { samples, sampleRate } = readWav(wavPath);
  const dur = samples.length / sampleRate;
  const afArgs = normalize && dur >= 0.6 ? ['-af', 'loudnorm=I=-16:TP=-1.5:LRA=11'] : [];

  const args = ['-y', '-loglevel', 'error', '-i', wavPath, '-ac', '1', '-ar', String(AUDIO_SAMPLE_RATE), ...afArgs];
  if (fmt === 'mp3') {
    args.push('-f', 'mp3', '-c:a', 'libmp3lame', '-b:a', bitrate, outPath);
  } else if (fmt === 'm4a' || fmt === 'aac') {
    args.push('-f', 'mp4', '-c:a', 'aac', '-b:a', bitrate, outPath);
  } else if (fmt === 'wav') {
    args.push('-f', 'wav', '-c:a', 'pcm_s16le', outPath);
  } else {
    throw new Error(`Unsupported audio output format "${fmt}" (use mp3, wav, m4a, or card)`);
  }

  const res = cp.spawnSync('ffmpeg', args, { encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`ffmpeg audio encode failed: ${res.stderr || res.status}`);
  }
  return outPath;
}

/** Encode mono PCM samples into a compact base64 MP3 data URI for zero-external-URL HTML bundles. */
export function wavSamplesToMp3DataUri(samples, sampleRate = AUDIO_SAMPLE_RATE, bitrate = '64k') {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-mp3-uri-'));
  try {
    const wavPath = path.join(tmpDir, 'in.wav');
    const mp3Path = path.join(tmpDir, 'out.mp3');
    fs.writeFileSync(wavPath, encodeWav(samples, sampleRate));
    encodeAudioFile(wavPath, mp3Path, { format: 'mp3', bitrate, normalize: true });
    const b64 = fs.readFileSync(mp3Path).toString('base64');
    return `data:audio/mpeg;base64,${b64}`;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function downloadFileSync(urls, dst) {
  if (fs.existsSync(dst) && fs.statSync(dst).size > 1024) return;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const tmp = `${dst}.part`;
  for (const u of urls) {
    const res = cp.spawnSync('curl', ['-fSL', '--retry', '3', '-o', tmp, u], { encoding: 'utf8', timeout: 300000 });
    if (res.status === 0 && fs.existsSync(tmp)) {
      fs.renameSync(tmp, dst);
      return;
    }
    fs.rmSync(tmp, { force: true });
  }
  throw new Error(`Failed downloading ${path.basename(dst)}`);
}

/** One-time isolated setup for kokoro or piper into ~/.inkpress/{venvs,models}/. */
export function setupEngine(name) {
  if (!['kokoro', 'piper'].includes(name)) {
    throw new Error(`setup supports "kokoro" or "piper", got ${JSON.stringify(name)}`);
  }
  const base = inkpressHome();
  const venvDir = path.join(base, 'venvs', name);
  const uv = hasCmd('uv');
  const pyVenv = path.join(venvDir, 'bin', 'python');

  if (!fs.existsSync(pyVenv)) {
    if (uv) {
      const r = cp.spawnSync(uv, ['venv', venvDir, '--python', '3.12'], { encoding: 'utf8' });
      if (r.status !== 0) cp.execFileSync(uv, ['venv', venvDir], { stdio: 'inherit' });
    } else {
      cp.execFileSync('python3', ['-m', 'venv', venvDir], { stdio: 'inherit' });
    }
  }

  const pipInstall = (pkgs) => {
    if (uv) {
      cp.execFileSync(uv, ['pip', 'install', '--python', pyVenv, ...pkgs], { stdio: 'inherit' });
    } else {
      cp.execFileSync(pyVenv, ['-m', 'pip', 'install', ...pkgs], { stdio: 'inherit' });
    }
  };

  if (name === 'kokoro') {
    pipInstall(['kokoro-onnx', 'soundfile']);
    const kok = getKokoroPaths();
    downloadFileSync([
      'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx',
      'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx',
    ], kok.model);
    downloadFileSync([
      'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin',
      'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin',
    ], kok.voices);
    return { engine: 'kokoro', venvDir, modelDir: kok.modelDir };
  }

  pipInstall(['piper-tts']);
  const pip = getPiperPaths();
  const baseUrl = 'https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/lessac/medium';
  downloadFileSync([`${baseUrl}/en_US-lessac-medium.onnx`], path.join(pip.modelDir, 'en_US-lessac-medium.onnx'));
  downloadFileSync([`${baseUrl}/en_US-lessac-medium.onnx.json`], path.join(pip.modelDir, 'en_US-lessac-medium.onnx.json'));
  return { engine: 'piper', venvDir, modelDir: pip.modelDir };
}
