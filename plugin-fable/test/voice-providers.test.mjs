#!/usr/bin/env node
// Offline unit & integration tests for the opt-in voice provider seam ($0 cost, zero network, zero $HOME deps).
// Covers: Kokoro-always-default policy, FABLE_VOICE_PROVIDER lock/rejection across all commands,
// config.json profile lookup, raw-English vs Kokoro normalization split, pinned literal Kokoro cache keys,
// atomic temp-path staging (crashing/partial/missing/timeout providers leave zero cached or temp files),
// secret redaction through runCommandSynth and doctor, mock command provider E2E (speak + freshDurations +
// CLI voice/check/still/strip/doctor + cache isolation + provider notices).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_VOICE, DEFAULT_SPEED, VOICE_VER,
  normalizeForSpeech, normalizeRawForSpeech, speechSegments,
  resolveVoiceProvider, redactSecrets, splitCmdString, commandKeyOf,
  runCommandSynth, providerExecLabel, speak, freshDurations,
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
async function throwsAsync(fn, pat) {
  try { await fn(); return false; } catch (e) { return pat ? pat.test(e.message) : true; }
}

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

  /* Config defines named profiles AND even attempts a standing audio.provider default -> MUST stay kokoro by default! */
  writeFileSync(join(FH, 'config.json'), JSON.stringify({
    audio: {
      provider: 'ext',
      providers: {
        alt: { bin: 'node', args: [mockScript], voice: 'AltVoice', ver: 2 },
      },
    },
    voiceProfiles: {
      ext: { cmd: ['node', mockScript], voice: 'ExtVoice', ver: 1 },
    },
  }, null, 2));

  const cleanEnv = { FABLE_HOME: FH };
  const pDefault = resolveVoiceProvider({}, cleanEnv);
  ok(pDefault.kind === 'kokoro' && pDefault.profile === 'kokoro', 'default is ALWAYS kokoro even when config defines profiles and standing default', pDefault);

  const pExplicitKokoro = resolveVoiceProvider({ 'voice-provider': 'kokoro' }, cleanEnv);
  ok(pExplicitKokoro.kind === 'kokoro' && pExplicitKokoro.profile === 'kokoro', '--voice-provider kokoro resolves to kokoro', pExplicitKokoro);

  const pEnvKokoro = resolveVoiceProvider({}, { FABLE_HOME: FH, FABLE_VOICE_PROVIDER: 'kokoro' });
  ok(pEnvKokoro.kind === 'kokoro', 'FABLE_VOICE_PROVIDER=kokoro resolves to kokoro', pEnvKokoro);

  ok(throws(() => resolveVoiceProvider({}, { FABLE_HOME: FH, FABLE_VOICE_PROVIDER: 'ext' }), /not allowed.*only "kokoro"/),
    'FABLE_VOICE_PROVIDER=ext is rejected');
  ok(throws(() => resolveVoiceProvider({}, { FABLE_HOME: FH, FABLE_VOICE_PROVIDER: 'alt' }), /not allowed.*only "kokoro"/),
    'FABLE_VOICE_PROVIDER=alt is rejected');
  ok(throws(() => resolveVoiceProvider({ 'voice-provider': 'ext' }, { FABLE_HOME: FH, FABLE_VOICE_PROVIDER: 'kokoro' }), /locks this run to Kokoro/),
    'FABLE_VOICE_PROVIDER=kokoro blocks --voice-provider ext');
  ok(throws(() => resolveVoiceProvider({ 'voice-provider': 'bogus' }, cleanEnv), /unknown voice provider "bogus".*fix:/),
    'unknown --voice-provider bogus throws UsageError with fix');

  const pExt = resolveVoiceProvider({ 'voice-provider': 'ext' }, cleanEnv);
  ok(pExt.kind === 'command' && pExt.profile === 'ext' && pExt.voice === 'ExtVoice' && pExt.cmd[0] === 'node',
    '--voice-provider ext loads voiceProfiles.ext', pExt);

  const pAlt = resolveVoiceProvider({ 'voice-provider': 'alt' }, cleanEnv);
  ok(pAlt.kind === 'command' && pAlt.profile === 'alt' && pAlt.voice === 'AltVoice' && pAlt.ver === 2,
    '--voice-provider supports audio.providers.<name> bin+args schema', pAlt);

  ok(JSON.stringify(splitCmdString(`node "/tmp/a b/c.mjs" --flag 'x y'`)) === JSON.stringify(['node', '/tmp/a b/c.mjs', '--flag', 'x y']),
    'splitCmdString handles single and double quotes');
  ok(providerExecLabel(['node', '/abs/path/my-adapter.mjs']) === 'my-adapter.mjs',
    'providerExecLabel extracts script filename instead of bare node', providerExecLabel(['node', '/abs/path/my-adapter.mjs']));
  ok(providerExecLabel(['/usr/local/bin/my-tts', '--fast']) === 'my-tts',
    'providerExecLabel extracts binary basename for direct executables');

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

  /* ------------------------------------------------------------------ 3. Pinned literal Kokoro cache keys & secret redaction */
  ok(kokoroKeyOf(['Look at how a cell turns DNA into protein.'], DEFAULT_VOICE, DEFAULT_SPEED) === '9aba6c2d04ddc2a9',
    'kokoroKeyOf matches pinned literal Branch-2 key 9aba6c2d04ddc2a9',
    kokoroKeyOf(['Look at how a cell turns DNA into protein.'], DEFAULT_VOICE, DEFAULT_SPEED));
  ok(kokoroKeyOf(['Hello world.'], DEFAULT_VOICE, DEFAULT_SPEED) === '8c788dfb67ccbdb0',
    'kokoroKeyOf matches pinned literal key 8c788dfb67ccbdb0',
    kokoroKeyOf(['Hello world.'], DEFAULT_VOICE, DEFAULT_SPEED));
  const cmdKey1 = commandKeyOf(pExt, 'Look at how a cell turns DNA into protein.', 'ExtVoice');
  const cmdKey2 = commandKeyOf(pAlt, 'Look at how a cell turns DNA into protein.', 'AltVoice');
  ok(/^[0-9a-f]{16}$/.test(cmdKey1) && cmdKey1 !== '9aba6c2d04ddc2a9' && cmdKey1 !== cmdKey2,
    'commandKeyOf is 16-hex and isolated from Kokoro and other profiles', { cmdKey1, cmdKey2 });

  const secretSample = 'API error with AIzaSyD1234567890abcdefghijklmno, sk-proj1234567890abcdefghijkl, Bearer ya29.a0AfB_byC12345 and ya29.standaloneTok99';
  const redacted = redactSecrets(secretSample);
  ok(!redacted.includes('AIza') && !redacted.includes('sk-proj') && !redacted.includes('ya29.') && !redacted.includes('Bearer') && redacted.includes('[REDACTED]'),
    'redactSecrets strips AIza, sk-, Bearer, and ya29 token patterns', redacted);

  /* ------------------------------------------------------------------ 4. Atomic temp-path & failure-mode tests */
  const failDir = join(TMP, 'fail-cases');
  mkdirSync(failDir, { recursive: true });

  /* 4a. Crashing/partial provider writes truncated WAV to job.out then crashes -> ZERO cached file & ZERO temp files left! */
  const crashScript = join(TMP, 'crash-provider.mjs');
  writeFileSync(crashScript, `#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
/* Write a truncated/partial WAV with valid RIFF header to the handed temp path, then crash with secrets in stderr */
const partial = Buffer.alloc(60);
partial.write('RIFF', 0); partial.writeUInt32LE(999999, 4); partial.write('WAVE', 8);
writeFileSync(payload.jobs[0].out, partial);
process.stderr.write('boom: AIzaSyCrashSecret1234567890 sk-crashSecret987654321 Bearer ya29.crashTok12345\\n');
process.exit(1);
`);
  const crashOut = join(failDir, 'crash.wav');
  let crashErr = '';
  try {
    await runCommandSynth({ kind: 'command', profile: 'crash', cmd: ['node', crashScript] }, {
      protocol: 1, profile: 'crash', filmId: 'demo',
      jobs: [{ id: 's1.1', key: 'aaaa1111bbbb2222', rawText: 'Hi.', text: 'Hi.', out: crashOut }],
    });
  } catch (e) { crashErr = e.message; }
  ok(crashErr.includes('failed (1)'), 'crashing provider throws EnvError', crashErr);
  ok(!existsSync(crashOut), 'crashing/partial provider leaves ZERO cached file at job.out');
  ok(readdirSync(failDir).filter((f) => f.includes('.tmp')).length === 0,
    'crashing/partial provider leaves ZERO temp files on disk', readdirSync(failDir));
  ok(!crashErr.includes('AIzaSy') && !crashErr.includes('sk-crash') && !crashErr.includes('ya29.') && !crashErr.includes('Bearer') && crashErr.includes('[REDACTED]'),
    'runCommandSynth redacts AIza, sk-, and Bearer ya29 secrets from error output', crashErr);

  /* 4b. Missing output file (provider exits 0 without writing job.out) */
  const missingScript = join(TMP, 'missing-provider.mjs');
  writeFileSync(missingScript, `#!/usr/bin/env node
for await (const c of process.stdin) {}
process.exit(0);
`);
  const missingOut = join(failDir, 'missing.wav');
  ok(await throwsAsync(() => runCommandSynth({ kind: 'command', profile: 'noop', cmd: ['node', missingScript] }, {
    protocol: 1, profile: 'noop', filmId: 'demo',
    jobs: [{ id: 's1.1', key: 'cccc3333dddd4444', rawText: 'Hi.', text: 'Hi.', out: missingOut }],
  }), /did not write output/), 'missing output file throws EnvError');
  ok(!existsSync(missingOut), 'missing output leaves zero file at job.out');

  /* 4c. Provider exits 0 but writes corrupted/truncated WAV that fails ffprobe -> rejected, zero cached or temp file */
  const hasFfprobe = spawnSync('ffprobe', ['-version'], { encoding: 'utf8' }).status === 0;
  if (hasFfprobe) {
    const badWavScript = join(TMP, 'badwav-provider.mjs');
    writeFileSync(badWavScript, `#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
const bad = Buffer.alloc(64);
bad.write('RIFF', 0); bad.writeUInt32LE(56, 4); bad.write('WAVE', 8);
writeFileSync(payload.jobs[0].out, bad);
process.exit(0);
`);
    const badOut = join(failDir, 'bad.wav');
    ok(await throwsAsync(() => runCommandSynth({ kind: 'command', profile: 'badwav', cmd: ['node', badWavScript] }, {
      protocol: 1, profile: 'badwav', filmId: 'demo',
      jobs: [{ id: 's1.1', key: 'eeee5555ffff6666', rawText: 'Hi.', text: 'Hi.', out: badOut }],
    }), /ffprobe could not read/), 'exit-0 truncated WAV fails ffprobe validation');
    ok(!existsSync(badOut) && readdirSync(failDir).filter((f) => f.includes('.tmp')).length === 0,
      'exit-0 truncated WAV leaves zero cached file and zero temp files');
  }

  /* 4d. Hung provider times out cleanly and removes temp files */
  const hangScript = join(TMP, 'hang-provider.mjs');
  writeFileSync(hangScript, `#!/usr/bin/env node
setTimeout(() => {}, 30000);
`);
  const hangOut = join(failDir, 'hang.wav');
  ok(await throwsAsync(() => runCommandSynth({ kind: 'command', profile: 'hang', cmd: ['node', hangScript], timeoutMs: 250 }, {
    protocol: 1, profile: 'hang', filmId: 'demo',
    jobs: [{ id: 's1.1', key: '1111222233334444', rawText: 'Hi.', text: 'Hi.', out: hangOut }],
  }), /timed out/), 'hung provider times out cleanly');
  ok(!existsSync(hangOut) && readdirSync(failDir).filter((f) => f.includes('.tmp')).length === 0,
    'timed-out provider leaves zero cached or temp files');

  /* ------------------------------------------------------------------ 5. End-to-end mock command speak + cache isolation */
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

    const r1 = await speak(outDir, info, pExt);
    ok(r1.provider === 'command' && r1.profile === 'ext' && r1.spoken === 2 && r1.cached === 0 && r1.beats === 2 && r1.seconds > 0.5,
      'speak(ext) synthesizes 2 beats', r1);

    const captured = JSON.parse(readFileSync(captureFile, 'utf8'));
    ok(captured.protocol === 1 && captured.profile === 'ext' && captured.voice === null,
      'mock payload has protocol 1 and ignores Kokoro voice id from film', { protocol: captured.protocol, voice: captured.voice });
    ok(/\.wav\.tmp-\d+-0\.wav$/.test(captured.jobs[0].out),
      'external command receives unique temp .wav path (atomic staging)', captured.jobs[0].out);
    ok(captured.jobs.length === 2 && captured.jobs[0].rawText === 'Look at how a cell turns DNA into protein.',
      'mock job 0 receives raw English', captured.jobs[0]);
    ok(captured.jobs[1].rawText === 'Here A always pairs with T and ATP meets siRNA for sigma and kai squared.',
      'mock job 1 receives raw English + Greek + film pronounce without Kokoro hacks', captured.jobs[1]);

    const ix = JSON.parse(readFileSync(join(outDir, 'audio', 'index.json'), 'utf8'));
    ok(ix['s1.1'].provider === 'command' && ix['s1.1'].profile === 'ext' && ix['s1.1'].fingerprint === pExt.fingerprint,
      'audio/index.json stores provider, profile, and fingerprint', ix['s1.1']);

    const djs = readFileSync(join(outDir, 'durations.js'), 'utf8');
    ok(djs.includes('window.FABLE_AUDIO_CFG') && djs.includes('"provider":"command"'),
      'durations.js writes FABLE_AUDIO_CFG for film.html compatibility');

    /* Second run hits cache (0 spoken, 2 cached) */
    const r2 = await speak(outDir, info, pExt);
    ok(r2.spoken === 0 && r2.cached === 2, 'second speak(ext) hits cache cleanly', r2);

    /* Freshness isolation: fresh for ext, STALE for default Kokoro, STALE for alt profile! */
    const frExt = freshDurations(outDir, info, pExt);
    ok(Object.keys(frExt.durations).length === 2 && frExt.stale.length === 0, 'freshDurations(ext) sees 2 fresh beats', frExt);

    const frKokoro = freshDurations(outDir, info);
    ok(Object.keys(frKokoro.durations).length === 0 && frKokoro.stale.length === 2,
      'freshDurations(default kokoro) rejects command-provider entries as stale', frKokoro);

    const frAlt = freshDurations(outDir, info, pAlt);
    ok(Object.keys(frAlt.durations).length === 0 && frAlt.stale.length === 2,
      'freshDurations(other profile) rejects ext-provider entries as stale', frAlt);

    /* Branch-2 Kokoro index.json (NO provider field) stays 100% fresh for Kokoro while ext sees it stale */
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
    const frExt2 = freshDurations(outDir, info, pExt);
    ok(Object.keys(frExt2.durations).length === 0 && frExt2.stale.length === 2,
      'Branch-2 Kokoro index.json is marked stale when switching to command provider', frExt2);
  }

  /* ------------------------------------------------------------------ 6. CLI tests (exit codes, doctor redaction/lock, still/strip propagation) */
  const projDir = join(TMP, 'cli-proj');
  mkdirSync(join(projDir, 'films'), { recursive: true });
  writeFileSync(join(projDir, 'films', 'vp.js'), `Fable.film({
    id: 'vp', name: 'VP Test',
    shots: [{ id: 'c', card: true, say: 'Look at how a cell turns DNA into protein.', draw: (S) => Fable.look.card(S, ['VP']) }]
  });\n`);
  const cliEnv = { ...process.env, FABLE_HOME: FH };
  delete cliEnv.FABLE_VOICE_PROVIDER;
  const runCli = (args, extraEnv = {}) => spawnSync(FABLE, args, { encoding: 'utf8', env: { ...cliEnv, ...extraEnv } });

  /* Blueprint §5: --voice-cmd is NOT supported (rejected with exit 2) */
  const cNoVoiceCmd = runCli(['voice', 'vp', '--voice-cmd', `node ${mockScript}`, '--dir', projDir]);
  ok(cNoVoiceCmd.status === 2 && /unknown flag --voice-cmd/.test(cNoVoiceCmd.stdout + cNoVoiceCmd.stderr),
    'CLI rejects removed --voice-cmd flag with exit 2', { status: cNoVoiceCmd.status, out: cNoVoiceCmd.stdout });

  /* FABLE_VOICE_PROVIDER=ext rejected with exit 2 across voice, still, strip, doctor */
  for (const [label, args] of [
    ['voice', ['voice', 'vp', '--dir', projDir]],
    ['still', ['still', 'vp', 'c.1', '--dir', projDir]],
    ['strip', ['strip', 'vp', 'c.1', '--n', '2', '--dir', projDir]],
    ['doctor', ['doctor']],
  ]) {
    const r = runCli(args, { FABLE_VOICE_PROVIDER: 'ext' });
    ok(r.status === 2 && /not allowed/.test(r.stdout + r.stderr),
      `CLI ${label} rejects FABLE_VOICE_PROVIDER=ext with exit 2`, { status: r.status, out: r.stdout });
  }

  const cBogus = runCli(['voice', 'vp', '--voice-provider', 'bogus', '--dir', projDir]);
  ok(cBogus.status === 2 && /unknown voice provider "bogus"/.test(cBogus.stdout + cBogus.stderr),
    'CLI rejects --voice-provider bogus with exit 2', { status: cBogus.status, out: cBogus.stdout });

  const cLocked = runCli(['voice', 'vp', '--voice-provider', 'ext', '--dir', projDir], { FABLE_VOICE_PROVIDER: 'kokoro' });
  ok(cLocked.status === 2 && /locks this run to Kokoro/.test(cLocked.stdout + cLocked.stderr),
    'CLI rejects --voice-provider ext when FABLE_VOICE_PROVIDER=kokoro', { status: cLocked.status, out: cLocked.stdout });

  /* CLI doctor: (a) lists opt-in profiles, (b) redacts secrets from failing doctorCmd, (c) skips doctorCmd under FABLE_VOICE_PROVIDER=kokoro */
  const doctorMarker = join(TMP, 'doctor-ran.marker');
  const markerDoctorScript = join(TMP, 'doctor-marker.mjs');
  writeFileSync(markerDoctorScript, `#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
writeFileSync(${JSON.stringify(doctorMarker)}, 'ran');
process.stderr.write('doctor fail: AIzaSyDocSecret1234567890 sk-docSecret987654321 Bearer ya29.docTok12345\\n');
process.exit(1);
`);
  writeFileSync(join(FH, 'config.json'), JSON.stringify({
    voiceProfiles: {
      ext: { cmd: ['node', mockScript], voice: 'ExtVoice', ver: 1 },
      alt: { cmd: ['node', mockScript], voice: 'AltVoice', ver: 2 },
      leaker: { cmd: ['/nonexistent/tts-bin'], doctorCmd: ['node', markerDoctorScript] },
    },
  }));

  /* Under FABLE_VOICE_PROVIDER=kokoro, doctor MUST NOT run external profile doctorCmd! */
  const cDocLocked = runCli(['doctor'], { FABLE_VOICE_PROVIDER: 'kokoro' });
  ok(!existsSync(doctorMarker) && !/opt\s+leaker/.test(cDocLocked.stdout),
    'fable doctor under FABLE_VOICE_PROVIDER=kokoro does NOT execute external doctorCmd', cDocLocked.stdout);

  /* Without lock, doctor runs opt-in profiles AND redacts all secret patterns */
  const cDoc = runCli(['doctor']);
  ok(existsSync(doctorMarker), 'fable doctor runs opt-in doctorCmd when not locked to kokoro');
  ok(/opt\s+ext\s+configured/.test(cDoc.stdout) && /opt\s+leaker\s+not ready/.test(cDoc.stdout),
    'fable doctor reports opt-in profiles as opt without failing', cDoc.stdout);
  ok(!cDoc.stdout.includes('AIzaSy') && !cDoc.stdout.includes('sk-doc') && !cDoc.stdout.includes('ya29.') && !cDoc.stdout.includes('Bearer') && cDoc.stdout.includes('[REDACTED]'),
    'fable doctor redacts AIza, sk-, and Bearer ya29 secrets from doctorCmd output', cDoc.stdout);

  /* CLI end-to-end voice + notices + check + still + strip provider propagation (uses mock provider, $0 cost) */
  if (hasFfprobe && /ok\s+chrome/.test(cDoc.stdout)) {
    const cVoiceExt = runCli(['voice', 'vp', '--voice-provider', 'ext', '--dir', projDir]);
    ok(cVoiceExt.status === 0 && /voice ext \(ExtVoice\): 1 beats, 1 spoken, 0 cached/.test(cVoiceExt.stdout),
      'CLI fable voice --voice-provider ext succeeds end-to-end', cVoiceExt.stdout + cVoiceExt.stderr);
    ok(cVoiceExt.stdout.includes('profile "ext" (mock-provider.mjs)'),
      'provider notice prints script name (mock-provider.mjs) instead of bare node', cVoiceExt.stdout);

    const cCheckDefault = runCli(['check', 'vp', '--dir', projDir]);
    ok(cCheckDefault.status === 0 && /1 stale: run fable voice/.test(cCheckDefault.stdout),
      'CLI fable check (default kokoro) marks ext-provider audio stale', cCheckDefault.stdout);

    const cCheckExt = runCli(['check', 'vp', '--voice-provider', 'ext', '--dir', projDir]);
    ok(cCheckExt.status === 0 && /voice 1\/1\)/.test(cCheckExt.stdout) && !/stale/.test(cCheckExt.stdout),
      'CLI fable check --voice-provider ext sees ext audio as fresh', cCheckExt.stdout);

    const cStillExt = runCli(['still', 'vp', 'c.1', '--voice-provider', 'ext', '--dir', projDir]);
    ok(cStillExt.status === 0 && existsSync(join(projDir, 'out', 'vp', 'stills', 'still-01-b1.png')),
      'CLI fable still --voice-provider ext succeeds', cStillExt.stdout + cStillExt.stderr);

    const cStripExt = runCli(['strip', 'vp', 'c.1', '--n', '2', '--voice-provider', 'ext', '--dir', projDir]);
    ok(cStripExt.status === 0 && existsSync(join(projDir, 'out', 'vp', 'strip-c-b1.png')),
      'CLI fable strip --voice-provider ext succeeds', cStripExt.stdout + cStripExt.stderr);

    /* Switching from ext to alt prints a one-line notice about prior provider on disk */
    const cVoiceAlt = runCli(['voice', 'vp', '--voice-provider', 'alt', '--dir', projDir]);
    ok(cVoiceAlt.status === 0 && /audio on disk came from command:ext; re-voicing with profile "alt" \(mock-provider\.mjs\)/.test(cVoiceAlt.stdout),
      'switching providers prints one-line notice before re-voicing', cVoiceAlt.stdout);
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`voice-providers: ${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
