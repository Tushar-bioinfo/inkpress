import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, loadKit, loadProfile } from './kit.mjs';
import { loadLessonInput, lintLesson, formatLintLines } from './lesson-lint.mjs';
import { runLesson } from './lesson.mjs';
import { formatVtt, normalizeForSpeech, parseScriptInput } from './audio-text.mjs';
import { assembleTimeline, encodeWav } from './audio-sfx.mjs';
import {
  AUDIO_SAMPLE_RATE,
  PRESET_NAMES,
  VOICE_PRESETS,
  detectEngines,
  encodeAudioFile,
  resolveEngine,
  resolveVoice,
  setupEngine,
  synthesizeBatch,
  wavSamplesToMp3DataUri,
} from './audio-engines.mjs';
import { buildAudioCardHtml } from './audio-card.mjs';

function relDisplay(absPath) {
  const rel = path.relative(process.cwd(), absPath);
  return rel && !rel.startsWith('..') ? rel : absPath;
}

export function sidecarPath(filePath, newExt) {
  const p = path.parse(path.resolve(filePath));
  return path.join(p.dir, `${p.name}${newExt}`);
}

function defaultOutDir() {
  return path.resolve(process.cwd()) === ROOT ? path.join(ROOT, 'out') : path.join(process.cwd(), 'ink-out');
}

function resolveSpeakOut(outFlag, format, stem = 'audio') {
  const ext = format === 'card' ? 'html' : format;
  if (!outFlag) return path.join(defaultOutDir(), `${stem}.${ext}`);
  const abs = path.resolve(outFlag);
  if (outFlag.endsWith('/') || outFlag.endsWith(path.sep) || (fs.existsSync(abs) && fs.statSync(abs).isDirectory())) {
    return path.join(abs, `${stem}.${ext}`);
  }
  return abs;
}

function inferSpeakFormat(flags) {
  if (flags.format) return String(flags.format).toLowerCase();
  if (flags.out) {
    const ext = path.extname(flags.out).toLowerCase();
    if (ext === '.html' || ext === '.htm') return 'card';
    if (ext === '.wav') return 'wav';
    if (ext === '.m4a') return 'm4a';
    if (ext === '.mp3') return 'mp3';
  }
  return 'mp3';
}

function readStdinIfPiped() {
  if (process.stdin.isTTY) return '';
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

export function probeDurationSec(filePath) {
  const res = cp.spawnSync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1', filePath,
  ], { encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`ffprobe failed for ${filePath}: ${res.stderr || res.status}`);
  }
  return Number(res.stdout.trim()) || 0;
}

