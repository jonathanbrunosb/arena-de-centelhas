import sys, json, glob, numpy as np
from PIL import Image
d = sys.argv[1]; m = json.load(open(f'{d}/marks.json'))
res = []
for i in range(m['game'], m.get('result', m['end']), 3):
    im = Image.open(f'{d}/f{i:05d}.jpg').reduce(8)  # 135x240
    a = np.asarray(im).astype(int)[20:170]
    r,g,b = a[...,0],a[...,1],a[...,2]
    beam = ((r>230)&(g>120)&(g<220)&(b<90)).sum()
    res.append((i, int(beam)))
res.sort(key=lambda x:-x[1])
print(d, 'top', res[:12])
