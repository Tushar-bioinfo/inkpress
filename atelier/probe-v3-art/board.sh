#!/usr/bin/env bash
# Build the proof PNGs and the before / after boards of the v3 art-direction redo.
# Before = atelier/probe-v3/ (read only). After = the stills of films/v3art.js, rendered first with:
#   plugin-fable/bin/fable check v3art --dir atelier/probe-v3-art
#   plugin-fable/bin/fable strip v3art --moving --dir atelier/probe-v3-art
# Run from the repo root: bash atelier/probe-v3-art/board.sh
set -euo pipefail
A=atelier/probe-v3-art; B=atelier/probe-v3; S=$A/out/v3art/stills
F=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
PAPER=0xEAE4D8; INK=0x3D2DA8

cp $S/shot-02-b3.png $A/surfaces-after.png
cp $S/shot-02-b1.png $A/surfaces-materials-after.png
cp $S/shot-02-b2.png $A/surfaces-dimmed-after.png
cp $S/shot-03-b1.png $A/table-after.png
cp $S/shot-03-b2.png $A/table-band-after.png
cp $S/shot-03-b3.png $A/table-fly-after.png
cp $S/shot-04-b1.png $A/table-chi-after.png
cp $A/out/v3art/strip-table.png $A/table-strip-after.png
cp $A/out/v3art/strip-stuff.png $A/surfaces-strip-after.png

# one labelled band: crop of an image with a caption strip on top
band() { # in  crop(w:h:x:y)  label  out
  printf '%s' "$3" > "$T/cap.txt"
  ffmpeg -loglevel error -y -i "$1" -vf "crop=$2,pad=iw:ih+70:0:70:color=$PAPER,drawtext=fontfile=$F:textfile=$T/cap.txt:fontcolor=$INK:fontsize=28:x=40:y=24" "$4"
}
T=$(mktemp -d)
band $B/surfaces-lit.png 1920:400:0:130 'BEFORE  ·  v3 probe  ·  fat random marks, confetti specks, candy stripes, bubble highlight' $T/s1.png
band $S/shot-02-b1.png   1920:400:0:120 'AFTER  ·  engraved line  ·  grain, graded stipple and cross hatch, weave, creases, contour' $T/s2.png
band $S/shot-02-b3.png   1920:560:0:520 'AFTER  ·  the same marks on organic subjects' $T/s3.png
band $S/shot-02-b2.png   1920:400:0:120 'AFTER  ·  dimmed, out of focus' $T/s4.png
ffmpeg -loglevel error -y -i $T/s1.png -i $T/s2.png -i $T/s3.png -i $T/s4.png -filter_complex vstack=inputs=4 $A/before-after-surfaces.png

band $B/table.png      960:680:80:130 'BEFORE  ·  slab header, solid keys, hatched NaN' $T/t1.png
band $S/shot-03-b1.png 960:680:80:130 'AFTER  ·  open header, rule hierarchy, wash tags' $T/t2.png
band $S/shot-03-b3.png 1920:680:0:130 'AFTER  ·  a row leaves a dashed ghost slot and lands as a washed row' $T/t3.png
band $S/shot-04-b1.png 1920:860:0:90 'AFTER  ·  contingency table  ·  stub labels, washed totals, one key cell' $T/t4.png
ffmpeg -loglevel error -y -i $T/t1.png -i $T/t2.png -filter_complex hstack=inputs=2 $T/t12.png
ffmpeg -loglevel error -y -i $T/t12.png -i $T/t3.png -i $T/t4.png -filter_complex vstack=inputs=3 $A/before-after-table.png
rm -rf "$T"
ls -1 $A/*.png
