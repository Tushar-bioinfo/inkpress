/* Fable lessons — a lesson is a list of steps; each step is one full page draw.
 *
 *   Fable.lesson({ id, name, seed?, steps: [{ id, title, how, live?, draw(S, ctx) }] })
 *   Fable.lessons[id]
 *   Fable.runStep(lessonId, step (1-based), themeId, mount, { v, draft }) -> { S, issues, step, n, v }
 *
 * ctx = { step, n, v, draft, part }
 *   ctx.part(k, fn, { keep, dim, seed })  draws fn(S, ctx) only when step >= k.
 *     step == k : full strength, inside <g class="part fresh"> (the player fades it in)
 *     step >  k : the group is dimmed to `dim` (0.4) unless keep:true; class "part old"
 *
 * Stable ink: every step uses the same seed base (from the lesson id, never the step number), the
 * furniture and the step body each get their own seed scope, and each part gets a scope named by its
 * step k and its order among the parts of that k. So a part draws the same wobble on every step, and
 * parts that are skipped (future steps) never shift the seeds of parts that are drawn.
 * Rule for writers: call ctx.part(...) unconditionally (do not wrap it in `if`), or pass a `seed` name.
 */
(function () {
  'use strict';
  var F = window.Fable;
  F.lessons = F.lessons || {};

  F.lesson = function (def) {
    if (!def || !def.id) throw new Error('Fable.lesson: needs an id');
    if (!def.steps || !def.steps.length) throw new Error('Fable.lesson "' + def.id + '": needs steps');
    def.name = def.name || def.id;
    F.lessons[def.id] = def;
    return def;
  };

  F.lessonSeed = function (L) { return L.seed != null ? L.seed : (F.hash('lesson:' + L.id) % 1000003) || 1; };

  F.runStep = function (lessonId, step, themeId, mount, opts) {
    opts = opts || {};
    var L = F.lessons[lessonId], T = F.themes[themeId];
    if (!L) throw new Error('Fable: no lesson "' + lessonId + '"');
    if (!T) throw new Error('Fable: no theme "' + themeId + '"');
    var n = L.steps.length;
    step = Math.max(1, Math.min(n, Math.round(+step || 1)));
    var st = L.steps[step - 1];
    var v = opts.v != null && opts.v !== '' && isFinite(+opts.v) ? +opts.v : (st.live ? st.live.value : undefined);
    if (st.live && v != null) v = Math.max(st.live.min, Math.min(st.live.max, v));
    /* meta per ROUND2 §1; sub/foot are aliases so round-1 themes show the how-line and lesson name too */
    var meta = { lesson: L.name, title: st.title, how: st.how, step: step, n: n, sub: st.how, foot: L.name };
    var S = F.stage({ theme: T, seed: F.lessonSeed(L), meta: meta, draft: !!opts.draft });
    S.paper();
    if (T.furniture && L.furniture !== false) { var rf = S.seedScope('furniture'); try { T.furniture(S, meta); } finally { rf(); } }

    var count = {};
    var ctx = { step: step, n: n, v: v, draft: !!opts.draft, part: null };
    ctx.part = function (k, fn, o) {
      o = o || {};
      count[k] = (count[k] || 0) + 1;
      var key = o.seed != null ? 'part:' + o.seed : 'part' + k + '.' + count[k];
      if (step < k) return null;
      var fresh = step === k, dim = o.dim != null ? o.dim : 0.4;
      var g = S.push({ cls: 'part ' + (fresh ? 'fresh' : 'old'), alpha: !fresh && !o.keep ? dim : null });
      g.setAttribute('data-part', String(k));
      var restore = S.seedScope(key), out;
      try { out = fn(S, ctx); } finally { restore(); S.pop(); }
      return out;
    };

    var rd = S.seedScope('step');
    try { st.draw(S, ctx); } finally { rd(); }
    S.finish();
    if (mount !== null) (mount || document.body).appendChild(S.svg);
    return { S: S, issues: S.lint(), step: step, n: n, v: v };
  };
})();
