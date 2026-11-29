import subprocess, sys
# usage: sheet.py out.png cols img...
out, cols, imgs = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
w, h = (640, 360) if cols == 3 else (960, 540)
args = []; f = ''; lay = []
for i, p in enumerate(imgs):
    args += ['-i', p]; f += f'[{i}]scale={w}:{h}[s{i}];'; lay.append(f'{(i % cols) * w}_{(i // cols) * h}')
f += ''.join(f'[s{i}]' for i in range(len(imgs))) + f'xstack=inputs={len(imgs)}:layout=' + '|'.join(lay)
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *args, '-filter_complex', f, '-frames:v', '1', '-update', '1', out], check=True)
