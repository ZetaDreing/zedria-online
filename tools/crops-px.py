"""Cultivos de la granja en pixel art (plantas en 4 etapas y frutos cosechados).

Se carga al final de tools/hotel-art.py (usa su `save`). Todo se dibuja con
figuras simples (bolas con volumen, hojas en punta, líneas) sobre una
cuadrícula de pixeles, con luz arriba a la izquierda, rampa de color con
cambio de matiz y contorno oscuro, al estilo de los íconos de especias.

Salidas:
  crop_<id>_<1-4>.png   la planta en el campo (1-3 creciendo, 4 lista)
  pr_<id>.png           el fruto cosechado (16×16)
  tools/club-emoji/<código>.png  el mismo fruto como ícono de la interfaz:
      cada cultivo usa un carácter propio (CROP_GLYPH, área privada U+E100…)
      que la fuente del club dibuja con este fruto.
"""

import math
import os
import random

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
INK = (44, 26, 24, 255)


def _c(h):
    h = h.lstrip("#")
    return tuple(int(h[k : k + 2], 16) for k in (0, 2, 4))


def _mx(a, b, t):
    return tuple(int(a[k] + (b[k] - a[k]) * t) for k in range(3)) + (255,)


def ramp(col, cool=(30, 26, 80), warm=(255, 246, 200)):
    """6 tonos: contorno, sombra, media sombra, color, luz, brillo"""
    c = _c(col)
    return [_mx(c, (26, 14, 22), 0.78), _mx(c, cool, 0.42), _mx(c, cool, 0.18), c + (255,), _mx(c, warm, 0.36), _mx(c, (255, 255, 240), 0.72)]


class Px:
    """Lienzo de pixeles con capas: lo último que se pinta queda encima"""

    def __init__(s, W, H):
        s.W, s.H = W, H
        s.p = {}

    def put(s, x, y, c):
        x, y = int(x), int(y)
        if 0 <= x < s.W and 0 <= y < s.H:
            s.p[(x, y)] = c

    def ball(s, cx, cy, rx, ry, R, spec=True, flat_top=False):
        """Bola con volumen (luz arriba a la izquierda) en 4 tonos y un brillo"""
        rx, ry = max(rx, 0.6), max(ry, 0.6)
        for y in range(int(cy - ry - 1), int(cy + ry + 2)):
            for x in range(int(cx - rx - 1), int(cx + rx + 2)):
                dx, dy = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
                d = dx * dx + dy * dy
                if d > 1:
                    continue
                nz = math.sqrt(max(0, 1 - d))
                lit = -0.55 * dx - 0.65 * dy + 0.5 * nz
                t = 4 if lit > 0.75 else 3 if lit > 0.25 else 2 if lit > -0.25 else 1
                s.put(x, y, R[t])
        if spec and rx >= 1.5:
            s.put(cx - rx * 0.45, cy - ry * 0.5, R[5])
            if rx >= 3.5:
                s.put(cx - rx * 0.45 + 1, cy - ry * 0.5, R[5])
                s.put(cx - rx * 0.45, cy - ry * 0.5 + 1, R[4])

    def leaf(s, x0, y0, ang, ln, wd, R, rib=True, curl=0.0):
        """Hoja en punta: sale de (x0, y0) hacia `ang` (radianes, 0 = derecha,
        −π/2 = arriba). Lado de la luz claro, el otro oscuro, nervadura"""
        ux, uy = math.cos(ang), math.sin(ang)
        vx, vy = -uy, ux
        n = int(ln * 2.4) + 2
        for i in range(n + 1):
            u = i / n
            bend = curl * u * u * ln
            half = wd * (math.sin(math.pi * min(1, u * 1.08)) ** 0.75)
            steps = max(1, int(half * 2.4))
            for j in range(-steps, steps + 1):
                v = j / steps * half if steps else 0
                x = x0 + ux * u * ln + vx * (v + bend)
                y = y0 + uy * u * ln + vy * (v + bend)
                lit_side = (vx * -0.55 + vy * -0.65) * (1 if v >= 0 else -1) > 0
                t = 4 if lit_side else 2
                if abs(v) < 0.55 and rib and u > 0.08:
                    t = 3 if lit_side else 3
                s.put(round(x - 0.5), round(y - 0.5), R[t])

    def line(s, pts, c):
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = int(max(abs(bx - ax), abs(by - ay))) + 1
            for k in range(n + 1):
                s.put(round(ax + (bx - ax) * k / n - 0.5), round(ay + (by - ay) * k / n - 0.5), c)

    def outline(s, col=INK):
        add = {}
        for (x, y) in s.p:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy)
                if q not in s.p and 0 <= q[0] < s.W and 0 <= q[1] < s.H:
                    add[q] = col
        s.p.update(add)

    def clip_below(s, y):
        s.p = {k: v for k, v in s.p.items() if k[1] < y}

    def image(s):
        im = Image.new("RGBA", (s.W, s.H), (0, 0, 0, 0))
        px = im.load()
        for (x, y), c in s.p.items():
            px[x, y] = c
        return im

    def paste(s, other, ox, oy):
        for (x, y), c in other.p.items():
            s.put(x + ox, y + oy, c)


