# Field notes

One line per friction met while making a film: `- [xN] kind | ref | at | text`. The same kind | ref again raises N.
Triage often: fix, then move the line under ## Done (or delete it). At most 80 open lines.

## Open
- [x1] doc | L.axes | chisquare:sim.1 | x-axis label prints ~100 px right of the box; a box ending at x=1700 put 'score' past the safe margin (offStage). Fix: AUTHOR §4 could say keep box right edge <= 1620 or give the label's reach.
- [x1] lint | noLean | chisquare:ours.4 | noLean fires on plot scenes where any zoom >=1.3 cuts axis tick text (cutText fail); the two rules conflict for full-width plots. Fix: exempt scenes whose lit parts include L.axes, or suggest a z<1.3 lean.
