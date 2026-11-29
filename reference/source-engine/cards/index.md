# inkpress catalog index
cli: `ink catalog --intent "<q>" [--compact]` | `--list <parts|tiles|cuts|fx|forms|patterns|lessons|details|comps|cues|all>` | `--inspect <target>` | `--scaffold <slot|film> --name <id>` | `--budget-check <file>`
patterns (7): break-it, build-up, compare-two, follow-one, one-driver, worked-calc, tour
forms:
- blocks: ops(sequence/transform) in(steps/parts)
- dist [dots|hist|curve]: ops(distribute/compare) in(groups/points)
- equation [terms]: ops(calc/part-whole) in(expr)
- flow [row|snake|cycle]: ops(sequence/transform) in(steps)
- matrix [grid|multiply|heat]: ops(transform/calc/lookup) in(matrix)
- plot [scatter|line|bar|projections]: ops(relate/compare/distribute/sequence) in(points/series/groups)
- scale [line]: ops(compare/lookup/distribute) in(points/groups)
- table [typed|lookup|calc]: ops(lookup/calc/compare) in(table)
- tree [topdown|dendrogram]: ops(hierarchy/sequence) in(tree)
- vectors [plane|add|project|transform]: ops(transform/relate/compare) in(vectors/matrix)
- whole [bar|grid]: ops(part-whole/compare) in(parts)
tiles (11): core[table, tally, curve, vessel, graph, doc, line] bio[helix, strand, chain, cell]
parts (18): medallion, lamp, photon, atom, dial, gauge, cuvette, wheel, ladder, rubberBand, spring, seesaw, balance, fence, gate, jar, tokenCards, peopleGrid
stickers (4): crow_negative, fox_anchor, fox_positive, owl_negative
details (23): attention, cell, chain, decoder, encoder, field, grid, helix, image, layer, map, mask, mito, net, overlay, receptor, ribosome, strand, synapse, tokens, transcribeBubble, unet, vector
comps (10): attentionGeometry, attentionMap, attentionScores, basisWarp, bayesPopulation, convWindow, phasePortrait, rocLinked, tissueSpecimen, toggleSwitch — `Ink.comp.render(S, id, box, { size, state, focus })`, `--inspect comp:<id>`
special: `slot` (rung 3 custom draw inside box), `tour` (overview + 1..4 stops <= 90s)
film cuts (v8): wide, dive, rise, hero, dock, meet, close, pull, focus, stage
film ops (lmath): matvec, add, sub, mul, div, map, sum, dot, pick