G = ramp("#5aa84f")
G2 = ramp("#4a9440")
GL = ramp("#7cc25a")
STEM = ramp("#6a8a3a")
WOOD = ramp("#a0794a")


# ═════════ frutos (se dibujan centrados en cx, cy; k = escala) ═════════


def leaves_top(P, cx, cy, k, R=GL, n=3, ln=5, wd=1.6, spread=0.9):
    for j in range(n):
        a = -math.pi / 2 + (j - (n - 1) / 2) * spread
        P.leaf(cx, cy, a, ln * k, wd * k, R)


def pr_rabano(P, cx, cy, k=1):
    cy += 1 * k
    leaves_top(P, cx, cy - 3 * k, k, GL, 3, 4.2, 1.7)
    P.line([(cx, cy + 4 * k), (cx + 1, cy + 7 * k)], _mx(_c("#f4eee0"), (0, 0, 0), 0.1))
    P.ball(cx, cy + 1 * k, 4.2 * k, 4 * k, ramp("#d6455a"))
    P.put(cx - 1, cy + 4 * k, _c("#f4eee0") + (255,))


def pr_lechuga(P, cx, cy, k=1):
    P.ball(cx, cy + 1 * k, 6.5 * k, 5.5 * k, ramp("#5aa84f"))
    for j, (ox, oy) in enumerate(((-3, -1), (3, -1), (0, -3))):
        P.ball(cx + ox * k, cy + oy * k, 3.6 * k, 3.4 * k, ramp("#8ccf62"), spec=j == 2)
    P.line([(cx, cy - 2 * k), (cx, cy + 4 * k)], ramp("#b8e690")[3])


def pr_papa(P, cx, cy, k=1):
    P.ball(cx, cy + 1 * k, 6 * k, 4.4 * k, ramp("#c9a06b"))
    for (ox, oy) in ((-2, 0), (2, 2), (1, -2)):
        P.put(cx + ox * k, cy + oy * k, ramp("#c9a06b")[1])


def pr_fresa(P, cx, cy, k=1):
    R = ramp("#e0354a")
    for y in range(int(cy - 3 * k), int(cy + 6 * k)):
        f = (y - (cy - 3 * k)) / (9 * k)
        half = 5.2 * k * (1 - f ** 1.6) if f > 0.15 else 5.2 * k * (0.75 + f)
        for x in range(int(cx - half), int(cx + half) + 1):
            dx = (x + 0.5 - cx) / max(1, half)
            t = 4 if dx < -0.35 and f < 0.55 else 3 if dx < 0.3 else 2
            if f > 0.75:
                t = min(t, 2)
            P.put(x, y, R[t])
    for (ox, oy) in ((-2, 0), (1, 1), (-1, 3), (2, -1), (0, 5)):
        P.put(cx + ox * k, cy + oy * k, _c("#f6d365") + (255,))
    for a in (-2.6, -1.57, -0.5):
        P.leaf(cx, cy - 3 * k, a, 3.4 * k, 1.1 * k, G, rib=False)


