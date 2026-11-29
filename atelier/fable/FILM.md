# Writing a Fable film

Read `TASTE.md` and `ROUND3.md` §1 (shot laws) first. This file is the full framework reference. Drawing calls:
`L.*` (the look kit, `ROUND3.md` §3), `S.math`, and the stage calls in `API.md`.

## Mental model: film > scene > shot > beat > part

- A **film** is one file, `films/<id>.js`: a list of shots on the 1920 x 1080 stage.
- A **scene** is one picture that stays put. Shots in a row with the same `scene` share one scene state.
- A **shot** is one thought (one or two sentences). It has one `draw(S, c)`.
- A **beat** is one spoken clause (3 to 14 words) with one voice file, and one thing lit.
- A **part** is a named piece of the picture: `c.part('gap', fn)`. Beats show, hide and light parts.

The drawing is a plain function of the scene state. You draw every part, every frame; the beats decide what
is visible, what is lit, where the camera is, and which numbers have moved. You never write `if (beat === 2)`.

## Shots and beats

Shot fields: `id`, `draw(S, c)`, `beats`; optional `scene`, `min` (seconds, default 2.5), `card: true` (a chapter
card: 5 words), `allow: ['tooSmall']`, `furniture: false`.
**Shorthand:** a shot with no `beats` may put one beat's fields on the shot itself:
`{ id: 'line', scene: 'plot', say: 'Draw a first guess.', show: 'line', focus: 'line', draw: plot }`.
Do not mix: a shot with `beats` and a shot-level `say` (or `show`, `focus`...) is an error.

Beat fields (all optional; an unknown field is an error, so typos fail loudly):
| field | meaning |
|---|---|
| `say` | the spoken clause. One voice file. Captions show it. |
| `show` | a name or list. Those parts appear (fade 0.4 s, or their wipe). |
| `hide` | a name or list. Those parts fade out (0.4 s) and are gone. |
| `focus` | a name or list: what is lit. No `focus` = keep the last. `focus: null` = all lit. |
| `cam` | `'wide'`, or `{ on, fit }`, or `{ on, z }`. Stays until changed. |
| `set` | `{ m: 0.87 }` or `{ m: 0.87, over: 2 }` or `{ m: { to: 0.87, over: 2.5 } }`. |
| `pause` | seconds of hold after the clause (a pause point: the eye lands). |
| `allow` | lint rules accepted for this beat only. |

## Names: the prefix rule

A key `k` names part `k` and every part `k:...`. So `show: 'dot'` shows `dot:0` to `dot:5`, and `focus: 'eq'`
lights `eq:top` and `eq:bottom`. `focus: 'eq:top'` does **not** light `eq:bottom`.
Showing a parent shows its children **at the same time**. To bring a label in on a later beat, give it its own
top-level name (`num`, not `gap:num`) and light both: `focus: ['gap', 'num']`.
Lint counts top-level names (the part before the first `:`): `dot:0`..`dot:5` count as one thing, `dot`.

## Parts: `c.part(name, function (q, S, c) { ... }, { wipe: 'right' | 'left' | 'up' | 'down', dur: 0.6 })`

- A part is hidden until a beat names it in `show` or `focus`. Then `q` runs 0 to 1 (eased) over `dur` seconds
  and stays 1, also in later shots of the scene. Use `q` for the part's own motion: a gap that drops, a number
  that counts up, a square that grows. Without `wipe`, the part fades in over 0.4 s; with `wipe`, it is
  uncovered over its own drawn box during `dur`.
- **Legacy scenes:** if no beat of the scene uses `show`, `hide` or `focus`, every part is always visible, q = 1.
- Visible but not lit = drawn at the dim alpha (0.3; a theme may set `film: { dim: 0.3 }`). The light eases
  over 0.6 s from the beat start.
- Parts sit side by side: no `c.part` inside a `c.part` (an error). Draw everything in parts once a scene uses
  focus; ink drawn outside any part is always full strength and counts as lit.

## Camera

- `cam: 'wide'`: the whole stage, zoom 1.
- `cam: { on: 'gap', fit: 0.6 }`: the box around the named parts (prefix rule; a list makes one union box) moves
  to the stage centre and fills 0.6 of the stage (the tighter of width and height). Zoom stays 1 to 3.
- `cam: { on: ['dot:5', 'gap'], z: 2.4 }`: same centre, fixed zoom. `{ on: [x, y], z }` centres a point.
- The box is measured at the end of that beat, with every part drawn in full, so you can lean on a part that
  appears in the same beat. It eases over 1.2 s (cubic in and out) and stays until the next `cam`.
