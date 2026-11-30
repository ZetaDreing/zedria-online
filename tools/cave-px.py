# Cuevas de la mina, más vivas: estanques con orilla turquesa, musgo y pasto,
# escarcha y ceniza, cristales verdes que brillan, hongos rosas y azules y matitas.
# Se ejecuta DENTRO de tools/hotel-art.py (al final), con sus funciones a la mano.
import math as _m
import random as _r


def _periodic(x, y, seed, k=1.0):
    """Ruido que se repite igual en cada orilla de la casilla (empata con la vecina)"""
    u, v = x / TW * 2 * _m.pi, y / TH * 2 * _m.pi
    return (_m.sin(u * 2 + seed) * 0.4 + _m.sin(v * 2 + u + seed * 2) * 0.35 + _m.sin(u * 3 - v * 2 + seed * 3) * 0.25 + _m.sin(u * 5 + v * 3 + seed) * 0.15 * k)


def _tile(px_fn, name):
    tex = Image.new("RGBA", (TW, TH), (0, 0, 0, 255))
    p = tex.load()
    for y in range(TH):
        for x in range(TW):
            p[x, y] = px_fn(x, y)
    out = Image.new("RGBA", (TW, TH), (0, 0, 0, 0))
    out.paste(tex, (0, 0), diamond_mask())
    return out


def moss_floor(name, ramp, seed, blades=False, specks=None):
    """Musgo (o pasto, o escarcha): tres tonos por manchas, con puntitos y hojitas"""
    R = [hexc(c) for c in ramp]
    rnd = _r.Random(seed)

    def f(x, y):
        n = _periodic(x, y, seed)
        if n > 0.42:
            return R[3] if (x + y) % 2 or n > 0.62 else R[2]
        if n > 0.05:
            return R[2]
        if n < -0.5:
            return R[0] if (x + y) % 2 or n < -0.7 else R[1]
        return R[1]

    img = _tile(f, name)
    p = img.load()
    a = img.getchannel("A").load()
    for _ in range(26 if blades else 14):
        x, y = rnd.randrange(3, TW - 3), rnd.randrange(3, TH - 3)
        if not a[x, y] or not a[x, y - 2]:
            continue
        if blades:
            # hojita de pasto: dos pixeles hacia arriba, clarita la punta
            p[x, y] = R[0]
            p[x, y - 1] = R[2]
            p[x, y - 2] = R[4]
            if rnd.random() < 0.5 and a[x + 1, y]:
                p[x + 1, y - 1] = R[3]
        else:
            p[x, y] = R[4] if rnd.random() < 0.6 else R[0]
    if specks:
        for _ in range(8):
            x, y = rnd.randrange(4, TW - 4), rnd.randrange(3, TH - 3)
            if a[x, y]:
                p[x, y] = hexc(rnd.choice(specks))
    save(img, name)


def pond_tile(name, ramp, phase, seed=41):
    """Agua del estanque: honda y quieta, con ondas suaves y destellos"""
    R = [hexc(c) for c in ramp]
    rnd = _r.Random(seed)

    def f(x, y):
        n = _periodic(x, y, seed, 0.5)
        if n < -0.45:
            return R[0]
        if n > 0.55:
            return R[2] if (x + y) % 2 else R[1]
        return R[1]

    img = _tile(f, name)
    p = img.load()
    a = img.getchannel("A").load()
    for k in range(9):
        x, y = rnd.randrange(6, TW - 10), rnd.randrange(4, TH - 4)
        x = (x + phase * 3) % (TW - 8) + 2
        L = rnd.choice((3, 4, 5))
        for i in range(L):
            if a[x + i, y]:
                p[x + i, y] = R[3] if i in (0, L - 1) else R[2]
    for k in range(4):
        x, y = rnd.randrange(8, TW - 8), rnd.randrange(5, TH - 5)
        if (k + phase) % 2 and a[x, y]:
            p[x, y] = R[4]
    save(img, name)


