#!/usr/bin/env node
// Pure offline Node + CLI tests for `ink audio` and `--audio` lesson/pack integration.
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';
import {
  PAUSE_BREATH_RANGE_SEC,
  PAUSE_BREATH_SEC,
  PAUSE_DEFAULT_RANGE_SEC,
  PAUSE_DEFAULT_SEC,
  formatPauseTag,
  formatVtt,
  normalizeForSpeech,
  parseScriptInput,
} from '../cli/audio-text.mjs';
import { readWav, encodeWav, trimSilence, synthEarcon, assembleTimeline } from '../cli/audio-sfx.mjs';
import { resolveEngine, synthesizeBatch } from '../cli/audio-engines.mjs';
import { DEFAULT_PROFILE } from '../cli/kit.mjs';
import {
  ADAPTIVE_WPM_RATE_CONFIG,
  AUDIO_PRESETS,
  CALM_TUTOR_HOLDS,
  CALM_TUTOR_WPM_BOUNDS,
  Q_HOLD_MIN_SEC,
  buildLessonTimelineAudio,
  synthesizeLessonAudio,
  synthesizeNarrationWithPauses,
} from '../cli/audio.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'ink');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-audio-test-'));
process.env.INKPRESS_STATE_DIR = path.join(TMP, 'state');
process.env.INKPRESS_PROFILE = path.join(TMP, 'profile.json');

function runInk(args, cwd = ROOT) {
  return cp.spawnSync(BIN, args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      INKPRESS_STATE_DIR: path.join(TMP, 'state'),
      INKPRESS_PROFILE: path.join(TMP, 'profile.json'),
    },
  });
}

function ffprobeJson(file) {
  const res = cp.spawnSync('ffprobe', [
    '-v', 'error', '-show_format', '-show_streams', '-of', 'json', file,
  ], { encoding: 'utf8' });
  if (res.status !== 0) throw new Error(`ffprobe failed on ${file}: ${res.stderr}`);
  return JSON.parse(res.stdout);
}

function volumeDetect(file) {
  const res = cp.spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  if (res.status !== 0) throw new Error(`ffmpeg volumedetect failed on ${file}: ${res.stderr}`);
  const txt = `${res.stdout}\n${res.stderr}`;
  const meanMatch = txt.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
  const maxMatch = txt.match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
  return {
    meanDb: meanMatch ? Number(meanMatch[1]) : NaN,
    maxDb: maxMatch ? Number(maxMatch[1]) : NaN,
  };
}

