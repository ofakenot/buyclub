# Separa cada foto New Life (bandeja com ampolas à esquerda + caixa à direita)
# em duas camadas para a animação 3D do card do produto.
# Uso: python3 scripts/separar-caixa-3d.py   (gera images/newlife/3d/<nome>-bandeja.webp e -caixa.webp)
import glob, json, os
import numpy as np
from PIL import Image

out = 'images/newlife/3d'
os.makedirs(out, exist_ok=True)
splits = {}
for f in sorted(glob.glob('images/newlife/*.png')):
    name = os.path.splitext(os.path.basename(f))[0]
    if name.startswith('logo'):
        continue
    im = Image.open(f).convert('RGBA')
    w, h = im.size
    a = np.array(im)[:, :, 3]
    cols = (a > 20).sum(0)
    lo, hi = int(w * .40), int(w * .52)
    seam = lo + int(np.argmin(cols[lo:hi]))
    im.crop((0, 0, seam, h)).save(f'{out}/{name}-bandeja.webp', 'WEBP', quality=90, method=6)
    im.crop((seam, 0, w, h)).save(f'{out}/{name}-caixa.webp', 'WEBP', quality=90, method=6)
    splits[name] = round(seam / w * 100, 2)
print(json.dumps(splits))
