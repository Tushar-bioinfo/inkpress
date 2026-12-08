#!/usr/bin/env node
// Offline unit & integration tests for the opt-in voice provider seam ($0 cost, zero network).
// Covers: Kokoro-always-default policy, FABLE_VOICE_PROVIDER lock/rejection, config.json profile lookup,
// raw-English vs Kokoro normalization split, byte-identical Kokoro cache keys, mock command provider
// end-to-end (speak + freshDurations + CLI + cache isolation + doctor opt), secret redaction, and
// (when present locally) offline DSP/fallback tests of ~/.fable/bin/fable-gemini-voice.mjs.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DEFAULT_VOICE, DEFAULT_SPEED, VOICE_VER, SENTENCE_PAUSE,
  normalizeForSpeech, normalizeRawForSpeech, speechSegments,
  resolveVoiceProvider, redactSecrets, splitCmdString, commandKeyOf,
  speak, freshDurations,
} from '../kit/tools/voice.mjs';
import { kokoroKeyOf } from '../kit/tools/providers/kokoro.mjs';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..');
const FABLE = join(PLUGIN, 'bin', 'fable');
let n = 0, bad = 0;
function ok(cond, name, got) {
  n++;
  if (!cond) { bad++; console.log(`FAIL ${name}${got !== undefined ? ': got ' + JSON.stringify(got) : ''}`); }
}
function throws(fn, pat) {
  try { fn(); return false; } catch (e) { return pat ? pat.test(e.message) : true; }
}
const near = (a, b, eps = 0.25) => Math.abs(a - b) <= eps;

/* Helper: write a valid 24 kHz mono PCM16 WAV from a Float32Array */
function writeTestWav(path, samples, sr = 24000) {
  mkdirSync(dirname(path), { recursive: true });
  const dataBytes = samples.length * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + dataBytes, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  writeFileSync(path, buf);
}
function sineBurst(sec, amp = 0.15, sr = 24000, freq = 330) {
  const len = Math.round(sec * sr);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) out[i] = amp * Math.sin(2 * Math.PI * freq * (i / sr));
  return out;
}
function concatF32(arrs) {
  const total = arrs.reduce((s, a) => s + a.length, 0);
  const out = new Float32Array(total);
  let off = 0;
  for (const a of arrs) { out.set(a, off); off += a.length; }
  return out;
}