const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push([name, null]);
  } catch (err) {
    results.push([name, err?.stack || err?.message || String(err)]);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

await check('normalizeForSpeech expands LaTeX, math, bio acronyms, and custom pronounce map', () => {
  const out = normalizeForSpeech(
    '**Softmax** computes $\\dfrac{e^z}{\\sum e^z}$ -> ReLU scRNA-seq H&E with fooBar.',
    { fooBar: 'foo bar' },
  );
  assert(!out.includes('**') && !out.includes('\\dfrac'), `markdown/latex left behind: ${out}`);
  assert(out.includes('e to the z over'), `expected fraction expansion: ${out}`);
  assert(out.includes('rel-loo'), `expected ReLU pronunciation: ${out}`);
  assert(out.includes('single cell R N A seek'), `expected scRNA-seq pronunciation: ${out}`);
  assert(out.includes('H and E'), `expected H&E pronunciation: ${out}`);
  assert(out.includes('foo bar'), `expected custom pronounce replacement: ${out}`);
});

await check('parseScriptInput detects 2-speaker dialogue and formats valid WebVTT', () => {
  const parsed = parseScriptInput({
    text: 'Host: Why use exp?\nGuest: Because negative logits need positive weights.',
    dialogue: true,
  });
  assert(parsed.isDialogue === true, 'expected dialogue flag');
  assert(parsed.segments.length === 2, `expected 2 segments, got ${parsed.segments.length}`);
  assert(parsed.segments[0].voice === 'host' && parsed.segments[1].voice === 'guest', 'expected host/guest presets');
  const vtt = formatVtt([{ startSec: 0.25, endSec: 2.5, speaker: 'Host', text: 'Why use exp?' }]);
  assert(vtt.startsWith('WEBVTT') && vtt.includes('00:00:00.250 --> 00:00:02.500'), `bad VTT: ${vtt}`);
});

await check('audio-sfx WAV roundtrip, silence trim, bounded earcons, and timeline mix', () => {
  const sr = 48000;
  const sig = new Int16Array(sr);
  for (let i = 10000; i < 20000; i++) sig[i] = Math.round(Math.sin(i * 0.05) * 16000);
  const decoded = readWav(encodeWav(sig, sr));
  assert(decoded.sampleRate === sr && decoded.samples.length === sig.length, 'WAV roundtrip mismatch');
  const trimmed = trimSilence(decoded.samples, 1200, -50);
  assert(trimmed.length > 10000 && trimmed.length < 15000, `unexpected trim length ${trimmed.length}`);

  for (const kind of ['tick', 'chime', 'ponder', 'pop']) {
    const ear = synthEarcon(kind, sr);
    let peak = 0;
    for (let i = 0; i < ear.length; i++) peak = Math.max(peak, Math.abs(ear[i]));
    assert(ear.length > 500 && peak > 500, `earcon ${kind} empty`);
    assert(peak <= 32767 * 0.18, `earcon ${kind} too loud: peak=${peak}`);
  }

  const mix = assembleTimeline({
    sampleRate: sr,
    totalSamples: sr,
    clips: [{ samples: trimmed, startSample: 2000, gain: 1.0 }],
    sfx: [{ kind: 'tick', startSample: 0, gain: 0.8 }],
  });
  assert(mix.length === sr, 'timeline length mismatch');
});

await check('ink audio doctor --json and ink audio voices --compact succeed', () => {
  const doc = runInk(['audio', 'doctor', '--json']);
  assert(doc.status === 0, `doctor failed: ${doc.stdout} ${doc.stderr}`);
  const parsed = JSON.parse(doc.stdout);
  assert(parsed && parsed.engines && typeof parsed.ffmpeg === 'boolean', 'doctor JSON missing fields');

  const vc = runInk(['audio', 'voices', '--engine', 'kokoro', '--compact']);
  assert(vc.status === 0, `voices failed: ${vc.stdout}`);
  for (const preset of ['tutor', 'warm', 'crisp', 'british', 'host', 'guest']) {
    assert(vc.stdout.includes(preset), `voices missing preset ${preset}`);
  }
});

await check('ink audio speak writes MP3 + VTT and hits cache on second run', () => {
  const outMp3 = path.join(TMP, 'summary.mp3');
  const args = [
    'audio', 'speak',
    '--text', 'Softmax lifts raw scores above zero and turns them into normalized shares.',
    '--engine', 'espeak',
    '--captions',
    '--out', outMp3,
  ];
  const r1 = runInk(args);
  assert(r1.status === 0, `speak run 1 failed: ${r1.stdout} ${r1.stderr}`);
  assert(r1.stdout.includes('OK   audio ') && r1.stdout.includes('0/1 cached'), `unexpected run 1 output: ${r1.stdout}`);
  assert(fs.existsSync(outMp3) && fs.existsSync(path.join(TMP, 'summary.vtt')), 'missing mp3 or vtt');
  const probe = ffprobeJson(outMp3);
  assert(Number(probe.format.duration) > 1.0, `short duration ${probe.format.duration}`);

  const r2 = runInk(args);
  assert(r2.status === 0 && r2.stdout.includes('1/1 cached'), `expected cache hit on run 2: ${r2.stdout}`);
});

await check('ink audio speak --format card emits zero-external-URL Riso HTML player', () => {
  const outCard = path.join(TMP, 'card.html');
  const res = runInk([
    'audio', 'speak',
    '--text', 'One tiny audio card with synced captions.',
    '--engine', 'espeak',
    '--format', 'card',
    '--pal', 'rose',
    '--out', outCard,
  ]);
  assert(res.status === 0, `card failed: ${res.stdout} ${res.stderr}`);
  const html = fs.readFileSync(outCard, 'utf8');
  assert(html.includes('data:audio/mpeg;base64,'), 'missing base64 MP3 data URI');
  assert(!/https?:\/\/(?!www\.w3\.org)/i.test(html), 'card HTML contains external http/https URL');
});

await check('ink audio speak --dialogue handles two speakers cleanly', () => {
  const outDlg = path.join(TMP, 'dialogue.mp3');
  const res = runInk([
    'audio', 'speak',
    '--dialogue',
    '--text', 'Host: What is softmax?\nGuest: Exponential normalization.',
    '--engine', 'espeak',
    '--sfx', 'subtle',
    '--out', outDlg,
  ]);
  assert(res.status === 0, `dialogue failed: ${res.stdout} ${res.stderr}`);
  const probe = ffprobeJson(outDlg);
  assert(Number(probe.format.duration) > 1.5, 'dialogue too short');
});

await check('ink lesson lint allows pronounce/narration and build --format play --audio embeds data URIs only', () => {
  const srcPath = path.join(ROOT, 'examples', 'lessons', 'cosine.js');
  const customPath = path.join(TMP, 'cosine-audio.js');
  const src = fs.readFileSync(srcPath, 'utf8').replace(
    "id: 'cosine',",
    "id: 'cosine-audio',\n  pronounce: { cosine: 'co-sign' },\n  audio: { sfx: 'subtle' },",
  );
  fs.writeFileSync(customPath, src, 'utf8');

  const lr = runInk(['lesson', 'lint', customPath]);
  assert(lr.status === 0, `lesson lint with pronounce/audio failed: ${lr.stdout} ${lr.stderr}`);

  const outHtml = path.join(TMP, 'cosine-play-audio.html');
  const br = runInk(['lesson', 'build', customPath, '--format', 'play', '--audio', '--engine', 'espeak', '--out', outHtml]);
  assert(br.status === 0, `lesson build --format play --audio failed: ${br.stdout} ${br.stderr}`);
  const html = fs.readFileSync(outHtml, 'utf8');
  assert(html.includes('window.__inkAudioTimings'), 'missing __inkAudioTimings');
  assert(html.includes('window.__inkAudioClips') && html.includes('data:audio/mpeg;base64,'), 'missing __inkAudioClips base64 MP3');
  assert(!/https?:\/\/(?!www\.w3\.org)/i.test(html), 'lesson audio HTML contains external URL');
});

await check('ink audio mux extends video duration via tpad when narration exceeds video length', () => {
  const shortVid = path.join(TMP, 'short.mp4');
  const muxedVid = path.join(TMP, 'muxed.mp4');
  const mk = cp.spawnSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=15',
    '-t', '1.5',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    shortVid,
  ], { encoding: 'utf8' });
  assert(mk.status === 0, `testsrc ffmpeg failed: ${mk.stderr}`);

  const res = runInk([
    'audio', 'mux', shortVid,
    '--text', 'This spoken explanation is deliberately longer than one and a half seconds so tpad extends the last frame cleanly.',
    '--engine', 'espeak',
    '--out', muxedVid,
  ]);
  assert(res.status === 0, `audio mux failed: ${res.stdout} ${res.stderr}`);
  const probe = ffprobeJson(muxedVid);
  const codecs = new Set((probe.streams || []).map((s) => s.codec_type));
  assert(codecs.has('video') && codecs.has('audio'), 'muxed MP4 missing video or audio stream');
  assert(Number(probe.format.duration) >= 3.0, `expected tpad extended duration >= 3.0s, got ${probe.format.duration}`);
});

