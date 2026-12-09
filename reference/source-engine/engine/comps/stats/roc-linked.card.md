# rocLinked (`stats`)
One score threshold `tau` (c4 wax blade) splits two class densities: accepted side = TP wash + denser FP crayon, rejected side = faint FN/TN hatch. A c3 `\tau` tag is tethered to the lit c3 pip on a grounded ROC with FPR/TPR rate gauges and a c4 AUC pill.

## Parameters & Defaults
- `muNeg` `0.0`, `muPos` `1.5`, `sd` `0.85` (AUC ≈ `0.89`), `tau` `0.9` (driver), `trail` `[0.2, 0.9, 1.5]` (hollow c4 ghost pips), `showAuc` `true`
- `labels: { positive, negative, score, tp, fp, fn, tn, tpr, fpr, auc, tau }` (defaults `positive`, `negative`, `score`, `TP`… `AUC`, `\tau`)
- `parts` `['dist','roc']`; `['dist']` or `['roc']` alone fills the box

## Named States & LOD
- `low` (`tau .2`), `mid` (`tau .9`), `high` (`tau 1.5`). S: no text. M (or an `l` box under 420 px tall): tau tag, AUC pill, end ticks only. L: class names, TP/FP leaders, TPR/FPR values.

## Parts & Readouts
- `parts`: `distPos`, `distNeg`, `tp`, `fn`, `fp`, `tn`, `blade`, `axis`, `rocPlot`, `rocCurve`, `point`, `fprProj`, `tprProj`, `auc`
- `readouts`: `{ fpr, tpr, auc, tau, fnr, tnr }`; `Ink.comp.get('rocLinked').geom(box, state, size)` returns parts without drawing
