---
name: fable-video
description: Makes a narrated teaching video on any topic in the Overprint look (two inks on paper). One picture per scene stays still while a light walks over it part by part and a calm voice builds the idea by hand, then ties each piece to its textbook term and its symbol. Use for "teaching video", "explainer video", "narrated lesson", "make a video explaining X", or "/fable-video".
---

# fable-video

**Output**, in `out/<id>/`: `<id>.mp4` (1920 x 1080, with voice), `<id>.srt` (captions), `script.md`
(the spoken text beside what is on screen), `proof.png` (8 frames of the motion).

`fable` below means `bin/fable` in this skill's folder: write its full path in every shell call. Run every command
from the project folder (the user's current folder unless they name one), or add `--dir <project>`. The film is
`films/<id>.js` there.

**Read once:** this file and `AUTHOR.md`, in one batch. That is all you need: do not open `kit/` source. `AUTHOR.md` is
a guide, not a rule book: it gives the form, the teaching method, the drawing calls and the motion basics. The
design of the film is yours.

## Ask or not

Ask at most one question, and only when the topic or the viewer's level is unknown. Otherwise do not wait: the viewer
is a curious beginner.

## Workflow

1. **Tools.** `fable doctor`. Chrome, ffmpeg or the voice missing: give the user that line and stop.
2. **Think first.** Choose a short `id`. Write the brief (`AUTHOR.md` section 2) as the top comment of
   `films/<id>.js`: the question, the wrong guess, the toy with its numbers, the terms the viewer must leave with.
3. **Beat sheet.** In the same file write every shot and beat (`say`, `show`, `hide`, `focus`, `cam`, `set`) with the
   scene functions as empty stubs and the numbers computed at the top. `fable plan <id>` checks the words and the
   pace with no pictures: finish the story here, while a change costs one edit.
4. **Scenes.** Fill in the scene functions.
5. **Look at it.** `fable check <id>` draws one still per beat, prints the beats with a problem, and writes sheets
   (`out/<id>/sheet-N.png`, 24 stills a page). Read the sheets: they are your eyes. `FAIL` lines must go; `WARN`
   lines are hints: judge them against the sheet and move on if the frame is good. After an edit,
   `fable check <id> --only <shot>,<shot>` redraws only those shots (`sheet-only-N.png`). A beat where something
   moves: `fable strip <id> <shot>.<beat>` gives five mid-motion frames in one image; look at it once.
6. **Build.** `fable build <id>` as a background shell call, or a foreground one with the longest timeout your
   shell allows: a 3-minute film takes 6 to 12 minutes, and nothing else should render meanwhile. If the call is
   cut off, run the same command again: finished voice lines are kept, so the second run is faster. It refuses
   while a beat fails. Only when the user asks for cloud rendering: add `--cloud` (frames render in Cloud Run; paid).
7. **Proof.** Read `out/<id>/proof.png` once. Fix a real defect only, then build once more.
8. **Report** (below).

## Spend

A good run is about 20 tool calls and 6 to 10 images: doctor 1, write 1, plan 2, edits 4 to 6, check 2 to 3, sheet
pages 4 to 6, build 1, proof 1. Sheets before single stills; `fable still <id> <shot>.<beat>` only for one frame you
cannot judge on a sheet. The film file is the only file you write.

## Stop

- A command exits 2 (usage or environment) twice on the same cause: report that line and stop.
- A beat still fails after three check rounds: do not build; report the failing lines.
- `fable build` fails: report its line. Never edit files under `kit/` to make a run pass.

## Report (at most 10 lines)

- Paths: the MP4, `.srt`, `script.md`, proof image, film file.
- Seconds and MB (from `fable build`), the `check:` totals line, shots and beats, the `time:` line.
- The terms the film teaches, and any `allow` used and why.
- Not checked: what you did not look at (the MP4 beyond the proof frames, the voice by ear).
