# Self-check crops (not part of the deliverable): overview + per-row halves of a sheet.
import sys
from PIL import Image
src, tag = sys.argv[1], sys.argv[2]
out = '/tmp/claude-1001/w5crops/'
im = Image.open(src)
W, H = im.size
im.resize((W // 4, H // 4)).save(out + tag + '-overview.png')
y0 = 22 + 308
r = 0
while y0 + 745 <= H:
    row = im.crop((32, y0, W - 32, y0 + 745))
    row.crop((0, 0, 2424, 745)).save(out + f'{tag}-r{r}-L.png')
    row.crop((2448, 0, 4872, 745)).save(out + f'{tag}-r{r}-R.png')
    y0 += 745; r += 1
im.crop((0, 0, W, 330)).resize((W // 2, 165)).save(out + tag + '-hdr.png')
print(W, H, r)
