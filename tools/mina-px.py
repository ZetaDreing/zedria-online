# Boca de la mina del mundo (wd_cave, 5×3): una ruina antigua tallada en un cerro.
# Cerro con pasto encima, muro de piedra derruido con musgo y enredaderas, arco de
# dovelas con la entrada minera (vigas, rieles, letrero), runas que brillan, pilares
# rotos, un monolito curvo arriba, rocas y raíces. Se ejecuta DENTRO de hotel-art.py
# (después de tavern-px: usa PX, vox, boulder_img, ICON_PICKS, save4).
import math as _cm
import random as _crnd


def _ch(*v):
    h = 2166136261
    for x in v:
        h = ((h ^ (int(x) & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    return h


def _mix(a, b, t):
    a, b = _c(a), _c(b)
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)) + (255,)


# ── el cerro ──
def _bump(x, y):
    dx = (x - 2.45) / 2.45
    dy = (y - 1.1) / 1.25
    r2 = dx * dx + dy * dy
    if r2 >= 1:
        return 0.0
    n = 4 * _cm.sin(x * 3.1 + y * 2.3) + 2.5 * _cm.sin(x * 6.7 - y * 5.1)
    return max(0.0, 86 * (1 - r2) ** 0.7 + n * (1 - r2))


def _hill(x, y):
    """El cerro: un montículo y, pegado al muro, la tierra que el muro detiene"""
    h = _bump(x, y)
    if 0.5 < x < 4.5 and 0.5 < y < FY0 + 0.02:
        fx = min(1.0, (x - 0.5) / 0.45, (4.5 - x) / 0.45)
        fy = min(1.0, (y - 0.5) / 0.7)
        h = max(h, (54 + 3 * _cm.sin(x * 3.1)) * fx * fy + 2 * _cm.sin(x * 7 + y * 5))
    return h


_GR = ("#3e7a34", "#4f9a3e", "#5aa84a", "#6ab84a", "#7cc65a")
_ROCK = ("#6e6458", "#7e7264", "#8a7c6c", "#968878", "#a4968a")
_ST = ("#7c7a74", "#8c8a82", "#9a978e", "#a8a49a", "#b6b2a6")
_MOSS = ("#3e6a34", "#4a7e3a", "#5a923e")

# entrada: arco centrado en x = 2.5
AX, AW, AZ, AH = 2.5, 0.66, 20, 24
FY0, FY1 = 2.36, 2.72  # muro (frente en FY1)
TUN_Y = 1.25  # fondo del túnel


def _in_arch(x, z, grow=0.0):
    u = (x - AX) / (AW + grow)
    if abs(u) >= 1:
        return False
    return z < AZ + (AH + grow * 32) * _cm.sqrt(1 - u * u)


def _wall_top(x):
    t = 58 + 3 * _cm.sin(x * 3.1) + 2 * _cm.sin(x * 11)
    if x < 1.05:
        t -= (1.05 - x) * 34
    if 3.75 < x < 4.15:
        t -= 13 * _cm.sin((x - 3.75) / 0.4 * _cm.pi)
    if x > 4.15:
        t -= (x - 4.15) * 26
    return t


def _blocks(x, z, rh=8, bw=15, pal=_ST, seed=1):
    row = int(z // rh)
    off = (row % 2) * (bw // 2)
    u = x * 32 + off
    if z % rh < 1 or u % bw < 1:
        return _c("#4a463e")
    k = _ch(row, int(u // bw), seed) % 5
    col = pal[1 + k % 3]
    if z % rh > rh - 2:
        col = pal[0]
    elif u % bw < 2:
        col = pal[4] if k % 2 else pal[3]
    return _c(col)


def _moss(x, y, z, top):
    """Musgo arriba del muro y enredaderas que cuelgan (por columnas)"""
    col = int(x * 32) // 3
    hang = _ch(col, 77) % 26 if _ch(col, 5) % 4 == 0 else _ch(col, 9) % 6
    if z > top - 3 - hang:
        k = _ch(int(x * 32), int(z), 3) % 7
        return _c(_MOSS[k % 3] if k else _GR[3])
    return None


def _crescent(x, y, z, zb):
    t = (z - zb) / 58
    if not (0 <= t <= 1):
        return False
    cx = 3.3 + 0.34 * _cm.sin(t * 2.5)
    r = 0.3 * (1 - t) ** 0.7 + 0.035
    return (x - cx) ** 2 + ((y - 0.95) * 1.6) ** 2 < r * r


_ZB = None


def cave_fn(x, y, z):
    global _ZB
    if _ZB is None:
        _ZB = _hill(3.3, 0.95) - 6
    # Monolito curvo sobre el cerro
    if z > _ZB and 2.9 < x < 3.95 and 0.7 < y < 1.2 and _crescent(x, y, z, _ZB):
        k = _ch(int(x * 32), int(z), int(y * 32)) % 11
        t = (z - _ZB) / 58
        cx = 3.3 + 0.34 * _cm.sin(t * 2.5)
        if x < cx - 0.05 and k < 6:
            return _c(_MOSS[k % 3])
        if k == 0:
            return _c("#5a5852")
        return _c(_ST[2 if x < cx else 1])
    in_tun = TUN_Y < y < FY1 + 0.01 and _in_arch(x, z)
    if in_tun:
        if z < 2:
            # Piso del túnel: tierra oscura hacia adentro
            return _mix("#0a0608", "#4a3626", max(0.0, (y - TUN_Y) / (FY1 - TUN_Y)) ** 1.4)
        return None
    # Muro del frente
    if FY0 <= y < FY1 and 0.55 <= x < 4.45:
        top = _wall_top(x)
        if z < top:
            # Dovelas alrededor del arco
            if _in_arch(x, z, 0.16):
                a = _cm.atan2(z - AZ, (x - AX) * 32)
                seg = int((a + 0.2) / 0.27)
                if abs(((a + 0.2) / 0.27) % 1) < 0.12 or _in_arch(x, z, 0.02) and not _in_arch(x, z, 0.0):
                    return _c("#4a463e")
                key = z > AZ + AH + 1 and abs(x - AX) < 0.12
                return _c("#c4beb0" if key else _ST[3 + seg % 2])
            # Tablas de runas
            if y > FY1 - 0.06:
                for tx in (1.42, 3.22):
                    if tx <= x < tx + 0.36 and 10 <= z < 40:
                        u = (x - tx) * 32
                        v = z - 10
                        if u < 1.5 or u > 10 or v < 1.5 or v > 28:
                            return _c("#3a3832")
                        g = (int(v) // 3) % 3 != 2 and (_ch(int(u) // 2, int(v) // 3, int(tx * 10)) % 3 == 0)
                        if g:
                            return _c("#e8fcff" if ON else "#a8d8e8")
                        return _c("#4aa8d8" if ON else "#2e6a88")
            m = _moss(x, y, z, top)
            if m and (y > FY1 - 0.05 or z > top - 2):
                return m
            col = _blocks(x, z)
            # Hiedra en manchas
            if _ch(int(x * 32) // 5, int(z) // 5, 21) % 9 == 0:
                return _c(_MOSS[_ch(int(x * 32), int(z)) % 3])
            return col
    # Pilares rotos a los lados
    for (px0, px1, h0) in ((0.12, 0.6, 70), (4.4, 4.88, 86)):
        if px0 <= x < px1 and 2.26 <= y < 2.82:
            top = h0 + 6 * _cm.sin(x * 37) + 4 * _cm.sin(y * 29)
            if z < top:
                m = _moss(x, y, z, top)
                if m:
                    return m
                # basa y capitel un poco más claros
                if z < 6:
                    return _c(_ST[4])
                return _blocks(x + y, z, 12, 16, _ST, 7)
    # Cerro (detrás del muro)
    if y < FY0 + 0.02:
        H = _hill(x, y)
        if z < H:
            # Paredes del túnel (oscuras hacia el fondo)
            if TUN_Y - 0.08 < y and z < H - 4 and _in_arch(x, z, 0.08):
                d = (y - TUN_Y) / (FY1 - TUN_Y)
                return _mix("#07040a", "#3a2a20", max(0.0, min(1.0, d)) ** 1.6)
            if z > H - 4:
                # Pasto con normal del terreno (se ve redondito); donde es muy empinado, roca
                hx = (_hill(x + 0.05, y) - _hill(x - 0.05, y)) / (0.1 * 32)
                hy = (_hill(x, y + 0.05) - _hill(x, y - 0.05)) / (0.1 * 32)
                if hx * hx + hy * hy < 2.6 or _ch(int(x * 32) // 4, int(z) // 4) % 3 == 0:
                    k = _ch(int(x * 32), int(y * 32)) % 97
                    m = _cm.sin(x * 5.3 + y * 3.1) + 0.6 * _cm.sin(x * 11 - y * 9)
                    col = "#f2d04a" if k == 0 else ("#e8e4f0" if k == 1 else _GR[1 if m < -0.5 else (2 if m < 0.6 else 3)])
                    if _ch(int(x * 32), int(y * 32), 4) % 13 == 0:
                        col = _GR[4]  # matitas claras
                    return (_c(col), (-hx, -hy, 1.0))
                band = int(z // 6)
                return (_c(_ROCK[1 + _ch(band, int(x * 32) // 7, int(y * 32) // 7) % 3]), (-hx, -hy, 0.7))
            # Roca en capas
            band = int((z + 3 * _cm.sin(x * 5)) // 6)
            k = _ch(band, int(x * 32) // 9, int(y * 32) // 9) % 5
            if (z + 3 * _cm.sin(x * 5)) % 6 < 1:
                return _c(_ROCK[0])
            return _c(_ROCK[k])
    return None


def make_cave():
    c = PX(5, 3, 112)
    c.shadow(0.0, 0.1, 5.0, 3.0, 60)
    # Rocas de atrás (quedan detrás del cerro)
    for (x, y, h, sd) in ((0.35, 1.2, 30, 3), (4.7, 1.0, 34, 5), (0.15, 2.0, 22, 8)):
        c.paste(boulder_img("#8a8278", sd * 13 + 7, h, mirror=sd % 2 == 0), x, y, 0, 0.5, 56 / 72)
    vox(c, cave_fn, 0.05, 4.95, 0.0, 2.9, 0, 112)
    # Pinos y matorrales sobre el cerro (atrás)
    try:
        pine = Image.open(os.path.join(OUT, "pine_0.png")).convert("RGBA")
        bush = Image.open(os.path.join(OUT, "bush_0.png")).convert("RGBA")
        for (x, y, im, k) in ((4.35, 0.55, pine, 1.0), (0.75, 0.75, pine, 0.8), (1.6, 0.35, bush, 1.0), (4.55, 1.5, bush, 1.0)):
            if k != 1.0:
                im = pxkit.rescale(im, int(im.width * k), int(im.height * k))  # sin pixeles falsos
            c.paste(im, x, y, _hill(x, y) - 2, 0.5, (im.height - 16 * k) / im.height)
    except FileNotFoundError:
        pass
    # Rieles que salen del túnel
    for k in range(7):
        yy = 1.95 + k * 0.15
        c.box(2.22, yy, 0, 0.56, 0.07, 2, "#6a4426", t_wood, ink=False)
    for x in (2.3, 2.66):
        c.box(x, 1.85, 2, 0.04, 1.12, 2, "#b8bec8", ink=False)
    # Marco de vigas dentro del arco (con refuerzos)
    WD = "#7a5236"
    c.box(1.99, 2.5, 0, 0.09, 0.09, 34, WD, t_wood)
    c.box(2.92, 2.5, 0, 0.09, 0.09, 34, WD, t_wood)
    c.box(1.95, 2.48, 33, 1.1, 0.12, 7, WD, t_wood)
    c.line((2.08, 2.59, 26), (2.26, 2.59, 33), "#4a3020", 2)
    c.line((2.92, 2.59, 26), (2.74, 2.59, 33), "#4a3020", 2)
    # Letrero con picos cruzados colgando arriba de la viga
    c.line((2.3, 2.6, 46), (2.3, 2.6, 41), "#2a1a12")
    c.line((2.7, 2.6, 46), (2.7, 2.6, 41), "#2a1a12")
    c.box(2.18, 2.6, 30, 0.64, 0.04, 12, "#c9a06b", t_wood)
    c.paste(ICON_PICKS, 2.5, 2.66, 31, 0.5, 1.0)
    # Faroles de hierro a los lados del arco
    for x in (1.83, 3.1):
        c.box(x, 2.73, 30, 0.08, 0.08, 9, "#3a3430", t_iron)
        lx, ly = c.P(x + 0.04, 2.82, 34)
        d = ImageDraw.Draw(c.img)
        d.rectangle([lx - 2, ly - 3, lx + 1, ly + 1], fill=_c("#ffd36a" if ON else "#7a6440"))
        if ON:
            d.point((lx - 1, ly - 2), fill=(255, 255, 230, 255))
            c.glow(x + 0.04, 2.82, 34, 14, "#ffcf6a", 80)
    # Raíces que bajan por el pilar derecho y el muro
    rnd = _crnd.Random(12)
    for (x0, z0, ln) in ((4.42, 84, 50), (4.3, 60, 30), (0.98, 46, 24), (3.95, 46, 26)):
        x, z = x0, z0
        for k in range(ln):
            nx = x + rnd.uniform(-0.012, 0.012)
            nz = z - 1
            c.line((x, 2.84, z), (nx, 2.84, nz), "#5a3424" if k % 5 else "#3a2018", 2 if k < ln * 0.6 else 1)
            x, z = nx, nz
    # Escombros y rocas al frente
    for (x, y, h, sd) in ((0.72, 2.97, 14, 2), (1.12, 2.96, 8, 6), (3.92, 2.98, 11, 4), (4.95, 2.6, 18, 9), (1.95, 2.98, 7, 11), (3.08, 2.98, 7, 13)):
        c.paste(boulder_img("#8a8278", sd * 17 + 3, h, mirror=sd % 2 == 0), x, y, 0, 0.5, 56 / 72)
    # Hongos rojos y florecitas
    d = ImageDraw.Draw(c.img)
    for (x, y) in ((0.7, 2.95), (0.78, 2.9), (0.62, 2.88), (4.62, 2.94)):
        sx, sy = c.P(x, y, 0)
        d.rectangle([sx, sy - 3, sx, sy], fill=_c("#e8dcc8"))
        d.rectangle([sx - 2, sy - 5, sx + 2, sy - 3], fill=_c("#c8302a"))
        d.point((sx - 1, sy - 5), fill=_c("#f4e8d8"))
        d.point((sx + 1, sy - 4), fill=_c("#f4e8d8"))
    # Brillo de las runas y chispitas mágicas
    for tx in (1.6, 3.4):
        if ON:
            c.glow(tx, FY1 + 0.02, 25, 22, "#6ad0ff", 110)
        for k in range(7):
            sx, sy = c.P(tx + rnd.uniform(-0.35, 0.35), FY1 + 0.15, rnd.uniform(6, 52))
            col = rnd.choice(("#e8fcff", "#9ae4ff", "#f6e08a"))
            if ON or k % 2:
                ImageDraw.Draw(c.over).point((int(sx), int(sy)), fill=_c(col))
    if os.environ.get("CAVE_DBG"):
        return c.img
    return c.outline()


save4("wd_cave", make_cave, toggle=True)
print("mina lista")
