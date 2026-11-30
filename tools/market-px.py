# Puestos del mercado de Zedria (2×1): cada uno con su forma según lo que vende.
# Fruta (toldo a rayas), panadería (caseta con tejas y chimenea), pescadería (hielo
# y pescados colgados), tienda de pesca (cañas y red), semillería (costales y
# macetas), carreta del mercader (lona y ruedas), tienda de la sastre (pabellón con
# telas y maniquí), pociones, armería (fragua) y florería.
# Se ejecuta DENTRO de tools/hotel-art.py (al final): usa PX, vox, _barrel_fn, _icon,
# save4, t_wood, t_brick, t_iron… (todo con prefijo _mk para no pisar nombres).
import math as _mkm

_MK_WOOD = "#8a5a36"
_MK_WOOD_D = "#5e3c24"
_MK_WOOD_L = "#b07c48"


def _mkh(*v):
    h = 2166136261
    for x in v:
        h = ((h ^ (int(x) & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    return h


def _mkc(col, k=1.0):
    c = hexc(col) if isinstance(col, str) else col
    return tuple(max(0, min(255, int(v * k))) for v in c[:3]) + (255,)


# ── piezas ──
def _mk_post(c, x, y, h, col=_MK_WOOD_D):
    c.box(x, y, 0, 0.07, 0.07, h, col, t_wood)


def _mk_counter(c, x0, y0, x1, y1, h, col=_MK_WOOD, front=None):
    c.box(x0, y0, 0, x1 - x0, y1 - y0, h, col, t_wood)
    if front:
        # tela al frente del mostrador (con su orilla de flecos)
        def fn(a, b, front=front):
            if b < 2 and int(a) % 3 == 0:
                return None
            return _mkc(front, 0.92 if int(a // 8) % 2 else 1.0)

        c.plane("left", ((x0 + 0.02, x1 - 0.02), (y1, y1), (h * 0.25, h - 1)), fn)


def _mk_awning(c, x0, x1, yb, yf, zb, zf, cols, sw=0.25, val=6, side=True):
    """Toldo inclinado (de atrás arriba a adelante abajo) a rayas, con faldón festoneado"""
    n = max(1, round((x1 - x0) / sw))
    w = (x1 - x0) / n
    for i in range(n):
        xa, xb = x0 + i * w, x0 + (i + 1) * w
        col = cols[i % len(cols)]
        c.poly([(xa, yb, zb), (xb, yb, zb), (xb, yf, zf), (xa, yf, zf)], _mkc(col, 1.04), ink=None)
        # pliegue: una línea más clara a media raya
        c.line(((xa + xb) / 2, yb, zb), ((xa + xb) / 2, yf, zf), _mkc(col, 1.16))
    # Faldón del frente con festón (medias lunas)
    def fval(a, b):
        k = int(a // (w * 32))
        fr = (a % (w * 32)) / (w * 32)
        cut = 3.2 * (1 - _mkm.sin(_mkm.pi * fr))
        if b < cut:
            return None
        col = _mkc(cols[k % len(cols)], 0.9)
        return _mkc(col, 1.12) if b > val - 1.2 else col

    c.plane("left", ((x0, x1), (yf, yf), (zf - val, zf)), fval)
    if side:
        # faldón de la orilla derecha (sigue la inclinación)
        def fside(a, b):
            # a: desde el frente hacia atrás (px), b: altura desde zf-val
            y = yf - a / 32
            ztop = zf + (zb - zf) * (yf - y) / max(1e-6, (yf - yb))
            z = zf - val + b
            if z > ztop or z < ztop - val:
                return None
            return _mkc(cols[(n - 1) % len(cols)], 0.72)

        c.plane("right", ((x1, x1), (yb, yf), (zf - val, zb)), fside)
    # Orillas en tinta
    c.line((x0, yf, zf), (x1, yf, zf), "#3a2a24")
    c.line((x1, yb, zb), (x1, yf, zf), "#3a2a24")


def _mk_tiles(c, x0, x1, yb, yf, zb, zf, col, rows=6, ridge="#5a2a22"):
    """Techo de tejas inclinado (con hileras y su sombra)"""
    for r in range(rows):
        ta, tb = r / rows, (r + 1) / rows
        ya, za = yb + (yf - yb) * ta, zb + (zf - zb) * ta
        yb2, zb2 = yb + (yf - yb) * tb, zb + (zf - zb) * tb
        c.poly([(x0, ya, za), (x1, ya, za), (x1, yb2, zb2), (x0, yb2, zb2)], _mkc(col, 1.0 - (r % 2) * 0.06), ink=None)
        c.line((x0, yb2, zb2), (x1, yb2, zb2), _mkc(col, 0.62))
        # tejas sueltas (verticales)
        k = 0
        x = x0 + (0.06 if r % 2 else 0.0)
        while x < x1:
            c.line((x, ya, za), (x, yb2, zb2), _mkc(col, 0.78))
            x += 0.125
            k += 1
    c.line((x0, yb, zb), (x1, yb, zb), ridge, 2)
    c.line((x0, yf, zf), (x1, yf, zf), _mkc(col, 0.5))
    c.line((x1, yb, zb), (x1, yf, zf), _mkc(col, 0.5))


def _mk_dot(c, x, y, z, col, r=1.6, hi=True):
    sx, sy = c.P(x, y, z)
    d = ImageDraw.Draw(c.img)
    d.ellipse([sx - r, sy - r, sx + r, sy + r], fill=_mkc(col), outline=_mkc(col, 0.6))
    if hi and r >= 1.5:
        d.point((round(sx - r * 0.4), round(sy - r * 0.4)), fill=_mkc(col, 1.45))


def _mk_pile(c, x0, x1, y0, y1, z, cols, r=1.7, layers=2, seed=1):
    """Montón de frutas (o lo que sea redondito) sobre una superficie"""
    for L in range(layers):
        inset = L * 0.06
        y = y0 + inset
        j = 0
        while y < y1 - inset:
            x = x0 + inset + (0.04 if j % 2 else 0)
            while x < x1 - inset:
                k = _mkh(int(x * 100), int(y * 100), seed, L) % len(cols)
                _mk_dot(c, x, y, z + L * r * 1.4 + r, cols[k], r)
                x += r * 2.2 / 32
            y += r * 2.0 / 32
            j += 1


def _mk_crate(c, x, y, sx, sy, h, z=0, col=_MK_WOOD_L, goods=None, tilt=False):
    c.box(x, y, z, sx, sy, h, col, t_wood)
    if goods:
        _mk_pile(c, x + 0.03, x + sx - 0.03, y + 0.03, y + sy - 0.03, z + h, goods, layers=2, seed=int(x * 50 + y * 7))


def _mk_sign(c, x, y, z, icon, board="#c9a06b", side="left"):
    """Letrero colgando de un brazo, con su dibujito"""
    c.line((x, y, z + 8), (x + 0.22, y, z + 8), _MK_WOOD_D, 2)
    c.line((x + 0.08, y, z + 8), (x + 0.08, y, z + 3), "#2a1a12")
    c.line((x + 0.2, y, z + 8), (x + 0.2, y, z + 3), "#2a1a12")
    c.box(x + 0.04, y, z - 12, 0.2, 0.03, 15, board, t_wood)
    c.paste(icon, x + 0.14, y + 0.03, z - 10, 0.5, 1.0)


def _mk_barrel(c, cx, cy, h=26, r=0.16, top=None, seed=3):
    vox(c, _barrel_fn(cx, cy, 0, h, r, 0.025), cx - r - 0.05, cx + r + 0.05, cy - r - 0.05, cy + r + 0.05, 0, h + 1)
    if top:
        _mk_pile(c, cx - r + 0.03, cx + r - 0.03, cy - r + 0.03, cy + r - 0.03, h, top, r=1.6, layers=2, seed=seed)


def _mk_sack(c, x, y, col="#c8a878", seed_col=None, h=14):
    """Costal de yute (abierto, con lo que trae asomándose)"""
    sx, sy = c.P(x, y, 0)
    d = ImageDraw.Draw(c.img)
    w = 9
    d.polygon([(sx - w, sy), (sx - w + 1, sy - h + 3), (sx - w + 3, sy - h), (sx + w - 3, sy - h), (sx + w - 1, sy - h + 3), (sx + w, sy)], fill=_mkc(col), outline=INKC)
    d.line([(sx - w + 3, sy - h + 4), (sx + w - 3, sy - h + 4)], fill=_mkc(col, 0.7))
    for k in range(3):
        d.point((sx - 4 + k * 4, sy - 5 + (k % 2)), fill=_mkc(col, 0.8))
    if seed_col:
        d.ellipse([sx - w + 3, sy - h - 2, sx + w - 3, sy - h + 3], fill=_mkc(seed_col), outline=_mkc(seed_col, 0.6))
        for k in range(4):
            d.point((sx - 3 + k * 2, sy - h - (k % 2)), fill=_mkc(seed_col, 1.35))


def _mk_pot(c, x, y, z, leaf="#4f9a3e", bloom=None, pot="#b8643a"):
    sx, sy = c.P(x, y, z)
    d = ImageDraw.Draw(c.img)
    d.polygon([(sx - 4, sy - 6), (sx + 4, sy - 6), (sx + 3, sy), (sx - 3, sy)], fill=_mkc(pot), outline=INKC)
    d.line([(sx - 4, sy - 6), (sx + 4, sy - 6)], fill=_mkc(pot, 1.25))
    d.ellipse([sx - 5, sy - 13, sx + 5, sy - 5], fill=_mkc(leaf), outline=_mkc(leaf, 0.55))
    d.point((sx - 2, sy - 11), fill=_mkc(leaf, 1.3))
    if bloom:
        for k, (ox, oy) in enumerate(((-2, -11), (2, -12), (0, -9), (3, -9))):
            d.rectangle([sx + ox - 1, sy + oy - 1, sx + ox, sy + oy], fill=_mkc(bloom if k % 2 == 0 else "#f4e08a"))


def _mk_bottle(c, x, y, z, col, tall=10):
    sx, sy = c.P(x, y, z)
    d = ImageDraw.Draw(c.img)
    d.rectangle([sx - 1, sy - tall, sx, sy - tall + 3], fill=_mkc("#d8d0c0"), outline=INKC)
    d.ellipse([sx - 3, sy - tall + 3, sx + 3, sy], fill=_mkc(col), outline=INKC)
    d.point((sx - 1, sy - tall + 5), fill=(255, 255, 255, 255))


def _mk_fish(c, x, y, z, col="#8ab4c8", vert=False):
    """Un pescadito (acostado sobre el hielo o colgando)"""
    sx, sy = c.P(x, y, z)
    d = ImageDraw.Draw(c.img)
    if vert:
        d.ellipse([sx - 2, sy, sx + 2, sy + 9], fill=_mkc(col), outline=INKC)
        d.polygon([(sx, sy + 8), (sx - 3, sy + 12), (sx + 3, sy + 12)], fill=_mkc(col, 0.8), outline=INKC)
        d.point((sx, sy + 2), fill=INKC)
        d.line([(sx, sy - 3), (sx, sy)], fill=_mkc("#c8b890"))
    else:
        d.ellipse([sx - 5, sy - 2, sx + 3, sy + 2], fill=_mkc(col), outline=INKC)
        d.polygon([(sx + 3, sy), (sx + 6, sy - 3), (sx + 6, sy + 3)], fill=_mkc(col, 0.8), outline=INKC)
        d.point((sx - 3, sy - 1), fill=INKC)
        d.line([(sx - 2, sy - 1), (sx + 1, sy - 1)], fill=_mkc(col, 1.3))


def _mk_loaf(c, x, y, z, kind=0):
    sx, sy = c.P(x, y, z)
    d = ImageDraw.Draw(c.img)
    if kind == 0:
        d.ellipse([sx - 5, sy - 5, sx + 5, sy + 1], fill=_mkc("#c8823a"), outline=INKC)
        d.line([(sx - 3, sy - 3), (sx - 1, sy - 1)], fill=_mkc("#f0c070"))
        d.line([(sx + 1, sy - 4), (sx + 3, sy - 2)], fill=_mkc("#f0c070"))
    elif kind == 1:
        d.ellipse([sx - 4, sy - 4, sx + 4, sy + 1], fill=_mkc("#e0a050"), outline=INKC)
        d.point((sx - 1, sy - 3), fill=_mkc("#fbe0a0"))
    else:
        d.line([(sx - 7, sy + 1), (sx + 7, sy - 5)], fill=INKC, width=5)
        d.line([(sx - 6, sy), (sx + 6, sy - 5)], fill=_mkc("#d89048"), width=3)
        for k in range(3):
            d.point((sx - 3 + k * 4, sy - 2 - k * 2), fill=_mkc("#f4c878"))


# ── iconitos de los letreros ──
_MKI = {"k": INKC}
_MK_ICON_APPLE = _icon([".kk.", "kRRk", "RRRR", "RRRR", ".RR."], {**_MKI, "R": "#d83a2a"})
_MK_ICON_BREAD = _icon([".kkkkk.", "kBBBBBk", "kBYBYBk", "kBBBBBk", ".kkkkk."], {**_MKI, "B": "#c8823a", "Y": "#f0c070"})
_MK_ICON_FISH = _icon(["..kkk..k", ".kFFFkkF", "kFkFFFFk", ".kFFFkkF", "..kkk..k"], {**_MKI, "F": "#6ab0d8"})
_MK_ICON_HOOK = _icon(["..k.", "..k.", "..k.", "k.k.", "kkk."], {**_MKI})
_MK_ICON_SPROUT = _icon(["G.G", "GGG", ".k.", "kkk"], {**_MKI, "G": "#5aa84a"})
_MK_ICON_LAMP = _icon([".k.", "kYk", "kYk", "kkk"], {**_MKI, "Y": "#f6d06a"})
_MK_ICON_SPOOL = _icon(["kkkkk", ".RRR.", ".RRR.", ".RRR.", "kkkkk"], {**_MKI, "R": "#c83a6a"})
_MK_ICON_POTION = _icon([".k.", ".k.", "kPk", "PPP", "kPk"], {**_MKI, "P": "#a85ae0"})
_MK_ICON_SHIELD = _icon(["kkkkk", "kRWRk", "kWRWk", ".kRk.", "..k.."], {**_MKI, "R": "#c83a3a", "W": "#e8e0d0"})
_MK_ICON_FLOWER = _icon([".P.", "PYP", ".P.", ".G."], {**_MKI, "P": "#e86a9a", "Y": "#f4d04a", "G": "#4f9a3e"})


def _mk_base(c, posts_h, awn=True):
    """Lo común: sombra, postes de las 4 esquinas"""
    c.shadow(0.0, 0.0, 2.0, 1.0, 60)
    for (x, y) in ((0.06, 0.08), (1.87, 0.08)):
        _mk_post(c, x, y, posts_h)


def _mk_front_posts(c, h):
    for x in (0.06, 1.87):
        _mk_post(c, x, 0.86, h)


# ═══════════════ los puestos ═══════════════
def make_fruit():
    c = PX(2, 1, 110)
    _mk_base(c, 70)
    # repisa de atrás con canastas
    c.box(0.12, 0.1, 0, 1.76, 0.22, 30, _MK_WOOD_D, t_wood)
    _mk_pile(c, 0.16, 0.9, 0.12, 0.3, 30, ["#e8c040", "#f08a3c"], seed=2)
    _mk_pile(c, 1.0, 1.84, 0.12, 0.3, 30, ["#7cc25a", "#a6d65a"], seed=3)
    # mostrador con cajones inclinados de fruta
    _mk_counter(c, 0.1, 0.45, 1.6, 0.92, 18)
    for i, goods in enumerate((["#d83a2a", "#e85a3a"], ["#f08a3c", "#f6a040"], ["#8a3ab0", "#6a2a90"], ["#e8d040", "#d8c030"], ["#7cc25a", "#5aa040"])):
        _mk_crate(c, 0.12 + i * 0.29, 0.48, 0.27, 0.42, 6, z=18, col=_MK_WOOD_L, goods=goods)
    # barril de manzanas al lado
    _mk_barrel(c, 1.8, 0.7, 24, 0.15, top=["#d83a2a", "#c82a2a", "#e8c040"], seed=9)
    _mk_front_posts(c, 62)
    _mk_awning(c, 0.0, 2.0, 0.05, 1.12, 82, 62, ["#d8382c", "#f2ece0"])
    _mk_sign(c, 1.93, 0.95, 70, _MK_ICON_APPLE)
    return c.outline()


def make_bread():
    c = PX(2, 1, 116)
    _mk_base(c, 64)
    # caseta: pared de atrás de tablas y lados
    c.box(0.06, 0.06, 0, 1.88, 0.1, 64, _MK_WOOD, t_wood)
    c.box(1.82, 0.06, 0, 0.12, 0.9, 64, _MK_WOOD_D, t_wood)
    # repisas con pan
    for z in (28, 44):
        c.box(0.12, 0.16, z, 1.66, 0.14, 3, _MK_WOOD_L, t_wood)
        for i in range(7):
            _mk_loaf(c, 0.22 + i * 0.22, 0.24, z + 3, i % 2)
    # mostrador con canastas de pan
    _mk_counter(c, 0.1, 0.52, 1.8, 0.92, 20, front="#e8dcc0")
    for i in range(4):
        cx = 0.3 + i * 0.4
        c.box(cx - 0.14, 0.58, 20, 0.28, 0.28, 4, "#c8a060", t_wood)
        for k in range(3):
            _mk_loaf(c, cx - 0.06 + k * 0.06, 0.66 + k * 0.05, 24, (i + k) % 3)
    # costal de harina
    _mk_sack(c, 0.2, 0.97, "#e8e0d0", "#f8f4ec", 14)
    _mk_front_posts(c, 66)
    # techo de tejas rojas y chimenea
    c.box(1.5, 0.12, 84, 0.18, 0.18, 22, "#8a7a70", t_brick)
    _mk_tiles(c, -0.04, 2.04, 0.02, 1.1, 90, 64, "#b8443a", rows=6)
    c.puff(1.6, 0.2, 112, 3, 0)
    c.puff(1.52, 0.18, 118, 2, 1)
    _mk_sign(c, 1.93, 0.98, 68, _MK_ICON_BREAD)
    return c.outline()


def make_fish():
    c = PX(2, 1, 110)
    _mk_base(c, 70)
    c.box(0.12, 0.1, 0, 1.76, 0.18, 22, _MK_WOOD_D, t_wood)
    # mostrador con cama de hielo y pescados
    _mk_counter(c, 0.1, 0.42, 1.75, 0.92, 18, col="#6a7a88")

    def ice(face, a, b, base):
        if face != "top":
            return base
        k = _mkh(int(a // 3), int(b // 3)) % 7
        return _mkc("#e8f6fc" if k == 0 else ("#b8e0f0" if k < 3 else "#cfeaf6"))

    c.box(0.13, 0.45, 18, 1.59, 0.44, 4, "#cfeaf6", ice)
    cols = ("#8ab4c8", "#c87a6a", "#9ab8a0", "#d8a080", "#7a9ab8")
    for i in range(6):
        for j in range(2):
            _mk_fish(c, 0.3 + i * 0.25, 0.56 + j * 0.2, 22, cols[(i + j) % 5])
    # barril con pescados
    _mk_barrel(c, 1.84, 0.72, 22, 0.13)
    _mk_fish(c, 1.84, 0.72, 25, "#8ab4c8", True)
    _mk_front_posts(c, 62)
    # pescados colgados del frente
    c.line((0.1, 0.9, 58), (1.9, 0.9, 58), _MK_WOOD_D, 2)
    for i in range(5):
        _mk_fish(c, 0.35 + i * 0.32, 0.9, 58 - 1, cols[i % 5], True)
    _mk_awning(c, 0.0, 2.0, 0.05, 1.1, 82, 62, ["#3a6ab8", "#2e5aa0"], sw=0.5)
    _mk_sign(c, 1.93, 0.95, 72, _MK_ICON_FISH)
    return c.outline()


def make_tackle():
    c = PX(2, 1, 112)
    _mk_base(c, 72)
    c.box(0.12, 0.1, 0, 1.76, 0.12, 50, _MK_WOOD, t_wood)
    # cañas recargadas en la pared
    for i in range(6):
        x = 0.25 + i * 0.22
        c.line((x, 0.24, 2), (x + 0.06, 0.2, 66), "#7a4a2a")
        c.line((x + 0.06, 0.2, 66), (x + 0.07, 0.2, 70), "#d8d0c0")
        sx, sy = c.P(x + 0.02, 0.23, 18)
        ImageDraw.Draw(c.img).ellipse([sx - 2, sy - 2, sx + 2, sy + 2], fill=_mkc("#c8ccd4"), outline=INKC)
    # red colgada (cuadritos)
    def net(a, b):
        if int(a) % 4 == 0 or int(b) % 4 == 0:
            return _mkc("#d8c898")
        return None

    c.plane("left", ((1.45, 1.85), (0.23, 0.23), (24, 56)), net)
    # mostrador con cajas de carnada y anzuelos
    _mk_counter(c, 0.1, 0.5, 1.7, 0.92, 18)
    for i in range(4):
        c.box(0.16 + i * 0.38, 0.56, 18, 0.32, 0.3, 5, ("#3a7a7a", "#8a3a2a", "#4a5a8a", "#6a7a3a")[i], t_plain)
        _mk_pile(c, 0.2 + i * 0.38, 0.44 + i * 0.38, 0.6, 0.82, 23, ["#c8ccd4", "#e8a040", "#d83a2a"], r=1.0, layers=1, seed=i)
    # boya y farol
    _mk_dot(c, 1.85, 0.8, 8, "#e04a3a", 5)
    _mk_dot(c, 1.85, 0.8, 8, "#f4f0e8", 2, hi=False)
    c.line((1.0, 0.9, 64), (1.0, 0.9, 58), "#2a1a12")
    lx, ly = c.P(1.0, 0.9, 56)
    ImageDraw.Draw(c.img).rectangle([lx - 2, ly - 3, lx + 2, ly + 2], fill=_mkc("#ffd36a" if ON else "#8a7448"), outline=INKC)
    if ON:
        c.glow(1.0, 0.9, 56, 16, "#ffcf6a", 90)
    _mk_front_posts(c, 64)
    _mk_awning(c, 0.0, 2.0, 0.05, 1.1, 84, 64, ["#e8e0c8", "#3a6aa8"])
    _mk_sign(c, 1.93, 0.95, 72, _MK_ICON_HOOK)
    return c.outline()


def make_seeds():
    c = PX(2, 1, 112)
    _mk_base(c, 70)
    # repisas con macetas
    c.box(0.12, 0.1, 0, 1.76, 0.2, 8, _MK_WOOD_D, t_wood)
    c.box(0.12, 0.1, 30, 1.76, 0.2, 3, _MK_WOOD_L, t_wood)
    for i in range(7):
        _mk_pot(c, 0.22 + i * 0.25, 0.2, 33, bloom=(None, "#e86a9a", None, "#f4d04a", None, "#a86ae0", None)[i])
        _mk_pot(c, 0.22 + i * 0.25, 0.2, 8, leaf=("#4f9a3e", "#6ab84a")[i % 2])
    # costales de semillas (con su color) en el mostrador bajo
    _mk_counter(c, 0.1, 0.5, 1.7, 0.92, 10)
    for i, sc in enumerate(("#c8a040", "#8a5a2a", "#e8d070", "#6a8a3a", "#c86a3a")):
        _mk_sack(c, 0.25 + i * 0.32, 0.72, "#c8a878", sc, 13)
    # hierbas colgadas
    c.line((0.1, 0.9, 58), (1.9, 0.9, 58), _MK_WOOD_D, 2)
    for i in range(6):
        sx, sy = c.P(0.3 + i * 0.28, 0.9, 57)
        d = ImageDraw.Draw(c.img)
        d.line([(sx, sy), (sx, sy + 3)], fill=_mkc("#c8b890"))
        d.polygon([(sx - 3, sy + 3), (sx + 3, sy + 3), (sx + 1, sy + 11), (sx - 1, sy + 11)], fill=_mkc(("#5a923e", "#7aa84a", "#4a7a34")[i % 3]), outline=INKC)
    # carretilla con tierra
    _mk_sack(c, 1.88, 0.95, "#a88a60", "#5a3e26", 12)
    _mk_front_posts(c, 62)
    _mk_awning(c, 0.0, 2.0, 0.05, 1.1, 82, 62, ["#4f8a3e", "#3e7032"], sw=0.5)
    _mk_sign(c, 1.93, 0.95, 70, _MK_ICON_SPROUT)
    return c.outline()


def make_merchant():
    """Carreta del mercader: lona sobre arcos, ruedas, muebles y tapetes"""
    c = PX(2, 1, 104)
    c.shadow(0.0, 0.05, 2.0, 1.0, 60)
    # caja de la carreta
    c.box(0.08, 0.18, 12, 1.5, 0.66, 14, _MK_WOOD, t_wood)
    c.box(0.04, 0.16, 26, 1.58, 0.7, 2, _MK_WOOD_D, t_wood)
    # lona (medio cilindro) con arcos
    cy, cz, ry, rz = 0.51, 28, 0.36, 26

    def canvas(x, y, z):
        if not (0.12 <= x < 1.5) or z < cz:
            return None
        u = (y - cy) / ry
        v = (z - cz) / rz
        d = u * u + v * v
        if d > 1 or d < 0.72:
            # cerrada por atrás (x chica); abierta al lado derecho
            if x < 0.18 and d <= 1:
                return _mkc("#6a8a4a", 0.8)
            return None
        rib = (x * 32) % 14 < 2
        n = (u * 0.8, 0.0, v)
        col = "#8a6a3a" if rib else ("#7a9a54" if int(z) % 6 else "#6a8a4a")
        return (_mkc(col), n)

    vox(c, canvas, 0.1, 1.52, 0.1, 0.9, cz, cz + rz + 1)
    # lo que trae adentro (se asoma): lámpara y jarrón
    _mk_bottle(c, 1.4, 0.45, 28, "#c8a040", 12)
    _mk_dot(c, 1.35, 0.6, 32, "#d88a5a", 4)
    # ruedas (en el costado de enfrente)
    for wx in (0.42, 1.24):
        def wheel(a, b, wx=wx):
            dx, dz = a - 0, b - 0
            r = _mkm.hypot(dx - 11, dz - 11)
            if r > 11:
                return None
            if r > 8.5:
                return _mkc("#4a3020") if r > 10 else _mkc("#7a5232")
            if r < 2.5:
                return _mkc("#3a2a20")
            ang = _mkm.atan2(dz - 11, dx - 11)
            if abs(((ang / (_mkm.pi / 3)) % 1) - 0.5) > 0.38:
                return _mkc("#6a4428")
            return None

        c.plane("left", ((wx - 11 / 32, wx + 11 / 32), (0.86, 0.86), (0, 22)), wheel)
    # vara para el caballo (hacia la izquierda)
    c.line((0.08, 0.5, 14), (-0.05, 0.6, 8), _MK_WOOD_D, 2)
    # tapetes enrollados, una silla y una caja con candeleros
    for i, col in enumerate(("#a8403a", "#3a6a9a", "#c8a040")):
        c.box(1.62 + i * 0.1, 0.25 + i * 0.03, 0, 0.08, 0.08, 34 - i * 4, col, t_cloth)
    c.box(1.6, 0.62, 0, 0.3, 0.3, 12, _MK_WOOD_L, t_wood)
    _mk_bottle(c, 1.7, 0.75, 12, "#e0b040", 12)
    _mk_bottle(c, 1.82, 0.72, 12, "#e0b040", 10)
    _mk_sign(c, 1.55, 0.9, 50, _MK_ICON_LAMP)
    return c.outline()


def make_tailor():
    """Tienda de la sastre: pabellón de tela con cortinas, telas en rollo y maniquí"""
    c = PX(2, 1, 118)
    c.shadow(0.0, 0.0, 2.0, 1.0, 60)
    # tapete al frente
    c.box(0.3, 0.7, 0, 1.4, 0.32, 1, "#7a2a4a", t_plain, ink=False)
    # fondo de tela
    c.box(0.06, 0.06, 0, 1.88, 0.06, 66, "#5a2a5a", t_cloth)
    for x in (0.06, 1.87):
        _mk_post(c, x, 0.08, 74)
    # mesa con rollos de tela de colores
    _mk_counter(c, 0.4, 0.3, 1.5, 0.6, 18, col=_MK_WOOD)
    cols = ("#c83a3a", "#3a6ab8", "#e8c040", "#4a9a5a", "#a85ae0", "#e8e0d0")
    for i, col in enumerate(cols):
        c.box(0.45 + i * 0.17, 0.33, 18, 0.14, 0.24, 6, col, t_plain)
        c.line((0.45 + i * 0.17, 0.57, 21), (0.59 + i * 0.17, 0.57, 21), _mkc(col, 1.3))
    # ropa colgada atrás
    c.line((0.2, 0.14, 56), (1.8, 0.14, 56), "#3a2a24")
    for i in range(5):
        x = 0.35 + i * 0.32
        sx, sy = c.P(x, 0.15, 55)
        d = ImageDraw.Draw(c.img)
        col = _mkc(cols[(i + 2) % 6])
        d.polygon([(sx - 5, sy + 2), (sx + 5, sy + 2), (sx + 7, sy + 18), (sx - 7, sy + 18)], fill=col, outline=INKC)
        d.line([(sx - 5, sy + 2), (sx - 8, sy + 9)], fill=INKC)
        d.line([(sx + 5, sy + 2), (sx + 8, sy + 9)], fill=INKC)
        d.point((sx, sy), fill=INKC)
    # maniquí con vestido (a la derecha, al frente)
    sx, sy = c.P(1.6, 0.7, 0)
    d = ImageDraw.Draw(c.img)
    d.line([(sx, sy), (sx, sy - 10)], fill=_mkc(_MK_WOOD_D), width=2)
    d.line([(sx - 4, sy), (sx + 4, sy)], fill=_mkc(_MK_WOOD_D), width=2)
    d.polygon([(sx - 5, sy - 34), (sx + 5, sy - 34), (sx + 9, sy - 10), (sx - 9, sy - 10)], fill=_mkc("#a8406a"), outline=INKC)
    d.line([(sx - 4, sy - 26), (sx + 4, sy - 26)], fill=_mkc("#d8b050"))
    d.ellipse([sx - 3, sy - 40, sx + 3, sy - 34], fill=_mkc("#d8c8a8"), outline=INKC)
    # carrete gigante de hilo
    c.box(0.12, 0.75, 0, 0.16, 0.16, 3, _MK_WOOD_D, t_wood)
    c.box(0.14, 0.77, 3, 0.12, 0.12, 10, "#c83a6a", t_plain)
    c.box(0.12, 0.75, 13, 0.16, 0.16, 3, _MK_WOOD_D, t_wood)
    # pabellón: dos aguas con picos y cortinas recogidas
    for x in (0.06, 1.87):
        _mk_post(c, x, 0.88, 66)
    # (primero el agua de atrás: la de enfrente la tapa)
    _mk_awning(c, 0.0, 2.0, 0.5, -0.05, 92, 70, ["#6a2a7a", "#8a3a9a"], sw=0.5, val=0, side=False)
    _mk_awning(c, 0.0, 2.0, 0.5, 1.1, 92, 68, ["#6a2a7a", "#8a3a9a"], sw=0.5, side=False)
    c.line((0.0, 0.5, 92), (2.0, 0.5, 92), "#d8b050", 2)
    for x in (0.02, 1.0, 1.98):
        c.line((x, 0.5, 92), (x, 0.5, 102), "#3a2a24")
        _mk_dot(c, x, 0.5, 103, "#d8b050", 1.8)
    # cortinas recogidas en los postes del frente
    for x, s in ((0.1, 1), (1.9, -1)):
        sx, sy = c.P(x, 1.0, 66)
        d = ImageDraw.Draw(c.img)
        d.polygon([(sx, sy), (sx + 10 * s, sy), (sx + 2 * s, sy + 22), (sx + 3 * s, sy + 44), (sx - 1 * s, sy + 44)], fill=_mkc("#8a3a9a", 0.9), outline=INKC)
        d.line([(sx, sy + 22), (sx + 4 * s, sy + 22)], fill=_mkc("#d8b050"), width=2)
    _mk_sign(c, 1.93, 0.98, 70, _MK_ICON_SPOOL)
    return c.outline()


def make_potions():
    c = PX(2, 1, 116)
    c.shadow(0.0, 0.0, 2.0, 1.0, 60)
    for x in (0.06, 1.87):
        _mk_post(c, x, 0.08, 74)
    # anaqueles con frascos
    c.box(0.12, 0.1, 0, 1.76, 0.16, 56, _MK_WOOD_D, t_wood)
    cols = ("#a85ae0", "#5ad0e0", "#e05a8a", "#7ae07a", "#e0c05a", "#5a7ae0")
    for row, z in enumerate((16, 32, 48)):
        c.box(0.12, 0.26, z - 2, 1.76, 0.06, 2, _MK_WOOD_L, t_wood)
        for i in range(8):
            _mk_bottle(c, 0.22 + i * 0.21, 0.29, z, cols[(i + row * 2) % 6], 8 + (i % 3) * 2)
    # mostrador con caldero burbujeante
    _mk_counter(c, 0.1, 0.55, 1.35, 0.92, 18, front="#4a2a6a")
    for i in range(5):
        _mk_bottle(c, 0.25 + i * 0.22, 0.75, 18, cols[i], 10)
    vox(c, _round_top(1.68, 0.72, 0.18, 0, 16, "#3a3438"), 1.45, 1.9, 0.5, 0.95, 0, 17)
    _mk_pile(c, 1.56, 1.8, 0.6, 0.84, 16, ["#7ae07a", "#5ac05a"], r=1.4, layers=1, seed=4)
    if ON:
        c.glow(1.68, 0.72, 20, 18, "#7ae07a", 100)
        c.glow(1.0, 0.3, 32, 26, "#a85ae0", 70)
    for k in range(4):
        sx, sy = c.P(1.62 + k * 0.04, 0.72, 22 + k * 5)
        ImageDraw.Draw(c.over).point((round(sx), round(sy)), fill=_mkc("#c8ffc8"))
    for x in (0.06, 1.87):
        _mk_post(c, x, 0.88, 66)
    # pabellón morado con estrellas
    # (primero el agua de atrás: la de enfrente la tapa)
    _mk_awning(c, 0.0, 2.0, 0.5, -0.05, 92, 70, ["#4a2a7a", "#3a2268"], sw=0.5, val=0, side=False)
    _mk_awning(c, 0.0, 2.0, 0.5, 1.1, 92, 68, ["#4a2a7a", "#3a2268"], sw=0.5, side=False)
    for k in range(9):
        x = 0.15 + k * 0.2
        _mk_dot(c, x, 0.8, 76 + (k % 3) * 3, "#f4e08a", 0.8, hi=False)
    c.line((0.0, 0.5, 92), (2.0, 0.5, 92), "#d8b050", 2)
    c.line((1.0, 0.5, 92), (1.0, 0.5, 104), "#3a2a24")
    _mk_dot(c, 1.0, 0.5, 106, "#5ad0e0", 2.4)
    _mk_sign(c, 1.93, 0.98, 70, _MK_ICON_POTION)
    return c.outline()


def make_arms():
    """Armería: techo de pizarra, yunque, fragua encendida y armas en su estante"""
    c = PX(2, 1, 116)
    c.shadow(0.0, 0.0, 2.0, 1.0, 60)
    for x in (0.06, 1.87):
        _mk_post(c, x, 0.08, 72)
    c.box(0.06, 0.06, 0, 1.88, 0.1, 72, "#6a6470", t_brick)
    # estante de armas (espadas y hachas)
    c.box(0.15, 0.16, 20, 1.0, 0.05, 3, _MK_WOOD_D, t_wood)
    c.box(0.15, 0.16, 48, 1.0, 0.05, 3, _MK_WOOD_D, t_wood)
    for i in range(5):
        x = 0.25 + i * 0.2
        c.line((x, 0.22, 16), (x, 0.22, 56), "#d8dce4", 2)
        c.line((x - 0.04, 0.22, 24), (x + 0.04, 0.22, 24), "#c8a040", 2)
        c.line((x, 0.22, 16), (x, 0.22, 22), "#6a4428", 2)
    # escudo colgado
    c.paste(_MK_ICON_SHIELD.resize((10, 10), Image.NEAREST), 1.38, 0.17, 40, 0.5, 1.0)
    # fragua (ladrillo) con brasas
    c.box(1.3, 0.2, 0, 0.55, 0.4, 20, "#7a6a64", t_brick)
    c.box(1.36, 0.26, 20, 0.43, 0.28, 2, "#3a2a24", t_plain, ink=False)
    _mk_pile(c, 1.4, 1.75, 0.3, 0.5, 21, ["#ff8a3a", "#ffcf4a", "#c83a1a"], r=1.2, layers=1, seed=7)
    c.glow(1.58, 0.4, 24, 22 if ON else 14, "#ff8a3a", 110 if ON else 60)
    # yunque al frente con martillo
    c.box(0.6, 0.68, 0, 0.18, 0.14, 10, "#5a3e2a", t_wood)
    c.paste(ICON_ANVIL, 0.69, 0.75, 10, 0.5, 1.0)
    c.line((0.86, 0.72, 0), (0.98, 0.66, 10), "#6a4428", 2)
    c.box(0.95, 0.6, 9, 0.08, 0.1, 4, "#5a5a64", t_iron)
    # barril con lanzas
    _mk_barrel(c, 1.75, 0.8, 22, 0.13)
    for k in range(3):
        c.line((1.7 + k * 0.05, 0.78, 20), (1.66 + k * 0.07, 0.72, 62), "#7a5232")
        c.line((1.66 + k * 0.07, 0.72, 62), (1.66 + k * 0.07, 0.72, 68), "#d8dce4", 2)
    for x in (0.06, 1.87):
        _mk_post(c, x, 0.88, 64)
    _mk_tiles(c, -0.04, 2.04, 0.02, 1.1, 90, 64, "#3a4a6a", rows=7, ridge="#22283a")
    _mk_sign(c, 0.02, 0.98, 66, _MK_ICON_SHIELD)
    return c.outline()


def make_flowers():
    c = PX(2, 1, 110)
    _mk_base(c, 70)
    # gradas con macetas de flores
    for k, (z, y) in enumerate(((0, 0.1), (14, 0.1), (28, 0.1))):
        c.box(0.12, y, z, 1.76, 0.36 - k * 0.1, 14 if k == 0 else 3, _MK_WOOD, t_wood)
    blooms = ("#e86a9a", "#f4d04a", "#a86ae0", "#e84a4a", "#f4f0e8", "#f08a3c")
    for row, (z, y) in enumerate(((14, 0.36), (17, 0.24), (31, 0.14))):
        for i in range(7):
            _mk_pot(c, 0.22 + i * 0.25, y, z, bloom=blooms[(i + row) % 6], pot=("#b8643a", "#c8a070", "#9a5a3a")[(i + row) % 3])
    # cubetas con ramos al frente
    for i in range(4):
        x = 0.3 + i * 0.42
        c.box(x - 0.1, 0.7, 0, 0.2, 0.2, 10, "#6a7a88", t_iron)
        _mk_pile(c, x - 0.08, x + 0.08, 0.72, 0.88, 10, [blooms[i], blooms[i + 1], "#4f9a3e"], r=1.6, layers=3, seed=i)
    _mk_front_posts(c, 62)
    _mk_awning(c, 0.0, 2.0, 0.05, 1.1, 82, 62, ["#f2e6c8", "#e8d8b0"], sw=0.5)
    # macetas colgando del toldo
    for x in (0.4, 1.6):
        c.line((x, 1.0, 62), (x, 1.0, 54), "#3a2a24")
        _mk_pot(c, x, 1.0, 44, bloom="#e86a9a", pot="#c8a070")
    _mk_sign(c, 1.93, 0.95, 70, _MK_ICON_FLOWER)
    return c.outline()


for _mk_name, _mk_make in (
    ("wd_stall_a", make_fruit),
    ("wd_stall_b", make_bread),
    ("fish_stall", make_fish),
    ("tackle_stall", make_tackle),
    ("seed_stall", make_seeds),
    ("wd_stall_c", make_merchant),
    ("wd_stall_d", make_tailor),
    ("wd_stall_potion", make_potions),
    ("wd_stall_arms", make_arms),
    ("wd_stall_flowers", make_flowers),
):
    save4(_mk_name, _mk_make)
print("mercado listo")
