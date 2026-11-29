# Writing a Fable lesson

A lesson is one file, `lessons/<id>.js`. It is a list of steps. Each step draws one full 1920 x 1080 page
with the same tools as a page (`API.md`). The theme draws the furniture (lesson name, title, how-to-read
line, step ticks); you draw the figure. Read `ROUND2.md` §2 for the teaching laws.

## File skeleton

```js
Fable.lesson({
  id: 'least-squares', name: 'Least squares',          // id = file name
  steps: [
    { id: 'dots', title: 'Which line fits better?', how: 'Six dots, two lines.', draw: draw },
    { id: 'tilt', title: 'Tilt the line', how: 'Drag until the pile is smallest.', draw: draw,
      live: { name: 'm', min: 0.1, max: 1.6, step: 0.01, value: 0.3, label: 'slope' } }
  ]
});
function draw(S, ctx) {
  var m = ctx.step >= 2 ? ctx.v : Fable.data.fit.bad;
  ctx.part(1, function () { /* axes and dots */ }, { keep: true });
  ctx.part(2, function () { /* the line for slope m */ });
}
```

One `draw` for all steps is easiest: old ink then stays exactly where it was. A step may also have its own
`draw`, or branch on `ctx.step`.

## ctx

- `ctx.step` this step (1-based), `ctx.n` number of steps.
- `ctx.v` the live value: the step's `live.value` until the learner drags.
- `ctx.draft` true while the learner drags. The kernel then skips textures and paper tooth by itself; you
  may also skip slow extras. Never change positions on `draft`.
- `ctx.part(k, fn, opts)` draws `fn(S, ctx)` only from step `k` on.
  - On step `k` it is full strength inside a group with class `fresh` (the player fades it in).
  - On later steps it is dimmed to 0.4. `{ keep: true }` keeps it full strength; `{ dim: 0.25 }` sets the dim.
  - Parts paint in the order you call them, so call an underlay part before the part that sits on top.

## Live step

Give one step a `live: { name, min, max, step, value, label }`. The player shows a labelled slider under the
stage; Up/Down keys nudge it. Everything that depends on the number must be computed from `ctx.v` (shape,
written sum, total), never typed. Say what to try in the step's `how` line.

## Stable ink (seeds)

Every step uses one seed base made from the lesson id, never the step number. Each part gets its own seed
scope, named by its `k` and its order among the parts with that `k`. So a part draws the same wobble on every
step, and future parts that are skipped do not shift it. Rules:
- Call `ctx.part(...)` every time, unconditionally. Do not wrap a part in `if (ctx.step > 2)`; the part
  already does that. If you must, pass `{ seed: 'name' }` to fix its scope.
- Inside a part, keep the same calls in the same order on every step (the data may change, the calls not).
- An explicit `seed: 'x'` on a stroke ignores the scope and is stable anywhere.

## Render, check, bundle

```bash
cd atelier/fable
export FABLE_TMP=<your scratch dir>
node tools/render-lesson.mjs <id>                  # theme press (falls back to plate if press is missing)
node tools/render-lesson.mjs <id>:pressnight --steps 1,3 --sheet
node tools/render-lesson.mjs <id> --v 0.9          # live step at another value
node tools/bundle.mjs <id> [--themes press,pressnight]   # -> dist/<id>.html, one file, no network
```

Render writes `out/lesson-<id>-<theme>-s<n>.png` and prints `OK`, `LINT n` or `ERROR` per step (exit 1 on
any problem). A step is done only when it prints `OK` and you have looked at the PNG.

## View

- Player: `lesson.html?l=<id>&t=press&s=3` (`t` = theme, `s` = step, `v` = live value).
- Keys: Right, Space, PageDown next; Left, PageUp back; Home, End; Up, Down nudge the live value.
  Click the right or left third of the stage; the dots jump to a step; Night/Day switches press and
  pressnight when both exist.
- `&shot=1` gives the bare 1920 x 1080 stage and a JSON result block (lint issues, error), as in `page.html`.
- `dist/<id>.html` opens straight from disk or inside a sandboxed iframe.
