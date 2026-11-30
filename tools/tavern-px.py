# Taberna del Bardo (antes el karaoke): muebles medievales en pixel art.
# Se ejecuta DENTRO de tools/hotel-art.py al final (después de fire-px.py):
# usa el lienzo PX y las texturas de mine-px.py y las llamas de fire-px.py.
# Reemplaza los dibujos kr_* (mismas piezas y funciones del karaoke, otra
# temática) y agrega los muebles tv_* de la taberna.
import math as _tm

T_WOOD = "#8a5a36"
T_DARK = "#5a3824"
T_LIGHT = "#a8744a"
T_IRON = "#3a3a42"
T_BRASS = "#c8963a"
T_RED = "#8a2a2a"
L_DIR = (0.22, 0.58, 0.78)


# (otros archivos reusan los nombres _c/_sh en ciclos: se vuelven a definir)
def _c(col):
    return hexc(col) if isinstance(col, str) else tuple(col[:3]) + (255,)


def _sh(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c[:3]) + (255,)


# ── sólidos por vóxeles (para lo redondo: barriles, mesas, banquitos) ──
def vox(c, fn, x0, x1, y0, y1, z0, z1):
    """fn(x, y, z) → None | color | (color, (nx, ny, nz)). x, y en casillas; z en pixeles.
    Se pinta cada vóxel visible en su pixel, del fondo hacia el frente."""
    s = 1 / 32
    lay = c.layer()
    p = lay.load()
    cache = {}

    def at(i, j, k):
        key = (i, j, k)
        if key not in cache:
            cache[key] = fn((i + 0.5) * s, (j + 0.5) * s, k + 0.5)
        return cache[key]

    I0, I1 = int(x0 * 32), int(_tm.ceil(x1 * 32))
    J0, J1 = int(y0 * 32), int(_tm.ceil(y1 * 32))
    K0, K1 = int(z0), int(_tm.ceil(z1))
    vis = []
    for i in range(I0, I1):
        for j in range(J0, J1):
            for k in range(K0, K1):
                v = at(i, j, k)
                if v is None:
                    continue
                if at(i + 1, j, k) is not None and at(i, j + 1, k) is not None and at(i, j, k + 1) is not None:
                    continue
                vis.append((i + j + k, i, j, k, v))
    vis.sort(key=lambda t: t[0])
    ox = c.d * 32
    for _, i, j, k, v in vis:
        if isinstance(v, tuple) and len(v) == 2 and isinstance(v[1], tuple):
            col, n = v
        else:
            col = v
            if at(i, j, k + 1) is None:
                n = (0, 0, 1)
            elif at(i, j + 1, k) is None:
                n = (0, 1, 0)
            else:
                n = (1, 0, 0)
        ln = _tm.sqrt(sum(a * a for a in n)) or 1
        dot = sum(a * b for a, b in zip(n, L_DIR)) / ln
        b = 0.6 + 0.5 * max(0.0, dot)
        b = round(b * 10) / 10
        X = ox + i - j
        Y = int(c.top + (i + j) / 2 - k)
        if 0 <= X < c.W and 0 <= Y < c.H:
            p[X, Y] = _sh(_c(col), b)
    # Huecos de un pixel (en superficies curvas): se rellenan con el vecino
    W, H = c.W, c.H
    for _pass in range(2):
        fill = []
        for Y in range(1, H - 1):
            for X in range(1, W - 1):
                if p[X, Y][3]:
                    continue
                l, r = p[X - 1, Y], p[X + 1, Y]
                if l[3] and r[3]:
                    fill.append((X, Y, l))
                    continue
                u, d = p[X, Y - 1], p[X, Y + 1]
                if u[3] and d[3]:
                    fill.append((X, Y, u))
        for X, Y, col in fill:
            p[X, Y] = col
    c.img.alpha_composite(lay)


def spr(rows, pal):
    """Dibujito de letras → imagen (pal: letra → color)"""
    W, H = max(len(r) for r in rows), len(rows)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pp = im.load()
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch in pal:
                pp[x, y] = _c(pal[ch])
    return im


