# What to watch for this change

Each topic branch rewrites this file for its own change. The owner approves it with
`studio approve atelier/SHOW.md --scope merge-stable` after watching what it lists.

## Change
Step 1 of `atelier/probe-adv-specimen/discussion-round4.md` is built in `plugin-fable/`: the motion tools.
A film can now say how a number moves in time, and the tool can show a motion in one image.

1. **Time laws on `set`.** A beat's `set` takes `as` (`ease`, `linear`, `in`, `out`, `spring`, `step`) and
   `after` (a delay in seconds). Films that use neither behave as before.
2. **Five motion maps in the kit** (`Fable.kit`): `steps`, `sim`, `onCurve`, `hop`, `trail`. A scene number goes
   in, a place comes out. `Fable.geo.tween` now also blends two outlines with different point counts.
3. **`fable strip <id> <shot>[.<beat>] [--n 5]`**: 2 to 9 mid-motion frames of a shot or a beat in one PNG.
4. **Run journal.** Every `plan`, `check`, `still`, `strip`, `voice` and `build` appends one line to
   `out/<id>/run.jsonl`: command, seconds, a hash of the film file, check totals, which rule fired on which beat.
5. **Check.** While a `set` number moves, `offStage` (lit text outside the safe margin) is also tested at one
   quarter and three quarters of the beat. A new hint, `manyDrivers`, fires when one beat sets more than 3 numbers.
6. **Docs.** `plugin-fable/AUTHOR.md` and `plugin-fable/SKILL.md` describe the above. `plugin-fable/ADV.md` is a
   new opt-in craft page for a film that is asked to go further.

A second, separate item: the gate test for the Layered register. Still 08 (people at a bus stop) was rendered
once more with the skin as one flat tint.

## Before / After
Open these first:
- `atelier/probe-motion/out/bounce/bounce.mp4`: the proof clip. 6.4 s, 1920 x 1080, with voice. One valley, one
  ball, a rate that is too big. The film file `atelier/probe-motion/films/bounce.js` reads no clock: two numbers
  move, each by a beat's `set`.
- `atelier/probe-motion/out/bounce/strip-leap-b2.png`: six frames of the leap beat, made by `fable strip`.
- `atelier/probe-adv-specimen/before-after-flat-skin.png`: still 08 before and after, with four faces and two
  hands at 4 times zoom.

Also made:
- `atelier/probe-motion/out/bounce/proof.png`: eight frames from the finished video.
- `atelier/probe-motion/out/bounce/strip-leap-b1.png` (the rate beat) and
  `atelier/probe-motion/out/bounce/strip-leap.png` (the whole shot, eight frames).
- `atelier/probe-motion/out/bounce/run.jsonl`: the journal of every command run on this film.
- `atelier/probe-adv-specimen/stills/08-people-B-layered-flat-skin.png`: the new still at full size. The earlier
  still `atelier/probe-adv-specimen/stills/08-people-B-layered.png` is kept unchanged.

There is no "before" clip: before this change a film could only ease a number, and a bounce needed a hand-made
clock in the film file (see `atelier/probe-adv-specimen/films/motion-probe.js`).

## What to look for
In `bounce.mp4`:
- Seconds 0 to 2: the rate read-out goes from 0.15 past its target to about 1.04 and settles on 0.92. That is
  `as: 'spring'`. Does the overshoot read as "it was just turned up", or as a wrong number on screen?
- Seconds 2 to 5.3: the ball leaps from wall to wall five times and never reaches the bottom. It is a little
  long in the air and pressed flat for a moment on each landing. Is the squash right for the calm look?
- The ball leaves its path and a mark at every landing. After second 5.3 nothing moves for about one second. Can
  you read the whole story from that last held frame alone?
- The cause comes first (the rate, beat 1), the effect after it (the ball, beat 2). While the rate changes, the
  ball is dim and still. Does one thing at a time feel right, or too slow?
- The ball is 88 pixels wide on a 1920 pixel frame. Large enough?

In `before-after-flat-skin.png`:
- Top row, full scene: on the left the faces print as speckle. On the right each face, neck and hand is one even
  pale pink. Do the faces now read at normal size?
- Zoom rows: the flat faces have no shading at all. Next to the grainy coats, do they look clean, or like
  stickers?
- Bottom right (hand on the umbrella): at 4 times zoom a thin violet sliver sits on the edge of the hand.

## Owner decisions
1. Motion tools: good enough to go on to the four cold runs that use them? (The cold runs were not started.)
2. Spring on a number read-out: keep the overshoot, or should a read-out only ever move toward its target?
3. Flat skin: does the Layered register pass its gate with this fix, or is it dropped?

## Checks run
All on the working tree, nothing committed.

| command | result |
|---|---|
| `node ~/.claude/skills/studio/bin/studio.mjs verify unit` | exit 0 (`PASS verify unit`) |
| `node ~/.claude/skills/studio/bin/studio.mjs guard check-docs` | exit 0 (`PASS check-docs`) |
| `node plugin-fable/test/motion.test.mjs` (also run inside the unit check) | exit 0, 70 of 70 checks |
| `fable check` on the 4 example films and the 9 cold-run films, new plugin against the committed plugin | the same totals on all 13 films, 0 fail |
| `fable check bounce --dir atelier/probe-motion` | exit 0: 1 ok, 0 fail, 1 hint (`offCentre` on the rate beat) |
| `fable build bounce --dir atelier/probe-motion --workers 4` | exit 0: 6.4 s, h264 + aac, voice on 2 of 2 beats |

Sizes after this change: `plugin-fable/AUTHOR.md` 337 lines and 26,979 bytes (limits 340 and 27,000);
`plugin-fable/SKILL.md` 62 lines and 4,020 bytes (limits 70 and 4,500); `plugin-fable/ADV.md` 41 lines.

One thing found on the way and fixed: the first version of the mid-motion test failed two example films
(`dogma`, `spread`) that passed before. A camera move in transit, and text that crosses other text for a
moment, were reported as faults. The two extra moments now test only `offStage`, with the camera where the
beat puts it.

## Not run
- The four cold runs with the motion tools.
- A cloud render. The clip was built on this machine.
- `refs-build` (the full build of the reference films).
- The flat-skin still was made by a helper agent (Opus 5.5, medium effort). Its report says the unchanged shot
  still renders to the same file as before; that was not repeated here. Other tint values and the flat skin in
  motion were not tried.
- No taste judgement by a second viewer: only the frames above were looked at by the agent that built them.
