"""Gera o CSS da animação da caixa TG (a tampa abre, as 4 ampolas entram, a tampa fecha;
depois as ampolas saem) e grava no index.html entre os marcadores
/* TG3D:INICIO */ e /* TG3D:FIM */.

As camadas (imagens) vêm de scripts/separar-caixa-tg.py. Coordenadas na foto 1600x1600.
Tudo é 2D (matrix/translate/scale), que o Safari do iPhone anima sem problema.
Rodar da raiz do repositório:  python3 scripts/gerar-animacao-tg.py
"""
import math

X0, Y0, W, H = 420, 250, 840, 1040          # palco (igual ao separar-caixa-tg.py)
L, B, R, F = (512, 435), (820, 370), (1125, 490), (735, 575)
ALTURA = 460                                  # aresta vertical da caixa (px na foto)
CENTROS = [544.5, 740.5, 936.5, 1132.5]
TOPO_AMP = 896
ESCALA_DENTRO = 0.62
SUBIDA = 210                                  # quanto a ampola fica acima do lugar dela antes de descer
T = 16.0                                      # duração do ciclo (s)
ABRE = 115                                    # ângulo da tampa aberta (graus)

u = (B[0] - L[0], B[1] - L[1])
v = (F[0] - L[0], F[1] - L[1])
w = (0, -ALTURA)
cross = lambda p, q: p[0] * q[1] - p[1] * q[0]
# ângulo em que a tampa fica de perfil (a partir dele vemos o lado de dentro)
TC = math.degrees(math.atan2(cross(u, v), -cross(u, w)))

def pct(x, y):
    return (x - X0) / W * 100, (y - Y0) / H * 100

def fmt(n):
    s = f'{n:.3f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s

def matriz(theta):
    t = math.radians(theta)
    v2 = (math.cos(t) * v[0] + math.sin(t) * w[0], math.cos(t) * v[1] + math.sin(t) * w[1])
    # M = [u v2] [u v]^-1
    det = u[0] * v[1] - u[1] * v[0]
    inv = ((v[1] / det, -v[0] / det), (-u[1] / det, u[0] / det))
    a = u[0] * inv[0][0] + v2[0] * inv[1][0]
    c = u[0] * inv[0][1] + v2[0] * inv[1][1]
    b = u[1] * inv[0][0] + v2[1] * inv[1][0]
    d = u[1] * inv[0][1] + v2[1] * inv[1][1]
    return f'matrix({fmt(a)}, {fmt(b)}, {fmt(c)}, {fmt(d)}, 0, 0)'

def suave(x):
    return x * x * (3 - 2 * x)

# --- linha do tempo (segundos) ---
TAMPA = [(1.0, 2.4, 0, ABRE), (6.0, 7.3, ABRE, 0), (8.6, 10.0, 0, ABRE), (13.5, 14.8, ABRE, 0)]
ENTRA = [3.9, 3.4, 2.9, 2.4]      # início da entrada de cada ampola (1, 2, 3, 4): a 4 entra primeiro
SAI = [10.0, 10.5, 11.0, 11.5]    # a 1 (da frente) sai primeiro
SOBE, DESCE = 1.0, 0.8

def theta_em(t):
    th = 0
    for a, b, t0, t1 in TAMPA:
        if t >= b:
            th = t1
        elif t >= a:
            return t0 + (t1 - t0) * suave((t - a) / (b - a))
    return th

def p(t):
    return fmt(t / T * 100) + '%'

def keyframes_tampa(nome, faixa):
    tempos = sorted({0.0, T} | {round(a + (b - a) * k / 14, 4) for a, b, _, _ in TAMPA for k in range(15)})
    linhas = []
    for t in tempos:
        th = theta_em(t)
        lado_fora = th < TC
        if faixa == 'fora':
            m, op = matriz(min(th, TC - 0.5)), 1 if lado_fora else 0
        else:
            m, op = matriz(max(th, TC + 0.5)), 0 if lado_fora else 1
        linhas.append(f'      {p(t)} {{ transform: {m}; opacity: {op}; }}')
    return f'    @keyframes {nome} {{\n' + '\n'.join(linhas) + '\n    }'

EASE = 'animation-timing-function: cubic-bezier(.45,0,.25,1);'
LIN = 'animation-timing-function: linear;'

