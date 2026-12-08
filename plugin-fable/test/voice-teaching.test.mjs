// Teaching pace, pauses, think holds, sentence split, pronunciation normalizer, audio freshness, mix gain and plan lint checks.
// Pure Node (no Chrome, no Kokoro model needed); the measured-gain check needs ffmpeg and the sentence-join check a Python
// with numpy (each is skipped, with a line, when missing).   node test/voice-teaching.test.mjs
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { runInNewContext } from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SPEED, VOICE_VER, SENTENCE_PAUSE, VOICE, normalizeForSpeech, countSpokenWords, pronounceStamp, freshDurations, splitSentences, speechSegments } from '../kit/tools/voice.mjs';
import { staticGainDb, mixAudio } from '../kit/tools/film.mjs';
import * as voiceMod from '../kit/tools/voice.mjs';
import { planLint, RANGE } from '../kit/tools/plan.mjs';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0, n = 0;
function ok(cond, name, got) { n++; if (!cond) { bad++; console.log(`FAIL ${name}${got !== undefined ? ': got ' + JSON.stringify(got) : ''}`); } }
function throws(fn, pat) { try { fn(); return false; } catch (e) { return pat ? pat.test(e.message) : true; } }
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const eq = (text, pr, want, name) => { const got = normalizeForSpeech(text, pr); ok(got === want, name, got); };

/* 1. Voice: flat 0.84 speed, sentence pause, no WPM clamp, pronunciation normalizer */
ok(DEFAULT_SPEED === 0.84, 'DEFAULT_SPEED is 0.84', DEFAULT_SPEED);
ok(VOICE_VER === 4, 'VOICE_VER is 4', VOICE_VER);
ok(SENTENCE_PAUSE === 0.62, 'SENTENCE_PAUSE is 0.62 s', SENTENCE_PAUSE);
ok(!('adaptiveSpeed' in voiceMod) && !('WPM_CLAMP' in voiceMod), 'adaptive WPM clamp removed');
ok(countSpokenWords('twenty-four plus fifty-six') === 5, 'hyphenated numbers count as separate spoken words', countSpokenWords('twenty-four plus fifty-six'));
eq('A Poisson curve.', null, 'A pwah-sahn curve.', 'built-in Poisson');
eq('A Poisson curve.', { Poisson: 'pwa-son' }, 'A pwa-son curve.', 'custom pronounce overrides built-in');
eq('who is at risk', { WHO: 'W H O' }, 'who is at risk', 'custom pronounce is case-sensitive');
eq('The WHO report.', { WHO: 'W H O' }, 'The W H O report.', 'custom pronounce applies on exact case');
eq('Pay x now.', { x: 'cost $& here' }, 'Pay cost $& here now.', '$& in a value is not expanded');
eq('The χ² test (χ²).', { 'χ²': 'kai squared' }, 'The kai squared test (kai squared).', 'Unicode key matches literally');
eq('An H&E slide.', { 'H&E': 'H and E' }, 'An H and E slide.', 'punctuation key matches literally');
eq('Use DNA here.', { DNA: 'D-N-eh' }, 'Use D-N-eh here.', 'custom key overrides raw acronym');
eq('Poisson regression is not Poisson.', { 'Poisson regression': 'pwa-son regression' }, 'pwa-son regression is not pwah-sahn.', 'longest custom key first, built-in on the rest');
eq('She does tai chi.', null, 'She does tai chi.', '"tai chi" stays "tai chi"');
eq('The chi-square test.', null, 'The kai-square test.', 'chi-square -> kai-square');
eq('It is chi-squared, or chi squared.', null, 'It is kai-squared, or kai squared.', 'chi-squared and chi squared');
eq('A curve with χ and σ.', null, 'A curve with kai and sigma.', 'Greek letters spoken');
eq('DNA makes mRNA and RNA.', null, 'DNA makes mRNA and RNA.', 'DNA, mRNA, RNA stay unsplit for espeak-ng');
eq('An RDT with PPV and TP.', null, 'An RDT with PPV and TP.', 'one-off acronyms are left to the film pronounce');
eq('softmax after ReLU, then UMAP and t-SNE.', null, 'soft-max after rel-loo, then U-map and T-snee.', 'ML terms');
ok(pronounceStamp({ b: '2', a: '1' }) === '{"a":"1","b":"2"}' && pronounceStamp(null) === '{}', 'pronounce stamp is sorted JSON', pronounceStamp({ b: '2', a: '1' }));