def _barrel_fn(cx, cy, z0, h, r0, bulge, wood=T_WOOD, staves=14, hoops=(0.14, 0.82), lid=True):
    def fn(x, y, z):
        if not (z0 <= z < z0 + h):
            return None
        t = (z - z0) / h
        R = (r0 + bulge * _tm.sin(_tm.pi * t)) * 32
        dx, dy = (x - cx) * 32, (y - cy) * 32
        d = _tm.hypot(dx, dy)
        if d > R:
            return None
        if z >= z0 + h - 1 and lid:
            # tapa: tablas y aro
            if d > R - 2:
                return T_IRON
            return _sh(_c(T_LIGHT), 0.95 if int((dx + 40) // 5) % 2 else 1.02)
        ang = _tm.atan2(dy, dx)
        st = (ang / (2 * _tm.pi) * staves) % 1
        n = (dx / max(d, 0.01), dy / max(d, 0.01), -0.4 * _tm.cos(_tm.pi * t))
        for hz in hoops:
            if abs(t - hz) < 0.055:
                return (T_IRON if abs(t - hz) > 0.02 else "#5a5a64", n)
        col = _c(wood)
        if st < 0.08:
            col = _sh(col, 0.7)
        elif int(ang * 7 + z0) % 5 == 0 and int(z) % 7 == 3:
            col = _sh(col, 0.85)
        return (col, n)

    return fn


def make_barrel():
    c = PX(1, 1, 60)
    c.shadow(0.12, 0.12, 0.9, 0.9)
    vox(c, _barrel_fn(0.5, 0.5, 0, 44, 0.3, 0.05), 0.1, 0.9, 0.1, 0.9, 0, 45)
    return c.outline()


def make_kegs():
    c = PX(1, 1, 44)
    c.shadow(0.06, 0.1, 0.94, 0.94)
    f1 = _barrel_fn(0.3, 0.32, 0, 24, 0.18, 0.03, wood="#7a4e30", staves=10)
    f2 = _barrel_fn(0.68, 0.64, 0, 24, 0.18, 0.03, wood=T_WOOD, staves=10)
    vox(c, lambda x, y, z: f1(x, y, z) or f2(x, y, z), 0.05, 0.95, 0.05, 0.95, 0, 25)
    # jarra encima del barrilito de enfrente
    mug = spr(["kkkkk.", "kwwwkk", "kyyyk.k", "kyyykk", "kyyyk.", "kkkkk."], {"k": "#2a2228", "w": "#f4ecd8", "y": "#c8963a"})
    c.paste(mug, 0.68, 0.64, 24)
    return c.outline()


def make_barrel_tap():
    """Barril grande acostado en su burro, con llave de latón"""
    c = PX(2, 1, 56)
    c.shadow(0.05, 0.1, 1.95, 0.92)
    for u in (0.35, 1.45):
        c.box(u, 0.18, 0, 0.18, 0.64, 10, T_DARK, t_wood)
        c.box(u, 0.12, 8, 0.18, 0.14, 10, T_DARK, t_wood)
        c.box(u, 0.74, 8, 0.18, 0.14, 10, T_DARK, t_wood)
    zc = 26

    def fn(x, y, z):
        if not (0.15 <= x < 1.85):
            return None
        t = (x - 0.15) / 1.7
        R = 15 + 3.2 * _tm.sin(_tm.pi * t)
        dy, dz = (y - 0.5) * 32, z - zc
        d = _tm.hypot(dy, dz)
        if d > R:
            return None
        if x >= 1.85 - 1 / 32:
            # tapa del frente: aros concéntricos
            if d > R - 2:
                return T_IRON
            return _sh(_c(T_LIGHT), 0.9 if int(d) % 5 == 0 else 1.0)
        ang = _tm.atan2(dz, dy)
        n = (-0.35 * _tm.cos(_tm.pi * t), dy / max(d, 0.01), dz / max(d, 0.01))
        for hx in (0.12, 0.3, 0.7, 0.88):
            if abs(t - hx) < 0.025:
                return (T_IRON, n)
        col = _c(T_WOOD)
        if (ang / (2 * _tm.pi) * 16) % 1 < 0.09:
            col = _sh(col, 0.7)
        return (col, n)

    vox(c, fn, 0.15, 1.86, 0.0, 1.0, zc - 20, zc + 20)
    # llave de latón en la tapa
    c.box(1.85, 0.46, 12, 0.1, 0.08, 4, T_BRASS, ink=True)
    c.box(1.92, 0.46, 8, 0.05, 0.08, 6, T_BRASS, ink=True)
    c.box(1.85, 0.47, 16, 0.04, 0.06, 4, "#2a2228", ink=False)
    return c.outline()


def _round_top(cx, cy, R, z0, z1, wood=T_WOOD):
    def fn(x, y, z):
        if not (z0 <= z < z1):
            return None
        dx, dy = (x - cx) * 32, (y - cy) * 32
        d = _tm.hypot(dx, dy)
        if d > R * 32:
            return None
        if z >= z1 - 1:
            if d > R * 32 - 1.5:
                return _sh(_c(wood), 0.8)
            # tablas a lo largo con rendijas
            k = int((dy + 200) // 7)
            if (dy + 200) % 7 < 1:
                return _sh(_c(wood), 0.7)
            if int(dx + k * 13) % 23 == 0:
                return _sh(_c(wood), 0.82)
            return _sh(_c(wood), 0.96 + (k % 3) * 0.04)
        return (_sh(_c(wood), 0.85), (dx / max(d, 0.01), dy / max(d, 0.01), 0))

    return fn


def make_round_table():
    c = PX(2, 2, 44)
    c.shadow(0.2, 0.2, 1.8, 1.8)
    for (lx, ly) in ((0.55, 0.55), (1.3, 0.55), (0.55, 1.3), (1.3, 1.3)):
        c.box(lx, ly, 0, 0.14, 0.14, 24, T_DARK, t_wood)
    c.box(0.62, 0.95, 6, 0.8, 0.1, 3, T_DARK, t_wood)
    vox(c, _round_top(1.0, 1.0, 0.82, 24, 29), 0.15, 1.85, 0.15, 1.85, 24, 29)
    mug = spr(["kkkkk.", "kwwwkk", "kyyyk.k", "kyyykk", "kyyyk.", "kkkkk."], {"k": "#2a2228", "w": "#f4ecd8", "y": "#c8963a"})
    c.paste(mug, 0.75, 1.1, 29)
    c.paste(mug, 1.2, 0.85, 29)
    plate = spr([".kkkkk.", "kwrrbwk", ".kkkkk."], {"k": "#3a2a24", "w": "#d8d0c0", "r": "#b84a3a", "b": "#e8c070"})
    c.paste(plate, 1.15, 1.25, 29, ay=0.7)
    return c.outline()


def make_small_table():
    """Mesita redonda de una pata, con tarro y vela (antes la mesita del karaoke)"""
    c = PX(1, 1, 56)
    c.shadow(0.18, 0.18, 0.86, 0.86)
    c.box(0.36, 0.36, 0, 0.28, 0.28, 3, T_DARK, t_wood)
    c.box(0.45, 0.45, 3, 0.1, 0.1, 26, T_DARK, t_wood)
    vox(c, _round_top(0.5, 0.5, 0.42, 29, 33), 0.05, 0.95, 0.05, 0.95, 29, 33)
    mug = spr(["kkkkk.", "kwwwkk", "kyyyk.k", "kyyykk", "kyyyk.", "kkkkk."], {"k": "#2a2228", "w": "#f4ecd8", "y": "#c8963a"})
    c.paste(mug, 0.38, 0.55, 33)
    candle = spr([".y.", ".w.", ".w.", ".w.", "bbb"], {"y": "#ffd060", "w": "#f0e6cc", "b": T_BRASS})
    c.paste(candle, 0.62, 0.42, 33)
    return c.outline()


def make_stool():
    c = PX(1, 1, 30)
    c.shadow(0.22, 0.22, 0.84, 0.84)
    for (lx, ly) in ((0.3, 0.42), (0.62, 0.3), (0.55, 0.64)):
        c.box(lx, ly, 0, 0.08, 0.08, 14, T_DARK, t_wood)

    def fn(x, y, z):
        if not (14 <= z < 20):
            return None
        dx, dy = (x - 0.5) * 32, (y - 0.5) * 32
        d = _tm.hypot(dx, dy)
        R = 9.5 - max(0, z - 17) * 1.2
        if d > R:
            return None
        if z < 16:
            return (T_DARK, (dx / max(d, 0.1), dy / max(d, 0.1), 0))
        return (T_RED, (dx / max(d, 0.1) * 0.6, dy / max(d, 0.1) * 0.6, 0.8))

    vox(c, fn, 0.1, 0.9, 0.1, 0.9, 14, 20)
    return c.outline()


def make_bench():
    c = PX(2, 1, 26)
    c.shadow(0.05, 0.25, 1.95, 0.8)
    for u in (0.2, 1.62):
        c.box(u, 0.32, 0, 0.18, 0.38, 13, T_DARK, t_wood)
    c.box(0.35, 0.47, 5, 1.3, 0.08, 3, T_DARK, t_wood)
    c.box(0.04, 0.26, 13, 1.92, 0.5, 4, T_WOOD, t_wood)
    return c.outline()


def make_bar():
    """Barra de la taberna (3 casillas): tablero grueso, frente de paneles y tarros"""
    c = PX(3, 1, 64)
    c.shadow(0.0, 0.1, 3.0, 0.98)
    c.box(0.04, 0.18, 0, 2.92, 0.72, 4, "#3a2618", t_wood)
    c.box(0.06, 0.2, 4, 2.88, 0.68, 34, T_DARK, t_wood)

    def panels(a, b):
        u = a / 32
        k = int(u / 0.72)
        lu = u - k * 0.72
        if 0.08 < lu < 0.64 and 6 < b < 30:
            if lu < 0.11 or b > 27:
                return _sh(_c(T_DARK), 1.25)
            if lu > 0.61 or b < 9:
                return _sh(_c(T_DARK), 0.6)
            return None
        return None

    c.plane("left", ((0.06, 2.94), (0.88, 0.88), (4, 38)), panels)
    c.box(0.0, 0.12, 38, 3.0, 0.86, 6, T_LIGHT, t_wood)
    mug = spr(["kkkkk.", "kwwwkk", "kyyyk.k", "kyyykk", "kyyyk.", "kkkkk."], {"k": "#2a2228", "w": "#f4ecd8", "y": "#c8963a"})
    pewter = spr(["kkkkk.", "kgggkk", "kGggk.k", "kGggkk", "kGggk.", "kkkkk."], {"k": "#2a2228", "g": "#a8a8ae", "G": "#d0d0d6"})
    bottle = spr([".k.", ".c.", "kgk", "kgk", "kGk", "kgk", "kkk"], {"k": "#1e1a20", "c": "#b88a5a", "g": "#2a6a3a", "G": "#5aa06a"})
    for (u, v, im) in ((0.4, 0.5, mug), (0.75, 0.62, pewter), (1.5, 0.45, bottle), (2.2, 0.6, mug), (2.55, 0.42, pewter)):
        c.paste(im, u, v, 44)
    return c.outline()


BOTTLES = [("#4a2a18", "#7a4a2a"), ("#2a5a34", "#4a8a54"), ("#2a4a6a", "#5a8ab0"), ("#6a2a24", "#a84a3a"), ("#3a3a1e", "#6a6a32")]


def _bottle(k):
    a, b = BOTTLES[k % len(BOTTLES)]
    lab = "#e8dcbc" if k % 2 else "#c8a050"
    if k % 3 == 0:
        # botella ancha
        rows = ["..c..", "..k..", ".kak.", "kbaak", "kbaak", "kLLLk", "kLLLk", "kbaak", "kaaak", "kkkkk"]
    elif k % 3 == 1:
        rows = [".c.", ".k.", ".k.", "kak", "kbk", "kbk", "kLk", "kLk", "kbk", "kak", "kkk"]
    else:
        rows = ["..c..", ".kak.", ".kak.", "kbaak", "kbaak", "kbaak", "kLLLk", "kbaak", "kkkkk"]
    return spr(rows, {"k": "#1a1418", "a": a, "b": b, "c": "#b88a5a", "L": lab})


def make_shelf():
    """Repisa de botellas contra la pared (2 casillas)"""
    c = PX(2, 1, 92)
    c.shadow(0.0, 0.0, 2.0, 0.5)
    c.box(0.0, 0.02, 0, 2.0, 0.14, 88, T_DARK, t_wood)
    for u in (0.0, 1.9):
        c.box(u, 0.16, 0, 0.1, 0.34, 86, T_WOOD, t_wood)
    for z in (0, 30, 58, 86):
        c.box(0.1, 0.16, z, 1.8, 0.34, 3, T_WOOD, t_wood)
    k = 0
    for z in (3, 33, 61):
        u = 0.2
        while u < 1.82:
            im = _bottle(k + z)
            c.paste(im, u, 0.32, z)
            u += 0.19 + (k % 3) * 0.02
            k += 1
    return c.outline()


def make_cupboard():
    """Alacena con libros y un cajón"""
    c = PX(1, 1, 86)
    c.shadow(0.05, 0.05, 0.95, 0.62)
    c.box(0.06, 0.08, 0, 0.88, 0.5, 80, T_DARK, t_wood)
    c.box(0.02, 0.05, 80, 0.96, 0.56, 4, T_WOOD, t_wood)
    BOOK = ["#7a2a2a", "#2a4a6a", "#3a5a2a", "#8a6a2a", "#5a2a5a", "#2a2a2a"]

    def front(a, b):
        u = a / 32
        if u < 0.05 or u > 0.83:
            return None
        if b < 18:
            # cajón con jalador
            if b < 2 or b > 15 or u < 0.08 or u > 0.8:
                return _sh(_c(T_DARK), 0.6)
            if 0.36 < u < 0.52 and 7 < b < 10:
                return _c(T_BRASS)
            return _sh(_c(T_WOOD), 1.05)
        for (z0, z1) in ((22, 46), (50, 74)):
            if z0 <= b < z1:
                if b < z0 + 2:
                    return _sh(_c(T_WOOD), 0.85)
                # libros de alturas distintas
                i = int(a // 3)
                hgt = 14 + (i * 7) % 8
                if (i * 5) % 9 == 0:
                    return _sh(_c(T_DARK), 0.4)
                if b - z0 - 2 < hgt:
                    col = _c(BOOK[(i * 3 + z0) % len(BOOK)])
                    if int(a) % 3 == 0:
                        return _sh(col, 0.7)
                    if b - z0 - 2 in (3, hgt - 3):
                        return _c("#c8a050")
                    return col
                return _sh(_c(T_DARK), 0.4)
        return _sh(_c(T_DARK), 0.85)

    c.plane("left", ((0.06, 0.94), (0.58, 0.58), (0, 78)), front)
    return c.outline()


def make_crate():
    c = PX(1, 1, 34)
    c.shadow(0.12, 0.12, 0.92, 0.92)
    c.box(0.15, 0.15, 0, 0.72, 0.72, 18, T_WOOD, t_wood)
    c.box(0.2, 0.2, 17, 0.62, 0.62, 1, "#2e1e14", ink=False, rim=False)
    for k, (u, v) in enumerate(((0.32, 0.4), (0.5, 0.36), (0.62, 0.5), (0.44, 0.58))):
        c.paste(_bottle(k + 1), u, v, 12)
    # tabla de enfrente encima (tapa a los pies)
    c.box(0.15, 0.82, 12, 0.72, 0.05, 6, T_LIGHT, t_wood)
    return c.outline()


# ── piezas del karaoke con temática de taberna (mismas funciones) ──
def make_t_screen():
    """Tarima del bardo: postes, viga con faroles y el tapiz donde se ven los videos"""
    c = PX(6, 1, 202)
    c.shadow(0.0, 0.2, 6.0, 0.9, 50)
    for x in (0.0, 5.78):
        c.box(x, 0.42, 0, 0.22, 0.22, 194, T_DARK, t_wood)
        c.box(x - 0.03, 0.39, 186, 0.28, 0.28, 10, T_WOOD, t_wood)
    c.box(0.0, 0.42, 180, 6.0, 0.22, 10, T_DARK, t_wood)
    # Marco del tapiz
    c.box(0.22, 0.48, SCR_Z0 - 8, 5.56, 0.14, (SCR_Z1 - SCR_Z0) + 16, "#3a2418", t_wood)

    def cloth(a, b):
        u = a / 32
        if not (SCR_A0 - 0.22 <= u <= SCR_A1 - 0.22) or not (8 <= b <= 8 + SCR_Z1 - SCR_Z0):
            return None
        bb = b - 8
        base = _c("#3a1e22")
        # tejido
        if (int(a) + int(bb)) % 4 == 0:
            base = _sh(base, 0.85)
        # orla dorada y un arpa bordada al centro
        if bb < 4 or bb > SCR_Z1 - SCR_Z0 - 4 or u < SCR_A0 - 0.22 + 0.1 or u > SCR_A1 - 0.22 - 0.1:
            return _c("#b08a3a") if (int(a) + int(bb)) % 3 else _c("#7a5a2a")
        cx, cz = (SCR_A1 - SCR_A0) * 16 + (SCR_A0 - 0.22) * 32, (SCR_Z1 - SCR_Z0) / 2
        dx, dz = a - cx, bb - cz
        if abs(dx) < 22 and abs(dz) < 30:
            # arco del arpa y cuerdas
            if abs(_tm.hypot(dx + 8, dz - 6) - 22) < 1.5 and dx > -14:
                return _c("#c8a050")
            if -14 < dx < -10 and abs(dz) < 26:
                return _c("#c8a050")
            if -10 < dx < 12 and int(dx) % 4 == 0 and -24 < dz < 18 - (dx + 10) * 0.8:
                return _c("#8a6a3a")
        return base

    c.plane("left", ((0.22, 5.78), (0.62, 0.62), (SCR_Z0 - 8, SCR_Z1 + 8)), cloth)
    # Estandartes rojos en los postes
    for x in (0.0, 5.78):
        def ban(a, b):
            if b < 4 and int(a) % 3 == 1:
                return None
            if 30 < b < 40 and 2 < a < 5:
                return _c("#d8b050")
            return _c("#8a2a2a") if int(a) % 7 else _c("#6a1e1e")

        c.plane("left", ((x + 0.02, x + 0.2), (0.64, 0.64), (110, 170)), ban)
    # Faroles colgados de la viga
    for x in (0.9, 2.2, 3.8, 5.1):
        c.line((x, 0.6, 180), (x, 0.6, 172), "#2a2228")
        c.box(x - 0.06, 0.54, 162, 0.12, 0.12, 10, "#2a2228", t_iron)
        lx, ly = c.P(x, 0.66, 166)
        ImageDraw.Draw(c.img).rectangle([lx - 2, ly - 3, lx + 1, ly + 1], fill=_c("#ffd070"))
        c.glow(x, 0.6, 166, 14, "#ffc060", 120)
    # Barrilitos y velas al pie
    vox(c, _barrel_fn(0.5, 0.8, 0, 22, 0.17, 0.02, staves=10), 0.25, 0.75, 0.55, 1.0, 0, 23)
    vox(c, _barrel_fn(5.5, 0.8, 0, 22, 0.17, 0.02, staves=10), 5.25, 5.75, 0.55, 1.0, 0, 23)
    return c.outline()


def make_drum():
    """Tambor grande (antes la bocina): retumba con los bajos"""
    c = PX(1, 1, 84)
    c.shadow(0.1, 0.1, 0.92, 0.92)
    for (lx, ly) in ((0.24, 0.3), (0.7, 0.26), (0.5, 0.72)):
        c.box(lx, ly, 0, 0.07, 0.07, 12, T_DARK, t_wood)

    def fn(x, y, z):
        if not (12 <= z < 52):
            return None
        dx, dy = (x - 0.5) * 32, (y - 0.5) * 32
        d = _tm.hypot(dx, dy)
        if d > 12:
            return None
        if z >= 51:
            return "#e8d8b0" if d < 11 else "#c8b890"
        n = (dx / max(d, 0.1), dy / max(d, 0.1), 0)
        t = z - 12
        if t < 4 or t > 35:
            return ("#6a4a2a", n)
        # cuerdas en zigzag
        ang = (_tm.atan2(dy, dx) / (2 * _tm.pi) * 12) % 1
        zz = (t - 4) / 31
        if abs(ang - zz) < 0.07 or abs(ang - (1 - zz)) < 0.07:
            return ("#e8dcb8", n)
        return ("#8a2a2a", n)

    vox(c, fn, 0.1, 0.9, 0.1, 0.9, 12, 52)
    # baqueta encima
    c.line((0.3, 0.4, 53), (0.75, 0.6, 58), "#d8c8a0", 2)
    return c.outline()


def make_lectern():
    """Atril del bardo (antes el micrófono): libro de canciones y una vela"""
    c = PX(1, 1, 66)
    c.shadow(0.25, 0.25, 0.8, 0.8)
    c.box(0.34, 0.34, 0, 0.32, 0.32, 3, T_DARK, t_wood)
    c.box(0.45, 0.45, 3, 0.1, 0.1, 36, T_DARK, t_wood)
    c.box(0.24, 0.3, 39, 0.52, 0.42, 3, T_WOOD, t_wood)
    c.box(0.24, 0.3, 42, 0.52, 0.08, 6, T_WOOD, t_wood)
    book = spr(
        ["kkkkkkkkkkkk", "kpppppkppppk", "kpLLppkpLLpk", "kpppppkpppLk", "kpLLLpkpLLpk", "kpppppkppppk", "kkkkkkkkkkkk", ".rrrrrrrrrr."],
        {"k": "#3a2a24", "p": "#efe4c8", "L": "#8a7a6a", "r": "#7a2a2a"},
    )
    c.paste(book, 0.5, 0.52, 44)
    candle = spr([".y.", "yYy", ".w.", ".w.", "bbb"], {"y": "#ff9a30", "Y": "#ffe080", "w": "#f0e6cc", "b": T_BRASS})
    c.paste(candle, 0.7, 0.36, 42)
    return c.outline()


def make_candelabra(k=0):
    """Candelabro de hierro (antes el reflector): con llamas cuando se prende"""
    c = PX(1, 1, 86)
    c.shadow(0.22, 0.22, 0.82, 0.82)
    d = ImageDraw.Draw(c.img)
    for (dx, dy) in ((0.24, 0.0), (-0.14, 0.2), (-0.1, -0.22)):
        d.line([c.P(0.5, 0.5, 8), c.P(0.5 + dx, 0.5 + dy, 0)], fill=_c(T_IRON), width=2)
    d.line([c.P(0.5, 0.5, 4), c.P(0.5, 0.5, 58)], fill=_c("#4a4a54"), width=3)
    d.line([c.P(0.5, 0.5, 4), c.P(0.5, 0.5, 58)], fill=_c("#6a6a74"), width=1)
    # brazos y velas
    tips = [(0.5, 0.5, 66), (0.2, 0.62, 60), (0.8, 0.38, 60)]
    for (x, y, z) in tips[1:]:
        d.line([c.P(0.5, 0.5, 54), c.P(x, y, 54), c.P(x, y, z - 2)], fill=_c(T_IRON), width=2)
    d.line([c.P(0.5, 0.5, 58), c.P(0.5, 0.5, 64)], fill=_c(T_IRON), width=2)
    for (x, y, z) in tips:
        X, Y = c.P(x, y, z)
        X, Y = round(X), round(Y)
        d.rectangle([X - 3, Y, X + 2, Y + 1], fill=_c(T_IRON))
        d.rectangle([X - 1, Y - 8, X + 1, Y - 1], fill=_c("#f0e6cc"))
        d.point((X - 1, Y - 8), fill=_c("#ffffff"))
        d.point((X + 1, Y - 2), fill=_c("#c8b898"))
    img = c.outline()
    if ON:
        for (x, y, z) in tips:
            X, Y = c.P(x, y, z)
            paste_flame(img, round(X), round(Y) - 9, k + int(x * 3), size="S", sparks=False)
    return img


_LET.update({
    "T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
    "B": ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
    "N": ["#...#", "##..#", "#.#.#", "#.#.#", "#..##", "#...#", "#...#"],
    "D": ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
    "L": ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
})


def make_tavern_sign():
    """Letrero colgante de la taberna (antes el de KARAOKE) con dos faroles"""
    c = PX(3, 1, 100)
    c.shadow(0.0, 0.2, 3.0, 0.9, 50)
    for x in (0.2, 2.7):
        c.box(x, 0.45, 0, 0.12, 0.12, 92, T_DARK, t_wood)
    c.box(0.1, 0.45, 90, 2.8, 0.12, 6, T_DARK, t_wood)
    for x in (0.7, 2.3):
        c.line((x, 0.57, 90), (x, 0.57, 80), "#2a2228")
    c.box(0.45, 0.46, 40, 2.1, 0.1, 40, T_WOOD, t_wood)

    def board(a, b):
        u = a / 32
        W = 2.1 * 32
        if b < 3 or b > 37 or a < 3 or a > W - 3:
            return _sh(_c(T_DARK), 0.9)
        txt = "TABERNA"
        lw = len(txt) * 8 - 2
        lx0 = (W - lw) / 2
        ly0 = (40 - 14) / 2
        if lx0 <= a < lx0 + lw and ly0 <= b < ly0 + 14:
            k = int((a - lx0) // 8)
            i = int(((a - lx0) % 8) // 1.2) if (a - lx0) % 8 < 6 else 9
            j = int(6 - (b - ly0) // 2)
            if i < 5 and 0 <= j < 7 and _LET[txt[k]][j][i] == "#":
                return _c("#f0d080") if ON else _c("#d8b060")
        return None

    c.plane("left", ((0.45, 2.55), (0.56, 0.56), (40, 80)), board)
    # faroles en los postes
    for x in (0.2, 2.7):
        c.box(x - 0.02, 0.58, 56, 0.16, 0.14, 12, "#2a2228", t_iron)
        lx, ly = c.P(x + 0.06, 0.72, 62)
        ImageDraw.Draw(c.img).rectangle([lx - 2, ly - 3, lx + 1, ly + 2], fill=_c("#ffd070" if ON else "#6a5a3a"))
        if ON:
            c.glow(x + 0.06, 0.7, 62, 16, "#ffc060", 140)
    return c.outline()


def make_harp():
    """Arpa de las canciones (antes la rockola): aquí se piden las canciones"""
    c = PX(1, 1, 92)
    c.shadow(0.1, 0.1, 0.92, 0.92)
    c.box(0.2, 0.3, 0, 0.6, 0.4, 10, T_DARK, t_wood)
    c.box(0.18, 0.28, 10, 0.64, 0.44, 3, T_WOOD, t_wood)
    img = c.img
    d = ImageDraw.Draw(img)
    bx, by = c.P(0.5, 0.5, 13)
    bx, by = round(bx), round(by)
    GOLD_D, GOLD_L, WOOD_D = _c("#8a6a2a"), _c("#e0b850"), _c("#6a3a20")
    # columna (izquierda), caja de resonancia (diagonal) y cuello curvo (arriba)
    for t in range(0, 62):
        d.point((bx - 13, by - t), fill=GOLD_D)
        d.point((bx - 12, by - t), fill=GOLD_L)
        d.point((bx - 11, by - t), fill=GOLD_D)
    for t in range(0, 48):
        x = bx - 9 + int(t * 0.42)
        y = by - t
        for w in range(4):
            d.point((x + w, y), fill=WOOD_D if w in (0, 3) else _c("#9a5a30"))
    for k in range(-13, 14):
        y = by - 62 + int(10 * (1 - _tm.cos((k + 13) / 26 * _tm.pi * 1.2)) / 2) + int(abs(k) * 0.25)
        d.point((bx + k, y), fill=GOLD_L)
        d.point((bx + k, y + 1), fill=GOLD_D)
    # cuerdas (del cuello a la caja)
    for k in range(-10, 9, 2):
        top = by - 62 + int(10 * (1 - _tm.cos((k + 13) / 26 * _tm.pi * 1.2)) / 2) + int(abs(k) * 0.25) + 2
        bot = by - max(0, int((k + 9) / 0.42))
        for y in range(top, min(bot, by - 2)):
            d.point((bx + k, y), fill=_c("#f4ecd0") if (y + k) % 5 else _c("#c8b890"))
    return c.outline()


VEL = "#8a2a2a"


def _booth(r, only_back=False):
    """Banca de taberna con respaldo alto y cojín (antes el sillón)"""
    w, d = (1, 2) if r % 2 else (2, 1)
    c = PX(w, d, 58)
    if not only_back:
        c.shadow(0.0, 0.0, w, d, 60)
    back = {0: (0.04, 0.04, w - 0.08, 0.2), 1: (0.04, 0.04, 0.2, d - 0.08), 2: (0.04, d - 0.24, w - 0.08, 0.2), 3: (w - 0.24, 0.04, 0.2, d - 0.08)}[r]
    seat = {0: (0.04, 0.24, w - 0.08, d - 0.28), 1: (0.24, 0.04, w - 0.28, d - 0.08), 2: (0.04, 0.04, w - 0.08, d - 0.28), 3: (0.04, 0.04, w - 0.28, d - 0.08)}[r]

    def draw_back():
        x, y, sx, sy = back
        c.box(x, y, 0, sx, sy, 44, T_WOOD, t_wood)
        c.box(x - 0.02, y - 0.02, 44, sx + 0.04, sy + 0.04, 4, T_DARK, t_wood)

    def draw_seat():
        x, y, sx, sy = seat
        c.box(x, y, 0, sx, sy, 13, T_DARK, t_wood)
        c.box(x + 0.04, y + 0.04, 13, sx - 0.08, sy - 0.08, 5, VEL, t_plain)
        if r % 2 == 0:
            for ax in (0.0, w - 0.12):
                c.box(ax, 0.04, 0, 0.12, d - 0.08, 24, T_DARK, t_wood)
        else:
            for ay in (0.0, d - 0.12):
                c.box(0.04, ay, 0, w - 0.08, 0.12, 24, T_DARK, t_wood)

    if only_back:
        draw_back()
    elif r in (0, 1):
        draw_back()
        draw_seat()
    else:
        draw_seat()
        draw_back()
    return c.outline()


def save_anim(name, make):
    """Apagado y 4 cuadros prendido (_on, _on_a1…_a3), en las 4 vistas"""
    global ON
    for on, k in [(False, 0)] + [(True, k) for k in range(4)]:
        ON = on
        img = make(k)
        for r in range(4):
            out = img.transpose(Image.FLIP_LEFT_RIGHT) if r % 2 else img
            save(out, f"{name}_{r}" + ("_on" if on else "") + (f"_a{k}" if on and k else ""))
    ON = False


save4("kr_screen", make_t_screen)
save4("kr_speaker", make_drum)
save4("kr_mic", make_lectern)
save_anim("kr_spot", make_candelabra)
save4("kr_sign", make_tavern_sign, toggle=True)
save4("kr_jukebox", make_harp)
save4("kr_table", make_small_table)
for _r in range(4):
    save(_booth(_r), f"kr_sofa_{_r}")
    if _r >= 2:
        save(_booth(_r, True), f"kr_sofa_{_r}_front")
save4("tv_barrel", make_barrel)
save4("tv_kegs", make_kegs)
save4("tv_barrel_tap", make_barrel_tap)
save4("tv_table", make_round_table)
save4("tv_stool", make_stool)
save4("tv_bench", make_bench)
save4("tv_bar", make_bar)
save4("tv_shelf", make_shelf)
save4("tv_cupboard", make_cupboard)
save4("tv_crate", make_crate)
print("taberna lista")
