# bayesPopulation (`stats`)
Base-rate fallacy & PPV. `layout: 'auto'` picks **flow** when `p < 0.12` (prior column → c1/c2 condition ribbons → TP/FP pip tray, stacked `\dfrac{nTP}{nPos}`, PPV pill, FN/TN chips) else **mosaic** (unit square: crayon TP/FP/FN, mute-hatch TN, posterior bar, countable discs).

## Parameters & Defaults
- `prior`|`p` `0.02`, `tpr`|`sens` `0.90`, `fpr` (wins over `spec`) | `spec` `0.85`, `popCount`|`totalCount` `1000`
- `crop` `0` (`0..1` fades test negatives, c3-frames the tray / bar, PPV pill turns c3), `layout` `'auto'|'flow'|'mosaic'`
- Words: `conditionLabel`, `positiveLabel`, `negativeLabel`, `testLabel`, `testNegLabel`, `tpLabel`, `fpLabel`, `fnLabel`, `tnLabel`, `unitLabel`
- `parts` `['population','tree','posterior','formula']` (+ `'loupe'`, `'sq'`); legacy `showLoupe: true` adds the loupe card; other legacy loupe/pen keys are accepted and ignored

## Named States & LOD
- `rare` (`p .02, crop 0`), `cropped` (`p .02, crop 1`), `common` (`p .30`), `commonCropped` (`p .30, crop 1`). S: no text. M: ≤3 word texts. L: full.

## Parts, Readouts & Camera
- `parts`: `square`, `sickCol`, `wellCol`, `tp`, `fn`, `fp`, `tn`, `posContour`, `condBar`, `dial`, `loupe`, `ppvBar` (same keys in both layouts; flow `square` = the TP/FP tray)
- `readouts`: `{ p, sens, spec, tp, fn, fp, tn, pos, ppv, ppvPct, N, nSick, nWell, nTP, nFN, nFP, nTN, nPos, layout }`; `Ink.comp.get('bayesPopulation').geom(box, state, size)` aims a camera without drawing