/* 1a0. Kokoro R2 standalone-A ("eh"), dogma beats, adversarial 40 controls, siRNA, and short-utterance acronyms */
eq('How does a cell turn DNA into a protein?', null, 'How does a cell turn DNA into a protein?', 'dogma card: DNA unsplit, articles safe');
eq('A single typo in DNA changes the whole message.', null, 'A single typo in DNA changes the whole message.', 'dogma typo.1: DNA unsplit, sentence-initial A safe');
eq('DNA holds the code, mRNA carries it, and a ribosome builds the protein.', null, 'DNA holds the code, mRNA carries it, and a ribosome builds the protein.', 'dogma path.1: DNA/mRNA unsplit, article safe');
eq('It opens into two bases, A and T.', null, 'It opens into two bases, eh and T.', 'dogma rung.2: R2 fixes A and T');
eq('A always pairs with T.', null, 'eh always pairs with T.', 'dogma lock.1: R2 fixes A always');
eq('A always pairs with T.', { A: 'alpha' }, 'alpha always pairs with T.', 'custom pronounce overrides R2');

const R2_LETTER_EXPECTED = [
  ['A always pairs with T.', 'eh always pairs with T.'],
  ['It opens into two bases, A and T.', 'It opens into two bases, eh and T.'],
  ['Compare A and B.', 'Compare eh and B.'],
  ['Group A has five students.', 'Group eh has five students.'],
  ['Vitamin A helps the eye.', 'Vitamin eh helps the eye.'],
  ['Let A be the matrix.', 'Let eh be the matrix.'],
  ['Set a equal to five.', 'Set eh equal to five.'],
  ['The base A is a purine.', 'The base eh is a purine.'],
  ['Point A moves right.', 'Point eh moves right.'],
  ['Then A goes to the ribosome.', 'Then eh goes to the ribosome.'],
  ['If a is three, b is four.', 'If eh is three, b is four.'],
  ['Add a and b.', 'Add eh and b.'],
];
for (const [src, want] of R2_LETTER_EXPECTED) eq(src, null, want, 'R2 letter-A: ' + src);

const R2_UNCHANGED_CONTROLS = [
  /* 24 adversarial article controls (0 harm required) */
  'Call the first one A, and the second B.', 'A cell turns DNA into a protein.',
  'A minus sign is one student speaking against the pattern.', 'A plus sign says the gaps agree.',
  'A can of soda holds twelve ounces.', 'A will to win matters.', 'A times table helps here.',
  'A never-ending loop appears.', 'A would-be answer fails.', 'A to-do list grows.',
  'A pairs trade is risky.', 'Set a goal first.', 'Let a cell grow.',
  'When a plus sign appears, the gaps agree.', 'For a to-do list this is fine.',
  'Give each sample a number.', 'A squared paper sheet helps.', 'If a times table is known, skip it.',
  'It works. A cell divides.', 'One fact: A cell divides.', 'How does a cell turn DNA into a protein?',
  'Half a second later it lands.', 'What a result.', 'Such a one is rare.',
  /* Unicode non-ASCII + closing-quote/ellipsis/paren lookbehind regressions */
  'La Niña is cold.', 'A piña or mango.', '“Stop.” A cell divides.', 'Wait… A cell divides.', 'Step 1) A cell divides.',
  /* 4 ambiguous letter cases intentionally left untouched for film pronounce */
  'Where a plus b is ten.', 'A pairs with T.', 'A has two rings.', 'Divide a by b.',
];
for (const src of R2_UNCHANGED_CONTROLS) eq(src, null, src, 'R2 safe: ' + src);

eq('siRNA', null, 'S-I RNA', 'siRNA alone');
eq('siRNA silences the gene.', null, 'S-I RNA silences the gene.', 'siRNA start');
eq('The siRNA silences the gene.', null, 'The S-I RNA silences the gene.', 'siRNA middle');
eq('This cell uses siRNA.', null, 'This cell uses S-I RNA.', 'siRNA end');
eq('Multiple siRNAs bind here.', null, 'Multiple S-I RNAs bind here.', 'siRNAs plural');
eq('SiRNA starts the sentence.', null, 'S-I RNA starts the sentence.', 'capitalized SiRNA');
eq('The siRNA silences the gene.', { siRNA: 'ess eye RNA' }, 'The ess eye RNA silences the gene.', 'custom pronounce overrides siRNA');