def pr_coliflor(P, cx, cy, k=1):
    for a in (-2.8, -0.35, 0.6, 2.5):
        P.leaf(cx, cy + 2 * k, a, 6.5 * k, 2 * k, G)
    W = ramp("#f2ecd8", warm=(255, 250, 230))
    for (ox, oy, r) in ((-3, 0, 3), (3, 0, 3), (0, -2, 3.4), (-1.5, 2, 3), (1.8, 2, 3)):
        P.ball(cx + ox * k, cy + oy * k, r * k, r * 0.9 * k, W, spec=False)
    P.put(cx - 1, cy - 4 * k, W[5])


def pr_chile(P, cx, cy, k=1):
    cx += 1 * k
    cy += 1 * k
    R = ramp("#d6312f")
    for i in range(0, int(12 * k)):
        u = i / (12 * k)
        x = cx - 4 * k + u * 8 * k + math.sin(u * 3) * 1.5 * k
        y = cy - 4 * k + u * 9 * k
        r = 2.8 * k * (1 - u ** 1.5) + 0.6
        P.ball(x, y, r, r, R, spec=False)
    P.put(cx - 4 * k, cy - 4 * k, R[5])
    P.line([(cx - 5 * k, cy - 6 * k), (cx - 3 * k, cy - 7 * k)], STEM[3])
    P.leaf(cx - 5 * k, cy - 5 * k, -2.2, 2.6 * k, 1 * k, G, rib=False)


def pr_tomate(P, cx, cy, k=1):
    P.ball(cx, cy + 1 * k, 6 * k, 5.2 * k, ramp("#e0453a"))
    for a in (-2.6, -1.9, -1.2, -0.5):
        P.leaf(cx, cy - 4 * k, a + 0.1, 3 * k, 0.9 * k, G, rib=False)
    P.line([(cx, cy - 4 * k), (cx + 1, cy - 6 * k)], STEM[2])


def pr_elote(P, cx, cy, k=1):
    Y = ramp("#f4c93a")
    ang = -math.pi / 4
    ux, uy = math.cos(ang), math.sin(ang)
    for i in range(int(11 * k)):
        u = i / (11 * k) - 0.5
        r = 2.9 * k * (1 - abs(u) ** 2 * 1.4)
        P.ball(cx + ux * u * 11 * k, cy - uy * -u * 11 * k, r, r, Y, spec=False)
    # granos
    for i in range(-4, 5, 2):
        for j in (-1, 1):
            P.put(cx + ux * i * k + j * 0.7 * k, cy + uy * i * k + j * 0.7 * k, Y[2])
    P.put(cx + ux * 3 * k - 1, cy + uy * 3 * k - 1, Y[5])
    P.leaf(cx - 5 * k, cy + 5 * k, -0.6, 8 * k, 2 * k, GL)
    P.leaf(cx - 5 * k, cy + 5 * k, -1.2, 7 * k, 1.6 * k, G)


def pr_girasol(P, cx, cy, k=1):
    Y = ramp("#f6c445")
    for j in range(12):
        a = j / 12 * math.tau
        P.leaf(cx, cy, a, 6.8 * k, 1.7 * k, Y, rib=False)
    B = ramp("#7a4a26")
    P.ball(cx, cy, 3.4 * k, 3.4 * k, B, spec=False)
    for (ox, oy) in ((-1, -1), (1, 0), (0, 1)):
        P.put(cx + ox * k, cy + oy * k, B[1])


def pr_sandia(P, cx, cy, k=1):
    R = ramp("#5ab84a")
    P.ball(cx, cy, 7 * k, 5.8 * k, R)
    D = ramp("#2f6a2f")
    for ox in (-4, -1, 2, 5):
        for y in range(int(cy - 5 * k), int(cy + 6 * k)):
            f = (y - cy) / (5.8 * k)
            x = cx + ox * k * math.sqrt(max(0, 1 - f * f)) + math.sin(y * 1.3) * 0.5
            if (round(x - 0.5), y) in P.p:
                P.put(x, y, D[2] if ox < 2 else D[1])
    P.put(cx - 3 * k, cy - 3 * k, R[5])


def pr_betabel(P, cx, cy, k=1):
    P.leaf(cx, cy - 3 * k, -2.0, 5 * k, 1.8 * k, ramp("#5a9a4a"))
    P.leaf(cx, cy - 3 * k, -1.1, 5.5 * k, 1.8 * k, ramp("#4f8a45"))
    P.line([(cx, cy - 3 * k), (cx - 1, cy - 6 * k)], ramp("#b8304a")[3])
    P.line([(cx + 1, cy + 4 * k), (cx + 2, cy + 7 * k)], ramp("#8a2f5a")[2])
    P.ball(cx, cy + 1 * k, 4.6 * k, 4.4 * k, ramp("#9a2f5a"))


