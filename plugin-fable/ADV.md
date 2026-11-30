# adv: drawing real things

Read this only when the user asks for `adv`. Everything in `AUTHOR.md` still holds. The motion habits (one move a
scene is for, one cause in a beat, a hold and a trace, one look on a strip) are in `AUTHOR.md` and belong to every
film: `adv` adds nothing to them.

`adv` is for one thing: **a subject that plain shapes cannot draw.** A tree. Water that flows. An animal, a person,
a crowd. A cell, a slice of tissue. A tool, a room, a street. As a box with a label such a thing falls flat: the
viewer does not recognise it and does not care. Drawn as itself, large, it is what the viewer connects with and
remembers. That is where the extra effort of `adv` goes, and nowhere else.

## The boundary: decide it scene by scene

Ask of each scene: **would the viewer know this thing from its outline alone?**

| The scene is about | Draw it |
|---|---|
| a plot, a curve, axes, a diagram, an equation, a count, abstract data | as `AUTHOR.md` draws it. `adv` changes nothing here: thin lines, flat marks, clean paper |
| a real or living thing with a shape of its own (a tree, a river, a dog, a queue of people, tissue, a machine) | as a figure (below): the thing itself, large, lit, on clean paper |

Most films are a mix. The concrete case that opens a film is often a real thing (a hiker in fog, a bus queue): it
gets a figure, and the viewer cares. The scenes that measure and explain are plots: they stay plain. If no scene is
about a real thing, draw no figure. Do not invent scenery to have one.

**Never dress up a plot.** No filled ground under a curve. No halftone, grain or tone as a backdrop. No texture,
glow or depth on a diagram. A test film that was told only to "go all out" on a curve topic filled the valley under
its curve as one giant violet hillside. On video the grain of so large a plate reads as glitter, the film looked
off, and its file was more than twice the size of the plain films. The plain plot of the same topic was the
best-liked look of the four.

## Figures

| Style | Right for | In the kit |
|---|---|---|
| **Poster**: cut-paper silhouettes, flat plates, the two inks | an object, a plant, an animal, a profile, a counted row of them | today: `L.path` with `fill` (smooth outline), `L.poly` (straight cuts), `L.disc`, `Fable.geo.move`, `turn`, `scale`, `tween` |
| **People**: cut paper in light, figures in depth rows | people in a place: a queue, a street, a room | not yet |
| **Canvas Grain**: a picture printed as two ink plates | a subject that is itself an image: stained tissue, a micrograph, a texture | not yet |

Where the kit says "not yet", draw the subject as a Poster silhouette and name the wanted style in the report. Do
not hand-build shading, a canvas or a figure rig in the film file: the checks cannot see inside it.

How a figure is used:
- **It is the subject of its scene.** Half the frame or more, lit, on clean paper. Never a decoration beside a plot,
  never a background.
- **One style in a scene.** One hero figure, or a counted row of the same figure.
- **It holds still unless its motion is the idea** (water flows because the clause is about flow). Give every shape
  a fixed `seed`.
- **Names and numbers sit clear of it**, as on any picture. Nothing is put behind text.
- **Richness in time, not in space.** Cut to the figure, then cut to the diagram that explains it. A return shows
  the same picture in the same state: `show` and `set` it back as it was left.

## Do not

| Do not | Do |
|---|---|
| Put grain, tone or a fill on a plot to make it look rich | Leave the plot plain; spend the effort on the one move |
| Draw a real thing as a labelled box when its shape is the point | Cut its silhouette and let it fill the frame |
| Put more objects on the page | Add shots: cut away to the detail, then come back |
| Stack a figure, a plot and a formula in one scene | One subject in a scene |
| Fight a fault the checks cannot see, round after round | Look once on a strip; a fault inside a kit-drawn piece: report it |

## The finish line

Every figure is a real thing the viewer knows by its outline. Every plot is plain. No check fails. Stop.
