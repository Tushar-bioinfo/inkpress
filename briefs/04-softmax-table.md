# Scene brief 04 — `softmax` (data calculation with a table)

Idea in one line: three scores become three shares, one operation at a time, and the table is the chart.
Driver: `step`, a continuous number 0..4 that says how far the calculation has swept the columns.
Data: `s = [0.80, -0.50, 0.10]`, `tau = 0.5`. Computed: `u = s/tau`, `w = exp(u)`, `sum = w0+w1+w2`,
`share = w/sum`. Never type a derived value.
Layout `solo`. Duration 18 s. No title. Words on screen: 0.

Table: no boxes. Horizontal felt rules only (guide width, mute) between rows, one mark-width ink rule
under the header. Left edge x = 200. Column 0 (who) 200 wide; columns 1-4 each 330 wide. Header row
y 140-240; three data rows of height 180 from y = 260.
Row heads: medallions size 140 with stickers (`fox_positive` in c1, `owl_negative` in c2,
`crow_negative` in c4 for rows 0, 1, 2). No names.
Column heads (math, size 72): `s`, `s/\cd{\tau}`, `e^{s/\cd{\tau}}`, `\text{share}` is NOT allowed (it is a word):
use `p` for the last column.
Each cell: its number (font `num`, size 84) and, under the number as a shelf (not behind the digits):
height 26, starting at the cell's left, 30 px below the digits' baseline, `solid` fill with offset
for positive values and `hatch` for negative, width = value / (largest absolute value in that column)
x 270.

| time | step | what happens |
|---|---|---|
| 0.0-1.5 | 0 | Rules draw on, medallions pop, column `s` values and bars appear row by row. |
| 2.0-5.0 | 0 -> 1 | Operation tag `\div\,\cd{0.5}` (math, size 80, on a c4 brush tag) pops above the gap between columns 1 and 2. Row by row (0.5 s stagger): a copy of the number slides from column 1 to column 2 while rolling from s to u; its bar regrows in column 2. The old cell stays, dimmed to 55 %. |
| 5.5-9.0 | 1 -> 2 | Tag `e^{x}` above the next gap. Numbers slide and roll u -> w (2 decimals). Bars: the first row's bar is now far longer than the others. |
| 9.5-10.5 | 2 | A brace under column 3 with math `\Sigma = <sum, 2 decimals>` (size 60). |
| 10.5-13.0 | 2 -> 3 | Tag `\div\,\Sigma`. Numbers slide and roll w -> share, shown as whole percents. Bars = share x 270. |
| 13.0-15.5 | 3 -> 4 | The three share bars leave their cells, travel down and join end to end into one stacked bar: x 430 to 1330, y 860 to 940 (widths = share x 900, colours by row). Row 0's part is live. |
| 14.5-18 | 4 | Hero number: row 0's share as a percent, `S.num(1560, 900, ..., {dec: 0, unit: '%', size: 150, c: 'c1', hl: true})`. Hold. |

Check: column `e^x` reads 4.95, 0.37, 1.22; shares read 76 %, 6 %, 19 %.