def pr_berenjena(P, cx, cy, k=1):
    R = ramp("#6b3f9a")
    for i in range(int(11 * k)):
        u = i / (11 * k)
        r = (2.2 + 2.6 * math.sin(math.pi * min(1, u * 0.85 + 0.1))) * k
        P.ball(cx - 3 * k + u * 6 * k, cy - 3 * k + u * 7 * k, r, r, R, spec=False)
    P.put(cx - 1 * k, cy, R[5])
    P.put(cx - 1 * k + 1, cy, R[4])
    for a in (-2.4, -1.4, -0.4):
        P.leaf(cx - 3 * k, cy - 4 * k, a, 3 * k, 1.1 * k, G, rib=False)
    P.line([(cx - 4 * k, cy - 6 * k), (cx - 3 * k, cy - 4 * k)], STEM[2])


def pr_frijol(P, cx, cy, k=1):
    B = ramp("#8a4a2e")
    for (ox, oy) in ((-3.5, 2.5), (3.5, 2), (0, -3)):
        P.ball(cx + ox * k, cy + oy * k, 3.2 * k, 2.4 * k, B)
        P.put(cx + ox * k + 1, cy + oy * k + 1, _c("#efe0c8") + (255,))
        # contorno propio de cada frijol (para que no se amontonen)
        for a in range(0, 360, 12):
            P.put(cx + ox * k + math.cos(math.radians(a)) * 3.9 * k, cy + oy * k + math.sin(math.radians(a)) * 3.0 * k, INK)


def pr_cempasuchil(P, cx, cy, k=1):
    O = ramp("#f08a1c")
    for r, n, ofs in ((6.2, 10, 0), (4.6, 8, 0.3), (2.8, 6, 0.1)):
        for j in range(n):
            a = j / n * math.tau + ofs
            P.ball(cx + math.cos(a) * r * 0.62 * k, cy + math.sin(a) * r * 0.55 * k, 2.1 * k, 1.9 * k, O, spec=False)
    P.ball(cx, cy, 1.7 * k, 1.5 * k, ramp("#ffc43a"))


def pr_uva(P, cx, cy, k=1):
    U = ramp("#7a4ab0")
    rows = ((-4, -3), (0, -3), (4, -3), (-2, 0), (2, 0), (-4, 0), (4, 0), (0, 3), (-2, 3), (2, 3), (0, 6))
    for (ox, oy) in rows:
        if abs(ox) == 4 and oy == 0:
            continue
        P.ball(cx + ox * k, cy + oy * k, 2.3 * k, 2.3 * k, U)
    P.line([(cx, cy - 5 * k), (cx + 1, cy - 8 * k)], WOOD[2])
    P.leaf(cx + 1, cy - 6 * k, -0.4, 5 * k, 2 * k, G)


def pr_calabaza(P, cx, cy, k=1):
    O = ramp("#e8833a")
    for ox in (-4, 4, -2, 2, 0):
        P.ball(cx + ox * k, cy + 1 * k, 3.4 * k, 5 * k, O, spec=ox == 0)
    P.line([(cx, cy - 4 * k), (cx + 1, cy - 7 * k)], ramp("#7a5236")[3])
    P.put(cx + 2, cy - 7 * k, ramp("#7a5236")[2])


def pr_cebolla(P, cx, cy, k=1):
    R = ramp("#d9b07a")
    for y in range(int(cy - 6 * k), int(cy + 5 * k)):
        f = min(1.0, max(0.0, (y - (cy - 6 * k)) / (11 * k)))
        half = (5.6 * math.sin(math.pi * f) ** 0.7 if f < 0.62 else 5.6 * math.sin(math.pi * 0.62) ** 0.7 * (1 - (f - 0.62) / 0.38) ** 0.6) * k
        for x in range(int(cx - half), int(cx + half) + 1):
            dx = (x + 0.5 - cx) / max(1, half)
            t = 4 if dx < -0.4 else 3 if dx < 0.25 else 2
            if f > 0.85:
                t = 2
            P.put(x, y, R[t])
    P.line([(cx, cy - 6 * k), (cx + 1, cy - 8 * k)], R[1])
    for x in range(-2, 3):
        P.put(cx + x, cy + 5 * k, _c("#efe6cf") + (255,))
    P.line([(cx - 2 * k, cy - 2 * k), (cx - 1, cy + 2 * k)], R[4])


