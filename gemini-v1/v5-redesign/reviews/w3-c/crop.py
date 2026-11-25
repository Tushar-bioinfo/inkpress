import json, sys
from PIL import Image
R2 = '--r2' in sys.argv; S2 = '--s2' in sys.argv
g = json.load(open('stage2-gates.json' if S2 else 'gates-r2.json' if R2 else 'gates.json'))
names = {'s2a': 'w3c-s2-buildup-followone-comparetwo.png', 's2b': 'w3c-s2-onedriver-breakit-workedcalc.png', 's2c': 'w3c-s2-tour.png'} if S2 else {'r2f': 'w3c-r2-follow-one-B-soft-glow.png', 'r2g': 'w3c-r2-tour-driver-break.png'} if R2 else {'g1': 'w3c-g1-compare-two.png', 'g2': 'w3c-g2-follow-one.png', 'g3': 'w3c-g3-buildup-calc-driver-break-tour.png'}
for k, f in names.items():
    im = Image.open(f); h = min(im.size[1], int(g['heights'][k])); im.crop((0, 0, im.size[0], h)).save(f); print(f, im.size[0], h)