eq('ATP', null, 'eh-T-P', 'clause upper>=lower 1w ATP');
eq('Use ATP.', null, 'Use eh-T-P.', 'clause upper>=lower 2w ATP');
eq('It is ATP.', null, 'It is eh-T-P.', 'clause upper>=lower 3w ATP');
eq('The cell grows. Use ATP.', null, 'The cell grows. Use eh-T-P.', 'upper-heavy sentence inside multi-sentence text');
eq('In short, use ATP.', null, 'In short, use eh-T-P.', 'comma clause upper>=lower ATP');
eq('One number, the AUC, sums it up.', null, 'One number, the eh-U-C, sums it up.', 'comma clause upper>=lower AUC');
eq('Two tools, EEG and ECG, read it.', null, 'Two tools, E-E-G and E-C-G, read it.', 'comma clause upper>=lower EEG and ECG');
eq('Not ATP but ADP.', null, 'Not eh-T-P but eh-D-P.', 'sentence upper>=lower ATP/ADP');
eq('ATP and ADP are AMP.', null, 'eh-T-P and eh-D-P are eh-M-P.', 'sentence upper>=lower ATP/ADP/AMP');
eq('Which is bigger, MAE or MSE?', null, 'Which is bigger, M-eh-E or MSE?', 'comma clause upper>=lower MAE');
eq('ATP powers cells.', null, 'ATP powers cells.', 'lower-heavy clause leaves ATP unsplit');
eq('The IQR grows.', null, 'The IQR grows.', 'lower-heavy clause leaves IQR unsplit');
eq('Cells use ATP every day.', null, 'Cells use ATP every day.', 'normal sentence leaves ATP unsplit');
eq('Use ATP.', { ATP: 'adenosine triphosphate' }, 'Use adenosine triphosphate.', 'custom pronounce overrides clause ATP');
eq('A is ATP.', null, 'eh is eh-T-P.', 'R2 + clause ATP compose cleanly');
eq('siRNA and ATP.', null, 'S-I RNA and eh-T-P.', 'siRNA + clause ATP compose cleanly');
for (const [ac, spRep] of [
  ['ADP', 'eh-D-P'], ['AMP', 'eh-M-P'], ['NAD', 'N-eh-D'], ['FAD', 'F-eh-D'],
  ['AUC', 'eh-U-C'], ['ROC', 'R-O-C'], ['VAE', 'V-eh-E'], ['MAE', 'M-eh-E'],
  ['IQR', 'I-Q-R'], ['LED', 'L-E-D'], ['EEG', 'E-E-G'], ['ECG', 'E-C-G'], ['EM', 'E-M'],
]) {
  eq(`Use ${ac}.`, null, `Use ${spRep}.`, `short 2w ${ac}`);
  eq(`The model uses ${ac} to explain data.`, null, `The model uses ${ac} to explain data.`, `normal sentence leaves ${ac}`);
}

/* 1a. Sentence split (one wav per beat, sentences joined by SENTENCE_PAUSE of silence) */
const sp = (text, want, name) => { const got = splitSentences(text); ok(JSON.stringify(got) === JSON.stringify(want), 'split: ' + name, got); };
sp('The cell grows fast. Then the wall stops it.', ['The cell grows fast.', 'Then the wall stops it.'], 'two plain sentences');
sp('Is the line too high? It sinks now! Then it stops here.', ['Is the line too high?', 'It sinks now!', 'Then it stops here.'], 'question and exclamation');
sp('The cell copies the gene. mRNA carries it out.', ['The cell copies the gene.', 'mRNA carries it out.'], 'next sentence starts with mRNA');
sp('Acid lowers the number fast. pH falls below seven.', ['Acid lowers the number fast.', 'pH falls below seven.'], 'next sentence starts with pH');
sp('She said "It works." Then she left the lab.', ['She said "It works."', 'Then she left the lab.'], 'closing quote stays with its sentence');
sp('The value rises fast (as expected.) The next one falls.', ['The value rises fast (as expected.)', 'The next one falls.'], 'closing parenthesis stays with its sentence');
sp('It is at least sixty-three. "Now count again," she said.', ['It is at least sixty-three.', '"Now count again," she said.'], 'opening quote starts a sentence');
sp('The share is 63.2 percent of all cases.', ['The share is 63.2 percent of all cases.'], 'decimal is not a break');
sp('Dr. Lee and Mr. Kim met Mrs. Park and Ms. Cho.', ['Dr. Lee and Mr. Kim met Mrs. Park and Ms. Cho.'], 'Dr. Mr. Mrs. Ms. are not breaks');
sp('Prof. Lee spoke. The class listened well.', ['Prof. Lee spoke.', 'The class listened well.'], 'Prof. is not a break');
sp('Cats vs. Dogs is an old fight here.', ['Cats vs. Dogs is an old fight here.'], 'vs. is not a break');
sp('Some acids, e.g. Vinegar, are weak ones.', ['Some acids, e.g. Vinegar, are weak ones.'], 'e.g. is not a break');
sp('One unit, i.e. One block, fills the gap.', ['One unit, i.e. One block, fills the gap.'], 'i.e. is not a break');
sp('In the U.S. People use feet. Others use metres.', ['In the U.S. People use feet.', 'Others use metres.'], 'U.S. is not a break');
sp('The test by J. Smith was clear. It worked well.', ['The test by J. Smith was clear.', 'It worked well.'], 'single-letter initial is not a break');
sp('Wait... It moved again. Then it stopped there.', ['Wait... It moved again.', 'Then it stopped there.'], 'ellipsis is not a break');
sp('Why? Because it grows fast.', ['Why? Because it grows fast.'], 'short first sentence (< 3 words) joins the next');
sp('The line sinks to four. Look.', ['The line sinks to four. Look.'], 'trailing short fragment joins the one before');
sp('the line sinks. then it stops.', ['the line sinks. then it stops.'], 'no break before a lowercase word');
sp('  One  sentence   only here  ', ['One sentence only here'], 'whitespace collapsed, one sentence');
ok(JSON.stringify(splitSentences('')) === '[]', 'split: empty say gives no sentences', splitSentences(''));
const seg1 = speechSegments('Poisson counts are rare. The DNA test uses χ².', { 'χ²': 'kai squared' });
ok(JSON.stringify(seg1.segments) === JSON.stringify(['pwah-sahn counts are rare.', 'The DNA test uses kai squared.']), 'speechSegments splits then normalizes each sentence', seg1);
ok(seg1.spokenText === 'pwah-sahn counts are rare. The DNA test uses kai squared.', 'speechSegments spokenText joins the sentences', seg1.spokenText);
ok(speechSegments('', null).segments.length === 0, 'speechSegments of empty say is empty');

