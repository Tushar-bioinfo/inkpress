# Shape: build it by hand (`build-by-hand`)

Read `teach.md` first. This shape teaches one method on a tiny toy, worked by hand, then the formula, where it breaks and where else it applies. It fits a working understanding. A storyboard with no `shape` field is checked as this shape.

Besides the outcomes in `teach.md`, the viewer should be able to:
- redo the core step by hand on a new tiny case;
- use the idea somewhere new (transfer).

**Time for the core work.** `toy` + `by-hand` together take at least 35% of the runtime, and may span 2–3 scenes.

## 1. The spine (`SPINE.md`, written before any scene)
Plain text, short sentences, in this order, after item 0 (Start, `teach.md` §2). Each list is "up to" a number; never pad it. Items 3, 9 and 10 are small tables of short phrases (at most 3 rows), because each becomes a table on the board.
1. **Question**: one question, in the viewer's words.
2. **Answer**: 2–4 sentences. The recap says the same thing.
3. **Need first**: up to 3 ideas the viewer needs, as a table `concept | intuition | why it matters here`. Each row becomes one beat of the `need` scene.
4. **Mechanism**: up to 6 steps, each a verb phrase.
5. **Toy**: the smallest case that shows the mechanism, defined once as **named props** (`featA`, `cardHeart`): what each prop is, its value from `numbers.json` (made by `<ep>/toy.mjs`, never typed), and where it sits. `toy.mjs` writes `numbers.json`, a JSON object of named values (flat keys like `avgAt3`, or nested ones read as `heart.out`). Expect to add keys while you write the storyboard (sums, steps): add them to `toy.mjs` and run `node <ep>/toy.mjs` again. Every scene refers to props by name. Make it two cases that differ in only the one thing the episode is about.
6. **Analogy**: one everyday picture whose parts map one-to-one onto the toy's props, plus one line on where it stops working.
7. **Rule sentence**: the idea in under 15 words, with no setting in it. It is spoken word for word three times: after `by-hand`, in `transfer`, and in `recap`.
8. **Transfer**: one near case (the toy with one number changed), one far case (another field), one look-alike that is *not* the idea, and one question the viewer answers.
9. **Where it breaks**: up to 3 rows, as a table `what changes | what goes wrong | what you would see`, shown on the toy where possible. For a paper, add the authors' stated limits.
10. **Do not confuse**: up to 3 rows, as a table `term | what it is | how it differs`.
11. **Misconception**: the most likely wrong idea, and why it fails.
12. **Think stops**: the two that are required (a predict stop before the hardest step, and the case-2 compute stop), plus up to 2 more. Each one has an answer with its reason.
13. **Recap**: the rule sentence, plus 2–3 points.
14. **Next**: the next question, as a tease.

## 2. Scene kinds of this shape
These add to the kinds in `teach.md` §3.
| Kind | Job |
|---|---|
| `analogy` | The everyday picture, with parts that map one-to-one onto the toy, and its edge. |
| `toy` | The two cases on the board, prop by prop. It ends with a predict stop: guess the outcome in words. |
| `by-hand` | Case 1 worked in full, one operation per beat, each operation worked aloud on one row while the other rows fill on the board. Each step says what, why, and what the result means. Case 1 may end by writing the formula for the steps just worked. Case 2 is a compute stop with empty slots, filled in after the pause. Then the rule sentence. |
| `transfer` | The near case, the far case, the look-alike, then the viewer's question. Never skipped. |

Required: `hook`, `problem`, `toy`, `by-hand`, `limits`, `transfer`, `recap`.

**The toy never drifts.** Props keep their look, place and values in every scene. After `toy`, they shrink to a corner card that stays until `by-hand` ends.

**Order rules:**
- `hook` comes first.
- A `problem` comes before any method (`by-hand`, `formula` or `mechanism`).
- A `need` scene comes before the first method scene.
- `analogy` and `toy` come before `by-hand`.
- `by-hand` comes before `formula`, `picture` and `mechanism`.
- `limits` and `transfer` come before `recap`, and `next` is last.
- The middle is free. The script checks this order.

## 3. Teaching moves (use where they fit)
- **Problem-first ladder.** Each part of the method fixes the last part's problem: show the problem, add the part, show the next problem.
- **Think like the method.** Say what it can see from where it stands, and what it cannot.
- **Predict, then check.** Ask for a guess before every reveal that matters. A wrong guess teaches most when the work then corrects it.
- **Counterfactual flip.** Change one number and redraw. Compute both states.
- **Zoom out, zoom in.** Show the overview flow, then one part close up, then the overview again with that part filled in.
- **Honest evidence.** Name the baseline, the size of the gain and what was not shown. Keep the source's hedges ("predicts", not "causes").

## 4. Review questions of this shape
Answer these after the ones in `teach.md` §8.
1. Read only the scene titles and leads, in order. Do they tell the story: question, problem, toy, work, rule, limits, transfer, answer?
2. Could a viewer redo case 2 on a new tiny case, from the episode alone?
3. Did the viewer guess before the first number, and does the work then confirm or correct the guess?
4. Does the analogy map one-to-one onto the toy's props, and does it say where it stops?
5. Is the rule sentence spoken word for word three times?
6. Does transfer include a near case, a far case, a look-alike, and a question for the viewer?
7. Does the limits scene use the toy?

If question 2 here, or question 1 in `teach.md` §8, fails, the episode does not teach yet. Add the missing by-hand step, not more words.