const TMP = mkdtempSync(join(tmpdir(), 'fable-vp-'));
try {
  /* ------------------------------------------------------------------ 1. Strict default & policy checks */
  const FH = join(TMP, 'fable-home');
  mkdirSync(FH, { recursive: true });
  const mockScript = join(TMP, 'mock-provider.mjs');
  const captureFile = join(TMP, 'mock-capture.json');
  writeFileSync(mockScript, `#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
writeFileSync(${JSON.stringify(captureFile)}, JSON.stringify(payload, null, 2));
const sr = 24000, len = Math.round(sr * 0.6), dataBytes = len * 2;
for (const job of payload.jobs) {
  mkdirSync(dirname(job.out), { recursive: true });
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + dataBytes, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < len; i++) buf.writeInt16LE(Math.round(0.15 * Math.sin(2 * Math.PI * 300 * i / sr) * 32767), 44 + i * 2);
  writeFileSync(job.out, buf);
}
process.stdout.write(JSON.stringify({ ok: true, count: payload.jobs.length }) + '\\n');
`);

  /* Config defines named profile AND even attempts a standing audio.provider default -> MUST stay kokoro by default! */
  writeFileSync(join(FH, 'config.json'), JSON.stringify({
    audio: {
      provider: 'mock',
      providers: {
        legacyShape: { bin: 'node', args: [mockScript], voice: 'LegacyVoice', ver: 2 },
      },
    },
    voiceProfiles: {
      mock: { cmd: ['node', mockScript], voice: 'MockVoice', ver: 1 },
    },
  }, null, 2));

  const cleanEnv = { FABLE_HOME: FH };
  const pDefault = resolveVoiceProvider({}, cleanEnv);
  ok(pDefault.kind === 'kokoro' && pDefault.profile === 'kokoro', 'default is ALWAYS kokoro even when config defines profiles and standing default', pDefault);

  const pExplicitKokoro = resolveVoiceProvider({ 'voice-provider': 'kokoro' }, cleanEnv);
  ok(pExplicitKokoro.kind === 'kokoro' && pExplicitKokoro.profile === 'kokoro', '--voice-provider kokoro resolves to kokoro', pExplicitKokoro);

  const pEnvKokoro = resolveVoiceProvider({}, { FABLE_HOME: FH, FABLE_VOICE_PROVIDER: 'kokoro' });
  ok(pEnvKokoro.kind === 'kokoro', 'FABLE_VOICE_PROVIDER=kokoro resolves to kokoro', pEnvKokoro);

  ok(throws(() => resolveVoiceProvider({}, { FABLE_HOME: FH, FABLE_VOICE_PROVIDER: 'gemini' }), /not allowed.*only "kokoro"/),
    'FABLE_VOICE_PROVIDER=gemini is rejected');
  ok(throws(() => resolveVoiceProvider({}, { FABLE_HOME: FH, FABLE_VOICE_PROVIDER: 'mock' }), /not allowed.*only "kokoro"/),
    'FABLE_VOICE_PROVIDER=mock is rejected');
  ok(throws(() => resolveVoiceProvider({ 'voice-provider': 'mock' }, { FABLE_HOME: FH, FABLE_VOICE_PROVIDER: 'kokoro' }), /locks this run to Kokoro/),
    'FABLE_VOICE_PROVIDER=kokoro blocks --voice-provider mock');
  ok(throws(() => resolveVoiceProvider({ 'voice-cmd': `node ${mockScript}` }, { FABLE_HOME: FH, FABLE_VOICE_PROVIDER: 'kokoro' }), /locks this run to Kokoro/),
    'FABLE_VOICE_PROVIDER=kokoro blocks --voice-cmd');
  ok(throws(() => resolveVoiceProvider({ 'voice-provider': 'bogus' }, cleanEnv), /unknown voice provider "bogus".*fix:/),
    'unknown --voice-provider bogus throws UsageError with fix');
  ok(throws(() => resolveVoiceProvider({ 'voice-provider': 'mock', 'voice-cmd': 'echo hi' }, cleanEnv), /cannot pass both/),
    'combining --voice-provider and --voice-cmd is rejected');

  const pMock = resolveVoiceProvider({ 'voice-provider': 'mock' }, cleanEnv);
  ok(pMock.kind === 'command' && pMock.profile === 'mock' && pMock.voice === 'MockVoice' && pMock.cmd[0] === 'node',
    '--voice-provider mock loads voiceProfiles.mock', pMock);

  const pLegacyShape = resolveVoiceProvider({ 'voice-provider': 'legacyShape' }, cleanEnv);
  ok(pLegacyShape.kind === 'command' && pLegacyShape.profile === 'legacyShape' && pLegacyShape.voice === 'LegacyVoice' && pLegacyShape.ver === 2,
    '--voice-provider supports audio.providers.<name> bin+args schema', pLegacyShape);

  const pCmd = resolveVoiceProvider({ 'voice-cmd': `node "${mockScript}"` }, cleanEnv);
  ok(pCmd.kind === 'command' && pCmd.profile === 'cmd' && pCmd.cmd[0] === 'node' && pCmd.cmd[1] === mockScript,
    '--voice-cmd parses executable and quoted args', pCmd);
  ok(JSON.stringify(splitCmdString(`node "/tmp/a b/c.mjs" --flag 'x y'`)) === JSON.stringify(['node', '/tmp/a b/c.mjs', '--flag', 'x y']),
    'splitCmdString handles single and double quotes');

  /* ------------------------------------------------------------------ 2. Raw-English vs Kokoro normalization split */
  ok(normalizeForSpeech('Here A always pairs with T.', null) === 'Here eh always pairs with T.', 'Kokoro still applies R2 eh');
  ok(normalizeRawForSpeech('Here A always pairs with T.', null) === 'Here A always pairs with T.', 'command provider keeps raw A (no eh)');
  ok(normalizeRawForSpeech('Look at how a cell turns DNA into protein.', null) === 'Look at how a cell turns DNA into protein.', 'command provider keeps raw DNA');
  ok(normalizeRawForSpeech('Use ATP and siRNA on a Poisson curve.', null) === 'Use ATP and siRNA on a Poisson curve.',
    'command provider skips ATP/siRNA/Poisson Kokoro respellings');
  ok(normalizeRawForSpeech('A curve with σ and 5 µm.', null) === 'A curve with sigma and 5 mu m.',
    'command provider expands Unicode Greek and micro sign');
  ok(normalizeRawForSpeech('Use DNA with χ².', { 'χ²': 'kai squared', DNA: 'dee en ay' }) === 'Use dee en ay with kai squared.',
    'command provider applies explicit film pronounce overrides');

  /* ------------------------------------------------------------------ 3. Byte-identical Kokoro cache key & secret redaction */
  const wantKokoroKey = createHash('sha1').update(JSON.stringify([['Hello world.'], DEFAULT_VOICE, DEFAULT_SPEED, SENTENCE_PAUSE, VOICE_VER])).digest('hex').slice(0, 16);
  ok(kokoroKeyOf(['Hello world.'], DEFAULT_VOICE, DEFAULT_SPEED) === wantKokoroKey,
    'kokoroKeyOf is byte-identical to Branch 2 sha1', kokoroKeyOf(['Hello world.'], DEFAULT_VOICE, DEFAULT_SPEED));
  const cmdKey1 = commandKeyOf(pMock, 'Hello world.', 'MockVoice');
  const cmdKey2 = commandKeyOf(pLegacyShape, 'Hello world.', 'LegacyVoice');
  ok(/^[0-9a-f]{16}$/.test(cmdKey1) && cmdKey1 !== wantKokoroKey && cmdKey1 !== cmdKey2,
    'commandKeyOf is 16-hex and isolated from Kokoro and other profiles', { wantKokoroKey, cmdKey1, cmdKey2 });

  const secretSample = 'API error with key AIzaSyD1234567890abcdefghijklmno and sk-proj1234567890abcdefghijkl';
  const redacted = redactSecrets(secretSample);
  ok(!redacted.includes('AIza') && !redacted.includes('sk-proj') && redacted.includes('[REDACTED]'),
    'redactSecrets strips API key patterns', redacted);

  /* ------------------------------------------------------------------ 4. End-to-end mock command speak + cache isolation */
  const hasFfprobe = spawnSync('ffprobe', ['-version'], { encoding: 'utf8' }).status === 0;
  if (hasFfprobe) {
    const outDir = join(TMP, 'out-e2e');
    const info = {
      id: 'demo',
      voice: 'af_heart', /* Kokoro voice ID in film: must be ignored for external command provider */
      speed: 0.84,
      pronounce: { 'χ²': 'kai squared' },
      shots: [
        {
          id: 's1', i: 0, scene: 'intro',
          beats: [
            { key: 's1.1', m: 0, say: 'Look at how a cell turns DNA into protein.' },
            { key: 's1.2', m: 1, say: 'Here A always pairs with T and ATP meets siRNA for σ and χ².' },
          ],
        },
      ],
    };

    const r1 = await speak(outDir, info, pMock);
    ok(r1.provider === 'command' && r1.profile === 'mock' && r1.spoken === 2 && r1.cached === 0 && r1.beats === 2 && r1.seconds > 0.5,
      'speak(mock) synthesizes 2 beats', r1);

    const captured = JSON.parse(readFileSync(captureFile, 'utf8'));
    ok(captured.protocol === 1 && captured.profile === 'mock' && captured.voice === null,
      'mock payload has protocol 1 and ignores Kokoro voice id from film', { protocol: captured.protocol, voice: captured.voice });
    ok(captured.jobs.length === 2 && captured.jobs[0].rawText === 'Look at how a cell turns DNA into protein.',
      'mock job 0 receives raw English', captured.jobs[0]);
    ok(captured.jobs[1].rawText === 'Here A always pairs with T and ATP meets siRNA for sigma and kai squared.',
      'mock job 1 receives raw English + Greek + film pronounce without Kokoro hacks', captured.jobs[1]);

    const ix = JSON.parse(readFileSync(join(outDir, 'audio', 'index.json'), 'utf8'));
    ok(ix['s1.1'].provider === 'command' && ix['s1.1'].profile === 'mock' && ix['s1.1'].fingerprint === pMock.fingerprint,
      'audio/index.json stores provider, profile, and fingerprint', ix['s1.1']);

    const djs = readFileSync(join(outDir, 'durations.js'), 'utf8');
    ok(djs.includes('window.FABLE_AUDIO_CFG') && djs.includes('"provider":"command"'),
      'durations.js writes FABLE_AUDIO_CFG for film.html compatibility');

    /* Second run hits cache (0 spoken, 2 cached) */
    const r2 = await speak(outDir, info, pMock);
    ok(r2.spoken === 0 && r2.cached === 2, 'second speak(mock) hits cache cleanly', r2);

    /* Freshness isolation: fresh for mock, STALE for default Kokoro, STALE for different command profile! */
    const frMock = freshDurations(outDir, info, pMock);
    ok(Object.keys(frMock.durations).length === 2 && frMock.stale.length === 0, 'freshDurations(mock) sees 2 fresh beats', frMock);

    const frKokoro = freshDurations(outDir, info);
    ok(Object.keys(frKokoro.durations).length === 0 && frKokoro.stale.length === 2,
      'freshDurations(default kokoro) rejects command-provider entries as stale', frKokoro);

    const frOther = freshDurations(outDir, info, pLegacyShape);
    ok(Object.keys(frOther.durations).length === 0 && frOther.stale.length === 2,
      'freshDurations(other profile) rejects mock-provider entries as stale', frOther);

    /* Now write Branch-2 Kokoro index.json (NO provider field) and verify Kokoro sees it fresh while mock sees it stale! */
    const b1Seg = speechSegments(info.shots[0].beats[0].say, info.pronounce);
    const b2Seg = speechSegments(info.shots[0].beats[1].say, info.pronounce);
    const k1 = kokoroKeyOf(b1Seg.segments, 'af_heart', 0.84);
    const k2 = kokoroKeyOf(b2Seg.segments, 'af_heart', 0.84);
    writeTestWav(join(outDir, 'audio', `${k1}.wav`), sineBurst(0.5));
    writeTestWav(join(outDir, 'audio', `${k2}.wav`), sineBurst(0.5));
    writeFileSync(join(outDir, 'audio', 'index.json'), JSON.stringify({
      's1.1': { key: k1, text: info.shots[0].beats[0].say, spokenText: b1Seg.spokenText, segments: b1Seg.segments, voice: 'af_heart', speed: 0.84, ver: VOICE_VER, sec: 0.5, size: 24044, file: `audio/${k1}.wav` },
      's1.2': { key: k2, text: info.shots[0].beats[1].say, spokenText: b2Seg.spokenText, segments: b2Seg.segments, voice: 'af_heart', speed: 0.84, ver: VOICE_VER, sec: 0.5, size: 24044, file: `audio/${k2}.wav` },
    }, null, 1));
    const frKokoro2 = freshDurations(outDir, info);
    ok(Object.keys(frKokoro2.durations).length === 2 && frKokoro2.stale.length === 0,
      'Branch-2 Kokoro index.json (no provider field) stays 100% fresh for Kokoro', frKokoro2);
    const frMock2 = freshDurations(outDir, info, pMock);
    ok(Object.keys(frMock2.durations).length === 0 && frMock2.stale.length === 2,
      'Branch-2 Kokoro index.json is marked stale when switching to command provider', frMock2);
  }

  /* ------------------------------------------------------------------ 5. CLI tests (exit codes & doctor opt) */
  const projDir = join(TMP, 'cli-proj');
  mkdirSync(join(projDir, 'films'), { recursive: true });
  writeFileSync(join(projDir, 'films', 'vp.js'), `Fable.film({
    id: 'vp', name: 'VP Test',
    shots: [{ id: 'c', card: true, say: 'Look at how a cell turns DNA into protein.', draw: (S) => Fable.look.card(S, ['VP']) }]
  });\n`);
  const cliEnv = { ...process.env, FABLE_HOME: FH };
  delete cliEnv.FABLE_VOICE_PROVIDER;
  const runCli = (args, extraEnv = {}) => spawnSync(FABLE, args, { encoding: 'utf8', env: { ...cliEnv, ...extraEnv } });

  const cBadEnv = runCli(['voice', 'vp', '--dir', projDir], { FABLE_VOICE_PROVIDER: 'gemini' });
  ok(cBadEnv.status === 2 && /not allowed/.test(cBadEnv.stdout + cBadEnv.stderr),
    'CLI rejects FABLE_VOICE_PROVIDER=gemini with exit 2', { status: cBadEnv.status, out: cBadEnv.stdout });

  const cBogus = runCli(['voice', 'vp', '--voice-provider', 'bogus', '--dir', projDir]);
  ok(cBogus.status === 2 && /unknown voice provider "bogus"/.test(cBogus.stdout + cBogus.stderr),
    'CLI rejects --voice-provider bogus with exit 2', { status: cBogus.status, out: cBogus.stdout });

  const cLocked = runCli(['voice', 'vp', '--voice-provider', 'mock', '--dir', projDir], { FABLE_VOICE_PROVIDER: 'kokoro' });
  ok(cLocked.status === 2 && /locks this run to Kokoro/.test(cLocked.stdout + cLocked.stderr),
    'CLI rejects --voice-provider mock when FABLE_VOICE_PROVIDER=kokoro', { status: cLocked.status, out: cLocked.stdout });

  /* CLI doctor lists opt-in profile as opt and never fails due to a broken opt-in profile */
  writeFileSync(join(FH, 'config.json'), JSON.stringify({
    voiceProfiles: {
      mock: { cmd: ['node', mockScript], voice: 'MockVoice', ver: 1 },
      brokenOpt: { cmd: ['/nonexistent/tts-bin'], doctorCmd: ['false'] },
    },
  }));
  const cDoc = runCli(['doctor']);
  ok(/opt\s+mock\s+configured/.test(cDoc.stdout) && /opt\s+brokenOpt\s+not ready/.test(cDoc.stdout),
    'fable doctor reports opt-in profiles as opt without failing', cDoc.stdout);

  /* CLI end-to-end voice + check provider freshness isolation (uses mock provider, $0 cost) */
  if (hasFfprobe && /ok\s+chrome/.test(cDoc.stdout)) {
    const cVoiceMock = runCli(['voice', 'vp', '--voice-provider', 'mock', '--dir', projDir]);
    ok(cVoiceMock.status === 0 && /voice mock \(MockVoice\): 1 beats, 1 spoken, 0 cached/.test(cVoiceMock.stdout),
      'CLI fable voice --voice-provider mock succeeds end-to-end', cVoiceMock.stdout + cVoiceMock.stderr);
    const cCheckDefault = runCli(['check', 'vp', '--dir', projDir]);
    ok(cCheckDefault.status === 0 && /1 stale: run fable voice/.test(cCheckDefault.stdout),
      'CLI fable check (default kokoro) marks mock-provider audio stale', cCheckDefault.stdout);
    const cCheckMock = runCli(['check', 'vp', '--voice-provider', 'mock', '--dir', projDir]);
    ok(cCheckMock.status === 0 && /voice 1\/1\)/.test(cCheckMock.stdout) && !/stale/.test(cCheckMock.stdout),
      'CLI fable check --voice-provider mock sees mock audio as fresh', cCheckMock.stdout);
    const cVoiceCmd = runCli(['voice', 'vp', '--voice-cmd', `node ${mockScript}`, '--dir', projDir]);
    ok(cVoiceCmd.status === 0 && /voice cmd \(cmd\): 1 beats, 1 spoken, 0 cached/.test(cVoiceCmd.stdout),
      'CLI fable voice --voice-cmd succeeds end-to-end', cVoiceCmd.stdout + cVoiceCmd.stderr);
  }

  /* ------------------------------------------------------------------ 6. Local ~/.fable/bin/fable-gemini-voice.mjs offline DSP & fallback tests */
  const localAdapter = join(homedir(), '.fable', 'bin', 'fable-gemini-voice.mjs');
  if (existsSync(localAdapter)) {
    const gem = await import(pathToFileURL(localAdapter).href);
    const sr = 24000;

    /* 6a. Pure-Node inhale onset trim: 180 ms quiet breath (0.004) + 50 ms soft consonant (0.008) + 500 ms speech (0.12) + 200 ms silence */
    const breath = sineBurst(0.18, 0.004, sr, 90);
    const softC = sineBurst(0.05, 0.010, sr, 3000); /* RMS ~0.007, >= 0.005 guard, < 0.015 anchor */
    const speech = sineBurst(0.50, 0.12, sr, 240);
    const tail = new Float32Array(Math.round(0.20 * sr));
    const rawClip = concatF32([breath, softC, speech, tail]);
    const tr = gem.trimInhaleOnset(rawClip, sr);
    ok(tr.metrics.anchorMs === 230, 'trimInhaleOnset anchors at speech start (230 ms, skipping breath + soft consonant)', tr.metrics);
    ok(tr.metrics.guardBackMs === 50 && tr.metrics.onsetMs === 180, 'trimInhaleOnset walks back 50 ms to preserve soft consonant', tr.metrics);
    ok(tr.metrics.cutLeadMs >= 140 && tr.metrics.cutTrailMs >= 150, 'trimInhaleOnset trims opening breath and trailing silence', tr.metrics);
    ok(Math.abs(tr.trimmed[0]) < 1e-6 && Math.abs(tr.trimmed[tr.trimmed.length - 1]) < 1e-6, 'trimInhaleOnset applies raised-cosine fades at both ends');

    /* 6b. Loudness normalization to -20.0 dBFS active RMS with peak ceiling -1.5 dBFS */
    const loudSpeech = sineBurst(0.6, 0.28, sr, 240); /* RMS ~0.198 = -14.1 dBFS */
    const norm1 = gem.normalizeActiveRms(loudSpeech, sr, { targetRmsDb: -20.0 });
    ok(near(norm1.after.activeRmsDb, -20.0, 0.2) && norm1.after.peakDb <= -1.5,
      'normalizeActiveRms brings -14.1 dBFS speech to -20.0 dBFS within ceiling', { gain: norm1.gainDb, after: norm1.after });

    /* Spiky peak near 0 dBFS: ceiling prevents clipping when boosting quiet average */
    const quietBase = sineBurst(0.5, 0.04, sr, 240);
    quietBase[1000] = 0.85; /* -1.41 dBFS spike */
    const normSpike = gem.normalizeActiveRms(quietBase, sr, { targetRmsDb: -20.0 });
    ok(normSpike.after.peakDb <= -1.45, 'normalizeActiveRms respects -1.5 dBFS peak ceiling on spiky waveform', normSpike.after);

    /* 6c. G-Scene happy path (2 beats in one scene, 650 ms silence valley, ~160 WPM each) */
    const gDir = join(TMP, 'gem-test');
    mkdirSync(gDir, { recursive: true });
    const beat1Text = 'Look at how a cell turns DNA into protein.'; /* 9 words -> ~3.3s at 164 WPM */
    const beat2Text = 'Here A always pairs with T.'; /* 6 words -> ~2.2s at 164 WPM */
    const sceneJobs = [
      { id: 's1.1', scene: 'sc', shot: 's1', rawText: beat1Text, out: join(gDir, 'b1.wav') },
      { id: 's1.2', scene: 'sc', shot: 's1', rawText: beat2Text, out: join(gDir, 'b2.wav') },
    ];
    let runnerCalls = 0;
    const happyRes = gem.synthesizeChunks({
      profileConfig: { model: 'flash', voice: 'Callirrhoe', style: 'tutor', sceneMode: true, onsetTrim: true, targetRmsDb: -20.0 },
      jobs: sceneJobs,
    }, {
      runner: (spec) => {
        runnerCalls++;
        const j = spec.jobs[0];
        const wav = concatF32([
          sineBurst(0.15, 0.003, sr), /* opening breath */
          sineBurst(3.3, 0.25, sr, 220), /* beat 1 (~164 WPM) */
          new Float32Array(Math.round(0.65 * sr)), /* 650 ms valley */
          sineBurst(2.2, 0.25, sr, 260), /* beat 2 (~164 WPM) */
        ]);
        writeTestWav(j.out, wav, sr);
        return { count: 1, results: [{ id: j.id, cached: false, est_cost_usd: 0.001 }] };
      },
    });
    ok(runnerCalls === 1 && happyRes.chunks[0].mode === 'g-scene' && !happyRes.chunks[0].fallback,
      'G-Scene synthesizes 2-beat scene in 1 call when valleys and WPM pass', happyRes.chunks);
    const b1Read = gem.readWavPcm16(sceneJobs[0].out);
    const b2Read = gem.readWavPcm16(sceneJobs[1].out);
    const b1Lvl = gem.measureActiveRmsDb(b1Read.samples, b1Read.sr);
    const b2Lvl = gem.measureActiveRmsDb(b2Read.samples, b2Read.sr);
    ok(near(b1Lvl.activeRmsDb, -20.0, 0.3) && near(b2Lvl.activeRmsDb, -20.0, 0.3),
      'G-Scene slices are trimmed and normalized to -20.0 dBFS', { b1Lvl, b2Lvl });

    /* 6d. G-Scene fail-closed WPM guard -> automatic G-Beat fallback when beat 2 is way too fast (500 WPM) */
    const fbJobs = [
      { id: 's1.1', scene: 'sc', shot: 's1', rawText: beat1Text, out: join(gDir, 'fb1.wav') },
      { id: 's1.2', scene: 'sc', shot: 's1', rawText: beat2Text, out: join(gDir, 'fb2.wav') },
    ];
    let fbCalls = 0;
    const fbRes = gem.synthesizeChunks({
      profileConfig: { model: 'flash', voice: 'Callirrhoe', style: 'tutor', sceneMode: true, onsetTrim: true, targetRmsDb: -20.0 },
      jobs: fbJobs,
    }, {
      runner: (spec) => {
        fbCalls++;
        if (spec.jobs.length === 1 && spec.jobs[0].parts) {
          /* Bad scene: beat 2 is only 0.6 s for 6 words = 600 WPM (> 290 WPM ceiling!) */
          const badScene = concatF32([
            sineBurst(3.3, 0.25, sr, 220),
            new Float32Array(Math.round(0.65 * sr)),
            sineBurst(0.6, 0.25, sr, 260),
          ]);
          writeTestWav(spec.jobs[0].out, badScene, sr);
          return { count: 1, results: [{ id: 'scene_0', cached: false, est_cost_usd: 0.001 }] };
        }
        /* Fallback per-beat call writes proper durations */
        writeTestWav(spec.jobs[0].out, sineBurst(3.3, 0.25, sr, 220), sr);
        writeTestWav(spec.jobs[1].out, sineBurst(2.2, 0.25, sr, 260), sr);
        return { count: 2, results: [{ cached: false, est_cost_usd: 0.001 }, { cached: false, est_cost_usd: 0.001 }] };
      },
    });
    ok(fbCalls === 2 && fbRes.chunks[0].mode === 'g-beat-fallback' && fbRes.chunks[0].fallback === true && /WPM/.test(fbRes.chunks[0].reason),
      'G-Scene fails closed on WPM violation and falls back cleanly to G-Beat', fbRes.chunks[0]);
    ok(existsSync(fbJobs[0].out) && existsSync(fbJobs[1].out), 'G-Beat fallback writes both beat WAVs');

    /* 6e. Safety gate: lite model NEVER enables G-Scene mode */
    const liteJobs = [
      { id: 's1.1', scene: 'sc', shot: 's1', rawText: beat1Text, out: join(gDir, 'l1.wav') },
      { id: 's1.2', scene: 'sc', shot: 's1', rawText: beat2Text, out: join(gDir, 'l2.wav') },
    ];
    let liteHadParts = false;
    const liteRes = gem.synthesizeChunks({
      profileConfig: { model: 'lite', voice: 'Callirrhoe', style: 'tutor', sceneMode: true },
      jobs: liteJobs,
    }, {
      runner: (spec) => {
        if (spec.jobs.some((j) => j.parts)) liteHadParts = true;
        for (const j of spec.jobs) writeTestWav(j.out, sineBurst(2.0, 0.2, sr), sr);
        return { count: spec.jobs.length, results: [] };
      },
    });
    ok(!liteHadParts && liteRes.sceneMode === false && liteRes.chunks[0].mode === 'g-beat',
      'model=lite never enters G-Scene mode even if sceneMode:true', liteRes.chunks[0]);

    /* 6f. gem-audio doctor --offline passes without network */
    const gaBin = join(homedir(), '.local', 'bin', 'gem-audio');
    if (existsSync(gaBin)) {
      const gdoc = spawnSync(gaBin, ['doctor', '--offline'], { encoding: 'utf8' });
      ok(gdoc.status === 0, 'gem-audio doctor --offline exits 0', gdoc.stdout + gdoc.stderr);
    }
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`voice-providers: ${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
