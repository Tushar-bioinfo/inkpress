// Plan lint: text only, from the film's normalised beat list (Fable.filmInfo), no pictures.
//   planLint(info, filmAllow) -> { rows: [beat table lines], problems: [{ at, sev, rule, msg }], stats }
// stats.said / stats.shown / stats.still: beats whose clause names an action, how many of them change the sheet in the
// same beat (show, hide, set, or a set still moving), and the labels of the rest (a count, never a problem: a motion
// on the scene clock c.now is not on the sheet; `fable check` tests those beats on the drawn frames, saidNotShown).
// sev 'fail' fails `fable plan` / `check` / `build`; 'warn' never fails. An `allow: ['rule']` on the beat, the shot or
// the film (Fable.film({ allow })) moves a problem to 'allow'.
export const LEAN = 1.3;
/* secs: one episode of 75 s to 5 min; a bigger topic is a series of 2 to 4 episodes (fable series), not one long film */
export const RANGE = { shots: [14, 28], beats: [35, 70], secs: [75, 300], say: [3, 16] };
const CAM_WORDS = /\b(here we see|as shown|on screen|look at the)\b/i;
const pad2 = (n) => String(n).padStart(2, '0');
const topOf = (k) => (k.indexOf(':') < 0 ? k : k.slice(0, k.indexOf(':')));
const asList = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

export function beatLabel(s, m) { return `${pad2(s.i + 1)}.${m + 1}`; }
function isLean(c) { return !!c && !c.wide && (c.fit != null || (c.z != null ? c.z >= LEAN : !c.point)); }
function camText(c) {
  if (!c) return '.';
  if (c.wide) return 'wide';
  if (c.z != null && c.z <= 1) return 'pan';
  if (isLean(c)) return 'lean';
  return c.z != null ? 'z ' + c.z : 'pan';
}

