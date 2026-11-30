# Flores, arbustos y setos en pixel art (mismo estilo que los árboles: racimos
# de hojas con luz arriba a la izquierda, contorno oscuro y colores con matiz).
# Se ejecuta dentro de tools/hotel-art.py, después de los árboles.
import random as _frnd
import math


def _fl_img(W, H):
    return Image.new("RGBA", (W, H), (0, 0, 0, 0))


def _stamp(px, x0, y0, rows, pal):
    """Pega un dibujito de letras (pal: letra → color) en px"""
    for j, r in enumerate(rows):
        for i, ch in enumerate(r):
            if ch in pal:
                px[(x0 + i, y0 + j)] = pal[ch]


def _leaves(px, gx, gy, w, h, leaf, rnd, n=6):
    """Matita de hojas al pie (racimos chicos)"""
    R = _lramp(leaf)
    lobes = []
    for k in range(n):
        t = k / max(1, n - 1)
        lobes.append((gx + (t - 0.5) * w + rnd.uniform(-1.5, 1.5), gy - h * (0.35 + 0.3 * rnd.random()), h * (0.45 + 0.2 * rnd.random())))
    lobes.sort(key=lambda L: L[1])
    owner = _paint_canopy(px, 64, 999, lobes, R, rnd)
    return R, owner


def _stem(px, x, y0, y1, col, sway=0.0):
    """Tallo de 1 px (con luz a la izquierda) de y0 (abajo) a y1 (arriba)"""
    R = _lramp(col)
    for y in range(y1, y0 + 1):
        f = (y0 - y) / max(1, y0 - y1)
        xx = int(round(x + sway * f * f))
        px[(xx, y)] = R[2]
        px[(xx + 1, y)] = R[1]


def _blade(px, x, y, h, lean, col):
    """Hojita de pasto / hoja larga"""
    R = _lramp(col)
    for k in range(h):
        xx = int(round(x + lean * k / max(1, h)))
        px[(xx, y - k)] = R[3] if k > h // 2 else R[2]


def _tone(col):
    """Rampa de 5 tonos (0 contorno … 4 brillo) para pétalos"""
    return _tramp(col)


TULIP = [
    ".a.a.",
    "abcba",
    "abccb",
    "abbbb",
    ".aba.",
]
ROSE = [
    ".aba.",
    "abcca",
    "abbca",
    "aabba",
    ".aaa.",
]


def flower_bed(cols, kind, seed):
    """Macizo de flores sin maceta: tulipanes o lavanda sobre una mata de hojas"""

    def paint(W, H, s):
        rnd = _frnd.Random(seed + s)
        img = _fl_img(W, H)
        gx, gy = W // 2, H - 16
        _shadow(img, gx, gy, 16, 5)
        px = {}
        if kind == "tulip":
            # tallos y hojas largas, luego las flores (las de atrás primero)
            heads = []
            for k in range(7):
                x = gx - 12 + k * 4 + rnd.randint(-1, 1)
                top = gy - 16 - rnd.randint(0, 7) - (3 if k % 2 else 0)
                heads.append((x, top, cols[k % len(cols)]))
            heads.sort(key=lambda h: h[1])
            for x, top, _c in heads:
                _stem(px, x + 2, gy - 2, top + 4, "#4a8a3a", rnd.uniform(-1, 1))
            for k in range(6):
                _blade(px, gx - 11 + k * 4, gy - 1, 9 + rnd.randint(0, 3), rnd.choice((-3, -2, 2, 3)), "#5a9a3a")
            _leaves(px, gx, gy, 26, 9, "#4f9a3e", rnd, 6)
            for x, top, c in heads:
                T = _tone(c)
                _stamp(px, x, top, TULIP, {"a": T[0], "b": T[2], "c": T[4]})
                px[(x + 1, top + 2)] = T[3]
        else:
            # lavanda: mata gris verdosa y espigas moradas
            _leaves(px, gx, gy, 26, 10, "#6a8a6a", rnd, 7)
            for k in range(9):
                x = gx - 13 + k * 3 + rnd.randint(-1, 1)
                top = gy - 20 - rnd.randint(0, 8)
                _stem(px, x, gy - 7, top + 6, "#6a8a5a", rnd.uniform(-1.5, 1.5))
                c = cols[k % len(cols)]
                T = _tone(c)
                for j in range(9):
                    y = top + j
                    xx = x + (1 if j % 3 == 1 else 0)
                    px[(xx, y)] = T[4] if j < 2 else T[3] if j % 2 else T[2]
                    px[(xx + 1, y)] = T[2] if j % 2 else T[1]
        px = _outline(px, W, H, (34, 30, 34, 255))
        _to_img(img, px)
        return img

    return paint


