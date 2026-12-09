# How spread out? — script

Look riso, 20 shots, 49 beats, 171.7 s. Written by fable build.

| shot | beat | at s | say | show | focus | cam | on screen |
|---|---|---|---|---|---|---|---|
| 1 title | 1 | 0.0 | Two classes took the same quiz, and both averaged five out of ten. |  |  |  | SAME AVERAGE |
| 2 dots (line) | 1 | 5.2 | Here are the five scores of the first class. | axis, dot:a | dot:a | wide | — |
|  | 2 | 8.1 | And here is the second class. | dot:b | dot:b |  | — |
|  | 3 | 10.3 | Each class balances at five, so the average cannot tell them apart. | mean | mean, dot |  | — |
| 3 spread (line) | 1 | 15.5 | But the first class strays much further from it. | spread:a | dot:a, spread:a | on dot:a+spread:a z 1.3 | — |
|  | 2 | 18.4 | So how do you put one number on that spread? | spread:b | dot, spread | wide | — |
| 4 gaps (gaps) | 1 | 22.4 | Take the first class on its own. | base | base | [960, 680] z 1.3 | — |
|  | 2 | 24.8 | For every score, measure its gap from the average. | gap | gap |  | — |
|  | 3 | 28.2 | On the left the gaps are three and one. | lab:0, lab:1 | gap:0, gap:1, lab:0, lab:1 | [800, 640] z 1.2 | — |
|  | 4 | 30.7 | On the right, one and three. | lab:3, lab:4 | gap:3, gap:4, lab:3, lab:4 | [1120, 640] z 1.2 | — |
| 5 cancel (gaps) | 1 | 33.3 | The easy idea is to average the gaps. |  | gap, lab | [960, 680] z 1.3 | — |
|  | 2 | 36.3 | But left gaps count as minus and right gaps as plus, |  | lab |  | — |
|  | 3 | 39.9 | So they cancel, and the total is zero. | zero | zero | [960, 440] z 1.3 | — |
|  | 4 | 42.8 | Zero spread? You can see that is wrong. |  | gap, zero | wide | — |
| 6 stop (sq) | 1 | 47.1 | Before I fix it, think: how could you stop the gaps cancelling? |  |  | [960, 680] z 1.3 | — |
| 7 squares (sq) | 1 | 54.1 | Here is the trick: turn every gap into a square. | sq:0 | sq:0 | [800, 500] z 1.2 | — |
|  | 2 | 57.4 | A gap of three makes a square of nine. | n:0 | sq:0, n:0 |  | — |
|  | 3 | 60.1 | A gap of one makes a square of one. | sq:1, n:1 | sq:1, n:1 |  | — |
| 8 squares2 (sq) | 1 | 63.2 | The right side does the same: one, and nine. | sq:3, sq:4, n:3, n:4 | sq:3, sq:4, n:3, n:4 | [1100, 500] z 1.25 | — |
|  | 2 | 66.6 | A square is never negative, so now nothing can cancel. |  | sq | wide | — |
| 9 pool (pool) | 1 | 71.6 | Now pool all of that area together. |  |  | wide | — |
|  | 2 | 74.3 | Nine and one and one and nine make twenty. | n:total | n:total | [960, 560] z 1.3 | — |
| 10 share (pool) | 1 | 78.0 | Share it evenly between the five scores. |  −n:total | all | wide | — |
|  | 2 | 80.6 | Each one gets a square of four. | n:four | n:four |  | — |
|  | 3 | 82.9 | That average square has a name: the variance. | n:name | n:name |  | VARIANCE |
| 11 side (side) | 1 | 87.4 | But four is an area, and you asked for a distance. | sq | sq | on sq z 1.3 | — |
|  | 2 | 90.8 | So take the side of that square. | side | side | on sq+side z 1.3 | — |
|  | 3 | 93.1 | Two. That is the standard deviation. | hero | side, hero | wide | STANDARD DEVIATION |
| 12 band (band) | 1 | 97.3 | Lay it back on the scores: two steps either side of the average. | band | band | [960, 500] z 1.2 | — |
|  | 2 | 101.6 | A typical score in this class sits about that far away. |  | band | wide | — |
| 13 test (test) | 1 | 106.7 | Now test it on the second class. |  |  | [960, 680] z 1.3 | — |
|  | 2 | 109.2 | Its squares are tiny: one, one, nothing, one, one. | sq | sq | [960, 680] z 1.6 | — |
| 14 testsq (testsq) | 1 | 113.4 | They pool to four, and shared by five that is zero point eight. | b:val | b:val | [1000, 500] z 1.4 | — |
|  | 2 | 117.8 | The side of that square is about zero point nine. | b:side | b:side | [960, 600] z 1.5 | — |
|  | 3 | 121.3 | Same average, but less than half the spread. | a −b:val | a, b:side | wide | — |
| 15 rule (rule) | 1 | 125.7 | So the standard deviation is the side of the average square. | side | side |  | — |
| 16 formula (formula) | 1 | 130.5 | Here is the same thing in symbols. | eq:t | eq:t |  | — |
|  | 2 | 133.0 | This piece is the gap from the average. | eq:m:gap, eq:n:gap | eq:t:gap, eq:m:gap, eq:n:gap |  | GAP |
|  | 3 | 135.6 | Squaring it makes the square. | eq:m:sq, eq:n:sq −eq:m:gap, eq:n:gap | eq:t:sq, eq:m:sq, eq:n:sq |  | SQUARE |
| 17 formula2 (formula) | 1 | 138.2 | The sum pools the squares, | eq:m:sum, eq:n:sum −eq:m:sq, eq:n:sq | eq:t:sum, eq:m:sum, eq:n:sum |  | POOL |
|  | 2 | 140.1 | Dividing by n shares them out, | eq:m:n, eq:n:n −eq:m:sum, eq:n:sum | eq:t:n, eq:m:n, eq:n:n |  | SHARE |
|  | 3 | 142.5 | And the root takes the side. | eq:m:root, eq:n:root −eq:m:n, eq:n:n | eq:t:root, eq:m:root, eq:n:root |  | SIDE |
| 18 break (break) | 1 | 145.7 | One warning before you use it. | rest |  | [900, 640] z 1.3 | — |
|  | 2 | 148.0 | Move the top score from eight out to eighteen. |  −rest |  | wide | — |
|  | 3 | 151.0 | Its square swells to one hundred and twenty-one, | n121 | n121 |  | — |
| 19 pile (pile) | 1 | 154.5 | Out of a total of one hundred and sixty. | pile, v:total | pile, v:total |  | — |
|  | 2 | 157.3 | The deviation jumps from two to about five point seven. | v:sd −v:total | v:sd |  | — |
|  | 3 | 161.5 | Squaring lets one far value shout over all the others. |  | pile:0 |  | — |
| 20 end | 1 | 166.8 | That is the standard deviation: the side of the average square. |  |  |  | STANDARD DEVIATION |