export function planLint(info, filmAllow) {
  const fAllow = asList(filmAllow !== undefined ? filmAllow : info.allow);
  const rows = [], problems = [];
  const add = (at, sev, rule, msg, allow, extra) => problems.push({ at, sev: asList(allow).includes(rule) ? 'allow' : sev, rule, msg, ...(extra || {}) });
  /* scenes = runs of shots with the same run index */
  const runs = new Map();
  for (const s of info.shots) { if (!runs.has(s.run)) runs.set(s.run, []); runs.get(s.run).push(s); }
  const seen = new Map();   /* scene name -> top-level parts already shown earlier in the film (a scene may come back) */
  let allowBeats = 0, said = 0, shown = 0;
  const still = [];         /* beats where the voice names an action and the sheet has no show, hide or set for it */
  for (const [, shots] of runs) {
    const vis = new Set(), everTop = new Set();
    let focus, lean = false, cam = null, legacy = true, last = null, movingUntil = -1;
    const sname = shots[0].scene || shots[0].id, prior = seen.get(sname) || new Set();
    seen.set(sname, prior);
    for (const s of shots) for (const b of s.beats) if ((b.show && b.show.length) || (b.hide && b.hide.length) || (b.focus && b.focus.length)) legacy = false;
    for (const s of shots) {
      const sAllow = asList(s.allow);
      for (const b of s.beats) {
        const bAllow = asList(b.allow), allow = [...fAllow, ...sAllow, ...bAllow];
        if (sAllow.length > 0 || bAllow.length > 0) allowBeats++;
        const at = `${beatLabel(s, b.m)} ${s.id}`;
        last = { at, allow };
        /* visibility by top-level names (prefix rule): show and focus reveal, hide removes */
        for (const k of b.hide || []) { for (const v of [...vis]) if (v === k || v.startsWith(k + ':')) vis.delete(v); }
        const before = new Set([...vis].map(topOf)), fresh = new Set();
        for (const k of [...(b.show || []), ...(b.focus || [])]) { vis.add(k); if (!before.has(topOf(k)) && !prior.has(topOf(k))) fresh.add(topOf(k)); everTop.add(topOf(k)); }
        for (const t of everTop) prior.add(t);
        if (b.focus !== undefined) focus = b.focus;
        if (b.cam) { cam = b.cam; if (isLean(b.cam)) lean = true; }
        const nTop = new Set([...vis].map(topOf)).size;
        /* said and shown: an action word in the clause, and a change on the sheet in the same beat */
        for (const x of b.set || []) movingUntil = Math.max(movingUntil, b.abs + (x.after || 0) + (x.as === 'step' ? 0.1 : x.over == null ? 1 : x.over));
        if (!s.card && (b.acts || []).length) {
          said++;
          if ((b.show || []).length || (b.hide || []).length || (b.set || []).length || movingUntil > b.abs + 0.2) shown++;
          else still.push(beatLabel(s, b.m));
        }
        /* say */
        const w = b.words;
        if (w < RANGE.say[0] || w > RANGE.say[1]) add(at, 'warn', 'sayLength', `${w} words, want ${RANGE.say[0]}..${RANGE.say[1]}`, allow);
        const dg = (b.say || '').match(/\d[\d.,]*/);
        if (dg) add(at, 'fail', 'sayDigit', `"${dg[0]}" in say`, allow);
        const cw = (b.say || '').match(CAM_WORDS);
        if (cw) add(at, 'warn', 'camWords', `"${cw[0]}"`, allow);
        if (!legacy && !s.card && nTop >= 3 && !(focus && focus.length)) add(at, 'warn', 'noFocus', `${nTop} parts visible, all lit`, allow);
        if (fresh.size > 2) add(at, 'warn', 'manyNew', `${fresh.size} new parts: ${[...fresh].join(', ')}`, allow);
        const show = [...(b.show || []).map((k) => '+' + k), ...(b.hide || []).map((k) => '-' + k)].join(' ') || '.';
        const fc = b.focus === undefined ? '.' : b.focus === null ? 'focus all' : 'focus ' + b.focus.join(',');
        const sets = (b.set || []).map((x) => 'set ' + x.key).join(' ');
        const where = s.card ? 'card' : s.scene ? 'scene ' + s.scene : 'solo';
        rows.push(`${at} | ${where} | ${show} | ${fc} | ${camText(b.cam)}${sets ? ' ' + sets : ''} | ${w}w ${b.dur.toFixed(1)}s | ${b.say}`);
      }
    }
    const name = shots[0].scene || shots[0].id;
    const runAllow = [...fAllow, ...shots.flatMap((s) => asList(s.allow)), ...(last ? last.allow : [])];
    if (!legacy && !shots.every((s) => s.card) && everTop.size >= 3 && !lean)
      add(last.at, 'warn', 'noLean', `scene ${name}: ${everTop.size} parts, no cam fit or z >= ${LEAN}`, runAllow, { run: shots[0].run });
  }
  const nShots = info.shots.length, nBeats = info.shots.reduce((a, s) => a + s.nb, 0), secs = info.total;
  const out = [];
  if (nShots < RANGE.shots[0] || nShots > RANGE.shots[1]) out.push(`${nShots} shots (${RANGE.shots.join('..')})`);
  if (nBeats < RANGE.beats[0] || nBeats > RANGE.beats[1]) out.push(`${nBeats} beats (${RANGE.beats.join('..')})`);
  if (secs < RANGE.secs[0] || secs > RANGE.secs[1]) out.push(`${secs.toFixed(0)} s (${RANGE.secs.join('..')})`);
  if (out.length) add('film', 'warn', 'filmSize', out.join(', '), fAllow);
  if (allowBeats > 3) add('film', 'warn', 'allowMany', `${allowBeats} beats use allow (max 3)`, fAllow);
  if (!info.shots[0].card) add(`01.1 ${info.shots[0].id}`, 'warn', 'firstCard', 'first shot is not a card', [...fAllow, ...asList(info.shots[0].allow)]);
  const voiced = info.shots.reduce((a, s) => a + s.beats.filter((b) => b.audio).length, 0);
  return { rows, problems, stats: { shots: nShots, beats: nBeats, secs, voiced, said, shown, still, series: info.series || null, part: info.part ?? null } };
}
