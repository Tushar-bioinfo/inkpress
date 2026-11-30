# Harvest queue

Generic helpers tagged `/* @harvest name: contract */` in films, proposed for the kit. Promotion into `plugin-fable/kit/` is by human review
on a `fable/<topic>` branch only, after 2+ unrelated films (films column) prove the helper lifts craft without making films alike.

| key | status | films | source | lines | contract | check |
|---|---|---|---|---|---|---|
| chisquare:chi2Dist | proposed | 1 | films/chisquare.js | 36-54 | exact chi-square PDF and CDF for any degrees of freedom df > 0 | generic |
| chisquare:histogramBins | proposed | 1 | films/chisquare.js | 57-67 | bin numeric samples over [x0, x1] into { x0, x1, cx, count, freq, density } | generic |
