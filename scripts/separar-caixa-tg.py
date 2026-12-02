"""Separa a foto images/tg.png em camadas para a animação da caixa TG
(a caixa abre e as 4 ampolas entram). Gera images/tg/3d/*.webp.

Coordenadas abaixo estão na foto reduzida para 1600x1600.
Rodar da raiz do repositório:  python3 scripts/separar-caixa-tg.py
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = 'images/tg.png'
OUT = 'images/tg/3d'
N = 1600
# palco (recorte usado no site) e escala de saída
X0, Y0, W, H = 420, 250, 840, 1040
ESC = 0.7

# cantos da caixa
L, B, R, F = (512, 435), (820, 370), (1125, 490), (735, 575)      # tampa (face de cima)
LB, FB, RB = (522, 885), (735, 1045), (1110, 945)                  # base
CENTROS = [544.5, 740.5, 936.5, 1132.5]
TOPO_AMP, BASE_AMP = 896, 1248
VIDRO = (990, 1078)    # faixa do vidro (pescoço/ombro) que mostra a caixa atrás


def poly_mask(pts, ss=4):
    m = Image.new('L', (N * ss, N * ss), 0)
    ImageDraw.Draw(m).polygon([(x * ss, y * ss) for x, y in pts], fill=255)
    return np.asarray(m.resize((N, N), Image.LANCZOS)).astype(float) / 255


def salvar(rgb, alpha, nome):
    a = np.dstack([rgb.clip(0, 255), (alpha * 255).clip(0, 255)]).astype(np.uint8)
    im = Image.fromarray(a, 'RGBA').crop((X0, Y0, X0 + W, Y0 + H))
    im = im.resize((round(W * ESC), round(H * ESC)), Image.LANCZOS)
    im.save(os.path.join(OUT, nome), 'WEBP', quality=86, method=6)


def main():
    os.makedirs(OUT, exist_ok=True)
    img = Image.open(SRC).convert('RGB').resize((N, N), Image.LANCZOS)
    a = np.asarray(img).astype(float)

    # ---------- ampolas ----------
    c4 = int(round(CENTROS[3]))
    hw = np.zeros(N)
    for y in range(TOPO_AMP, BASE_AMP + 1):
        seg = np.abs(255 - a[y, c4:c4 + 130]).sum(1) > 14
        xs = np.where(seg)[0]
        hw[y] = xs.max() + 0.5 if len(xs) else 0
    hw = np.convolve(hw, np.ones(3) / 3, mode='same')
    yy, xx = np.mgrid[0:N, 0:N]
    uniao = np.zeros((N, N))
    for i, c in enumerate(CENTROS):
        dx = xx - c
        alpha = np.clip(hw[yy] - np.abs(dx) + 0.5, 0, 1)
        alpha[(yy < TOPO_AMP) | (yy > BASE_AMP)] = 0
        # topo da tampa: só o laranja (tira pedacinhos da caixa que ficam ao lado)
        topo = (yy >= TOPO_AMP) & (yy < 914)
        laranja = (a[:, :, 0] > 170) & (a[:, :, 2] < a[:, :, 0] - 50)
        alpha[topo & ~laranja] = 0
        uniao = np.maximum(uniao, alpha)
        rgb = a.copy()
        # vidro: usa a metade direita da ampola 4 (fundo branco), espelhada
        y0, y1 = VIDRO
        for y in range(y0, y1):
            for x in range(int(c - 90), int(c + 91)):
                d = int(round(abs(x - c)))
                rgb[y, x] = a[y, min(c4 + d, N - 1)]
        salvar(rgb, alpha, f'tg-ampola-{i + 1}.webp')

    # ---------- corpo da caixa (faces da esquerda e da frente) ----------
    esq = poly_mask([L, F, FB, LB])
    fre = poly_mask([F, R, RB, FB])
    rgb = a.copy()

    cobre = uniao.copy()          # área das ampolas, um pouco alargada
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            cobre = np.maximum(cobre, np.roll(np.roll(uniao, dy, 0), dx, 1))

    def preencher(mask, regiao, filtro, y0, y1, por_coluna=False):
        """Refaz a parte de baixo de uma face (coberta pelas ampolas na foto) com a cor
        limpa da própria face, coluna a coluna, suavizada. regiao(x, y) diz o que refazer."""
        xs = [x for x in range(N) if mask[:, x].max() >= 0.5]
        todas = a[y0:y1, xs[0]:xs[-1] + 1].reshape(-1, 3)
        geral = np.median(todas[filtro(todas)], axis=0)
        cols = []
        for x in xs:
            band = a[y0:y1, x]
            ok = band[filtro(band)]
            if por_coluna:
                # papel branco: pega a cor logo acima da área refeita, na mesma coluna
                ys = [y for y in range(700, 1000) if mask[y, x] > 0.5 and regiao(x, y) <= 0]
                band = a[ys[-26:-6], x] if len(ys) > 30 else a[0:0, x]
                ok = band[filtro(band)] if len(band) else band
                cols.append(np.median(ok, axis=0) if len(ok) >= 4 else geral)
            else:
                cols.append(geral)
        cols = np.array(cols)
        k = 12
        sm = np.array([cols[max(0, j - k):j + k + 1].mean(0) for j in range(len(xs))])
        for j, x in enumerate(xs):
            ys = np.where(mask[:, x] > 0)[0]
            ytop, ybot = ys.min(), ys.max()
            for y in range(ytop, ybot + 1):
                t = max(regiao(x, y), cobre[y, x])
                if t <= 0:
                    continue
                f = 1 - 0.06 * max(0, y - 850) / max(1, ybot - 850)
                rgb[y, x] = sm[j] * f * t + a[y, x] * (1 - t)

    def abaixo(y_linha, x, y, borda=3):
        return float(np.clip((y - y_linha) / borda, 0, 1))

    branco = lambda b: (b.sum(1) > 640) & (b[:, 2] > 200)
    dourado = lambda b: (b[:, 2] < b[:, 1] - 35) & (b[:, 0] > 110) & (b[:, 0] - b[:, 1] < 45)
    # frente: tudo abaixo de "Tirzepatida" vira faixa dourada lisa
    preencher(fre, lambda x, y: abaixo(873 - 0.267 * (x - 837), x, y), dourado, 800, 830)
    # lado: abaixo do código de barras e o selo/logo INDUFAR viram papel branco
    def lado(x, y):
        return abaixo(836 + 0.62 * (x - 577), x, y)
    preencher(esq, lado, branco, 700, 760, por_coluna=True)
    salvar(rgb, np.maximum(esq, fre), 'tg-caixa.webp')

    # ---------- tampa ----------
    salvar(a, poly_mask([L, B, R, F]), 'tg-tampa.webp')

    # foto inteira recortada no palco (para conferir alinhamento)
    print('ok', OUT)


if __name__ == '__main__':
    main()