/** Synthesize per-beat audio for a lesson spec and return timings, clips, and combined WAV. */
export async function synthesizeLessonAudio(spec, flags = {}) {
  const profile = loadProfile();
  const engine = flags.engine || spec.audio?.engine || profile.audioEngine || 'auto';
  const voice = flags.voice || spec.audio?.voice || profile.audioVoice || 'tutor';
  const rate = Number(flags.rate || spec.audio?.rate || profile.audioRate || 1.0) || 1.0;
  const sfxMode = String(flags.sfx || spec.audio?.sfx || profile.audioSfx || 'subtle').toLowerCase();
  const pronounce = spec.pronounce || {};
  const beats = Array.isArray(spec.beats) ? spec.beats : [];

  const items = [];
  const beatMap = [];
  for (let k = 0; k < beats.length; k++) {
    const b = beats[k];
    const rawText = String(b.narration || b.say || '').trim();
    const spoken = normalizeForSpeech(rawText, pronounce);
    if (!spoken) {
      beatMap.push({ k, hasAudio: false, rawText: '', spoken: '', lead: 0, hold: 0 });
      continue;
    }
    const lead = Number.isFinite(Number(b.audioLead)) ? Math.max(0, Number(b.audioLead)) : 0.35;
    const hold = Number.isFinite(Number(b.audioHold)) ? Math.max(0.15, Number(b.audioHold)) : 0.65;
    const idx = items.length;
    items.push({ text: rawText, spoken, voice: b.voice || voice, rate });
    beatMap.push({ k, hasAudio: true, idx, rawText, spoken, lead, hold });
  }

  const batch = items.length > 0
    ? await synthesizeBatch(items, { engine, voice, rate, offline: Boolean(flags.offline), profile })
    : { engine: 'none', fallbackWarn: null, items: [] };

  const timings = [];
  const beatClips = [];
  let cachedCount = 0;

  for (const bm of beatMap) {
    if (!bm.hasAudio) {
      timings.push({ k: bm.k, minDur: 0, audioDur: 0, lead: 0, hold: 0 });
      beatClips.push({ k: bm.k, dur: 0, dataUri: null, text: '', spoken: '' });
      continue;
    }
    const synth = batch.items[bm.idx];
    if (synth.cached) cachedCount++;
    const audioDur = synth.durationSec;
    const minDur = bm.lead + audioDur + bm.hold;
    timings.push({ k: bm.k, minDur: Number(minDur.toFixed(3)), audioDur: Number(audioDur.toFixed(3)), lead: bm.lead, hold: bm.hold });
    beatClips.push({
      k: bm.k,
      lead: bm.lead,
      hold: bm.hold,
      dur: Number(audioDur.toFixed(3)),
      samples: synth.samples,
      text: bm.rawText,
      spoken: bm.spoken,
      voice: synth.voice,
      dataUri: flags.embedDataUri ? wavSamplesToMp3DataUri(synth.samples, AUDIO_SAMPLE_RATE, '64k') : null,
    });
  }

  return {
    engine: batch.engine,
    voice: resolveVoice(voice, batch.engine === 'none' ? 'espeak' : batch.engine),
    fallbackWarn: batch.fallbackWarn,
    sfxMode,
    cachedCount,
    totalClips: items.length,
    timings,
    beatClips,
  };
}

/** Assemble 48kHz WAV timeline + optional SFX + VTT cues from measured Chrome beat timings. */
export function buildLessonTimelineAudio(chromeBeats, lessonAudio, { sfxMode = 'off' } = {}) {
  const totalSec = chromeBeats.length ? chromeBeats[chromeBeats.length - 1].t1 : 0;
  const totalSamples = Math.max(1, Math.round(totalSec * AUDIO_SAMPLE_RATE));
  const clips = [];
  const sfx = [];
  const cues = [];

  for (let k = 0; k < chromeBeats.length; k++) {
    const cb = chromeBeats[k];
    const bc = lessonAudio.beatClips[k];
    if (sfxMode === 'subtle') {
      if (k > 0) {
        sfx.push({ kind: 'tick', startSample: Math.round(cb.t0 * AUDIO_SAMPLE_RATE), gain: 0.7 });
      }
      if (Array.isArray(cb.pauses) && cb.pauses.length > 0) {
        sfx.push({ kind: 'ponder', startSample: Math.round(cb.pauses[0] * AUDIO_SAMPLE_RATE), gain: 0.8 });
      }
      if (k === chromeBeats.length - 1) {
        const chimeAt = Math.max(cb.t0 + 0.2, cb.t1 - 0.55);
        sfx.push({ kind: 'chime', startSample: Math.round(chimeAt * AUDIO_SAMPLE_RATE), gain: 0.85 });
      }
    }
    if (bc && bc.samples) {
      const startSec = cb.t0 + (bc.lead ?? 0.35);
      const startSample = Math.round(startSec * AUDIO_SAMPLE_RATE);
      clips.push({ samples: bc.samples, startSample, gain: 1.0 });
      cues.push({
        startSec,
        endSec: startSec + bc.dur,
        text: bc.text,
      });
    }
  }

  const samples = assembleTimeline({ sampleRate: AUDIO_SAMPLE_RATE, totalSamples, clips, sfx });
  return { wavBuffer: encodeWav(samples, AUDIO_SAMPLE_RATE), cues, totalSec: samples.length / AUDIO_SAMPLE_RATE };
}