def pr_zanahoria(P, cx, cy, k=1):
    O = ramp("#f08a3c")
    for i in range(int(12 * k)):
        u = i / (12 * k)
        r = 3.2 * k * (1 - u) ** 0.9 + 0.5
        P.ball(cx - 3 * k + u * 9 * k, cy - 2 * k + u * 9 * k, r, r, O, spec=False)
    for u in (0.25, 0.5, 0.7):
        x, y = cx - 3 * k + u * 9 * k, cy - 2 * k + u * 9 * k
        P.put(x + 1, y - 1, O[1])
    P.put(cx - 4, cy - 3, O[5])
    for a in (-2.6, -2.0, -1.4):
        P.leaf(cx - 4 * k, cy - 3 * k, a, 5.5 * k, 1.3 * k, GL)


def pr_ajo(P, cx, cy, k=1):
    W = ramp("#efe6dc", cool=(120, 90, 150), warm=(255, 250, 240))
    P.ball(cx, cy + 1.5 * k, 5.6 * k, 4.6 * k, W)
    for ox in (-2, 1):
        P.line([(cx + ox * k, cy - 1 * k), (cx + ox * k + (1 if ox > 0 else -1), cy + 4 * k)], ramp("#c8b4d8")[2])
    for y in range(int(cy - 6 * k), int(cy - 2 * k)):
        f = (y - (cy - 6 * k)) / (4 * k)
        half = 0.6 + 1.8 * f * k
        for x in range(int(cx - half), int(cx + half) + 1):
            P.put(x, y, W[3] if x < cx else W[2])
    P.put(cx - 2 * k, cy, W[5])


def pr_nopal(P, cx, cy, k=1):
    N = ramp("#4f9f6a")
    P.ball(cx, cy, 5.2 * k, 6.6 * k, N)
    for (ox, oy) in ((-2, -3), (2, -1), (-1, 2), (2, 4), (-3, 0)):
        P.put(cx + ox * k, cy + oy * k, _c("#f4f1e8") + (255,))
    P.ball(cx + 3 * k, cy - 6 * k, 2 * k, 1.8 * k, ramp("#e0435a"))


def pr_estelar(P, cx, cy, k=1):
    Y = ramp("#f6d24a", warm=(255, 255, 220))
    pts = []
    for j in range(10):
        a = j / 10 * math.tau - math.pi / 2
        r = (7 if j % 2 == 0 else 3.2) * k
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    # relleno por puntos dentro del polígono
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    for y in range(int(min(ys)), int(max(ys)) + 1):
        for x in range(int(min(xs)), int(max(xs)) + 1):
            px_, py_ = x + 0.5, y + 0.5
            inside = False
            for i in range(10):
                (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % 10]
                if (y1 > py_) != (y2 > py_) and px_ < x1 + (py_ - y1) * (x2 - x1) / (y2 - y1):
                    inside = not inside
            if inside:
                dx, dy = (px_ - cx) / (7 * k), (py_ - cy) / (7 * k)
                lit = -0.6 * dx - 0.7 * dy
                P.put(x, y, Y[4] if lit > 0.25 else Y[3] if lit > -0.2 else Y[2])
    P.put(cx - 1, cy - 2 * k, Y[5])
    P.put(cx, cy - 2 * k, Y[5])


