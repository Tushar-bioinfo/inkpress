> Retired root skill: use `plugin/SKILL.md` instead. Kept here for reference only.

---
name: inkpress
description: Hand-drawn riso-print teaching visuals where the picture explains and text only names things. Animated scenes, stills, HTML or video from one engine with 2 looks (plate, poster) and 2 palettes (rose light, night dark). Use for "inkpress", "riso scene", "animate X", "motion graphic of X", "visual explainer", "show me X moving".
---

# Inkpress

A scene is one small JavaScript file: a pure function of time that draws with the engine's pens.
The engine owns the look (felt line, offset fill, halftone, fonts, backgrounds, big numbers).
You own the idea: what moves, and what answers.

Setup: work in a folder that has `engine/ink.js`. If the folder has none, run
`<this skill folder>/tools/new.sh <folder>` once; it copies the whole kit there.

## Do this, in order

1. **Read** these and nothing else: `DESIGN.md` sections 1, 2, 7, 8; `ENGINE.md` section
   "S: the drawing API" (it ends with the parts list); `briefs/05-density.md` and
   `scenes/density.js` (the worked example, 128 lines). Never read `engine/*.js`.
2. **Find the driver.** One number that changes over time (an angle, a speed, a concentration,
   a row index). If you cannot name it, you have a static diagram: rethink until one thing moves
   and another thing answers.
3. **Write the storyboard** `briefs/NN-<id>.md`, same shape as `briefs/05-density.md`: the idea
   in one line; the driver and every quantity computed from it, with formulas; layout; geometry
   with coordinates on the 1920x1080 stage; a time table of 6-9 beats; one numeric check
   ("at t = 9 the readout shows 1.00"). Budget: 12-18 s, at most 3 groups on screen, 0-4 words.
4. **Write** `scenes/<id>.js`, under 200 lines.
   - Drive it with `S.key(t, [[time, value], ...])`. Compute every shown number from the driver
     in the same frame. No state between frames, no `Math.random` (use `S.rnd(key)`).
   - Use `S.part(...)` and `S.sticker(...)` before drawing something new. A new object is
     `Ink.part('name', (S, p, size) => {...})` at the top of the scene file, drawn with the same pens.
   - One hero number per frame: `S.num(...)`, size 130 or more. Math with `S.math`, coloured by
     token so a symbol has one colour everywhere.
5. **Check, twice at most.** `tools/lint.sh <id> plate rose` until it passes. Then
   `tools/shot.sh <id> plate rose out/strips/<id>.png --n 12`, look at that one image, fix what is
   wrong, lint and shoot once more. Stop.

## What good looks like

- The hero is in the middle and big (half the stage width or more). A side readout exists only
  because it changes live, and it enters when it is needed.
- Motion has a visible cause: a dial turns and the bar answers; a photon arrives and the electron
  jumps; a value slides out of one cell into the next.
- Colour is identity: `c1` the subject, `c2` its opposer, `c3` the answer, `c4` the control.
- Fills: `solid` for the thing, `shade` for form (a tint with dots only on the far side),
  `tone1..4` only when dot density IS the quantity, `hatch` for absent or negative.
- No sentence anywhere. If a beat needs a sentence, the picture is wrong: add a moving part.

## Never

Bordered text cards or stat tiles. A heading on every scene (a title is rare, 4 words at most).
Text under 34 px. Two charts with an empty centre. More than 3 groups on screen (cut to a new
scene instead). Raw hex colours. A number that changes with no visible cause. A frame where nothing
moves for 2 s. Dots coating a whole object. Touching the page background from a scene.

## Looks and palettes

`look`: `plate | poster`. `pal`: `rose` (light) | `night` (dark). Either look takes either palette;
a scene never tests which is active. Default `plate` + `rose`; dark default `plate` + `night`.
Never white paper. Other names fall back to `plate` / `rose` (parked in `engine/parked.js`).

## Outputs

- Live page: `scene.html?scene=<id>&look=..&pal=..` (opens from disk, no server).
  Compare everything: `gallery.html?add=<id>`. Parts: `parts.html`.
- Still: `tools/shot.sh <id> <look> <pal> out/<id>.png --t <seconds>`.
- Video: `node tools/render.mjs <id> <look> <pal>` -> MP4.
- One self-contained HTML file: `node tools/bundle.mjs <id> <look> <pal>`.
- Another medium (hand-written SVG, a web page, WebGL, slides): `DESIGN.md` is the contract:
  same palette tokens, type sizes, pens, laws and banned list. Port the pens, not the engine.

## Files

`DESIGN.md` the rules. `ENGINE.md` the API. `briefs/` storyboards. `scenes/` scenes.
`engine/` engine, looks, parts, vendored fonts. `stickers/` illustrated subjects.
`tools/` new, lint, shot, render, bundle, sticker.