/** Mux an MP4 video with WAV/audio, automatically extending the last frame with tpad if audio is longer. */
export function muxVideoWithAudio({ videoPath, audioPath, outPath, fit = 'pad' }) {
  const vidDur = probeDurationSec(videoPath);
  const audDur = probeDurationSec(audioPath);
  const delta = Math.max(0, audDur - vidDur);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tmpOut = `${outPath}.mux.${process.pid}.mp4`;

  const args = ['-y', '-loglevel', 'error', '-i', videoPath, '-i', audioPath];
  if (fit === 'pad' && delta > 0.05) {
    args.push(
      '-vf', `tpad=stop_mode=clone:stop_duration=${(delta + 0.15).toFixed(3)}`,
      '-c:v', 'libx264', '-profile:v', 'high', '-crf', '18', '-preset', 'fast', '-pix_fmt', 'yuv420p',
    );
  } else {
    args.push('-c:v', 'copy');
  }
  args.push(
    '-c:a', 'aac', '-ar', String(AUDIO_SAMPLE_RATE), '-ac', '1', '-b:a', '96k',
    '-map', '0:v:0', '-map', '1:a:0',
  );
  if (fit === 'trim') args.push('-shortest');
  args.push('-movflags', '+faststart', tmpOut);

  const res = cp.spawnSync('ffmpeg', args, { encoding: 'utf8' });
  if (res.status !== 0) {
    fs.rmSync(tmpOut, { force: true });
    throw new Error(`ffmpeg mux failed: ${res.stderr || res.status}`);
  }
  fs.renameSync(tmpOut, outPath);
  return { outPath, videoDur: vidDur, audioDur: audDur, finalDur: probeDurationSec(outPath), paddedSec: delta > 0.05 && fit === 'pad' ? delta + 0.15 : 0 };
}