PRODUCE = {
    "rabano": pr_rabano, "lechuga": pr_lechuga, "papa": pr_papa, "fresa": pr_fresa, "coliflor": pr_coliflor,
    "chile": pr_chile, "tomate": pr_tomate, "elote": pr_elote, "girasol": pr_girasol, "sandia": pr_sandia,
    "betabel": pr_betabel, "berenjena": pr_berenjena, "frijol": pr_frijol, "cempasuchil": pr_cempasuchil,
    "uva": pr_uva, "calabaza": pr_calabaza, "cebolla": pr_cebolla, "zanahoria": pr_zanahoria, "ajo": pr_ajo,
    "nopal": pr_nopal, "estelar": pr_estelar,
}
# Mismo orden que CROPS en src/hotel/farming.ts: el carácter de cada uno
CROP_ORDER = ["rabano", "lechuga", "papa", "fresa", "coliflor", "chile", "tomate", "elote", "girasol", "sandia", "betabel", "berenjena", "frijol", "cempasuchil", "uva", "calabaza", "cebolla", "zanahoria", "ajo", "nopal", "estelar"]
CROP_GLYPH = {cid: 0xE100 + k for k, cid in enumerate(CROP_ORDER)}


def produce_px(cid, size=16, k=1.0):
    P = Px(size, size)
    PRODUCE[cid](P, size / 2, size / 2, k)
    P.outline()
    return P


# ═════════ plantas ═════════
# Lienzo de 64 × (32 + alto); la planta nace en (32, H − 16).


def _sprout(P, gx, gy, s, R=G):
    """Brotecito / planta chica genérica"""
    n = 2 + s
    for j in range(n):
        a = -math.pi / 2 + (j - (n - 1) / 2) * (0.75 if s > 1 else 1.0)
        P.leaf(gx, gy - 1, a, (4 + 3 * s), 1.4 + 0.5 * s, R)


def _mini_fruit(P, x, y, col, r=2.2):
    P.ball(x, y, r, r, ramp(col))


def _foliage(P, gx, gy, lobes, R):
    """Mata de hojas: bolitas de follaje con luz (como las copas de los árboles)"""
    for (ox, oy, r) in sorted(lobes, key=lambda L: L[1]):
        P.ball(gx + ox, gy + oy, r, r * 0.9, R, spec=False)
        # hojitas que asoman en la orilla
        P.leaf(gx + ox - r * 0.6, gy + oy - r * 0.4, -2.3, r * 0.7, r * 0.3, R, rib=False)


def plant_root(P, gx, gy, s, cid, leaf_col):
    R = ramp(leaf_col)
    thin = cid in ("cebolla", "ajo")
    n = min(5, 2 + s)
    base = gy - (5 if s == 4 else 1)
    for j in range(n):
        a = -math.pi / 2 + (j - (n - 1) / 2) * (0.3 if thin else 0.42)
        ln = (6 + 4 * min(s, 3)) * (1.25 if thin else 1)
        P.leaf(gx, base - (4 if s == 4 else 0), a, ln, (1.0 if thin else 1.8) + 0.4 * min(s, 3), R, curl=0.12 * (j - (n - 1) / 2))
    if s == 4:
        # la verdura asoma de la tierra: se ve su mitad de arriba, grande
        v = produce_px(cid, 22, 1.3)
        v.clip_below(15)
        P.paste(v, gx - 11, gy - 17)


def plant_leafy(P, gx, gy, s, cid, leaf_col):
    R = ramp(leaf_col)
    if s <= 2:
        _sprout(P, gx, gy, s + 1, R)
        return
    for a in (-2.95, -2.5, -0.64, -0.19):
        P.leaf(gx, gy - 4, a, 13, 4, R)
    if s == 3:
        P.ball(gx, gy - 8, 7, 6, ramp(leaf_col, warm=(250, 255, 200)))
    else:
        big = produce_px(cid, 30, 1.75)
        P.paste(big, gx - 15, gy - 26)


def plant_bush(P, gx, gy, s, cid, leaf_col, fruit_col):
    R = ramp(leaf_col)
    k = [0, 0.55, 0.85, 1.2, 1.2][s]
    lobes = [(-7 * k, -8 * k, 6 * k), (7 * k, -8 * k, 6 * k), (0, -14 * k, 6.5 * k), (-3 * k, -4 * k, 6 * k), (4 * k, -4 * k, 6 * k)]
    if s == 1:
        _sprout(P, gx, gy, 2, R)
        return
    _foliage(P, gx, gy, lobes, R)
    rnd = random.Random(len(cid))
    spots = [(-10, -12), (7, -14), (-2, -7), (10, -6), (-7, -3), (2, -19)]
    if s == 3:
        for (x, y) in spots[:4]:
            P.put(gx + x, gy + y, (250, 250, 240, 255))
            P.put(gx + x + 1, gy + y, (246, 210, 90, 255))
    if s == 4:
        for (x, y) in spots:
            small = produce_px(cid, 14, 0.72)
            P.paste(small, gx + x - 7, gy + y - 7)