/* 1c. One static mix gain per build: peak toward -1.5 dBFS, at most +4.5 dB */
ok(staticGainDb(-5) === 3.5 && staticGainDb(-10) === 4.5 && staticGainDb(-0.5) === -1 && staticGainDb(NaN) === 0, 'staticGainDb -5 -> 3.5, -10 -> 4.5, -0.5 -> -1.0, NaN -> 0', [-5, -10, -0.5, NaN].map(staticGainDb));

/* 1b. Freshness: stale pre-version audio re-speaks */
const tmp = mkdtempSync(join(tmpdir(), 'fable-vt-'));
try {
  mkdirSync(join(tmp, 'audio'));
  const wav = Buffer.alloc(100); wav.write('RIFF', 0, 'ascii'); wav.write('WAVE', 8, 'ascii');
  writeFileSync(join(tmp, 'audio', 'a.wav'), wav);
  const say = 'The DNA strand.', spoken = speechSegments(say).spokenText;
  const base = { file: 'audio/a.wav', text: say, voice: 'af_heart', speed: 0.84, sec: 2 };
  writeFileSync(join(tmp, 'audio', 'index.json'), JSON.stringify({
    's.1': { ...base, spokenText: spoken, ver: VOICE_VER },
    't.1': { ...base },
    'u.1': { ...base, spokenText: spoken },
  }));
  const shots = ['s', 't', 'u'].map((id) => ({ beats: [{ key: id + '.1', say }] }));
  const fd = freshDurations(tmp, { shots, voice: 'af_heart' });
  ok(fd.durations['s.1'] === 2, 'current-version audio is fresh', fd);
  ok(fd.stale.includes('t.1') && fd.stale.includes('u.1'), 'audio without spokenText or version is stale', fd.stale);
  const fd2 = freshDurations(tmp, { shots, voice: 'af_heart', pronounce: { DNA: 'D-N-eh' } });
  ok(fd2.stale.includes('s.1'), 'a pronounce change makes audio stale', fd2.stale);
} finally { rmSync(tmp, { recursive: true, force: true }); }

/* 2. Film kernel: timing, named pauses, think post-speech floor, leads, cutHold, pronounce field */
const ctx = { window: { Fable: { geo: { box: (x, y, w, h) => ({ x, y, w, h }) } } } };
for (const f of ['kit.js', 'film.js']) runInNewContext(readFileSync(join(PLUGIN, 'kit', 'kernel', f), 'utf8'), ctx);
const F = ctx.window.Fable;
const draw = () => {};
const T = F.filmTiming;

ok(F.sayWords('twenty-four false positives') === 4, 'film.js sayWords splits hyphens', F.sayWords('twenty-four false positives'));
ok(T.wps === 2.4 && T.est === 0.5 && T.gap === 0.82 && T.hold === 0.9 && T.cutHold === 1.2 && T.maxGap === 2.77, 'TIMING wps 2.4, est 0.5, gap 0.82, hold 0.9, cutHold 1.2, maxGap 2.77', T);
ok(T.leadScene === 0.35 && T.leadBeat === 0.12 && T.leadCard === 0.2 && T.land === undefined, 'TIMING leads, no TIMING.land', T);
ok(F.filmLimits.say === 28, 'LIMIT.say is 28', F.filmLimits.say);