- The camera moves only the shot's ink, never the paper or furniture. Verbs: **lean** = `focus` + `cam: { on, fit }`; **walk** = a new `focus` (and `cam` on it) at the same zoom;
  **back** = `cam: 'wide'`; **cut** = a new `scene`.

## Scene numbers, scene state and cuts

`var m = c.v('m', 0.30)` reads a number that starts at 0.30. A beat with `set: { m: 0.87, over: 1.6 }` eases it
from its current value to 0.87 over 1.6 s (default 1.4) from the beat start. Draw with `m`; the line tilts.
Visible parts and their reveal times, focus, camera and numbers carry from shot to shot while `scene` stays the
same. A shot with another `scene` (or none) is a cut: everything resets (nothing shown, all lit, camera wide,
numbers back to their start). A scene that comes back later after a cut starts fresh: show its parts again.
State is replayed from the scene's beats for every frame, so any frame renders alone.

## c

| call | gives |
|---|---|
| `c.part(name, fn, o)` | a named part (above) |
| `c.v(name, start)` | a scene number (above) |
| `c.beat`, `c.nb`, `c.bp` | beat index (0-based), beats in the shot, progress 0..1 inside the beat |
| `c.since(name)` | seconds since that part appeared; -1 if hidden; huge in a settled still |
| `c.p`, `c.t`, `c.dur` | shot progress 0..1, seconds into the shot, shot length |
| `c.i`, `c.n`, `c.id`, `c.still`, `c.draft` | shot index (0-based), shot count, shot id, still frame, draft frame |
| `c.at(a, b)`, `c.mix(v0, v1, a, b)`, `c.count(v0, v1, a, b, d)` | eased 0..1, a moving number, the same as text, as `p` goes a to b |
| `c.show(a, b, fn, { wipe, seed })`, `c.dim(alpha, fn)` | old shot-fraction blocks; still work in any shot |

`Fable.look` is set to the theme's `look` before every draw (`null` if the theme has none). Use `L.*` and
role names, never hex, so the film renders in either look.

## Write a scene function once

One function draws the whole scene; every shot of the scene passes it as `draw`. Call every `c.part` every
frame, in the same order, with no `if` around it: the beats decide visibility. Compute data once at the top
of the file, not per frame. Motion comes only from `q`, `c.v` and `c.since`.

```js
function plot(S, c) {
  var L = Fable.look, m = c.v('m', GUESS);
  c.part('axes', function () { L.axes(S, BOX, AX); });
  PTS.forEach(function (d, k) { c.part('dot:' + k, function (q) { L.disc(S, sx(d[0]), sy(d[1]) - 40 * (1 - q), 16); }, { dur: 0.5 + 0.15 * k }); });
  c.part('line', function () { L.line(S, sx(0.4), sy(yAt(m, 0.4)), sx(6.9), sy(yAt(m, 6.9)), { color: 'a1', w: 'data' }); }, { wipe: 'right', dur: 1.2 });
  c.part('gap', function (q) { L.gap(S, sx(6), y0, y0 + (sy(yAt(m, 6)) - y0) * q, { color: 'a2' }); }, { dur: 1.0 });
}
Fable.film({ id: 'fit', name: 'Which line fits?', voice: 'af_heart',
  shots: [
    { id: 'card', card: true, say: 'Which line fits these dots?', draw: function (S) { Fable.look.card(S, ['Which line fits?']); } },
    { id: 'dots', scene: 'plot', draw: plot, beats: [
      { say: 'Here are six dots.', show: ['axes', 'dot'] },
      { say: 'They climb from left to right.', focus: 'dot' } ] },
    { id: 'line', scene: 'plot', draw: plot, say: 'Draw a first guess through them.', show: 'line', focus: 'line' },
    { id: 'miss', scene: 'plot', draw: plot, beats: [
      { say: 'Take one dot.', focus: 'dot:5', cam: { on: 'dot:5', z: 2.4 }, allow: ['tooSmall'] },
      { say: 'Go straight down to the line.', show: 'gap', focus: 'gap', cam: { on: 'gap', fit: 0.6 } },
      { say: 'Now tilt the line.', cam: 'wide', focus: 'line', set: { m: 0.87, over: 1.6 } } ] }
  ] });
```
The working test film is `films/_demo.js` (plate theme, kernel pens: `S.*` and `Fable.kit` instead of `L.*`).

## Seeds (stable ink)