def sunflowers_paint(W, H, s):
    rnd = _frnd.Random(7 + s)
    img = _fl_img(W, H)
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 16, 5)
    px = {}
    heads = [(gx - 9, gy - 58), (gx + 8, gy - 66), (gx + 1, gy - 46)]
    for hx, hy in heads:
        _stem(px, hx, gy - 1, hy + 4, "#4a8a3a", rnd.uniform(-2, 2))
        # hojas en el tallo
        for ly in (hy + 18, hy + 30):
            R = _lramp("#5a9a3a")
            side = rnd.choice((-1, 1))
            for k in range(6):
                for t in range(3 - abs(k - 3) // 2):
                    px[(hx + side * (k + 1), ly - k // 2 + t)] = R[3] if t == 0 else R[2]
    _leaves(px, gx, gy, 24, 8, "#4f9a3e", rnd, 5)
    Y = _tone("#f6c22a")
    Bn = _tone("#7a4a20")
    for hx, hy in sorted(heads, key=lambda h: h[1]):
        for y in range(-8, 9):
            for x in range(-8, 9):
                d = (x * x + y * y) ** 0.5
                if d <= 8.3:
                    ang = (math.atan2(y, x) * 6 / math.pi) % 1
                    if d > 4.6:
                        # pétalos en punta
                        if d > 6.5 and ang > 0.55:
                            continue
                        px[(hx + x, hy + y)] = Y[4] if (x < 0 and y < 0) else Y[3] if y < 2 else Y[2]
                    else:
                        px[(hx + x, hy + y)] = Bn[1] if (x + y) % 2 else Bn[2]
                        if x < -1 and y < -1 and (x * y) % 3 == 0:
                            px[(hx + x, hy + y)] = Bn[3]
    px = _outline(px, W, H, (40, 30, 24, 255))
    _to_img(img, px)
    return img


def rosebush_paint(W, H, s):
    rnd = _frnd.Random(31 + s)
    img = _fl_img(W, H)
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 19, 6)
    R = _lramp("#3e8a3a")
    lobes = [(gx - 10, gy - 11, 9), (gx + 10, gy - 11, 9), (gx - 4, gy - 20, 10), (gx + 6, gy - 22, 9), (gx, gy - 9, 10), (gx - 12, gy - 4, 7), (gx + 12, gy - 4, 7)]
    lobes = [(x + rnd.uniform(-1, 1), y + rnd.uniform(-1, 1), r) for x, y, r in lobes]
    px = {}
    owner = _paint_canopy(px, W, H, lobes, R, rnd)
    keys = [k for k in owner]
    rnd.shuffle(keys)
    placed = []
    T = _tone("#d8304a")
    for (x, y) in keys:
        if len(placed) >= 8:
            break
        if any(abs(x - a) + abs(y - b) < 7 for a, b in placed) or not all((x + dx, y + dy) in owner for dx in (0, 3) for dy in (0, 3)):
            continue
        placed.append((x, y))
        _stamp(px, x, y, ROSE, {"a": T[1], "b": T[2], "c": T[4]})
    px = _outline(px, W, H, R[0])
    _to_img(img, px)
    return img


def bush_paint(leaf, berries=None, flowers=None, snow=False):
    def paint(W, H, s):
        rnd = _frnd.Random(13 + s)
        img = _fl_img(W, H)
        gx, gy = W // 2, H - 16
        _shadow(img, gx, gy, 20, 6)
        R = _lramp(leaf)
        lobes = [(gx - 12, gy - 8, 8), (gx + 12, gy - 8, 8), (gx - 6, gy - 16, 9), (gx + 7, gy - 17, 9), (gx, gy - 23, 8), (gx - 2, gy - 7, 10), (gx + 5, gy - 5, 9)]
        lobes = [(x + rnd.uniform(-1, 1), y + rnd.uniform(-1, 1), r) for x, y, r in lobes]
        px = {}
        owner = _paint_canopy(px, W, H, lobes, R, rnd)
        if snow:
            for (x, y), k in owner.items():
                cx, cy, rr = lobes[k]
                if y < cy - rr * 0.3:
                    px[(x, y)] = (244, 248, 252, 255) if x < cx else (210, 222, 238, 255)
        keys = list(owner)
        rnd.shuffle(keys)
        for col, n in ((berries, 6), (flowers, 7)):
            if not col:
                continue
            F = _tone(col)
            placed = []
            for (x, y) in keys:
                if len(placed) >= n:
                    break
                if any(abs(x - a) + abs(y - b) < 6 for a, b in placed) or not all((x + dx, y + dy) in owner for dx in (-1, 0, 1, 2) for dy in (-1, 0, 1, 2)):
                    continue
                placed.append((x, y))
                if col == berries:
                    for (dx, dy, c) in ((0, 0, F[3]), (1, 0, F[2]), (0, 1, F[2]), (1, 1, F[1])):
                        px[(x + dx, y + dy)] = c
                    px[(x, y)] = F[4]
                else:
                    _stamp(px, x - 1, y - 1, [".a.", "aba", ".a."], {"a": F[3], "b": (255, 220, 90, 255)})
        px = _outline(px, W, H, R[0])
        _to_img(img, px)
        return img

    return paint


def hedge_paint(W, H, s):
    """Seto podado: un bloque de hojas con la tapa clara y los lados en sombra"""
    rnd = _frnd.Random(5 + s)
    img = _fl_img(W, H)
    gx, gy = W // 2, H - 16
    R = _lramp("#3e8a3a")
    top_h = 22
    px = {}
    # cara de arriba (rombo) y dos caras laterales
    for y in range(gy - 16 - top_h, gy + 17):
        for x in range(gx - 30, gx + 31):
            u = abs(x - gx) / 30
            # rombo de arriba
            ty = y - (gy - top_h)
            in_top = abs(ty) / 15 + u <= 1.0
            # laterales: debajo del rombo, hasta el rombo del piso
            by = y - gy
            in_side = abs(by) / 15 + u <= 1.0 or (abs(ty) / 15 + u > 1.0 and y > gy - top_h and abs(by) / 15 + u <= 1.0)
            low = (y - (gy - top_h)) >= 0 and abs(by) / 15 + u <= 1.0 + 0.0
            body = abs(x - gx) <= 30 and (gy - top_h - 15 + 15 * u) <= y <= (gy + 15 - 15 * u)
            if not (in_top or body):
                continue
            if in_top:
                t = 4 if (x - gx) < -6 and ty < 0 else 3
            else:
                t = 2 if x < gx else 1
            px[(x, y)] = R[t]
    # textura: racimitos de hojas (luz arriba-izquierda, sombra abajo-derecha)
    base = dict(px)
    for cy in range(gy - top_h - 16, gy + 16, 4):
        for cx in range(gx - 30 + (cy // 4) % 2 * 3, gx + 31, 6):
            x, y = cx + rnd.randint(-1, 1), cy + rnd.randint(-1, 1)
            if (x, y) not in base:
                continue
            c = base[(x, y)]
            t = R.index(c)
            for dx, dy in ((-1, -1), (0, -1), (-1, 0)):
                if (x + dx, y + dy) in base:
                    px[(x + dx, y + dy)] = R[min(5, t + 1)]
            for dx, dy in ((1, 1), (2, 1), (1, 2), (0, 2)):
                if (x + dx, y + dy) in base:
                    px[(x + dx, y + dy)] = R[max(1, t - 1)]
    # ramitas sueltas arriba
    for _ in range(8):
        x = gx + rnd.randint(-22, 22)
        y = gy - top_h - 15 + int(15 * abs(x - gx) / 30) - 1
        px[(x, y)] = R[3]
    px = _outline(px, W, H, R[0])
    _to_img(img, px)
    return img


def flowerpot_paint(W, H, s):
    rnd = _frnd.Random(17 + s)
    img = _fl_img(W, H)
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 12, 4)
    px = {}
    C = _tone("#c8643a")
    # maceta de barro (trapecio con borde)
    for y in range(gy - 14, gy + 1):
        f = (y - (gy - 14)) / 14
        hw = 10 - 3 * f
        for x in range(int(gx - hw), int(gx + hw) + 1):
            px[(x, y)] = C[3] if x < gx - hw + 3 else C[1] if x > gx + hw - 3 else C[2]
    for x in range(gx - 12, gx + 13):
        for y in (gy - 17, gy - 16, gy - 15):
            px[(x, y)] = C[4] if y == gy - 17 else C[3] if x < gx else C[2]
    _leaves(px, gx, gy - 17, 20, 10, "#4f9a3e", rnd, 5)
    for k, col in enumerate(("#e0525f", "#f6d365", "#b39ce8", "#f08a9c")):
        T = _tone(col)
        x = gx - 9 + k * 5 + rnd.randint(-1, 1)
        y = gy - 28 - rnd.randint(0, 4)
        _stamp(px, x - 1, y - 1, [".ab.", "aaca", "baab", ".ba."], {"a": T[3], "b": T[2], "c": (255, 230, 120, 255)})
    px = _outline(px, W, H, (40, 26, 20, 255))
    _to_img(img, px)
    return img


def wildflowers_paint(season=None):
    """Mancha de flores silvestres (va pegada al piso)"""

    def paint(W, H, s):
        rnd = _frnd.Random(23 + s)
        img = _fl_img(W, H)
        gx, gy = W // 2, H - 16
        px = {}
        grass = "#c89a3a" if season == "otono" else "#8aa0a0" if season == "invierno" else "#5a9a3a"
        for _ in range(30):
            a = rnd.uniform(0, 2 * math.pi)
            r = rnd.uniform(0, 1) ** 0.5
            x = gx + int(math.cos(a) * r * 23)
            y = gy + int(math.sin(a) * r * 10) + 2
            _blade(px, x, y, rnd.randint(3, 5), rnd.choice((-1, 0, 1)), grass)
        cols = ("#e8a040", "#c85a2a", "#a8402a") if season == "otono" else ("#f4f4f8", "#dce8f4") if season == "invierno" else ("#f4f0e8", "#f6d365", "#e98f9c", "#8ab0e8", "#e0525f")
        spots = []
        for k in range(60):
            if len(spots) >= (16 if season != "invierno" else 9):
                break
            a = rnd.uniform(0, 2 * math.pi)
            r = rnd.uniform(0.1, 1) ** 0.5
            x = gx + int(math.cos(a) * r * 22)
            y = gy + int(math.sin(a) * r * 9) - 2
            if any(abs(x - u) + abs(y - v) < 5 for u, v in spots):
                continue
            spots.append((x, y))
        for k, (x, y) in enumerate(sorted(spots, key=lambda q: q[1])):
            T = _tone(cols[k % len(cols)])
            ctr = (255, 220, 90, 255) if season != "invierno" else T[4]
            px[(x, y + 2)] = _lramp(grass)[2]
            if k % 3 == 0:
                _stamp(px, x - 2, y - 2, [".ab.", "aaca", "baab", ".ba."], {"a": T[3], "b": T[2], "c": ctr})
            else:
                _stamp(px, x - 1, y - 1, [".a.", "bcb", ".b."], {"a": T[4], "b": T[3], "c": ctr})
        px = _outline(px, W, H, (34, 40, 30, 255))
        _to_img(img, px)
        return img

    return paint


sprite_furni("flowers", 10, wildflowers_paint())
sprite_furni("flowers_otono", 10, wildflowers_paint("otono"))
sprite_furni("flowers_invierno", 10, wildflowers_paint("invierno"))
sprite_furni("dc_tulips", 34, flower_bed(("#e0525f", "#f6d365", "#e98f9c", "#b39ce8"), "tulip", 3))
sprite_furni("dc_lavender", 34, flower_bed(("#9a7ad6", "#b39ce8", "#8a6bc6"), "lavender", 9))
sprite_furni("dc_sunflowers", 80, sunflowers_paint)
sprite_furni("dc_rosebush", 40, rosebush_paint)
sprite_furni("dc_flowerpot", 40, flowerpot_paint)
sprite_furni("hedge", 40, hedge_paint)
for _n in ("bush", "dc_bush"):
    sprite_furni(_n, 40, bush_paint("#4f9a3e", berries="#d8303a"))
    sprite_furni(f"{_n}_otono", 40, bush_paint("#c8702e"))
    sprite_furni(f"{_n}_invierno", 40, bush_paint("#4a6a52", snow=True))
print("flores listas")