await check('normalizeForSpeech handles pronounce before LaTeX, keeps prose slashes and math asterisks', () => {
  const out = normalizeForSpeech(
    'Step 1: toggle on/off for TCP/IP, compute a * b * c, and check z_i.',
    { z_i: 'z sub i' },
  );
  assert(out.includes('on/off') && out.includes('TCP/IP'), `prose slashes corrupted: ${out}`);
  assert(out.includes('a * b * c'), `math asterisks stripped: ${out}`);
  assert(out.includes('z sub i'), `pronounce did not apply before LaTeX: ${out}`);

  const nonDlg = parseScriptInput({ text: 'Step 1: Load data.\nStep 2: Normalize scores.' });
  assert(nonDlg.isDialogue === false, 'Step 1/Step 2 misclassified as dialogue');

  const jsonDlg = parseScriptInput({
    text: JSON.stringify({
      segments: [
        { speaker: 'Alice', text: 'First question.' },
        { speaker: 'Bob', text: 'Second answer.' },
      ],
    }),
  });
  assert(jsonDlg.isDialogue === true && jsonDlg.segments[0].voice === 'host' && jsonDlg.segments[1].voice === 'guest',
    `JSON speaker presets failed: ${JSON.stringify(jsonDlg.segments)}`);
});

await check('resolveEngine auto stays local-only even with ambient API keys', () => {
  const prev = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'dummy-key-never-spent';
  try {
    const res = resolveEngine({ engine: 'auto' });
    assert(['kokoro', 'say', 'piper', 'espeak'].includes(res.engine), `auto leaked to non-local engine: ${res.engine}`);
  } finally {
    if (prev === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prev;
  }
});

await check('locked calm-tutor cadence defaults (0.87x, 0.70s short / 1.70s breath pause, 0.30/1.50/1.70s holds, [112,155] WPM)', async () => {
  const calm = AUDIO_PRESETS['calm-tutor'];
  assert(DEFAULT_PROFILE.audioRate === 0.87, `expected DEFAULT_PROFILE.audioRate 0.87, got ${DEFAULT_PROFILE.audioRate}`);
  assert(DEFAULT_PROFILE.wpmTarget === 135, `expected DEFAULT_PROFILE.wpmTarget 135, got ${DEFAULT_PROFILE.wpmTarget}`);
  assert(calm.rate === 0.87, `expected calm-tutor rate 0.87, got ${calm.rate}`);
  assert(calm.leadSec === 0.3 && calm.holdSec === 1.5 && calm.resultHoldSec === 1.7, `unexpected calm-tutor holds: ${JSON.stringify(CALM_TUTOR_HOLDS)}`);
  assert(Q_HOLD_MIN_SEC === 3.5 && calm.predictHoldSec === 4.5 && calm.computeHoldSec === 6.5, `unexpected stop holds: ${JSON.stringify(CALM_TUTOR_HOLDS)}`);
  assert(
    CALM_TUTOR_WPM_BOUNDS.min === 112
      && CALM_TUTOR_WPM_BOUNDS.max === 155
      && CALM_TUTOR_WPM_BOUNDS.target === 135
      && CALM_TUTOR_WPM_BOUNDS.warnAbove === 158
      && CALM_TUTOR_WPM_BOUNDS.failAbove === 168,
    `unexpected calm-tutor WPM bounds: ${JSON.stringify(CALM_TUTOR_WPM_BOUNDS)}`,
  );
  assert(
    ADAPTIVE_WPM_RATE_CONFIG.step === 0.04
      && ADAPTIVE_WPM_RATE_CONFIG.minRate === 0.72
      && ADAPTIVE_WPM_RATE_CONFIG.maxRate === 1.04,
    `unexpected adaptive rate config: ${JSON.stringify(ADAPTIVE_WPM_RATE_CONFIG)}`,
  );
  assert(PAUSE_DEFAULT_SEC === 0.7 && PAUSE_DEFAULT_RANGE_SEC.min === 0.6 && PAUSE_DEFAULT_RANGE_SEC.max === 0.8,
    `unexpected pause defaults: ${PAUSE_DEFAULT_SEC} ${JSON.stringify(PAUSE_DEFAULT_RANGE_SEC)}`);
  assert(PAUSE_BREATH_SEC === 1.7 && PAUSE_BREATH_RANGE_SEC.min === 1.5 && PAUSE_BREATH_RANGE_SEC.max === 2.0,
    `unexpected breath pause defaults: ${PAUSE_BREATH_SEC} ${JSON.stringify(PAUSE_BREATH_RANGE_SEC)}`);
  assert(formatPauseTag() === '[pause 0.7]', `expected default pause tag [pause 0.7], got ${formatPauseTag()}`);
  assert(formatPauseTag('short') === '[pause 0.7]', `expected short pause tag [pause 0.7], got ${formatPauseTag('short')}`);
  assert(formatPauseTag('breath') === '[pause 1.7]', `expected breath pause tag [pause 1.7], got ${formatPauseTag('breath')}`);

  const spec = {
    id: 'calm-tutor-defaults-check',
    beats: [
      { name: 'b1', say: 'First beat [pause 0.7] uses default calm lead and hold.' },
      { name: 'b2', result: true, say: 'Second beat [pause] lands a result hold cleanly.' },
      { name: 'b3', say: 'Third beat [pause breath] lets the reveal settle [pause 1.6] nicely.' },
    ],
  };
  const la = await synthesizeLessonAudio(spec, { engine: 'espeak', preset: 'calm-tutor', stateDir: TMP });
  assert(la.timings[0].lead === 0.3 && la.timings[0].hold === 1.5, `expected 0.3/1.5 on normal beat, got ${JSON.stringify(la.timings[0])}`);
  assert(la.timings[1].lead === 0.3 && la.timings[1].hold === 1.7, `expected 0.3/1.7 on result beat, got ${JSON.stringify(la.timings[1])}`);
  assert(la.timings[2].lead === 0.3 && la.timings[2].hold === 1.5, `expected 0.3/1.5 on third beat, got ${JSON.stringify(la.timings[2])}`);
  assert(la.beatClips[0].pauses[0].sec === 0.7 && la.beatClips[1].pauses[0].sec === 0.7, 'expected 0.70s spliced inline pauses');
  assert(la.beatClips[2].pauses[0].sec === 1.7 && la.beatClips[2].pauses[1].sec === 1.6, 'expected 1.70s/1.60s spliced breath pauses');
});

await check('audioLead: 0 and audioHold are preserved and extensionless --out writes sidecars in same dir', async () => {
  const spec = {
    id: 'lead-zero-test',
    beats: [
      { name: 'b1', say: 'Zero lead test beat.', audioLead: 0, audioHold: 0.25 },
    ],
  };
  const la = await synthesizeLessonAudio(spec, { engine: 'espeak', stateDir: TMP });
  assert(la.sfxMode === 'subtle', `expected default sfxMode subtle, got ${la.sfxMode}`);
  assert(la.timings[0].lead === 0 && la.timings[0].hold === 0.25, `lost zero lead/hold: ${JSON.stringify(la.timings[0])}`);
  const laOff = await synthesizeLessonAudio(spec, { engine: 'espeak', sfx: 'off', stateDir: TMP });
  assert(laOff.sfxMode === 'off', `expected sfxMode off, got ${laOff.sfxMode}`);
  const tl = buildLessonTimelineAudio([{ t0: 0, t1: la.timings[0].minDur, pauses: [] }], la, { sfxMode: 'off' });
  assert(tl.cues[0].startSec === 0, `expected startSec 0 for zero lead, got ${tl.cues[0].startSec}`);

  const dotDir = path.join(TMP, 'dir.with.dot');
  fs.mkdirSync(dotDir, { recursive: true });
  const extlessOut = path.join(dotDir, 'summary');
  const sr = runInk(['audio', 'speak', '--text', 'Sidecar test.', '--engine', 'espeak', '--format', 'mp3', '--captions', '--out', extlessOut]);
  assert(sr.status === 0, `extensionless speak failed: ${sr.stdout}`);
  assert(fs.existsSync(path.join(dotDir, 'summary.vtt')), 'sidecar .vtt missing beside extensionless output');
  assert(!fs.existsSync(path.join(TMP, 'dir.with.vtt')), 'sidecar leaked into parent dotted directory');

  const scriptFile = path.join(TMP, 'pos-script.txt');
  const posMp3 = path.join(TMP, 'pos-out.mp3');
  fs.writeFileSync(scriptFile, 'Positional script file input works cleanly.', 'utf8');
  const pr = runInk(['audio', 'speak', scriptFile, '--engine', 'espeak', '--sfx', 'off', '--out', posMp3]);
  assert(pr.status === 0 && fs.existsSync(posMp3), `positional speak failed: ${pr.stdout} ${pr.stderr}`);
});

await check('tools/pack.mjs packs skills/ink-audio and kokoro_synth.py cleanly', () => {
  const packDir = path.join(TMP, 'packed-inkpress');
  const res = cp.spawnSync('node', [path.join(ROOT, 'tools', 'pack.mjs'), '--out', packDir, '--skip-cards'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert(res.status === 0, `pack.mjs failed: ${res.stdout} ${res.stderr}`);
  assert(fs.existsSync(path.join(packDir, 'skills', 'ink-audio', 'SKILL.md')), 'missing packed SKILL.md');
  assert(fs.existsSync(path.join(packDir, 'skills', 'ink-audio', 'AUDIO-GUIDE.md')), 'missing packed AUDIO-GUIDE.md');
  assert(fs.existsSync(path.join(packDir, 'skills', 'ink-audio', 'bin', 'ink')), 'missing packed bin/ink');
  assert(fs.existsSync(path.join(packDir, 'skills', 'ink', '_kit', 'tools', 'kokoro_synth.py')), 'missing packed kokoro_synth.py');
});

await check('empty INKPRESS_HOME falls back to espeak for auto and gives clear setup fix for kokoro', () => {
  const emptyHome = path.join(TMP, 'empty-home');
  fs.mkdirSync(emptyHome, { recursive: true });
  const prevHome = process.env.INKPRESS_HOME;
  const prevKo = process.env.INKPRESS_KOKORO_DIR;
  process.env.INKPRESS_HOME = emptyHome;
  delete process.env.INKPRESS_KOKORO_DIR;
  try {
    const autoRes = resolveEngine({ engine: 'auto' });
    assert(autoRes.engine === 'espeak' && autoRes.fallbackWarn, `expected espeak fallback on empty home, got ${JSON.stringify(autoRes)}`);
    let threw = '';
    try { resolveEngine({ engine: 'kokoro' }); } catch (e) { threw = e.message; }
    assert(threw.includes('ink audio setup kokoro'), `expected setup hint for missing kokoro, got ${threw}`);
  } finally {
    if (prevHome === undefined) delete process.env.INKPRESS_HOME;
    else process.env.INKPRESS_HOME = prevHome;
    if (prevKo !== undefined) process.env.INKPRESS_KOKORO_DIR = prevKo;
  }
});

await check('lesson video --audio, build video --audio, and mux --captions produce loudnorm MP4 + aligned captions + clean stdout', () => {
  const lesPath = path.join(TMP, 'vid-audio-lesson.js');
  fs.writeFileSync(lesPath, `Ink.lesson({
  id: 'vid-audio-lesson',
  data: { x: [[2]] },
  ops: [{ out: 'y', fn: 'map', of: 'x', act: 'relu' }],
  objects: {
    x: { kind: 'tensor', of: 'x', sym: 'x', c: 'c1' },
    y: { kind: 'tensor', of: 'y', sym: 'y', c: 'c3', blank: true }
  },
  beats: [
    { name: 'intro', shot: 'wide', say: 'Start with input two on the stage.' },
    { name: 'calc', shot: ['stage', ['x', '=', 'y']], do: [['calc', 'y']], say: 'Output stays two because positive numbers pass through cleanly.' }
  ]
});\n`, 'utf8');

  const lesMp4 = path.join(TMP, 'les-voiced.mp4');
  const lr = runInk(['lesson', 'build', lesPath, '--format', 'video', '--audio', '--engine', 'espeak', '--captions', '--fps', '4', '--out', lesMp4]);
  assert(lr.status === 0, `lesson video --audio failed: ${lr.stdout} ${lr.stderr}`);
  assert(fs.existsSync(lesMp4) && fs.existsSync(path.join(TMP, 'les-voiced.vtt')), 'missing lesson video or VTT sidecar');
  const lInfo = ffprobeJson(lesMp4);
  const lVid = lInfo.streams.find((s) => s.codec_type === 'video');
  const lAud = lInfo.streams.find((s) => s.codec_type === 'audio');
  assert(lVid && lVid.r_frame_rate === '4/1', `expected 4/1 fps video stream, got ${JSON.stringify(lVid)}`);
  assert(lAud && Number(lAud.sample_rate) === 48000 && lAud.channels === 1, `expected 48kHz mono AAC audio stream, got ${JSON.stringify(lAud)}`);
  assert(Math.abs(Number(lVid.duration) - Number(lAud.duration)) < 0.25, `AV duration drift too high: vid=${lVid.duration} aud=${lAud.duration}`);
  const lVol = volumeDetect(lesMp4);
  assert(lVol.meanDb > -24 && lVol.maxDb <= -1.0, `lesson video volume out of range: ${JSON.stringify(lVol)}`);

  const figSpecPath = path.join(TMP, 'bar-audio.json');
  const barSpec = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec', 'examples', 'cli-plot-bars.json'), 'utf8'));
  barSpec.id = 'bar-audio-test';
  fs.writeFileSync(figSpecPath, JSON.stringify(barSpec), 'utf8');
  const buildMp4 = path.join(TMP, 'fig-voiced.mp4');
  const br = runInk([
    'build', figSpecPath, '--format', 'video', '--audio',
    '--narration', 'Category C clearly leads with the highest measured bar value in this comparison.',
    '--engine', 'espeak', '--captions', '--fps', '4', '--out', buildMp4,
  ]);
  assert(br.status === 0, `build video --audio failed: ${br.stdout} ${br.stderr}`);
  assert(fs.existsSync(buildMp4) && fs.existsSync(path.join(TMP, 'fig-voiced.vtt')), 'missing build video or VTT sidecar');
  const bInfo = ffprobeJson(buildMp4);
  assert(bInfo.streams.some((s) => s.codec_type === 'video') && bInfo.streams.some((s) => s.codec_type === 'audio'), 'build MP4 missing video or audio stream');
  const bVol = volumeDetect(buildMp4);
  assert(bVol.meanDb > -24 && bVol.maxDb <= -1.0, `build video volume not normalized: ${JSON.stringify(bVol)}`);

  const muxMp4 = path.join(TMP, 'mux-out.mp4');
  const mr = runInk(['audio', 'mux', lesMp4, '--text', 'Fresh voiceover for mux test.', '--engine', 'espeak', '--captions', '--out', muxMp4]);
  assert(mr.status === 0, `audio mux failed: ${mr.stdout} ${mr.stderr}`);
  assert(fs.existsSync(path.join(TMP, 'mux-out.vtt')), 'mux --captions sidecar .vtt missing');
  const okLines = mr.stdout.trim().split('\n').filter((l) => l.startsWith('OK '));
  assert(okLines.length === 1 && okLines[0].startsWith('OK   mux '), `expected single OK mux line, got: ${mr.stdout}`);
});

await check('rendered voiced page & play HTML unlock audio cleanly in Chromium on Play click', async () => {
  const lesPath = path.join(TMP, 'browser-audio-lesson.js');
  fs.writeFileSync(lesPath, `Ink.lesson({
  id: 'browser-audio-lesson',
  data: { x: [[2]] },
  ops: [{ out: 'y', fn: 'map', of: 'x', act: 'relu' }],
  objects: {
    x: { kind: 'tensor', of: 'x', sym: 'x', c: 'c1' },
    y: { kind: 'tensor', of: 'y', sym: 'y', c: 'c3', blank: true }
  },
  beats: [
    { name: 'intro', shot: 'wide', say: 'Click play to hear synced browser voiceover clearly.' }
  ]
});\n`, 'utf8');

  const pageOut = path.join(TMP, 'voiced-page.html');
  const playOut = path.join(TMP, 'voiced-play.html');
  assert(runInk(['lesson', 'build', lesPath, '--format', 'page', '--audio', '--engine', 'espeak', '--out', pageOut]).status === 0, 'page build failed');
  assert(runInk(['lesson', 'build', lesPath, '--format', 'play', '--audio', '--engine', 'espeak', '--out', playOut]).status === 0, 'play build failed');

  await withBrowser(async (browser) => {
    const pPage = await browser.page(pathToFileURL(pageOut));
    try {
      await pPage.eval(`(async function () {
        while (!window.__lesson || !document.getElementById("pp")) await new Promise((r) => setTimeout(r, 20));
        if (window.__lesson.audioState().playing) document.getElementById("pp").click();
        window.__lesson.seek(0);
      })()`);
      await pPage.eval('document.getElementById("pp").click()', { userGesture: true });
      await pPage.eval(`(async function () {
        const start = Date.now();
        while (Date.now() - start < 10000) {
          const st = window.__lesson.audioState();
          if (st.unlocked && st.activeBeat === 0) break;
          await new Promise((r) => setTimeout(r, 40));
        }
      })()`);
      const st = await pPage.eval('window.__lesson.audioState()');
      assert(st && st.hasAudio && st.voiceOn && !st.blocked && st.unlocked && st.activeBeat === 0 && st.playing,
        `step click should unlock audio cleanly: ${JSON.stringify(st)}`);
      await pPage.eval('document.getElementById("tVoice").click()', { userGesture: true });
      const stOff = await pPage.eval('window.__lesson.audioState()');
      assert(stOff && !stOff.voiceOn, `voice toggle off failed: ${JSON.stringify(stOff)}`);
      await pPage.eval('document.getElementById("tVoice").click()', { userGesture: true });
      assert(pPage.errors.length === 0, `page runtime errors: ${pPage.errors.join('; ')}`);
    } finally {
      await pPage.close();
    }

    const pPlay = await browser.page(pathToFileURL(playOut));
    try {
      await pPlay.eval(`(async function () {
        const start = Date.now();
        while (Date.now() - start < 10000) {
          const st = window.__lesson && window.__lesson.audioState();
          if (st && st.blocked && window.__lesson.t >= 0.45) break;
          await new Promise((r) => setTimeout(r, 40));
        }
      })()`);
      const before = await pPlay.eval('window.__lesson.audioState()');
      assert(before && before.hasAudio && before.voiceOn && before.blocked,
        `ungestured play mode should surface blocked voice indicator: ${JSON.stringify(before)}`);
      const btnTxt = await pPlay.eval('document.getElementById("pVoice") && document.getElementById("pVoice").textContent');
      assert(btnTxt === 'voice: click', `expected 'voice: click' button label, got ${JSON.stringify(btnTxt)}`);
      await pPlay.eval('document.getElementById("pVoice").click()', { userGesture: true });
      await pPlay.eval(`(async function () {
        const start = Date.now();
        while (Date.now() - start < 6000) {
          const st = window.__lesson.audioState();
          if (st.unlocked && !st.blocked) break;
          await new Promise((r) => setTimeout(r, 40));
        }
      })()`);
      const after = await pPlay.eval('window.__lesson.audioState()');
      assert(after && after.unlocked && !after.blocked && after.voiceOn,
        `pVoice gesture click failed to unlock audio: ${JSON.stringify(after)}`);
      assert(pPlay.errors.length === 0, `play runtime errors: ${pPlay.errors.join('; ')}`);
    } finally {
      await pPlay.close();
    }
  });
});

await check('synthesizeBatch respects per-item rate overrides with espeak and caches per rate', async () => {
  const rateCache = path.join(TMP, 'espeak-item-rate-cache');
  const seenRates = [];
  const items = [
    { spoken: 'Fast step.', rate: 1.04 },
    { spoken: 'Slow step.', rate: 0.72 },
  ];
  const r1 = await synthesizeBatch(items, {
    engine: 'espeak',
    rate: 0.87,
    cacheDir: rateCache,
    synth: ({ text, rate, voice, sampleRate }) => {
      seenRates.push({ text, rate });
      return { samples: new Int16Array(Math.round(sampleRate * (0.6 / rate))).fill(800), sampleRate, voice };
    },
  });
  assert(seenRates.length === 2 && seenRates[0].rate === 1.04 && seenRates[1].rate === 0.72, `unexpected per-item rates: ${JSON.stringify(seenRates)}`);
  assert(r1.items[0].wavPath !== r1.items[1].wavPath && r1.items.every((x) => x.cached === false), 'expected distinct uncached items');
  const r2 = await synthesizeBatch(items, { engine: 'espeak', rate: 0.87, cacheDir: rateCache, synth: () => { throw new Error('should hit cache'); } });
  assert(r2.items.every((x) => x.cached === true), 'expected cache hit on second per-item rate batch');
});

await check('offline espeak synthesizes decimals (23.25, 54.75) and χ² cleanly while preserving sayPlain', async () => {
  const raw = 'One quarter of 93 is 23.25, three quarters of 73 is 54.75, and Compute χ².';
  const spoken = normalizeForSpeech(raw);
  assert(
    spoken === 'One quarter of 93 is 23.25, three quarters of 73 is 54.75, and Compute kai squared.',
    `unexpected decimal/χ² normalization: ${spoken}`,
  );
  const res = await synthesizeNarrationWithPauses(raw, {
    engine: 'espeak',
    preset: 'calm-tutor',
    adaptiveWpm: false,
    cacheDir: path.join(TMP, 'espeak-greek-decimal-cache'),
  });
  assert(res.engine === 'espeak', `expected espeak engine, got ${res.engine}`);
  assert(res.durSec > 1.0 && res.wavBuffer.length > 44, `unexpected WAV output: durSec=${res.durSec}, len=${res.wavBuffer.length}`);
  assert(res.sayPlain === raw && !res.sayPlain.includes('kai squared'), `sayPlain mutated: ${res.sayPlain}`);
});

fs.rmSync(TMP, { recursive: true, force: true });

let fails = 0;
for (const [name, err] of results) {
  if (err) {
    fails++;
    console.log(`FAIL ${name}\n${err}`);
  } else {
    console.log(`PASS ${name}`);
  }
}
console.log(`${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
