# Terreno con niveles: las caras de los acantilados (izquierda y derecha, con su
# orilla de pasto) y las escaleras de piedra que suben un nivel. Se ejecuta DENTRO
# de tools/hotel-art.py al final (usa PX de mine-px.py y save).
# Una casilla mide 64×32 (rombo); un nivel sube 32 pixeles.

CLIFF_LV = 32


def _rock_cells(seed):
    """Puntos de las piedras, repetidos cada 32×32 (para que las caras empaten)"""
    pts = []
    for i in range(9):
        hsh = (seed * 7919 + i * 104729) * 2654435761 & 0xFFFFFFFF
        pts.append(((hsh & 31) + 0.5, ((hsh >> 8) & 31) + 0.5, (hsh >> 16) & 3))
    return pts


def _cliff_face(side, lip, palette):
    """Cara de un nivel: 32 de ancho × 48 de alto (paralelogramo). side: l o r.
    Roca natural: piedras irregulares (celdas) con luz arriba-izquierda."""
    W, H = 32, 16 + CLIFF_LV
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    p = img.load()
    shades, ink = palette[:4], palette[4]
    pts = _rock_cells(5)
    slope = 0.5 if side == "l" else -0.5

    def cell(u, v):
        best = []
        for px, py, k in pts:
            for ox in (-32, 0, 32):
                for oy in (-32, 0, 32):
                    du = u - (px + ox)
                    dx, dy = du, (v - (py + oy)) + slope * du  # distancia en pantalla: piedras redondas
                    best.append((dx * dx + dy * dy, px + ox, py + oy, k))
        best.sort()
        return best[0], best[1]

    for x in range(W):
        top = x / 2 if side == "l" else 16 - x / 2
        for y in range(H):
            v = y - top
            if v < 0 or v >= CLIFF_LV:
                continue
            u = x  # la textura sigue la pantalla: empata entre casillas vecinas
            (d0, cx, cy, k), (d1, *_r) = cell(u, v)
            edge = d1 ** 0.5 - d0 ** 0.5
            if edge < 1.1:
                col = ink
            else:
                si = 1 + (k % 2)
                rx, ry = u - cx, v - cy
                if edge < 2.2 and (rx < 0 or ry < 0):
                    si = 0  # borde con luz
                elif edge < 2.2:
                    si = 3  # borde en sombra
                n = ((x * 73856093) ^ (y * 19349663)) & 63
                if n < 4:
                    si = min(3, si + 1)
                col = shades[si]
            if v > CLIFF_LV - 5 and col != ink:
                col = tuple(int(c * 0.78) for c in col[:3]) + (255,)
            p[x, y] = col
    if lip:
        g0, g1, g2 = hexc("#4f9a3e"), hexc("#6ab84a"), hexc("#2e6a2e")
        for x in range(W):
            top = x / 2 if side == "l" else 16 - x / 2
            hh = (x * 2654435761 >> 7) % 5
            hang = 4 + (hh if hh < 3 else 1)
            if x % 9 in (3, 4):
                hang += 3  # mechones que cuelgan
            for k in range(hang + 1):
                y = int(top + k)
                if 0 <= y < H:
                    p[x, y] = g1 if k <= 1 else (g0 if k < hang else g2)
            y = int(top + hang + 1)
            if 0 <= y < H:
                p[x, y] = ink
    return img


# luz, piedra a, piedra b, sombra, juntas
_CL = (hexc("#c9b496"), hexc("#a8927a"), hexc("#9a8470"), hexc("#6e5c4c"), hexc("#3a2e28"))
_CR = (hexc("#9a8670"), hexc("#7c6a58"), hexc("#705e4e"), hexc("#4e4036"), hexc("#2a201c"))
save(_cliff_face("l", False, _CL), "cliff_l")
save(_cliff_face("l", True, _CL), "cliff_l_top")
save(_cliff_face("r", False, _CR), "cliff_r")
save(_cliff_face("r", True, _CR), "cliff_r_top")


