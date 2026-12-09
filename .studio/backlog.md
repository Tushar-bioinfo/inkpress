# Fable backlog

One item per session. Owner picks. New finding = new line here, not a fix now.

Each item says what is wrong and what proof to show the owner before the branch merges.

## 1. The owner's own improvement list
- What is wrong: this slot is empty. The owner fills it in at the start of the next session.
- Proof to show: set by the owner for each item they add.

## 2. Open owner verdicts
- What is wrong: two owner verdicts are still open: the v1 cold-run films watched with sound (pace, cuts, voice); and the night theme, yes or no. (Resolved on 2026-11-30: the soft blurred fade behind words on pale dotted tiles in `atelier/cold-motion/pale-chip-before-after.png` was approved.)
- Proof to show: the cold-run films listed in `atelier/cold/README.md` and `atelier/probe-spread/night-before-after.png`.

## 3. Cold runs on the current kit
- What is wrong: no cold run (a fresh agent that gets only the plugin and a one-line topic) has run since `L.row`, the pale-tile fix and the `words` fix went in. Nobody knows yet whether agents use `L.row` or whether the two fixes hold.
- Proof to show: one film from a fresh Opus 5.5 medium agent and one from a fresh Gemini Hydrogen high agent, on a new topic, with the frames where `L.row`, a pale tile and a spoken large number appear.

## 4. GPT Sol draws timid boxes
- What is wrong: the GPT Sol cold run drew a row of small pale boxes; the lit thing filled 37 % of the frame. The bolder chip default came after that run and has not been retested on GPT Sol.
- Proof to show: a new GPT Sol cold-run film beside the old one, with the "lit thing fills" read-out of `fable check` for both.

## 5. Spacing in `L.eqRow`
- What is wrong: in an equation row (`L.eqRow`), the spacing of `2` and `^n` is off when each term has its own label.
- Proof to show: a before / after frame of one equation with per-term labels.

## 6. Chips, marks and late parts
- What is wrong: the camera cuts chips (`L.chip`, a named tile) in the frame corners. `L.mark` draws behind `L.chip`. Late-part mark boxes: partly fixed by `measure: true` (`fable/vis-cue`).
- Proof to show: before / after frames for each of the three cases.

## 7. Time estimate of `fable plan`
- What is wrong: the time estimate of `fable plan` does not match the real pace. For the Opus website film it estimated 292 s for 62 beats; the built film is 241.0 s.
- Proof to show: the estimate and the built length for the same film after the change.

## 8. Lint hints
- What is wrong: `noLean` fires on formula walks; `textOverlap` misses faded text; there is no warning when a part is shown again; problem lines are not grouped; number tokens are counted as words; the pause at a predict stop is long; `L.num` ignores unknown options silently.
- Proof to show: `fable check` output before and after on a film that has each case, plus a short clip for the predict-stop pause.

## 9. Guide gaps
- What is wrong: the guide (`plugin-fable/AUTHOR.md`) has no example of grammar notation; it does not say that numbers are not required for topics without numbers; and it does not cover digit grouping in `fmt` (1,000,000).
- Proof to show: a cold-run film on a grammar topic, and a frame with a grouped large number.

## 10. Cloud render speed and size
- What is wrong: cloud frames are lossless PNG and there is no cache for the back image. Short clips are slow (593 frames took 6 m 17 s), and files are larger (0.24 to 0.43 MB/s against 0.16 to 0.28 MB/s local). `test/refs.sh` cannot use `--cloud` yet.
- Proof to show: the time and size of the same short clip before and after, and a frame from each to show the picture did not get worse.

## 11. The example set leans to formulas
- What is wrong: three of the four example films are formula topics (spread of data, least squares, softmax) and one is a process (DNA to protein). `plugin-fable/AUTHOR.md` points authors to `fable example spread`. The owner doubts that examples help the plugin stay generic. Seven cold runs on a system, a lab method, a grammar rule and an algorithm had 0 failed checks, so no harm is measured yet. Whether the agents opened the examples is unknown.
- Proof to show: an A/B test on one new topic: a cold-run film made with the pointer to the example removed, beside one made with it. If the examples stay, a set with one film per kind (formula, process, system, language rule, algorithm), made by promoting cold-run films that the owner approves.

## 12. A worked `adv` example and a blind test of the overhaul
- What is wrong: the new figure and medium tools (`L.figure`, `L.flow`, `L.lens` and the rest) are proved only by the probe film `atelier/probe-overhaul/films/real.js`, written by the same agent that built them. `ADV.md` has two short code samples and no full example film.
- Proof to show: a blind cold run in `adv` on a topic that is not a cricket ball (for example how a wing lifts, or how a heart valve closes), rated by the owner. If the probe is liked: promote it to a fifth example.

## 13. Loose ends of the figure tools
- What is wrong: text drawn inside `L.within` or `L.lens` is not cut at the outline (only shapes and lines are). The night theme was not looked at with `L.shade`, `L.shine` and the paper knock-out. `K.field` knows round bodies only (no wing, no plate). The words `K.says` treats as actions are a fixed English list.
- Proof to show: a frame of each case before and after.

## 14. Mid-beat overlap only caught after real voice timings arrive
- What is wrong: `fable check` before `fable voice` passed `0 fail` on `atelier/cold-overhaul/T1/films/groupby.js`, but `fable build` stopped after voice synthesis with 4 mid-beat `textOverlap` fails in `20.1 home1` because real voice duration shifted the mid-beat sample point during a row-merge animation.
- Proof to show: a unit test where a mid-beat crossing fails `fable check` before voice as well as during `fable build`.


## 16. Kokoro edge padding makes the audible gaps longer than the timing numbers
- What is wrong: found in the pre-commit audit of the teaching-craft change. `kokoro_onnx` pads each spoken sentence with a little silence at both ends (its default `trim=True` still leaves some), so the heard breath between sentences is more than `0.35 s` and the heard beat-to-beat silence can pass `2.50 s`. The owner approved this sound, so it stays. Changing it needs a `VOICE_VER` bump (every film re-speaks) and an ear test. Also optional, from the Fable 5.2 review: a `termDrift` plan hint when a named real term is later replaced by the everyday word.
- Proof to show: the waveform of one two-sentence beat with the measured padding, and a 5 s before / after clip of a calibrated gap.

## 17. Texture inside `L.within` inside `L.lens`
- What is wrong: the lens seal is proved for the part box, not for `L.texture` drawn in `L.within` inside a lens (the paper grain in `atelier/probe-evolve-pa1/lens-before-after.png` was not checked at the rim).
- Proof to show: a before / after lens frame of a textured figure.

## 18. `L.num` knock-out on an ink tile
- What is wrong: `L.num` passes `on:` to the text only for `color: 'paper'`; an ink number on another ink block (`color: 'a1', on: 'a2'`) cannot name its ground.
- Proof to show: day and night frames before / after with the `lowContrast` read-out.

## 19. `K.stat` and plot helpers left out
- What is wrong: `tailSlices`, `histogramBins` and `binnedDots` were deferred from `K.stat` and the plot kit until 2+ unrelated films use them.
- Proof to show: two cold-run films that harvest the same helper.

## 20. `fable series publish`
- What is wrong: a series has no publish step that joins its episodes into one page.
- Proof to show: a published page of a 2-episode series.

## 22. Left over from `fable/vis-cue`
- Phrase-timed cues (`▸`): the cue moves once per beat, not at the word.
- Violet `L.num` keeps its 6 / 5 px offset at small sizes.
- Chips that grow to fit may overlap; no check sees it.
- Proof to show: a before / after frame per case.
