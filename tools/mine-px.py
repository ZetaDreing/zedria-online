# Edificios de la entrada de la mina, rehechos en pixel art con el mismo estilo
# que las rocas y cristales de las cuevas: contorno de tinta, rampas de color,
# texturas (tablas, ladrillo, hierro con remaches) y luces.
# Se ejecuta DENTRO de tools/hotel-art.py (al final, después de cave-px.py) y
# reemplaza los dibujos viejos de: mn_entrance, mn_elevator, mn_smith,
# mn_guild, mn_furnace, mn_anvil y mn_rack.
import math as _m
import random as _r

INKC = (34, 24, 32, 255)


def _h(*a):
    v = 2166136261
    for x in a:
        v = ((v ^ (int(x) & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    return v


def _c(col):
    return hexc(col) if isinstance(col, str) else tuple(col[:3]) + (255,)


def _sh(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c[:3]) + (255,)


# ── texturas: (cara, a, b, color base) → color.  a/b en pixeles de la cara ──
def t_plain(face, a, b, c):
    return c


def t_wood(face, a, b, c, w=6):
    """Tablas: en los lados van de pie; arriba, acostadas. Vetas y clavos"""
    if face == "top":
        k, along = int(b // w), a
        edge = b % w < 1
    else:
        k, along = int(a // w), b
        edge = a % w < 1
    if edge:
        return _sh(c, 0.62)
    tint = 0.92 + (_h(k, 7) % 5) * 0.04
    if (_h(k, int(along // 3), 3) % 11) == 0:
        return _sh(c, tint * 0.8)
    return _sh(c, tint)


def t_brick(face, a, b, c, bw=10, bh=5):
    if face == "top":
        return _sh(c, 1.0 - (_h(int(a // 4), int(b // 4)) % 3) * 0.05)
    row = int(b // bh)
    off = (bw // 2) if row % 2 else 0
    col = int((a + off) // bw)
    if b % bh < 1 or (a + off) % bw < 1:
        return _sh(c, 0.55)
    tint = 0.88 + (_h(row, col, 11) % 5) * 0.05
    if (a + off) % bw < 2 and b % bh < 2:
        tint += 0.12
    return _sh(c, tint)


def t_cobble(face, a, b, c):
    cx, cy = int(a // 7), int(b // 5)
    if a % 7 < 1 or b % 5 < 1:
        return _sh(c, 0.6)
    return _sh(c, 0.86 + (_h(cx, cy, 5) % 6) * 0.05)


def t_iron(face, a, b, c):
    if face != "top" and (int(a) % 9 == 2 and int(b) % 9 == 3):
        return _sh(c, 1.5)  # remache
    if face != "top" and int(a) % 9 == 3 and int(b) % 9 == 4:
        return _sh(c, 0.55)
    return _sh(c, 0.95 + (_h(int(a // 2), int(b // 2)) % 3) * 0.03)


def t_cloth(face, a, b, c, c2=None, sw=6):
    if c2 is None:
        return c
    return c if int(a // sw) % 2 == 0 else c2


class PX:
    """Lienzo de un mueble de w×d casillas (igual que Iso) con sólidos de pixel art"""

    def __init__(self, w, d, height):
        self.w, self.d = w, d
        self.W = (w + d) * 32
        self.base = (w + d) * 16
        self.H = self.base + height
        self.img = Image.new("RGBA", (self.W, self.H), (0, 0, 0, 0))
        # Sombra (debajo) y resplandores (encima): no llevan contorno
        self.under = Image.new("RGBA", (self.W, self.H), (0, 0, 0, 0))
        self.over = Image.new("RGBA", (self.W, self.H), (0, 0, 0, 0))
        self.top = self.H - self.base

    def P(self, x, y, z):
        return (self.d * 32 + (x - y) * 32, self.top + (x + y) * 16 - z)

    def layer(self):
        return Image.new("RGBA", (self.W, self.H), (0, 0, 0, 0))

    def _face(self, px, kind, rng, fn):
        """Pinta una cara buscando qué punto del sólido cae en cada pixel"""
        (x0, x1), (y0, y1), (z0, z1) = rng
        ox = self.d * 32
        pts = []
        if kind == "top":
            pts = [self.P(x0, y0, z1), self.P(x1, y0, z1), self.P(x1, y1, z1), self.P(x0, y1, z1)]
        elif kind == "left":
            pts = [self.P(x0, y1, z0), self.P(x1, y1, z0), self.P(x1, y1, z1), self.P(x0, y1, z1)]
        else:
            pts = [self.P(x1, y0, z0), self.P(x1, y1, z0), self.P(x1, y1, z1), self.P(x1, y0, z1)]
        minx = max(0, int(min(p[0] for p in pts)) - 1)
        maxx = min(self.W - 1, int(max(p[0] for p in pts)) + 1)
        miny = max(0, int(min(p[1] for p in pts)) - 1)
        maxy = min(self.H - 1, int(max(p[1] for p in pts)) + 1)
        e = 1e-6
        for py in range(miny, maxy + 1):
            for pxx in range(minx, maxx + 1):
                cx, cy = pxx + 0.5, py + 0.5
                u = (cx - ox) / 32
                if kind == "top":
                    s = (cy - self.top + z1) / 16
                    x, y = (s + u) / 2, (s - u) / 2
                    if x0 - e <= x <= x1 + e and y0 - e <= y <= y1 + e:
                        col = fn("top", (x - x0) * 32, (y - y0) * 32)
                        if col:
                            px[pxx, py] = col
                elif kind == "left":
                    x = u + y1
                    z = self.top + (x + y1) * 16 - cy
                    if x0 - e <= x <= x1 + e and z0 - e <= z <= z1 + e:
                        col = fn("left", (x - x0) * 32, z - z0)
                        if col:
                            px[pxx, py] = col
                else:
                    y = x1 - u
                    z = self.top + (x1 + y) * 16 - cy
                    if y0 - e <= y <= y1 + e and z0 - e <= z <= z1 + e:
                        col = fn("right", (y1 - y) * 32, z - z0)
                        if col:
                            px[pxx, py] = col

    def box(self, x, y, z, sx, sy, sz, col, tex=t_plain, ink=True, lit=(1.1, 0.88, 0.7), faces="tlr", rim=True):
        """Caja con textura, luz (arriba clara, izquierda media, derecha oscura) y
        aristas: brillo en las de enfrente, tinta en la silueta"""
        c = _c(col)
        lay = self.layer()
        px = lay.load()
        rng = ((x, x + sx), (y, y + sy), (z, z + sz))
        for f, k in (("t", 0), ("l", 1), ("r", 2)):
            if f not in faces:
                continue
            kind = {"t": "top", "l": "left", "r": "right"}[f]
            base = _sh(c, lit[k])
            self._face(px, kind, rng, lambda fc, a, b, base=base: tex(fc, a, b, base))
        d = ImageDraw.Draw(lay)
        if rim:
            # arista de arriba al frente (clara) y la esquina de enfrente
            if "t" in faces:
                d.line([self.P(x, y + sy, z + sz), self.P(x + sx, y + sy, z + sz), self.P(x + sx, y, z + sz)], fill=_sh(c, 1.32))
            if "l" in faces and "r" in faces and sz > 2:
                d.line([self.P(x + sx, y + sy, z), self.P(x + sx, y + sy, z + sz)], fill=_sh(c, 1.0))
        if ink:
            sil = [self.P(x, y, z + sz), self.P(x + sx, y, z + sz), self.P(x + sx, y, z), self.P(x + sx, y + sy, z), self.P(x, y + sy, z), self.P(x, y + sy, z + sz)]
            if faces == "tlr":
                d.line(sil + [sil[0]], fill=INKC)
        self.img.alpha_composite(lay)

    def plane(self, kind, rng, fn):
        """Algo pintado sobre una cara (letreros, aberturas): fn(a, b) → color o None"""
        lay = self.layer()
        self._face(lay.load(), kind, rng, lambda fc, a, b: fn(a, b))
        self.img.alpha_composite(lay)

    def poly(self, pts3, col, ink=INKC):
        d = ImageDraw.Draw(self.img)
        pts = [tuple(round(v) for v in self.P(*p)) for p in pts3]
        d.polygon(pts, fill=_c(col), outline=ink)

    def line(self, a, b, col, w=1):
        ImageDraw.Draw(self.img).line([self.P(*a), self.P(*b)], fill=_c(col), width=w)

    def paste(self, im, x, y, z, ax=0.5, ay=1.0):
        sx, sy = self.P(x, y, z)
        self.img.alpha_composite(im, (round(sx - im.width * ax), round(sy - im.height * ay)))

    def glow(self, x, y, z, r, col, a=90):
        lay = self.layer()
        d = ImageDraw.Draw(lay)
        cx, cy = self.P(x, y, z)
        for k in range(3):
            rr = r * (1 - k * 0.3)
            d.ellipse([cx - rr, cy - rr * 0.6, cx + rr, cy + rr * 0.6], fill=_c(col)[:3] + (a // 3,))
        self.over.alpha_composite(lay)

    def shadow(self, x0, y0, x1, y1, a=70):
        lay = self.layer()
        ImageDraw.Draw(lay).polygon([self.P(x0, y0, 0), self.P(x1, y0, 0), self.P(x1, y1, 0), self.P(x0, y1, 0)], fill=(14, 10, 16, a))
        self.under.alpha_composite(lay)

    def puff(self, x, y, z, r, k=0):
        """Bocanada de humo en pixel art (tres tonos)"""
        d = ImageDraw.Draw(self.img)
        cx, cy = self.P(x, y, z)
        cx, cy = round(cx), round(cy)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=_c(("#a8a2ac", "#bcb6c0", "#cfcad2")[k % 3]))
        d.ellipse([cx - r + 1, cy - r + 1, cx + r - 3, cy + r - 3], fill=_c(("#c4bec8", "#d6d0da", "#e6e2ea")[k % 3]))

    def outline(self):
        body = _outline_layer(self.img, INKC)
        out = self.under.copy()
        out.alpha_composite(body)
        out.alpha_composite(self.over)
        self.img = out
        return self.img


def save4(name, make, toggle=False):
    """Guarda las 4 vistas (de espaldas se ve igual; las impares, en espejo)"""
    global ON
    for on in ((False, True) if toggle else (False,)):
        ON = on
        img = make()
        for r in range(4):
            out = img.transpose(Image.FLIP_LEFT_RIGHT) if r % 2 else img
            save(out, f"{name}_{r}" + ("_on" if on else ""))
    ON = False


def _icon(px_rows, pal):
    """Iconito de pixeles para letreros"""
    w, h = len(px_rows[0]), len(px_rows)
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    p = im.load()
    for y, row in enumerate(px_rows):
        for x, ch in enumerate(row):
            if ch in pal:
                p[x, y] = _c(pal[ch])
    return im


ICON_PICKS = _icon(
    [
        ".kkk.....kkk.",
        "kSSSk...kSSSk",
        ".kkSSk.kSSkk.",
        "...kSkkkSk...",
        "....kWkWk....",
        ".....kWk.....",
        "....kWkWk....",
        "...kWk.kWk...",
        "..kWk...kWk..",
        ".kWk.....kWk.",
        ".kk.......kk.",
    ],
    {"k": INKC, "S": "#c8d0dc", "W": "#a0683a"},
)
ICON_ANVIL = _icon(
    [
        "kkkkkkkkkkk..",
        "kHHHHHHHHHHkk",
        "kIIIIIIIIIIIk",
        ".kkIIIIIIkkk.",
        "...kIIIIk....",
        "..kIIIIIIk...",
        ".kIIIIIIIIk..",
        ".kkkkkkkkkk..",
    ],
    {"k": INKC, "H": "#c8d0dc", "I": "#6a7280"},
)
ICON_SWORDS = _icon(
    [
        "kk.......kk",
        "kSk.....kSk",
        ".kSk...kSk.",
        "..kSk.kSk..",
        "...kSkSk...",
        "....kSk....",
        "...kGkGk...",
        "..kGk.kGk..",
        ".kWk...kWk.",
        "kWk.....kWk",
        "kk.......kk",
    ],
    {"k": INKC, "S": "#e4e8ee", "G": "#e0b040", "W": "#7a4a2a"},
)

WOOD = "#8a5a36"
WOOD_D = "#5e3c24"
STONE = "#8c8490"
IRON = "#5c6470"


# ══════════ bajada a la mina (2×2) ══════════
def make_entrance():
    c = PX(2, 2, 104)
    c.shadow(0.0, 0.0, 2.0, 1.2, 60)
    # Cerro de roca: peñascos grandes atrás, más chicos a los lados
    for (x, y, h, sd) in ((0.55, 0.15, 60, 3), (1.45, 0.1, 62, 5), (1.0, 0.05, 66, 9), (0.15, 0.6, 44, 4), (1.85, 0.55, 42, 6), (0.3, 0.95, 26, 8), (1.75, 0.95, 24, 2)):
        b = boulder_img("#8a7868", sd * 13 + 7, h, mirror=sd % 2 == 0)
        c.paste(b, x, y, 0, 0.5, 56 / 72)
    # Boca del túnel (hacia la izquierda de abajo): oscura con algo de luz adentro
    Y = 0.98

    def mouth(a, b):
        u = a / 32
        if not (0.08 <= u <= 0.92):
            return None
        top = 38 + 6 * _m.sin((u - 0.08) / 0.84 * _m.pi)
        if b > top:
            return None
        depth = min(1, b / top)
        if b < 6 and 0.3 <= u <= 0.7:
            return _c("#5a3418") if ON or True else None
        return _c("#0b0709") if depth > 0.45 or (int(a) + int(b)) % 2 else _c("#1e1210")

    c.plane("left", ((0.55, 1.45), (Y, Y), (0, 46)), mouth)
    # Rieles que salen del túnel
    for k in range(6):
        yy = 1.0 + k * 0.165
        c.box(0.74, yy, 0, 0.52, 0.07, 2, "#6a4426", t_wood, ink=False)
    for x in (0.8, 1.15):
        c.box(x, 0.9, 2, 0.05, 1.05, 2, "#b8bec8", ink=False)
    # Marco de vigas
    c.box(0.47, 0.92, 0, 0.12, 0.12, 50, WOOD, t_wood)
    c.box(1.41, 0.92, 0, 0.12, 0.12, 50, WOOD, t_wood)
    c.box(0.38, 0.9, 48, 1.24, 0.16, 10, WOOD, t_wood)
    # refuerzos en diagonal
    c.line((0.59, 1.04, 38), (0.75, 1.04, 48), WOOD_D, 2)
    c.line((1.41, 1.04, 38), (1.25, 1.04, 48), WOOD_D, 2)
    # Letrero con picos cruzados (colgado de la viga)
    c.line((0.78, 1.07, 58), (0.78, 1.07, 54), "#3a2a20")
    c.line((1.22, 1.07, 58), (1.22, 1.07, 54), "#3a2a20")

    def sign(a, b):
        if a < 1 or b < 1 or a > 13.6 * 1 + 13 or b > 15:
            return _c("#5e3c24")
        return t_wood("left", a, b, _c("#d2a868"), 5)

    c.box(0.66, 1.06, 38, 0.68, 0.04, 16, "#d2a868", t_wood)
    c.paste(ICON_PICKS, 1.0, 1.1, 39, 0.5, 1.0)
    # Faroles en los postes
    for x in (0.42, 1.52):
        c.box(x, 1.04, 30, 0.1, 0.1, 9, "#3a3430", t_iron)
        lamp = "#ffd36a"
        lx, ly = c.P(x + 0.05, 1.14, 34)
        d = ImageDraw.Draw(c.img)
        d.rectangle([lx - 2, ly - 3, lx + 1, ly + 1], fill=_c(lamp))
        d.point((lx - 1, ly - 2), fill=(255, 255, 230, 255))
    # Carrito con mineral a un lado
    c.box(0.12, 1.36, 3, 0.42, 0.42, 14, "#5a6270", t_iron)
    c.box(0.15, 1.39, 17, 0.36, 0.36, 2, "#3a3e46", ink=False)
    rnd = _r.Random(4)
    for k in range(14):
        x, y = 0.18 + rnd.random() * 0.3, 1.42 + rnd.random() * 0.3
        sx, sy = c.P(x, y, 19 + rnd.random() * 3)
        col = rnd.choice(("#e8823e", "#f6c93c", "#8a7a68", "#e8823e", "#c8d0dc"))
        ImageDraw.Draw(c.img).rectangle([sx, sy, sx + 1, sy + 1], fill=_c(col))
    for (x, y) in ((0.15, 1.38), (0.47, 1.38), (0.15, 1.72), (0.47, 1.72)):
        sx, sy = c.P(x + 0.02, y + 0.06, 2)
        ImageDraw.Draw(c.img).ellipse([sx - 2, sy - 2, sx + 2, sy + 2], fill=_c("#2a2a2e"))
    return c.outline()


# ══════════ elevador (1×1) ══════════
def make_elevator():
    c = PX(1, 1, 100)
    c.shadow(0.02, 0.02, 0.98, 0.98)
    c.box(0.04, 0.04, 0, 0.92, 0.92, 6, STONE, t_cobble)
    # Jaula de atrás (rejilla en rombos) y piso de placa
    cage = _c("#4a525e")

    def lattice(a, b):
        if b < 0 or b > 66:
            return None
        if int(a + b) % 10 == 0 or int(a - b) % 10 == 0:
            return cage
        return None

    c.plane("left", ((0.12, 0.88), (0.12, 0.12), (6, 72)), lattice)
    c.plane("right", ((0.12, 0.12), (0.12, 0.88), (6, 72)), lattice)
    c.box(0.12, 0.12, 6, 0.76, 0.76, 2, "#7a8290", lambda f, a, b, cc: _sh(cc, 1.2) if (int(a) + int(b)) % 6 == 0 else cc, ink=False)
    for (x, y) in ((0.1, 0.1), (0.82, 0.1), (0.1, 0.82)):
        c.box(x, y, 6, 0.08, 0.08, 72, IRON, t_iron)
    # Cuerda al techo
    c.line((0.5, 0.5, 92), (0.5, 0.5, 24), "#2a2622")
    c.box(0.38, 0.38, 20, 0.24, 0.24, 4, "#6a5a48", t_wood)
    # Reja de enfrente (barras de pie) y el último poste
    bars = _c("#7a8494")

    def gate(a, b):
        if b < 0 or b > 66:
            return None
        if int(a) % 6 == 0 or int(b) in (2, 3, 63, 64):
            return bars
        return None

    c.plane("left", ((0.12, 0.88), (0.88, 0.88), (6, 72)), gate)
    c.plane("right", ((0.88, 0.88), (0.12, 0.88), (6, 72)), lambda a, b: bars if int(b) in (2, 3, 34, 35, 63, 64) or int(a) % 12 == 0 else None)
    c.box(0.82, 0.82, 6, 0.08, 0.08, 72, IRON, t_iron)
    # Techo de la jaula y la caja de la polea
    c.box(0.06, 0.06, 78, 0.88, 0.88, 5, "#6a7380", t_iron)
    c.box(0.3, 0.3, 83, 0.4, 0.4, 6, "#4a525e", t_iron)
    # Rueda de la polea (de canto)
    lay = c.layer()
    d = ImageDraw.Draw(lay)
    R = 0.24
    rim = [c.P(0.5, 0.5 + R * _m.cos(t / 20 * _m.tau), 100 + 32 * R * 1.2 * _m.sin(t / 20 * _m.tau)) for t in range(20)]
    d.polygon(rim, fill=_c("#3a4048"), outline=INKC)
    inner = [c.P(0.5, 0.5 + R * 0.72 * _m.cos(t / 20 * _m.tau), 100 + 32 * R * 0.86 * _m.sin(t / 20 * _m.tau)) for t in range(20)]
    d.polygon(inner, fill=None, outline=_c("#8a94a2"))
    for k in range(4):
        t = k / 4 * _m.tau + 0.4
        d.line([c.P(0.5, 0.5, 100), c.P(0.5, 0.5 + R * 0.72 * _m.cos(t), 100 + 32 * R * 0.86 * _m.sin(t))], fill=_c("#8a94a2"))
    hx, hy = c.P(0.5, 0.5, 100)
    d.rectangle([hx - 1, hy - 1, hx + 1, hy + 1], fill=_c("#c8d0dc"))
    c.img.alpha_composite(lay)
    # Foco y botonera
    c.box(0.84, 0.86, 40, 0.06, 0.1, 14, "#3a3e44", t_iron)
    bx, by = c.P(0.9, 0.93, 50)
    ImageDraw.Draw(c.img).point((bx - 1, by), fill=_c("#e0453a"))
    ImageDraw.Draw(c.img).point((bx - 1, by + 3), fill=_c("#5ad46a" if ON else "#2a5a30"))
    lx, ly = c.P(0.88, 0.88, 86)
    ImageDraw.Draw(c.img).rectangle([lx - 2, ly - 2, lx + 1, ly + 1], fill=_c("#ffd36a" if ON else "#8a7a58"), outline=INKC)
    return c.outline()


# ══════════ puestos (2×1): herrería y gremio ══════════
def make_smith():
    c = PX(2, 1, 124)
    c.shadow(0.0, 0.0, 2.0, 1.0)
    # Chimenea atrás a la derecha y su humito
    c.box(1.55, 0.04, 0, 0.32, 0.3, 118, "#8a5a4a", t_brick)
    c.box(1.52, 0.01, 114, 0.38, 0.36, 6, "#6a4a3e", t_brick)
    # Pared de atrás de piedra con herramientas colgadas
    c.box(0.04, 0.04, 0, 1.5, 0.12, 70, STONE, t_brick)
    for k, (x, kind) in enumerate(((0.3, "tong"), (0.55, "ham"), (0.8, "saw"), (1.12, "ham"))):
        sx, sy = c.P(x, 0.16, 58)
        d = ImageDraw.Draw(c.img)
        d.point((sx, sy - 2), fill=INKC)
        if kind == "ham":
            d.line([(sx, sy), (sx, sy + 12)], fill=_c("#8a5a36"), width=2)
            d.rectangle([sx - 3, sy, sx + 3, sy + 3], fill=_c("#7a8290"), outline=INKC)
        elif kind == "tong":
            d.line([(sx - 1, sy), (sx - 3, sy + 13)], fill=_c("#4a525e"), width=1)
            d.line([(sx + 1, sy), (sx + 3, sy + 13)], fill=_c("#4a525e"), width=1)
        else:
            d.rectangle([sx - 2, sy, sx + 2, sy + 14], fill=_c("#a8b0bc"), outline=INKC)
    # Fuego de la fragua (al fondo, se ve por debajo del techo)
    c.box(1.2, 0.18, 0, 0.32, 0.3, 22, "#6a6068", t_brick)
    c.box(1.24, 0.22, 22, 0.24, 0.22, 1, "#ff7a2a", lambda f, a, b, cc: _c(("#ffd23a", "#ff9a2a", "#e0451f")[_h(int(a // 2), int(b // 2)) % 3]), ink=False)
    # Postes de enfrente
    for x in (0.06, 1.86):
        c.box(x, 0.84, 0, 0.09, 0.09, 84, WOOD, t_wood)
    # Mostrador: base de ladrillo y tablón encima
    c.box(0.12, 0.5, 0, 1.76, 0.34, 24, "#9a8a90", t_brick)
    c.box(0.06, 0.46, 24, 1.88, 0.44, 4, WOOD, t_wood)
    # Barras sobre el mostrador
    for k, col in enumerate(("#e07a3a", "#e07a3a", "#d4dae2", "#f6c93c", "#b05ae0")):
        x = 0.2 + k * 0.17 + (0.0 if k < 2 else 0.1)
        z = 28 + (3 if k == 1 else 0)
        c.box(x if k != 1 else 0.22, 0.6, z, 0.14, 0.1, 3, col, ink=True)
    c.box(1.25, 0.56, 28, 0.24, 0.2, 10, "#6a4a32", t_wood)  # cubeta
    c.box(1.28, 0.59, 37, 0.18, 0.14, 1, "#5ab8e0", ink=False)
    # Techo de tejas (de atrás alto a enfrente bajo)
    zb, zf = 100, 86
    y0, y1 = -0.02, 1.0
    for k in range(9):
        t0, t1 = k / 9, (k + 1) / 9
        ya, yb = y0 + (y1 - y0) * t0, y0 + (y1 - y0) * t1
        za, zb2 = zb + (zf - zb) * t0, zb + (zf - zb) * t1
        col = ("#8a3a2e", "#9a4434")[k % 2]
        c.poly([(-0.04, ya, za), (2.04, ya, za), (2.04, yb, zb2), (-0.04, yb, zb2)], col, ink=None)
        # tejitas
        for j in range(0, 22):
            x = -0.04 + j * 0.1 + (0.05 if k % 2 else 0)
            c.line((x, ya, za), (x, yb, zb2), _sh(_c(col), 0.7))
    # Canto del techo
    c.box(-0.04, 1.0, zf - 4, 2.08, 0.04, 4, "#6a2a22", ink=True)
    # Letrero colgante con el yunque
    c.line((0.86, 1.03, zf - 4), (0.86, 1.03, zf - 9), "#3a2a20")
    c.line((1.14, 1.03, zf - 4), (1.14, 1.03, zf - 9), "#3a2a20")
    c.box(0.76, 1.02, zf - 24, 0.48, 0.03, 15, "#d2a868", t_wood)
    c.paste(ICON_ANVIL, 1.0, 1.06, zf - 22, 0.5, 1.0)
    # Humo
    for k, (dx, dz, r) in enumerate(((0.0, 126, 4), (0.08, 134, 5), (0.02, 144, 6))):
        c.puff(1.71 + dx, 0.19, dz, r, k)
    return c.outline()


def make_guild():
    c = PX(2, 1, 118)
    c.shadow(0.0, 0.0, 2.0, 1.0)
    # Pared de atrás de tablas, con el tablón de misiones y el escudo
    c.box(0.04, 0.04, 0, 1.92, 0.12, 90, "#7a5236", t_wood)

    def board(a, b):
        if a < 1.5 or b < 1.5 or a > 30 or b > 25:
            return _c("#5e3c24")
        return _sh(_c("#c49a62"), 0.94 + (_h(int(a // 2), int(b // 2)) % 3) * 0.04)

    c.plane("left", ((0.18, 1.18), (0.16, 0.16), (36, 64)), board)
    rnd = _r.Random(5)
    for k in range(5):
        x = 0.25 + k * 0.17 + rnd.uniform(-0.02, 0.02)
        z = 42 + rnd.choice((0, 8, 4))

        def note(a, b, k=k):
            if b < 0:
                return None
            if int(b) % 3 == 1 and 2 <= a <= 6:
                return _c("#8a7a68")
            return _c(("#f3ead2", "#efe2c4", "#f6f0dc")[k % 3])

        c.plane("left", ((x, x + 0.13), (0.161, 0.161), (z, z + 12)), note)
        px_, py_ = c.P(x + 0.065, 0.17, z + 11)
        ImageDraw.Draw(c.img).point((px_, py_), fill=_c(("#e0453a", "#4a7ae0", "#5ad46a")[k % 3]))
    # Escudo con espadas
    sx, sy = c.P(1.55, 0.17, 66)
    lay = c.layer()
    d = ImageDraw.Draw(lay)
    d.polygon([(sx - 9, sy), (sx + 9, sy), (sx + 9, sy + 12), (sx, sy + 20), (sx - 9, sy + 12)], fill=_c("#3a5aa0"), outline=INKC)
    d.polygon([(sx - 7, sy + 2), (sx + 7, sy + 2), (sx + 7, sy + 11), (sx, sy + 17), (sx - 7, sy + 11)], outline=_c("#e0b040"))
    lay.alpha_composite(ICON_SWORDS, (int(sx - 5), int(sy + 3)))
    c.img.alpha_composite(lay)
    # Postes
    for x in (0.06, 1.86):
        c.box(x, 0.84, 0, 0.09, 0.09, 86, "#6a4a5a", t_wood)
    # Mostrador con lona al frente
    c.box(0.12, 0.5, 0, 1.76, 0.34, 24, "#7a5236", t_wood)

    def banner(a, b):
        if b < 4:
            return None
        if b < 6:
            return _c("#e0b040")
        return _c("#3a7a4a") if int(a // 7) % 2 == 0 else _c("#2f6a3e")

    c.plane("left", ((0.4, 1.6), (0.841, 0.841), (2, 22)), banner)
    c.box(0.06, 0.46, 24, 1.88, 0.44, 4, "#a8743e", t_wood)
    # Pociones, pergamino y mapa
    for k, col in enumerate(("#e0453a", "#4a9ae0", "#5ad46a", "#c45ae0")):
        x = 0.24 + k * 0.16
        c.box(x, 0.62, 28, 0.1, 0.1, 8, col, lambda f, a, b, cc: _sh(cc, 1.35) if a < 2 and b > 3 else cc)
        c.box(x + 0.03, 0.65, 36, 0.04, 0.04, 3, "#b8a888", ink=True)
    c.box(1.0, 0.6, 28, 0.42, 0.18, 1, "#efe2c4", lambda f, a, b, cc: _c("#8a7a68") if int(b) % 3 == 1 and 3 < a < 11 else cc)
    c.box(1.52, 0.58, 28, 0.3, 0.1, 5, "#f3ead2", ink=True)
    # Toldo a rayas con orilla de ondas
    zb, zf = 102, 86
    for k in range(8):
        t0, t1 = k / 8, (k + 1) / 8
        ya, yb = -0.02 + 1.02 * t0, -0.02 + 1.02 * t1
        za, zb2 = zb + (zf - zb) * t0, zb + (zf - zb) * t1
        for j in range(10):
            x0, x1 = -0.04 + j * 0.208, -0.04 + (j + 1) * 0.208
            col = "#3a8a52" if j % 2 == 0 else "#efe2c4"
            col = _sh(_c(col), 0.88 + 0.12 * t1)
            c.poly([(x0, ya, za), (x1, ya, za), (x1, yb, zb2), (x0, yb, zb2)], col, ink=None)
    # ondas del frente
    lay = c.layer()
    d = ImageDraw.Draw(lay)
    for j in range(10):
        x0 = -0.04 + j * 0.208
        a = c.P(x0, 1.0, zf)
        b = c.P(x0 + 0.208, 1.0, zf)
        col = _c("#3a8a52" if j % 2 == 0 else "#efe2c4")
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        d.polygon([a, b, (mx, my + 7)], fill=col, outline=INKC)
    c.img.alpha_composite(lay)
    c.line((-0.04, -0.02, zb), (2.04, -0.02, zb), INKC)
    return c.outline()


# ══════════ horno (1×1) ══════════
def make_furnace():
    c = PX(1, 1, 92)
    c.shadow(0.06, 0.06, 0.96, 0.96)
    c.box(0.1, 0.1, 0, 0.8, 0.8, 42, "#9a7a6e", t_brick)
    c.box(0.06, 0.06, 42, 0.88, 0.88, 4, "#6a5a5e", t_brick)
    c.box(0.2, 0.2, 46, 0.6, 0.6, 10, "#8a6a60", t_brick)
    c.box(0.32, 0.32, 56, 0.36, 0.36, 30, "#8a6a60", t_brick)
    c.box(0.29, 0.29, 86, 0.42, 0.42, 4, "#5a4a4e", t_brick)
    # Boca con arco (en la cara de la izquierda)
    fire = ("#ffd23a", "#ff9a2a", "#ff6a1f", "#e0451f")

    def mouth(a, b):
        u = a / 32
        cx = 0.5
        if abs(u - cx) > 0.2:
            return None
        top = 16 + 8 * _m.sqrt(max(0.0, 1 - ((u - cx) / 0.2) ** 2))
        if b < 3 or b > top:
            return None
        if b > top - 1.3:
            return _c("#3a2a28")
        if not ON:
            return _c("#141012") if (int(a) + int(b)) % 2 else _c("#1e1416")
        k = int((b - 3) / 5 + (_h(int(a // 2), int(b // 3)) % 2))
        return _c(fire[min(3, max(0, k))])

    c.plane("left", ((0.1, 0.9), (0.9, 0.9), (0, 30)), mouth)
    # Rejilla y carbón al pie
    c.box(0.3, 0.92, 0, 0.4, 0.06, 3, "#3a3e44", t_iron)
    for k in range(5):
        sx, sy = c.P(0.36 + k * 0.07, 0.97, 4)
        ImageDraw.Draw(c.img).rectangle([sx, sy, sx + 1, sy + 1], fill=_c("#ff7a2a" if ON and k % 2 else "#26222a"))
    # Ventanita en la otra cara
    c.plane("right", ((0.9, 0.9), (0.35, 0.65), (24, 34)), lambda a, b: _c("#ff9a2a" if ON else "#1a1214") if 1 < a < 8.6 and 1 < b < 9 else _c("#3a2a28"))
    if ON:
        # chispitas que salen de la chimenea
        for k, (dx, dz) in enumerate(((0.02, 96), (-0.04, 102), (0.05, 108))):
            sx, sy = c.P(0.5 + dx, 0.5, dz - 6)
            ImageDraw.Draw(c.img).point((sx, sy), fill=_c(fire[k]))
    return c.outline()


# ══════════ yunque (1×1) ══════════
def make_anvil():
    c = PX(1, 1, 48)
    c.shadow(0.1, 0.25, 0.95, 0.8)
    # Tronco bajito con anillos
    c.box(0.3, 0.32, 0, 0.42, 0.38, 10, "#7a5236", t_wood)
    c.box(0.3, 0.32, 10, 0.42, 0.38, 0.5, "#c49a62", lambda f, a, b, cc: _sh(cc, 0.78) if int(_m.hypot(a - 6.7, b - 6.1)) % 3 == 0 else cc, ink=False)
    I = "#56606e"
    # pie ancho, cintura angosta, mesa larga
    c.box(0.22, 0.34, 10, 0.58, 0.34, 4, I, t_iron)
    c.box(0.32, 0.4, 14, 0.36, 0.22, 3, I, t_iron)
    c.box(0.38, 0.43, 17, 0.24, 0.16, 6, I, t_iron)
    c.box(0.14, 0.36, 23, 0.66, 0.3, 9, I, t_iron, lit=(1.4, 0.92, 0.7))
    # cuerno: se va adelgazando hacia la derecha
    for k in range(7):
        t = k / 7
        w = 0.24 * (1 - t) + 0.02
        hz = 8 * (1 - t) + 1
        c.box(0.8 + k * 0.025, 0.51 - w / 2, 32 - hz, 0.026, w, hz, I, t_iron, ink=False, lit=(1.4, 0.92, 0.7), rim=False)
    # brillo de la mesa (bien pulida)
    c.line((0.2, 0.42, 32), (0.7, 0.42, 32), "#c8d0dc")
    # Martillo recargado en el tronco
    c.line((0.26, 0.74, 0), (0.18, 0.74, 20), "#8a5a36", 2)
    c.box(0.12, 0.7, 18, 0.12, 0.08, 5, "#8a94a2", t_iron)
    return c.outline()


# ══════════ armero (1×1) ══════════
def _standing(kind, blade, grip="#6a4426", guard="#e0b040", h=40):
    """Arma de pie (pixel a pixel): espada, hacha o lanza"""
    W = 13
    im = Image.new("RGBA", (W, h + 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    B, Bh, Bd = _c(blade), _sh(_c(blade), 1.3), _sh(_c(blade), 0.7)
    cx = W // 2
    if kind == "espada":
        d.rectangle([cx - 1, 2, cx + 1, h - 14], fill=B)
        d.line([(cx - 1, 3), (cx - 1, h - 15)], fill=Bh)
        d.line([(cx + 1, 3), (cx + 1, h - 15)], fill=Bd)
        d.point((cx, 1), fill=B)
        d.rectangle([cx - 4, h - 13, cx + 4, h - 12], fill=_c(guard))
        d.rectangle([cx - 1, h - 11, cx, h - 4], fill=_c(grip))
        d.rectangle([cx - 1, h - 3, cx + 1, h - 2], fill=_c(guard))
    elif kind == "hacha":
        d.rectangle([cx - 1, 4, cx, h - 2], fill=_c(grip))
        d.polygon([(cx + 1, 4), (cx + 5, 1), (cx + 6, 6), (cx + 6, 12), (cx + 5, 16), (cx + 1, 13)], fill=B)
        d.line([(cx + 6, 6), (cx + 6, 12)], fill=Bh)
        d.polygon([(cx - 2, 6), (cx - 4, 7), (cx - 4, 11), (cx - 2, 12)], fill=Bd)
    else:
        d.rectangle([cx - 1, 9, cx, h - 2], fill=_c(grip))
        d.polygon([(cx, 0), (cx + 2, 5), (cx + 1, 10), (cx - 2, 10), (cx - 3, 5)], fill=B)
        d.line([(cx - 1, 2), (cx - 2, 6)], fill=Bh)
        d.rectangle([cx - 2, 10, cx + 1, 11], fill=_c("#c44a3a"))
    return _outline_layer(im, INKC)


def make_rack():
    c = PX(1, 1, 76)
    c.shadow(0.08, 0.2, 0.95, 0.75)
    # Bastidor: dos postes, travesaño con muescas arriba y charola abajo
    for x in (0.12, 0.8):
        c.box(x, 0.34, 0, 0.08, 0.08, 52, WOOD, t_wood)
    c.box(0.1, 0.3, 0, 0.8, 0.24, 5, WOOD_D, t_wood)
    # Armas de pie (entre los postes)
    for k, (kind, col) in enumerate((("espada", "#c8d0dc"), ("hacha", "#9aa4b0"), ("lanza", "#d4dae2"), ("espada", "#8fe8f8"))):
        im = _standing(kind, col, h=44 if kind != "hacha" else 38)
        c.paste(im, 0.25 + k * 0.155, 0.44, 4, 0.5, 1.0)
    c.box(0.08, 0.3, 36, 0.84, 0.1, 6, WOOD, t_wood)
    # Escudo redondo recargado a un lado
    sx, sy = c.P(0.95, 0.72, 13)
    d = ImageDraw.Draw(c.img)
    d.ellipse([sx - 8, sy - 9, sx + 6, sy + 7], fill=_c("#a8642a"), outline=INKC)
    d.ellipse([sx - 6, sy - 7, sx + 4, sy + 5], outline=_c("#7a4420"))
    d.ellipse([sx - 3, sy - 3, sx + 1, sy + 1], fill=_c("#e0b040"), outline=INKC)
    return c.outline()


save4("mn_entrance", make_entrance)
save4("mn_elevator", make_elevator, toggle=True)
save4("mn_smith", make_smith)
save4("mn_guild", make_guild)
save4("mn_furnace", make_furnace, toggle=True)
save4("mn_anvil", make_anvil)
save4("mn_rack", make_rack)
print("edificios de la mina listos")
