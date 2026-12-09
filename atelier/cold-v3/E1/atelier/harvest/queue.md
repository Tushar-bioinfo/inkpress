# Harvest queue

Generic helpers tagged `/* @harvest name: contract */` in films, proposed for the kit. Promotion into `plugin-fable/kit/` is by human review
on a `fable/<topic>` branch only, after 2+ unrelated films (films column) prove the helper lifts craft without making films alike.

| key | status | films | source | lines | contract | check |
|---|---|---|---|---|---|---|
| embeddings:conv2d | proposed | 1 | films/embeddings.js | 59-63 | valid 2D cross-correlation of a numeric grid (rows x cols) with a k x k kernel -> (rows-k+1) x (cols-k+1) grid | generic |
| embeddings:gridArgMax | proposed | 1 | films/embeddings.js | 65-69 | largest value of a numeric grid with its first [row, col] in reading order -> { v, r, c } | generic |
| embeddings:valueGrid | flagged | 1 | films/embeddings.js | 142-157 | draw a rows x cols numeric grid as square tinted cells (tone from value) at (x, y) with pitch s; returns box + cell(r, c) | domain words: cells, pitch, cell |
