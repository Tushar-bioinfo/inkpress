# How PCR copies DNA — script

Look riso, 16 shots, 41 beats, 170.9 s. Written by fable build.

| shot | beat | at s | say | show | focus | cam | on screen |
|---|---|---|---|---|---|---|---|
| 1 title | 1 | 0.0 | How does one piece of DNA become a billion copies? |  |  |  | ONE PIECE · TO A BILLION |
| 2 one (need) | 1 | 4.6 | A swab holds a long double strand of DNA. | strand, target | strand | wide | — |
|  | 2 | 8.0 | Hidden inside is one short piece you want to test. |  | target | on target fit 0.58 | target |
|  | 3 | 11.6 | One molecule is invisible, so you need a billion copies. | goal | target, goal | wide | target · 1 · 1,000,000,000 · copies needed |
| 3 wrong (need) | 1 | 16.4 | Suppose you copy that original strand one piece at a time. | linear −goal | linear | wide | — |
|  | 2 | 20.5 | After thirty rounds, you have added only thirty more. |  | linear |  | — |
|  | 3 | 24.2 | Thirty-one copies is nowhere near enough to see. | linnum | linear, linnum | on linear+linnum fit 0.72 | 31 · copies |
| 4 denature (cycle) | 1 | 28.7 | Instead, make every new copy act as a template too. | toy | toy | wide | — |
|  | 2 | 32.5 | First, heat the tube to ninety-five degrees Celsius. | heat | heat, toy |  | 95 °C |
|  | 3 | 36.2 | The paired strands separate, and books call that step denaturing. | term_den −heat | toy, term_den | on toy+term_den fit 0.72 | DENATURE |
| 5 prime (cycle) | 1 | 41.2 | Next, cool the tube down to fifty-five degrees. | cool −term_den | cool, toy | wide | 55 °C |
|  | 2 | 44.7 | Short matching tags snap onto the edges of your target. | primers | primers |  | — |
|  | 3 | 48.7 | Each short starting tag is called a primer. | term_pri −cool | primers, term_pri | on primers+term_pri fit 0.72 | PRIMER |
| 6 extend (cycle) | 1 | 52.8 | Warm to seventy-two degrees so the builder can work. | warm −term_pri | warm, primers | wide | 72 °C |
|  | 2 | 56.5 | It walks from each primer, snapping in matching partners. | poly | poly |  | — |
|  | 3 | 60.5 | The books call that strand builder polymerase. | term_pol −warm | poly, term_pol | on poly+term_pol fit 0.72 | POLYMERASE |
| 7 pair (cycle) | 1 | 64.5 | The primer marks where to start; polymerase builds the copy. |  −term_pol | toy, poly | wide | — |
|  | 2 | 68.7 | One double strand has just become two. | two_count | two_count |  | 2 · copies |
| 8 stages (loop) | 1 | 72.7 | Ninety-five degrees denatures, splitting the two strands apart. | s1 | s1 | wide | 95 °C · denature |
|  | 2 | 77.1 | Fifty-five degrees lands the short tags, the primers. | s2 | s2 |  | 55 °C · primer |
|  | 3 | 80.9 | Seventy-two degrees lets the builder, polymerase, finish both copies. | s3 | s3 |  | 72 °C · polymerase |
| 9 repeat (loop) | 1 | 86.6 | Send the tube round that loop again, and both copies double. | loopback | loopback |  | double each round |
|  | 2 | 90.4 | Repeating that loop is the polymerase chain reaction. | term_pcr | term_pcr |  | PCR · polymerase chain reaction |
| 10 double_marks (marks) | 1 | 95.3 | Start with one copy before any heat. | r0 | r0 | on r0 fit 0.45 | 1 · start |
|  | 2 | 98.1 | Round one makes two, and round two makes four. | r1 | r1 | wide | 2 · 4 |
|  | 3 | 101.3 | By round four you already have sixteen, doubling each step. | r3 | r3 |  | 8 · 16 |
| 11 curve (plot) | 1 | 106.2 | Copying one by one crawls along the bottom to thirty-one. | ax, lin_line | lin_line | wide | 31 copies |
|  | 2 | 110.0 | Doubling climbs slowly at first, then rockets off the page. | exp_line | exp_line |  | — |
|  | 3 | 114.2 | At round thirty, you cross a billion copies. | billion | exp_line, billion |  | 1 billion |
| 12 eq_walk (formula) | 1 | 118.6 | C is the final number of copies you get. | eq:C, eq:eq, eq:two, eq:n | eq:C | wide | C · copies |
|  | 2 | 121.7 | Two is how many strands each copy makes per round. |  | eq:two |  | 2 · doubling |
|  | 3 | 125.3 | And n is the number of heating and cooling cycles. |  | eq:n |  | {}^n · rounds |
| 13 eq_test (formula) | 1 | 129.5 | Ten rounds give one thousand and twenty-four copies, just over a thousand. | case10 | case10 |  | 2^{10} = 1,024 |
|  | 2 | 134.7 | Before it shows, guess what thirty rounds will make. | ask30 −case10 | ask30 |  | 2^{30} = \, ? |
|  | 3 | 140.0 | Two to the thirty is over a billion copies. | case30 −ask30 | case30 | on eq+case30 fit 0.72 | 2^{30} = 1,073,741,824 |
| 14 limit (breaks) | 1 | 144.5 | Now push the cycle count past thirty to forty. | ax, exp_line | exp_line | wide | — |
|  | 2 | 148.0 | The primers and free letters in your tube get used up. | pool | pool |  | primers left · 0 |
|  | 3 | 151.4 | Without spare parts, the curve flattens instead of growing forever. | flat −pool | flat | on ax+flat fit 0.8 | plateau |
| 15 remember (remember) | 1 | 156.9 | Heat splits the pair, primers mark the target, and polymerase doubles it. | sum_loop | sum_loop | wide | 95 °C · 55 °C · 72 °C |
|  | 2 | 162.0 | Thirty rounds turn one hidden strand into a billion copies. | sum_res | sum_loop, sum_res |  | 95 °C · 55 °C · 72 °C · 1 · 1,073,741,824 · 30 rounds |
| 16 end | 1 | 167.5 | That is the polymerase chain reaction. |  |  |  | POLYMERASE · CHAIN REACTION |