/** Synthesize inline/file/dialogue speech + subtle SFX to an audio file or HTML card, with optional VTT/manifest sidecars. */
export async function synthesizeSpeechToFile({
  text = '',
  file = '',
  dialogue = false,
  pronounce = {},
  engine,
  voice,
  rate,
  sfx,
  offline = false,
  format = 'mp3',
  bitrate = '96k',
  normalize = true,
  outPath,
  look,
  pal,
  title,
  captions = false,
  captionOutPath = '',
  manifest = false,
  manifestOutPath = '',
  profile: passedProfile,
} = {}) {
  const profile = passedProfile || loadProfile();
  const script = parseScriptInput({ text, file, dialogue: Boolean(dialogue), pronounce });
  const reqEngine = engine || script.engine || profile.audioEngine || 'auto';
  const reqVoice = voice || script.voice || (script.isDialogue ? 'host' : profile.audioVoice || 'tutor');
  const reqRate = Number(rate || script.rate || profile.audioRate || 1.0) || 1.0;
  const sfxMode = String(sfx || script.sfx || profile.audioSfx || 'subtle').toLowerCase();

  const batch = await synthesizeBatch(script.segments, {
    engine: reqEngine,
    voice: reqVoice,
    rate: reqRate,
    offline: Boolean(offline),
    profile,
  });

  const clips = [];
  const sfxEvents = [];
  const cues = [];
  let cursorSec = 0;

  if (sfxMode === 'subtle') {
    sfxEvents.push({ kind: 'pop', startSample: 0, gain: 0.7 });
    cursorSec = 0.06;
  }

  for (let i = 0; i < script.segments.length; i++) {
    const seg = script.segments[i];
    const synth = batch.items[i];
    if (i > 0 && sfxMode === 'subtle') {
      sfxEvents.push({ kind: 'tick', startSample: Math.round(Math.max(0, cursorSec - 0.1) * AUDIO_SAMPLE_RATE), gain: 0.65 });
    }
    const startSample = Math.round(cursorSec * AUDIO_SAMPLE_RATE);
    clips.push({ samples: synth.samples, startSample, gain: 1.0 });
    const endSec = cursorSec + synth.durationSec;
    cues.push({
      id: seg.id,
      speaker: seg.speaker,
      voice: synth.voice,
      startSec: Number(cursorSec.toFixed(3)),
      endSec: Number(endSec.toFixed(3)),
      text: seg.text,
    });
    cursorSec = endSec + (i < script.segments.length - 1 ? (seg.pauseMs || 220) / 1000 : 0.15);
  }

  if (sfxMode === 'subtle') {
    sfxEvents.push({ kind: 'chime', startSample: Math.round(Math.max(0, cursorSec - 0.05) * AUDIO_SAMPLE_RATE), gain: 0.8 });
    cursorSec += 0.3;
  }

  const timeline = assembleTimeline({
    sampleRate: AUDIO_SAMPLE_RATE,
    totalSamples: Math.round(cursorSec * AUDIO_SAMPLE_RATE),
    clips,
    sfx: sfxEvents,
  });

  const resolvedOut = path.resolve(outPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-audio-speak-'));
  try {
    const rawWav = path.join(tmpDir, 'joined.wav');
    fs.writeFileSync(rawWav, encodeWav(timeline, AUDIO_SAMPLE_RATE));

    if (format === 'card') {
      const mp3Path = path.join(tmpDir, 'card.mp3');
      encodeAudioFile(rawWav, mp3Path, { format: 'mp3', bitrate, normalize });
      const mp3Buffer = fs.readFileSync(mp3Path);
      const kit = loadKit();
      const html = buildAudioCardHtml({
        title: title || script.title || (script.isDialogue ? 'Inkpress Dialogue' : 'Inkpress Audio Summary'),
        mp3Buffer,
        segments: cues,
        look: look || profile.look || 'plate',
        pal: pal || profile.pal || 'rose',
        tokens: kit.Ink.tokens,
        meta: {
          engine: batch.engine,
          voice: script.isDialogue ? [...new Set(cues.map((c) => c.voice))].join(' + ') : batch.items[0]?.voice,
          durationSec: timeline.length / AUDIO_SAMPLE_RATE,
        },
      });
      fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
      fs.writeFileSync(resolvedOut, html, 'utf8');
    } else {
      encodeAudioFile(rawWav, resolvedOut, { format, bitrate, normalize });
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (captions) {
    fs.writeFileSync(path.resolve(captionOutPath || sidecarPath(resolvedOut, '.vtt')), formatVtt(cues), 'utf8');
  }
  const durationSec = timeline.length / AUDIO_SAMPLE_RATE;
  if (manifest) {
    fs.writeFileSync(path.resolve(manifestOutPath || sidecarPath(resolvedOut, '.audio.json')), JSON.stringify({
      engine: batch.engine,
      durationSec: Number(durationSec.toFixed(3)),
      segments: cues,
    }, null, 2) + '\n', 'utf8');
  }

  const cachedCount = batch.items.filter((x) => x.cached).length;
  const voiceSummary = script.isDialogue ? [...new Set(cues.map((c) => c.voice))].join('+') : (batch.items[0]?.voice || reqVoice);
  return {
    outPath: resolvedOut,
    engine: batch.engine,
    voiceSummary,
    cachedCount,
    totalCount: batch.items.length,
    durationSec,
    cues,
    fallbackWarn: batch.fallbackWarn,
  };
}

async function runSpeak(pos, flags) {
  const profile = loadProfile();
  const format = inferSpeakFormat(flags);
  if (!['mp3', 'wav', 'm4a', 'card'].includes(format)) {
    console.log(`FAIL --format | expected mp3, wav, m4a, or card, got ${JSON.stringify(format)} | fix: pass --format mp3|wav|m4a|card`);
    return 1;
  }

  const fileArg = flags.in || (Array.isArray(pos) && pos[0]) || '';
  const stdinText = (!flags.text && !fileArg) ? readStdinIfPiped() : '';
  const isDlgHint = Boolean(flags.dialogue);
  const outPath = resolveSpeakOut(flags.out, format, isDlgHint ? 'dialogue' : 'summary');

  const res = await synthesizeSpeechToFile({
    text: flags.text || stdinText,
    file: fileArg,
    dialogue: isDlgHint,
    engine: flags.engine,
    voice: flags.voice,
    rate: flags.rate,
    sfx: flags.sfx,
    offline: Boolean(flags.offline),
    format,
    normalize: true,
    outPath,
    look: flags.look,
    pal: flags.pal,
    title: flags.title,
    captions: Boolean(flags.captions),
    manifest: Boolean(flags.manifest),
    profile,
  });
  if (res.fallbackWarn) console.log(`WARN audio | ${res.fallbackWarn}`);

  console.log(`OK   audio ${relDisplay(res.outPath)} (${res.durationSec.toFixed(1)}s, ${res.engine}:${res.voiceSummary}, ${res.cachedCount}/${res.totalCount} cached)`);
  return 0;
}

async function runAudioLesson(pos, flags) {
  const fileArg = pos[0];
  if (!fileArg) {
    console.log('usage: ink audio lesson <lesson.js|lesson.json> [--format mp3|wav|m4a|card|video|play|page|class] [--engine auto|...] [--voice tutor|...] [--sfx off|subtle] [--out FILE]');
    return 1;
  }
  const format = String(flags.format || 'mp3').toLowerCase();
  if (['video', 'play', 'page', 'class'].includes(format)) {
    return await runLesson(['build', fileArg], { ...flags, format, audio: true });
  }
  if (!['mp3', 'wav', 'm4a', 'card'].includes(format)) {
    console.log(`FAIL --format | expected mp3, wav, m4a, card, video, play, page, or class, got ${JSON.stringify(format)} | fix: pass a valid --format`);
    return 1;
  }

  const loaded = loadLessonInput(fileArg);
  if (!loaded.ok) {
    console.log(`FAIL ${loaded.field} | ${loaded.msg} | fix: ${loaded.fix}`);
    return 1;
  }
  const lintRes = lintLesson(loaded.spec);
  if (!lintRes.ok) {
    for (const line of formatLintLines(lintRes)) console.log(line);
    return 1;
  }

  const lessonAudio = await synthesizeLessonAudio(loaded.spec, flags);
  if (lessonAudio.fallbackWarn) console.log(`WARN audio | ${lessonAudio.fallbackWarn}`);

  const clips = [];
  const sfx = [];
  const cues = [];
  let cursor = 0;
  for (let k = 0; k < lessonAudio.beatClips.length; k++) {
    const bc = lessonAudio.beatClips[k];
    if (lessonAudio.sfxMode === 'subtle' && k > 0) {
      sfx.push({ kind: 'tick', startSample: Math.round(cursor * AUDIO_SAMPLE_RATE), gain: 0.7 });
    }
    if (bc.samples) {
      const startSec = cursor + (bc.lead ?? 0.35);
      clips.push({ samples: bc.samples, startSample: Math.round(startSec * AUDIO_SAMPLE_RATE), gain: 1.0 });
      cues.push({
        id: loaded.spec.beats[k]?.name || `beat-${k + 1}`,
        startSec: Number(startSec.toFixed(3)),
        endSec: Number((startSec + bc.dur).toFixed(3)),
        text: bc.text,
      });
      cursor = startSec + bc.dur + (bc.hold ?? 0.65);
    } else {
      cursor += 1.5;
    }
  }
  if (lessonAudio.sfxMode === 'subtle') {
    sfx.push({ kind: 'chime', startSample: Math.round(Math.max(0, cursor - 0.35) * AUDIO_SAMPLE_RATE), gain: 0.8 });
  }

  const timeline = assembleTimeline({
    sampleRate: AUDIO_SAMPLE_RATE,
    totalSamples: Math.round(cursor * AUDIO_SAMPLE_RATE),
    clips,
    sfx,
  });

  const outPath = resolveSpeakOut(flags.out, format, `${loaded.spec.id}-audio`);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-audio-lesson-'));
  try {
    const rawWav = path.join(tmpDir, 'lesson.wav');
    fs.writeFileSync(rawWav, encodeWav(timeline, AUDIO_SAMPLE_RATE));
    if (format === 'card') {
      const mp3Path = path.join(tmpDir, 'lesson.mp3');
      encodeAudioFile(rawWav, mp3Path, { format: 'mp3', bitrate: '96k', normalize: true });
      const kit = loadKit();
      const profile = loadProfile();
      const html = buildAudioCardHtml({
        title: flags.title || loaded.spec.title || loaded.spec.id,
        mp3Buffer: fs.readFileSync(mp3Path),
        segments: cues,
        look: flags.look || profile.look || 'plate',
        pal: flags.pal || profile.pal || 'rose',
        tokens: kit.Ink.tokens,
        meta: {
          engine: lessonAudio.engine,
          voice: lessonAudio.voice,
          durationSec: timeline.length / AUDIO_SAMPLE_RATE,
        },
      });
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, html, 'utf8');
    } else {
      encodeAudioFile(rawWav, outPath, { format, bitrate: '96k', normalize: true });
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (flags.captions) {
    fs.writeFileSync(sidecarPath(outPath, '.vtt'), formatVtt(cues), 'utf8');
  }
  console.log(`OK   audio-lesson ${loaded.spec.id} ${relDisplay(outPath)} (${(timeline.length / AUDIO_SAMPLE_RATE).toFixed(1)}s, ${lessonAudio.engine}:${lessonAudio.voice}, ${lessonAudio.cachedCount}/${lessonAudio.totalClips} cached)`);
  return 0;
}

async function runMux(pos, flags) {
  const videoArg = pos[0];
  if (!videoArg || !fs.existsSync(path.resolve(videoArg))) {
    console.log('usage: ink audio mux <video.mp4> (--text "..." | --in script | --audio-file audio.wav) [--fit pad|trim] [--out voiced.mp4]');
    return 1;
  }
  const videoPath = path.resolve(videoArg);
  const outPath = path.resolve(flags.out || sidecarPath(videoPath, '-voiced.mp4'));
  const fit = flags.fit || 'pad';

  if (flags['audio-file']) {
    const audioPath = path.resolve(flags['audio-file']);
    if (!fs.existsSync(audioPath)) {
      console.log(`FAIL --audio-file | file not found: ${audioPath} | fix: pass an existing audio file`);
      return 1;
    }
    const res = muxVideoWithAudio({ videoPath, audioPath, outPath, fit });
    console.log(`OK   mux ${relDisplay(outPath)} (${res.finalDur.toFixed(1)}s, padded ${res.paddedSec.toFixed(1)}s)`);
    return 0;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-audio-mux-'));
  try {
    const wavPath = path.join(tmpDir, 'narration.wav');
    const fileArg = flags.in || (Array.isArray(pos) && pos[1]) || '';
    const stdinText = (!flags.text && !fileArg) ? readStdinIfPiped() : '';
    const synth = await synthesizeSpeechToFile({
      text: flags.text || stdinText,
      file: fileArg,
      dialogue: Boolean(flags.dialogue),
      engine: flags.engine,
      voice: flags.voice,
      rate: flags.rate,
      sfx: flags.sfx,
      offline: Boolean(flags.offline),
      format: 'wav',
      normalize: true,
      outPath: wavPath,
      captions: Boolean(flags.captions),
      captionOutPath: sidecarPath(outPath, '.vtt'),
    });
    if (synth.fallbackWarn) console.log(`WARN audio | ${synth.fallbackWarn}`);
    const res = muxVideoWithAudio({ videoPath, audioPath: wavPath, outPath, fit });
    console.log(`OK   mux ${relDisplay(outPath)} (${res.finalDur.toFixed(1)}s, padded ${res.paddedSec.toFixed(1)}s)`);
    return 0;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function runVoices(flags) {
  let targetEngine = flags.engine;
  if (!targetEngine || targetEngine === 'auto') {
    try {
      targetEngine = resolveEngine({ engine: 'auto', offline: Boolean(flags.offline) }).engine;
    } catch {
      targetEngine = 'kokoro';
    }
  }
  const table = VOICE_PRESETS[targetEngine];
  if (!table) {
    console.log(`FAIL --engine | unknown engine ${JSON.stringify(targetEngine)} | fix: use ${Object.keys(VOICE_PRESETS).join(', ')}`);
    return 1;
  }
  if (flags.json) {
    console.log(JSON.stringify({ engine: targetEngine, presets: table }, null, 2));
    return 0;
  }
  console.log(`VOICES (${targetEngine}):`);
  for (const preset of PRESET_NAMES) {
    console.log(`  ${preset.padEnd(8)} -> ${table[preset]}`);
  }
  return 0;
}

function runDoctor(flags) {
  const det = detectEngines();
  let autoChoice = null;
  let offlineChoice = null;
  try { autoChoice = resolveEngine({ engine: 'auto', offline: false }).engine; } catch {}
  try { offlineChoice = resolveEngine({ engine: 'auto', offline: true }).engine; } catch {}

  const report = {
    autoEngine: autoChoice,
    offlineEngine: offlineChoice,
    ffmpeg: det.ffmpeg,
    ffprobe: det.ffprobe,
    engines: det,
  };
  if (flags.json) {
    console.log(JSON.stringify(report, null, 2));
    return 0;
  }
  console.log(`AUDIO DOCTOR: auto=${autoChoice || 'none'} (local-only) | ffmpeg=${det.ffmpeg ? 'ok' : 'MISSING'}`);
  console.log(`  kokoro     : ${det.kokoro.available ? 'ready (offline ONNX)' : 'not installed -> run: ink audio setup kokoro'}`);
  console.log(`  edge       : ${det.edge.available ? 'ready (opt-in: --engine edge)' : 'missing -> pip/uv tool install edge-tts'}`);
  console.log(`  piper      : ${det.piper.available ? `ready (${det.piper.models.join(', ')})` : 'not installed -> run: ink audio setup piper'}`);
  if (process.platform === 'darwin') {
    console.log(`  macos      : say=${det.say.available ? 'ready' : 'no'}`);
  }
  console.log(`  byok opt-in: GEMINI_API_KEY=${det.gemini.keySet ? 'set' : 'unset'} | OPENAI_API_KEY=${det.openai.keySet ? 'set' : 'unset'} | ELEVENLABS_API_KEY=${det.elevenlabs.keySet ? 'set' : 'unset'}`);
  console.log(`  espeak     : ${det.espeak.available ? `ready (${det.espeak.bin})` : 'missing'}`);
  return 0;
}

export async function runAudio(pos, flags) {
  const [sub, ...rest] = pos;
  if (!sub || flags.help) {
    console.log('usage: ink audio <speak|lesson|mux|voices|doctor|setup> [args]');
    console.log('  ink audio speak [script] (--text "..." | --in script) [--format mp3|wav|m4a|card] [--engine auto|...] [--voice tutor|warm|crisp|british|host|guest] [--dialogue] [--sfx subtle|off] [--captions] [--out FILE]');
    console.log('  ink audio lesson <lesson.js> [--format mp3|card|video|play|page|class] [--engine auto|...] [--voice tutor|...] [--sfx subtle|off] [--captions] [--out FILE]');
    console.log('  ink audio mux <video.mp4> (--text "..." | --in script | --audio-file audio.wav) [--fit pad|trim] [--out voiced.mp4]');
    console.log('  ink audio voices [--engine ...] [--compact]');
    console.log('  ink audio doctor [--json]');
    console.log('  ink audio setup <kokoro|piper>');
    return flags.help ? 0 : 1;
  }

  switch (sub) {
    case 'speak':
      return await runSpeak(rest, flags);
    case 'lesson':
      return await runAudioLesson(rest, flags);
    case 'mux':
      return await runMux(rest, flags);
    case 'voices':
      return runVoices(flags);
    case 'doctor':
      return runDoctor(flags);
    case 'setup': {
      const target = rest[0] || 'kokoro';
      const res = setupEngine(target);
      console.log(`OK   setup ${res.engine} (${res.modelDir})`);
      return 0;
    }
    default:
      console.log(`unknown audio subcommand ${JSON.stringify(sub)} | fix: use speak, lesson, mux, voices, doctor, or setup`);
      return 1;
  }
}
