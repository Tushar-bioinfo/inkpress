# Binary search — script

Look riso, 22 shots, 46 beats, 167.2 s. Written by fable build.

| shot | beat | at s | say | show | focus | cam | on screen |
|---|---|---|---|---|---|---|---|
| 1 title | 1 | 0.0 | How can a computer find one name among a million in twenty looks? |  |  |  | MILLION NAMES, · TWENTY LOOKS |
| 2 hook-list (hook) | 1 | 4.8 | Imagine a list holding one million names. | stack | stack | wide | 1,000,000 NAMES |
|  | 2 | 8.0 | Hidden inside is one name you want, Kai. | target | target | [1040, 410] z 1.32 | KAI |
| 3 hook-limit (hook) | 1 | 11.6 | You get only twenty looks to find it. | limit | limit | wide | 20 · LOOKS |
|  | 2 | 14.1 | How can twenty looks ever cover so many names? |  | stack, limit |  | 1,000,000 NAMES · 20 · LOOKS |
| 4 wrong-try (wrong) | 1 | 18.4 | Test the obvious guess on fifteen names first. | row | row | wide | — |
|  | 2 | 21.6 | Suppose you are hunting for Kai near the right. | target | row:10, target | on row:10+target z 1.32 | KAI |
| 5 wrong-walk (wrong) | 1 | 25.1 | You start at the front and check one by one. | probe, count | probe, count | wide | EVA · 5 · LOOKS |
|  | 2 | 28.2 | It takes eleven looks just to reach Kai. |  | probe, count |  | KAI · 11 · LOOKS |
| 6 wrong-fail (wrong) | 1 | 31.7 | On one million names, that takes one million looks. | failbar −probe, count, target | failbar |  | 1,000,000 · LOOKS MAX |
|  | 2 | 35.4 | Checking one by one fails our budget completely. |  | failbar |  | 1,000,000 · LOOKS MAX |
| 7 sorted-clue (sorted) | 1 | 40.1 | Why did we check every name along the way? | row | row | wide | — |
|  | 2 | 43.0 | Look closer: these names run in order from A to O. | order | order |  | A · O · IN ORDER |
| 8 sorted-term (sorted) | 1 | 47.2 | The books call an ordered list a sorted list. | term | order, term |  | A · O · IN ORDER · SORTED |
|  | 2 | 50.2 | Because it is sorted, one look splits the whole list. |  −order | row:7, term | on row:7+term z 1.35 | SORTED |
| 9 halve-step1 (halve) | 1 | 54.2 | Hunt for Kai again in these fifteen sorted names. | row, target | row | wide | — |
|  | 2 | 57.8 | Skip the front and look right at the middle, Hal. | mid | row:7, mid | [960, 460] z 1.32 | HAL |
|  | 3 | 60.8 | The books call this middle spot the midpoint. | midterm | mid, midterm | wide | HAL · MIDPOINT |
| 10 halve-cut1 (halve) | 1 | 64.1 | Kai comes after Hal in the alphabet. | span, looks −midterm | mid, target | wide | KAI · HAL |
|  | 2 | 66.7 | So all eight names up to Hal drop out at once. |  | span, looks |  | 7 LEFT · 1 · LOOKS |
| 11 halve-step2 (halve) | 1 | 70.5 | Seven names remain, and the new midpoint is Leo. |  | mid, target | [1260, 480] z 1.32 | KAI · LEO |
|  | 2 | 74.1 | Kai comes before Leo, so drop the right side. |  | span, looks | wide | 3 LEFT · 2 · LOOKS |
| 12 halve-step3 (halve) | 1 | 78.1 | Only three names remain; the midpoint is Joe. |  | mid, target |  | KAI · JOE |
|  | 2 | 81.5 | Kai comes after Joe, leaving just one spot. |  | span, looks |  | 1 LEFT · 3 · LOOKS |
| 13 halve-found (halve) | 1 | 85.5 | Look four lands straight on Kai. |  −span, mid | row:10, looks | [1300, 470] z 1.32 | 4 · LOOKS |
|  | 2 | 87.8 | Cutting the list in half each look is binary search. | bterm −target | looks, bterm | wide | 4 · LOOKS · BINARY SEARCH |
| 14 second-try (second) | 1 | 92.5 | Now test binary search on Dan near the left. | row, target | row:3, target | wide | DAN |
|  | 2 | 95.8 | Checking Hal rules out the right half on look one. | mid | mid, row:3 |  | DAN |
| 15 second-hit (second) | 1 | 99.7 | The next midpoint is Dan himself: found in two looks. | looks | row:3, looks | [720, 460] z 1.32 | 2 · LOOKS |
|  | 2 | 103.7 | At worst it needs four looks, and often fewer. |  | looks | wide | 2 · LOOKS |
| 16 scale-cut (scale) | 1 | 107.8 | Now watch what halving does to one million names. | bar | bar:0 | wide | 1,000,000 |
|  | 2 | 111.1 | Look one cuts it down to five hundred thousand. |  | bar:0, bar:1 |  | 1,000,000 · 500,000 |
|  | 3 | 114.5 | Look two leaves only two hundred and fifty thousand. |  | bar:1, bar:2 |  | 500,000 · 250,000 |
| 17 scale-twenty (scale) | 1 | 118.4 | By look ten, under a thousand remain; look twenty reaches one. | ladder, hero −bar | ladder |  | 0 · 5 · 10 · 15 · 20 · 1 · NAMES LEFT |
|  | 2 | 123.0 | Twenty looks conquer over one million names. |  −ladder | hero | on hero z 1.35 | 20 · LOOKS MAX |
| 18 formula-build (formula) | 1 | 127.2 | Call N the number of names in your sorted list. | n | n | wide | N · NAMES |
|  | 2 | 130.5 | Call k the most looks you could ever need. | eq, k | k |  | k · LOOKS |
| 19 formula-log (formula) | 1 | 133.8 | How many times N halves is log base two of N. | log | log |  | \log_2 · HALVINGS |
|  | 2 | 137.0 | The books call that halving count a logarithm. | term | log, term | on log+term z 1.3 | \log_2 · HALVINGS · LOGARITHM |
|  | 3 | 139.9 | For one million, that logarithm is twenty. |  | k, log | wide | k · LOOKS · \log_2 · HALVINGS |
| 20 breaks-shuffle (breaks) | 1 | 144.3 | Now break one rule: scramble the fifteen names. | row, target | row | wide | KAI · DAN |
|  | 2 | 147.9 | Kai sits on the left, out of alphabetical order. |  | row:3, row:10 | [880, 480] z 1.32 | KAI · DAN |
| 21 breaks-fail (breaks) | 1 | 151.8 | Binary search still checks the midpoint, Hal. | mid | row:7, mid | [960, 460] z 1.32 | HAL |
|  | 2 | 154.8 | K comes after H, so it throws away Kai. |  | mid, row:3 | wide | KAI · LEO |
|  | 3 | 158.0 | Without sorted order, binary search misses the target. | miss | miss, row:3 |  | KAI · MISSED |
| 22 end | 1 | 163.0 | Binary search halves a sorted list on every look. |  |  |  | SORTED LIST, · HALVE EACH LOOK |