Wobble comes from seeds, never from time: film id, then scope `scene:<scene>`, then `.../part:<name>`. So a part
looks the same in every beat and shot of its scene, a hidden part shifts nothing, and a moving part keeps its
wobble (wobble follows the stroke, not its position).

## Timing
- A beat lasts its voice + 0.3 s + `pause`. Before there is a voice: words / 2.4 + 0.5 s + `pause`.
- A shot lasts its beats + a 0.6 s hold, never under `min`. Every cue (show, focus, cam, set) starts at its beat start.
- Finish each move before the clause ends: `dur` about 0.6 to 1.2 s; a beat is often only 1.5 to 2.5 s long.

## Lint (on every beat still, at the beat's end with every ease finished)
| rule | limit |
|---|---|
| `smallText` | every visible text 40 px or more **as seen** (font size x camera zoom) |
| `tooManyWords` | words lit on screen 6 or fewer (card: 5). Words = tokens with 2+ letters; numbers, single letters, math are free |
| `crowded` | top-level parts visible 5 or fewer; top-level parts lit by a `focus` 2 or fewer |
| `offCentre` | centre of the lit parts' box, after the camera, within 170 px (x) and 120 px (y) of (960, 540) |
| `tooSmall` | that box at least 486 px high or 864 px wide |
| `offStage` | lit text inside the safe margin after the camera (faded parts may leave the frame); also checked mid-beat |
| `textOverlap`, `textOnLine`, `lowContrast` | on every visible part; overlap also mid-beat |
| `empty` | the shot drew nothing |
| `noFocus` (warning) | 3+ top-level parts visible and all lit |
| `sayLength` (warning) | each beat says 1 to 16 words |
| `noLean` (warning) | a scene with 3+ top-level parts and no camera zoom of 1.3+ anywhere |
| `focusMissing`, `camMissing` (warnings) | `focus` / `cam.on` names no drawn part |

"Lit" means lit by the last `focus`; with no focus (or `focus: null`) every visible part is lit. The box is the
lit parts only, so faded context never pulls the centre. `allow: ['rule']` on a shot or beat prints `ALLOW`.

## Commands (from `atelier/fable`)

```bash
export FABLE_TMP=<your scratch dir>
node tools/film.mjs <film>[:<theme>] --stills            # one PNG per beat + lint + storyboard sheet
node tools/film.mjs <film>:riso --stills --shots 3,miss  # some shots (numbers 1.. or ids)
node tools/voice.mjs <film> [--voice af_heart] [--speed 0.9]   # one wav per beat; only changed clauses are spoken
node tools/film.mjs <film> --mp4 [--workers 3]          # out/film/<film>/<film>-<theme>.mp4, <film>.srt, script.md
node tools/film.mjs <film> --mp4 --shots 4,5            # just those shots, with sound: <film>-<theme>-clip.mp4
```
- Stills: `out/film/<film>/<theme>/shot-NN-bM.png` (a one-beat shot: `shot-NN.png`); sheet
  `out/_sheet-film-<film>-<theme>.png` with shot, beat, the spoken clause and the lint status under each still;
  more than 24 stills split into `...-1.png`, `...-2.png`. `--p 0.5`: one still per shot, mid-motion. Each beat prints `OK`, `ALLOW`, `LINT n` or `ERROR`;
  exit 1 on LINT or ERROR (warnings never fail). Done = all `OK` **and** the sheet looked at.
- Voice files are named by their text, so editing one clause re-speaks only that clause. A clause changed since
  the last `voice.mjs` run plays silent in the MP4 (warning). The MP4 is 30 fps, H.264 + AAC, at most 19.8 MB;
  the `.srt` has one cue per beat.
- Player: `film.html?f=<film>&t=<theme>` plays with the voice, caption = the current clause. Space plays,
  left / right arrows step beats, up / down jump shots, dots are beats grouped by shot.
  `&s=<shot>&b=<beat>` opens there. `&shot=1&i=<0-based>&b=<beat>` is the bare stage of one settled beat (tools).
- Identical frames are not rendered again: finish motion and hold still; keep `draw` under about 30 ms.

## Common mistakes
- `show: 'gap'` when `gap:label` should come later: the label appears now. Name it `label` (see the prefix rule).
- Wrapping `c.part` in `if (c.beat > 1)`: let `show` do it, so `q`, the fade and the lint know when it came.
- Lighting a small thing at zoom 1 (lean on it), or two new parts in one beat (one clause, one thing lit).
- A lean that never goes back: end every scene with `cam: 'wide'`. A cut resets: show the parts again.