moss_floor("floor_cave_moss", ("#2e4626", "#3f5e2e", "#52773a", "#6a9446", "#93bb5e"), 3, specks=("#6a5644", "#7a6450"))
moss_floor("floor_cave_grass", ("#2c4a24", "#3d652e", "#4f7f38", "#66994a", "#a2c86a"), 9, blades=True)
moss_floor("floor_ice_frost", ("#a8c8dc", "#c2dcea", "#d8ecf5", "#eaf6fb", "#ffffff"), 5, specks=("#8fb2cc",))
moss_floor("floor_magma_ash", ("#2e2629", "#3d3438", "#4a4045", "#5a5055", "#6e6468"), 7, specks=("#ff7a2a", "#ffb03a"))
for _ph in (0, 1):
    pond_tile("floor_pond" + ("2" if _ph else ""), ("#123a46", "#1b4f5c", "#27707a", "#4fb8b0", "#c8fff4"), _ph)
    pond_tile("floor_pondh" + ("2" if _ph else ""), ("#1a3a62", "#24507e", "#3a72a4", "#7ab8e0", "#ffffff"), _ph, 43)


# ══════════ adornos (sprites que se ven igual por los 4 lados) ══════════
def _ramp(col, n=5):
    c = hexc(col)[:3]
    out = []
    for k in range(n):
        t = k / (n - 1)
        dark = (18, 22, 40)
        if t < 0.5:
            out.append(_mix(dark, c, 0.35 + t * 1.3))
        else:
            out.append(_mix(c, (255, 255, 240), (t - 0.5) * 1.1))
    return out


def _rock_base(img, gx, gy, rx, seed, col="#4a4652"):
    """Montoncito de piedras al pie (con contorno), para que lo de arriba no flote"""
    rnd = _r.Random(seed)
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(lay)
    R = _ramp(col)
    for k in range(4):
        x = gx + rnd.uniform(-rx, rx) * 0.8
        r = rnd.uniform(3, 5)
        dr.ellipse([x - r, gy - r * 0.9, x + r, gy + r * 0.5], fill=R[1])
        dr.ellipse([x - r + 1, gy - r * 0.9, x + r - 2, gy - r * 0.2], fill=R[2])
    img.alpha_composite(_outline_layer(lay, R[0]))


def glow_crystal(W, H, s, cols, base="#4a4652"):
    rnd = _r.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 16, 5)
    R = _ramp(cols if ON else "#3e6a52")
    out = R[0]
    # de atrás hacia adelante: los altos al fondo
    spec = [(-6, -2, 30, 3, -3), (5, -2, 26, 3, 3), (0, -4, 38, 4, 0), (-10, 2, 16, 2, -3), (10, 1, 18, 3, 2), (-3, 3, 20, 3, -1), (4, 4, 14, 2, 1)]
    for ox, oy, hh, w, lean in spec:
        _crystal(img, gx + ox, gy + oy, hh + rnd.randrange(-2, 3), w, lean, R[3], R[2], out)
    _rock_base(img, gx, gy + 2, 12, s, base)
    if ON:
        # destellitos
        p = img.load()
        for k in range(5):
            x, y = gx + rnd.randrange(-14, 15), gy - rnd.randrange(6, 40)
            if 0 <= x < W and 0 <= y < H and p[x, y][3]:
                p[x, y] = (255, 255, 255, 255)
    return img