def plant_trellis(P, gx, gy, s, cid, leaf_col, fruit_col):
    R = ramp(leaf_col)
    # estaca de madera con travesaño
    for y in range(gy - 58, gy + 1):
        P.put(gx - 1, y, WOOD[4])
        P.put(gx, y, WOOD[3])
        P.put(gx + 1, y, WOOD[2])
    for x in range(gx - 7, gx + 8):
        P.put(x, gy - 48, WOOD[3])
        P.put(x, gy - 47, WOOD[2])
    h = 10 + 13 * s
    for j, y in enumerate(range(gy - 4, gy - h, -7)):
        side = -1 if j % 2 else 1
        P.ball(gx + side * 4, y, 5.2, 4.6, R, spec=False)
        P.leaf(gx + side * 3, y - 1, -math.pi / 2 + side * 1.1, 6, 2.2, R)
    if s >= 3:
        for j, y in enumerate(range(gy - 10, gy - h + 4, -9)):
            x = gx + (5 if j % 2 else -5)
            if s == 3:
                P.ball(x, y, 2.2, 2.2, ramp(leaf_col, warm=(240, 255, 180)))
            else:
                small = produce_px(cid, 14, 0.7)
                P.paste(small, x - 7, y - 6)


def plant_tall(P, gx, gy, s, cid, leaf_col):
    R = ramp(leaf_col)
    h = 14 + 18 * s
    for y in range(gy - h, gy + 1):
        P.put(gx, y, R[3])
        P.put(gx + 1, y, R[2])
    for j in range(1 + s):
        y = gy - 6 - j * (h - 10) / (1 + s)
        side = 1 if j % 2 else -1
        P.leaf(gx, y, -math.pi / 2 + side * 1.0, 12 + s, 2.2, R, curl=0.25 * side)
    if s >= 3:
        if s == 4:
            cob = produce_px(cid, 16, 0.9)
            P.paste(cob, gx - 2, gy - h * 0.6 - 8)
        else:
            P.ball(gx + 4, gy - h * 0.55, 2.4, 4.5, ramp(leaf_col, warm=(240, 255, 170)))
        for a in (-2.2, -1.57, -0.9):
            P.leaf(gx, gy - h, a, 5, 0.9, ramp("#e8c06a") if s == 4 else R, rib=False)


def plant_flower(P, gx, gy, s, cid, leaf_col):
    R = ramp(leaf_col)
    tall = cid == "girasol"
    h = 10 + (17 if tall else 7) * s
    for y in range(gy - h, gy + 1):
        P.put(gx, y, R[2])
        P.put(gx + (1 if tall else 0), y, R[3])
    for j in range(1 + s):
        y = gy - 3 - j * (h - 6) / (1 + s)
        side = 1 if j % 2 else -1
        P.leaf(gx, y, -math.pi / 2 + side * 1.15, 7 + (3 if tall else 0), 2.4, R)
    if s == 3:
        P.ball(gx, gy - h - 2, 2.8, 2.8, ramp(leaf_col, warm=(250, 255, 190)))
    if s == 4:
        if tall:
            f = produce_px(cid, 24, 1.5)
            P.paste(f, gx - 12, gy - h - 12)
        else:
            for (ox, oy) in ((-6, -h + 4), (6, -h + 6), (0, -h - 2)):
                f = produce_px(cid, 16, 0.85)
                P.paste(f, gx + ox - 8, gy + oy - 8)


def plant_ground(P, gx, gy, s, cid, leaf_col):
    R = ramp(leaf_col)
    # guía con hojas grandes a ras de suelo
    for j in range(2 + s):
        a = j / (2 + s) * math.tau + 0.4
        x, y = gx + math.cos(a) * (6 + 3 * s), gy - 4 + math.sin(a) * (3 + 1.5 * s)
        P.ball(x, y, 4 + 0.6 * s, 3.4 + 0.4 * s, R, spec=False)
        P.leaf(x, y, -math.pi / 2 + math.cos(a) * 0.8, 4 + s, 2, R)
    if s == 3:
        P.ball(gx + 3, gy - 6, 4, 3.4, ramp(leaf_col, warm=(240, 255, 170)))
    if s == 4:
        big = produce_px(cid, 28, 1.7)
        P.paste(big, gx - 13, gy - 22)