const fm = F.film({
  id: 'vt1', name: 'Voice & Teaching', pronounce: { Balochistan: 'buh-loh-chi-stahn' },
  shots: [
    { id: 'c', card: true, say: 'Why does eighty drop to sixty-three?', draw },
    { id: 's1', scene: 'a', draw, beats: [
      { say: 'Look at the seventy healthy people.', pause: 'short', show: 'p' },
      { say: 'Eighty percent of seventy is fifty-six.', pause: 'land', focus: 'p' }
    ] },
    { id: 's2', scene: 'a', draw, think: 4, say: 'What happens when fourteen false positives join twenty-four true positives?' },
    { id: 's3', scene: 'b', draw, say: 'Twenty-four over thirty-eight is sixty-three point two percent.', pause: 'breath' }
  ]
});
ok(fm.pronounce && fm.pronounce.Balochistan === 'buh-loh-chi-stahn', 'pronounce stored on film');
ok(throws(() => F.film({ id: 'badp', shots: [{ id: 's', draw, say: 'Hi', pause: 'huge' }] }), /unknown pause "huge"/), 'unknown pause name refused');
ok(throws(() => F.film({ id: 'badt', shots: [{ id: 's', draw, say: 'Hi', think: -1 }] }), /think must be seconds/), 'negative think refused');
ok(throws(() => F.film({ id: 'badpr', pronounce: 'nope', shots: [{ id: 's', draw, say: 'Hi' }] }), /pronounce must be an object/), 'non-object pronounce refused');

const info = F.filmInfo('vt1', { 'c.1': 3.0, 's1.1': 2.5, 's1.2': 3.0, 's2.1': 4.0, 's3.1': 4.0 });
ok(near(info.shots[0].beats[0].lead, 0.2), 'card beat gets 0.2 s lead', info.shots[0].beats[0].lead);
ok(near(info.shots[1].beats[0].lead, 0.35), 'scene-start beat gets 0.35 s lead', info.shots[1].beats[0].lead);
ok(near(info.shots[1].beats[1].lead, 0.12), 'mid-scene beat gets 0.12 s lead', info.shots[1].beats[1].lead);
ok(near(info.shots[1].beats[0].dur, 0.35 + 2.5 + 0.82 + 0.7), 'beat = lead + audio + gap + pause', info.shots[1].beats[0].dur);
ok(near(info.shots[1].beats[0].pause, 0.7) && near(info.shots[1].beats[1].pause, 1.3), 'short/land pauses resolve', [info.shots[1].beats[0].pause, info.shots[1].beats[1].pause]);
ok(near(info.shots[3].beats[0].pause, 1.7), 'breath pause resolves to 1.7 s', info.shots[3].beats[0].pause);
ok(near(info.shots[0].hold, 1.2), 'shot before scene cut gets 1.2 s cutHold (total gap 2.37 <= 2.77)', info.shots[0].hold);
const gap12 = (info.shots[2].beats[0].abs + info.shots[2].beats[0].lead) - (info.shots[1].beats[1].abs + info.shots[1].beats[1].lead + info.shots[1].beats[1].audio);
ok(near(gap12, 2.77), 'land pause + hold capped at 2.77 s total silence between voiced beats', gap12);
const gap23 = (info.shots[3].beats[0].abs + info.shots[3].beats[0].lead) - (info.shots[2].beats[0].abs + info.shots[2].beats[0].lead + info.shots[2].beats[0].audio);
ok(near(gap23, 2.77), 'think: 4 capped at 2.77 s total silence between voiced beats', gap23);

/* 3. Plan lint */
ok(RANGE.say[1] === 28 && RANGE.sentence === 22 && RANGE.staticSec === 11 && RANGE.minBreathPct === 20, 'RANGE say 28, sentence 22, static 11 s, breath 20%', RANGE);
ok(RANGE.shots.join() === '12,32' && RANGE.beats.join() === '30,95' && RANGE.secs.join() === '75,480', 'RANGE film size 12..32, 30..95, 75..480', RANGE);
const pl = planLint(info, []);
ok(!pl.problems.some((p) => p.rule === 'camWords'), '"look at the" does not trigger camWords', pl.problems.filter((p) => p.rule === 'camWords'));
ok(typeof pl.stats.breathPct === 'number' && pl.stats.breathPct >= 20, 'breathPct reported and healthy', pl.stats.breathPct);
ok(!pl.problems.some((p) => p.rule === 'lowBreath'), 'no lowBreath on a short film', pl.problems);