def _cap(dr, cx, cy, rw, rh, R, spots, rnd):
    """Sombrero de hongo: domo con luz arriba, borde oscuro y pintitas"""
    dr.pieslice([cx - rw, cy - rh, cx + rw, cy + rh], 180, 360, fill=R[2])
    dr.rectangle([cx - rw, cy - 1, cx + rw, cy + 1], fill=R[1])
    dr.pieslice([cx - rw + 2, cy - rh + 1, cx + rw - 3, cy + rh - 3], 200, 300, fill=R[3])
    dr.point((cx - rw // 2, cy - rh + 2), fill=R[4])
    for k in range(spots):
        x = cx + rnd.randrange(-rw + 3, rw - 2)
        y = cy - rnd.randrange(2, max(3, rh - 1))
        dr.rectangle([x, y, x + 1, y], fill=R[4])


def glow_shroom(W, H, s, col, n=3):
    rnd = _r.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 15, 5)
    R = _ramp(col if ON else "#6a6070")
    stem = _ramp("#e8e0d0")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(lay)
    shrooms = [(-7, -2, 21, 12, 9), (9, 0, 15, 9, 7), (1, 4, 9, 7, 5), (-15, 4, 6, 5, 4)][:n + 1]
    shrooms.sort(key=lambda t: t[1])
    for ox, oy, h, rw, rh in shrooms:
        x, y = gx + ox, gy + oy
        sw = 2 if rw > 8 else 1
        dr.rectangle([x - sw, y - h, x + sw, y], fill=stem[2])
        dr.line([(x + sw, y - h), (x + sw, y)], fill=stem[1])
        dr.point((x - 1, y - h + 1), fill=stem[4])
        _cap(dr, x, y - h, rw, rh, R, 3 if rw > 8 else 1, rnd)
    img.alpha_composite(_outline_layer(lay, R[0] if ON else (30, 26, 36, 255)))
    # un poco de musgo al pie
    p = img.load()
    for k in range(9):
        x, y = gx + rnd.randrange(-12, 13), gy + rnd.randrange(-1, 3)
        if 0 <= x < W and not p[x, y][3]:
            p[x, y] = hexc(rnd.choice(("#3f5e2e", "#52773a", "#6a9446")))
    return img


def grass_tuft(W, H, s, ramp=("#2c4a24", "#3d652e", "#52803a", "#6fa04a", "#a8d070")):
    rnd = _r.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    p = img.load()
    gx, gy = W // 2, H - 16
    R = [hexc(c) for c in ramp]
    for tuft in range(4):
        cx = gx + rnd.randrange(-16, 17)
        cy = gy + rnd.randrange(-6, 7)
        for b in range(11):
            x = cx + rnd.randrange(-5, 6)
            h = rnd.randrange(5, 13)
            lean = rnd.choice((-1, 0, 0, 1))
            for k in range(h):
                xx = x + (lean if k > h // 2 else 0)
                yy = cy - k
                if 0 <= xx < W and 0 <= yy < H:
                    p[xx, yy] = R[min(4, 1 + k * 4 // h)] if k else R[0]
    # florecita de vez en cuando
    if s % 2:
        x, y = gx + rnd.randrange(-8, 9), gy - rnd.randrange(5, 8)
        for dx, dy in ((0, -1), (-1, 0), (1, 0), (0, 1)):
            p[x + dx, y + dy] = hexc("#f0e6ff")
        p[x, y] = hexc("#f6c93c")
    return img


sprite_furni("mn_glowcrystal", 56, lambda W, H, s: glow_crystal(W, H, s, "#46d873"), toggle=True)
sprite_furni("mn_glowcrystal_h", 56, lambda W, H, s: glow_crystal(W, H, s, "#5ac8f0", "#6a88a8"), toggle=True)
sprite_furni("mn_glowcrystal_l", 56, lambda W, H, s: glow_crystal(W, H, s, "#ff7a4a", "#3a3036"), toggle=True)
sprite_furni("mn_shroom_pink", 48, lambda W, H, s: glow_shroom(W, H, s, "#f07ab8"), toggle=True)
sprite_furni("mn_shroom_blue", 48, lambda W, H, s: glow_shroom(W, H, s, "#5aa8f8", 2), toggle=True)
sprite_furni("mn_grass", 20, lambda W, H, s: grass_tuft(W, H, s))
sprite_furni("mn_frost", 20, lambda W, H, s: grass_tuft(W, H, s, ("#7a9ab4", "#a8c8dc", "#c8e4f2", "#e4f4fb", "#ffffff")))
print("cuevas listas")
