#!/usr/bin/env python3
"""Contact sheet: python3 tools/sheet.py out.png <columns> img1 img2 ...   (each tile downscaled to 960 px wide)"""
import sys
from PIL import Image
out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
tw = int(960 if cols <= 2 else 1920 / cols)
ims = [Image.open(f).convert('RGB') for f in files]
th = int(tw * 1080 / 1920)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * tw + (cols + 1) * 8, rows * th + (rows + 1) * 8), (24, 20, 30))
for i, im in enumerate(ims):
    sheet.paste(im.resize((tw, th), Image.LANCZOS), (8 + (i % cols) * (tw + 8), 8 + (i // cols) * (th + 8)))
sheet.save(out)
print(out, sheet.size)
