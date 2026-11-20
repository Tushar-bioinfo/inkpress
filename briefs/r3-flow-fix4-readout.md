# Flow, fourth review: the shared unit is accepted; one number format left

Accepted, keep: `of` passed to every auto-tally stage, one numeral line per row, `"unit": "dna"` in PCR.
(The DNA units are still small; that is the tally tile's grid, which the spacing worker will change: a tall unit
gets tall cells. Nothing for you to do there.)

The fault: `pcr-doubling` prints its readout as `16.00`. The ratio of two whole counts that is itself whole
(16 / 1) must print as `16`; two decimals tell the learner the number was measured, not counted. Rule for the
figure readout: when every stage value is a whole number and the ratio is whole, `dec` is 0; otherwise keep
today's rule. Check `flow-row` (0.40 stays as it is).

YOUR files only: `forms/flow.js`, `test/forms1.test.mjs`, `cards/flow.md`, flow recipes and examples.
Test in `test/forms1.test.mjs`. Re-shoot `pcr-doubling` rose into `out/blocks-review/r3/` and look at it.
Report: one bold sentence; test last line.
