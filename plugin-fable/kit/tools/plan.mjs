// Plan lint: text only, from the film's normalised beat list (Fable.filmInfo), no pictures.
//   planLint(info, filmAllow) -> { rows: [beat table lines], problems: [{ at, sev, rule, msg }], stats }
// stats.said / stats.shown / stats.still: beats whose clause names an action, how many of them change the sheet in the
// same beat (show, hide, set, or a set still moving), and the labels of the rest (a count, never a problem: a motion
// on the scene clock c.now is not on the sheet; `fable check` tests those beats on the drawn frames, saidNotShown).
// sev 'fail' fails `fable plan` / `check` / `build`; 'warn' never fails. An `allow: ['rule']` on the beat, the shot or
// the film (Fable.film({ allow })) moves a problem to 'allow'.
import { BRIDGE_CUES, STALE_PHRASES, LABEL_COLON, CONDITIONAL_NICKNAMES, RECITAL_LIST, RECITAL_ARITH } from './lingo.mjs';

export const LEAN = 1.3;
/* secs: one episode length range; quick: the same for a film that sets mode: 'quick'; say: max spoken words per beat;
   staticSec: longest stretch with no picture change */
export const RANGE = { secs: [75, 600], quick: [45, 120], say: 24, staticSec: 13 };
const CAM_WORDS = /\b(here we see|as shown|on screen|zoom in|pan to|cut to)\b/i;
const pad2 = (n) => String(n).padStart(2, '0');
const topOf = (k) => (k.indexOf(':') < 0 ? k : k.slice(0, k.indexOf(':')));
const matches = (n, k) => n === k || n.startsWith(k + ':');
const asList = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const isTermPart = (k) => {
  const s = String(k || '').toLowerCase();
  return s === 'term' || s.startsWith('term:') || s.endsWith(':term') || s.includes(':term:');
};

export function beatLabel(s, m) { return `${pad2(s.i + 1)}.${m + 1}`; }
function isLean(c) { return !!c && !c.wide && (c.fit != null || (c.z != null ? c.z >= LEAN : !c.point)); }
function camText(c) {
  if (!c) return '.';
  if (c.wide) return 'wide';
  if (c.z != null && c.z <= 1) return 'pan';
  if (isLean(c)) return 'lean';
  return c.z != null ? 'z ' + c.z : 'pan';
}
function gapLabel(info, s, b, isLastVoiced) {
  if (info.pace === 'legacy') return 'legacy';
  if (!b.say) return 'silent';
  if (b.heardGap != null) {
    let tag = b.pauseTier || 'see';
    if (b.pauseNote) tag += `, ${b.pauseNote}`;
    if (b.byMin) tag += ', min';
    if (b.ignoredPause) tag += `; pause ${b.ignoredPause} ignored`;
    return `gap ${b.heardGap.toFixed(2)}s(${tag})`;
  }
  if (isLastVoiced) return `end hold ${s.hold.toFixed(2)}s`;
  return '.';
}