const rules = (id, durs) => planLint(F.filmInfo(id, durs), []).problems;
/* light walk: every beat moves the focus or the camera, ~8.7 s each -> no staticBeat */
F.film({ id: 'vt3', name: 'Light walk', shots: [
  { id: 'c', card: true, say: 'A title card here.', draw },
  { id: 'w', scene: 'x', draw, beats: [
    { say: 'Look at the left part of the cell now.', show: ['a', 'b'] },
    { say: 'Now watch the right part of the cell.', focus: 'b' },
    { say: 'Then the whole cell comes back in view.', cam: 'wide' },
    { say: 'And the left part holds the key again.', focus: 'a' },
  ] },
] });
const p3 = rules('vt3', { 'c.1': 2, 'w.1': 8, 'w.2': 8, 'w.3': 8, 'w.4': 8 });
ok(!p3.some((p) => p.rule === 'staticBeat'), 'staticBeat does not fire on light-walk (focus/cam) beats', p3.filter((p) => p.rule === 'staticBeat'));
/* static run: one show, then three still beats of ~4.7 s -> > 11 s since the last change, warned once */
F.film({ id: 'vt4', name: 'Static run', shots: [
  { id: 'c', card: true, say: 'A title card here.', draw },
  { id: 'w', scene: 'x', draw, beats: [
    { say: 'Here is one small cell on the page.', show: 'a' },
    { say: 'It keeps its water in a tight wall.' },
    { say: 'The wall holds when the water pushes out.' },
    { say: 'So the cell stays firm and full of water.' },
  ] },
] });
const p4 = rules('vt4', { 'c.1': 2, 'w.1': 4, 'w.2': 4, 'w.3': 4, 'w.4': 4 });
const st4 = p4.filter((p) => p.rule === 'staticBeat');
ok(st4.length === 1 && st4[0].at === '02.3 w', 'staticBeat fires once, on the beat that passes 11 s of a static run', st4);
/* one long show beat > 11 s is caught too */
const p4b = rules('vt4', { 'c.1': 2, 'w.1': 12, 'w.2': 1, 'w.3': 1, 'w.4': 1 });
ok(p4b.some((p) => p.rule === 'staticBeat'), 'staticBeat fires on one overly long show beat', p4b);

F.film({ id: 'vt2', name: 'Warn checks', shots: [
  { id: 'c', card: true, say: 'Title card.', draw },
  { id: 'w', scene: 'x', draw, beats: [
    { say: 'Zoom in on this diagram right now.', show: 'a' },
    { say: 'This single sentence keeps going on and on with way more than twenty two spoken words in one breath without ever stopping cleanly for us.', show: 'b' },
  ] },
] });
const p2 = rules('vt2', {});
ok(p2.some((p) => p.rule === 'camWords'), 'zoom in still triggers camWords', p2);
ok(p2.some((p) => p.rule === 'longSentence'), 'sentence > 22 words triggers longSentence', p2);

/* low breath: 10+ beats of nearly wall-to-wall speech */
F.film({ id: 'vt5', name: 'No breath', shots: [
  { id: 'c', card: true, say: 'A title card here.', draw },
  { id: 'w', scene: 'x', draw, beats: Array.from({ length: 10 }, (_, i) => ({ say: 'One more long spoken line goes here.', show: 'p' + i })) },
] });
const durs5 = { 'c.1': 2 }; for (let i = 1; i <= 10; i++) durs5['w.' + i] = 10;
const p5 = planLint(F.filmInfo('vt5', durs5), []);
ok(p5.stats.breathPct < 20 && p5.problems.some((p) => p.rule === 'lowBreath'), 'lowBreath fires under 20% silence', [p5.stats.breathPct, p5.problems.map((p) => p.rule)]);

/* 4. Pre-commit audit regressions */
/* 4a. every voiced gap is capped at 2.77 s, even when a beat's own pause would pass it */
const gapAt = (inf, i1, m1, i2, m2) => { const a = inf.shots[i1].beats[m1], b = inf.shots[i2].beats[m2]; return (b.abs + b.lead) - (a.abs + a.lead + a.audio); };
const say8 = 'Look at the small cell on the page.';
F.film({ id: 'gA', shots: [{ id: 'c', card: true, say: 'A title card.', draw },
  { id: 's1', scene: 'a', draw, say: say8, pause: 5 }, { id: 's2', scene: 'a', draw, say: say8 }] });
const gA = gapAt(F.filmInfo('gA', { 'c.1': 2, 's1.1': 3, 's2.1': 3 }), 1, 0, 2, 0);
ok(near(gA, 2.77), 'pause: 5 on the last beat of a shot (same scene): silence gap is 2.77 s', gA);
F.film({ id: 'gB', shots: [{ id: 'c', card: true, say: 'A title card.', draw },
  { id: 's1', scene: 'a', draw, say: say8, pause: 'breath' }, { id: 's2', scene: 'b', draw, say: say8 }] });
const gB = gapAt(F.filmInfo('gB', { 'c.1': 2, 's1.1': 3, 's2.1': 3 }), 1, 0, 2, 0);
ok(near(gB, 2.77), "pause: 'breath' before a scene cut: silence gap is 2.77 s", gB);
F.film({ id: 'gC', shots: [{ id: 'c', card: true, say: 'A title card.', draw },
  { id: 's1', scene: 'a', draw, think: 4, say: 'What happens to the cell now?', pause: 'breath' }, { id: 's2', scene: 'b', draw, say: say8 }] });
const gC = gapAt(F.filmInfo('gC', { 'c.1': 2, 's1.1': 3, 's2.1': 3 }), 1, 0, 2, 0);
ok(near(gC, 2.77), "think: 4 + pause: 'breath' before a scene cut: silence gap is 2.77 s", gC);
F.film({ id: 'gT20', shots: [{ id: 'c', card: true, say: 'A title card.', draw },
  { id: 's1', scene: 'a', draw, think: 2.0, say: 'What happens to the cell now?' }, { id: 's2', scene: 'b', draw, say: say8 }] });
