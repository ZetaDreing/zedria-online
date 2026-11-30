# Construcciones del mundo, rehechas con más forma y detalle (pixel art):
# casas (de campo con paja, de pueblo con teja y buhardilla, de piedra con torrecilla),
# la Taberna del Bardo, la Casa de Juegos y la Mazmorra de Tharn.
# Se ejecuta DENTRO de tools/hotel-art.py (al final): usa PX, vox, save4, t_wood…
# Todo lleva prefijo _bd para no pisar nombres de los otros archivos.
import math as _bdm

_BD_INK = (34, 24, 32, 255)


def _bdh(*v):
    h = 2166136261
    for x in v:
        h = ((h ^ (int(x) & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    return h


def _bdc(col, k=1.0):
    c = hexc(col) if isinstance(col, str) else col
    return tuple(max(0, min(255, int(v * k))) for v in c[:3]) + (255,)


# ── un plano cualquiera (techos inclinados): O + u·E1 + v·E2, con textura ──
def _bd_quad(c, O, E1, E2, tex, shade=1.0, lay=None):
    """tex(a, b) → color; a: pixeles a lo largo de E1, b: a lo largo de E2"""
    def S(p):
        return ((p[0] - p[1]) * 32, (p[0] + p[1]) * 16 - p[2])

    s0 = c.P(*O)
    s1 = S(E1)
    s2 = S(E2)
    det = s1[0] * s2[1] - s1[1] * s2[0]
    if abs(det) < 1e-6:
        return
    L1 = _bdm.hypot(E1[0] * 32, E1[1] * 32) + abs(E1[2]) if (E1[0] or E1[1]) else abs(E1[2])
    L2 = _bdm.hypot(_bdm.hypot(E2[0] * 32, E2[1] * 32), E2[2])
    L1 = _bdm.hypot(_bdm.hypot(E1[0] * 32, E1[1] * 32), E1[2])
    pts = [s0, (s0[0] + s1[0], s0[1] + s1[1]), (s0[0] + s1[0] + s2[0], s0[1] + s1[1] + s2[1]), (s0[0] + s2[0], s0[1] + s2[1])]
    minx = max(0, int(min(p[0] for p in pts)) - 1)
    maxx = min(c.W - 1, int(max(p[0] for p in pts)) + 1)
    miny = max(0, int(min(p[1] for p in pts)) - 1)
    maxy = min(c.H - 1, int(max(p[1] for p in pts)) + 1)
    img = lay if lay is not None else c.img
    px = img.load()
    for yy in range(miny, maxy + 1):
        for xx in range(minx, maxx + 1):
            dx, dy = xx + 0.5 - s0[0], yy + 0.5 - s0[1]
            u = (dx * s2[1] - dy * s2[0]) / det
            v = (s1[0] * dy - s1[1] * dx) / det
            if -1e-4 <= u <= 1.0001 and -1e-4 <= v <= 1.0001:
                col = tex(u * L1, v * L2)
                if col:
                    px[xx, yy] = _bdc(col, shade)


# ── texturas de techo ──
def _bd_thatch(base="#c8a050"):
    def tex(a, b):
        k = _bdh(int(a // 2), int(b // 7)) % 9
        col = _bdc(base, 0.86 + k * 0.03)
        if b % 7 > 5.2:
            col = _bdc(base, 0.66)  # capa de paja (sombra)
        elif b % 7 < 1.2:
            col = _bdc(base, 1.12)
        if _bdh(int(a), int(b)) % 23 == 0:
            col = _bdc(base, 0.7)
        return col

    return tex


def _bd_tiles(base="#b8443a", tw=8, th=6):
    def tex(a, b):
        row = int(b // th)
        off = (tw // 2) if row % 2 else 0
        cu = (a + off) % tw
        cv = b % th
        k = _bdh(row, int((a + off) // tw)) % 5
        col = _bdc(base, 0.9 + k * 0.04)
        if cv > th - 1.4:
            return _bdc(base, 0.58)
        if cu < 1:
            return _bdc(base, 0.7)
        if cv < 1.2:
            return _bdc(col, 1.16)
        return col

    return tex


def _bd_slate(base="#4a5a6e"):
    return _bd_tiles(base, 10, 5)


# ── texturas de pared ──
def _bd_stone_tex(face, a, b, c, rh=7):
    row = int(b // rh)
    w = 9 + (_bdh(row) % 6)
    off = (_bdh(row, 3) % 7)
    u = a + off
    blk = int(u // w)
    if b % rh < 1 or u % w < 1:
        return _bdc(c, 0.6)
    k = _bdh(row, blk) % 6
    col = _bdc(c, 0.86 + k * 0.05)
    if u % w < 2 and b % rh > rh - 2:
        col = _bdc(col, 1.15)
    if _bdh(row, blk, 9) % 13 == 0 and face != "top":
        return _bdc("#5a8a4a", 0.9)  # musgo
    return col


def _bd_timber(h, timber="#5a3a24", post=22, brace=True):
    """Entramado: vigas arriba y abajo, postes cada `post` px y cruces en algunos tableros"""
    def tex(face, a, b, base):
        if face == "top":
            return base
        tb = _bdc(timber, 0.95 if face == "left" else 0.75)
        if b < 2.5 or b > h - 2.5:
            return tb
        pa = a % post
        if pa < 2.6:
            return tb
        panel = int(a // post)
        if brace and panel % 3 == 1:
            t = pa / post
            if abs((b / h) - t) < 2.4 / post or abs((1 - b / h) - t) < 2.4 / post:
                return tb
        if abs(b - h / 2) < 1.2 and panel % 3 != 1:
            return tb
        n = _bdh(int(a), int(b)) % 17
        return _bdc(base, 0.94) if n == 0 else base

    return tex


def _bd_planks(face, a, b, c):
    if face == "top":
        return c
    if b % 6 < 1:
        return _bdc(c, 0.6)
    return _bdc(c, 0.9 + (_bdh(int(b // 6), int(a // 20)) % 4) * 0.04)


# ── ventanas y puertas (pintadas sobre una cara) ──
def _bd_window(c, face, fx, ry, z0, w, h, shutters="#3a6a4a", arch=False, box=True):
    """Ventana de vidrio emplomado (con postigos y jardinera) en la cara left (y=fx) o right (x=fx).
    ry: dónde empieza a lo largo de la cara (x en left, y en right)"""
    lit = ON
    glass = "#ffd36a" if lit else "#3a4a62"
    glass2 = "#fff0b0" if lit else "#56688a"

    def fn(a, b):
        if arch and b > h - w * 16:
            cx = w * 16
            if _bdm.hypot(a - cx, b - (h - w * 16)) > w * 16:
                return None
        if a < 1.5 or a > w * 32 - 1.5 or b < 1.5 or b > h - 1.5:
            return _bdc("#4a3020")
        if abs(a - w * 16) < 1 or abs(b - h * 0.5) < 0.8:
            return _bdc("#3a2418")
        if (int(a) + int(b)) % 6 == 0:
            return _bdc(glass2 if lit else "#4a5a78")
        return _bdc(glass)

    if face == "left":
        rng = ((ry, ry + w), (fx, fx), (z0, z0 + h))
    else:
        rng = ((fx, fx), (ry, ry + w), (z0, z0 + h))
    c.plane(face, rng, fn)
    if shutters:
        def sh(a, b):
            if a < 1 or b < 1 or b > h - 1:
                return _bdc(shutters, 0.6)
            return _bdc(shutters, 0.9 if int(b) % 5 else 0.7)

        sw = 0.16
        for s0 in (ry - sw - 0.02, ry + w + 0.02):
            if face == "left":
                c.plane("left", ((s0, s0 + sw), (fx, fx), (z0, z0 + h)), sh)
            else:
                c.plane("right", ((fx, fx), (s0, s0 + sw), (z0, z0 + h)), sh)
    if box:
        # jardinera con flores
        if face == "left":
            c.box(ry - 0.04, fx, z0 - 5, w + 0.08, 0.1, 5, "#6a4428", t_wood)
            for k in range(int(w * 10)):
                sx, sy = c.P(ry + 0.02 + k * 0.1, fx + 0.06, z0 + 1)
                col = ("#e84a6a", "#f4d04a", "#f4f0e8", "#a86ae0")[_bdh(k, int(ry * 10)) % 4]
                d = ImageDraw.Draw(c.img)
                d.rectangle([sx - 1, sy - 2, sx + 1, sy], fill=_bdc("#4f9a3e"))
                d.point((sx, sy - 3), fill=_bdc(col))
        else:
            c.box(fx, ry - 0.04, z0 - 5, 0.1, w + 0.08, 5, "#6a4428", t_wood)
    if lit:
        if face == "left":
            c.glow(ry + w / 2, fx + 0.1, z0 + h / 2, 12, "#ffcf6a", 55)
        else:
            c.glow(fx + 0.1, ry + w / 2, z0 + h / 2, 12, "#ffcf6a", 55)


def _bd_door(c, fx, x0, w, h, col="#6a4024", arch=True, double=False):
    """Puerta de tablas con arco, herrajes y aldaba (en la cara de enfrente, y = fx)"""
    def fn(a, b):
        R = w * 16
        if arch and b > h - R and _bdm.hypot(a - R, b - (h - R)) > R:
            return None
        if arch and b > h - R and _bdm.hypot(a - R, b - (h - R)) > R - 2:
            return _bdc("#8a7a6a")  # dovelas
        if a < 1.5 or a > w * 32 - 1.5:
            return _bdc("#8a7a6a")
        if double and abs(a - R) < 1:
            return _bdc("#2a1a12")
        if int(b) in (5, 6, int(h * 0.6), int(h * 0.6) + 1):
            return _bdc("#3a3438")  # bisagras de hierro
        if int(a) % 5 == 0:
            return _bdc(col, 0.7)
        return _bdc(col, 0.95 + (_bdh(int(a // 5)) % 3) * 0.04)

    c.plane("left", ((x0, x0 + w), (fx, fx), (0, h)), fn)
    # aldaba
    sx, sy = c.P(x0 + w * (0.72 if not double else 0.42), fx, h * 0.45)
    ImageDraw.Draw(c.img).ellipse([sx - 1.5, sy - 1.5, sx + 1.5, sy + 1.5], outline=_bdc("#d8b050"))


def _bd_lantern(c, x, y, z):
    c.line((x, y, z + 6), (x, y + 0.12, z + 6), "#2a2a2e", 2)
    sx, sy = c.P(x, y + 0.12, z)
    d = ImageDraw.Draw(c.img)
    d.rectangle([sx - 2, sy - 2, sx + 2, sy + 4], fill=_bdc("#ffd36a" if ON else "#6a5a3a"), outline=INKC)
    d.line([(sx - 3, sy - 3), (sx + 3, sy - 3)], fill=INKC)
    if ON:
        c.glow(x, y + 0.12, z, 18, "#ffcf6a", 90)


def _bd_gable(c, x0, x1, y0, y1, zw, zr, oh, roof_tex, wall_tex_fn, wall_col, ohx=0.15, shade_back=0.72, ridge="#3a2a24"):
    """Techo a dos aguas (cumbrera a lo largo de x) sobre muros de x0..x1, y0..y1 (altura zw).
    Pinta: el agua de atrás, el hastial de la derecha, el agua de enfrente y su orilla."""
    yc = (y0 + y1) / 2
    half = (y1 - y0) / 2
    k = (zr - zw) / half  # pendiente
    ze = zw - oh * k  # alero
    # agua de atrás
    _bd_quad(c, (x0 - ohx, yc, zr), (x1 - x0 + 2 * ohx, 0, 0), (0, -(half + oh), -(zr - ze)), roof_tex, shade_back)

    # hastial (triángulo del muro) en x1
    def gab(a, b):
        y = y1 - a / 32
        zt = zw + (zr - zw) * (1 - abs(y - yc) / half)
        if b + zw > zt:
            return None
        return wall_tex_fn("right", a, b, _bdc(wall_col, 0.72))

    c.plane("right", ((x1, x1), (y0, y1), (zw, zr)), gab)
    # agua de enfrente
    _bd_quad(c, (x0 - ohx, yc, zr), (x1 - x0 + 2 * ohx, 0, 0), (0, half + oh, -(zr - ze)), roof_tex, 1.0)
    # tabla de la orilla (canto) en el hastial y bajo el alero
    for (a, b) in (((x1 + ohx, y1 + oh, ze), (x1 + ohx, yc, zr)), ((x1 + ohx, yc, zr), (x1 + ohx, y0 - oh, ze))):
        c.line(a, b, "#4a3020", 2)
    c.line((x0 - ohx, y1 + oh, ze), (x1 + ohx, y1 + oh, ze), "#2a1a14", 2)
    c.line((x0 - ohx, yc, zr), (x1 + ohx, yc, zr), ridge, 2)
    return ze


def _bd_gable_y(c, x0, x1, y0, y1, zw, zr, oh, roof_tex, wall_tex_fn, wall_col, ohy=0.12):
    """Techo a dos aguas con la cumbrera hacia el frente (a lo largo de y): hastial al frente"""
    xc = (x0 + x1) / 2
    half = (x1 - x0) / 2
    k = (zr - zw) / half
    ze = zw - oh * k
    _bd_quad(c, (xc, y0 - ohy, zr), (0, y1 - y0 + 2 * ohy, 0), (-(half + oh), 0, -(zr - ze)), roof_tex, 0.8)

    def gab(a, b):
        x = x0 + a / 32
        zt = zw + (zr - zw) * (1 - abs(x - xc) / half)
        if b + zw > zt:
            return None
        return wall_tex_fn("left", a, b, _bdc(wall_col, 0.9))

    c.plane("left", ((x0, x1), (y1, y1), (zw, zr)), gab)
    _bd_quad(c, (xc, y0 - ohy, zr), (0, y1 - y0 + 2 * ohy, 0), (half + oh, 0, -(zr - ze)), roof_tex, 0.84)
    c.line((x0 - oh, y1 + ohy, ze), (xc, y1 + ohy, zr), "#4a3020", 2)
    c.line((xc, y1 + ohy, zr), (x1 + oh, y1 + ohy, ze), "#4a3020", 2)
    c.line((xc, y0 - ohy, zr), (xc, y1 + ohy, zr), "#3a2a24", 2)


def _bd_chimney(c, x, y, z0, h, col="#8a7e74", round_top=False):
    c.box(x, y, z0, 0.32, 0.32, h, col, t_brick)
    c.box(x - 0.03, y - 0.03, z0 + h, 0.38, 0.38, 3, _bdc(col, 0.8), t_plain)
    if ON or True:
        c.puff(x + 0.16, y + 0.1, z0 + h + 8, 3, 0)
        c.puff(x + 0.1, y + 0.02, z0 + h + 15, 2, 1)


def _bd_cyl(cx, cy, R, z0, z1, tex, cone=None):
    """Torre redonda (y su techo cónico): para vox"""
    def fn(x, y, z):
        dx, dy = (x - cx) * 32, (y - cy) * 32
        d = _bdm.hypot(dx, dy)
        if z0 <= z < z1:
            if d > R * 32:
                return None
            ang = _bdm.atan2(dy, dx)
            n = (dx / max(d, 0.01), dy / max(d, 0.01), 0.0)
            return (tex(ang, z - z0), n)
        if cone and z1 <= z < z1 + cone[0]:
            t = (z - z1) / cone[0]
            rr = (R + 0.08) * 32 * (1 - t)
            if d > rr:
                return None
            ang = _bdm.atan2(dy, dx)
            k = int((ang + 3.2) * 6) % 2
            row = int((z - z1) // 4) % 2
            col = _bdc(cone[1], 0.92 if (k + row) % 2 else 1.04)
            if (z - z1) % 4 < 1:
                col = _bdc(cone[1], 0.65)
            n = (dx / max(d, 0.01), dy / max(d, 0.01), 0.7)
            return (col, n)
        return None

    return fn


def _bd_stone_round(col):
    def tex(ang, z):
        row = int(z // 6)
        seg = int((ang + 3.2) * 4 + (row % 2) * 0.5)
        if z % 6 < 1 or ((ang + 3.2) * 4 + (row % 2) * 0.5) % 1 < 0.1:
            return _bdc(col, 0.6)
        return _bdc(col, 0.88 + (_bdh(row, seg) % 5) * 0.05)

    return tex


def _bd_flag(c, x, y, z, col, h=18):
    c.line((x, y, z), (x, y, z + h), "#3a3438", 1)
    sx, sy = c.P(x, y, z + h)
    d = ImageDraw.Draw(c.img)
    d.polygon([(sx, sy), (sx + 9, sy + 2), (sx, sy + 5)], fill=_bdc(col), outline=INKC)


def _bd_banner(c, x, y, z, col, emblem="#d8b050", h=26, w=0.22):
    """Estandarte colgando de la pared de enfrente (y fija)"""
    def fn(a, b):
        if b < 6 and abs(a - w * 16) > b * 1.4:
            return None
        if a < 1.2 or a > w * 32 - 1.2:
            return _bdc(emblem)
        if abs(b - h * 0.6) < 3 and abs(a - w * 16) < 3:
            return _bdc(emblem)
        return _bdc(col, 0.95 if int(a) % 4 else 0.85)

    c.plane("left", ((x, x + w), (y, y), (z, z + h)), fn)
    c.line((x - 0.03, y, z + h), (x + w + 0.03, y, z + h), "#6a4428", 2)


def _bd_barrel(c, cx, cy, h=20, r=0.13):
    vox(c, _barrel_fn(cx, cy, 0, h, r, 0.022), cx - r - 0.05, cx + r + 0.05, cy - r - 0.05, cy + r + 0.05, 0, h + 1)


def _bd_bush(c, x, y, r=7, col="#4f9a3e", berries=None):
    sx, sy = c.P(x, y, 0)
    d = ImageDraw.Draw(c.img)
    d.ellipse([sx - r, sy - r * 1.5, sx + r, sy + 1], fill=_bdc(col), outline=INKC)
    d.ellipse([sx - r + 2, sy - r * 1.5 + 1, sx + r - 4, sy - r * 0.5], fill=_bdc(col, 1.2))
    if berries:
        for k in range(4):
            d.point((sx - r + 3 + k * 3, sy - r + (k % 2) * 3), fill=_bdc(berries))


# ═══════════════ casas (4×4, puerta al frente en x = 2…3) ═══════════════
def make_cottage():
    """Casa de campo: un piso de piedra y entramado, techo de paja grande y chimenea redonda"""
    c = PX(4, 4, 150)
    c.shadow(0.1, 0.2, 4.0, 4.0, 60)
    PL = "#efe2c4"
    x0, x1, y0, y1 = 0.35, 3.65, 0.6, 3.5
    c.box(x0, y0, 0, x1 - x0, y1 - y0, 10, "#9a948a", _bd_stone_tex)
    c.box(x0 + 0.03, y0 + 0.03, 10, x1 - x0 - 0.06, y1 - y0 - 0.06, 46, PL, _bd_timber(46, "#6a4024"))
    fy = y1 - 0.03
    _bd_door(c, fy, 2.08, 0.62, 34, "#6a4024")
    c.box(2.0, fy, 0, 0.78, 0.2, 2, "#8a847a", _bd_stone_tex)  # escalón
    _bd_window(c, "left", fy, 0.75, 20, 0.5, 18, "#3a6a4a")
    _bd_window(c, "left", fy, 3.05, 20, 0.34, 16, "#3a6a4a", box=False)
    _bd_window(c, "right", x1 - 0.03, 1.3, 20, 0.5, 18, "#3a6a4a")
    _bd_lantern(c, 1.85, fy, 30)
    # chimenea de piedra redonda (sale del techo)
    vox(c, _bd_cyl(0.95, 1.45, 0.2, 40, 120, _bd_stone_round("#8a8278")), 0.7, 1.2, 1.2, 1.7, 40, 120)
    c.puff(0.95, 1.4, 128, 3, 0)
    c.puff(0.88, 1.3, 136, 2, 1)
    ze = _bd_gable(c, x0, x1, y0, y1, 56, 118, 0.16, _bd_thatch("#c8a050"), _bd_timber(60, "#6a4024", brace=False), PL, ohx=0.18)
    # orilla de paja que cuelga (flecos)
    for k in range(int((x1 - x0 + 0.36) * 32)):
        x = x0 - 0.18 + k / 32
        L = 2 + _bdh(k) % 4
        c.line((x, y1 + 0.16, ze), (x, y1 + 0.16, ze - L), _bdc("#a8843a", 0.9 + (_bdh(k, 2) % 3) * 0.06))
    # banca, leña y arbustos
    c.box(0.55, 3.68, 0, 0.55, 0.14, 8, "#7a5232", t_wood)
    for k in range(3):
        c.box(3.0 + k * 0.02, 3.62 + k * 0.08, 0, 0.5, 0.08, 6 + k * 3, "#8a5a36", t_wood)
    _bd_bush(c, 3.85, 2.2, 8, "#4f9a3e", "#d83a3a")
    _bd_bush(c, 0.2, 3.9, 6, "#5aa84a")
    return c.outline()


def make_townhouse():
    """Casa de pueblo: dos pisos de entramado (el de arriba volado), teja roja, buhardilla y balcón"""
    c = PX(4, 4, 170)
    c.shadow(0.1, 0.2, 4.0, 4.0, 60)
    PL = "#e8d8b0"
    x0, x1, y0, y1 = 0.4, 3.6, 0.7, 3.4
    c.box(x0, y0, 0, x1 - x0, y1 - y0, 36, "#a49c90", _bd_stone_tex)
    # piso de arriba volado (sobresale al frente y al lado)
    c.box(x0 - 0.06, y0, 36, x1 - x0 + 0.12, y1 - y0 + 0.14, 4, "#5a3a24", t_wood)
    c.box(x0 - 0.06, y0, 40, x1 - x0 + 0.12, y1 - y0 + 0.14, 36, PL, _bd_timber(36, "#5a3a24"))
    fy = y1
    fy2 = y1 + 0.14
    _bd_door(c, fy, 2.1, 0.6, 30, "#5a3a2a")
    c.box(2.0, fy, 0, 0.8, 0.22, 2, "#8a847a", _bd_stone_tex)
    _bd_window(c, "left", fy, 0.8, 12, 0.46, 16, "#8a3a2a", arch=True)
    _bd_window(c, "left", fy2, 0.7, 50, 0.46, 18, "#8a3a2a")
    _bd_window(c, "left", fy2, 2.6, 50, 0.46, 18, "#8a3a2a")
    _bd_window(c, "right", x1 + 0.06, 1.4, 50, 0.46, 18, "#8a3a2a")
    _bd_window(c, "right", x1, 1.5, 12, 0.4, 16, "#8a3a2a", box=False)
    # balconcito de madera sobre la puerta
    c.box(1.95, fy2, 40, 0.9, 0.22, 2, "#6a4428", t_wood)
    for k in range(7):
        c.line((1.98 + k * 0.14, fy2 + 0.22, 42), (1.98 + k * 0.14, fy2 + 0.22, 50), "#5a3a24")
    c.line((1.95, fy2 + 0.22, 50), (2.85, fy2 + 0.22, 50), "#6a4428", 2)
    _bd_lantern(c, 1.88, fy, 26)
    # techo de teja con chimenea y buhardilla
    _bd_chimney(c, 2.9, 1.2, 76, 52, "#8a7e74")
    ze = _bd_gable(c, x0 - 0.06, x1 + 0.06, y0, y1 + 0.14, 76, 138, 0.26, _bd_tiles("#b8443a"), _bd_timber(70, "#5a3a24", brace=False), PL)
    # buhardilla (ventanita con su techito) en el agua de enfrente
    dz = 98
    c.box(1.05, 2.55, dz - 20, 0.6, 0.35, 20, PL, _bd_timber(20, "#5a3a24", brace=False))
    _bd_window(c, "left", 2.9, 1.15, dz - 16, 0.4, 13, None, box=False)
    _bd_gable_y(c, 1.0, 1.7, 2.45, 2.9, dz, dz + 14, 0.06, _bd_tiles("#a83a32", 6, 5), _bd_timber(14, "#5a3a24", brace=False), PL, ohy=0.05)
    # barril y macetas
    _bd_barrel(c, 3.75, 3.6, 18, 0.12)
    _bd_bush(c, 0.25, 3.75, 6, "#5aa84a", "#f4d04a")
    return c.outline()


def make_stonehouse():
    """Casa de piedra con torrecilla redonda (techo cónico y banderín) y techo de pizarra"""
    c = PX(4, 4, 176)
    c.shadow(0.1, 0.2, 4.0, 4.0, 60)
    ST = "#b8b0a2"
    PL = "#f2ece0"
    x0, x1, y0, y1 = 0.35, 3.3, 0.6, 3.4
    c.box(x0, y0, 0, x1 - x0, y1 - y0, 56, ST, _bd_stone_tex)
    fy = y1
    _bd_door(c, fy, 2.17, 0.66, 34, "#7a4a2a", double=True)
    c.box(2.07, fy, 0, 0.86, 0.24, 3, "#8a847a", _bd_stone_tex)
    _bd_window(c, "left", fy, 0.7, 16, 0.4, 20, "#4a5a7a", arch=True)
    _bd_window(c, "left", fy, 1.45, 16, 0.36, 20, "#4a5a7a", arch=True, box=False)
    _bd_window(c, "left", fy, 2.27, 42, 0.44, 12, None, box=False)
    _bd_window(c, "right", x1, 1.4, 22, 0.4, 20, "#4a5a7a", arch=True)
    _bd_lantern(c, 2.02, fy, 28)
    _bd_lantern(c, 2.93, fy, 28)
    _bd_chimney(c, 0.7, 1.0, 56, 58, "#8a8278")
    _bd_gable(c, x0, x1, y0, y1, 56, 118, 0.22, _bd_slate("#4a5a6e"), _bd_stone_tex, ST)
    # torrecilla redonda en la esquina de enfrente (derecha)
    vox(c, _bd_cyl(3.42, 3.3, 0.44, 0, 100, _bd_stone_round("#c4bcae"), cone=(46, "#3e4e64")), 2.9, 3.95, 2.8, 3.85, 0, 147)
    # ventanitas de la torre (en su frente)
    for z in (30, 66):
        sx, sy = c.P(3.42, 3.74, z)
        d = ImageDraw.Draw(c.img)
        d.rectangle([sx - 2, sy - 6, sx + 2, sy], fill=_bdc("#ffd36a" if ON else "#3a4a62"), outline=INKC)
        d.line([(sx - 2, sy - 3), (sx + 2, sy - 3)], fill=INKC)
    _bd_flag(c, 3.42, 3.3, 146, "#c83a3a", 16)
    _bd_bush(c, 0.25, 3.7, 7, "#4f9a3e", "#e86a9a")
    _bd_bush(c, 3.85, 1.6, 7, "#5aa84a")
    return c.outline()


# ═══════════════ Taberna del Bardo (5×5, puerta en x = 2…3) ═══════════════
def make_tavern():
    c = PX(5, 5, 190)
    c.shadow(0.1, 0.2, 5.0, 5.0, 60)
    PL = "#efe0c0"
    x0, x1, y0, y1 = 0.35, 4.65, 0.6, 4.2
    c.box(x0, y0, 0, x1 - x0, y1 - y0, 40, "#9a8e80", _bd_stone_tex)
    c.box(x0 - 0.06, y0, 40, x1 - x0 + 0.12, y1 - y0 + 0.12, 4, "#5a3a24", t_wood)
    c.box(x0 - 0.06, y0, 44, x1 - x0 + 0.12, y1 - y0 + 0.12, 40, PL, _bd_timber(40, "#4a2e1c"))
    fy = y1
    fy2 = y1 + 0.12
    # portal de la entrada (hastial cruzado al frente)
    _bd_door(c, fy, 2.15, 0.7, 34, "#5a3420", double=True)
    c.box(2.0, fy, 0, 1.0, 0.26, 3, "#8a847a", _bd_stone_tex)
    for x in (0.7, 1.5, 3.3, 4.0):
        _bd_window(c, "left", fy, x, 12, 0.44, 18, "#7a2a2a", arch=True, box=False)
    for x in (0.6, 1.45, 3.35, 4.05):
        _bd_window(c, "left", fy2, x, 54, 0.4, 18, "#7a2a2a")
    for y in (1.2, 2.6):
        _bd_window(c, "right", x1 + 0.06, y, 54, 0.4, 18, "#7a2a2a")
        _bd_window(c, "right", x1, y, 12, 0.44, 18, "#7a2a2a", arch=True, box=False)
    _bd_lantern(c, 1.95, fy, 28)
    _bd_lantern(c, 3.0, fy, 28)
    # techo principal y chimeneas
    _bd_chimney(c, 1.0, 1.4, 84, 64, "#8a7e74")
    _bd_chimney(c, 3.9, 1.3, 84, 60, "#8a7e74")
    _bd_gable(c, x0 - 0.06, x1 + 0.06, y0, y1 + 0.12, 84, 150, 0.26, _bd_tiles("#8a4a2e", 8, 6), _bd_timber(66, "#4a2e1c", brace=False), PL)
    # hastial cruzado sobre la entrada
    c.box(1.85, 3.6, 84, 1.3, 0.64, 1, PL, t_plain, ink=False)
    _bd_gable_y(c, 1.85, 3.15, 3.5, fy2 + 0.05, 84, 120, 0.12, _bd_tiles("#7a4228", 8, 6), _bd_timber(36, "#4a2e1c", brace=False), PL)
    _bd_window(c, "left", fy2 + 0.05, 2.3, 88, 0.4, 16, None, arch=True, box=False)
    # letrero colgante con un tarro
    c.line((3.25, fy2, 74), (3.65, fy2, 74), "#3a2418", 2)
    c.box(3.33, fy2, 52, 0.3, 0.04, 18, "#c9a06b", t_wood)
    sx, sy = c.P(3.48, fy2 + 0.04, 56)
    d = ImageDraw.Draw(c.img)
    d.rectangle([sx - 3, sy - 9, sx + 3, sy], fill=_bdc("#e8b040"), outline=INKC)
    d.rectangle([sx - 3, sy - 11, sx + 3, sy - 9], fill=_bdc("#f8f4ec"), outline=INKC)
    d.line([(sx + 4, sy - 7), (sx + 6, sy - 5), (sx + 4, sy - 3)], fill=INKC)
    # barriles, banca y una pizarra con el menú
    _bd_barrel(c, 0.6, 4.55, 20, 0.14)
    _bd_barrel(c, 0.95, 4.6, 16, 0.12)
    c.box(3.7, 4.42, 0, 0.7, 0.16, 9, "#7a5232", t_wood)
    c.box(1.5, 4.5, 0, 0.26, 0.05, 20, "#2a2a2e", t_plain)
    for k in range(3):
        c.line((1.54, 4.55, 15 - k * 4), (1.72, 4.55, 15 - k * 4), "#e8e8e0")
    return c.outline()


# ═══════════════ Casa de Juegos (6×5, puerta en x = 3…4) ═══════════════
def make_casino():
    c = PX(6, 5, 200)
    c.shadow(0.1, 0.2, 6.0, 5.0, 60)
    ST = "#b8ac98"
    x0, x1, y0, y1 = 0.6, 5.4, 0.6, 4.2
    c.box(x0, y0, 0, x1 - x0, y1 - y0, 74, ST, _bd_stone_tex)
    # cornisa, techo de cobre (verde) a dos aguas y almenas al frente y al lado
    c.box(x0 - 0.05, y0 - 0.05, 74, x1 - x0 + 0.1, y1 - y0 + 0.1, 4, "#9a8e7c", t_plain)
    _bd_gable(c, x0 + 0.05, x1 - 0.05, y0 + 0.05, y1 - 0.05, 78, 128, 0.0, _bd_tiles("#4a8a72", 10, 6), _bd_stone_tex, ST, ohx=0.0, ridge="#2a5a4a")
    for k in range(int((x1 - x0) / 0.3)):
        if k % 2 == 0:
            c.box(x0 + k * 0.3, y1 - 0.1, 78, 0.2, 0.15, 8, ST, _bd_stone_tex)
    for k in range(int((y1 - y0) / 0.3)):
        if k % 2 == 0:
            c.box(x1 - 0.15, y0 + k * 0.3, 78, 0.15, 0.2, 8, ST, _bd_stone_tex)
    # portón con arco y columnas
    fy = y1
    _bd_door(c, fy, 2.95, 1.1, 52, "#6a2a2a", double=True)
    for x in (2.75, 4.12):
        c.box(x, fy, 0, 0.14, 0.14, 58, "#e8e0d0", _bd_stone_tex)
    c.box(2.68, fy, 58, 1.66, 0.18, 6, "#e8e0d0", _bd_stone_tex)
    c.box(2.8, fy - 0.2, 0, 1.4, 0.4, 3, "#8a2a3a", t_plain, ink=False)  # alfombra
    # ventanales con arco
    for x in (1.0, 1.9, 4.6):
        _bd_window(c, "left", fy, x, 18, 0.5, 34, None, arch=True, box=False)
    for y in (1.0, 2.0, 3.1):
        _bd_window(c, "right", x1, y, 18, 0.5, 34, None, arch=True, box=False)
    # estandartes rojos con oro
    for x in (1.55, 2.45, 4.3):
        _bd_banner(c, x, fy + 0.01, 40, "#a8283a", "#e0b040", 30, 0.24)
    # letrero con las cartas (picas, corazones…)
    c.box(2.85, fy + 0.02, 64, 1.3, 0.05, 14, "#3a2418", t_wood)
    icons = (("#2a2a2e", "spade"), ("#d83a3a", "heart"), ("#2a2a2e", "club"), ("#d83a3a", "diamond"))
    for k, (col, _) in enumerate(icons):
        sx, sy = c.P(3.05 + k * 0.3, fy + 0.07, 67)
        d = ImageDraw.Draw(c.img)
        d.polygon([(sx, sy - 9), (sx + 4, sy - 4), (sx, sy), (sx - 4, sy - 4)], fill=_bdc(col if k % 2 else "#f4f0e8"), outline=_bdc(col))
    # torres en las esquinas de enfrente (con banderas)
    for (tx, ty) in ((x0 + 0.05, y1 - 0.05), (x1 - 0.05, y1 - 0.05), (x1 - 0.05, y0 + 0.4)):
        vox(c, _bd_cyl(tx, ty, 0.42, 0, 108, _bd_stone_round("#c4b8a2"), cone=(48, "#a8283a")), tx - 0.5, tx + 0.5, ty - 0.5, ty + 0.5, 0, 157)
        _bd_flag(c, tx, ty, 156, "#e0b040", 16)
        sx, sy = c.P(tx, ty + 0.43, 80)
        ImageDraw.Draw(c.img).rectangle([sx - 2, sy - 8, sx + 2, sy], fill=_bdc("#ffd36a" if ON else "#3a4a62"), outline=INKC)
    _bd_lantern(c, 2.6, fy, 40)
    _bd_lantern(c, 4.4, fy, 40)
    _bd_bush(c, 2.4, 4.75, 7, "#3e7a34")
    _bd_bush(c, 4.6, 4.75, 7, "#3e7a34")
    return c.outline()


# ═══════════════ Mazmorra de Tharn (5×3, sellada) ═══════════════
def make_dungeon():
    c = PX(5, 3, 130)
    c.shadow(0.0, 0.1, 5.0, 3.0, 70)
    ST = "#5a5664"
    # rocas y muros en ruinas alrededor de una escalera que baja
    c.box(0.2, 0.3, 0, 4.6, 1.7, 30, ST, _bd_stone_tex)
    for (x, h) in ((0.2, 70), (0.9, 54), (3.6, 62), (4.3, 80)):
        c.box(x, 0.4, 30, 0.55, 0.5, h - 30 + (_bdh(int(x * 10)) % 8), ST, _bd_stone_tex)
    # arco de la entrada (piedra oscura) con calaveras
    c.box(1.55, 1.7, 0, 0.3, 0.4, 76, "#4a4654", _bd_stone_tex)
    c.box(3.15, 1.7, 0, 0.3, 0.4, 76, "#4a4654", _bd_stone_tex)
    c.box(1.45, 1.6, 76, 2.1, 0.5, 14, "#4a4654", _bd_stone_tex)

    def gate(a, b):
        # reja de hierro con cadenas
        if int(a) % 6 < 1.5 or int(b) % 10 < 1.5:
            return _bdc("#3a3a44")
        if abs(a - b * 1.2) < 1.2 or abs((40 - a) - b * 1.2) < 1.2:
            return _bdc("#8a8a94") if int(a + b) % 3 else _bdc("#5a5a64")
        return _bdc("#0a0810")

    c.plane("left", ((1.85, 3.15), (2.1, 2.1), (0, 70)), gate)
    # candado grande
    sx, sy = c.P(2.5, 2.12, 30)
    d = ImageDraw.Draw(c.img)
    d.rectangle([sx - 5, sy - 6, sx + 5, sy + 4], fill=_bdc("#c8a040"), outline=INKC)
    d.arc([sx - 4, sy - 13, sx + 4, sy - 3], 180, 360, fill=INKC, width=2)
    d.point((sx, sy - 1), fill=INKC)
    # calaveras y antorchas apagadas (con brasa roja)
    for x in (1.7, 3.3):
        sx, sy = c.P(x, 2.1, 84)
        d.ellipse([sx - 3, sy - 3, sx + 3, sy + 2], fill=_bdc("#e8e0d0"), outline=INKC)
        d.point((sx - 1, sy - 1), fill=INKC)
        d.point((sx + 1, sy - 1), fill=INKC)
        c.line((x, 2.12, 48), (x, 2.2, 56), "#3a2a24", 2)
        sx, sy = c.P(x, 2.2, 57)
        d.ellipse([sx - 2, sy - 2, sx + 2, sy + 1], fill=_bdc("#ff6a3a" if ON else "#8a3a2a"))
        if ON:
            c.glow(x, 2.2, 57, 12, "#ff5a2a", 70)
    # runas rojas que brillan en el arco
    for k in range(5):
        sx, sy = c.P(1.7 + k * 0.4, 2.12, 82)
        d.line([(sx - 1, sy - 2), (sx + 1, sy + 1)], fill=_bdc("#ff4a4a" if ON else "#8a2a2a"))
    # escombros, huesos y musgo
    for (x, y, s) in ((0.5, 2.6, 14), (4.4, 2.5, 18), (0.9, 2.8, 8), (4.0, 2.85, 9)):
        c.paste(boulder_img("#6a6674", int(x * 37 + y * 11), s, mirror=x > 2), x, y, 0, 0.5, 56 / 72)
    d.line([(c.P(1.2, 2.7, 0)[0] - 4, c.P(1.2, 2.7, 0)[1]), (c.P(1.2, 2.7, 0)[0] + 4, c.P(1.2, 2.7, 0)[1] - 2)], fill=_bdc("#e8e0d0"), width=2)
    # niebla morada que sale por la reja
    if ON:
        c.glow(2.5, 2.2, 10, 30, "#8a4ad8", 60)
    return c.outline()


for _bd_name, _bd_make in (
    ("wd_house_a", make_cottage),
    ("wd_house_b", make_townhouse),
    ("wd_house_c", make_stonehouse),
    ("wd_karaoke", make_tavern),
    ("wd_casino", make_casino),
    ("wd_dungeon", make_dungeon),
):
    save4(_bd_name, _bd_make, toggle=True)
print("construcciones listas")