_LIT = {"top": 1.08, "left": 0.9, "right": 0.7}


def _hh(*v):
    h = 2166136261
    for x in v:
        h = ((h ^ (int(x) & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    return h


def _f(col, k):
    c = hexc(col) if isinstance(col, str) else col
    return tuple(max(0, min(255, int(v * k))) for v in c[:3]) + (255,)


# Cada estilo: (escalones de una corta, textura(face, a, b, sz) → color)
def _st_piedra(face, a, b, sz):
    base = _f("#a8a49c", _LIT[face])
    if face == "top":
        return _f(base, 1.0 - (_hh(a // 5, b // 5) % 3) * 0.04)
    if b > sz - 1.5:
        return _f(base, 1.25)
    if int(a) % 11 == 0 or b < 1:
        return _f(base, 0.62)
    return _f(base, 0.92 + (_hh(a // 11, 7) % 4) * 0.04)


def _st_madera(face, a, b, sz):
    if face == "top":
        base = _f("#b5824a", _LIT[face])
        if int(b) % 5 == 0:
            return _f(base, 0.72)
        return _f(base, 0.94 + (_hh(b // 5, a // 9) % 3) * 0.04)
    base = _f("#7c5232", _LIT[face])
    if b > sz - 1.5:
        return _f(base, 1.3)
    if int(a) in (2, 3) or int(a) % 30 in (29, 0):
        return _f("#4a3020", _LIT[face])  # largueros
    return _f(base, 0.95 + (_hh(a // 3) % 3) * 0.04)


def _st_troncos(face, a, b, sz):
    if face == "top":
        base = _f("#8a6440", _LIT[face])
        n = _hh(a, b) % 23
        if n < 2:
            return _f(base, 0.7)
        if n == 3:
            return _f("#5aa04a", 1.0)
        return base
    # el frente de cada escalón es un tronco acostado (con su veta)
    base = _f("#6b4428", _LIT[face])
    if b > sz - 6:
        if b > sz - 1.5:
            return _f(base, 1.35)
        return _f(base, 1.08 if int(b) % 3 else 0.86)
    return _f("#5a3c26", _LIT[face] * (0.85 + (_hh(a // 4, b // 4) % 3) * 0.06))


def _st_roca(face, a, b, sz):
    base = _f("#9a8470", _LIT[face])
    cx, cy = int(a // 9), int(b // 6)
    if face == "top":
        return _f(base, 0.92 + (_hh(cx, cy, 3) % 4) * 0.05)
    if (a + (cy % 2) * 4) % 9 < 1 or b % 6 < 1:
        return _f(base, 0.55)
    if b > sz - 1.5:
        return _f(base, 1.25)
    return _f(base, 0.84 + (_hh(cx, cy) % 5) * 0.05)


def _st_musgo(face, a, b, sz):
    if face == "top":
        n = _hh(a // 3, b // 3, 9) % 10
        if n < 6:
            return _f(("#4f9a3e", "#6ab84a", "#3e7a34")[n % 3], 1.0)
        return _f("#9a978e", _LIT[face])
    if b > sz - 3 and _hh(a // 2, 5) % 3:
        return _f("#4f9a3e", 0.9 if b < sz - 1 else 1.1)  # musgo que cuelga
    return _st_piedra(face, a, b, sz)


def _st_marmol(face, a, b, sz):
    if face == "top":
        base = _f("#ece6dc", _LIT[face])
        if (a + b * 0.6) % 23 < 0.8:
            return _f(base, 0.86)  # vetas
        return base
    base = _f("#d8d0c2", _LIT[face])
    if b > sz - 1.5:
        return _f("#d8b24a", 1.1)  # filo dorado
    if b < 1:
        return _f(base, 0.7)
    return base


def _st_sendero(face, a, b, sz):
    if face == "top":
        base = _f("#5aa04a", _LIT[face])
        n = _hh(a, b, 4) % 13
        return _f(base, 0.86) if n < 2 else (_f(base, 1.12) if n == 2 else base)
    base = _f("#7a5a3a", _LIT[face])
    if b > sz - 2:
        return _f("#4f9a3e", _LIT[face])
    n = _hh(a // 2, b // 2) % 17
    return _f("#9a8a78", _LIT[face]) if n == 0 else base


STAIRS = [
    ("piedra", 4, _st_piedra),
    ("madera", 4, _st_madera),
    ("troncos", 3, _st_troncos),
    ("roca", 3, _st_roca),
    ("musgo", 4, _st_musgo),
    ("marmol", 6, _st_marmol),
    ("sendero", 8, _st_sendero),
]


def make_stairs(d, n, tex, z0=0, z1=CLIFF_LV):
    """Escalones que suben de z0 a z1 hacia d (0: −x, 1: −y, 2: +x, 3: +y). Sin contorno
    a los lados: puestas una junto a otra se ven como una sola escalera ancha."""
    c = PX(1, 1, 44)
    order = range(n - 1, -1, -1) if d in (0, 1) else range(n)
    for k in order:
        t0 = k / n
        sz = z0 + (k + 1) * (z1 - z0) / n
        fn = lambda face, a, b, base, sz=sz: tex(face, a, b, sz)
        if d == 0:
            c.box(1 - (k + 1) / n, 0, 0, 1 / n, 1, sz, "#808080", fn, ink=False, rim=False)
        elif d == 2:
            c.box(t0, 0, 0, 1 / n, 1, sz, "#808080", fn, ink=False, rim=False)
        elif d == 1:
            c.box(0, 1 - (k + 1) / n, 0, 1, 1 / n, sz, "#808080", fn, ink=False, rim=False)
        else:
            c.box(0, t0, 0, 1, 1 / n, sz, "#808080", fn, ink=False, rim=False)
    return c.img


def make_ladder(d):
    """Escalera de mano recargada en el acantilado de adelante"""
    c = PX(1, 1, 44)

    def at(t, w, z):
        # t: hacia donde sube (0…1); w: a lo ancho (0…1)
        if d == 0:
            return (1 - t, w, z)
        if d == 2:
            return (t, w, z)
        if d == 1:
            return (w, 1 - t, z)
        return (w, t, z)

    ink, wood, lite = "#3a2416", "#9a6a3a", "#c8955a"
    c.shadow(*(lambda p, q: (min(p[0], q[0]), min(p[1], q[1]), max(p[0], q[0]), max(p[1], q[1])))(at(0.3, 0.25, 0), at(0.9, 0.75, 0)), a=50)
    for w in (0.3, 0.7):
        c.line(at(0.42, w, 0), at(0.98, w, CLIFF_LV + 6), ink, 3)
    for z in range(4, CLIFF_LV + 2, 6):
        t = 0.42 + 0.56 * z / (CLIFF_LV + 6)
        c.line(at(t, 0.3, z), at(t, 0.7, z), ink, 3)
        c.line(at(t, 0.3, z), at(t, 0.7, z), lite, 1)
    for w in (0.3, 0.7):
        c.line(at(0.42, w, 0), at(0.98, w, CLIFF_LV + 6), wood, 1)
    return c.img


for _d in range(4):
    for _id, _n, _tex in STAIRS:
        save(make_stairs(_d, _n, _tex), f"ramp_{_id}_{_d}")
        _hn = max(2, _n // 2)
        save(make_stairs(_d, _hn, _tex, 0, CLIFF_LV // 2), f"ramp_{_id}_{_d}_a")
        save(make_stairs(_d, _hn, _tex, CLIFF_LV // 2, CLIFF_LV), f"ramp_{_id}_{_d}_b")
    save(make_ladder(_d), f"ramp_mano_{_d}")
print("terreno listo")