const gT20 = gapAt(F.filmInfo('gT20', { 'c.1': 2, 's1.1': 3, 's2.1': 3 }), 1, 0, 2, 0);
ok(near(gT20, 2.27), 'think: 2.0 compensated by +0.27 s -> 2.27 s timeline (2.33 s heard)', gT20);
F.film({ id: 'gT25', shots: [{ id: 'c', card: true, say: 'A title card.', draw },
  { id: 's1', scene: 'a', draw, think: 2.5, say: 'What happens to the cell now?' }, { id: 's2', scene: 'b', draw, say: say8 }] });
const gT25 = gapAt(F.filmInfo('gT25', { 'c.1': 2, 's1.1': 3, 's2.1': 3 }), 1, 0, 2, 0);
ok(near(gT25, 2.77), 'think: 2.5 compensated by +0.27 s -> 2.77 s timeline (2.83 s heard)', gT25);
F.film({ id: 'gD', shots: [{ id: 'c', card: true, draw, beats: [{ say: 'A title card here.', pause: 5 }, { say: 'And its second line.' }] },
  { id: 's1', scene: 'a', draw, say: say8 }] });
const gD = gapAt(F.filmInfo('gD', { 'c.1': 2, 'c.2': 2, 's1.1': 3 }), 0, 0, 0, 1);
ok(near(gD, 2.77), '2-beat card, pause: 5 on beat 1: silence gap is 2.77 s', gD);
ok(throws(() => F.film({ id: 'gE', shots: [{ id: 's', draw, say: 'Hi there you.', pause: true }] }), /pause must be seconds/), 'pause: true is refused (not 1 s)');
ok(!('filmLead' in F), 'dead Fable.filmLead removed');

/* 4b. voice: parked custom values never collide; Greek spacing; lowercase single letters end sentences */
const pk = normalizeForSpeech('Group P0 ran the AB test.', { P0: 'pee zero', AB: 'eh bee' });
ok(pk === 'Group pee zero ran the eh bee test.' && !/[\u0000-]/.test(pk), 'pronounce keys P0 + AB both substituted, no placeholder left', pk);
eq('A β-cell.', null, 'A beta-cell.', 'β-cell -> beta-cell (no space before the hyphen)');
eq('It is 5 µm wide.', null, 'It is 5 mu m wide.', 'micro sign: 5 µm -> 5 mu m');
eq('Two at 2σ.', null, 'Two at 2 sigma.', '2σ -> 2 sigma');
eq('Call it σ.', null, 'Call it sigma.', 'σ. -> sigma.');
sp('Call this number k. Now watch k grow fast.', ['Call this number k.', 'Now watch k grow fast.'], 'a lowercase single letter ends a sentence');
sp('Dr. J. Smith arrived.', ['Dr. J. Smith arrived.'], 'Dr. J. Smith stays one sentence');

/* 4c. plan: longSentence uses the voice's own split, so Dr. does not hide a 24-word sentence */
F.film({ id: 'gF', shots: [{ id: 'c', card: true, say: 'A title card here.', draw },
  { id: 'w', scene: 'x', draw, beats: [{ say: 'The small cell that keeps its water inside a tight wall was first drawn by Dr. Lee who saw it hold firm under pressure.', show: 'a' }] }] });
const pF = rules('gF', {});
ok(pF.some((p) => p.rule === 'longSentence' && /24 words/.test(p.msg)), 'longSentence catches a 24-word sentence with Dr. inside', pF);

/* 4d. the player (film.html) agrees with the voice tool */
const html = readFileSync(join(PLUGIN, 'kit', 'film.html'), 'utf8');
const hSpeed = (html.match(/L\.speed != null \? L\.speed : ([\d.]+)/) || [])[1], hVer = (html.match(/wantVer = (\d+)/) || [])[1];
ok(+hSpeed === DEFAULT_SPEED, 'film.html default speed equals DEFAULT_SPEED', hSpeed);
ok(+hVer === VOICE_VER, 'film.html wantVer equals VOICE_VER', hVer);
ok(/window\.FABLE_PRONOUNCE\[fid\] === JSON\.stringify/.test(html), 'film.html checks FABLE_PRONOUNCE');
ok(/B\[k\]\.abs - B\[k\]\.lead/.test(html), 'film.html subtracts the beat lead in playback sync');