export function planLint(info, filmAllow) {
  const fAllow = asList(filmAllow !== undefined ? filmAllow : info.allow);
  const rows = [], problems = [];
  const add = (at, sev, rule, msg, allow, extra) => problems.push({ at, sev: asList(allow).includes(rule) ? 'allow' : sev, rule, msg, ...(extra || {}) });
  /* Film-wide spoken text for conditional nickname checks */
  const allSay = info.shots.flatMap((s) => s.beats.map((b) => b.say || '')).join(' ');
  const activeNicknames = CONDITIONAL_NICKNAMES.filter((c) => c.term.test(allSay));
  /* Find the last voiced beat of the film so its row prints `end hold` */
  let lastVoicedKey = null;
  for (const s of info.shots) for (const b of s.beats) if (b.say) lastVoicedKey = b.key;

  /* scenes = runs of shots with the same run index */
  const runs = new Map();
  for (const s of info.shots) { if (!runs.has(s.run)) runs.set(s.run, []); runs.get(s.run).push(s); }
  const seen = new Map();   /* scene name -> top-level parts already shown earlier in the film (a scene may come back) */
  let allowBeats = 0, said = 0, shown = 0, contentSceneIdx = 0;
  let teleRun = 0, teleWarned = false;
  let seenFirstContentBeat = false, flowHits = 0, flowTotal = 0;
  const contentWords = [], allWords = [], heardGaps = [];
  let thinkCount = 0;
  const still = [];         /* beats where the voice names an action and the sheet has no show, hide or set for it */

  for (const [, shots] of runs) {
    const isCardRun = shots.every((s) => s.card);
    if (!isCardRun) contentSceneIdx++;
    const vis = new Set(), everTop = new Set();
    let focus, lean = false, cam = null, legacy = true, last = null, movingUntil = -1;
    let lastVisualAt = shots[0].start, staticWarned = false;
    const sname = shots[0].scene || shots[0].id, prior = seen.get(sname) || new Set();
    seen.set(sname, prior);
    for (const s of shots) for (const b of s.beats) if ((b.show && b.show.length) || (b.hide && b.hide.length) || (b.focus && b.focus.length)) legacy = false;
    for (let si = 0; si < shots.length; si++) {
      const s = shots[si], sAllow = asList(s.allow);
      for (const b of s.beats) {
        const bAllow = asList(b.allow), allow = [...fAllow, ...sAllow, ...bAllow];
        if (sAllow.length > 0 || bAllow.length > 0) allowBeats++;
        const at = `${beatLabel(s, b.m)} ${s.id}`;
        last = { at, allow };
        /* visibility by full keys (prefix rule): show and focus reveal, hide removes */
        for (const k of b.hide || []) { for (const v of [...vis]) if (matches(v, k)) vis.delete(v); }
        const visBefore = [...vis];
        const before = new Set(visBefore.map(topOf)), fresh = new Set();
        const showKeys = b.show || [], focusKeys = Array.isArray(b.focus) ? b.focus : [];
        const newShow = showKeys.filter((k) => !visBefore.some((v) => matches(k, v)));
        const newFocus = focusKeys.filter((k) => !visBefore.some((v) => matches(k, v)));
        for (const k of [...showKeys, ...focusKeys]) {
          vis.add(k);
          if (!before.has(topOf(k)) && !prior.has(topOf(k))) fresh.add(topOf(k));
          everTop.add(topOf(k));
        }
        for (const t of everTop) prior.add(t);
        if (b.focus !== undefined) focus = b.focus;
        if (b.cam) { cam = b.cam; if (isLean(b.cam)) lean = true; }
        const nTop = new Set([...vis].map(topOf)).size;
        /* said and shown: an action word in the clause, and a change on the sheet in the same beat */
        for (const x of b.set || []) movingUntil = Math.max(movingUntil, b.abs + (x.after || 0) + (x.as === 'step' ? 0.1 : x.over == null ? 1 : x.over));
        if (!s.card && (b.acts || []).length) {
          said++;
          if (showKeys.length || (b.hide || []).length || (b.set || []).length || movingUntil > b.abs + 0.2) shown++;
          else still.push(beatLabel(s, b.m));
        }
        /* telemetry */
        const w = b.words;
        if (b.say) {
          allWords.push(w);
          if (!s.card) {
            contentWords.push(w);
            if (seenFirstContentBeat) {
              flowTotal++;
              if (BRIDGE_CUES.test(b.say)) flowHits++;
            } else {
              seenFirstContentBeat = true;
            }
          }
        }
        if (b.heardGap != null) heardGaps.push(b.heardGap);
        if (b.pauseTier === 'think') thinkCount++;
        /* telegraphicRun: 4+ consecutive voiced non-card beats <= 7 words */
        if (!s.card && b.say) {
          if (w <= 7) {
            teleRun++;
            if (teleRun === 4 && !teleWarned) {
              add(at, 'warn', 'telegraphicRun', '4+ short beats in a row (<= 7 words each)', allow);
              teleWarned = true;
            }
          } else { teleRun = 0; teleWarned = false; }
        } else { teleRun = 0; teleWarned = false; }
        /* unbridgedScene: first beat of non-card scene (from 2nd content scene on) lacks a bridging cue */
        if (!isCardRun && si === 0 && b.m === 0 && contentSceneIdx >= 2 && b.say && !BRIDGE_CUES.test(b.say)) {
          add(at, 'warn', 'unbridgedScene', `scene ${sname} opens without a spoken bridge cue`, allow);
        }
        /* staleLingo: stock phrases, label-colon opener, or conditional nickname regression */
        if (b.say) {
          const sp = b.say.match(STALE_PHRASES) || b.say.match(LABEL_COLON);
          if (sp) add(at, 'warn', 'staleLingo', `"${sp[0].trim()}"`, allow);
          else {
            for (const cn of activeNicknames) {
              const nm = b.say.match(cn.nick);
              if (nm) { add(at, 'warn', 'staleLingo', `nickname "${nm[0]}" alongside taught term`, allow); break; }
            }
          }
          const rec = b.say.match(RECITAL_LIST) || b.say.match(RECITAL_ARITH);
          if (rec) add(at, 'warn', 'sayRecital', `"${rec[0]}"`, allow);
        }
        /* termWithNew: a term part shown in the same beat as another new part */
        const newReveal = [...new Set([...newShow, ...newFocus])];
        const hasNewTerm = newShow.some(isTermPart);
        const hasOtherNew = newReveal.some((k) => !isTermPart(k));
        if (hasNewTerm && hasOtherNew) {
          add(at, 'warn', 'termWithNew', `term shown with another new part (${newReveal.join(', ')})`, allow);
        }
        /* sayLength: upper bound only */
        if (b.say && w > RANGE.say) add(at, 'warn', 'sayLength', `${w} words, want <= ${RANGE.say}`, allow);
        const moving = movingUntil > b.abs + 0.2;
        /* a named cue moves the pink mark: the picture changes (saidNotShown still ignores the cue) */
        if (showKeys.length || (b.hide || []).length || (b.set || []).length || b.focus !== undefined || b.cam || moving || typeof b.cue === 'string') {
          lastVisualAt = Math.max(lastVisualAt, b.abs, moving ? Math.min(movingUntil, b.abs + b.dur) : b.abs);
          staticWarned = false;
        }
        const stillFor = b.abs + b.dur - lastVisualAt;   /* one warning per still stretch */
        if (!s.card && !staticWarned && stillFor > RANGE.staticSec) {
          add(at, 'warn', 'staticBeat', `${stillFor.toFixed(1)} s since the picture last changed`, allow);
          staticWarned = true;
        }
        const dg = (b.say || '').match(/\d[\d.,]*/);
        if (dg) add(at, 'fail', 'sayDigit', `"${dg[0]}" in say`, allow);
        const cw = (b.say || '').match(CAM_WORDS);
        if (cw) add(at, 'warn', 'camWords', `"${cw[0]}"`, allow);
        if (!legacy && !s.card && nTop >= 3 && !(focus && focus.length)) add(at, 'warn', 'noFocus', `${nTop} parts visible, all lit`, allow);
        if (fresh.size > 2) add(at, 'warn', 'manyNew', `${fresh.size} new parts: ${[...fresh].join(', ')}`, allow);
        const show = [...showKeys.map((k) => '+' + k), ...(b.hide || []).map((k) => '-' + k)].join(' ') || '.';
        const fc = b.focus === undefined ? '.' : b.focus === null ? 'focus all' : 'focus ' + b.focus.join(',');
        const sets = (b.set || []).map((x) => 'set ' + x.key).join(' ');
        const where = s.card ? 'card' : s.scene ? 'scene ' + s.scene : 'solo';
        const gapTxt = gapLabel(info, s, b, b.key === lastVoicedKey);
        rows.push(`${at} | ${where} | ${show} | ${fc} | ${camText(b.cam)}${sets ? ' ' + sets : ''} | ${w}w ${b.dur.toFixed(1)}s ${gapTxt} | ${b.say}`);
      }
    }
    const name = shots[0].scene || shots[0].id;
    const runAllow = [...fAllow, ...shots.flatMap((s) => asList(s.allow)), ...(last ? last.allow : [])];
    if (!legacy && !isCardRun && everTop.size >= 3 && !lean)
      add(last.at, 'warn', 'noLean', `scene ${name}: ${everTop.size} parts, no cam fit or z >= ${LEAN}`, runAllow, { run: shots[0].run });
  }
  const nShots = info.shots.length, nBeats = info.shots.reduce((a, s) => a + s.nb, 0), secs = info.total;
  const wps = info.timing?.wps || 2.4;
  const speechSecs = info.shots.reduce((a, s) => a + s.beats.reduce((x, b) => x + (b.audio != null ? b.audio : (b.words ? b.words / wps : 0)), 0), 0);
  const breathPct = secs > 0 ? Math.max(0, Math.round((secs - speechSecs) / secs * 100)) : 0;
  const quick = info.mode === 'quick', span = quick ? RANGE.quick : RANGE.secs;
  if (secs < span[0]) {
    add('film', 'warn', 'filmSize', quick
      ? `${secs.toFixed(0)} s (under ${span[0]} s, mode quick); give the toy, its term and the break a calm beat each`
      : `${secs.toFixed(0)} s (under ${span[0]} s); expand or add calm steps so nothing feels rushed (asked for a short film: mode: 'quick')`, fAllow);
  } else if (secs > span[1]) {
    add('film', 'warn', 'filmSize', quick
      ? `${secs.toFixed(0)} s (${span.join('..')} s, mode quick); narrow the question, or drop mode: 'quick' for a full film; never cut steps`
      : `${secs.toFixed(0)} s (${span.join('..')} s); make a series; never cut steps`, fAllow);
  }
  if (info.pace === 'legacy') add('film', 'warn', 'legacyPace', 'film uses legacy pace; omit pace for adaptive pauses', fAllow);
  if (allowBeats > 3) add('film', 'warn', 'allowMany', `${allowBeats} beats use allow (max 3)`, fAllow);
  if (!info.shots[0].card) add(`01.1 ${info.shots[0].id}`, 'warn', 'firstCard', 'first shot is not a card', [...fAllow, ...asList(info.shots[0].allow)]);
  const voiced = info.shots.reduce((a, s) => a + s.beats.filter((b) => b.audio).length, 0);
  const wPool = (contentWords.length ? contentWords : allWords).slice().sort((a, b) => a - b);
  const medianWords = wPool.length ? Math.round(wPool.length % 2 ? wPool[(wPool.length - 1) / 2] : (wPool[wPool.length / 2 - 1] + wPool[wPool.length / 2]) / 2) : 0;
  const flowPct = flowTotal > 0 ? Math.round(flowHits / flowTotal * 100) : 100;
  const pauseMin = heardGaps.length ? Math.min(...heardGaps) : null;
  const pauseMax = heardGaps.length ? Math.max(...heardGaps) : null;
  return {
    rows, problems,
    stats: { shots: nShots, beats: nBeats, secs, speechSecs, breathPct, voiced, said, shown, still,
      series: info.series || null, part: info.part ?? null, mode: info.mode || null, medianWords, flowPct, pauseMin, pauseMax, thinkCount }
  };
}