def keyframes_ampola(i):
    c = CENTROS[i]
    s = 0.2 + 0.2 * i
    dest = (L[0] + s * u[0] + 0.5 * v[0], L[1] + s * u[1] + 0.5 * v[1])    # topo da ampola dentro da caixa
    def tr(x, y, k):
        dx, dy = (x - c) / W * 100, (y - TOPO_AMP) / H * 100
        return f'translate({fmt(dx)}%, {fmt(dy)}%) scale({fmt(k)})'
    fora = tr(c, TOPO_AMP, 1)
    alto = tr(dest[0], dest[1] - SUBIDA, ESCALA_DENTRO)
    dentro = tr(dest[0], dest[1], ESCALA_DENTRO)
    e, s_ = ENTRA[i], SAI[i]
    q = 0.02   # troca de camada (z-index) instantânea
    passos = [
        (0, fora, 5, LIN), (e, fora, 5, EASE), (e + SOBE, alto, 5, LIN), (e + SOBE + q, alto, 2, EASE),
        (e + SOBE + DESCE, dentro, 2, LIN), (s_, dentro, 2, EASE), (s_ + DESCE, alto, 2, LIN),
        (s_ + DESCE + q, alto, 5, EASE), (s_ + DESCE + SOBE, fora, 5, LIN), (T, fora, 5, LIN),
    ]
    linhas = [f'      {p(t)} {{ transform: {tf}; z-index: {z}; {fn} }}' for t, tf, z, fn in passos]
    return f'    @keyframes tg3dAmp{i + 1} {{\n' + '\n'.join(linhas) + '\n    }'

def poly(*pts):
    return 'polygon(' + ', '.join(f'{fmt(x)}% {fmt(y)}%' for x, y in (pct(*q) for q in pts)) + ')'

def origem(x, y):
    a, b = pct(x, y)
    return f'{fmt(a)}% {fmt(b)}%'

def css():
    topo = poly(L, B, R, F)
    sombra_l, sombra_t = pct(500, 1215)
    out = [
        '    /* TG3D:INICIO (gerado por scripts/gerar-animacao-tg.py, não editar à mão) */',
        '    .has-tg3d { background: radial-gradient(120% 90% at 50% 20%, #ffffff 0%, #f6f7f9 70%, #eef0f3 100%); }',
        '    .tg3d { position: absolute; left: 22%; top: 29%; width: 56%; pointer-events: none; }',
        f'    .tg3d::before {{ content: ""; display: block; padding-top: {fmt(H / W * 100)}%; }}',
        '    .tg3d > * { position: absolute; top: 0; left: 0; width: 100%; height: 100%; animation-duration: 16s; animation-iteration-count: infinite; animation-fill-mode: both; }',
        '    .tg3d img { display: block; -webkit-user-drag: none; user-select: none; }',
        f'    .tg3d-sombra {{ top: 70%; left: {fmt(sombra_l)}%; width: 84%; height: 28%; border-radius: 50%; background: radial-gradient(closest-side, rgba(15,23,42,.16), rgba(15,23,42,0)); }}',
        f'    .tg3d-dentro {{ z-index: 1; clip-path: {topo}; -webkit-clip-path: {topo}; background: linear-gradient(160deg, #b9b2a5 0%, #e8e3d9 45%, #f6f3ec 70%, #d4cec3 100%); }}',
        f'    .tg3d-fundo {{ z-index: 0; clip-path: {topo}; -webkit-clip-path: {topo}; background: linear-gradient(160deg, #f3f0ea 0%, #dcd7cd 100%); transform-origin: {origem(*L)}; animation-name: tg3dFundo; animation-timing-function: linear; }}',
        f'    .tg3d-tampa {{ z-index: 4; transform-origin: {origem(*L)}; animation-name: tg3dTampa; animation-timing-function: linear; }}',
        '    .tg3d-corpo { z-index: 3; }',
    ]
    for i, c in enumerate(CENTROS):
        out.append(f'    .tg3d-amp{i + 1} {{ z-index: 5; transform-origin: {origem(c, TOPO_AMP)}; animation-name: tg3dAmp{i + 1}; }}')
    out.append(keyframes_tampa('tg3dTampa', 'fora'))
    out.append(keyframes_tampa('tg3dFundo', 'dentro'))
    for i in range(4):
        out.append(keyframes_ampola(i))
    out.append('    /* TG3D:FIM */')
    return '\n'.join(out)

if __name__ == '__main__':
    p_ = 'index.html'
    s = open(p_, newline='').read().replace('\r\n', '\n')
    novo = css()
    if '/* TG3D:INICIO' in s:
        a = s.index('    /* TG3D:INICIO'); b = s.index('/* TG3D:FIM */') + len('/* TG3D:FIM */')
        s = s[:a] + novo + s[b:]
    else:
        k = s.index('</style>')
        s = s[:k] + novo + '\n' + s[k:]
    open(p_, 'w', newline='').write(s.replace('\n', '\r\n'))
    print('ok, perfil da tampa em', round(TC, 1), 'graus')