/* 4e. measured static gain: mixAudio lifts a quiet voice by exactly staticGainDb(peak) */
const ff = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
if (ff.status !== 0) console.log('voice-teaching: ffmpeg gain test skipped (no ffmpeg)');
else {
  const gt = mkdtempSync(join(tmpdir(), 'fable-gain-'));
  try {
    const src = join(gt, 'quiet.wav'), out = join(gt, 'track.wav');
    const mk = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'aevalsrc=0.1*sin(2*PI*440*t):s=48000:d=0.2', '-ac', '1', src], { encoding: 'utf8' });
    ok(mk.status === 0, 'ffmpeg made a 0.2 s quiet sine', mk.stderr);
    const peakOf = (f) => { const r = spawnSync('ffmpeg', ['-v', 'info', '-nostats', '-i', f, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }); const m = r.stderr.match(/max_volume:\s*(-?[0-9.]+) dB/); return m ? +m[1] : NaN; };
    const before = peakOf(src);
    const lvl = await mixAudio(['-i', src], '[0:a]aformat=sample_fmts=fltp:channel_layouts=mono[out]', out, true);
    const after = peakOf(out);
    ok(lvl.gainDb === staticGainDb(lvl.peakDb) && lvl.gainDb === 4.5, 'mixAudio gain = staticGainDb(measured peak) = +4.5 dB for a -20 dB peak', lvl);
    ok(near(after - before, lvl.gainDb, 0.3), 'measured peak rises by the static gain (within 0.3 dB)', { before, after, gain: lvl.gainDb });
    ok(!existsSync(join(gt, 'track.raw.wav')), 'mixAudio removes its raw temp wav');
  } finally { rmSync(gt, { recursive: true, force: true }); }
}

/* 4f. kokoro_synth.py trims each segment to 30 ms outer edges (with 5 ms fade) and joins with `pause` s of silence */
const PY = [VOICE.python, 'python3'].find((p) => spawnSync(p, ['-c', 'import numpy'], { encoding: 'utf8' }).status === 0);
if (!PY) console.log('voice-teaching: kokoro_synth join test skipped (no python with numpy)');
else {
  const kt = mkdtempSync(join(tmpdir(), 'fable-ksynth-'));
  try {
    const script = join(kt, 'stub_join.py');
    writeFileSync(script, `import sys, types, json
import numpy as np
calls = []
class Kokoro:
    def __init__(self, model, voices): pass
    def get_voices(self): return ['af_heart']
    def create(self, text, voice, speed=1.0, lang='en-us', trim=None, sentence_pause=None):   # None = not passed
        calls.append({'trim': trim, 'sentence_pause': sentence_pause})
        body = np.full(1000, 0.1 if len(calls) == 1 else 0.2, dtype=np.float32)
        # simulate Kokoro's hidden quiet edges: 2000 samples (~83 ms) lead + 6000 samples (~250 ms) trail at 0.001 (< 0.002)
        return np.concatenate([np.full(2000, 0.001, dtype=np.float32), body, np.full(6000, 0.001, dtype=np.float32)]), 24000
mod = types.ModuleType('kokoro_onnx'); mod.Kokoro = Kokoro; sys.modules['kokoro_onnx'] = mod
sys.path.insert(0, sys.argv[1])
import kokoro_synth as ks
got = {}
ks.write_wav = lambda out, s, sr: got.update(s=np.asarray(s), sr=sr)
res = ks.run_jobs('m', 'v', [{'segments': ['One here.', 'Two here.'], 'pause': 0.62, 'voice': 'af_heart', 'speed': 0.84, 'out': 'x.wav'}])
s = got['s']
pad = 720   # 30 ms at 24 kHz
seg_len = pad + 1000 + pad
pause_len = int(round(24000 * 0.62))
print(json.dumps({
  'n': int(len(s)), 'want': seg_len * 2 + pause_len, 'sr': int(got['sr']),
  'lead_fade': float(s[0]) == 0.0 and float(s[-1]) == 0.0,
  'head': bool(np.allclose(s[pad:pad+1000], 0.1)),
  'gap': bool(np.all(s[seg_len:seg_len+pause_len] == 0)),
  'tail': bool(np.allclose(s[seg_len+pause_len+pad:seg_len+pause_len+pad+1000], 0.2)),
  'count': res[0]['sampleCount'], 'calls': calls
}))
`);
    const r = spawnSync(PY, ['-I', '-B', script, join(PLUGIN, 'kit', 'tools')], { encoding: 'utf8' });
    let j = null; try { j = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { j = null; }
    ok(j && j.n === j.want && j.count === j.want && j.sr === 24000, '30 ms trim + 0.62 s pause joins 2440 + 14880 + 2440 = 19760 samples', j || r.stderr);
    ok(j && j.lead_fade && j.head && j.gap && j.tail, 'outer 5 ms fade zeroes ends, zeros fill pause, bodies keep samples', j);
    ok(j && j.calls.length === 2 && j.calls.every((c) => c.trim === true && c.sentence_pause === 0.25), 'Kokoro create() gets the pinned trim / sentence_pause it accepts', j && j.calls);
  } finally { rmSync(kt, { recursive: true, force: true }); }
}

console.log(`voice-teaching: ${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
