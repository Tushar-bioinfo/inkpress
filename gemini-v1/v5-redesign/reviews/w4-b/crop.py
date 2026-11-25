# Crops each sheet PNG to its section height (sheet-heights.json from capture.mjs). Run: python3 crop.py
import json, os
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__))
for name, h in json.load(open(os.path.join(here, 'sheet-heights.json'))).items():
    p = os.path.join(here, name); im = Image.open(p)
    if im.height > h: im.crop((0, 0, im.width, h)).save(p, optimize=True)
    print(name, Image.open(p).size)