def plant_cactus(P, gx, gy, s, cid, leaf_col):
    R = ramp(leaf_col)

    def paddle(x, y, rx, ry):
        P.ball(x, y, rx, ry, R)
        for (ox, oy) in ((-2, -3), (2, -1), (-1, 2), (1, 4), (-3, 1)):
            if abs(ox) < rx - 1 and abs(oy) < ry - 1:
                P.put(x + ox, y + oy, (244, 241, 232, 255))

    paddle(gx, gy - 7 - 2 * s, 5 + s, 7 + 2 * s)
    if s >= 2:
        paddle(gx - 8, gy - 18 - 2 * s, 4 + 0.5 * s, 6 + s)
    if s >= 3:
        paddle(gx + 8, gy - 20 - 2 * s, 4 + 0.5 * s, 6 + s)
    if s == 4:
        for (x, y) in ((gx - 9, gy - 33), (gx - 5, gy - 31), (gx + 8, gy - 36), (gx + 12, gy - 33)):
            P.ball(x, y, 2.2, 2, ramp("#e0435a"))


def plant_star(P, gx, gy, s, cid, leaf_col):
    R = ramp(leaf_col)
    if s == 1:
        _sprout(P, gx, gy, 2, R)
        return
    k = [0, 0.5, 0.75, 1, 1][s]
    _foliage(P, gx, gy, [(-7 * k, -8 * k, 6 * k), (7 * k, -8 * k, 6 * k), (0, -14 * k, 6.5 * k), (0, -5 * k, 6.5 * k)], R)
    if s >= 3:
        for (x, y) in ((-7, -13), (6, -18), (2, -7)):
            if s == 3:
                P.put(gx + x, gy + y, (255, 250, 200, 255))
            else:
                f = produce_px(cid, 14, 0.62)
                P.paste(f, gx + x - 7, gy + y - 7)


PLANT = {
    "rabano": (plant_root, 40, "#5aa84f"), "lechuga": (plant_leafy, 40, "#6cb84f"), "papa": (plant_root, 40, "#5aa84f"),
    "fresa": (plant_bush, 50, "#4f9f45"), "coliflor": (plant_leafy, 44, "#5aa84f"), "chile": (plant_bush, 50, "#3f8a3f"),
    "tomate": (plant_trellis, 76, "#4f9f45"), "elote": (plant_tall, 96, "#6bb04f"), "girasol": (plant_flower, 104, "#5aa84f"),
    "sandia": (plant_ground, 44, "#4f9f45"), "betabel": (plant_root, 40, "#4f8a45"), "berenjena": (plant_bush, 50, "#4f8a45"),
    "frijol": (plant_trellis, 76, "#5aa84f"), "cempasuchil": (plant_flower, 60, "#4f8a45"), "uva": (plant_trellis, 76, "#4f8a45"),
    "calabaza": (plant_ground, 48, "#4f8a45"), "cebolla": (plant_root, 40, "#6bb04f"), "zanahoria": (plant_root, 40, "#5aa84f"),
    "ajo": (plant_root, 40, "#7cc25a"), "nopal": (plant_cactus, 64, "#4f9f6a"), "estelar": (plant_star, 50, "#4f9f45"),
}


def plant_img(cid, s):
    fn, hgt, lc = PLANT[cid]
    W, H = 64, 32 + hgt
    P = Px(W, H)
    gx, gy = 32, H - 16
    if fn in (plant_bush, plant_trellis):
        fn(P, gx, gy, s, cid, lc, None)
    else:
        fn(P, gx, gy, s, cid, lc)
    P.outline()
    return P.image()


def build(save):
    hand = os.path.join(HERE, "club-emoji")
    os.makedirs(hand, exist_ok=True)
    for cid in CROP_ORDER:
        for s in (1, 2, 3, 4):
            save(plant_img(cid, s), f"crop_{cid}_{s}")
        icon = produce_px(cid).image()
        save(icon, f"pr_{cid}")
        icon.save(os.path.join(hand, f"{CROP_GLYPH[cid]:x}.png"))
