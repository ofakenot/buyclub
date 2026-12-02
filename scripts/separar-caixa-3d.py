# Separa cada foto New Life (bandeja com ampolas à esquerda + caixa à direita)
# nas texturas do modelo 3D do card do produto:
#   images/newlife/3d/<nome>-frente.webp   frente da caixa
#   images/newlife/3d/<nome>-lado.webp     faixa holográfica (usada nas laterais da caixa)
#   images/newlife/3d/<nome>-bandeja.webp  bandeja com as duas ampolas (fundo transparente)
# Uso: python3 scripts/separar-caixa-3d.py
import glob, os
import numpy as np
from PIL import Image

out = 'images/newlife/3d'
os.makedirs(out, exist_ok=True)
for old in glob.glob(f'{out}/*-caixa.webp'):
    os.remove(old)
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
    tray, box = im.crop((0, 0, seam, h)), im.crop((seam, 0, w, h))
    ab = np.array(box)[:, :, 3] > 40
    ys = np.where(ab.sum(1) > 400)[0]
    top, bottom = int(ys.min()) + 22, int(ys.max()) - 4
    front = box.crop((12, top, 656, bottom)).convert('RGB')
    front.save(f'{out}/{name}-frente.webp', 'WEBP', quality=90, method=6)
    box.crop((604, top, 648, bottom)).convert('RGB').save(f'{out}/{name}-lado.webp', 'WEBP', quality=88, method=6)
    at = np.array(tray)[:, :, 3] > 40
    tx = np.where(at.sum(0) > 200)[0]; ty = np.where(at.sum(1) > 200)[0]
    tray.crop((int(tx.min()) - 2, int(ty.min()) - 2, int(tx.max()) + 3, int(ty.max()) + 3)).save(f'{out}/{name}-bandeja.webp', 'WEBP', quality=90, method=6)
    print(name, front.size)
