#!/usr/bin/env python3
"""
Genera el arte PROVISIONAL del hotel (pixel art) en src/hotel/art/.

Cada imagen se puede reemplazar a mano por arte original con el mismo nombre y
las mismas medidas (ver src/hotel/art/ARTE.md). Este script solo sirve para
volver a generar las de ejemplo:  python3 tools/hotel-art.py
"""

import os
import re
import random
from PIL import Image, ImageDraw

OUT = os.environ.get("HOTEL_ART_OUT") or os.path.join(os.path.dirname(__file__), "..", "src", "hotel", "art")
os.makedirs(OUT, exist_ok=True)

TW, TH = 64, 32  # casilla isométrica
HALF_W, HALF_H = TW // 2, TH // 2


def hexc(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4)) + (255,)


def shade(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c[:3]) + (c[3] if len(c) > 3 else 255,)


import sys as _sys0

_sys0.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pxkit  # noqa: E402  (el acabado común: ver tools/pxkit.py y ARTE.md)

# Lo que NO pasa por el acabado: efectos con resplandor (su transparencia es a
# propósito) y lo que todavía está pintado con degradados (hay que redibujarlo)
PX_RAW = ("fx", "giant_")


def save(img, name):
    if not name.startswith(PX_RAW) and os.environ.get("PX_RAW") != "1":
        img = pxkit.finish(img)
    img.save(os.path.join(OUT, name + ".png"))


# ════════════════════ pisos (64×32, un rombo) ════════════════════


def diamond_mask():
    """Rombo de una casilla que encaja con sus vecinas sin dejar rendijas: cada
    fila es un poco más ancha (se enciman 1-2 pixeles con la de al lado), si no,
    entre casilla y casilla se asoman pixeles del fondo"""
    m = Image.new("L", (TW, TH), 0)
    px = m.load()
    for y in range(TH):
        k = y if y < HALF_H else TH - 1 - y
        for x in range(max(0, HALF_W - 2 - 2 * k), min(TW, HALF_W + 2 + 2 * k)):
            px[x, y] = 255
    return m


def floor(name, base, pattern):
    tex = Image.new("RGBA", (TW, TH), base)
    d = ImageDraw.Draw(tex)
    pattern(d, base)
    out = Image.new("RGBA", (TW, TH), (0, 0, 0, 0))
    out.paste(tex, (0, 0), diamond_mask())
    # borde sutil para que se vean las casillas (menos en el terreno natural: se une sin costuras)
    if re.match(r"floor_(grass|wild|sand|path)", name):
        save(out, name)
        return
    d2 = ImageDraw.Draw(out)
    edge = shade(base, 0.82)
    d2.line([(HALF_W, 0), (TW - 1, HALF_H)], fill=edge)
    d2.line([(0, HALF_H), (HALF_W, 0)], fill=edge)
    save(out, name)


def p_wood(d, c):
    for i, y in enumerate(range(-TH, TH * 2, 6)):
        d.line([(0, y), (TW, y + TH)], fill=shade(c, 0.9 if i % 2 else 1.06), width=3)


def p_tiles(d, c):
    for x in range(0, TW, 16):
        for y in range(0, TH, 8):
            if (x // 16 + y // 8) % 2:
                d.rectangle([x, y, x + 15, y + 7], fill=shade(c, 0.88))


def p_carpet(d, c):
    for x in range(0, TW, 3):
        for y in range((x // 3) % 2, TH, 3):
            d.point((x, y), fill=shade(c, 0.9))


def p_grass(d, c):
    import random

    r = random.Random(7)
    for _ in range(160):
        x, y = r.randrange(TW), r.randrange(TH)
        d.point((x, y), fill=shade(c, r.choice([0.8, 0.9, 1.15])))


def p_marble(d, c):
    for y in range(0, TH, 5):
        d.line([(0, y), (TW, y + 9)], fill=shade(c, 0.93))
    d.line([(10, 4), (40, 26)], fill=shade(c, 0.8))


floor("floor_wood", hexc("#b98552"), p_wood)
floor("floor_tiles", hexc("#d9dee5"), p_tiles)
floor("floor_carpet", hexc("#7a3b52"), p_carpet)
floor("floor_grass", hexc("#5aa04a"), p_grass)
floor("floor_marble", hexc("#e8e4dc"), p_marble)


# ── más pisos (rombos de 64×32; los dibujos siguen la diagonal del rombo) ──


def p_parquet(d, c):
    # espiga: bloques alternados
    for y in range(-TH, TH * 2, 8):
        for x in range(-TW, TW * 2, 16):
            k = ((x // 16) + (y // 8)) % 2
            d.polygon([(x, y), (x + 8, y + 4), (x + 8, y + 12), (x, y + 8)], fill=shade(c, 0.92 if k else 1.05))
            d.polygon([(x + 8, y + 4), (x + 16, y), (x + 16, y + 8), (x + 8, y + 12)], fill=shade(c, 1.0 if k else 0.88))


def p_checker_big(d, c):
    # cuadros grandes: medio rombo de cada color (como piso de ajedrez)
    d.polygon([(HALF_W, 0), (TW, HALF_H), (HALF_W, TH), (0, HALF_H)], fill=c)
    d.polygon([(HALF_W, 0), (TW - 16, 8), (HALF_W, HALF_H), (16, 8)], fill=hexc("#3d3554"))
    d.polygon([(HALF_W, HALF_H), (TW - 16, 24), (HALF_W, TH), (16, 24)], fill=hexc("#3d3554"))


def p_rug_soft(d, c):
    import random

    r = random.Random(9)
    for _ in range(220):
        x, y = r.randrange(TW), r.randrange(TH)
        d.point((x, y), fill=shade(c, r.choice([0.93, 1.06])))


def p_hex(d, c):
    # mosaico de hexágonos pequeños
    for row, y in enumerate(range(-4, TH + 4, 7)):
        for x in range(-8 + (row % 2) * 6, TW + 8, 12):
            d.polygon([(x, y), (x + 4, y - 3), (x + 8, y), (x + 8, y + 3), (x + 4, y + 6), (x, y + 3)], outline=shade(c, 0.82))


def p_planks_light(d, c):
    for i, y in enumerate(range(-TH, TH * 2, 5)):
        d.line([(0, y), (TW, y + TH)], fill=shade(c, 0.9 if i % 3 == 0 else 1.03), width=2)
    d.point((20, 12), fill=shade(c, 0.75))
    d.point((44, 20), fill=shade(c, 0.75))


def p_sand(d, c):
    import random

    r = random.Random(4)
    for _ in range(180):
        x, y = r.randrange(TW), r.randrange(TH)
        d.point((x, y), fill=shade(c, r.choice([0.88, 0.94, 1.08])))
    d.point((40, 10), fill=hexc("#f1e6d8"))
    d.point((41, 10), fill=hexc("#e9a3b0"))


def p_pool(d, c):
    # agua con reflejos
    for y in range(4, TH, 7):
        for x in range((y * 3) % 14, TW, 18):
            d.line([(x, y), (x + 5, y)], fill=shade(c, 1.18))
            d.point((x + 6, y + 1), fill=shade(c, 1.12))


def p_terracotta(d, c):
    # baldosas cuadradas en diagonal (siguen la cuadrícula del rombo)
    for k in range(1, 4):
        d.line([(HALF_W - k * 8, k * 4), (TW - k * 8, HALF_H + k * 4)], fill=shade(c, 0.8))
        d.line([(HALF_W + k * 8, k * 4), (k * 8, HALF_H + k * 4)], fill=shade(c, 0.8))


def p_concrete(d, c):
    import random

    r = random.Random(2)
    for _ in range(90):
        x, y = r.randrange(TW), r.randrange(TH)
        d.point((x, y), fill=shade(c, r.choice([0.9, 1.07])))
    d.line([(14, 12), (22, 15), (26, 14)], fill=shade(c, 0.82))


def p_stars(d, c):
    import random

    r = random.Random(8)
    for _ in range(14):
        x, y = r.randrange(6, TW - 6), r.randrange(3, TH - 3)
        d.point((x, y), fill=hexc("#fff6d0") if r.random() < 0.7 else hexc("#b9d9f7"))
    d.point((30, 14), fill=hexc("#fff6d0"))
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        d.point((30 + dx, 14 + dy), fill=hexc("#f0d9a0"))


def p_stripes_mint(d, c):
    for i, y in enumerate(range(-TH, TH * 2, 6)):
        if i % 2:
            d.line([(0, y), (TW, y - TH)], fill=hexc("#f6fbf8"), width=3)


def p_clouds(d, c):
    for x, y in ((14, 10), (40, 18), (28, 25)):
        d.ellipse([x - 6, y - 2, x + 6, y + 3], fill=hexc("#ffffff"))
        d.ellipse([x - 3, y - 4, x + 4, y + 1], fill=hexc("#ffffff"))


floor("floor_parquet", hexc("#c89668"), p_parquet)
floor("floor_light_wood", hexc("#e2c296"), p_planks_light)
floor("floor_chess", hexc("#f3efe7"), p_checker_big)
floor("floor_pink_carpet", hexc("#f2c3cf"), p_rug_soft)
floor("floor_lilac_carpet", hexc("#cfc3ef"), p_rug_soft)
floor("floor_mint", hexc("#bfe5d6"), p_stripes_mint)
floor("floor_hex", hexc("#e6eef0"), p_hex)
floor("floor_terracotta", hexc("#d08a63"), p_terracotta)
floor("floor_concrete", hexc("#b8b6b1"), p_concrete)
floor("floor_sand", hexc("#ecd6a5"), p_sand)
floor("floor_pool", hexc("#7cc7e0"), p_pool)
floor("floor_clouds", hexc("#b9dcf3"), p_clouds)
floor("floor_night", hexc("#2b3159"), p_stars)

# ════════════════════ paredes ════════════════════
# Un tramo de pared por casilla: «_l» va sobre el borde izquierdo del cuarto,
# «_r» sobre el derecho. 32×(112+16): un paralelogramo inclinado 1:2.

WALL_H = 112


def wall(name, base, pattern):
    flat = Image.new("RGBA", (HALF_W, WALL_H), base)
    pattern(ImageDraw.Draw(flat), base)
    for side in ("l", "r"):
        out = Image.new("RGBA", (HALF_W, WALL_H + HALF_H), (0, 0, 0, 0))
        for x in range(HALF_W):
            # «l»: baja hacia la izquierda; «r»: baja hacia la derecha
            dy = (HALF_W - 1 - x) // 2 if side == "l" else x // 2
            col = flat.crop((x, 0, x + 1, WALL_H))
            f = 0.86 if side == "l" else 1.0  # un lado más oscuro (luz)
            col = Image.eval(col.convert("RGB"), lambda v, f=f: int(v * f)).convert("RGBA")
            out.paste(col, (x, dy))
        d = ImageDraw.Draw(out)
        top = shade(base, 1.2)
        for x in range(HALF_W):
            dy = (HALF_W - 1 - x) // 2 if side == "l" else x // 2
            d.point((x, dy), fill=top)
            d.point((x, dy + 1), fill=top)
        save(out, f"{name}_{side}")


def w_plain(d, c):
    d.rectangle([0, WALL_H - 8, HALF_W, WALL_H], fill=shade(c, 0.75))


def w_bricks(d, c):
    for row, y in enumerate(range(0, WALL_H, 8)):
        d.line([(0, y), (HALF_W, y)], fill=shade(c, 0.7))
        off = 0 if row % 2 else 8
        for x in range(off, HALF_W, 16):
            d.line([(x, y), (x, y + 7)], fill=shade(c, 0.7))


def w_stripes(d, c):
    for x in range(0, HALF_W, 8):
        d.rectangle([x, 0, x + 3, WALL_H], fill=shade(c, 0.88))
    d.rectangle([0, WALL_H - 8, HALF_W, WALL_H], fill=shade(c, 0.7))


def w_wood(d, c):
    for x in range(0, HALF_W, 6):
        d.line([(x, 0), (x, WALL_H)], fill=shade(c, 0.8))
    d.rectangle([0, WALL_H - 10, HALF_W, WALL_H], fill=shade(c, 0.65))


def w_space(d, c):
    import random

    r = random.Random(3)
    for _ in range(40):
        x, y = r.randrange(HALF_W), r.randrange(WALL_H)
        d.point((x, y), fill=(255, 255, 255, 255) if r.random() < 0.7 else hexc("#ffe08a"))
    d.ellipse([18, 20, 28, 30], fill=hexc("#e8833a"))


wall("wall_plain", hexc("#d7cfc4"), w_plain)
wall("wall_bricks", hexc("#b5563c"), w_bricks)
wall("wall_stripes", hexc("#9fc6c9"), w_stripes)
wall("wall_wood", hexc("#8a5a35"), w_wood)
wall("wall_space", hexc("#151a3a"), w_space)


# ── más paredes (colores sólidos, tonos suaves) ──


def w_pastel(trim):
    def draw(d, c):
        d.rectangle([0, 10, HALF_W, 12], fill=hexc(trim))
        d.rectangle([0, WALL_H - 14, HALF_W, WALL_H], fill=hexc(trim))
        d.rectangle([0, WALL_H - 16, HALF_W, WALL_H - 15], fill=shade(hexc(trim), 0.85))

    return draw


def w_dots(d, c):
    dot = shade(c, 0.86)
    for row, y in enumerate(range(6, WALL_H - 10, 10)):
        off = 4 if row % 2 else 12
        for x in range(off, HALF_W + 8, 16):
            d.ellipse([x - 2, y - 2, x + 2, y + 2], fill=dot)
    d.rectangle([0, WALL_H - 8, HALF_W, WALL_H], fill=shade(c, 0.72))


def w_kitchen(d, c):
    # azulejos de 8×8 con junta blanca, mitad de abajo; arriba pintura lisa
    top = WALL_H // 2
    d.rectangle([0, 0, HALF_W, top], fill=hexc("#f4efe6"))
    for y in range(top, WALL_H, 8):
        for x in range(0, HALF_W, 8):
            d.rectangle([x, y, x + 7, y + 7], fill=c if (x // 8 + y // 8) % 2 else shade(c, 1.08))
            d.line([(x, y), (x + 7, y)], fill=hexc("#f8f6f2"))
            d.line([(x, y), (x, y + 7)], fill=hexc("#f8f6f2"))
    d.rectangle([0, top - 3, HALF_W, top], fill=shade(c, 0.8))


def w_flowers(d, c):
    petals = [hexc("#e98fa3"), hexc("#e8b64f"), hexc("#9d86df")]
    leaf = hexc("#7fb98d")

    def flower(x, y, col):
        for dx, dy in ((0, -2), (2, 0), (0, 2), (-2, 0), (1, -1), (1, 1), (-1, 1), (-1, -1)):
            d.point(((x + dx) % HALF_W, y + dy), fill=col)
        d.point((x % HALF_W, y), fill=hexc("#fff1b8"))
        d.point(((x + 2) % HALF_W, y + 4), fill=leaf)
        d.point(((x + 3) % HALF_W, y + 3), fill=leaf)

    for row, y in enumerate(range(9, WALL_H - 16, 14)):
        flower(5 + (row % 2) * 16, y, petals[row % 3])
        flower(21 + (row % 2) * 16, y + 7, petals[(row + 1) % 3])
    d.rectangle([0, WALL_H - 10, HALF_W, WALL_H], fill=shade(c, 0.78))


def w_stone(d, c):
    import random

    r = random.Random(5)
    y = 0
    row = 0
    while y < WALL_H:
        h = r.choice([9, 10, 11])
        x = -r.randrange(0, 10)
        while x < HALF_W:
            w = r.choice([10, 12, 14])
            d.rectangle([x, y, x + w - 1, y + h - 1], fill=shade(c, r.choice([0.9, 0.96, 1.0, 1.06])))
            d.rectangle([x, y, x + w - 1, y + h - 1], outline=shade(c, 0.7))
            x += w
        y += h
        row += 1


def w_checker(d, c):
    for y in range(0, WALL_H, 8):
        for x in range(0, HALF_W, 8):
            if (x // 8 + y // 8) % 2:
                d.rectangle([x, y, x + 7, y + 7], fill=shade(c, 0.88))
    d.rectangle([0, WALL_H - 8, HALF_W, WALL_H], fill=shade(c, 0.7))


def w_window(d, c):
    # una ventana por tramo: cielo, marco blanco y cortinas
    d.rectangle([0, WALL_H - 10, HALF_W, WALL_H], fill=shade(c, 0.75))
    x0, x1, y0, y1 = 5, 26, 22, 70
    d.rectangle([x0 - 2, y0 - 2, x1 + 2, y1 + 2], fill=hexc("#fbfaf7"))
    d.rectangle([x0, y0, x1, y1], fill=hexc("#a9d8ee"))
    d.rectangle([x0 + 3, y0 + 10, x0 + 9, y0 + 13], fill=hexc("#ffffff"))
    d.rectangle([x0 + 11, y0 + 18, x0 + 17, y0 + 20], fill=hexc("#ffffff"))
    d.line([(x0 + (x1 - x0) // 2, y0), (x0 + (x1 - x0) // 2, y1)], fill=hexc("#fbfaf7"))
    d.line([(x0, y0 + (y1 - y0) // 2), (x1, y0 + (y1 - y0) // 2)], fill=hexc("#fbfaf7"))
    d.rectangle([x0 - 4, y1 + 2, x1 + 4, y1 + 4], fill=hexc("#e8e2d6"))
    cur = hexc("#e9a3b0")
    d.rectangle([x0 - 3, y0 - 4, x0 + 2, y1 - 6], fill=cur)
    d.rectangle([x1 - 2, y0 - 4, x1 + 3, y1 - 6], fill=cur)
    d.rectangle([x0 - 5, y0 - 6, x1 + 5, y0 - 4], fill=hexc("#8a5a35"))


def w_white_bricks(d, c):
    for row, y in enumerate(range(0, WALL_H, 7)):
        d.line([(0, y), (HALF_W, y)], fill=shade(c, 0.86))
        off = 0 if row % 2 else 7
        for x in range(off, HALF_W, 14):
            d.line([(x, y), (x, y + 6)], fill=shade(c, 0.86))
    d.rectangle([0, WALL_H - 8, HALF_W, WALL_H], fill=shade(c, 0.74))


def w_light_wood(d, c):
    for x in range(0, HALF_W, 8):
        d.line([(x, 0), (x, WALL_H)], fill=shade(c, 0.84))
        d.point((x + 4, 30 + (x * 7) % 40), fill=shade(c, 0.8))
    d.rectangle([0, 0, HALF_W, 4], fill=shade(c, 0.8))
    d.rectangle([0, WALL_H - 10, HALF_W, WALL_H], fill=shade(c, 0.72))


def w_hearts(d, c):
    heart = [".#.#.", "#####", "#####", ".###.", "..#.."]
    col = hexc("#ea9aac")
    for row, y in enumerate(range(6, WALL_H - 14, 16)):
        for x0 in ((2 if row % 2 else 18),):
            for j, line in enumerate(heart):
                for i, ch in enumerate(line):
                    if ch == "#":
                        d.point((x0 + i, y + j), fill=col)
    d.rectangle([0, WALL_H - 8, HALF_W, WALL_H], fill=shade(c, 0.74))


def w_wainscot(d, c):
    # pintura arriba, lambrín de madera blanca abajo con moldura
    low = WALL_H - 44
    d.rectangle([0, low, HALF_W, WALL_H], fill=hexc("#f3efe7"))
    for x in range(0, HALF_W, 16):
        d.rectangle([x + 3, low + 6, x + 12, WALL_H - 10], outline=hexc("#ddd6c8"))
    d.rectangle([0, low - 2, HALF_W, low], fill=hexc("#e2dbcd"))
    d.rectangle([0, WALL_H - 6, HALF_W, WALL_H], fill=hexc("#ddd6c8"))


wall("wall_pink", hexc("#f3c9d3"), w_pastel("#e9a3b5"))
wall("wall_lavender", hexc("#d6cdf2"), w_pastel("#b5a6e6"))
wall("wall_dots", hexc("#bfe5d6"), w_dots)
wall("wall_kitchen", hexc("#9fd0e0"), w_kitchen)
wall("wall_flowers", hexc("#fbf3e4"), w_flowers)
wall("wall_stone", hexc("#a9a39a"), w_stone)
wall("wall_checker", hexc("#f6e2a8"), w_checker)
wall("wall_window", hexc("#e7dccb"), w_window)
wall("wall_white_bricks", hexc("#f1eee8"), w_white_bricks)
wall("wall_light_wood", hexc("#e2c296"), w_light_wood)
wall("wall_hearts", hexc("#f7d6dc"), w_hearts)
wall("wall_wainscot", hexc("#b9d4e8"), w_wainscot)


# ── variaciones de color de la pared de rayas (misma forma: rayas de 4 px y zoclo) ──


def w_stripes_of(stripe, base_trim=None):
    def draw(d, c):
        for x in range(0, HALF_W, 8):
            d.rectangle([x, 0, x + 3, WALL_H], fill=hexc(stripe))
        d.rectangle([0, WALL_H - 8, HALF_W, WALL_H], fill=hexc(base_trim) if base_trim else shade(c, 0.7))

    return draw


wall("wall_stripes_redblack", hexc("#c63d4f"), w_stripes_of("#2b2b33", "#1f1f26"))
wall("wall_stripes_pink", hexc("#f3c9d3"), w_stripes_of("#e8a9b8"))
wall("wall_stripes_lilac", hexc("#d6cdf2"), w_stripes_of("#bcaee9"))
wall("wall_stripes_mint", hexc("#c4e8d9"), w_stripes_of("#a3d6c0"))
wall("wall_stripes_yellow", hexc("#f6e2a8"), w_stripes_of("#ebcf83"))
wall("wall_stripes_peach", hexc("#f7d2b8"), w_stripes_of("#eeb48f"))
wall("wall_stripes_blue", hexc("#bcd6ec"), w_stripes_of("#9dbfe0"))
wall("wall_stripes_bw", hexc("#f3efe7"), w_stripes_of("#3d3554", "#3d3554"))
wall("wall_stripes_navy", hexc("#2f3a5c"), w_stripes_of("#3e4b74", "#232b45"))

# ════════════════════ muebles ════════════════════
# Cuatro vistas por mueble: «<id>_0» mira hacia abajo-izquierda (de frente),
# «_1» hacia abajo-derecha, «_2» de espaldas (arriba-derecha) y «_3» de espaldas
# (arriba-izquierda). En _1 y _3 el ancho y el fondo se intercambian.
# _2 y _3 son _0 y _1 girados media vuelta. Ancho = (ancho+fondo)×32.
# La parte de abajo de la imagen es el rombo que ocupa en el piso; lo que
# sobresale hacia arriba es la altura del mueble.

INK = (40, 30, 36, 255)


def _hmix(a, b, t):
    return tuple(int(a[k] + (b[k] - a[k]) * t) for k in range(3)) + (255,)


def ramp3(c):
    """Tapa (luz cálida), lado izquierdo (color), lado derecho (sombra fría)"""
    top = _hmix(shade(c, 1.06), (255, 244, 214), 0.12)
    left = _hmix(shade(c, 0.86), (70, 60, 110), 0.05)
    right = _hmix(shade(c, 0.66), (40, 30, 80), 0.16)
    return top, left, right


def ink_of(c):
    """Contorno del color del material (café oscuro para madera, azul marino para lo frío)"""
    return _hmix(c, (26, 16, 26), 0.74)


def is_wood(c):
    import colorsys

    h, l, s_ = colorsys.rgb_to_hls(c[0] / 255, c[1] / 255, c[2] / 255)
    return 0.03 <= h <= 0.12 and s_ >= 0.25 and 0.18 <= l <= 0.7


class Iso:
    def __init__(self, w, d, height, half_turn=False):
        self.w, self.d = w, d
        self.W = (w + d) * HALF_W
        self.base = (w + d) * HALF_H
        self.H = self.base + height
        self.img = Image.new("RGBA", (self.W, self.H), (0, 0, 0, 0))
        self.dr = ImageDraw.Draw(self.img)
        # Media vuelta: las piezas se giran y se guardan, y al final se dibujan
        # de atrás hacia adelante (lo que antes quedaba atrás ahora va adelante)
        self.half_turn = half_turn
        self.ops = []
        # Solo estas piezas (para la capa del respaldo que va encima de quien se sienta)
        self.only = None

    def _turn(self, x, y):
        return (self.w - x, self.d - y)

    def finish(self):
        if not self.half_turn:
            return
        ops, self.ops, self.half_turn = self.ops, [], False

        def behind(a, b):
            """¿a va antes que b? (cajas: x, y, z, sx, sy, sz)"""
            ax, ay, az, asx, asy, asz = a[0]
            bx, by, bz, bsx, bsy, bsz = b[0]
            e = 0.03  # tolerancia: piezas pegadas (libros en el librero) cuentan como detrás
            if ax + asx <= bx + e and not bx + bsx <= ax + e:
                return True
            if ay + asy <= by + e and not by + bsy <= ay + e:
                return True
            if az + asz <= bz + e and not bz + bsz <= az + e and not (bx + bsx <= ax + e or by + bsy <= ay + e):
                return True
            return False

        # Orden topológico sencillo (son pocas piezas)
        done, out = set(), []

        def visit(k, stack=()):
            if k in done or k in stack:
                return
            for j in range(len(ops)):
                if j != k and behind(ops[j], ops[k]):
                    visit(j, stack + (k,))
            done.add(k)
            out.append(k)

        for k in range(len(ops)):
            visit(k)
        for k in out:
            ops[k][1]()

    def p(self, x, y, z=0):
        """Punto del mundo (x, y en casillas; z en px) a pixel de la imagen"""
        sx = (x - y) * HALF_W + self.d * HALF_W
        sy = (x + y) * HALF_H + (self.H - self.base) - z
        return (round(sx), round(sy))

    def box(self, x, y, z, sx, sy, sz, color, outline=True, part=None):
        if self.only and part != self.only:
            return
        if self.half_turn:
            nx, ny = self.w - x - sx, self.d - y - sy
            self.ops.append(((nx, ny, z, sx, sy, sz), lambda: self._box(nx, ny, z, sx, sy, sz, color, outline)))
            return
        self._box(x, y, z, sx, sy, sz, color, outline)

    def _box(self, x, y, z, sx, sy, sz, color, outline=True):
        """Caja con estilo de pixel art: luz cálida arriba, sombra fría a la
        derecha, contorno del color del material, bisel claro en las orillas
        de enfrente y vetas si es madera"""
        c = color
        P = self.p
        top = [P(x, y, z + sz), P(x + sx, y, z + sz), P(x + sx, y + sy, z + sz), P(x, y + sy, z + sz)]
        left = [P(x, y + sy, z + sz), P(x + sx, y + sy, z + sz), P(x + sx, y + sy, z), P(x, y + sy, z)]
        right = [P(x + sx, y, z + sz), P(x + sx, y + sy, z + sz), P(x + sx, y + sy, z), P(x + sx, y, z)]
        tc, lc, rc = ramp3(c)
        o = ink_of(c) if outline else None
        self.dr.polygon(left, fill=lc, outline=o)
        self.dr.polygon(right, fill=rc, outline=o)
        self.dr.polygon(top, fill=tc, outline=o)
        # ¿Qué tan grande se ve? (las piezas chiquitas no llevan detalles)
        wl = abs(left[1][0] - left[0][0])
        wr = abs(right[1][0] - right[0][0])
        hz = sz
        wood = is_wood(c)
        if wood and outline:
            import random

            rnd = random.Random(int(x * 97 + y * 61 + z * 13 + sx * 7 + sy * 5 + sz))
            grain = shade(lc, 0.86)
            grain_r = shade(rc, 0.84)
            # vetas en las caras de los lados (siguen la orilla de abajo)
            for zz in range(int(z) + 3, int(z + sz) - 1, 4):
                if wl > 8:
                    a0 = rnd.uniform(0.05, 0.4) * sx
                    a1 = min(sx * 0.95, a0 + rnd.uniform(0.3, 0.7) * sx)
                    self.dr.line([P(x + a0, y + sy, zz), P(x + a1, y + sy, zz)], fill=grain)
                if wr > 8:
                    a0 = rnd.uniform(0.05, 0.4) * sy
                    a1 = min(sy * 0.95, a0 + rnd.uniform(0.3, 0.7) * sy)
                    self.dr.line([P(x + sx, y + a0, zz), P(x + sx, y + a1, zz)], fill=grain_r)
            # vetas arriba, a lo largo del lado más largo
            if wl > 14 and wr > 6:
                tg = shade(tc, 0.9)
                long_x = sx >= sy
                n = int((sy if long_x else sx) * 7)
                for k in range(1, max(2, n)):
                    f = k / max(2, n)
                    a0 = rnd.uniform(0.05, 0.3)
                    a1 = rnd.uniform(0.55, 0.95)
                    if long_x:
                        self.dr.line([P(x + sx * a0, y + sy * f, z + sz), P(x + sx * a1, y + sy * f, z + sz)], fill=tg)
                    else:
                        self.dr.line([P(x + sx * f, y + sy * a0, z + sz), P(x + sx * f, y + sy * a1, z + sz)], fill=tg)
        if outline and wl >= 6 and wr >= 4:
            hi = _hmix(tc, (255, 252, 236), 0.45)
            # bisel: orillas de enfrente de la tapa, un pixel adentro
            a, b, cc = top[3], top[2], top[1]
            self.dr.line([(a[0] + 1, a[1] - 1), (b[0], b[1] - 1)], fill=hi)
            self.dr.line([(b[0], b[1] - 1), (cc[0] - 1, cc[1] - 1)], fill=hi)
            # arista vertical de enfrente
            if hz >= 6:
                eh = _hmix(lc, (255, 250, 232), 0.3)
                self.dr.line([(b[0] - 1, b[1] + 1), (b[0] - 1, left[2][1] - 1)], fill=eh)

    def tex_face(self, side, x, y, z, s_len, sz, painter):
        """Pinta una textura de pixel art en un frente: side="left" es el plano
        y = y (va a lo largo de x), "right" es el plano x = x (a lo largo de y).
        painter(W, H) regresa una imagen RGBA de W×H. En las vistas de espaldas
        el frente no se ve y no se dibuja."""
        if self.only or self.half_turn:
            return
        if side == "left":
            a = self.p(x, y, z + sz)
            b = self.p(x + s_len, y, z + sz)
            slope = 0.5
        else:
            a = self.p(x, y + s_len, z + sz)
            b = self.p(x, y, z + sz)
            slope = -0.5
        W = abs(b[0] - a[0])
        H = int(round(sz))
        if W < 2 or H < 2:
            return
        tex = painter(W, H)
        tp = tex.load()
        ip = self.img.load()
        IW, IH = self.img.size
        for tx in range(W):
            off = int(round(tx * slope))
            for ty in range(H):
                c = tp[tx, ty]
                if c[3] == 0:
                    continue
                X, Y = a[0] + tx, a[1] + off + ty
                if 0 <= X < IW and 0 <= Y < IH:
                    ip[X, Y] = c

    def flat(self, pts, color, outline=None):
        if self.only:
            return
        if self.half_turn:
            q = [self._turn(x, y) + (z,) for x, y, z in pts]
            xs, ys, zs = [v[0] for v in q], [v[1] for v in q], [v[2] for v in q]
            bb = (min(xs), min(ys), min(zs), max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
            self.ops.append((bb, lambda: self.dr.polygon([self.p(*v) for v in q], fill=color, outline=outline)))
            return
        self.dr.polygon([self.p(*q) for q in pts], fill=color, outline=outline)

    def line(self, a, b, color, width=1):
        if self.only:
            return
        if self.half_turn:
            a2 = self._turn(a[0], a[1]) + (a[2],)
            b2 = self._turn(b[0], b[1]) + (b[2],)
            bb = (min(a2[0], b2[0]), min(a2[1], b2[1]), min(a2[2], b2[2]), abs(a2[0] - b2[0]), abs(a2[1] - b2[1]), abs(a2[2] - b2[2]))
            self.ops.append((bb, lambda: self.dr.line([self.p(*a2), self.p(*b2)], fill=color, width=width)))
            return
        self.dr.line([self.p(*a), self.p(*b)], fill=color, width=width)


# Muebles que se prenden: se dibujan dos veces (apagado y «_on» prendido)
ON = False
SCREEN_OFF = "#1f2b33"


TURN = False


def furni(name, w, d, height, draw, toggle=False, manual_turn=False, seat_front=False):
    """draw(iso, w, d) dibuja con el tamaño ya girado.
    manual_turn: la media vuelta la hace el propio dibujo (con axes), sin reordenar piezas"""
    global ON, TURN
    for on in ((False, True) if toggle else (False,)):
        ON = on
        for r in (0, 1, 2, 3):
            ww, dd = (d, w) if r % 2 else (w, d)
            TURN = manual_turn and r >= 2
            iso = Iso(ww, dd, height, half_turn=r >= 2 and not manual_turn)
            draw(iso, ww, dd, r % 2)
            iso.finish()
            if LEAFY.search(name):
                iso.img = leafify(iso.img, seed=len(name) + r, name=name)
            save(iso.img, f"{name}_{r}" + ("_on" if on else ""))
            # Vistas de espaldas de un asiento: el respaldo aparte, para dibujarlo
            # encima de quien está sentado (si no, el mueble entero lo tapaba)
            if seat_front and r >= 2 and not on:
                iso = Iso(ww, dd, height, half_turn=not manual_turn)
                iso.only = "back"
                draw(iso, ww, dd, r % 2)
                iso.finish()
                if iso.img.getbbox():
                    save(iso.img, f"{name}_{r}_front")
    ON = False
    TURN = False


def f_chair_wood(i, w, d, r):
    c = hexc("#a0663a")
    for lx, ly in ((0.2, 0.2), (0.7, 0.2), (0.2, 0.7), (0.7, 0.7)):
        i.box(lx, ly, 0, 0.1, 0.1, 14, shade(c, 0.85))
    i.box(0.15, 0.15, 14, 0.7, 0.7, 4, c)
    if r:
        i.box(0.15, 0.15, 18, 0.12, 0.7, 22, c, part="back")
    else:
        i.box(0.15, 0.15, 18, 0.7, 0.12, 22, c, part="back")


def f_chair_gamer(i, w, d, r):
    c = hexc("#d64545")
    k = hexc("#2b2b2b")
    i.box(0.4, 0.4, 0, 0.2, 0.2, 12, k)
    i.box(0.12, 0.12, 12, 0.76, 0.76, 6, k)
    i.box(0.16, 0.16, 18, 0.68, 0.68, 4, c)
    if r:
        i.box(0.1, 0.12, 22, 0.16, 0.76, 34, c, part="back")
        i.box(0.1, 0.4, 40, 0.17, 0.2, 10, k, part="back")
    else:
        i.box(0.12, 0.1, 22, 0.76, 0.16, 34, c, part="back")
        i.box(0.4, 0.1, 40, 0.2, 0.17, 10, k, part="back")


def f_armchair(i, w, d, r):
    c = hexc("#3a7bd5")
    i.box(0.08, 0.08, 0, 0.84, 0.84, 14, c)
    if r:
        i.box(0.05, 0.05, 14, 0.2, 0.9, 20, shade(c, 0.95), part="back")
        i.box(0.25, 0.05, 14, 0.7, 0.16, 10, c)
        i.box(0.25, 0.79, 14, 0.7, 0.16, 10, c)
    else:
        i.box(0.05, 0.05, 14, 0.9, 0.2, 20, shade(c, 0.95), part="back")
        i.box(0.05, 0.25, 14, 0.16, 0.7, 10, c)
        i.box(0.79, 0.25, 14, 0.16, 0.7, 10, c)


def f_sofa(i, w, d, r):
    c = hexc("#7d4cdb")
    i.box(0.05, 0.05, 0, w - 0.1, d - 0.1, 14, c)
    if r:
        i.box(0.05, 0.05, 14, 0.25, d - 0.1, 22, shade(c, 0.95), part="back")
    else:
        i.box(0.05, 0.05, 14, w - 0.1, 0.25, 22, shade(c, 0.95), part="back")
    # cojines
    if r:
        for k in range(d):
            i.box(0.32, k + 0.12, 14, 0.6, 0.76, 6, shade(c, 1.15))
    else:
        for k in range(w):
            i.box(k + 0.12, 0.32, 14, 0.76, 0.6, 6, shade(c, 1.15))


def f_beanbag(i, w, d, r):
    c = hexc("#e8833a")
    i.box(0.12, 0.12, 0, 0.76, 0.76, 10, c)
    i.box(0.2, 0.2, 10, 0.6, 0.6, 6, shade(c, 1.1))


def f_table_small(i, w, d, r):
    c = hexc("#8a5a35")
    i.box(0.42, 0.42, 0, 0.16, 0.16, 18, shade(c, 0.8))
    i.box(0.1, 0.1, 18, 0.8, 0.8, 4, c)


def f_table_long(i, w, d, r):
    c = hexc("#c9a06b")
    for lx, ly in ((0.1, 0.1), (w - 0.2, 0.1), (0.1, d - 0.2), (w - 0.2, d - 0.2)):
        i.box(lx, ly, 0, 0.1, 0.1, 20, shade(c, 0.8))
    i.box(0.05, 0.05, 20, w - 0.1, d - 0.1, 4, c)


def f_bed(i, w, d, r):
    wood = hexc("#8a5a35")
    sheet = hexc("#e8e8e8")
    blanket = hexc("#3a7bd5")
    i.box(0.05, 0.05, 0, w - 0.1, d - 0.1, 10, wood)
    i.box(0.1, 0.1, 10, w - 0.2, d - 0.2, 6, sheet)
    if r:
        i.box(0.05, 0.05, 0, 0.15, d - 0.1, 30, wood, part="back")
        i.box(0.25, 0.15, 16, 0.4, d - 0.3, 4, sheet)
        i.box(0.7, 0.1, 13, w - 0.8, d - 0.2, 5, blanket)
    else:
        i.box(0.05, 0.05, 0, w - 0.1, 0.15, 30, wood, part="back")
        i.box(0.15, 0.25, 16, w - 0.3, 0.4, 4, sheet)
        i.box(0.1, 0.7, 13, w - 0.2, d - 0.8, 5, blanket)


def f_bookshelf(i, w, d, r):
    c = hexc("#6b4226")
    if r:
        i.box(0.1, 0.05, 0, 0.35, 0.9, 56, c)
        for k, col in enumerate(["#d64545", "#3fa34d", "#3a7bd5", "#f2d16b"]):
            i.box(0.44, 0.15 + k * 0.18, 8 + (k % 2) * 22, 0.02, 0.14, 14, hexc(col), outline=False)
    else:
        i.box(0.05, 0.1, 0, 0.9, 0.35, 56, c)
        for k, col in enumerate(["#d64545", "#3fa34d", "#3a7bd5", "#f2d16b"]):
            i.box(0.15 + k * 0.18, 0.44, 8 + (k % 2) * 22, 0.14, 0.02, 14, hexc(col), outline=False)


def f_lamp(i, w, d, r):
    i.box(0.38, 0.38, 0, 0.24, 0.24, 3, hexc("#444444"))
    i.box(0.47, 0.47, 3, 0.06, 0.06, 34, hexc("#555555"))
    i.box(0.28, 0.28, 34, 0.44, 0.44, 14, hexc("#fff3a6" if ON else "#c9b27a"))


def f_plant(i, w, d, r):
    i.box(0.3, 0.3, 0, 0.4, 0.4, 12, hexc("#b5563c"))
    g = hexc("#3fa34d")
    i.box(0.25, 0.25, 12, 0.5, 0.5, 12, g)
    i.box(0.35, 0.35, 24, 0.3, 0.3, 10, shade(g, 1.15))


def f_tv(i, w, d, r):
    i.box(0.15, 0.15, 0, 0.7, 0.7, 12, hexc("#6b4226"))
    if r:
        i.box(0.3, 0.1, 12, 0.18, 0.8, 26, hexc("#2b2b2b"))
        i.flat([(0.49, 0.18, 15), (0.49, 0.82, 15), (0.49, 0.82, 35), (0.49, 0.18, 35)], hexc("#33c3c3" if ON else SCREEN_OFF))
        if ON:
            i.flat([(0.49, 0.3, 17), (0.49, 0.55, 17), (0.49, 0.55, 26), (0.49, 0.3, 26)], hexc("#f2d16b"))
    else:
        i.box(0.1, 0.3, 12, 0.8, 0.18, 26, hexc("#2b2b2b"))
        i.flat([(0.18, 0.49, 15), (0.82, 0.49, 15), (0.82, 0.49, 35), (0.18, 0.49, 35)], hexc("#33c3c3" if ON else SCREEN_OFF))
        if ON:
            i.flat([(0.3, 0.49, 17), (0.55, 0.49, 17), (0.55, 0.49, 26), (0.3, 0.49, 26)], hexc("#f2d16b"))


def f_fridge(i, w, d, r):
    c = hexc("#e8e8e8")
    i.box(0.1, 0.1, 0, 0.8, 0.8, 58, c)
    if r:
        i.line((0.9, 0.2, 30), (0.9, 0.8, 30), INK)
        i.line((0.9, 0.7, 36), (0.9, 0.7, 48), hexc("#888888"), 2)
    else:
        i.line((0.2, 0.9, 30), (0.8, 0.9, 30), INK)
        i.line((0.7, 0.9, 36), (0.7, 0.9, 48), hexc("#888888"), 2)


def f_arcade(i, w, d, r):
    c = hexc("#7d4cdb")
    i.box(0.1, 0.1, 0, 0.8, 0.8, 30, c)
    if r:
        i.box(0.1, 0.1, 30, 0.45, 0.8, 30, c)
        i.flat([(0.56, 0.2, 34), (0.56, 0.8, 34), (0.56, 0.8, 54), (0.56, 0.2, 54)], hexc("#33c3c3" if ON else SCREEN_OFF))
        i.box(0.55, 0.3, 30, 0.3, 0.4, 3, hexc("#2b2b2b"))
    else:
        i.box(0.1, 0.1, 30, 0.8, 0.45, 30, c)
        i.flat([(0.2, 0.56, 34), (0.8, 0.56, 34), (0.8, 0.56, 54), (0.2, 0.56, 54)], hexc("#33c3c3" if ON else SCREEN_OFF))
        i.box(0.3, 0.55, 30, 0.4, 0.3, 3, hexc("#2b2b2b"))
    i.box(0.1, 0.1, 60, 0.8, 0.8, 4, hexc("#ffe066" if ON else "#a8904a"))


def f_pc_desk(i, w, d, r):
    c = hexc("#d9dee5")
    i.box(0.05, 0.05, 0, w - 0.1, d - 0.1, 22, c)
    k = hexc("#2b2b2b")
    if r:
        i.box(0.15, 0.6, 22, 0.15, 0.7, 18, k)
        i.flat([(0.31, 0.65, 25), (0.31, 1.25, 25), (0.31, 1.25, 38), (0.31, 0.65, 38)], hexc("#3a7bd5" if ON else SCREEN_OFF))
        i.box(0.45, 0.7, 22, 0.25, 0.5, 2, k)
    else:
        i.box(0.6, 0.15, 22, 0.7, 0.15, 18, k)
        i.flat([(0.65, 0.31, 25), (1.25, 0.31, 25), (1.25, 0.31, 38), (0.65, 0.31, 38)], hexc("#3a7bd5" if ON else SCREEN_OFF))
        i.box(0.7, 0.45, 22, 0.5, 0.25, 2, k)


def f_speaker(i, w, d, r):
    i.box(0.2, 0.2, 0, 0.6, 0.6, 40, hexc("#2b2b2b"))
    if r:
        i.flat([(0.81, 0.35, 8), (0.81, 0.65, 8), (0.81, 0.65, 20), (0.81, 0.35, 20)], hexc("#7d4cdb" if ON else "#555555"))
        if ON:
            i.flat([(0.81, 0.4, 28), (0.81, 0.6, 28), (0.81, 0.6, 34), (0.81, 0.4, 34)], hexc("#33c3c3"))
    else:
        i.flat([(0.35, 0.81, 8), (0.65, 0.81, 8), (0.65, 0.81, 20), (0.35, 0.81, 20)], hexc("#7d4cdb" if ON else "#555555"))
        if ON:
            i.flat([(0.4, 0.81, 28), (0.6, 0.81, 28), (0.6, 0.81, 34), (0.4, 0.81, 34)], hexc("#33c3c3"))


def f_trophy(i, w, d, r):
    i.box(0.3, 0.3, 0, 0.4, 0.4, 10, hexc("#6b4226"))
    gold = hexc("#f2c94c")
    i.box(0.44, 0.44, 10, 0.12, 0.12, 10, gold)
    i.box(0.32, 0.32, 20, 0.36, 0.36, 16, gold)


def f_fishbowl(i, w, d, r):
    i.box(0.3, 0.3, 0, 0.4, 0.4, 16, hexc("#6b4226"))
    i.box(0.28, 0.28, 16, 0.44, 0.44, 18, hexc("#9fd8ec"))
    i.box(0.45, 0.45, 22, 0.1, 0.1, 4, hexc("#e8833a"), outline=False)


def f_duck(i, w, d, r):
    y = hexc("#f2d16b")
    i.box(0.15, 0.15, 0, 0.7, 0.7, 22, y)
    hx, hy = (0.2, 0.3) if r else (0.3, 0.2)
    i.box(hx, hy, 22, 0.4, 0.4, 18, y)
    if r:
        i.box(0.6, 0.42, 30, 0.2, 0.16, 5, hexc("#e8833a"))
    else:
        i.box(0.42, 0.6, 30, 0.16, 0.2, 5, hexc("#e8833a"))


def f_crate(i, w, d, r):
    c = hexc("#c9a06b")
    i.box(0.15, 0.15, 0, 0.7, 0.7, 28, c)
    i.line((0.15, 0.85, 14), (0.85, 0.85, 14), shade(c, 0.6))


def rug(colors):
    def draw(i, w, d, r):
        pts = [(0.1, 0.1, 0), (w - 0.1, 0.1, 0), (w - 0.1, d - 0.1, 0), (0.1, d - 0.1, 0)]
        i.flat(pts, hexc(colors[0]), outline=shade(hexc(colors[0]), 0.6))
        return pts

    return draw


def f_rug_round(i, w, d, r):
    import math

    c = hexc("#e86fb0")
    pts = [(w / 2 + (w / 2 - 0.15) * math.cos(a / 16 * math.tau), d / 2 + (d / 2 - 0.15) * math.sin(a / 16 * math.tau), 0) for a in range(16)]
    i.flat(pts, c, outline=shade(c, 0.6))
    pts2 = [(w / 2 + (w / 4) * math.cos(a / 16 * math.tau), d / 2 + (d / 4) * math.sin(a / 16 * math.tau), 0) for a in range(16)]
    i.flat(pts2, shade(c, 1.15))


def f_rug_stripes(i, w, d, r):
    a, b = hexc("#3a7bd5"), hexc("#e8e8e8")
    n = 6
    for k in range(n):
        if r:
            pts = [(0.1 + (w - 0.2) * k / n, 0.1, 0), (0.1 + (w - 0.2) * (k + 1) / n, 0.1, 0), (0.1 + (w - 0.2) * (k + 1) / n, d - 0.1, 0), (0.1 + (w - 0.2) * k / n, d - 0.1, 0)]
        else:
            pts = [(0.1, 0.1 + (d - 0.2) * k / n, 0), (w - 0.1, 0.1 + (d - 0.2) * k / n, 0), (w - 0.1, 0.1 + (d - 0.2) * (k + 1) / n, 0), (0.1, 0.1 + (d - 0.2) * (k + 1) / n, 0)]
        i.flat(pts, a if k % 2 else b)


def f_rug_checker(i, w, d, r):
    a, b = hexc("#2b2b2b"), hexc("#e8e8e8")
    for x in range(w * 2):
        for y in range(d * 2):
            pts = [(x / 2, y / 2, 0), ((x + 1) / 2, y / 2, 0), ((x + 1) / 2, (y + 1) / 2, 0), (x / 2, (y + 1) / 2, 0)]
            i.flat(pts, a if (x + y) % 2 else b)




def circle(cx, cy, rad, z, n=20, ry=None):
    import math

    ry = rad if ry is None else ry
    return [(cx + rad * math.cos(k / n * math.tau), cy + ry * math.sin(k / n * math.tau), z) for k in range(n)]


def blob(i, cx, cy, z0, z1, rad, col, n=18):
    """Bola de hojas (o roca): discos apilados, más claros arriba"""
    import math

    c = hexc(col)
    mid = (z0 + z1) / 2
    half = (z1 - z0) / 2
    for z in range(int(z0), int(z1), 2):
        t = (z + 1 - mid) / half
        rr = rad * math.sqrt(max(0.0, 1 - t * t))
        if rr < 0.04:
            continue
        i.flat(circle(cx, cy, rr, z + 0.5, n), shade(c, 0.72 + 0.42 * (z - z0) / (z1 - z0)))


# ════════════════════ detalle de pixel art: frentes pintados y follaje ════════════════════


def _tramp(col):
    """Rampa de 5 tonos con cambio de matiz (sombra fría, luz cálida)"""
    c = hexc(col)[:3]
    return [_hmix(c, (30, 18, 30), 0.72), _hmix(c, (40, 28, 70), 0.32), c + (255,), _hmix(c, (255, 244, 214), 0.28), _hmix(c, (255, 252, 240), 0.6)]


def tex_bookshelf(seed=3, wood="#8a5a35", shelves=3, drawer=True):
    def paint(W, H):
        import random

        rnd = random.Random(seed + W * 7 + H)
        R = _tramp(wood)
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rectangle([1, 1, W - 2, H - 2], fill=R[2])
        # corona
        d.rectangle([1, 1, W - 2, 3], fill=R[3])
        d.line([(1, 1), (W - 2, 1)], fill=R[4])
        d.line([(1, 4), (W - 2, 4)], fill=R[0])
        bot = H - 2
        dh = max(7, int(H * 0.2)) if drawer else 0
        top = 6
        area = bot - dh - top
        sh = area // shelves
        BOOK = ["#c4473a", "#3f6fa8", "#5c8f3f", "#e0a83a", "#7a58a6", "#2f8884", "#e07a9a", "#d8d0c0", "#4a4a5a"]
        for k in range(shelves):
            y0 = top + k * sh
            y1 = y0 + sh - 3
            # hueco oscuro
            d.rectangle([3, y0, W - 4, y1], fill=(46, 32, 24, 255))
            d.line([(3, y0), (W - 4, y0)], fill=(30, 20, 16, 255))
            # libros
            x = 4
            while x < W - 5:
                bw = rnd.choice((2, 2, 3))
                if x + bw > W - 4:
                    break
                if rnd.random() < 0.1:
                    x += bw  # hueco
                    continue
                bh = (y1 - y0) - rnd.choice((1, 1, 2, 3))
                col = _tramp(rnd.choice(BOOK))
                bx1 = x + bw - 1
                by0 = y1 - bh + 1
                d.rectangle([x, by0, bx1, y1], fill=col[2])
                d.line([(x, by0), (x, y1)], fill=col[3])
                d.line([(bx1, by0 + 1), (bx1, y1)], fill=col[1])
                d.point((x, by0), fill=col[4])
                band = by0 + (bh // 3)
                d.line([(x, band), (bx1, band)], fill=(230, 196, 90, 255) if rnd.random() < 0.6 else col[4])
                x += bw
            # tabla del estante
            d.line([(2, y1 + 1), (W - 3, y1 + 1)], fill=R[3])
            d.line([(2, y1 + 2), (W - 3, y1 + 2)], fill=R[1])
        # costados del marco
        d.line([(2, 5), (2, bot)], fill=R[3])
        d.line([(W - 3, 5), (W - 3, bot)], fill=R[1])
        if drawer:
            y0 = bot - dh + 1
            d.rectangle([3, y0, W - 4, bot - 1], fill=R[2])
            d.rectangle([3, y0, W - 4, bot - 1], outline=R[0])
            d.line([(4, y0 + 1), (W - 5, y0 + 1)], fill=R[3])
            mid = W // 2
            if W > 18:
                d.line([(mid, y0), (mid, bot - 1)], fill=R[0])
                for kx in (mid // 2 + 1, mid + (W - mid) // 2 - 1):
                    d.rectangle([kx - 1, y0 + dh // 2 - 1, kx, y0 + dh // 2], fill=(226, 190, 96, 255))
            else:
                d.rectangle([mid - 1, y0 + dh // 2 - 1, mid, y0 + dh // 2], fill=(226, 190, 96, 255))
        return im

    return paint


def tex_tufted(col, buttons=True, rows=2):
    """Respaldo acolchado con botones (capitoné)"""

    def paint(W, H):
        R = _tramp(col)
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rectangle([1, 1, W - 2, H - 2], fill=R[2])
        d.line([(1, 1), (W - 2, 1)], fill=R[4])
        d.line([(1, 2), (W - 2, 2)], fill=R[3])
        if buttons and H > 8:
            step = 6
            for r_ in range(rows):
                yy = 4 + r_ * max(4, (H - 6) // max(1, rows))
                if yy > H - 3:
                    break
                off = 3 if r_ % 2 else 0
                for xx in range(4 + off, W - 3, step):
                    d.point((xx, yy), fill=R[0])
                    d.point((xx - 1, yy - 1), fill=R[1])
                    d.point((xx + 1, yy - 1), fill=R[1])
                    d.point((xx - 1, yy + 1), fill=R[1])
                    d.point((xx + 1, yy + 1), fill=R[1])
                    d.point((xx - 1, yy - 2), fill=R[3])
        d.line([(1, H - 2), (W - 2, H - 2)], fill=R[1])
        return im

    return paint


def tex_piping(col, seams=1, legs=None):
    """Frente del asiento: ribete claro arriba, costuras y patitas"""

    def paint(W, H):
        R = _tramp(col)
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rectangle([1, 1, W - 2, H - 2], fill=R[2])
        d.line([(1, 1), (W - 2, 1)], fill=R[4])
        d.line([(1, 2), (W - 2, 2)], fill=R[3])
        d.line([(1, H - 3), (W - 2, H - 3)], fill=R[1])
        for k in range(1, seams):
            x = W * k // seams
            d.line([(x, 3), (x, H - 4)], fill=R[1])
            d.line([(x + 1, 3), (x + 1, H - 4)], fill=R[3])
        if legs:
            L = _tramp(legs)
            for x in (2, W - 4):
                d.rectangle([x, H - 3, x + 1, H - 2], fill=L[1])
        return im

    return paint


def tex_headboard(wood="#8a5a35"):
    def paint(W, H):
        R = _tramp(wood)
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rectangle([1, 1, W - 2, H - 2], fill=R[2])
        d.rectangle([1, 1, W - 2, 3], fill=R[3])
        d.line([(1, 1), (W - 2, 1)], fill=R[4])
        # paneles tallados
        n = max(1, W // 14)
        pw = (W - 6) // n
        for k in range(n):
            x0 = 3 + k * pw
            x1 = x0 + pw - 2
            d.rectangle([x0, 5, x1, H - 4], fill=R[1])
            d.rectangle([x0 + 1, 6, x1, H - 4], fill=R[2])
            d.line([(x0 + 1, 6), (x1 - 1, 6)], fill=R[3])
            cx, cy = (x0 + x1) // 2, (5 + H - 4) // 2
            d.polygon([(cx, cy - 3), (cx + 3, cy), (cx, cy + 3), (cx - 3, cy)], fill=R[3])
            d.polygon([(cx, cy - 1), (cx + 1, cy), (cx, cy + 1), (cx - 1, cy)], fill=R[1])
        return im

    return paint


def tex_quilt(col):
    def paint(W, H):
        R = _tramp(col)
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rectangle([1, 1, W - 2, H - 2], fill=R[2])
        d.line([(1, 1), (W - 2, 1)], fill=R[3])
        for x in range(5, W - 2, 6):
            d.line([(x, 2), (x, H - 2)], fill=R[1])
            d.point((x, H // 2), fill=R[4])
        d.line([(1, H - 2), (W - 2, H - 2)], fill=R[1])
        return im

    return paint


def tex_doors(wood, knobs="#e0b45a", glass=None):
    """Frente de mueble con dos puertas (o una si es angosto)"""

    def paint(W, H):
        R = _tramp(wood)
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rectangle([1, 1, W - 2, H - 2], fill=R[2])
        d.line([(1, 1), (W - 2, 1)], fill=R[3])
        n = 2 if W > 16 else 1
        pw = (W - 4) // n
        for k in range(n):
            x0 = 2 + k * pw
            x1 = x0 + pw - 1
            d.rectangle([x0, 3, x1, H - 3], outline=R[0])
            d.rectangle([x0 + 2, 5, x1 - 2, H - 5], fill=R[1] if not glass else hexc(glass))
            d.line([(x0 + 2, 5), (x1 - 2, 5)], fill=R[3])
            kx = x1 - 2 if k == 0 and n == 2 else x0 + 2
            d.rectangle([kx, H // 2 - 1, kx, H // 2], fill=hexc(knobs))
        return im

    return paint


def front(i, r, u, v, z, su, sz, painter):
    """Frente pintado en el plano v (el frente del mueble) a lo largo de u"""
    if r:
        i.tex_face("right", v, u, z, su, sz, painter)
    else:
        i.tex_face("left", u, v, z, su, sz, painter)


def f_bookshelf(i, w, d, r):
    c = hexc("#7a4a2a")
    if r:
        i.box(0.1, 0.05, 0, 0.35, 0.9, 58, c)
        i.box(0.08, 0.03, 58, 0.4, 0.94, 4, shade(c, 1.1))
        front(i, r, 0.05, 0.45, 0, 0.9, 58, tex_bookshelf(5))
    else:
        i.box(0.05, 0.1, 0, 0.9, 0.35, 58, c)
        i.box(0.03, 0.08, 58, 0.94, 0.4, 4, shade(c, 1.1))
        front(i, r, 0.05, 0.45, 0, 0.9, 58, tex_bookshelf(5))


def f_sofa(i, w, d, r):
    c = hexc("#6d8fc8")
    wood = hexc("#7a4a2a")
    L = (w if not r else d)
    if r:
        i.box(0.05, 0.05, 0, w - 0.1, d - 0.1, 14, c)
        front(i, r, 0.05, w - 0.05, 0, d - 0.1, 14, tex_piping("#6d8fc8", L, "#7a4a2a"))
        i.box(0.05, 0.05, 14, 0.25, d - 0.1, 24, shade(c, 0.95), part="back")
        front(i, r, 0.05, 0.3, 14, d - 0.1, 24, tex_tufted("#6d8fc8"))
        for k in range(d):
            i.box(0.32, k + 0.1, 14, 0.6, 0.8, 6, _hmix(c, (255, 248, 236), 0.35))
        i.box(0.3, 0.02, 14, 0.66, 0.14, 12, c)
        i.box(0.3, d - 0.16, 14, 0.66, 0.14, 12, c)
    else:
        i.box(0.05, 0.05, 0, w - 0.1, d - 0.1, 14, c)
        front(i, r, 0.05, d - 0.05, 0, w - 0.1, 14, tex_piping("#6d8fc8", L, "#7a4a2a"))
        i.box(0.05, 0.05, 14, w - 0.1, 0.25, 24, shade(c, 0.95), part="back")
        front(i, r, 0.05, 0.3, 14, w - 0.1, 24, tex_tufted("#6d8fc8"))
        for k in range(w):
            i.box(k + 0.1, 0.32, 14, 0.8, 0.6, 6, _hmix(c, (255, 248, 236), 0.35))
        i.box(0.02, 0.3, 14, 0.14, 0.66, 12, c)
        i.box(w - 0.16, 0.3, 14, 0.14, 0.66, 12, c)


def f_armchair(i, w, d, r):
    c = hexc("#c46a5a")
    if r:
        i.box(0.08, 0.08, 0, 0.84, 0.84, 14, c)
        front(i, r, 0.08, 0.92, 0, 0.84, 14, tex_piping("#c46a5a", 1, "#7a4a2a"))
        i.box(0.05, 0.05, 14, 0.2, 0.9, 24, shade(c, 0.95), part="back")
        front(i, r, 0.05, 0.25, 14, 0.9, 24, tex_tufted("#c46a5a", rows=2))
        i.box(0.27, 0.2, 14, 0.66, 0.6, 5, _hmix(c, (255, 248, 236), 0.3))
        i.box(0.25, 0.05, 14, 0.7, 0.16, 12, c)
        i.box(0.25, 0.79, 14, 0.7, 0.16, 12, c)
    else:
        i.box(0.08, 0.08, 0, 0.84, 0.84, 14, c)
        front(i, r, 0.08, 0.92, 0, 0.84, 14, tex_piping("#c46a5a", 1, "#7a4a2a"))
        i.box(0.05, 0.05, 14, 0.9, 0.2, 24, shade(c, 0.95), part="back")
        front(i, r, 0.05, 0.25, 14, 0.9, 24, tex_tufted("#c46a5a", rows=2))
        i.box(0.2, 0.27, 14, 0.6, 0.66, 5, _hmix(c, (255, 248, 236), 0.3))
        i.box(0.05, 0.25, 14, 0.16, 0.7, 12, c)
        i.box(0.79, 0.25, 14, 0.16, 0.7, 12, c)


def f_bed(i, w, d, r):
    wood = hexc("#8a5a35")
    sheet = hexc("#f0ece0")
    blanket = hexc("#5a86c8")
    i.box(0.05, 0.05, 0, w - 0.1, d - 0.1, 10, wood)
    i.box(0.1, 0.1, 10, w - 0.2, d - 0.2, 6, sheet)
    if r:
        i.box(0.05, 0.05, 0, 0.15, d - 0.1, 34, wood, part="back")
        front(i, r, 0.05, 0.2, 10, d - 0.1, 24, tex_headboard())
        i.box(0.25, 0.15, 16, 0.4, d - 0.3, 5, sheet)
        i.box(0.7, 0.08, 12, w - 0.75, d - 0.16, 6, blanket)
        front(i, r, 0.08, w - 0.05, 12, d - 0.16, 6, tex_quilt("#5a86c8"))
    else:
        i.box(0.05, 0.05, 0, w - 0.1, 0.15, 34, wood, part="back")
        front(i, r, 0.05, 0.2, 10, w - 0.1, 24, tex_headboard())
        i.box(0.15, 0.25, 16, w - 0.3, 0.4, 5, sheet)
        i.box(0.08, 0.7, 12, w - 0.16, d - 0.75, 6, blanket)
        front(i, r, 0.08, d - 0.05, 12, w - 0.16, 6, tex_quilt("#5a86c8"))


def f_plant(i, w, d, r):
    pot = hexc("#c46a44")
    i.box(0.3, 0.3, 0, 0.4, 0.4, 13, pot)
    i.box(0.27, 0.27, 11, 0.46, 0.46, 3, shade(pot, 1.12))
    blob(i, 0.5, 0.5, 13, 40, 0.34, "#4f9a44")
    blob(i, 0.4, 0.45, 26, 44, 0.2, "#5aae4c")


# Follaje con racimos de hojas: se aplica a la imagen ya dibujada
LEAFY = re.compile(r"^(hedge|plant|dc_flowerpot|dc_rosebush)$")


def leafify(img, seed=1, name=""):
    """Convierte el verde liso en racimos de hojas: celdas de ~4 px, cada una
    con luz arriba a la izquierda y sombra abajo, en 5 tonos con matiz"""
    import colorsys

    import numpy as np

    a = np.asarray(img).astype(float)
    H, W = a.shape[:2]
    rgb = a[..., :3] / 255
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    # tono (0..1)
    r_, g_, b_ = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hue = np.zeros((H, W))
    dlt = np.maximum(mx - mn, 1e-6)
    hue = np.where(mx == r_, ((g_ - b_) / dlt) % 6, np.where(mx == g_, (b_ - r_) / dlt + 2, (r_ - g_) / dlt + 4)) / 6
    green = (hue > 0.17) & (hue < 0.5) & (mx > 0.18)
    if "cherry" in name:
        green = ((hue > 0.82) | (hue < 0.02)) & (mx > 0.6)  # flores rosas
    if "otono" in name:
        green = green | ((hue < 0.16) & (mx > 0.55) & (sat > 0.45))  # hojas de otoño
    M = (a[..., 3] > 0) & (sat > 0.2) & green
    if M.sum() < 12:
        return img
    lum = (0.3 * r_ + 0.59 * g_ + 0.11 * b_)
    base = rgb[M].mean(0) * 255
    rnd = np.random.default_rng(seed)
    # celdas (puntos con temblor cada 4 px)
    cs = 5
    gy, gx = np.mgrid[0:H, 0:W]
    ny, nx = (H + cs - 1) // cs + 1, (W + cs - 1) // cs + 1
    jy = rnd.uniform(0, cs, (ny, nx))
    jx = rnd.uniform(0, cs, (ny, nx))
    cr = rnd.uniform(-1, 1, (ny, nx))
    best = np.full((H, W), 1e9)
    dxs = np.zeros((H, W))
    dys = np.zeros((H, W))
    crs = np.zeros((H, W))
    cy0, cx0 = gy // cs, gx // cs
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            yy = np.clip(cy0 + oy, 0, ny - 1)
            xx = np.clip(cx0 + ox, 0, nx - 1)
            py = yy * cs + jy[yy, xx]
            px_ = xx * cs + jx[yy, xx]
            dd = (gy - py) ** 2 + (gx - px_) ** 2
            m = dd < best
            best = np.where(m, dd, best)
            dys = np.where(m, gy - py, dys)
            dxs = np.where(m, gx - px_, dxs)
            crs = np.where(m, cr[yy, xx], crs)
    l0 = lum[M]
    lnorm = (lum - l0.min()) / max(1e-6, l0.max() - l0.min())
    t = lnorm * 0.8 + 0.1 - (dxs + dys) * 0.06 + crs * 0.08
    # orilla de abajo-derecha de cada racimo más oscura
    t -= np.where(best > (cs * 0.75) ** 2, 0.12, 0)
    q = np.clip((t * 5).astype(int), 0, 4)
    c = tuple(int(v) for v in base)
    ramp = [_hmix(c, (16, 40, 52), 0.62), _hmix(c, (20, 50, 60), 0.32), c + (255,), _hmix(c, (230, 240, 120), 0.3), _hmix(c, (250, 255, 190), 0.58)]
    out = a.copy()
    for k in range(5):
        sel = M & (q == k)
        out[sel, :3] = ramp[k][:3]
    return Image.fromarray(out.astype(np.uint8), "RGBA")



furni("chair_wood", 1, 1, 48, f_chair_wood, seat_front=True)
furni("chair_gamer", 1, 1, 60, f_chair_gamer, seat_front=True)
furni("armchair", 1, 1, 40, f_armchair, seat_front=True)
furni("sofa", 2, 1, 44, f_sofa, seat_front=True)
furni("beanbag", 1, 1, 24, f_beanbag)
furni("table_small", 1, 1, 30, f_table_small)
furni("table_long", 2, 1, 32, f_table_long)
furni("bed", 1, 2, 40, f_bed, seat_front=True)
furni("bookshelf", 1, 1, 64, f_bookshelf)
furni("lamp", 1, 1, 56, f_lamp, toggle=True)
furni("plant", 1, 1, 42, f_plant)
furni("tv", 1, 1, 46, f_tv, toggle=True)
furni("fridge", 1, 1, 66, f_fridge)
furni("arcade", 1, 1, 72, f_arcade, toggle=True)
furni("pc_desk", 2, 1, 48, f_pc_desk, toggle=True)
furni("speaker", 1, 1, 48, f_speaker, toggle=True)
furni("trophy", 1, 1, 44, f_trophy)
furni("fishbowl", 1, 1, 42, f_fishbowl)
furni("duck", 1, 1, 52, f_duck)
furni("crate", 1, 1, 36, f_crate)
furni("rug_round", 2, 2, 2, f_rug_round)
furni("rug_stripes", 2, 2, 2, f_rug_stripes)
furni("rug_checker", 3, 2, 2, f_rug_checker)

# ════════════════════ casino (zona común: no se vende) ════════════════════
# Colores sólidos: vino, verde de mesa, madera y dorado.

GOLD = hexc("#d9b45a")
WINE = hexc("#8c2f45")
FELT = hexc("#2f8f5b")
DWOOD = hexc("#5a3522")
CRED = hexc("#c0394b")
CBLK = hexc("#2b2b33")


def p_casino(d, c):
    gold = GOLD
    d.polygon([(32, 9), (41, 16), (32, 23), (23, 16)], fill=shade(c, 0.8))
    d.polygon([(32, 11), (38, 16), (32, 21), (26, 16)], fill=gold)
    d.polygon([(32, 13), (35, 16), (32, 19), (29, 16)], fill=shade(c, 1.1))
    for x, y in ((32, 3), (32, 29), (6, 16), (58, 16)):
        d.point((x, y), fill=gold)


floor("floor_casino", WINE, p_casino)


def w_casino(d, c):
    # paneles verticales, moldura dorada arriba y zoclo de madera
    for x in range(0, HALF_W, 16):
        d.rectangle([x + 3, 18, x + 12, WALL_H - 30], outline=shade(c, 0.8))
    d.rectangle([0, 6, HALF_W, 8], fill=GOLD)
    d.rectangle([0, WALL_H - 24, HALF_W, WALL_H], fill=DWOOD)
    d.rectangle([0, WALL_H - 26, HALF_W, WALL_H - 25], fill=GOLD)


wall("wall_casino", hexc("#2f5d50"), w_casino)


def axes(i, r):
    """u = lado largo, v = lado corto (el frente es +v): igual en todas las vistas"""

    W, D = (i.d, i.w) if r else (i.w, i.d)
    t = TURN

    def P(u, v, z):
        if t:
            u, v = W - u, D - v
        return (v, u, z) if r else (u, v, z)

    def B(u, v, z, su, sv, sz, c, outline=True, part=None):
        if t:
            u, v = W - u - su, D - v - sv
        if r:
            i.box(v, u, z, sv, su, sz, c, outline, part=part)
        else:
            i.box(u, v, z, su, sv, sz, c, outline, part=part)

    def Fl(pts, c, outline=None):
        i.flat([P(*q) for q in pts], c, outline)

    return P, B, Fl


def f_roulette_table(i, w, d, r):
    import math

    P, B, Fl = axes(i, r)
    B(0.3, 0.3, 0, 2.4, 1.4, 18, DWOOD)
    B(0.05, 0.05, 18, 2.9, 1.9, 5, hexc("#7a4a2c"))
    Fl([(0.15, 0.15, 23), (2.85, 0.15, 23), (2.85, 1.85, 23), (0.15, 1.85, 23)], FELT)
    # Tablero de apuestas: 12 columnas × 3 filas y el cero
    u0, u1, v0, v1 = 1.25, 2.75, 0.35, 1.45
    cw, ch = (u1 - u0) / 12, (v1 - v0) / 3
    Fl([(u0 - 0.14, v0, 23.4), (u0, v0, 23.4), (u0, v1, 23.4), (u0 - 0.14, v1, 23.4)], hexc("#3fb06b"))
    for col in range(12):
        for row in range(3):
            n = col * 3 + (3 - row)
            red = n in (1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36)
            a, b = u0 + col * cw, v0 + row * ch
            Fl([(a + 0.01, b + 0.01, 23.4), (a + cw - 0.01, b + 0.01, 23.4), (a + cw - 0.01, b + ch - 0.01, 23.4), (a + 0.01, b + ch - 0.01, 23.4)], CRED if red else CBLK)
    # Docenas y apuestas sencillas
    for k in range(3):
        a = u0 + k * 4 * cw
        Fl([(a + 0.02, v1 + 0.04, 23.4), (a + 4 * cw - 0.02, v1 + 0.04, 23.4), (a + 4 * cw - 0.02, v1 + 0.2, 23.4), (a + 0.02, v1 + 0.2, 23.4)], shade(FELT, 1.25))
    # Rueda: un cilindro de madera, el aro de números y el centro dorado
    cu, cv, rad = 0.66, 1.0, 0.44
    for z in range(23, 28):
        Fl(circle(cu, cv, rad, z + 0.6, 24), shade(hexc("#7a4a2c"), 0.85 if z < 27 else 1.0))
    n = 18
    for k in range(n):
        a0, a1 = k / n * math.tau, (k + 1) / n * math.tau
        pts = [
            (cu + 0.17 * math.cos(a0), cv + 0.17 * math.sin(a0), 28),
            (cu + 0.36 * math.cos(a0), cv + 0.36 * math.sin(a0), 28),
            (cu + 0.36 * math.cos(a1), cv + 0.36 * math.sin(a1), 28),
            (cu + 0.17 * math.cos(a1), cv + 0.17 * math.sin(a1), 28),
        ]
        Fl(pts, hexc("#3fb06b") if k == 0 else (CRED if k % 2 else CBLK))
    Fl(circle(cu, cv, 0.16, 28.5, 12), GOLD)
    B(cu - 0.03, cv - 0.03, 28.6, 0.06, 0.06, 6, GOLD)
    # Fichas sobre la mesa
    for (cu2, cv2, col, h) in ((1.6, 1.62, CRED, 3), (2.2, 0.62, hexc("#3a7bd5"), 4), (2.55, 1.6, GOLD, 2)):
        B(cu2, cv2, 23.6, 0.1, 0.1, h, col, outline=False)


def f_bj_table(i, w, d, r):
    import math

    P, B, Fl = axes(i, r)
    # Pie de la mesa como capas (así se ordena bien con la cubierta en todas las vistas)
    B(0.6, 0.3, 0, 1.8, 0.8, 18, DWOOD)

    def shape(z, k=1.0):
        pts = [(1.5 - 1.42 * k, 0.12, z), (1.5 + 1.42 * k, 0.12, z)]
        for s in range(1, 16):
            a = s / 16 * math.pi
            pts.append((1.5 + 1.42 * k * math.cos(a), 0.12 + 1.74 * k * math.sin(a), z))
        return pts

    for z in range(18, 23):
        Fl(shape(z + 0.5), shade(hexc("#7a4a2c"), 0.85 if z < 22 else 1.0))
    Fl(shape(23.2, 0.9), FELT)
    # Arco dorado y los 5 lugares para apostar
    arc = []
    for s in range(17):
        a = s / 16 * math.pi
        arc.append((1.5 + 0.95 * math.cos(a), 0.12 + 1.15 * math.sin(a), 23.5))
    for a, b in zip(arc, arc[1:]):
        i.line(P(*a), P(*b), GOLD)
    for s in range(5):
        a = (s + 0.5) / 5 * math.pi
        Fl(circle(1.5 + 1.12 * math.cos(a), 0.12 + 1.36 * math.sin(a), 0.11, 23.6, 10), shade(FELT, 1.3))
    # Charola de fichas del crupier
    B(1.05, 0.18, 23.2, 0.9, 0.22, 3, CBLK)
    for k, col in enumerate((CRED, hexc("#3a7bd5"), GOLD, hexc("#e8e8e8"), hexc("#3fa34d"))):
        B(1.1 + k * 0.17, 0.22, 26, 0.12, 0.12, 2 + k % 2, col, outline=False)
    # Zapato de cartas
    B(2.2, 0.2, 23.2, 0.3, 0.2, 7, hexc("#7a2236"))


def f_casino_stool(i, w, d, r):
    i.box(0.3, 0.3, 0, 0.4, 0.4, 3, CBLK)
    i.box(0.46, 0.46, 3, 0.08, 0.08, 18, GOLD)
    for z in range(21, 26):
        i.flat(circle(0.5, 0.5, 0.3, z + 0.5, 14), shade(CRED, 0.82 if z < 25 else 1.0))


def f_slot_machine(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.12, 0.15, 0, 0.76, 0.7, 58, CRED)
    B(0.1, 0.13, 58, 0.8, 0.74, 8, hexc("#ffe08a") if ON else hexc("#b8954a"))
    # pantalla con tres rodillos
    fv = 0.86
    Fl([(0.18, fv, 30), (0.82, fv, 30), (0.82, fv, 52), (0.18, fv, 52)], CBLK)
    syms = [CRED, GOLD, hexc("#3fa34d")] if ON else [hexc("#9a9a9a")] * 3
    for k in range(3):
        a = 0.22 + k * 0.2
        Fl([(a, fv + 0.005, 33), (a + 0.16, fv + 0.005, 33), (a + 0.16, fv + 0.005, 49), (a, fv + 0.005, 49)], hexc("#f4f1e8") if ON else hexc("#cfcac0"))
        Fl([(a + 0.04, fv + 0.01, 38), (a + 0.12, fv + 0.01, 38), (a + 0.12, fv + 0.01, 44), (a + 0.04, fv + 0.01, 44)], syms[k])
    # botones, charola y palanca
    B(0.2, 0.85, 24, 0.6, 0.08, 3, CBLK)
    B(0.25, 0.85, 8, 0.5, 0.12, 5, GOLD)
    B(0.88, 0.45, 34, 0.06, 0.08, 22, hexc("#9a9a9a"))
    B(0.86, 0.43, 56, 0.1, 0.12, 6, CRED)


def f_bar_counter(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.05, 0.1, 0, 0.9, 0.8, 34, DWOOD)
    B(0.0, 0.05, 34, 1.0, 0.9, 5, hexc("#a0663a"))
    Fl([(0.05, 0.91, 8), (0.95, 0.91, 8), (0.95, 0.91, 10), (0.05, 0.91, 10)], GOLD)
    # una copa y una botella
    B(0.25, 0.35, 39, 0.1, 0.1, 6, hexc("#9fd8ec"), outline=False)
    B(0.62, 0.3, 39, 0.12, 0.12, 16, hexc("#3fa34d"))


# Letras de 3×5 para el letrero
FONT = {
    "C": ["###", "#..", "#..", "#..", "###"],
    "A": ["###", "#.#", "###", "#.#", "#.#"],
    "S": ["###", "#..", "###", "..#", "###"],
    "I": ["###", ".#.", ".#.", ".#.", "###"],
    "N": ["#.#", "###", "###", "###", "#.#"],
    "O": ["###", "#.#", "#.#", "#.#", "###"],
}


def f_casino_sign(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.2, 0.45, 0, 0.1, 0.1, 44, GOLD)
    B(1.7, 0.45, 0, 0.1, 0.1, 44, GOLD)
    B(0.05, 0.42, 44, 1.9, 0.16, 50, GOLD)
    fv = 0.585
    Fl([(0.12, fv, 48), (1.88, fv, 48), (1.88, fv, 90), (0.12, fv, 90)], hexc("#7a2236"))
    text = "CASINO"
    cols = len(text) * 4 - 1
    cw = 1.5 / cols
    lit = hexc("#ffe08a") if ON else hexc("#c9a96a")
    for k, ch in enumerate(text):
        for row, bits in enumerate(FONT[ch]):
            for c, b in enumerate(bits):
                if b != "#":
                    continue
                u = 0.25 + (k * 4 + c) * cw
                if r:
                    u = 2 - u - cw
                z = 80 - row * 5
                Fl([(u, fv + 0.005, z - 5), (u + cw, fv + 0.005, z - 5), (u + cw, fv + 0.005, z), (u, fv + 0.005, z)], lit)
    # focos alrededor
    for k in range(10):
        u = 0.18 + k * 0.181
        for z in (51, 87):
            on = ON and k % 2 == (0 if z == 51 else 1)
            Fl([(u, fv + 0.006, z - 1), (u + 0.05, fv + 0.006, z - 1), (u + 0.05, fv + 0.006, z + 1), (u, fv + 0.006, z + 1)], hexc("#fff6d0") if on else hexc("#a88a4a"))


def f_velvet_rope(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.36, 0.36, 0, 0.28, 0.28, 3, GOLD)
    B(0.46, 0.46, 3, 0.08, 0.08, 32, GOLD)
    B(0.42, 0.42, 35, 0.16, 0.16, 5, GOLD)
    # cordón que cuelga hacia un lado
    pts = [(0.55, 0.5, 33), (0.7, 0.5, 26), (0.85, 0.5, 23), (1.0, 0.5, 24)]
    for a, b in zip(pts, pts[1:]):
        i.line(P(*a), P(*b), CRED, 2)


def f_palm_plant(i, w, d, r):
    import math

    i.box(0.28, 0.28, 0, 0.44, 0.44, 14, hexc("#c47a4a"))
    i.box(0.25, 0.25, 14, 0.5, 0.5, 3, shade(hexc("#c47a4a"), 1.1))
    for k in range(6):
        i.box(0.45 + 0.01 * k, 0.45, 17 + k * 9, 0.1, 0.1, 9, shade(hexc("#8a5a35"), 0.9 + 0.04 * (k % 2)))
    g = hexc("#3fa34d")
    top = 72
    for k in range(7):
        a = k / 7 * math.tau + 0.3
        tip = (0.5 + 0.55 * math.cos(a), 0.5 + 0.55 * math.sin(a), top - 16)
        side = (0.5 + 0.25 * math.cos(a + 0.5), 0.5 + 0.25 * math.sin(a + 0.5), top - 2)
        side2 = (0.5 + 0.25 * math.cos(a - 0.5), 0.5 + 0.25 * math.sin(a - 0.5), top - 2)
        i.flat([(0.5, 0.5, top + 4), side, tip, side2], shade(g, 0.85 + 0.1 * (k % 3)), outline=shade(g, 0.6))


def f_cashier(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.05, 0.15, 0, 1.9, 0.75, 38, DWOOD)
    B(0.0, 0.1, 38, 2.0, 0.85, 4, hexc("#a0663a"))
    # ventanilla con marco dorado
    B(0.1, 0.15, 42, 0.08, 0.08, 34, GOLD)
    B(1.82, 0.15, 42, 0.08, 0.08, 34, GOLD)
    B(0.05, 0.12, 76, 1.9, 0.14, 8, GOLD)
    Fl([(0.18, 0.2, 44), (1.82, 0.2, 44), (1.82, 0.2, 76), (0.18, 0.2, 76)], hexc("#bfe3e8"))
    for k, col in enumerate((CRED, hexc("#3a7bd5"), GOLD, CBLK)):
        B(0.4 + k * 0.32, 0.6, 42, 0.14, 0.14, 4 + 2 * (k % 2), col, outline=False)
    Fl([(0.3, 0.91, 14), (1.7, 0.91, 14), (1.7, 0.91, 26), (0.3, 0.91, 26)], hexc("#7a2236"))


furni("roulette_table", 3, 2, 40, f_roulette_table, manual_turn=True)
furni("bj_table", 3, 2, 36, f_bj_table, manual_turn=True)
furni("casino_stool", 1, 1, 30, f_casino_stool)
furni("slot_machine", 1, 1, 70, f_slot_machine, toggle=True)
furni("bar_counter", 1, 1, 56, f_bar_counter)
furni("casino_sign", 2, 1, 96, f_casino_sign, toggle=True)
furni("velvet_rope", 1, 1, 42, f_velvet_rope)
furni("palm_plant", 1, 1, 80, f_palm_plant)
furni("cashier", 2, 1, 86, f_cashier)


# ════════════════════ muelle de pesca (zona común) ════════════════════


def water_tile(name, phase):
    base = hexc("#7cc0dc")
    tex = Image.new("RGBA", (TW, TH), base)
    d = ImageDraw.Draw(tex)
    # olitas: rayitas claras que se recorren con la fase (dos cuadros = animación)
    for y in range(3, TH, 8):
        for x in range(((y * 5) + phase * 9) % 22 - 22, TW, 22):
            d.line([(x, y), (x + 6, y)], fill=hexc("#b6e0ef"))
            d.point((x + 7, y + 1), fill=hexc("#a3d6ea"))
    for x, y in ((12 + phase * 4, 20), (44 - phase * 4, 9)):
        d.point((x, y), fill=hexc("#e8f6fb"))
    out = Image.new("RGBA", (TW, TH), (0, 0, 0, 0))
    out.paste(tex, (0, 0), diamond_mask())
    save(out, name)


water_tile("floor_water", 0)
water_tile("floor_water2", 1)


def p_dock(d, c):
    # tablones a lo largo de la diagonal, con clavos
    for i, y in enumerate(range(-TH, TH * 2, 7)):
        d.line([(0, y), (TW, y + TH)], fill=shade(c, 0.86), width=1)
        d.line([(0, y + 1), (TW, y + TH + 1)], fill=shade(c, 1.06 if i % 2 else 0.97), width=5)
    for x, y in ((18, 10), (46, 18), (30, 22)):
        d.point((x, y), fill=shade(c, 0.6))


floor("floor_dock", hexc("#b98552"), p_dock)


def w_harbor(d, c):
    # cielo, nubes y el mar al fondo (franjas sólidas)
    d.rectangle([0, 0, HALF_W, WALL_H], fill=hexc("#bfe3f2"))
    for x, y in ((6, 22), (22, 38)):
        d.ellipse([x - 6, y - 3, x + 6, y + 3], fill=hexc("#ffffff"))
        d.ellipse([x - 2, y - 6, x + 5, y + 1], fill=hexc("#ffffff"))
    d.rectangle([0, WALL_H - 40, HALF_W, WALL_H - 26], fill=hexc("#7cc0dc"))
    d.rectangle([0, WALL_H - 40, HALF_W, WALL_H - 39], fill=hexc("#a3d6ea"))
    d.rectangle([0, WALL_H - 26, HALF_W, WALL_H], fill=hexc("#e8d2a6"))
    for x in range(0, HALF_W, 8):
        d.line([(x, WALL_H - 26), (x, WALL_H)], fill=hexc("#d8bf8f"))
    d.rectangle([0, WALL_H - 27, HALF_W, WALL_H - 26], fill=hexc("#c9a06b"))


wall("wall_harbor", hexc("#bfe3f2"), w_harbor)


def awning(i, P, B, Fl, u0, u1, z, cols):
    """Toldo a rayas, inclinado hacia el frente"""
    n = 8
    for k in range(n):
        a = u0 + (u1 - u0) * k / n
        b = u0 + (u1 - u0) * (k + 1) / n
        Fl([(a, 0.1, z + 10), (b, 0.1, z + 10), (b, 1.05, z), (a, 1.05, z)], hexc(cols[k % 2]))


def f_fish_stall(i, w, d, r):
    P, B, Fl = axes(i, r)
    # postes primero: van detrás del mostrador (si se dibujan después, el de la
    # izquierda se veía atravesando el mostrador)
    B(0.05, 0.12, 0, 0.07, 0.07, 64, hexc("#8a5a35"))
    B(1.88, 0.12, 0, 0.07, 0.07, 64, hexc("#8a5a35"))
    B(0.05, 0.25, 0, 1.9, 0.65, 26, hexc("#7cb0d6"))
    B(0.0, 0.2, 26, 2.0, 0.75, 4, hexc("#f4f1e8"))
    # hielo y pescados en el mostrador
    Fl([(0.1, 0.3, 30.4), (1.9, 0.3, 30.4), (1.9, 0.9, 30.4), (0.1, 0.9, 30.4)], hexc("#e8f6fb"))
    for k, col in enumerate(("#c9d6dd", "#d65a5a", "#7fa36a", "#e7b766", "#5b7fa6")):
        u = 0.22 + k * 0.34
        B(u, 0.45, 30.6, 0.24, 0.12, 3, hexc(col))
    # toldo
    awning(i, P, B, Fl, 0.0, 2.0, 58, ("#7cb0d6", "#ffffff"))
    # letrero con un pez
    Fl([(0.6, 0.12, 66), (1.4, 0.12, 66), (1.4, 0.12, 78), (0.6, 0.12, 78)], hexc("#fffaf2"))
    Fl([(0.82, 0.115, 70), (1.12, 0.115, 70), (1.12, 0.115, 75), (0.82, 0.115, 75)], hexc("#d65a5a"))
    Fl([(1.12, 0.115, 72.5), (1.2, 0.115, 69.5), (1.2, 0.115, 75.5)], hexc("#d65a5a"))


def f_tackle_stall(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.05, 0.12, 0, 0.07, 0.07, 64, hexc("#5a3522"))
    B(1.88, 0.12, 0, 0.07, 0.07, 64, hexc("#5a3522"))
    B(0.05, 0.25, 0, 1.9, 0.65, 26, hexc("#a0663a"))
    B(0.0, 0.2, 26, 2.0, 0.75, 4, hexc("#c9a06b"))
    # carretes y latas de carnada en el mostrador
    for k, col in enumerate(("#c9485b", "#f6d365", "#3fa34d")):
        B(0.25 + k * 0.55, 0.45, 30, 0.2, 0.2, 5, hexc(col))
    # cañas recargadas atrás
    for k in range(4):
        u = 0.3 + k * 0.42
        # (bajo el toldo: antes las puntas lo atravesaban)
        i.line(P(u, 0.18, 30), P(u + 0.12, 0.14, 54), hexc("#5a3522"), 2)
        i.line(P(u + 0.12, 0.14, 54), P(u + 0.3, 0.3, 38), hexc("#e8e2d6"), 1)
    awning(i, P, B, Fl, 0.0, 2.0, 58, ("#3fa34d", "#fffaf2"))
    Fl([(0.55, 0.12, 66), (1.45, 0.12, 66), (1.45, 0.12, 78), (0.55, 0.12, 78)], hexc("#fffaf2"))
    i.line(P(0.75, 0.115, 68), P(1.25, 0.115, 76), hexc("#5a3522"), 2)
    i.line(P(1.25, 0.115, 76), P(1.3, 0.115, 70), hexc("#9a9893"), 1)


def f_barrel(i, w, d, r):
    c = hexc("#a0663a")
    for z in range(0, 30, 2):
        rad = 0.32 + 0.04 * (1 - abs(z - 15) / 15)
        band = z in (6, 22)
        i.flat(circle(0.5, 0.5, rad, z + 0.5, 14), hexc("#6b5a4a") if band else shade(c, 0.85 if z < 28 else 1.05))
    i.flat(circle(0.5, 0.5, 0.3, 30.5, 14), shade(c, 1.15))


def f_lifebuoy(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.44, 0.44, 0, 0.12, 0.12, 50, hexc("#8a5a35"))
    # aro rojo y blanco de frente
    import math

    for k in range(12):
        a0, a1 = k / 12 * math.tau, (k + 1) / 12 * math.tau
        pts = [
            (0.5 + 0.13 * math.cos(a0), 0.58, 36 + 13 * math.sin(a0)),
            (0.5 + 0.3 * math.cos(a0), 0.58, 36 + 30 * math.sin(a0) * 0.62),
            (0.5 + 0.3 * math.cos(a1), 0.58, 36 + 30 * math.sin(a1) * 0.62),
            (0.5 + 0.13 * math.cos(a1), 0.58, 36 + 13 * math.sin(a1)),
        ]
        Fl(pts, hexc("#e0525f") if (k // 3) % 2 == 0 else hexc("#ffffff"))


def f_lamp_post(i, w, d, r):
    i.box(0.36, 0.36, 0, 0.28, 0.28, 4, hexc("#3d3d46"))
    i.box(0.46, 0.46, 4, 0.08, 0.08, 66, hexc("#4a4a54"))
    i.box(0.33, 0.33, 70, 0.34, 0.34, 14, hexc("#fff3a6" if ON else "#cdbb86"))
    i.box(0.3, 0.3, 84, 0.4, 0.4, 3, hexc("#3d3d46"))


def bench_kit(wood="#9a6a3e", metal="#4a5468", back=True, arms=False, seat_slats=3, back_slats=2, cushion=None, tall=False):
    """Banca de parque: patas y marco de metal, tablas de madera con rendijas"""
    wood, metal = hexc(wood), hexc(metal)

    def draw(i, w, d, r):
        P, B, Fl = axes(i, r)
        ends = (0.02, 1.88)
        for u in ends:
            # patas (adelante y atrás) y travesaño bajo el asiento
            B(u, 0.7, 0, 0.1, 0.08, 13, metal)
            B(u, 0.3, 0, 0.1, 0.08, 13, metal)
            B(u, 0.3, 11, 0.1, 0.48, 2, metal)
        # tablas del asiento (con rendija de por medio)
        gap = 0.04
        sw = (0.52 - gap * (seat_slats - 1)) / seat_slats
        for k in range(seat_slats):
            B(0.04, 0.28 + k * (sw + gap), 13, 1.92, sw, 3, shade(wood, 1.0 if k % 2 == 0 else 0.95))
        if cushion:
            B(0.1, 0.3, 16, 1.8, 0.46, 3, hexc(cushion))
        if arms:
            for u in ends:
                B(u, 0.74, 16, 0.1, 0.06, 7, metal)
                B(u, 0.26, 22, 0.1, 0.54, 2, metal)
        if back:
            top = 38 if tall else 32
            for u in (0.02, 1.88):
                B(u, 0.16, 13, 0.1, 0.1, top - 11, metal, part="back")
            bh = (top - 18 - 2 * (back_slats - 1)) / back_slats
            for k in range(back_slats):
                z = 18 + k * (bh + 2)
                B(0.12, 0.17, z, 1.76, 0.07, bh, shade(wood, 0.96 if k % 2 else 1.02), part="back")
            if cushion:
                B(0.1, 0.23, 20, 1.8, 0.05, top - 24, shade(hexc(cushion), 0.95), part="back")

    return draw


def f_bench_log(i, w, d, r):
    """Banca rústica: medio tronco sobre dos tocones"""
    P, B, Fl = axes(i, r)
    bark, cut = hexc("#6a4630"), hexc("#c89a62")
    for u in (0.2, 1.55):
        B(u, 0.32, 0, 0.25, 0.4, 11, shade(bark, 0.9))
        B(u + 0.02, 0.34, 11, 0.21, 0.36, 1, cut, outline=False)
    B(0.04, 0.3, 12, 1.92, 0.44, 3, bark)
    B(0.06, 0.32, 15, 1.88, 0.4, 1, cut)


def f_bench_stone(i, w, d, r):
    """Banca de piedra con un poco de musgo"""
    P, B, Fl = axes(i, r)
    st = hexc("#9a9a94")
    for u in (0.15, 1.55):
        B(u, 0.32, 0, 0.3, 0.44, 12, shade(st, 0.88))
    B(0.03, 0.26, 12, 1.94, 0.56, 5, st)
    moss = hexc("#5f8a3e")
    for u, v in ((0.25, 0.3), (1.4, 0.62), (0.9, 0.28)):
        B(u, v, 17, 0.2, 0.12, 1, moss, outline=False)
    B(0.03, 0.16, 12, 1.94, 0.1, 18, shade(st, 0.95), part="back")
    B(0.0, 0.14, 30, 2.0, 0.14, 3, shade(st, 1.06), part="back")


f_bench = bench_kit()


# ── exterior: árboles, arbustos, rocas, sombrilla, fogata, lancha ──


def f_tree(i, w, d, r):
    i.box(0.43, 0.43, 0, 0.14, 0.14, 44, hexc("#7a5236"))
    blob(i, 0.5, 0.5, 34, 98, 0.56, "#4f9f45")
    blob(i, 0.42, 0.44, 78, 112, 0.3, "#5fb653")


def f_pine(i, w, d, r):
    i.box(0.44, 0.44, 0, 0.12, 0.12, 22, hexc("#6b4a32"))
    c = hexc("#2f7a4a")
    for k, (z0, z1, r0) in enumerate(((18, 52, 0.52), (44, 78, 0.4), (70, 104, 0.28))):
        for z in range(z0, z1, 2):
            rr = r0 * (1 - (z - z0) / (z1 - z0)) + 0.03
            i.flat(circle(0.5, 0.5, rr, z + 0.5, 16), shade(c, 0.75 + 0.35 * (z - z0) / (z1 - z0) + 0.05 * k))


def f_bush(i, w, d, r):
    blob(i, 0.5, 0.5, 0, 30, 0.44, "#5aa84f")
    for x, y, z in ((0.32, 0.62, 16), (0.6, 0.7, 12), (0.68, 0.45, 22)):
        i.box(x, y, z, 0.06, 0.06, 3, hexc("#e0525f"), outline=False)


def f_rock(i, w, d, r):
    blob(i, 0.48, 0.5, 0, 22, 0.42, "#9a9893", 10)
    blob(i, 0.7, 0.68, 0, 12, 0.2, "#8a8883", 8)


def f_flowers(i, w, d, r):
    import random

    rnd = random.Random(7)
    for k in range(14):
        x, y = 0.15 + rnd.random() * 0.7, 0.15 + rnd.random() * 0.7
        i.box(x, y, 0, 0.03, 0.03, 4, hexc("#3f8a3f"), outline=False)
        i.box(x - 0.02, y - 0.02, 4, 0.07, 0.07, 2, hexc(("#f6d365", "#e98f9c", "#ffffff", "#b39ce8")[k % 4]), outline=False)


def f_umbrella(i, w, d, r):
    import math

    i.box(0.47, 0.47, 0, 0.06, 0.06, 74, hexc("#e8e2d6"))
    top = 80
    n = 10
    for k in range(n):
        a0, a1 = k / n * math.tau, (k + 1) / n * math.tau
        i.flat([(0.5, 0.5, top + 8), (0.5 + 0.62 * math.cos(a0), 0.5 + 0.62 * math.sin(a0), top - 6), (0.5 + 0.62 * math.cos(a1), 0.5 + 0.62 * math.sin(a1), top - 6)], hexc("#e0525f" if k % 2 else "#fffaf2"), outline=hexc("#b8404c"))


def f_towel(i, w, d, r):
    P, B, Fl = axes(i, r)
    for k in range(6):
        Fl([(0.12 + k * 0.13, 0.15, 0.5), (0.25 + k * 0.13, 0.15, 0.5), (0.25 + k * 0.13, 0.85, 0.5), (0.12 + k * 0.13, 0.85, 0.5)], hexc("#7cb0d6" if k % 2 else "#fffaf2"))


def f_campfire(i, w, d, r):
    import math

    for k in range(8):
        a = k / 8 * math.tau
        i.box(0.5 + 0.32 * math.cos(a) - 0.06, 0.5 + 0.32 * math.sin(a) - 0.06, 0, 0.12, 0.12, 5, hexc("#8a8883"))
    i.box(0.3, 0.45, 2, 0.4, 0.1, 5, hexc("#7a5236"))
    i.box(0.45, 0.3, 4, 0.1, 0.4, 5, hexc("#6b4a32"))
    if ON:
        for k, (col, h, rad) in enumerate((("#e0525f", 30, 0.2), ("#f6a04d", 24, 0.14), ("#f6d365", 16, 0.08))):
            for j in range(5):
                a = j / 5 * math.tau + k
                i.flat([(0.5 + rad * math.cos(a), 0.5 + rad * math.sin(a), 8), (0.5 + rad * math.cos(a + 1.2), 0.5 + rad * math.sin(a + 1.2), 8), (0.5, 0.5, 8 + h)], hexc(col))


def f_boat(i, w, d, r):
    P, B, Fl = axes(i, r)
    hull = hexc("#c9485b")
    B(0.25, 0.25, 0, 1.5, 0.5, 6, shade(hull, 0.85))
    B(0.1, 0.15, 6, 1.8, 0.7, 8, hull)
    B(0.18, 0.22, 13, 1.64, 0.56, 1, hexc("#b98552"), outline=False)
    B(0.6, 0.15, 6, 0.12, 0.7, 10, hexc("#e8d2a6"))
    B(1.2, 0.15, 6, 0.12, 0.7, 10, hexc("#e8d2a6"))
    i.line(P(0.9, 0.2, 16), P(0.3, -0.25, 6), hexc("#7a5236"), 2)
    i.line(P(0.9, 0.8, 16), P(0.4, 1.2, 6), hexc("#7a5236"), 2)


def f_palm(i, w, d, r):
    """Palmera plantada en la arena (sin maceta), un poco inclinada"""
    import math

    for k in range(10):
        i.box(0.44 + 0.012 * k, 0.44 - 0.006 * k, k * 8, 0.12, 0.12, 8, shade(hexc("#8a5a35"), 0.88 + 0.06 * (k % 2)))
    g = hexc("#3fa34d")
    top = 86
    cx, cy = 0.56, 0.38
    for k in range(8):
        a = k / 8 * math.tau + 0.2
        tip = (cx + 0.6 * math.cos(a), cy + 0.6 * math.sin(a), top - 20)
        side = (cx + 0.26 * math.cos(a + 0.45), cy + 0.26 * math.sin(a + 0.45), top - 2)
        side2 = (cx + 0.26 * math.cos(a - 0.45), cy + 0.26 * math.sin(a - 0.45), top - 2)
        i.flat([(cx, cy, top + 4), side, tip, side2], shade(g, 0.82 + 0.1 * (k % 3)), outline=shade(g, 0.6))
    for dx, dy in ((-0.06, 0.02), (0.05, 0.05), (0.0, -0.06)):
        i.box(cx + dx - 0.04, cy + dy - 0.04, top - 6, 0.08, 0.08, 6, hexc("#7a5236"), outline=False)


furni("palm", 1, 1, 104, f_palm)
furni("tree", 1, 1, 120, f_tree)
furni("pine", 1, 1, 116, f_pine)
furni("bush", 1, 1, 36, f_bush)
furni("rock", 1, 1, 28, f_rock)
furni("flowers", 1, 1, 10, f_flowers)
furni("umbrella", 1, 1, 96, f_umbrella)
furni("towel", 1, 1, 4, f_towel)
furni("campfire", 1, 1, 44, f_campfire, toggle=True)
furni("boat", 2, 1, 30, f_boat)

furni("fish_stall", 2, 1, 96, f_fish_stall)
furni("tackle_stall", 2, 1, 96, f_tackle_stall)
furni("barrel", 1, 1, 40, f_barrel)
furni("lifebuoy", 1, 1, 72, f_lifebuoy)
furni("lamp_post", 1, 1, 96, f_lamp_post, toggle=True)
furni("bench", 2, 1, 40, f_bench, seat_front=True)


# ════════════════════ granja ════════════════════
# Pisos de la granja, sus puestos y los cultivos (cada uno en 4 etapas).


def p_path(d, c):
    import random

    r = random.Random(11)
    for _ in range(170):
        x, y = r.randrange(TW), r.randrange(TH)
        d.point((x, y), fill=shade(c, r.choice([0.86, 0.93, 1.08])))
    for _ in range(6):
        x, y = r.randrange(8, TW - 8), r.randrange(6, TH - 6)
        d.point((x, y), fill=hexc("#9a8a76"))
        d.point((x + 1, y), fill=hexc("#b8a890"))


def p_plot(d, c):
    import random

    r = random.Random(5)
    for _ in range(150):
        x, y = r.randrange(TW), r.randrange(TH)
        d.point((x, y), fill=shade(c, r.choice([0.85, 0.92, 1.06])))
    # matitas de pasto (terreno sin labrar)
    for _ in range(9):
        x, y = r.randrange(10, TW - 10), r.randrange(6, TH - 6)
        g = hexc("#6aa84f")
        d.line([(x, y), (x - 1, y - 3)], fill=g)
        d.line([(x + 1, y), (x + 2, y - 3)], fill=shade(g, 0.85))


def p_soil(c, wet):
    def pat(d, base):
        import random

        r = random.Random(3 if wet else 2)
        # surcos: líneas paralelas a lo largo de la casilla
        for k in range(-TH, TH * 2, 5):
            d.line([(0, k), (TW, k + TH)], fill=shade(base, 0.78), width=1)
            d.line([(0, k + 2), (TW, k + 2 + TH)], fill=shade(base, 1.12), width=1)
        for _ in range(40):
            x, y = r.randrange(TW), r.randrange(TH)
            d.point((x, y), fill=shade(base, r.choice([0.8, 1.15])))
        if wet:
            for _ in range(5):
                x, y = r.randrange(12, TW - 12), r.randrange(8, TH - 8)
                d.point((x, y), fill=hexc("#8fa8bf"))

    return pat


floor("floor_path", hexc("#cfae7c"), p_path)
floor("floor_plot", hexc("#a98457"), p_plot)
floor("floor_soil", hexc("#8a5a35"), p_soil(None, False))
floor("floor_soil_wet", hexc("#5a3922"), p_soil(None, True))


def f_farmhouse(i, w, d, r):
    P, B, Fl = axes(i, r)
    wall_c = hexc("#f1e3c6")
    roof = hexc("#c9485b")
    # cimiento y paredes
    B(0.15, 0.25, 0, 2.7, 2.5, 4, hexc("#9a9893"))
    B(0.25, 0.35, 4, 2.5, 2.3, 50, wall_c)
    # puerta y ventanas en el frente (+v)
    Fl([(1.25, 2.651, 4), (1.75, 2.651, 4), (1.75, 2.651, 34), (1.25, 2.651, 34)], hexc("#8a5a35"))
    Fl([(1.66, 2.652, 18), (1.7, 2.652, 18), (1.7, 2.652, 21), (1.66, 2.652, 21)], hexc("#f6d365"))
    for u in (0.45, 2.1):
        Fl([(u, 2.651, 22), (u + 0.45, 2.651, 22), (u + 0.45, 2.651, 40), (u, 2.651, 40)], hexc("#7cb0d6"))
        Fl([(u + 0.21, 2.652, 22), (u + 0.24, 2.652, 22), (u + 0.24, 2.652, 40), (u + 0.21, 2.652, 40)], hexc("#f4f1e8"))
        Fl([(u - 0.05, 2.653, 20), (u + 0.5, 2.653, 20), (u + 0.5, 2.653, 22), (u - 0.05, 2.653, 22)], hexc("#a0663a"))
    # ventana del lado derecho (+u)
    Fl([(2.751, 1.1, 22), (2.751, 1.6, 22), (2.751, 1.6, 40), (2.751, 1.1, 40)], hexc("#7cb0d6"))
    # chimenea (atrás), techo de dos aguas
    B(0.7, 0.8, 54, 0.3, 0.3, 46, hexc("#9a5a45"))
    Fl([(0.05, 0.15, 54), (2.95, 0.15, 54), (2.95, 1.5, 96), (0.05, 1.5, 96)], shade(roof, 0.7))
    Fl([(2.75, 0.35, 54), (2.75, 2.65, 54), (2.75, 1.5, 92)], shade(wall_c, 0.8), outline=INK)
    Fl([(0.05, 2.85, 54), (2.95, 2.85, 54), (2.95, 1.5, 96), (0.05, 1.5, 96)], roof, outline=INK)
    for k in range(1, 6):
        z = 54 + 42 * k / 6
        v = 2.85 - 1.35 * k / 6
        i.line(P(0.05, v, z), P(2.95, v, z), shade(roof, 0.82), 1)
    # escalón
    B(1.2, 2.65, 0, 0.6, 0.25, 4, hexc("#b8b6b1"))


def f_shipping_bin(i, w, d, r):
    P, B, Fl = axes(i, r)
    wood = hexc("#b98552")
    B(0.08, 0.2, 0, 1.84, 0.65, 26, wood)
    for u in (0.1, 0.55, 1.0, 1.45):
        Fl([(u, 0.851, 2), (u + 0.04, 0.851, 2), (u + 0.04, 0.851, 24), (u, 0.851, 24)], shade(wood, 0.7))
    # tapa entreabierta
    Fl([(0.05, 0.15, 26), (1.95, 0.15, 26), (1.95, 0.1, 40), (0.05, 0.1, 40)], shade(wood, 0.85), outline=INK)
    Fl([(0.12, 0.25, 26.5), (1.88, 0.25, 26.5), (1.88, 0.8, 26.5), (0.12, 0.8, 26.5)], hexc("#3d2a1e"))
    # cosas adentro asomándose
    for k, col in enumerate(("#e0453a", "#f6d365", "#f08a3c", "#7cc25a", "#7a4ab0")):
        B(0.25 + k * 0.32, 0.4, 24, 0.18, 0.18, 6, hexc(col), outline=False)
    # letrero
    Fl([(0.7, 0.851, 10), (1.3, 0.851, 10), (1.3, 0.851, 20), (0.7, 0.851, 20)], hexc("#fffaf2"))
    i.line(P(0.85, 0.852, 15), P(1.15, 0.852, 15), hexc("#3fa34d"), 2)
    i.line(P(1.08, 0.852, 18), P(1.15, 0.852, 15), hexc("#3fa34d"), 2)
    i.line(P(1.08, 0.852, 12), P(1.15, 0.852, 15), hexc("#3fa34d"), 2)


def f_seed_stall(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.05, 0.12, 0, 0.07, 0.07, 64, hexc("#7a5236"))
    B(1.88, 0.12, 0, 0.07, 0.07, 64, hexc("#7a5236"))
    B(0.05, 0.25, 0, 1.9, 0.65, 26, hexc("#7fa36a"))
    B(0.0, 0.2, 26, 2.0, 0.75, 4, hexc("#c9a06b"))
    # costalitos de semillas
    for k, col in enumerate(("#e0453a", "#f6d365", "#7a4ab0", "#f08a3c", "#3fa34d")):
        u = 0.18 + k * 0.35
        B(u, 0.42, 30, 0.22, 0.22, 9, hexc("#e8d2a6"))
        B(u + 0.04, 0.46, 39, 0.14, 0.14, 2, hexc(col), outline=False)
    awning(i, P, B, Fl, 0.0, 2.0, 58, ("#f6d365", "#7fa36a"))
    Fl([(0.55, 0.12, 66), (1.45, 0.12, 66), (1.45, 0.12, 78), (0.55, 0.12, 78)], hexc("#fffaf2"))
    # brotecito en el letrero
    i.line(P(1.0, 0.115, 68), P(1.0, 0.115, 74), hexc("#3f8a3f"), 2)
    Fl([(1.0, 0.115, 74), (0.86, 0.115, 77), (0.9, 0.115, 73)], hexc("#5aa84f"))
    Fl([(1.0, 0.115, 74), (1.14, 0.115, 77), (1.1, 0.115, 73)], hexc("#5aa84f"))


def f_tool_shed(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.05, 0.12, 0, 0.07, 0.07, 64, hexc("#4a3a2e"))
    B(1.88, 0.12, 0, 0.07, 0.07, 64, hexc("#4a3a2e"))
    B(0.05, 0.25, 0, 1.9, 0.65, 26, hexc("#8a6b4a"))
    B(0.0, 0.2, 26, 2.0, 0.75, 4, hexc("#6b5236"))
    # yunque
    B(0.3, 0.45, 30, 0.18, 0.2, 5, hexc("#4a4a54"))
    B(0.2, 0.42, 35, 0.45, 0.26, 5, hexc("#6b6b73"))
    # herramientas colgadas atrás (azada, regadera, hoz)
    for k, (col, head) in enumerate((("#7a5236", "#9a9893"), ("#7a5236", "#c9a06b"), ("#7a5236", "#f6d365"))):
        u = 0.9 + k * 0.32
        i.line(P(u, 0.16, 32), P(u, 0.16, 54), hexc(col), 2)
        B(u - 0.06, 0.13, 50, 0.14, 0.05, 5, hexc(head), outline=False)
    # regadera en el mostrador
    B(1.2, 0.45, 30, 0.22, 0.18, 9, hexc("#7cb0d6"))
    i.line(P(1.42, 0.54, 36), P(1.6, 0.54, 42), hexc("#5b7fa6"), 2)
    awning(i, P, B, Fl, 0.0, 2.0, 58, ("#e8833a", "#e8e2d6"))
    Fl([(0.55, 0.12, 66), (1.45, 0.12, 66), (1.45, 0.12, 78), (0.55, 0.12, 78)], hexc("#fffaf2"))
    # martillo en el letrero
    i.line(P(0.85, 0.115, 68), P(1.12, 0.115, 76), hexc("#7a5236"), 2)
    Fl([(1.04, 0.115, 73), (1.2, 0.115, 79), (1.25, 0.115, 76), (1.09, 0.115, 70)], hexc("#6b6b73"))


def sign(i, r, board, text_col, faded=False):
    P, B, Fl = axes(i, r)
    post = hexc("#8a5a35" if not faded else "#9a8a76")
    B(0.45, 0.45, 0, 0.1, 0.1, 30, post)
    Fl([(0.15, 0.56, 26), (0.85, 0.56, 26), (0.85, 0.56, 46), (0.15, 0.56, 46)], board, outline=INK)
    if not faded:
        # «$» rojo
        i.line(P(0.5, 0.562, 29), P(0.5, 0.562, 43), text_col, 1)
        i.line(P(0.6, 0.562, 40), P(0.4, 0.562, 40), text_col, 2)
        i.line(P(0.4, 0.562, 40), P(0.6, 0.562, 33), text_col, 2)
        i.line(P(0.6, 0.562, 33), P(0.4, 0.562, 32), text_col, 2)


def f_sale_sign(i, w, d, r):
    sign(i, r, hexc("#fffaf2"), hexc("#d6455a"))


def f_sale_sign_off(i, w, d, r):
    sign(i, r, hexc("#cfc6b6"), None, faded=True)


def f_sprinkler(i, w, d, r):
    i.box(0.38, 0.38, 0, 0.24, 0.24, 4, hexc("#6b6b73"))
    i.box(0.46, 0.46, 4, 0.08, 0.08, 10, hexc("#9a9893"))
    i.box(0.4, 0.4, 14, 0.2, 0.2, 4, hexc("#c9b06b"))
    for x, y, z in ((0.2, 0.5, 18), (0.8, 0.5, 18), (0.5, 0.2, 18), (0.5, 0.8, 18), (0.3, 0.3, 20), (0.7, 0.7, 20)):
        i.box(x, y, z, 0.04, 0.04, 2, hexc("#9ad4f2"), outline=False)


def f_scarecrow(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.46, 0.46, 0, 0.08, 0.08, 64, hexc("#8a5a35"))
    B(0.1, 0.47, 44, 0.8, 0.06, 5, hexc("#8a5a35"))
    # camisa a cuadros
    B(0.3, 0.38, 28, 0.4, 0.24, 22, hexc("#c9485b"))
    for z in (32, 40):
        Fl([(0.3, 0.621, z), (0.7, 0.621, z), (0.7, 0.621, z + 1.5), (0.3, 0.621, z + 1.5)], hexc("#8a2f3a"))
    # paja en las mangas
    for u in (0.08, 0.86):
        B(u, 0.46, 42, 0.06, 0.08, 4, hexc("#f2d16b"), outline=False)
    # cabeza de costal y sombrero
    B(0.36, 0.38, 50, 0.28, 0.24, 14, hexc("#e8d2a6"))
    Fl([(0.42, 0.621, 56), (0.47, 0.621, 56), (0.47, 0.621, 59), (0.42, 0.621, 59)], INK)
    Fl([(0.53, 0.621, 56), (0.58, 0.621, 56), (0.58, 0.621, 59), (0.53, 0.621, 59)], INK)
    i.flat(circle(0.5, 0.5, 0.36, 64, 16), hexc("#d9b45a"), outline=INK)
    B(0.36, 0.36, 64, 0.28, 0.28, 8, hexc("#e8c66a"))


def f_well(i, w, d, r):
    for z in range(0, 22, 2):
        i.flat(circle(0.5, 0.5, 0.36, z + 0.5, 16), shade(hexc("#9a9893"), 0.85 + 0.02 * (z % 4)))
    i.flat(circle(0.5, 0.5, 0.36, 22.5, 16), hexc("#b8b6b1"), outline=INK)
    i.flat(circle(0.5, 0.5, 0.27, 22.6, 16), hexc("#3d4a5a"))
    i.box(0.14, 0.46, 0, 0.07, 0.08, 60, hexc("#8a5a35"))
    i.box(0.79, 0.46, 0, 0.07, 0.08, 60, hexc("#8a5a35"))
    i.box(0.14, 0.48, 50, 0.72, 0.04, 3, hexc("#7a5236"))
    i.box(0.47, 0.47, 34, 0.06, 0.06, 16, hexc("#b8b6b1"))
    i.box(0.42, 0.42, 30, 0.16, 0.16, 6, hexc("#a0663a"))
    i.flat([(0.05, 0.1, 60), (0.95, 0.1, 60), (0.95, 0.5, 72), (0.05, 0.5, 72)], hexc("#9a5a45"))
    i.flat([(0.05, 0.9, 60), (0.95, 0.9, 60), (0.95, 0.5, 72), (0.05, 0.5, 72)], hexc("#b8604a"), outline=INK)


def f_haybale(i, w, d, r):
    c = hexc("#e8c66a")
    i.box(0.12, 0.2, 0, 0.76, 0.6, 20, c)
    for u in (0.32, 0.62):
        i.line((u, 0.8, 0), (u, 0.8, 20), hexc("#b8963f"), 2)
        i.line((u, 0.8, 20), (u, 0.2, 20), hexc("#b8963f"), 2)


furni("farmhouse", 3, 3, 104, f_farmhouse)
furni("shipping_bin", 2, 1, 44, f_shipping_bin)
furni("seed_stall", 2, 1, 96, f_seed_stall)
furni("tool_shed", 2, 1, 96, f_tool_shed)
furni("sale_sign", 1, 1, 50, f_sale_sign)
furni("sale_sign_off", 1, 1, 50, f_sale_sign_off)
furni("sprinkler", 1, 1, 24, f_sprinkler)
furni("scarecrow", 1, 1, 76, f_scarecrow)
furni("well", 1, 1, 76, f_well)
furni("haybale", 1, 1, 24, f_haybale)


# ── cultivos: «crop_<id>_<etapa>» (1-3 creciendo, 4 listo) y «crop_seed» ──
# Imágenes de una casilla (64 de ancho), con la planta parada en el centro.

import math as _m


def leaf(i, cx, cy, z, ang, length, rise, col, width=0.07):
    """Hoja: sale del centro hacia afuera y hacia arriba"""
    dx, dy = _m.cos(ang), _m.sin(ang)
    tip = (cx + dx * length, cy + dy * length, z + rise)
    mid = (cx + dx * length * 0.5, cy + dy * length * 0.5, z + rise * 0.7)
    px, py = -dy * width, dx * width
    i.flat([(cx, cy, z), (mid[0] + px, mid[1] + py, mid[2]), tip, (mid[0] - px, mid[1] - py, mid[2])], col, outline=shade(col, 0.6))


def stalk(i, cx, cy, z0, z1, col, t=0.05):
    i.box(cx - t / 2, cy - t / 2, z0, t, t, z1 - z0, col, outline=False)


def rosette(i, n, length, rise, col, z=1, spin=0.3, cx=0.5, cy=0.5):
    # primero las de atrás (y < centro) para que las de adelante queden encima
    angs = sorted((k / n * _m.tau + spin for k in range(n)), key=lambda a: _m.sin(a))
    for k, a in enumerate(angs):
        leaf(i, cx, cy, z, a, length, rise, shade(col, 0.85 + 0.25 * ((k % 3) / 2)))


def dot(i, x, y, z, rad, col, n=10):
    for zz in range(int(z - rad * 40), int(z + rad * 40) + 1, 2):
        t = (zz - z) / (rad * 40 + 0.001)
        rr = rad * _m.sqrt(max(0.0, 1 - t * t))
        if rr > 0.01:
            i.flat(circle(x, y, rr, zz + 0.5, n), shade(col, 0.75 + 0.4 * (t + 1) / 2))


def c_root(i, s, leaves, fruit, det):
    if s == 4:
        # la raíz asomándose y hojas grandes
        dot(i, 0.5, 0.52, 3, 0.13, fruit, 14)
        i.flat(circle(0.5, 0.52, 0.06, 7, 10), shade(fruit, 1.25))
        rosette(i, 6, 0.32, 20, leaves, z=6)
        return
    rosette(i, 3 + s, 0.1 + 0.07 * s, 6 + 5 * s, leaves)


def c_leafy(i, s, leaves, fruit, det):
    if s <= 2:
        rosette(i, 4 + s, 0.12 + 0.08 * s, 5 + 3 * s, leaves)
        return
    rosette(i, 8, 0.4, 8, shade(leaves, 0.9), spin=0.1)
    head = fruit if s == 4 else shade(leaves, 1.1)
    blob(i, 0.5, 0.5, 2, 16 + (4 if s == 4 else 0), 0.24 if s == 4 else 0.18, "#%02x%02x%02x" % head[:3], 14)


def c_bush(i, s, leaves, fruit, det):
    rad = 0.16 + 0.07 * s
    top = 10 + 7 * s
    blob(i, 0.5, 0.5, 0, top, rad, "#%02x%02x%02x" % leaves[:3], 14)
    if s >= 3:
        col = fruit if s == 4 else shade(leaves, 1.35)
        for k in range(8):
            # el frente mira hacia +x +y: los frutos se reparten de ese lado
            a = _m.pi / 4 + (k / 7 - 0.5) * 2.6
            x, y = 0.5 + _m.cos(a) * rad * 0.85, 0.5 + _m.sin(a) * rad * 0.85
            i.box(x - 0.035, y - 0.035, top * (0.25 + 0.55 * ((k * 5) % 7) / 6), 0.07, 0.07, 5, col, outline=False)


def c_trellis(i, s, leaves, fruit, det):
    pole = hexc("#a0794a")
    i.box(0.47, 0.47, 0, 0.06, 0.06, 60, pole)
    i.box(0.455, 0.455, 60, 0.09, 0.09, 2, shade(pole, 1.2))
    h = 12 + 13 * s
    for k, z in enumerate(range(4, h, 8)):
        a = k * 1.9
        blob(i, 0.5 + 0.12 * _m.cos(a), 0.5 + 0.08 * _m.sin(a), z - 4, z + 8, 0.16, "#%02x%02x%02x" % leaves[:3], 10)
    if s >= 3:
        col = fruit if s == 4 else shade(leaves, 1.35)
        for k in range(5):
            z = 12 + k * (h - 16) / 5
            a = k * 2.4
            x, y = 0.5 + 0.17 * _m.cos(a), 0.5 + 0.17 * abs(_m.sin(a)) + 0.03
            i.box(x - 0.04, y - 0.04, z, 0.08, 0.08, 6, col, outline=False)


def c_tall(i, s, leaves, fruit, det):
    h = 14 + 18 * s
    stalk(i, 0.5, 0.5, 0, h, shade(leaves, 0.85), 0.06)
    for k in range(1 + s):
        z = 6 + k * (h - 6) / (1 + s)
        a = k * 2.5
        leaf(i, 0.5, 0.5, z, a, 0.28, 10, shade(leaves, 0.9 + 0.1 * (k % 2)))
    if s >= 3:
        # elote con hojas (y la espiga arriba)
        z = h * 0.55
        col = fruit if s == 4 else shade(leaves, 1.2)
        i.box(0.52, 0.55, z, 0.09, 0.09, 14, col)
        leaf(i, 0.56, 0.59, z, 0.9, 0.12, 14, shade(leaves, 1.05), 0.05)
        for a in (0.3, 2.2, 4.1):
            leaf(i, 0.5, 0.5, h, a, 0.1, 8, hexc("#e8c06a") if s == 4 else shade(leaves, 1.15), 0.03)


def c_flower(i, s, leaves, fruit, det):
    tall = fruit[0] > 230 and fruit[1] > 180  # girasol: alto; cempasúchil: bajito
    h = (12 + (16 if tall else 7) * s)
    stalk(i, 0.5, 0.5, 0, h, shade(leaves, 0.85), 0.05)
    for k in range(2 + s):
        z = 4 + k * (h - 8) / (2 + s)
        leaf(i, 0.5, 0.5, z, k * 2.3, 0.22, 6, leaves)
    if s == 3:
        dot(i, 0.5, 0.5, h + 2, 0.07, shade(leaves, 1.15))
    if s == 4:
        if tall:
            # disco del girasol de frente
            for k in range(12):
                a = k / 12 * _m.tau
                i.flat([(0.5, 0.56, h + 2), (0.5 + 0.2 * _m.cos(a - 0.2), 0.56, h + 2 + 22 * _m.sin(a - 0.2) * 0.6), (0.5 + 0.24 * _m.cos(a), 0.56, h + 2 + 26 * _m.sin(a) * 0.6), (0.5 + 0.2 * _m.cos(a + 0.2), 0.56, h + 2 + 22 * _m.sin(a + 0.2) * 0.6)], fruit, outline=shade(fruit, 0.7))
            i.flat([(0.5 + 0.1 * _m.cos(k / 10 * _m.tau), 0.561, h + 2 + 10 * _m.sin(k / 10 * _m.tau) * 0.7) for k in range(10)], det, outline=shade(det, 0.6))
        else:
            for dx, dy, dz in ((0, 0, 4), (-0.08, 0.04, 1), (0.08, 0.04, 1), (0, -0.06, 2)):
                dot(i, 0.5 + dx, 0.5 + dy, h + dz, 0.1, fruit)


def c_ground(i, s, leaves, fruit, det):
    # guía rastrera: hojas bajas que se extienden
    for k in range(3 + s):
        a = k / (3 + s) * _m.tau + 0.5
        rr = 0.1 + 0.06 * s
        blob(i, 0.5 + rr * _m.cos(a), 0.5 + rr * _m.sin(a), 0, 6 + 2 * s, 0.1 + 0.02 * s, "#%02x%02x%02x" % leaves[:3], 10)
    if s >= 3:
        big = s == 4
        rad = 0.3 if big else 0.13
        col = fruit if big else shade(leaves, 1.25)
        for z in range(0, int(rad * 70), 2):
            t = (z - rad * 35) / (rad * 35)
            rr = rad * _m.sqrt(max(0.0, 1 - t * t))
            if rr > 0.02:
                i.flat(circle(0.5, 0.56, rr, z + 0.5, 18, rr * 0.8), shade(col, 0.72 + 0.4 * (t + 1) / 2))
        if big:
            if fruit[1] > fruit[0]:
                # rayas de la sandía
                for k in range(-2, 3):
                    u = 0.5 + k * 0.1
                    i.line((u, 0.83, 4), (u + 0.02, 0.62, rad * 70 - 2), det, 2)
            else:
                # gajos y tallito de la calabaza
                for k in (-1, 0, 1):
                    u = 0.5 + k * 0.12
                    i.line((u, 0.84, 3), (u, 0.6, rad * 70 - 1), shade(fruit, 0.7), 1)
                i.box(0.48, 0.54, rad * 70 - 2, 0.05, 0.05, 6, det, outline=False)


def c_cactus(i, s, leaves, fruit, det):
    def paddle(x, z, h, wdt, tilt):
        pts = [(x + wdt * _m.cos(k / 14 * _m.tau) + tilt * (_m.sin(k / 14 * _m.tau) + 1) / 2, 0.52, z + h / 2 + h / 2 * _m.sin(k / 14 * _m.tau)) for k in range(14)]
        i.flat(pts, leaves, outline=shade(leaves, 0.6))
        for k in range(3):
            i.flat([(x - 0.02 + k * 0.03, 0.521, z + h * (0.3 + 0.2 * k)), (x + k * 0.03, 0.521, z + h * (0.3 + 0.2 * k))], hexc("#f4f1e8"))

    paddle(0.5, 0, 14 + 4 * s, 0.17, 0)
    if s >= 2:
        paddle(0.33, 12 + 2 * s, 12 + 2 * s, 0.14, -0.04)
    if s >= 3:
        paddle(0.67, 14 + 2 * s, 12 + 2 * s, 0.14, 0.04)
    if s == 4:
        for x, z in ((0.32, 36), (0.42, 42), (0.62, 42), (0.7, 38)):
            dot(i, x, 0.54, z, 0.05, fruit)


def c_star(i, s, leaves, fruit, det):
    rad = 0.16 + 0.06 * s
    top = 10 + 7 * s
    blob(i, 0.5, 0.5, 0, top, rad, "#%02x%02x%02x" % leaves[:3], 14)
    if s >= 3:
        col = fruit if s == 4 else shade(leaves, 1.3)
        for (x, z) in ((0.38, top * 0.6), (0.58, top * 0.85), (0.66, top * 0.45)):
            pts = []
            for k in range(10):
                a = k / 10 * _m.tau - _m.pi / 2
                rr = (0.13 if k % 2 == 0 else 0.055) * (1 if s == 4 else 0.7)
                pts.append((x + rr * _m.cos(a), 0.7, z - rr * 60 * _m.sin(a)))
            i.flat(pts, col, outline=shade(col, 0.6))


CROP_ART = [
    # id, forma, alto de la imagen, hojas, fruto, detalle
    ("rabano", c_root, 40, "#5aa84f", "#d6455a", "#f4f1e8"),
    ("lechuga", c_leafy, 40, "#7cc25a", "#a6db7a", "#5aa84f"),
    ("papa", c_root, 40, "#5aa84f", "#c9a06b", "#a0794a"),
    ("fresa", c_bush, 50, "#4f9f45", "#e0435a", "#f6d365"),
    ("coliflor", c_leafy, 44, "#5aa84f", "#f4f1e8", "#d9d2bd"),
    ("chile", c_bush, 50, "#3f8a3f", "#d6312f", "#3f8a3f"),
    ("tomate", c_trellis, 76, "#4f9f45", "#e0453a", "#a0794a"),
    ("elote", c_tall, 96, "#6bb04f", "#f6d365", "#e8c06a"),
    ("girasol", c_flower, 104, "#5aa84f", "#f6c445", "#7a4a26"),
    ("sandia", c_ground, 44, "#4f9f45", "#6cc05a", "#2f6a2f"),
    ("betabel", c_root, 40, "#4f8a45", "#8a2f5a", "#c9485b"),
    ("berenjena", c_bush, 50, "#4f8a45", "#6b3f8a", "#3f8a3f"),
    ("frijol", c_trellis, 76, "#5aa84f", "#8a5a35", "#a0794a"),
    ("cempasuchil", c_flower, 60, "#4f8a45", "#f08a1c", "#d6702a"),
    ("uva", c_trellis, 76, "#4f8a45", "#7a4ab0", "#a0794a"),
    ("calabaza", c_ground, 48, "#4f8a45", "#e8833a", "#7a5236"),
    ("cebolla", c_root, 40, "#6bb04f", "#e8d2a6", "#c9a06b"),
    ("zanahoria", c_root, 40, "#5aa84f", "#f08a3c", "#d6702a"),
    ("ajo", c_root, 40, "#7cc25a", "#f4f1e8", "#d9c9e8"),
    ("nopal", c_cactus, 64, "#4f9f6a", "#e0435a", "#f6d365"),
    ("estelar", c_star, 50, "#4f9f45", "#f6d365", "#fff1b8"),
]

for cid, painter, hgt, lc, fc, dc in CROP_ART:
    for s in (1, 2, 3, 4):
        iso = Iso(1, 1, hgt)
        painter(iso, s, hexc(lc), hexc(fc), hexc(dc))
        save(iso.img, f"crop_{cid}_{s}")

# Los cultivos en pixel art (plantas, frutos e íconos) pisan a los de arriba
import importlib.util as _ilu

_spec = _ilu.spec_from_file_location("crops_px", os.path.join(os.path.dirname(os.path.abspath(__file__)), "crops-px.py"))
_crops_px = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_crops_px)
_crops_px.build(save)

# Muebles de la tienda en pixel art (pisan a los de cajas)
_spec2 = _ilu.spec_from_file_location("furni_px", os.path.join(os.path.dirname(os.path.abspath(__file__)), "furni-px.py"))
_furni_px = _ilu.module_from_spec(_spec2)
_spec2.loader.exec_module(_furni_px)
_furni_px.build(save)

# Paredes, pisos y molduras en pixel art (pisan a los de arriba con el mismo nombre)
_spec3 = _ilu.spec_from_file_location("walls_px", os.path.join(os.path.dirname(os.path.abspath(__file__)), "walls-px.py"))
_walls_px = _ilu.module_from_spec(_spec3)
_spec3.loader.exec_module(_walls_px)
_walls_px.build(save)



# ── granja: terreno sin comprar, invernadero por dentro y lo que se construye ──


def p_wild(d, c):
    import random

    r = random.Random(17)
    for _ in range(120):
        x, y = r.randrange(TW), r.randrange(TH)
        d.point((x, y), fill=shade(c, r.choice([0.82, 0.9, 1.1])))
    # pasto alto
    for _ in range(14):
        x, y = r.randrange(8, TW - 8), r.randrange(5, TH - 4)
        g = shade(c, 1.25)
        d.line([(x, y), (x - 1, y - 4)], fill=g)
        d.line([(x + 1, y), (x + 1, y - 5)], fill=shade(c, 1.1))
        d.line([(x + 2, y), (x + 3, y - 3)], fill=g)


floor("floor_wild", hexc("#4f8a3c"), p_wild)


def w_glass(d, c):
    for x in range(0, HALF_W, 16):
        d.rectangle([x, 0, x + 1, WALL_H], fill=hexc("#f4f1e8"))
    for y in range(0, WALL_H, 24):
        d.rectangle([0, y, HALF_W, y + 1], fill=hexc("#f4f1e8"))
    for k in range(0, HALF_W, 16):
        d.line([(k + 4, 6), (k + 10, 0)], fill=shade(c, 1.15))
    d.rectangle([0, WALL_H - 8, HALF_W, WALL_H], fill=hexc("#9a9893"))


wall("wall_glass", hexc("#bfe4ea"), w_glass)


def path_rug(base, dots):
    def draw(i, w, d, r):
        i.flat([(0.02, 0.02, 0.5), (0.98, 0.02, 0.5), (0.98, 0.98, 0.5), (0.02, 0.98, 0.5)], base)
        import random

        rr = random.Random(sum(map(ord, dots)) * 97 + int(base[0]))
        if dots == "stone":
            for (u, v, s) in ((0.25, 0.25, 0.18), (0.68, 0.3, 0.2), (0.3, 0.7, 0.2), (0.72, 0.72, 0.17)):
                i.flat(circle(u, v, s, 0.8, 10), shade(base, 1.2 + rr.random() * 0.1), outline=shade(base, 0.7))
        elif dots == "brick":
            for row in range(4):
                v0 = 0.04 + row * 0.24
                off = 0 if row % 2 else 0.24
                for k in range(-1, 3):
                    u0 = off + k * 0.48 + 0.02
                    u1 = u0 + 0.44
                    u0, u1 = max(0.04, u0), min(0.96, u1)
                    if u1 - u0 < 0.08:
                        continue
                    i.flat([(u0, v0, 0.8), (u1, v0, 0.8), (u1, v0 + 0.2, 0.8), (u0, v0 + 0.2, 0.8)], shade(base, 0.95 + 0.1 * ((row + k) % 2)), outline=shade(base, 0.7))
        elif dots == "gravel":
            for k in range(40):
                u, v = rr.uniform(0.08, 0.92), rr.uniform(0.08, 0.92)
                i.flat(circle(u, v, 0.03, 0.8, 5), shade(base, (0.75, 0.9, 1.15, 1.25)[k % 4]))
        else:
            for _ in range(10):
                u, v = rr.uniform(0.1, 0.9), rr.uniform(0.1, 0.9)
                i.flat(circle(u, v, 0.04, 0.8, 6), shade(base, 0.8))

    return draw


def f_fence(post, rail):
    def draw(i, w, d, r):
        P, B, Fl = axes(i, r)
        B(0.04, 0.44, 0, 0.12, 0.12, 30, post)
        B(0.84, 0.44, 0, 0.12, 0.12, 30, post)
        B(0.0, 0.47, 10, 1.0, 0.06, 4, rail)
        B(0.0, 0.47, 21, 1.0, 0.06, 4, rail)

    return draw


def f_sprinkler_tier(head, drops):
    def draw(i, w, d, r):
        i.box(0.38, 0.38, 0, 0.24, 0.24, 4, hexc("#6b6b73"))
        i.box(0.46, 0.46, 4, 0.08, 0.08, 10, hexc("#9a9893"))
        i.box(0.38, 0.38, 14, 0.24, 0.24, 5, head)
        i.box(0.45, 0.45, 19, 0.1, 0.1, 3, shade(head, 1.25))
        for x, y, z in drops:
            i.box(x, y, z, 0.04, 0.04, 2, hexc("#9ad4f2"), outline=False)

    return draw


def f_beehive(i, w, d, r):
    wood = hexc("#f1e3c6")
    i.box(0.2, 0.2, 0, 0.6, 0.6, 4, hexc("#8a5a35"))
    for k in range(3):
        i.box(0.24, 0.24, 4 + k * 11, 0.52, 0.52, 10, shade(wood, 1 - 0.06 * k))
    i.box(0.18, 0.18, 37, 0.64, 0.64, 4, hexc("#b8604a"))
    i.box(0.42, 0.751, 6, 0.16, 0.02, 3, hexc("#3d2a1e"), outline=False)
    for (x, y, z) in ((0.85, 0.7, 30), (0.1, 0.55, 40), (0.7, 0.95, 18), (0.95, 0.3, 46)):
        i.box(x, y, z, 0.05, 0.05, 3, hexc("#f2c94c"), outline=False)
        i.box(x + 0.02, y, z + 1, 0.02, 0.05, 1, INK, outline=False)


def f_greenhouse(i, w, d, r):
    P, B, Fl = axes(i, r)
    glass = hexc("#cfeaf0")
    frame = hexc("#f4f1e8")
    W, D = 6.0, 5.0
    # base de piedra
    B(0.1, 0.1, 0, W - 0.2, D - 0.2, 6, hexc("#9a9893"))
    # paredes de vidrio (las de atrás, luego el frente)
    Fl([(0.2, 0.2, 6), (W - 0.2, 0.2, 6), (W - 0.2, 0.2, 52), (0.2, 0.2, 52)], shade(glass, 0.85))
    Fl([(0.2, 0.2, 6), (0.2, D - 0.2, 6), (0.2, D - 0.2, 52), (0.2, 0.2, 52)], shade(glass, 0.8))
    # plantas adentro (se ven a través)
    for k in range(10):
        u = 0.6 + (k % 5) * 1.05
        v = 1.3 + (k // 5) * 1.7
        blob(i, *P(u, v, 0)[:2], 6, 22 + (k % 3) * 6, 0.32, "#5aa84f" if k % 2 else "#3f8a3f", 10)
    Fl([(W - 0.2, 0.2, 6), (W - 0.2, D - 0.2, 6), (W - 0.2, D - 0.2, 52), (W - 0.2, 0.2, 52)], glass, outline=INK)
    Fl([(0.2, D - 0.2, 6), (W - 0.2, D - 0.2, 6), (W - 0.2, D - 0.2, 52), (0.2, D - 0.2, 52)], glass, outline=INK)
    # plantas que se ven a través del vidrio
    import math as _mm

    for k in range(9):
        u = 0.5 + k * 0.62
        h = 16 + (k * 7) % 14
        col = hexc("#6bb04f") if k % 2 else hexc("#4f9f45")
        Fl([(u - 0.22 + 0.44 * (j / 8), D - 0.19, 6 + h * (0.6 + 0.4 * _mm.sin(j / 8 * _mm.pi))) for j in range(9)] + [(u + 0.22, D - 0.19, 6), (u - 0.22, D - 0.19, 6)], col)
    for k in range(7):
        v = 0.5 + k * 0.62
        h = 14 + (k * 5) % 12
        col = hexc("#5aa84f") if k % 2 else hexc("#3f8a3f")
        Fl([(W - 0.19, v - 0.22 + 0.44 * (j / 8), 6 + h * (0.6 + 0.4 * _mm.sin(j / 8 * _mm.pi))) for j in range(9)] + [(W - 0.19, v + 0.22, 6), (W - 0.19, v - 0.22, 6)], col)
    # marcos
    for u in (0.2, 1.33, 2.47, 3.6, 4.73, W - 0.2):
        i.line(P(u, D - 0.2, 6), P(u, D - 0.2, 52), frame, 2)
    for v in (0.2, 1.4, 2.6, 3.8, D - 0.2):
        i.line(P(W - 0.2, v, 6), P(W - 0.2, v, 52), frame, 2)
    i.line(P(0.2, D - 0.2, 30), P(W - 0.2, D - 0.2, 30), frame, 2)
    i.line(P(W - 0.2, 0.2, 30), P(W - 0.2, D - 0.2, 30), frame, 2)
    # puerta
    Fl([(2.6, D - 0.19, 6), (3.4, D - 0.19, 6), (3.4, D - 0.19, 40), (2.6, D - 0.19, 40)], hexc("#7fa36a"), outline=INK)
    # techo de vidrio a dos aguas
    Fl([(0.1, 0.1, 52), (W - 0.1, 0.1, 52), (W - 0.1, D / 2, 84), (0.1, D / 2, 84)], shade(glass, 0.75))
    Fl([(W - 0.2, 0.2, 52), (W - 0.2, D - 0.2, 52), (W - 0.2, D / 2, 82)], shade(glass, 0.95), outline=INK)
    Fl([(0.1, D - 0.1, 52), (W - 0.1, D - 0.1, 52), (W - 0.1, D / 2, 84), (0.1, D / 2, 84)], shade(glass, 1.06), outline=INK)
    for u in (1.2, 2.4, 3.6, 4.8):
        i.line(P(u, D - 0.1, 52), P(u, D / 2, 84), frame, 2)
    i.line(P(0.1, D / 2, 84), P(W - 0.1, D / 2, 84), frame, 2)
    # brillos
    for u in (0.8, 3.0):
        i.line(P(u, D - 0.2, 44), P(u + 0.5, D - 0.2, 50), hexc("#ffffff"), 2)


furni("path_dirt", 1, 1, 2, path_rug(hexc("#b98a5a"), "dirt"))
furni("path_stone", 1, 1, 2, path_rug(hexc("#9a9893"), "stone"))
furni("path_brick", 1, 1, 2, path_rug(hexc("#b5563c"), "brick"))
furni("fence_wood", 1, 1, 34, f_fence(hexc("#8a5a35"), hexc("#a0794a")))
furni("fence_white", 1, 1, 34, f_fence(hexc("#f4f1e8"), hexc("#e8e2d6")))
furni("sprinkler_q", 1, 1, 26, f_sprinkler_tier(hexc("#c98a4a"), ((0.1, 0.5, 20), (0.9, 0.5, 20), (0.5, 0.1, 20), (0.5, 0.9, 20), (0.15, 0.15, 22), (0.85, 0.85, 22), (0.15, 0.85, 22), (0.85, 0.15, 22))))
furni("sprinkler_i", 1, 1, 28, f_sprinkler_tier(hexc("#9a6bd6"), tuple((0.5 + 0.42 * __import__("math").cos(k / 10 * 6.283), 0.5 + 0.42 * __import__("math").sin(k / 10 * 6.283), 20 + (k % 3) * 2) for k in range(10))))
furni("beehive", 1, 1, 50, f_beehive)
furni("greenhouse", 6, 5, 120, f_greenhouse)


# ── decoración de la granja (se compra en la semillería, pestaña Construir) ──


def f_hedge(i, w, d, r):
    P, B, Fl = axes(i, r)
    g = hexc("#3f8a3f")
    B(0.0, 0.3, 0, 1.0, 0.4, 24, g)
    B(0.02, 0.32, 24, 0.96, 0.36, 4, shade(g, 1.2), outline=False)
    import random

    rr = random.Random(5)
    for _ in range(9):
        u, z = rr.uniform(0.08, 0.9), rr.uniform(4, 22)
        Fl([(u, 0.701, z), (u + 0.06, 0.701, z), (u + 0.06, 0.701, z + 2), (u, 0.701, z + 2)], shade(g, 1.3))


def f_stone_wall(i, w, d, r):
    P, B, Fl = axes(i, r)
    for row in range(3):
        off = 0.0 if row % 2 else 0.17
        u = -off
        k = 0
        while u < 1.0:
            u0, u1 = max(0.0, u), min(1.0, u + 0.33)
            if u1 - u0 > 0.06:
                B(u0, 0.34, row * 8, u1 - u0, 0.32, 8, shade(hexc("#9a9893"), 0.88 + 0.1 * ((row + k) % 3)))
            u += 0.34
            k += 1
    B(0.0, 0.32, 24, 1.0, 0.36, 3, hexc("#7fa36a"), outline=False)


def f_flower_bed(cols, tall=8):
    def draw(i, w, d, r):
        import random

        i.box(0.1, 0.1, 0, 0.8, 0.8, 4, hexc("#6b4428"))
        rnd = random.Random(len(cols) * 13 + tall)
        for k in range(12):
            x, y = 0.18 + rnd.random() * 0.6, 0.18 + rnd.random() * 0.6
            h = tall + rnd.random() * 6
            i.box(x, y, 4, 0.03, 0.03, h, hexc("#3f8a3f"), outline=False)
            c = hexc(cols[k % len(cols)])
            i.box(x - 0.035, y - 0.035, 4 + h, 0.1, 0.1, 5, c, outline=False)
            i.box(x - 0.005, y - 0.005, 9 + h, 0.04, 0.04, 1, shade(c, 1.25), outline=False)

    return draw


def f_sunflowers(i, w, d, r):
    P, B, Fl = axes(i, r)
    import math

    for k, (u, v, h) in enumerate(((0.3, 0.35, 52), (0.65, 0.3, 60), (0.5, 0.65, 46))):
        B(u - 0.025, v - 0.025, 0, 0.05, 0.05, h, hexc("#4f9f45"), outline=False)
        Fl([(u, v, h * 0.45), (u + 0.18, v + 0.02, h * 0.5), (u + 0.1, v + 0.05, h * 0.42)], hexc("#5aa84f"))
        for j in range(10):
            a0, a1 = j / 10 * math.tau, (j + 0.6) / 10 * math.tau
            Fl([(u, v + 0.07, h + 2), (u + 0.17 * math.cos(a0), v + 0.07, h + 2 + 12 * math.sin(a0)), (u + 0.17 * math.cos(a1), v + 0.07, h + 2 + 12 * math.sin(a1))], hexc("#f6c93c"))
        for j in range(8):
            a0, a1 = j / 8 * math.tau, (j + 1) / 8 * math.tau
            Fl([(u, v + 0.075, h + 2), (u + 0.07 * math.cos(a0), v + 0.075, h + 2 + 5 * math.sin(a0)), (u + 0.07 * math.cos(a1), v + 0.075, h + 2 + 5 * math.sin(a1))], hexc("#6b4428"))


def f_rosebush(i, w, d, r):
    blob(i, 0.5, 0.5, 0, 34, 0.42, "#3f8a3f")
    for x, y, z in ((0.3, 0.6, 20), (0.55, 0.72, 14), (0.7, 0.5, 26), (0.42, 0.4, 30), (0.62, 0.32, 22), (0.25, 0.38, 14), (0.5, 0.55, 33)):
        i.box(x, y, z, 0.08, 0.08, 4, hexc("#d6455a"), outline=False)
        i.box(x + 0.02, y + 0.02, z + 4, 0.04, 0.04, 1, hexc("#f08a9c"), outline=False)


def f_flowerpot(i, w, d, r):
    for z in range(0, 16, 2):
        i.flat(circle(0.5, 0.5, 0.2 + 0.006 * z, z + 0.5, 14), shade(hexc("#c96a3f"), 0.85 + 0.01 * z))
    i.flat(circle(0.5, 0.5, 0.25, 16.5, 14), hexc("#d98a5a"), outline=INK)
    i.flat(circle(0.5, 0.5, 0.2, 16.6, 14), hexc("#6b4428"))
    blob(i, 0.5, 0.5, 16, 34, 0.24, "#5aa84f", 12)
    for x, y, z, c in ((0.42, 0.55, 30, "#e98f9c"), (0.58, 0.45, 32, "#f6d365"), (0.5, 0.62, 26, "#b39ce8"), (0.36, 0.42, 26, "#ffffff")):
        i.box(x, y, z, 0.08, 0.08, 4, hexc(c), outline=False)


def f_appletree(i, w, d, r):
    f_tree(i, w, d, r)
    for x, y, z in ((0.3, 0.7, 60), (0.62, 0.78, 70), (0.78, 0.5, 80), (0.4, 0.55, 92), (0.22, 0.42, 74), (0.56, 0.6, 100), (0.7, 0.3, 62)):
        i.box(x, y, z, 0.07, 0.07, 5, hexc("#d6455a"))


def f_cherry(i, w, d, r):
    i.box(0.43, 0.43, 0, 0.14, 0.14, 44, hexc("#6b4a32"))
    blob(i, 0.5, 0.5, 34, 98, 0.56, "#eaa2b8")
    blob(i, 0.42, 0.44, 78, 112, 0.3, "#f6c4d2")
    import random

    rr = random.Random(3)
    for _ in range(8):
        i.box(rr.uniform(0.0, 1.0), rr.uniform(0.0, 1.0), 0.6, 0.05, 0.05, 1, hexc("#f6c4d2"), outline=False)


def f_stump(i, w, d, r):
    c = hexc("#7a5236")
    for z in range(0, 14, 2):
        i.flat(circle(0.5, 0.5, 0.3 - 0.004 * z, z + 0.5, 14), shade(c, 0.85 + 0.01 * z))
    i.flat(circle(0.5, 0.5, 0.29, 14.5, 14), hexc("#d9b07a"), outline=INK)
    i.flat(circle(0.5, 0.5, 0.18, 14.6, 14), hexc("#c99a62"))
    i.flat(circle(0.5, 0.5, 0.07, 14.7, 10), hexc("#b8864f"))
    i.box(0.66, 0.6, 0, 0.18, 0.08, 4, c)


def f_crates(i, w, d, r):
    wood = hexc("#c9a06b")
    for (x, y, z, s) in ((0.1, 0.15, 0, 0.45), (0.5, 0.4, 0, 0.42), (0.18, 0.2, 22, 0.38)):
        sz = s * 50
        i.box(x, y, z, s, s, sz, wood)
        i.line((x, y + s, z + sz / 2), (x + s, y + s, z + sz / 2), shade(wood, 0.7), 1)
        i.line((x + s, y, z + sz / 2), (x + s, y + s, z + sz / 2), shade(wood, 0.7), 1)


def f_pumpkins(i, w, d, r):
    for (x, y, rad, z1, c) in ((0.35, 0.35, 0.22, 20, "#e8833a"), (0.66, 0.5, 0.18, 16, "#f0a04a"), (0.42, 0.68, 0.16, 14, "#d9702f")):
        blob(i, x, y, 0, z1, rad, c, 14)
        i.box(x - 0.02, y - 0.02, z1 - 2, 0.04, 0.04, 6, hexc("#5a7a3a"), outline=False)
    blob(i, 0.38, 0.38, 18, 34, 0.14, "#f6c76a", 12)
    i.box(0.36, 0.36, 32, 0.04, 0.04, 5, hexc("#5a7a3a"), outline=False)


def f_wheelbarrow(i, w, d, r):
    P, B, Fl = axes(i, r)
    import math

    # rueda adelante, mangos atrás
    for k in range(10):
        a0, a1 = k / 10 * math.tau, (k + 1) / 10 * math.tau
        Fl([(0.15, 0.5, 8), (0.15 + 0.12 * math.cos(a0), 0.5, 8 + 8 * math.sin(a0)), (0.15 + 0.12 * math.cos(a1), 0.5, 8 + 8 * math.sin(a1))], hexc("#3d3d46"))
    Fl([(0.15, 0.25, 12), (0.75, 0.2, 16), (0.75, 0.8, 16), (0.15, 0.75, 12)], hexc("#5a7a9a"))
    B(0.2, 0.25, 12, 0.55, 0.5, 12, hexc("#4f8fc0"))
    blob(i, *P(0.47, 0.5, 0)[:2], 22, 32, 0.22, "#6b4428", 12)
    B(0.75, 0.27, 14, 0.25, 0.04, 3, hexc("#8a5a35"))
    B(0.75, 0.69, 14, 0.25, 0.04, 3, hexc("#8a5a35"))
    B(0.6, 0.3, 0, 0.04, 0.04, 12, hexc("#3d3d46"))
    B(0.6, 0.66, 0, 0.04, 0.04, 12, hexc("#3d3d46"))


def f_mailbox(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.45, 0.45, 0, 0.1, 0.1, 30, hexc("#8a5a35"))
    B(0.3, 0.38, 30, 0.4, 0.24, 14, hexc("#3a7bd5"))
    Fl([(0.3, 0.38, 44), (0.7, 0.38, 44), (0.7, 0.5, 50), (0.3, 0.5, 50)], hexc("#2f62ad"))
    Fl([(0.3, 0.62, 44), (0.7, 0.62, 44), (0.7, 0.5, 50), (0.3, 0.5, 50)], hexc("#5a92e0"), outline=INK)
    B(0.62, 0.62, 38, 0.04, 0.03, 14, hexc("#d64545"))
    B(0.62, 0.62, 48, 0.1, 0.03, 4, hexc("#d64545"))


def f_woodsign(i, w, d, r):
    P, B, Fl = axes(i, r)
    for u in (0.18, 0.76):
        B(u, 0.46, 0, 0.06, 0.08, 36, hexc("#7a5236"))
    B(0.1, 0.44, 18, 0.8, 0.06, 20, hexc("#c9a06b"))
    for z in (24, 30):
        Fl([(0.22, 0.501, z), (0.78, 0.501, z), (0.78, 0.501, z + 1.5), (0.22, 0.501, z + 1.5)], hexc("#7a5236"))


def f_picnic(i, w, d, r):
    P, B, Fl = axes(i, r)
    wood = hexc("#b98552")
    B(0.1, 0.32, 18, 1.8, 0.36, 3, wood)
    for u in (0.3, 1.6):
        B(u, 0.44, 0, 0.08, 0.12, 18, shade(wood, 0.8))
        B(u, 0.08, 0, 0.08, 0.06, 10, shade(wood, 0.8))
        B(u, 0.86, 0, 0.08, 0.06, 10, shade(wood, 0.8))
    B(0.15, 0.04, 10, 1.7, 0.14, 2, shade(wood, 0.95))
    B(0.15, 0.82, 10, 1.7, 0.14, 2, shade(wood, 0.95))
    # mantel de cuadros
    for k in range(6):
        for j in range(2):
            Fl([(0.4 + k * 0.2, 0.34 + j * 0.16, 21.1), (0.6 + k * 0.2, 0.34 + j * 0.16, 21.1), (0.6 + k * 0.2, 0.5 + j * 0.16, 21.1), (0.4 + k * 0.2, 0.5 + j * 0.16, 21.1)], hexc("#e0525f" if (k + j) % 2 else "#fffaf2"))
    blob(i, *P(0.9, 0.48, 0)[:2], 21, 28, 0.08, "#d6455a", 10)


def f_birdbath(i, w, d, r):
    stone = hexc("#c9c4b8")
    i.box(0.35, 0.35, 0, 0.3, 0.3, 4, shade(stone, 0.85))
    for z in range(4, 26, 2):
        i.flat(circle(0.5, 0.5, 0.08 + 0.004 * abs(z - 15), z + 0.5, 12), shade(stone, 0.85 + 0.01 * z))
    for z in range(26, 32, 2):
        i.flat(circle(0.5, 0.5, 0.2 + 0.05 * (z - 26) / 2, z + 0.5, 16), shade(stone, 0.95))
    i.flat(circle(0.5, 0.5, 0.34, 32.5, 18), stone, outline=INK)
    i.flat(circle(0.5, 0.5, 0.28, 32.6, 18), hexc("#7cc2e0"))
    i.flat(circle(0.42, 0.45, 0.07, 32.7, 10), hexc("#bfe4f2"))
    # pajarito
    i.box(0.62, 0.36, 33, 0.1, 0.08, 6, hexc("#d6455a"))
    i.box(0.66, 0.34, 38, 0.07, 0.07, 5, hexc("#d6455a"))
    i.box(0.72, 0.36, 40, 0.04, 0.03, 1, hexc("#f2c94c"), outline=False)


def f_gnome(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.38, 0.4, 0, 0.1, 0.12, 6, hexc("#5a3a26"))
    B(0.52, 0.4, 0, 0.1, 0.12, 6, hexc("#5a3a26"))
    B(0.36, 0.38, 6, 0.28, 0.24, 14, hexc("#3a7bd5"))
    B(0.38, 0.4, 20, 0.24, 0.2, 6, hexc("#5fa04e"))
    B(0.4, 0.42, 26, 0.2, 0.16, 9, hexc("#f2c6a0"))
    Fl([(0.4, 0.581, 18), (0.6, 0.581, 18), (0.6, 0.581, 29), (0.5, 0.581, 14), (0.4, 0.581, 29)], hexc("#fffaf2"), outline=INK)
    Fl([(0.47, 0.582, 30), (0.53, 0.582, 30), (0.53, 0.582, 33), (0.47, 0.582, 33)], hexc("#e8a080"))
    import math

    for k in range(8):
        a0, a1 = k / 8 * math.tau, (k + 1) / 8 * math.tau
        i.flat([P(0.5 + 0.14 * math.cos(a0), 0.5 + 0.12 * math.sin(a0), 35), P(0.5 + 0.14 * math.cos(a1), 0.5 + 0.12 * math.sin(a1), 35), P(0.5, 0.5, 58)], shade(hexc("#d64545"), 0.8 + 0.25 * (math.sin(a0) + 1) / 2))


def f_flamingo(i, w, d, r):
    P, B, Fl = axes(i, r)
    pink = hexc("#f08ab0")
    # patas delgadas (una doblada)
    B(0.5, 0.5, 0, 0.03, 0.03, 24, hexc("#d9668f"), outline=False)
    B(0.56, 0.5, 14, 0.03, 0.03, 10, hexc("#d9668f"), outline=False)
    B(0.56, 0.5, 14, 0.08, 0.03, 2, hexc("#d9668f"), outline=False)
    # cuerpo redondito con la cola levantada
    blob(i, *P(0.5, 0.5, 0)[:2], 22, 38, 0.2, "#f08ab0", 14)
    blob(i, *P(0.62, 0.5, 0)[:2], 28, 38, 0.12, "#e06b98", 10)
    # cuello en «S» y cabeza
    for k, (u, z) in enumerate(((0.36, 32), (0.32, 37), (0.3, 42), (0.32, 47), (0.36, 52), (0.36, 57))):
        B(u, 0.48, z, 0.05, 0.05, 6, pink, outline=False)
    B(0.32, 0.46, 60, 0.1, 0.09, 7, pink)
    B(0.26, 0.48, 60, 0.07, 0.05, 3, hexc("#fffaf2"), outline=False)
    B(0.23, 0.48, 58, 0.04, 0.05, 3, hexc("#2b2b2b"), outline=False)
    Fl([(0.35, 0.551, 64), (0.37, 0.551, 64), (0.37, 0.551, 66), (0.35, 0.551, 66)], INK)


def f_pond(i, w, d, r):
    import math

    pts = [(1.0 + 0.92 * math.cos(k / 24 * math.tau), 1.0 + 0.86 * math.sin(k / 24 * math.tau), 0.5) for k in range(24)]
    i.flat(pts, hexc("#9a9893"), outline=INK)
    pts2 = [(1.0 + 0.78 * math.cos(k / 24 * math.tau), 1.0 + 0.72 * math.sin(k / 24 * math.tau), 0.6) for k in range(24)]
    i.flat(pts2, hexc("#4f9ac0"))
    pts3 = [(0.9 + 0.5 * math.cos(k / 20 * math.tau), 0.9 + 0.42 * math.sin(k / 20 * math.tau), 0.7) for k in range(20)]
    i.flat(pts3, hexc("#6bb4d6"))
    for (x, y) in ((0.6, 1.3), (1.4, 0.7), (1.25, 1.4)):
        i.flat(circle(x, y, 0.13, 0.8, 12), hexc("#5aa84f"), outline=hexc("#3f8a3f"))
    i.flat(circle(1.42, 0.72, 0.05, 0.9, 8), hexc("#f6c4d2"))
    for k in range(10):
        a = k / 10 * math.tau
        i.flat(circle(1.0 + 0.9 * math.cos(a), 1.0 + 0.84 * math.sin(a), 0.07, 1.0, 8), hexc("#b8b6b1"), outline=INK)


def f_windmill(i, w, d, r):
    import math

    stone = hexc("#e8e2d6")
    for z in range(0, 110, 2):
        rad = 0.7 - 0.25 * z / 110
        i.flat(circle(1.0, 1.0, rad, z + 0.5, 20), shade(stone, 0.86 + 0.08 * ((z // 10) % 2)))
    for z in range(110, 130, 2):
        rad = 0.46 * (1 - (z - 110) / 22) + 0.03
        i.flat(circle(1.0, 1.0, rad, z + 0.5, 20), shade(hexc("#b8604a"), 0.85 + 0.15 * (z - 110) / 20))
    # puerta y ventana (de frente)
    i.flat([(1.2, 1.67, 0), (1.55, 1.48, 0), (1.55, 1.48, 26), (1.2, 1.67, 26)], hexc("#8a5a35"), outline=INK)
    i.flat([(1.36, 1.6, 60), (1.56, 1.48, 60), (1.56, 1.48, 74), (1.36, 1.6, 74)], hexc("#7cb0d6"), outline=INK)
    # aspas (al frente, en el lado +x+y)
    hub = (1.5, 1.5, 104)
    for k in range(4):
        a = k / 4 * math.tau + 0.4
        dx, dz = math.cos(a), math.sin(a)
        tip = (hub[0] + 0.62 * dx * 0.7, hub[1] - 0.62 * dx * 0.7, hub[2] + 70 * dz)
        ox, oz = -dz * 0.13, dx * 12
        q = [hub, tip, (tip[0] + ox * 0.7, tip[1] - ox * 0.7, tip[2] + oz), (hub[0] + ox * 0.7 * 0.3, hub[1] - ox * 0.7 * 0.3, hub[2] + oz * 0.3)]
        i.flat(q, hexc("#fffaf2"), outline=hexc("#8a5a35"))
        i.line(hub, tip, hexc("#7a5236"), 2)
    i.box(1.46, 1.46, 100, 0.08, 0.08, 8, hexc("#5a3a26"))


def f_statue(i, w, d, r):
    """Estatua de oro: la rana humanoide con una bolsa en la cabeza. Cada cara de
    cada pieza lleva su textura pintada pixel por pixel (como un modelo de bloques)."""
    P, B, Fl = axes(i, r)
    back = TURN
    gold = hexc("#e8b93c")
    PAL = {
        "H": shade(gold, 1.28), "L": shade(gold, 1.14), "B": gold, "M": shade(gold, 0.9),
        "S": shade(gold, 0.78), "D": shade(gold, 0.62), "K": hexc("#3a2408"),
        "Y": hexc("#e6ff8a"), "P": hexc("#1a1004"),
    }
    stone = hexc("#c9c4b8")

    def face(pts, tex, mult):
        """Pinta una textura (filas de arriba a abajo) sobre una cara de 4 esquinas:
        pts = (arriba-izq, arriba-der, abajo-der, abajo-izq) en coordenadas del mundo"""
        rows = len(tex)
        cols = len(tex[0])
        (a, b, c, dd) = pts

        def lerp(p, q, t):
            return tuple(p[k] + (q[k] - p[k]) * t for k in range(3))

        for y in range(rows):
            for x in range(cols):
                ch = tex[y][x]
                if ch == ".":
                    continue
                col = PAL[ch]
                if ch not in "KYP":
                    col = shade(col, mult)
                t0, t1 = y / rows, (y + 1) / rows
                s0, s1 = x / cols, (x + 1) / cols
                L0, R0 = lerp(a, dd, t0), lerp(b, c, t0)
                L1, R1 = lerp(a, dd, t1), lerp(b, c, t1)
                q = [lerp(L0, R0, s0), lerp(L0, R0, s1), lerp(L1, R1, s1), lerp(L1, R1, s0)]
                Fl(q, col)

    def tbox(u, v, z, su, sv, sz, front, side, top, front_back=None):
        """Caja con textura: cara de arriba, frente (+v) y lado (+u). De espaldas, el
        frente se cambia por «front_back» (la parte de atrás)."""
        fr = front_back if (back and front_back) else front
        # De espaldas (media vuelta) las caras que se ven son las del otro lado
        fv = v if back else v + sv  # la cara «de frente» que se ve
        fu = u if back else u + su  # la cara «de lado» que se ve
        # las esquinas en el orden de la pantalla (izquierda → derecha)
        uu = (u + su, u) if back else (u, u + su)
        vv = (v + sv, v) if back else (v, v + sv)
        face([(uu[0], vv[0], z + sz), (uu[1], vv[0], z + sz), (uu[1], vv[1], z + sz), (uu[0], vv[1], z + sz)], top, 1.12)
        face([(uu[0], fv, z + sz), (uu[1], fv, z + sz), (uu[1], fv, z), (uu[0], fv, z)], fr, 1.0)
        face([(fu, vv[1], z + sz), (fu, vv[0], z + sz), (fu, vv[0], z), (fu, vv[1], z)], side, 0.78)
        # contorno de las caras que se ven
        ink = INK
        corners = [(uu[0], fv), (uu[1], fv), (fu, vv[0])]
        for (a1, b1) in corners:
            i.line(P(a1, b1, z), P(a1, b1, z + sz), ink, 1)
        for zz in (z, z + sz):
            i.line(P(uu[0], fv, zz), P(uu[1], fv, zz), ink, 1)
            i.line(P(fu, vv[1], zz), P(fu, vv[0], zz), ink, 1)
        i.line(P(uu[0], vv[0], z + sz), P(uu[1], vv[0], z + sz), ink, 1)
        i.line(P(uu[0], vv[0], z + sz), P(uu[0], vv[1], z + sz), ink, 1)

    # ── pedestal ──
    B(0.08, 0.08, 0, 0.84, 0.84, 8, shade(stone, 0.9))
    B(0.16, 0.16, 8, 0.68, 0.68, 18, stone)
    B(0.12, 0.12, 26, 0.76, 0.76, 4, shade(stone, 1.05))
    if not back:
        Fl([(0.38, 0.841, 13), (0.62, 0.841, 13), (0.62, 0.841, 21), (0.38, 0.841, 21)], shade(gold, 0.9), outline=INK)
    Z = 30
    # ── texturas ──
    FOOT_TOP = ["MBBM", "BBBB", "BLBL"]
    FOOT_FR = ["BMBMB"]
    FOOT_SD = ["MMM"]
    LEG_FR = ["BM", "BB", "LB", "BB", "BM", "BB", "BB", "MB"]
    LEG_SD = ["M", "S", "M", "M", "S", "M", "M", "S"]
    BODY_FR = [
        "BBLLLLBB",
        "BLHHHHLB",
        "BLHLLHLB",
        "BLHHHHLB",
        "BLLHHLLB",
        "BBLLLLBB",
        "MBBLLBBM",
        "MBBBBBBM",
        "BMBBBBMB",
        "SMMMMMMS",
    ]
    BODY_BK = ["BBBBBBBB", "BMBBBBMB", "BBBBBBBB", "BBMBBMBB", "BBBBBBBB", "BMBBBBMB", "BBBBBBBB", "MBBBBBBM", "BMBBBBMB", "SMMMMMMS"]
    BODY_SD = ["MM", "MS", "MM", "SM", "MM", "MS", "MM", "SS", "MS", "SS"]
    BODY_TOP = ["LLLLLLLL", "LBBBBBBL"]
    ARM_FR = ["B", "B", "M", "B", "B", "M", "B", "B", "L"]
    ARM_SD = ["M", "S", "M", "M", "S", "M", "M", "S", "M"]
    BAG_FR = [
        "LBBHBBBHBL",
        "BBBBBMBBBB",
        "BSSSBBSSSB",
        "BKKKBBKKKB",
        "BKKKBBKKKB",
        "BYPYBBYPYB",
        "BHHHBBHHHB",
        "BMBBBBBBMB",
        "MBBBBBBBBM",
        "HHHHHHHHHH",
    ]
    BAG_BK = ["LBBHBBBHBL", "BBBBBMBBBB", "BBMBBBBBBB", "BBBBBBMBBB", "BMBBBBBBBB", "BBBBBMBBBB", "MBBBBBBBMB", "BBMBBBBBBB", "MBBBBBBBBM", "HHHHHHHHHH"]
    BAG_SD = ["LBBBBB", "BMBBMB", "BBBMBB", "BBBBBB", "MBBBMB", "BBMBBB", "BBBBBM", "BMBBBB", "HHHHHH"]
    BAG_TOP = ["HLHLHLHL", "LBBBBBBL", "LBBMBBBL", "LBBBBBML", "LBBBBBBL", "HLHLHLHL"]
    # ── piezas, de atrás hacia adelante ──
    # patas y piernas
    tbox(0.31, 0.4, Z, 0.17, 0.3, 3, FOOT_FR, FOOT_SD, FOOT_TOP)
    tbox(0.52, 0.4, Z, 0.17, 0.3, 3, FOOT_FR, FOOT_SD, FOOT_TOP)
    tbox(0.35, 0.44, Z + 3, 0.13, 0.13, 24, LEG_FR, LEG_SD, ["BB"])
    tbox(0.52, 0.44, Z + 3, 0.13, 0.13, 24, LEG_FR, LEG_SD, ["BB"])
    # brazo de atrás, cuerpo, brazo de adelante
    tbox(0.22, 0.44, Z + 26, 0.11, 0.13, 27, ARM_FR, ARM_SD, ["L"])
    tbox(0.33, 0.42, Z + 27, 0.34, 0.17, 27, BODY_FR, BODY_SD, BODY_TOP, BODY_BK)
    tbox(0.67, 0.44, Z + 26, 0.11, 0.13, 27, ARM_FR, ARM_SD, ["L"])
    # la bolsa
    tbox(0.27, 0.29, Z + 54, 0.46, 0.44, 24, BAG_FR, BAG_SD, BAG_TOP, BAG_BK)
    # destellos del oro
    for (x, y, z) in ((0.12, 0.3, 104), (0.86, 0.16, 78), (0.18, 0.86, 64)):
        B(x, y, z, 0.03, 0.03, 4, hexc("#fffaf2"), outline=False)


furni("path_flag", 1, 1, 2, path_rug(hexc("#c9c4b8"), "stone"))
furni("path_wood", 1, 1, 2, path_rug(hexc("#b98552"), "brick"))
furni("path_gravel", 1, 1, 2, path_rug(hexc("#a8a196"), "gravel"))
furni("fence_stone", 1, 1, 28, f_stone_wall)
furni("hedge", 1, 1, 30, f_hedge)
furni("dc_tulips", 1, 1, 22, f_flower_bed(("#e0525f", "#f6d365", "#e98f9c", "#b39ce8")))
furni("dc_lavender", 1, 1, 26, f_flower_bed(("#9a7ad6", "#b39ce8", "#8a6bc6"), 12))
furni("dc_sunflowers", 1, 1, 76, f_sunflowers)
furni("dc_rosebush", 1, 1, 40, f_rosebush)
furni("dc_flowerpot", 1, 1, 38, f_flowerpot)
furni("dc_bush", 1, 1, 36, f_bush)
furni("dc_tree", 1, 1, 120, f_tree)
furni("dc_appletree", 1, 1, 120, f_appletree)
furni("dc_cherry", 1, 1, 120, f_cherry)
furni("dc_pine", 1, 1, 116, f_pine)
furni("dc_rock", 1, 1, 28, f_rock)
furni("dc_stump", 1, 1, 20, f_stump)
furni("dc_haybale", 1, 1, 24, f_haybale)
furni("dc_barrel", 1, 1, 40, f_barrel)
furni("dc_crates", 1, 1, 42, f_crates)
furni("dc_pumpkins", 1, 1, 38, f_pumpkins)
furni("dc_wheelbarrow", 1, 1, 36, f_wheelbarrow)
furni("dc_mailbox", 1, 1, 54, f_mailbox)
furni("dc_sign", 1, 1, 40, f_woodsign)
furni("dc_lamp", 1, 1, 96, f_lamp_post, toggle=True)
furni("dc_campfire", 1, 1, 44, f_campfire, toggle=True)
furni("dc_bench", 2, 1, 40, f_bench, seat_front=True)
furni("dc_bench_green", 2, 1, 40, bench_kit("#4f8a4a", "#2e3238"), seat_front=True)
furni("dc_bench_white", 2, 1, 40, bench_kit("#e6e0d2", "#8a8f99", back_slats=3), seat_front=True)
furni("dc_bench_royal", 2, 1, 46, bench_kit("#6a3a26", "#b08a3a", arms=True, cushion="#a83240", tall=True), seat_front=True)
furni("dc_bench_dark", 2, 1, 40, bench_kit("#5a3a2a", "#2a2a30", arms=True), seat_front=True)
furni("dc_bench_log", 2, 1, 24, f_bench_log, seat_front=True)
furni("dc_bench_stone", 2, 1, 40, f_bench_stone, seat_front=True)
furni("dc_picnic", 2, 1, 30, f_picnic)
furni("dc_birdbath", 1, 1, 40, f_birdbath)
furni("dc_gnome", 1, 1, 60, f_gnome)
furni("dc_flamingo", 1, 1, 66, f_flamingo)
furni("dc_well", 1, 1, 76, f_well)
furni("dc_pond", 2, 2, 4, f_pond)
furni("dc_windmill", 2, 2, 200, f_windmill)
furni("dc_statue", 1, 1, 116, f_statue, manual_turn=True)


# Recién sembrado: montoncito de tierra con dos hojitas
_iso = Iso(1, 1, 16)
_iso.flat(circle(0.5, 0.5, 0.16, 1, 12), hexc("#6b4428"))
leaf(_iso, 0.5, 0.5, 1.5, 0.6, 0.08, 6, hexc("#7cc25a"), 0.04)
leaf(_iso, 0.5, 0.5, 1.5, 3.6, 0.08, 6, hexc("#6bb04f"), 0.04)
save(_iso.img, "crop_seed")


# ── iconos de los peces (32×20, de lado, mirando a la izquierda) ──

FISH_W, FISH_H = 32, 20
SPECIES_ART = [
    # id, forma, cuerpo, panza, aletas, detalle, patrón
    ("bota", "boot", "#7a5236", "#5a3a26", "#3d2a1e", "#c9b79c", None),
    ("lata", "can", "#b8b6b1", "#9a9893", "#c9485b", "#f4f1e8", None),
    ("alga", "weed", "#3fa34d", "#2f7a3a", "#7cc29a", "#2f7a3a", None),
    ("charal", "long", "#c9d6dd", "#eef3f5", "#9fb3be", "#7f97a4", None),
    ("mojarra", "flat", "#9fb7a6", "#dfe8dc", "#7a9a86", "#5e7d6a", "stripes"),
    ("carpa", "fish", "#c7a25a", "#efdcae", "#a8853f", "#8a6b2e", None),
    ("bagre", "fish", "#6b6b73", "#b9b6ad", "#4e4e56", "#2f2f38", None),
    ("trucha", "fish", "#8fae9e", "#f1e6d8", "#6f8e7e", "#e98f9c", "spots"),
    ("perca", "fish", "#d7b85a", "#f6eac0", "#e07a4f", "#5a6b3a", "stripes"),
    ("lobina", "fish", "#7fa36a", "#e6efd0", "#5e8250", "#3d5a33", None),
    ("pezgato", "fish", "#8a7a66", "#d6cbb7", "#6b5d4d", "#3d352c", None),
    ("anguila", "eel", "#5a6b4a", "#b8c49a", "#3d4a33", "#2b331f", None),
    ("payaso", "fish", "#f08a3c", "#ffffff", "#2f2f38", "#ffffff", "stripes"),
    ("pargo", "fish", "#d65a5a", "#f6d0c8", "#b8443f", "#8a2f2f", None),
    ("huachinango", "fish", "#e8796b", "#fbe0d6", "#d65a5a", "#f6d365", None),
    ("salmon", "long", "#c9a6a0", "#f6e1d8", "#a8807a", "#e98f7c", "spots"),
    ("globo", "round", "#e7c76b", "#fbf0c8", "#c9a64a", "#6b5a2e", "spots"),
    ("atun", "fish", "#3e4b74", "#c9d6dd", "#2f3a5c", "#f6d365", None),
    ("espada", "sword", "#5b7fa6", "#dfe8f0", "#3e5f85", "#2f3a5c", None),
    ("luna", "round", "#b9c4d4", "#eef2f7", "#8a98ab", "#f6d365", None),
    ("ajolote", "axolotl", "#f6d365", "#fff1b8", "#e9a3b0", "#c9485b", None),
    ("kraken", "squid", "#9d86df", "#d6cdf2", "#7a62c4", "#f6d365", None),
    ("llanta", "tire", "#2f2f38", "#4a4a54", "#6b6b73", "#9a9893", None),
    ("botella", "bottle", "#7fbf9a", "#c9ecd9", "#5e9a78", "#f4f1e8", None),
    ("chancla", "boot", "#3a7bd5", "#2f62ab", "#f6d365", "#ffffff", None),
    ("sardina", "long", "#8fa8bf", "#e8eef3", "#6f879e", "#3e5f85", None),
    ("tilapia", "flat", "#8c9a8a", "#dde3d6", "#6b7a6a", "#4a5a4a", "stripes"),
    ("guppy", "fish", "#e98f9c", "#fde8ec", "#7ab0e0", "#f6d365", "spots"),
    ("pezsol", "flat", "#e0a458", "#f6e3b8", "#3fa3a0", "#c9485b", "spots"),
    ("lisa", "long", "#9aa6ad", "#e2e6e8", "#7a868d", "#5a666d", None),
    ("cangrejo", "crab", "#d65a5a", "#f6c9a8", "#b8443f", "#2f2f38", None),
    ("jurel", "fish", "#7d93a6", "#e3e9ee", "#5d7386", "#f6d365", None),
    ("pirana", "fish", "#8a9aa8", "#e0525f", "#6a7a88", "#ffffff", "spots"),
    ("medusa", "jelly", "#e9a3d0", "#fbe0f0", "#c97ab0", "#ffffff", None),
    ("angel", "flat", "#f6d365", "#fff6d0", "#2f2f38", "#2f2f38", "stripes"),
    ("barracuda", "long", "#9aa6ad", "#e6eaec", "#6b7780", "#2f2f38", "stripes"),
    ("mero", "fish", "#8a6b4a", "#d6c3a6", "#6b5236", "#3d2a1e", "spots"),
    ("estrella", "star", "#f08a3c", "#f6c08a", "#d6702a", "#ffffff", "spots"),
    ("loro", "fish", "#3fa3a0", "#bfe8e0", "#7ab0e0", "#e98f9c", None),
    ("raya", "ray", "#8a7a6a", "#e6dccf", "#6b5d4d", "#3d352c", "spots"),
    ("leon", "fish", "#c9485b", "#fbe0d6", "#f6d0c8", "#ffffff", "stripes"),
    ("volador", "fish", "#5b7fa6", "#dfe8f0", "#9ac6e8", "#2f3a5c", None),
    ("caballito", "seahorse", "#f6a04d", "#fde1b8", "#d6802a", "#2f2f38", None),
    ("robalo", "long", "#a6b4bf", "#eef2f5", "#7e8c97", "#2f2f38", "stripes"),
    ("langosta", "crab", "#c9485b", "#f6c9a8", "#8a2f2f", "#2f2f38", None),
    ("tiburon", "shark", "#7d8ea0", "#e6ebef", "#5d6e80", "#2f2f38", None),
    ("manta", "ray", "#2f3a5c", "#e6ebef", "#1f2a44", "#ffffff", None),
    ("marlin", "sword", "#2f62ab", "#dfe8f0", "#1f4a85", "#7ab0e0", "stripes"),
    ("linterna", "fish", "#2f3a5c", "#5b7fa6", "#1f2a44", "#f6d365", None),
    ("celacanto", "fish", "#3e5f85", "#9ab4cf", "#2f4a6b", "#e6ebef", "spots"),
    ("cristal", "jelly", "#cfe9f5", "#ffffff", "#9fd4ea", "#f6d365", None),
    ("cofre", "chest", "#a0663a", "#f6d365", "#7a4a26", "#fff1b8", None),
    ("cofre_open", "chest_open", "#a0663a", "#f6d365", "#7a4a26", "#fff1b8", None),
    ("dragon", "seahorse", "#3fa34d", "#c9ecd9", "#f6d365", "#c9485b", None),
]


def fish_icon(fid, shape, body, belly, fin, det, pattern):
    im = Image.new("RGBA", (FISH_W, FISH_H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    B, Be, Fi, De = hexc(body), hexc(belly), hexc(fin), hexc(det)
    ink = shade(B, 0.55)
    eye = hexc("#2f2f38")
    if shape in ("fish", "flat", "long", "sword", "round"):
        if shape == "fish":
            box = [4, 5, 25, 16]
        elif shape == "flat":
            box = [5, 3, 24, 17]
        elif shape == "long":
            box = [3, 7, 26, 14]
        elif shape == "sword":
            box = [8, 6, 26, 15]
        else:
            box = [6, 2, 24, 18]
        # cola
        cx = box[2] - 1
        cy = (box[1] + box[3]) // 2
        d.polygon([(cx, cy), (31, cy - 6), (29, cy), (31, cy + 6)], fill=Fi, outline=shade(Fi, 0.6))
        # cuerpo y panza
        d.ellipse(box, fill=B, outline=ink)
        d.chord([box[0] + 1, cy - 1, box[2] - 1, box[3] - 1], 0, 180, fill=Be)
        # aleta de arriba
        d.polygon([(box[0] + 8, box[1] + 1), (box[0] + 12, box[1] - 3), (box[0] + 15, box[1] + 1)], fill=Fi)
        if pattern == "stripes":
            for x in range(box[0] + 6, box[2] - 3, 5):
                d.line([(x, box[1] + 2), (x, box[3] - 2)], fill=De, width=2)
        elif pattern == "spots":
            for x, y in ((box[0] + 9, cy - 2), (box[0] + 14, cy + 1), (box[0] + 18, cy - 3), (box[0] + 12, cy - 4)):
                d.point((x, y), fill=De)
                d.point((x + 1, y), fill=De)
        if shape == "sword":
            d.line([(0, cy - 1), (box[0] + 1, cy - 1)], fill=De, width=2)
        if shape == "round" and fid == "globo":
            for x, y in ((6, 6), (8, 15), (20, 3), (22, 16), (14, 2)):
                d.point((x, y), fill=De)
        if fid == "linterna":
            d.line([(box[0] + 6, box[1]), (box[0] + 3, box[1] - 3), (box[0], box[1] - 2)], fill=Fi)
            d.ellipse([box[0] - 2, box[1] - 4, box[0] + 1, box[1] - 1], fill=De)
        if fid == "pirana":
            for x in range(box[0] + 1, box[0] + 7, 2):
                d.point((x, cy + 2), fill=(255, 255, 255, 255))
        # ojo
        ex = box[0] + 4
        d.point((ex, cy - 2), fill=(255, 255, 255, 255))
        d.point((ex, cy - 1), fill=eye)
        d.point((ex + 1, cy - 1), fill=eye)
    elif shape == "eel":
        pts = [(2 + k * 2, 10 + int(3 * __import__("math").sin(k * 0.8))) for k in range(14)]
        d.line(pts, fill=B, width=5)
        d.line(pts, fill=Be, width=1)
        d.point((3, 9), fill=eye)
    elif shape == "axolotl":
        d.ellipse([6, 7, 24, 15], fill=B, outline=shade(B, 0.7))
        d.ellipse([3, 5, 12, 14], fill=B, outline=shade(B, 0.7))
        for k, (x, y) in enumerate(((5, 4), (8, 3), (11, 4))):
            d.line([(x, y + 2), (x - 1, y - 1)], fill=Fi, width=2)
        d.polygon([(23, 11), (31, 7), (31, 14)], fill=Fi)
        d.point((6, 9), fill=eye)
        d.point((9, 9), fill=eye)
        d.line([(10, 15), (9, 18)], fill=B, width=2)
        d.line([(18, 15), (19, 18)], fill=B, width=2)
    elif shape == "squid":
        d.ellipse([8, 2, 24, 13], fill=B, outline=shade(B, 0.7))
        for x in range(9, 25, 3):
            d.line([(x, 12), (x + (1 if x % 2 else -1), 18)], fill=Fi, width=2)
        d.point((13, 8), fill=eye)
        d.point((19, 8), fill=eye)
        d.point((16, 5), fill=De)
    elif shape == "boot" and fid == "chancla":
        # chancla vista de arriba
        d.ellipse([4, 6, 28, 15], fill=B, outline=shade(B, 0.6))
        d.line([(10, 8), (15, 11), (10, 13)], fill=Fi, width=2)
        d.point((15, 11), fill=De)
    elif shape in ("chest", "chest_open"):
        gold = Be
        dark = hexc("#3d2a1e")
        # caja
        d.rectangle([5, 9, 26, 18], fill=B, outline=dark)
        d.line([(6, 13), (25, 13)], fill=Fi)
        for x in (5, 15, 26):
            d.line([(x, 9), (x, 18)], fill=gold, width=2 if x == 15 else 1)
        if shape == "chest":
            # tapa cerrada (curva) con cerradura
            d.chord([5, 2, 26, 15], 180, 360, fill=shade(B, 1.1), outline=dark)
            d.line([(15, 3), (15, 9)], fill=gold, width=2)
            d.rectangle([13, 8, 17, 12], fill=gold, outline=dark)
            d.point((15, 10), fill=dark)
        else:
            # tapa abierta hacia atrás y un montón de monedas saliendo
            d.rectangle([5, 0, 26, 4], fill=shade(B, 0.8), outline=dark)
            d.line([(15, 0), (15, 4)], fill=gold, width=2)
            d.chord([6, 3, 25, 17], 180, 360, fill=gold, outline=shade(gold, 0.65))
            for x, y in ((10, 7), (14, 5), (19, 6), (22, 8), (12, 9), (17, 8)):
                d.point((x, y), fill=shade(gold, 0.7))
                d.point((x + 1, y), fill=De)
            d.rectangle([5, 10, 26, 18], fill=B, outline=dark)
            d.line([(6, 14), (25, 14)], fill=Fi)
            for x in (5, 15, 26):
                d.line([(x, 10), (x, 18)], fill=gold, width=2 if x == 15 else 1)
            for x, y in ((3, 4), (28, 6), (8, 1)):
                d.point((x, y), fill=(255, 255, 255, 255))
    elif shape == "tire":
        d.ellipse([7, 1, 25, 19], fill=B, outline=hexc("#1a1a20"))
        d.ellipse([12, 6, 20, 14], fill=(0, 0, 0, 0), outline=Fi)
        d.ellipse([13, 7, 19, 13], fill=De)
        for k in range(8):
            import math as _m
            a_ = k / 8 * _m.tau
            d.point((16 + round(8 * _m.cos(a_)), 10 + round(8 * _m.sin(a_))), fill=Be)
    elif shape == "bottle":
        d.rounded_rectangle([5, 6, 24, 15], 3, fill=B, outline=shade(B, 0.6))
        d.rectangle([24, 8, 29, 13], fill=B, outline=shade(B, 0.6))
        d.rectangle([29, 8, 31, 13], fill=hexc("#a0663a"))
        d.rectangle([9, 8, 19, 13], fill=De)
        d.line([(11, 10), (17, 10)], fill=hexc("#c9b79c"))
        d.line([(7, 7), (20, 7)], fill=Be)
    elif shape == "crab":
        d.ellipse([8, 7, 24, 16], fill=B, outline=shade(B, 0.6))
        d.chord([9, 11, 23, 15], 0, 180, fill=Be)
        for x in (9, 12, 20, 23):
            d.line([(x, 14), (x + (-2 if x < 16 else 2), 18)], fill=Fi, width=1)
        d.ellipse([2, 3, 8, 9], fill=B, outline=shade(B, 0.6))
        d.ellipse([24, 3, 30, 9], fill=B, outline=shade(B, 0.6))
        d.line([(6, 8), (10, 9)], fill=B, width=2)
        d.line([(26, 8), (22, 9)], fill=B, width=2)
        for x in (13, 19):
            d.line([(x, 7), (x, 4)], fill=Fi)
            d.point((x, 3), fill=De)
    elif shape == "jelly":
        d.pieslice([7, 2, 25, 18], 180, 360, fill=B, outline=shade(B, 0.7))
        d.chord([9, 4, 23, 12], 180, 360, fill=Be)
        for k, x in enumerate(range(9, 25, 3)):
            pts = [(x + (1 if (y + k) % 4 < 2 else 0), y) for y in range(10, 19)]
            d.line(pts, fill=Fi, width=1)
        d.point((13, 6), fill=De)
        d.point((18, 5), fill=De)
    elif shape == "star":
        import math as _m
        pts = []
        for k in range(10):
            rr = 9 if k % 2 == 0 else 4
            a_ = -_m.pi / 2 + k * _m.pi / 5
            pts.append((16 + rr * _m.cos(a_) * 1.2, 10 + rr * _m.sin(a_)))
        d.polygon(pts, fill=B, outline=shade(B, 0.6))
        for x, y in ((16, 6), (12, 10), (20, 10), (16, 12), (14, 15), (18, 15)):
            d.point((x, y), fill=De)
    elif shape == "ray":
        d.polygon([(4, 10), (16, 2), (26, 10), (16, 17)], fill=B, outline=shade(B, 0.6))
        d.polygon([(10, 11), (16, 15), (22, 11)], fill=Be)
        d.line([(26, 10), (31, 9)], fill=Fi, width=1)
        if pattern == "spots":
            for x, y in ((12, 8), (16, 6), (20, 9), (15, 11)):
                d.point((x, y), fill=De)
        d.point((9, 9), fill=eye)
        d.point((9, 11), fill=eye)
    elif shape == "shark":
        d.ellipse([2, 6, 26, 15], fill=B, outline=shade(B, 0.6))
        d.chord([3, 10, 25, 14], 0, 180, fill=Be)
        d.polygon([(12, 7), (16, 0), (19, 7)], fill=Fi, outline=shade(Fi, 0.6))
        d.polygon([(25, 10), (31, 3), (29, 10), (31, 16)], fill=Fi, outline=shade(Fi, 0.6))
        d.polygon([(11, 13), (14, 18), (16, 13)], fill=Fi)
        for x in (9, 10, 11):
            d.line([(x, 9), (x, 11)], fill=shade(B, 0.7))
        d.point((5, 9), fill=eye)
        d.line([(3, 12), (6, 12)], fill=hexc("#ffffff"))
    elif shape == "seahorse":
        d.ellipse([10, 1, 19, 8], fill=B, outline=shade(B, 0.6))
        d.rectangle([4, 3, 11, 5], fill=B)
        d.ellipse([12, 6, 21, 15], fill=B, outline=shade(B, 0.6))
        d.chord([12, 8, 18, 14], 90, 270, fill=Be)
        d.arc([14, 12, 22, 19], 270, 180, fill=B, width=2)
        d.polygon([(20, 7), (24, 9), (20, 11)], fill=Fi)
        if fid == "dragon":
            for x, y in ((10, 2), (20, 3), (22, 12), (11, 14)):
                d.line([(x, y), (x + (2 if x > 15 else -2), y - 2)], fill=Fi, width=1)
        d.point((14, 4), fill=eye)
    elif shape == "boot":
        d.rectangle([12, 2, 20, 14], fill=B, outline=shade(B, 0.6))
        d.rectangle([6, 11, 20, 17], fill=B, outline=shade(B, 0.6))
        d.rectangle([6, 16, 20, 18], fill=Fi)
        d.line([(13, 5), (19, 5)], fill=De)
    elif shape == "can":
        d.rectangle([9, 3, 21, 17], fill=B, outline=shade(B, 0.6))
        d.rectangle([9, 7, 21, 13], fill=Fi)
        d.line([(10, 3), (20, 3)], fill=De)
    elif shape == "weed":
        for x0 in (10, 15, 20):
            pts = [(x0 + int(2 * __import__("math").sin(y * 0.6)), y) for y in range(2, 19)]
            d.line(pts, fill=B, width=3)
            d.line(pts, fill=Fi, width=1)
    save(im, "fish_" + fid)


for row in SPECIES_ART:
    fish_icon(*row)

# ════════════════════ avatar ════════════════════
# Basado en el diseño del streamer (32×32): cuerpo blanco con contorno gris,
# ojos y boca negros. Todo lo demás (pelo, ropa, accesorios) se ajusta a él.
#
# FORMATO (el mismo que usa la página): cada parte es una hoja de cuadros de
# 32×32, 4 columnas × 2 filas = 128×64. La página la muestra al doble.
#   columnas: parado, paso 1, paso 2, sentado (puede haber más pasos: parado,
#             paso 1…N, sentado; todas las partes con las mismas columnas)
#   filas:    0 = de frente (mirando abajo-derecha), 1 = de espaldas (arriba-derecha)
# Las otras direcciones se dibujan volteando la imagen.
# Los pies quedan en el pixel (16, 26) de cada cuadro.
#
# Aquí se dibuja como en el diseño original (mirando a la izquierda) y al
# final se voltea cada cuadro.

CW, CH = 32, 32
FOOT_X, FOOT_Y = 16, 26
FRAMES = ["stand", "walk1", "walk2", "sit"]
HI = (255, 255, 255, 255)  # brillo / blanco
BA = (226, 226, 226, 255)  # base
SH = (180, 180, 180, 255)  # sombra
DP = (138, 138, 138, 255)  # sombra fuerte
OUT_INK = (106, 106, 106, 255)  # contorno (el gris del diseño: se tiñe con el color)

# El diseño, de frente y parado. O contorno, W relleno, K negro, L gris claro, M gris medio
DESIGN = [
    "................................",  # 0
    "................................",  # 1
    "................................",  # 2
    "................................",  # 3
    "................................",  # 4
    "............OOOOOOOOO...........",  # 5
    "...........OWWWWWWWWWO..........",  # 6
    "..........OWWWWWWWWWWWO.........",  # 7
    "..........OWWWWWWWWWWWO.........",  # 8
    "..........OWWWWWWWWWWWO.........",  # 9
    "..........OWKKWWWKKWWWO.........",  # 10
    "..........OKLOWWWOLKWWO.........",  # 11
    "..........OKWMLLLMWKWWO.........",  # 12
    "..........OLLWWWWWLLWWO.........",  # 13
    "...........OWWKKKWWWWO..........",  # 14
    "............OOOOOOOOO...........",  # 15
    ".............OWWWWWO............",  # 16
    "............OOWWWWWWO...........",  # 17
    "...........OOWWWWWWWWO..........",  # 18
    "..........OWOWWWWWOWWWO.........",  # 19
    "..........OWOWWWWWWOWWO.........",  # 20
    "...........OOWWWWWWWOO..........",  # 21
    "............OWWOOWWWO...........",  # 22
    "............OWWWOWWWO...........",  # 23
    "............OWWWOWWWO...........",  # 24
    "............OWWWOWWWO...........",  # 25
    ".............OOO.OOO............",  # 26
] + ["." * 32] * 5
COLOR = {"O": OUT_INK, "W": HI, "K": (0, 0, 0, 255), "L": (231, 231, 231, 255), "M": (152, 152, 152, 255)}
HEAD_ROWS = range(5, 16)  # cabeza (con su contorno de abajo)
FACE_CH = "KM"  # ojos y boca: capa de la cara

# Piernas de cada cuadro (filas 22–26). La de la izquierda es la de adelante.
LEGS = {
    "stand": [
        "............OWWOOWWWO...........",
        "............OWWWOWWWO...........",
        "............OWWWOWWWO...........",
        "............OWWWOWWWO...........",
        ".............OOO.OOO............",
    ],
    "walk1": [
        "............OWWWOWWWO...........",
        "...........OWWWO.OWWWO..........",
        "...........OWWWO.OWWWO..........",
        "...........OWWWO.OWWWO..........",
        "............OOO...OOO...........",
    ],
    "walk2": [
        "............OWWOOWWWO...........",
        "............OWWWOWWWO...........",
        "............OWWWOWWWO...........",
        ".............OOOOWWWO...........",
        ".................OOO............",
    ],
    # sentado: el cuerpo baja 3 y solo se ven las piernas cortitas
    "sit": [
        "",
        "",
        "",
        "............OWWOOWWWO...........",
        ".............OOO.OOO............",
    ],
}
SIT_DROP = 3


def body_grid(frame, row):
    """Cuadrícula {(x, y): letra} del cuerpo completo para ese cuadro"""
    g = {}
    d = SIT_DROP if frame == "sit" else 0
    for y in range(5, 22):
        for x, ch in enumerate(DESIGN[y]):
            if ch == ".":
                continue
            if row == 1:
                # de espaldas: sin cara (relleno) y sin la línea del brazo de adelante
                if ch in "KLM":
                    ch = "W"
                if (x, y) in ((18, 19), (19, 20)):
                    ch = "W"
                # y sin los rasgos (las esquinas de los ojos son contorno)
                if 10 <= y <= 14 and 11 <= x <= 21 and not (y == 14 and x in (11, 21)):
                    ch = "W"
            g[(x, y + d)] = ch
    for k, line in enumerate(LEGS[frame]):
        for x, ch in enumerate(line):
            if ch != ".":
                g[(x, 22 + k)] = ch
    return g


class Pix:
    """Lienzo de un cuadro: {(x, y): color}"""

    def __init__(self):
        self.px = {}
        self.post = {}

    def put(self, x, y, c):
        if 0 <= x < CW and 0 <= y < CH:
            self.px[(x, y)] = c

    def thin(self, x, y, c):
        if 0 <= x < CW and 0 <= y < CH:
            self.post[(x, y)] = c

    def rect(self, x, y, w, h, c):
        for i in range(w):
            for j in range(h):
                self.put(x + i, y + j, c)

    def shaded(self, x, y, w, h, round_=0):
        """Rectángulo con brillo arriba-izquierda y sombra abajo-derecha"""
        for i in range(w):
            for j in range(h):
                if round_ and (i < round_ or i >= w - round_) and (j < round_ or j >= h - round_):
                    di = round_ - 1 - i if i < round_ else i - (w - round_)
                    dj = round_ - 1 - j if j < round_ else j - (h - round_)
                    if di + dj >= round_:
                        continue
                c = BA
                if j == h - 1 or i == w - 1:
                    c = SH
                elif i == 0 or j == 0:
                    c = HI
                self.put(x + i, y + j, c)

    def blob(self, pts):
        """Figura libre: rellena las casillas dadas con sombreado sencillo"""
        s = set(pts)
        for (x, y) in s:
            c = BA
            if (x, y - 1) not in s or (x - 1, y) not in s:
                c = HI
            if (x, y + 1) not in s or (x + 1, y) not in s:
                c = SH
            self.put(x, y, c)

    def outline(self):
        filled = set(self.px)
        for (x, y) in list(filled):
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy)
                if q not in filled and 0 <= q[0] < CW and 0 <= q[1] < CH:
                    self.px[q] = OUT_INK

    def image(self):
        im = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
        for (x, y), c in list(self.px.items()) + list(self.post.items()):
            im.putpixel((x, y), c)
        # Se voltea para que mire a la derecha (corrido 1: el centro queda en 16)
        flip = im.transpose(Image.FLIP_LEFT_RIGHT)
        out = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
        out.alpha_composite(flip.crop((0, 0, CW - 1, CH)), (1, 0))
        return out


def avatar_sheet(name, painter, color=None, outline=True):
    img = Image.new("RGBA", (CW * 4, CH * 2), (0, 0, 0, 0))
    for c, frame in enumerate(FRAMES):
        for row in (0, 1):
            pp = Pix()
            painter(pp, row, frame)
            if outline:
                pp.outline()
            img.alpha_composite(pp.image(), (c * CW, row * CH))
    if color:
        # parte de color fijo: se tiñe aquí mismo
        px = img.load()
        cc = hexc(color)
        for y in range(img.height):
            for x in range(img.width):
                r, g, b, a = px[x, y]
                if a:
                    px[x, y] = (r * cc[0] // 255, g * cc[1] // 255, b * cc[2] // 255, a)
    save(img, name)


def drop(frame):
    return SIT_DROP if frame == "sit" else 0


# ── cuerpo, cabeza y cara (el diseño) ──
def p_body(pp, row, frame):
    d = drop(frame)
    for (x, y), ch in body_grid(frame, row).items():
        if y - d in HEAD_ROWS and y < 22:
            continue
        pp.put(x, y, COLOR[ch])


def p_head(pp, row, frame):
    d = drop(frame)
    for (x, y), ch in body_grid(frame, row).items():
        if y - d in HEAD_ROWS and y < 22 and ch not in FACE_CH:
            pp.put(x, y, COLOR[ch])


def p_face(pp, row, frame):
    if row != 0:
        return
    d = drop(frame)
    for (x, y), ch in body_grid(frame, row).items():
        if y - d in HEAD_ROWS and ch in FACE_CH:
            pp.put(x, y, COLOR[ch])


# ── ropa: toma la forma del cuerpo de ese cuadro ──
def garment(pp, frame, row, y0, y1, keep=lambda x, y: True, hem=True):
    """Pinta la parte del cuerpo entre las filas y0 e y1 (sin la cabeza)"""
    d = drop(frame)
    g = body_grid(frame, row)
    # filas del torso/brazos se mueven con el cuerpo al sentarse; las piernas no
    rows = {}
    for (x, y), ch in g.items():
        yy = y - d if y < 22 else y  # fila «de diseño»
        if y - d in HEAD_ROWS and y < 22:
            continue
        if not (y0 <= yy <= y1) or not keep(x, yy):
            continue
        rows.setdefault(y, []).append((x, ch))
    for y, pts in rows.items():
        inner = sorted(x for x, ch in pts if ch != "O")
        for x, ch in pts:
            if ch == "O":
                pp.put(x, y, OUT_INK)
                continue
            c = BA
            if inner and x == inner[0]:
                c = HI
            if inner and x == inner[-1]:
                c = SH
            pp.put(x, y, c)
    if hem and rows:
        last = max(rows)
        for x, ch in rows[last]:
            if ch != "O":
                pp.put(x, last, SH)


def hand_free(x, y):
    """Sin la mano de afuera (para mangas cortas o puños)"""
    return not (x <= 11 and y >= 21)


def top_tee(pp, row, frame):
    garment(pp, frame, row, 16, 21, keep=lambda x, y: not (x <= 11 and y >= 20))
    if row == 0:
        d = drop(frame)
        pp.put(15, 16 + d, SH)  # cuello


def top_hoodie(pp, row, frame):
    d = drop(frame)
    garment(pp, frame, row, 16, 21, keep=hand_free)
    if row == 0:
        pp.rect(14, 20 + d, 4, 1, SH)  # bolsillo
        pp.put(14, 17 + d, HI)  # cordones
        pp.put(16, 17 + d, HI)
    else:
        pp.rect(13, 16 + d, 6, 2, SH)  # capucha


def top_jacket(pp, row, frame):
    d = drop(frame)
    garment(pp, frame, row, 16, 21, keep=hand_free)
    if row == 0:
        pp.rect(15, 16 + d, 1, 6, OUT_INK)  # cierre
        pp.put(14, 16 + d, HI)
        pp.put(16, 16 + d, HI)


def top_stripes(pp, row, frame):
    d = drop(frame)
    garment(pp, frame, row, 16, 21, keep=lambda x, y: not (x <= 11 and y >= 20))
    for yy in (17, 19):
        for x in range(12, 21):
            if (x, yy + d) in pp.px and pp.px[(x, yy + d)] != OUT_INK:
                pp.put(x, yy + d, DP)


def top_suit(pp, row, frame):
    d = drop(frame)
    garment(pp, frame, row, 16, 21, keep=hand_free)
    if row == 0:
        pp.rect(14, 16 + d, 3, 1, HI)  # camisa
        pp.put(15, 17 + d, HI)
        pp.rect(15, 18 + d, 1, 3, OUT_INK)  # corbata


def bottom_pants(pp, row, frame):
    garment(pp, frame, row, 22, 25, hem=False)


def bottom_shorts(pp, row, frame):
    garment(pp, frame, row, 22, 23)


def bottom_skirt(pp, row, frame):
    d = drop(frame)
    y = 21 + d if frame == "sit" else 21
    for j in range(4):
        w = 9 + j // 2 * 2
        x0 = 12 - j // 2
        if frame == "sit" and j > 1:
            break
        pp.rect(x0, y + j, w, 1, SH if j == 3 else BA)


def shoes_sneakers(pp, row, frame):
    g = body_grid(frame, row)
    # la fila de abajo de cada pierna y la de arriba: tenis
    feet = [(x, y) for (x, y), ch in g.items() if y >= 22 and ch == "O" and (x, y + 1) not in g and (x, y - 1) in g and g[(x, y - 1)] != "O"]
    for (x, y) in feet:
        pp.put(x, y, SH)
        pp.put(x, y - 1, HI)
    # puntita hacia adelante (izquierda)
    for (x, y) in feet:
        if (x - 1, y) not in g and (x - 1, y) not in pp.px:
            pp.put(x - 1, y, SH)


def shoes_boots(pp, row, frame):
    g = body_grid(frame, row)
    bottoms = [(x, y) for (x, y), ch in g.items() if y >= 22 and (x, y + 1) not in g]
    for (x, y) in bottoms:
        for k in range(3):
            if (x, y - k) in g:
                pp.put(x, y - k, DP if k == 0 else BA)


# ── pelo (sobre la cabeza: x 10–22, y 5–15; la cara mira a la izquierda) ──
def cap_pts(row, d, top=4, back_to=12, front_to=9, fringe=True):
    pts = set()
    for y in range(top, 9):
        w0 = 10 if y > top else 12
        w1 = 22 if y > top else 20
        for x in range(w0, w1 + 1):
            pts.add((x, y + d))
    if row == 0:
        for y in range(9, back_to + 1):  # atrás de la cabeza (derecha)
            pts.update({(20, y + d), (21, y + d), (22, y + d)})
        for y in range(9, front_to + 1):  # patilla (izquierda)
            pts.add((10, y + d))
        if fringe:
            for x in range(11, 20, 2):  # flequillo en picos
                pts.add((x, 9 + d))
    else:
        for y in range(9, 15):
            for x in range(10, 23):
                pts.add((x, y + d))
    return pts


def hair_short(pp, row, frame):
    pp.blob(cap_pts(row, drop(frame)))


def hair_long(pp, row, frame):
    d = drop(frame)
    pts = cap_pts(row, d, back_to=19, front_to=13)
    if row == 1:
        for y in range(15, 20):
            for x in range(10, 23):
                pts.add((x, y + d))
    pp.blob(pts)


def hair_spiky(pp, row, frame):
    d = drop(frame)
    pts = cap_pts(row, d, top=5)
    for x0 in (11, 14, 17, 20):
        pts.update({(x0, 4 + d), (x0 + 1, 4 + d), (x0 + 1, 3 + d), (x0 + 1, 2 + d)})
    pp.blob(pts)


def hair_curly(pp, row, frame):
    d = drop(frame)
    pts = cap_pts(row, d, back_to=13, front_to=10, fringe=False)
    for cx, cy in ((10, 5), (13, 3), (17, 3), (21, 5), (23, 8), (9, 8), (23, 11)):
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                if abs(dx) + abs(dy) < 2:
                    pts.add((cx + dx, cy + dy + d))
    if row == 0:
        for x in (12, 15, 18):
            pts.update({(x, 9 + d), (x + 1, 9 + d)})
    pp.blob(pts)


def hair_bun(pp, row, frame):
    d = drop(frame)
    pts = cap_pts(row, d)
    for x in range(14, 19):
        for y in range(1, 4):
            if not ((x in (14, 18)) and y in (1, 3)):
                pts.add((x, y + d))
    pp.blob(pts)


def hair_mohawk(pp, row, frame):
    d = drop(frame)
    pts = set()
    for y in range(1, 8):
        for x in range(14, 18):
            pts.add((x, y + d))
    pp.blob(pts)


# ── gorros ──
def hat_cap(pp, row, frame):
    d = drop(frame)
    pp.shaded(10, 2 + d, 13, 6, round_=2)
    pp.rect(10, 7 + d, 13, 1, SH)
    if row == 0:
        pp.rect(5, 7 + d, 6, 1, DP)  # visera hacia adelante
        pp.rect(6, 8 + d, 4, 1, DP)
    else:
        pp.rect(6, 6 + d, 5, 1, DP)


def hat_beanie(pp, row, frame):
    d = drop(frame)
    pp.shaded(10, 2 + d, 13, 7, round_=3)
    pp.rect(10, 7 + d, 13, 2, HI)
    for x in range(11, 23, 2):
        pp.put(x, 8 + d, SH)
    pp.shaded(15, 0 + d, 3, 2, round_=0)


def hat_crown(pp, row, frame):
    d = drop(frame)
    for x, h in ((11, 3), (12, 2), (13, 2), (14, 3), (15, 4), (16, 5), (17, 4), (18, 3), (19, 2), (20, 2), (21, 3)):
        pp.rect(x, 5 + d - h, 1, h + 1, BA)
    pp.rect(11, 5 + d, 11, 2, SH)
    pp.put(16, 2 + d, (214, 69, 69, 255))


def hat_headphones(pp, row, frame):
    d = drop(frame)
    pp.rect(12, 3 + d, 9, 1, SH)
    pp.put(11, 4 + d, SH)
    pp.put(21, 4 + d, SH)
    pp.rect(10, 5 + d, 1, 4, SH)
    pp.rect(22, 5 + d, 1, 4, SH)
    pp.shaded(8, 8 + d, 3, 5, round_=1)
    pp.shaded(22, 8 + d, 3, 5, round_=1)


# ── accesorios ──
GOLD = "#f2c94c"


def acc_cat_ears(pp, row, frame):
    d = drop(frame)
    for x0 in (11, 18):
        pts = {(x0 + 1, 1), (x0, 2), (x0 + 1, 2), (x0 + 2, 2), (x0, 3), (x0 + 1, 3), (x0 + 2, 3), (x0 + 3, 3), (x0, 4), (x0 + 1, 4), (x0 + 2, 4), (x0 + 3, 4)}
        for (x, y) in pts:
            pp.put(x, y + d, BA)
        pp.put(x0 + 1, 3 + d, SH)
        pp.put(x0 + 1, 4 + d, SH)


def acc_bow(pp, row, frame):
    d = drop(frame)
    x0 = 18
    pp.rect(x0, 3 + d, 2, 4, BA)
    pp.rect(x0 + 4, 3 + d, 2, 4, BA)
    pp.rect(x0 + 2, 4 + d, 2, 2, SH)


def acc_halo(pp, row, frame):
    d = drop(frame)
    pp.rect(12, 0 + d, 9, 1, HI)
    pp.rect(12, 2 + d, 9, 1, BA)
    pp.put(11, 1 + d, BA)
    pp.put(21, 1 + d, BA)


def acc_flower(pp, row, frame):
    d = drop(frame)
    x0 = 10 if row == 0 else 19
    for dx, dy in ((1, 0), (0, 1), (2, 1), (1, 2)):
        pp.put(x0 + dx, 4 + d + dy, BA)
    pp.put(x0 + 1, 5 + d, (242, 201, 76, 255))


def acc_horns(pp, row, frame):
    d = drop(frame)
    for x0, k in ((12, -1), (19, 1)):
        pp.rect(x0, 3 + d, 2, 2, BA)
        pp.put(x0 + (1 if k > 0 else 0), 2 + d, HI)
        pp.put(x0 + (2 if k > 0 else -1), 1 + d, HI)


EAR = (23, 12)  # oreja de atrás (la que se ve)


def acc_hoops(pp, row, frame):
    d = drop(frame)
    x, y = EAR
    pp.thin(x, y + 1 + d, BA)
    pp.thin(x - 1, y + 2 + d, BA)
    pp.thin(x + 1, y + 2 + d, BA)
    pp.thin(x, y + 3 + d, SH)


def acc_star_earrings(pp, row, frame):
    d = drop(frame)
    x, y = EAR
    pp.thin(x, y + 1 + d, SH)
    for dx, dy in ((0, 0), (-1, 1), (0, 1), (1, 1), (0, 2)):
        pp.thin(x + dx, y + 2 + d + dy, HI if (dx, dy) == (0, 1) else BA)


def acc_scarf(pp, row, frame):
    d = drop(frame)
    pp.shaded(12, 15 + d, 9, 2)
    if row == 0:
        pp.shaded(13, 17 + d, 2, 3)
    else:
        pp.shaded(18, 17 + d, 2, 3)


def acc_chain(pp, row, frame):
    d = drop(frame)
    if row == 0:
        for x, y in ((13, 16), (14, 17), (15, 17), (16, 17), (17, 16)):
            pp.thin(x, y + d, BA)
        pp.thin(15, 18 + d, HI)
    else:
        pp.rect(13, 16 + d, 5, 1, BA)


def acc_bowtie(pp, row, frame):
    if row != 0:
        return
    d = drop(frame)
    pp.rect(13, 16 + d, 2, 2, BA)
    pp.rect(16, 16 + d, 2, 2, BA)
    pp.put(15, 16 + d, SH)


WRIST_OUT = (11, 20)  # muñeca de afuera (la mano que sostiene cosas)
WRIST_IN = (19, 20)


def acc_watch(pp, row, frame):
    d = drop(frame)
    x, y = WRIST_OUT
    pp.thin(x, y + d, SH)
    pp.thin(x - 1, y + d, HI)


def acc_bracelets(pp, row, frame):
    d = drop(frame)
    for (x, y) in (WRIST_OUT, WRIST_IN):
        pp.thin(x, y + d, BA)
        pp.thin(x - 1 if (x, y) == WRIST_OUT else x + 1, y + d, BA)


def hand_pos(frame):
    """La mano de afuera: ahí se sostienen las cosas"""
    return 10, 21 + drop(frame)


def acc_mic(pp, row, frame):
    x, y = hand_pos(frame)
    pp.rect(x - 1, y - 4, 1, 4, DP)
    pp.rect(x - 2, y - 7, 3, 3, SH)
    pp.put(x - 2, y - 7, HI)


def acc_balloon(pp, row, frame):
    x, y = hand_pos(frame)
    for yy in range(7, y):
        pp.thin(x - 1 - (1 if yy < 12 else 0), yy, (90, 90, 90, 255))
    pp.shaded(x - 5, 1, 5, 6, round_=2)
    pp.put(x - 4, 2, HI)


def acc_sword(pp, row, frame):
    x, y = hand_pos(frame)
    pp.rect(x - 1, y, 1, 2, SH)  # mango
    pp.rect(x - 2, y - 1, 3, 1, DP)  # guarda
    for k in range(1, 9):
        pp.rect(x - 2 - k // 2, y - 1 - k, 2, 1, HI if k == 8 else BA)


def acc_coffee(pp, row, frame):
    x, y = hand_pos(frame)
    pp.rect(x - 3, y - 2, 3, 3, (240, 240, 240, 255))
    pp.rect(x - 3, y - 2, 3, 1, (120, 72, 40, 255))
    pp.put(x - 4, y - 1, (240, 240, 240, 255))


def acc_wand(pp, row, frame):
    x, y = hand_pos(frame)
    for k in range(0, 6):
        pp.put(x - 1 - k // 2, y - k, (60, 40, 30, 255))
    sx, sy = x - 4, y - 8
    gold = (242, 201, 76, 255)
    for dx, dy in ((0, -1), (-1, 0), (0, 0), (1, 0), (0, 1)):
        pp.put(sx + dx, sy + dy, gold)
    pp.thin(sx - 2, sy - 2, (255, 255, 255, 255))


# ════════════════════ ropa nueva (algunas con segundo color) ════════════════════
# Las de dos colores traen otra hoja «<id>_2» con la parte del segundo color (en
# grises): la página la pinta del segundo color que elija el jugador y la pone
# encima de la primera.


def only(pp, pred):
    """Deja solo los pixeles (que no son contorno) donde pred(x, y) es cierto"""
    for k in list(pp.px):
        if pp.px[k] == OUT_INK or not pred(*k):
            del pp.px[k]


def layer_of(base_fn, pred):
    """Pintor del segundo color: lo de base_fn que cumple pred (sin contorno)"""

    def paint(pp, row, frame):
        base_fn(pp, row, frame)
        d = drop(frame)
        only(pp, lambda x, y: pred(x, y - (d if y < 22 else 0), row))

    return paint


# ── sudadera abierta con playera ──
def top_hoodie_open(pp, row, frame):
    d = drop(frame)
    garment(pp, frame, row, 16, 21, keep=hand_free)
    if row == 0:
        for y in range(16, 22):
            for x in (14, 15, 16):
                pp.px.pop((x, y + d), None)
            for x in (13, 17):
                if (x, y + d) in pp.px:
                    pp.put(x, y + d, SH)
        pp.put(13, 17 + d, HI)  # cordones
        pp.put(17, 17 + d, HI)
    else:
        pp.rect(13, 16 + d, 6, 2, SH)  # capucha


def top_hoodie_open_2(pp, row, frame):
    if row != 0:
        return
    d = drop(frame)
    for y in range(16, 22):
        for x in (14, 15, 16):
            pp.put(x, y + d, HI if x == 14 else BA)
    pp.put(15, 16 + d, SH)  # cuello
    pp.rect(14, 21 + d, 3, 1, SH)


# ── jersey: mangas y cuello del segundo color ──
def top_jersey(pp, row, frame):
    d = drop(frame)
    garment(pp, frame, row, 16, 21, keep=lambda x, y: not (x <= 11 and y >= 20))
    if row == 0:
        # número en el pecho
        for x, y in ((14, 18), (15, 18), (16, 18), (16, 19), (15, 20)):
            pp.put(x, y + d, HI)
    else:
        for x, y in ((15, 17), (16, 17), (17, 17), (17, 18), (16, 19)):
            pp.put(x, y + d, HI)


top_jersey_2 = layer_of(top_jersey, lambda x, y, row: (x <= 12 or x >= 19 or y == 16) and y <= 21)


# ── camisa de cuadros ──
def top_flannel(pp, row, frame):
    garment(pp, frame, row, 16, 21, keep=hand_free)


def top_flannel_2(pp, row, frame):
    top_flannel(pp, row, frame)
    d = drop(frame)
    for k in list(pp.px):
        x, y = k
        yy = y - d
        if pp.px[k] == OUT_INK or not ((x % 3 == 1) or (yy % 3 == 0)):
            del pp.px[k]
        else:
            pp.px[k] = SH if (x % 3 == 1 and yy % 3 == 0) else BA


# ── suéter con franja ──
def top_sweater(pp, row, frame):
    garment(pp, frame, row, 16, 21, keep=hand_free)


top_sweater_2 = layer_of(top_sweater, lambda x, y, row: y in (18, 19))


# ── chamarra universitaria: mangas del segundo color ──
def top_varsity(pp, row, frame):
    d = drop(frame)
    garment(pp, frame, row, 16, 21, keep=hand_free)
    if row == 0:
        for y in range(17, 21):
            pp.put(14 if y % 2 else 16, y + d, HI)  # botones
        pp.rect(13, 16 + d, 5, 1, HI)  # cuello


top_varsity_2 = layer_of(top_varsity, lambda x, y, row: x <= 12 or x >= 19)


# ── camiseta sin mangas ──
def top_tank(pp, row, frame):
    garment(pp, frame, row, 16, 21, keep=lambda x, y: 13 <= x <= 18 or (y == 16 and 12 <= x <= 19))


# ── pants deportivo con franja ──
def bottom_track(pp, row, frame):
    garment(pp, frame, row, 22, 25, hem=False)


def bottom_track_2(pp, row, frame):
    g = body_grid(frame, row)
    for (x, y), ch in g.items():
        if 22 <= y <= 25 and ch != "O" and g.get((x - 1, y)) == "O":
            pp.put(x, y, BA)


# ── jeans rotos ──
def bottom_ripped(pp, row, frame):
    garment(pp, frame, row, 22, 25, hem=False)
    for k in ((14, 23), (18, 24), (13, 25)):
        if k in pp.px and pp.px[k] != OUT_INK:
            del pp.px[k]


# ── tenis de bota con suela de otro color ──
def shoes_hightops(pp, row, frame):
    g = body_grid(frame, row)
    bottoms = [(x, y) for (x, y), ch in g.items() if y >= 22 and (x, y + 1) not in g]
    for (x, y) in bottoms:
        for k in range(3):
            if (x, y - k) in g:
                pp.put(x, y - k, HI if k == 2 else BA)
    for (x, y) in bottoms:
        if (x - 1, y) not in g and (x - 1, y) not in pp.px:
            pp.put(x - 1, y, BA)


def shoes_hightops_2(pp, row, frame):
    g = body_grid(frame, row)
    bottoms = [(x, y) for (x, y), ch in g.items() if y >= 22 and (x, y + 1) not in g]
    for (x, y) in bottoms:
        pp.put(x, y, SH)
        if (x - 1, y) not in g:
            pp.put(x - 1, y, SH)


def shoes_sandals(pp, row, frame):
    g = body_grid(frame, row)
    bottoms = [(x, y) for (x, y), ch in g.items() if y >= 22 and (x, y + 1) not in g]
    for (x, y) in bottoms:
        pp.put(x, y, SH)
    # una tira en cada pie
    feet = {}
    for (x, y) in bottoms:
        feet.setdefault(y, []).append(x)
    for y, xs in feet.items():
        xs.sort()
        groups = [[xs[0]]]
        for x in xs[1:]:
            if x == groups[-1][-1] + 1:
                groups[-1].append(x)
            else:
                groups.append([x])
        for grp in groups:
            pp.put(grp[len(grp) // 2], y - 1, BA)


# ── gorra de dos colores (visera aparte) ──
def hat_snapback(pp, row, frame):
    d = drop(frame)
    pp.shaded(10, 2 + d, 13, 6, round_=2)
    pp.rect(10, 7 + d, 13, 1, SH)
    pp.put(16, 1 + d, BA)  # botón


def hat_snapback_2(pp, row, frame):
    d = drop(frame)
    if row == 0:
        pp.rect(4, 7 + d, 7, 1, BA)
        pp.rect(5, 8 + d, 5, 1, SH)
    else:
        pp.rect(5, 6 + d, 6, 1, BA)
    pp.rect(12, 6 + d, 9, 1, HI)  # franja


# ── gorro de pescador ──
def hat_bucket(pp, row, frame):
    d = drop(frame)
    pp.shaded(11, 2 + d, 11, 5, round_=2)
    pp.rect(8, 7 + d, 17, 1, BA)
    pp.rect(9, 8 + d, 15, 1, SH)


# ── sombrero pirata (colores propios) ──
def hat_pirate(pp, row, frame):
    d = drop(frame)
    black = (46, 42, 52, 255)
    dark = (30, 28, 36, 255)
    gold = (242, 201, 76, 255)
    white = (245, 242, 235, 255)
    for x in range(7, 26):
        h = 2 + (3 if 10 <= x <= 22 else 0) + (1 if 13 <= x <= 19 else 0)
        for j in range(h):
            pp.put(x, 7 + d - j, black if j else dark)
    pp.put(6, 6 + d, black)
    pp.put(26, 6 + d, black)
    for x in range(7, 26):
        pp.put(x, 7 + d, gold)
    if row == 0:
        for x, y in ((15, 3), (16, 3), (17, 3), (15, 4), (17, 4), (16, 5)):
            pp.put(x, y + d, white)


# ── lentes de sol (armazón + micas del segundo color) ──
def acc_sunglasses(pp, row, frame):
    if row != 0:
        return
    d = drop(frame)
    for x0 in (11, 16):
        pp.rect(x0, 10 + d, 4, 1, SH)
        pp.put(x0, 11 + d, SH)
        pp.put(x0 + 3, 11 + d, SH)
    pp.rect(15, 10 + d, 1, 1, SH)
    pp.rect(20, 10 + d, 2, 1, SH)


def acc_sunglasses_2(pp, row, frame):
    if row != 0:
        return
    d = drop(frame)
    for x0 in (12, 17):
        pp.rect(x0, 11 + d, 2, 2, BA)
        pp.put(x0, 11 + d, HI)


# ── bufanda de rayas ──
def acc_scarf_stripes(pp, row, frame):
    acc_scarf(pp, row, frame)


acc_scarf_stripes_2 = layer_of(acc_scarf_stripes, lambda x, y, row: x % 2 == 0)


# ── caña de pescar (en la mano, colores propios) ──
def acc_fishing_rod(pp, row, frame):
    x, y = hand_pos(frame)
    wood = (122, 82, 54, 255)
    for k in range(0, 14):
        pp.put(x - 1 - k // 2, y + 1 - k, wood)
    pp.rect(x - 2, y - 1, 2, 2, (120, 120, 128, 255))  # carrete
    tip = (x - 1 - 13 // 2, y + 1 - 13)
    for k in range(1, 9):
        pp.thin(tip[0] - 1 - k // 3, tip[1] + k, (235, 235, 235, 255))  # sedal
    pp.put(tip[0] - 4, tip[1] + 9, (214, 69, 69, 255))  # corcho


# ── pelo: cola de caballo y largo de dos colores ──
def hair_ponytail(pp, row, frame):
    d = drop(frame)
    pts = cap_pts(row, d)
    if row == 0:
        for y in range(7, 15):
            for x in (23, 24):
                pts.add((x + (1 if y > 11 else 0), y + d))
        pts.update({(22, 7 + d), (23, 6 + d)})
    else:
        for y in range(9, 18):
            for x in (15, 16, 17):
                pts.add((x, y + d))
    pp.blob(pts)


def hair_twotone(pp, row, frame):
    hair_long(pp, row, frame)


hair_twotone_2 = layer_of(hair_twotone, lambda x, y, row: y >= (14 if row == 0 else 16) or (row == 0 and y == 9))


# ════════════════════ cuerpo nuevo (dibujado a mano en el Estudio) ════════════════════
# El cuerpo, la cabeza y la cara vienen de tools/avatar-base/*.png (128×64, ya
# mirando a la derecha). La ropa de torso, piernas y zapatos se calca de esa
# silueta: cada pixel del cuerpo lleva la parte a la que pertenece.
#   T torso · A brazo · H mano · L pierna · F pie (la última fila de la pierna) · O contorno
# Las filas están en coordenadas finales (x = 6 + columna), igual que el png.
BASE_DIR = os.path.join(os.path.dirname(__file__), "avatar-base")
GINK = (0, 0, 0, 255)  # contorno de la ropa: negro, como el del cuerpo nuevo

BASE_PARTS = {
    ("stand", 0): (16, [
        ".......OTTTTTO........",
        "......OTTTTTTOO.......",
        ".....OTTTTTTTTOO......",
        "....OAAAOTTTTTOAO.....",
        "....OHHOTTTTTTOHO.....",
        ".....OOTTTTTTTOO......",
        "......OLLLOOLLO.......",
        "......OLLLOLLLO.......",
        "......OLLLOLLLO.......",
        "......OFFFOFFFO.......",
        ".......OOO.OOO........",
    ]),
    ("walk1", 0): (16, [
        ".......OTTTTTO........",
        ".......OTTTTTO........",
        "......OTTTTTTOO.......",
        "......OAAOTTTTOO......",
        ".....OAAOTTTTTOO......",
        ".....OHHOTTTTTOO......",
        "......OOLLOOLLO.......",
        ".....OLLLLOLLLO.......",
        ".....OFFFOOLLLO.......",
        "......OOO.OFFFO.......",
        "...........OOO........",
    ]),
    ("walk2", 0): (16, [
        ".....OOOTTTTTOOO......",
        ".....OTTTTTTTOOO......",
        "....OTTTTTTTTTOAO.....",
        "...OAAAOTTTTTTOAAO....",
        "...OHHOTTTTTTTOHHO....",
        "....OOOTTTTTTTOOO.....",
        "......OLLLOOLLO.......",
        "......OLLLOLLFO.......",
        "......OLLLOFFO........",
        "......OFFFOOO.........",
        ".......OOO............",
    ]),
    ("sit", 0): (18, [
        "......OTTTTTO.........",
        ".....OTTTTTTOO........",
        "....OTTTTTTTTOO.......",
        "...OAAAOTTTTTOHO......",
        "...OHHOTTOOTOOOO......",
        "....OOLLLLLOLLLO......",
        ".....OLLLLLOLLLO......",
        ".....OLLLLLOFFFO......",
        "......OOOOOOOOO.......",
    ]),
    ("stand", 1): (16, [
        ".......OTTTTTO........",
        "......OTTTTTTOO.......",
        "......OAAOTTTTOO......",
        ".....OAAAOTTTTOO......",
        ".....OHHOTTTTTOO......",
        "......OOTTTTTTO.......",
        "......OLLLOOLLO.......",
        "......OLLLOLLLO.......",
        "......OLLLOLLLO.......",
        "......OFFFOFFFO.......",
        ".......OOO.OOO........",
    ]),
    ("walk1", 1): (16, [
        ".......OOOOOOO........",
        ".......OTTTTTOO.......",
        "......OTTTTTTOO.......",
        ".....OTTTTTTTTOO......",
        "....OAAAOTTTTTOAO.....",
        "....OHHOOOOTTTOHO.....",
        ".....OOOLLLOLLOO......",
        "......OFLLLOLLO.......",
        ".......OFFFOLLO.......",
        "........OOOFFFO.......",
        "...........OOO........",
    ]),
    ("walk2", 1): (16, [
        "......OOTTTTTO........",
        "......OTTTTTTO........",
        "......OOTTOTTOO.......",
        "......OOTTOTTTO.......",
        "......OLOTTOTTO.......",
        "......OLOTTOOOO.......",
        "......OLLOOOLLLO......",
        "......OLLLOOLLLO......",
        "......OLLLOOFFFO......",
        "......OFFFO.OOO.......",
        ".......OOO............",
    ]),
    ("sit", 1): (18, [
        ".......OTTTTTO........",
        "......OTTTTTTOO.......",
        "......OAAOTTTTO.......",
        ".....OAAAOTTTTOO......",
        ".....OHHOTTTTTOO......",
        "....OLOOTTTTTTOO......",
        "....OLLLLLLLLLO.......",
        "....OLLLLLLOFFO.......",
        ".....OOOOOOOOO........",
    ]),
}


def _load_base_parts():
    """Pasa los mapas a coordenadas «de diseño» (antes de voltear: x = 32 - x)
    y revisa que calcen pixel por pixel con body.png"""
    body = Image.open(os.path.join(BASE_DIR, "body.png")).convert("RGBA").load()
    out = {}
    for c, frame in enumerate(FRAMES):
        for row in (0, 1):
            y0, lines = BASE_PARTS[(frame, row)]
            g = {}
            for j, line in enumerate(lines):
                for i, ch in enumerate(line):
                    if ch != ".":
                        g[(6 + i, y0 + j)] = ch
            # comprobar contra el png
            for y in range(CH):
                for x in range(CW):
                    p = body[c * CW + x, row * CH + y]
                    want = None if p[3] == 0 else ("O" if p[0] < 60 else "W")
                    have = g.get((x, y))
                    have = None if have is None else ("O" if have == "O" else "W")
                    if want != have:
                        raise SystemExit(f"mapa de partes no calza: {frame} fila {row} en ({x},{y}) png={want} mapa={have}")
            out[(frame, row)] = {(CW - x, y): ch for (x, y), ch in g.items()}
    return out


PARTS = _load_base_parts()


def body_grid(frame, row):
    return PARTS[(frame, row)]


def torso_box(frame, row):
    """(primera fila, última fila, centro x) del torso, en coordenadas de diseño"""
    g = PARTS[(frame, row)]
    ts = [(x, y) for (x, y), ch in g.items() if ch == "T"]
    y0 = min(y for _, y in ts)
    y1 = max(y for _, y in ts)
    ys = sorted({y for _, y in ts})
    mid = ys[len(ys) // 2 + 1] if len(ys) > 2 else ys[-1]
    xs = [x for x, y in ts if y == mid]
    return y0, y1, (min(xs) + max(xs)) // 2


REF = torso_box("stand", 0)  # el torso parado de frente: ahí se dibujaron los detalles


def at(frame, row, x, y, anchor="top"):
    """Mueve un punto del torso parado de frente al mismo lugar de otro cuadro"""
    y0, y1, cx = torso_box(frame, row)
    dy = (y0 - REF[0]) if anchor == "top" else (y1 - REF[1])
    return x + cx - REF[2], y + dy


def legs_of(g):
    """Cada pierna como lista de pixeles (componentes de L/F)"""
    pts = {k for k, ch in g.items() if ch in "LF"}
    seen, out = set(), []
    for p in sorted(pts):
        if p in seen:
            continue
        comp, st = [], [p]
        seen.add(p)
        while st:
            x, y = st.pop()
            comp.append((x, y))
            for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if q in pts and q not in seen:
                    seen.add(q)
                    st.append(q)
        out.append(sorted(comp, key=lambda t: (t[1], t[0])))
    return sorted(out, key=lambda c: min(x for x, _ in c))


def dress(pp, g, cover, hem=True, ink=True):
    """Pinta los pixeles «cover» del cuerpo con sombreado y su contorno"""
    part = lambda k: "A" if g.get(k) in ("A", "H") else ("L" if g.get(k) in ("L", "F") else g.get(k))
    for (x, y) in cover:
        c = BA
        same = lambda q: q in cover and part(q) == part((x, y))
        if not same((x - 1, y)):
            c = HI
        if not same((x + 1, y)):
            c = SH
        if hem and not same((x, y + 1)) and g.get((x, y + 1)) not in (None, "O"):
            c = SH  # la orilla de abajo (si sigue el cuerpo debajo)
        pp.put(x, y, c)
    if ink:
        for (x, y), ch in g.items():
            if ch != "O" or (x, y) in pp.px:
                continue
            if any(q in cover for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1))):
                pp.put(x, y, GINK)


def top_cover(frame, row, sleeve="long"):
    """sleeve: long (todo menos la mano) · short (sin la fila de abajo del brazo) · none"""
    g = body_grid(frame, row)
    cover = {k for k, ch in g.items() if ch == "T"}
    arms = {k for k, ch in g.items() if ch in "AH"}
    if sleeve == "long":
        cover |= {k for k in arms if g[k] == "A"}
        # puño: la mano se queda con el pixel de afuera de cada fila de mano
        _, _, cx = torso_box(frame, row)
        hands = [k for k in arms if g[k] == "H"]
        for y in {y for _, y in hands}:
            for side in (-1, 1):
                xs = [x for x, yy in hands if yy == y and (x - cx) * side > 0]
                if len(xs) > 1:
                    far = max(xs, key=lambda x: abs(x - cx))
                    cover |= {(x, y) for x in xs if x != far}
    elif sleeve == "short":
        # solo la fila de arriba de cada brazo (la manga corta)
        cover |= {k for k in arms if g[k] == "A" and g.get((k[0], k[1] - 1)) != "A"}
    return g, cover


def garment_top(pp, frame, row, sleeve="long"):
    g, cover = top_cover(frame, row, sleeve)
    dress(pp, g, cover)
    return g, cover


def garment_legs(pp, frame, row, rows=None, hem=False):
    """Pantalón: las piernas hasta el tobillo (el pie es del zapato) o solo sus
    primeras «rows» filas"""
    g = body_grid(frame, row)
    cover = set()
    for leg in legs_of(g):
        top = min(y for _, y in leg)
        cover |= {(x, y) for x, y in leg if (rows is None and g[(x, y)] != "F") or (rows is not None and y < top + rows)}
    dress(pp, g, cover, hem=hem)
    return g, cover


def cloth(pp, k):
    return k in pp.px and pp.px[k] != GINK


def put_on(pp, k, c):
    """Pinta solo encima de la ropa ya puesta (no se sale de la silueta)"""
    if cloth(pp, k):
        pp.put(k[0], k[1], c)


# ── playeras, sudaderas y chamarras ──
def top_tee(pp, row, frame):
    garment_top(pp, frame, row, "short")
    if row == 0:
        put_on(pp, at(frame, row, 15, 16), SH)  # cuello


def top_hoodie(pp, row, frame):
    garment_top(pp, frame, row)
    if row == 0:
        for x in range(14, 18):
            put_on(pp, at(frame, row, x, 20, "bot"), SH)  # bolsillo
        put_on(pp, at(frame, row, 14, 17), HI)  # cordones
        put_on(pp, at(frame, row, 16, 17), HI)
    else:
        for x in range(13, 19):
            for y in (16, 17):
                put_on(pp, at(frame, row, x, y), SH)  # capucha


def top_jacket(pp, row, frame):
    g, cover = garment_top(pp, frame, row)
    if row == 0:
        y0, y1, _ = torso_box(frame, row)
        zx, _ = at(frame, row, 15, 16)
        for y in range(y0, y1 + 1):
            put_on(pp, (zx, y), GINK)  # cierre
        put_on(pp, at(frame, row, 14, 16), HI)
        put_on(pp, at(frame, row, 16, 16), HI)


def top_stripes(pp, row, frame):
    garment_top(pp, frame, row, "short")
    y0, _, _ = torso_box(frame, row)
    for yy in (y0 + 1, y0 + 3):
        for x in range(0, CW):
            put_on(pp, (x, yy), DP)


def top_suit(pp, row, frame):
    garment_top(pp, frame, row)
    if row == 0:
        for x in (14, 15, 16):
            put_on(pp, at(frame, row, x, 16), HI)  # camisa
        put_on(pp, at(frame, row, 15, 17), HI)
        for y in (18, 19, 20):
            put_on(pp, at(frame, row, 15, y), GINK)  # corbata


def top_hoodie_open(pp, row, frame):
    garment_top(pp, frame, row)
    if row == 0:
        y0, y1, _ = torso_box(frame, row)
        g = body_grid(frame, row)
        for y in range(y0, y1 + 1):
            for x0 in (14, 15, 16):
                x, _ = at(frame, row, x0, 16)
                if g.get((x, y)) == "T":
                    pp.px.pop((x, y), None)
            for x0 in (13, 17):
                put_on(pp, (at(frame, row, x0, 16)[0], y), SH)
        put_on(pp, at(frame, row, 13, 17), HI)  # cordones
        put_on(pp, at(frame, row, 17, 17), HI)
    else:
        for x in range(13, 19):
            for y in (16, 17):
                put_on(pp, at(frame, row, x, y), SH)  # capucha


def top_hoodie_open_2(pp, row, frame):
    if row != 0:
        return
    g = body_grid(frame, row)
    y0, y1, _ = torso_box(frame, row)
    for y in range(y0, y1 + 1):
        for x0 in (14, 15, 16):
            x, _ = at(frame, row, x0, 16)
            if g.get((x, y)) == "T":
                c = HI if x0 == 14 else BA
                if y == y0 and x0 == 15:
                    c = SH  # cuello
                if y == y1:
                    c = SH
                pp.put(x, y, c)


def top_jersey(pp, row, frame):
    garment_top(pp, frame, row, "short")
    if row == 0:
        pts = ((14, 18), (15, 18), (16, 18), (16, 19), (15, 20))
    else:
        pts = ((15, 17), (16, 17), (17, 17), (17, 18), (16, 19))
    for x, y in pts:
        put_on(pp, at(frame, row, x, y), HI)  # número


def top_jersey_2(pp, row, frame):
    g, cover = top_cover(frame, row, "short")
    y0, _, _ = torso_box(frame, row)
    top_jersey(pp, row, frame)
    for k in list(pp.px):
        keep = cloth(pp, k) and (g.get(k) in ("A", "H") or k[1] == y0)
        if not keep:
            del pp.px[k]


def top_flannel(pp, row, frame):
    garment_top(pp, frame, row)


def top_flannel_2(pp, row, frame):
    top_flannel(pp, row, frame)
    y0, _, _ = torso_box(frame, row)
    for k in list(pp.px):
        x, y = k
        yy = y - y0 + 16
        if not cloth(pp, k) or not ((x % 3 == 1) or (yy % 3 == 0)):
            del pp.px[k]
        else:
            pp.px[k] = SH if (x % 3 == 1 and yy % 3 == 0) else BA


def top_sweater(pp, row, frame):
    garment_top(pp, frame, row)


def top_sweater_2(pp, row, frame):
    top_sweater(pp, row, frame)
    y0, _, _ = torso_box(frame, row)
    for k in list(pp.px):
        if not cloth(pp, k) or k[1] not in (y0 + 2, y0 + 3):
            del pp.px[k]


def top_varsity(pp, row, frame):
    garment_top(pp, frame, row)
    if row == 0:
        for y in range(17, 21):
            put_on(pp, at(frame, row, 14 if y % 2 else 16, y), HI)  # botones
        for x in range(13, 18):
            put_on(pp, at(frame, row, x, 16), HI)  # cuello


def top_varsity_2(pp, row, frame):
    g = body_grid(frame, row)
    top_varsity(pp, row, frame)
    for k in list(pp.px):
        if not cloth(pp, k) or g.get(k) not in ("A", "H"):
            del pp.px[k]


def top_tank(pp, row, frame):
    g = body_grid(frame, row)
    y0, _, cx = torso_box(frame, row)
    cover = {k for k, ch in g.items() if ch == "T" and (cx - 2 <= k[0] <= cx + 3 or k[1] == y0)}
    dress(pp, g, cover)


# ── pantalones ──
def bottom_pants(pp, row, frame):
    garment_legs(pp, frame, row)


def bottom_shorts(pp, row, frame):
    garment_legs(pp, frame, row, rows=2, hem=True)
    # la orilla de abajo de cada pierna del short
    g = body_grid(frame, row)
    for leg in legs_of(g):
        top = min(y for _, y in leg)
        for x, y in leg:
            if y == top + 1:
                put_on(pp, (x, y), SH)


def bottom_skirt(pp, row, frame):
    g = body_grid(frame, row)
    legs = legs_of(g)
    if not legs:
        return
    top = min(y for leg in legs for _, y in leg)
    n = 2 if frame == "sit" else 3
    cover = set()
    for y in range(top, top + n):
        xs = [x for leg in legs for x, yy in leg if yy == y]
        if not xs:
            continue
        lo, hi = min(xs), max(xs)
        flare = 1 if y == top + n - 1 else 0
        for x in range(lo - flare, hi + flare + 1):
            cover.add((x, y))
    for (x, y) in cover:
        c = SH if y == top + n - 1 else BA
        if (x - 1, y) not in cover:
            c = HI if y < top + n - 1 else c
        if (x + 1, y) not in cover:
            c = SH
        pp.put(x, y, c)
    for (x, y) in list(cover):
        for q in ((x + 1, y), (x - 1, y), (x, y + 1)):
            if q not in cover and q not in pp.px:
                pp.put(q[0], q[1], GINK)


def bottom_track(pp, row, frame):
    garment_legs(pp, frame, row)


def bottom_track_2(pp, row, frame):
    g = body_grid(frame, row)
    for (x, y), ch in g.items():
        if ch == "L" and g.get((x - 1, y)) == "O":
            pp.put(x, y, BA)


def bottom_ripped(pp, row, frame):
    garment_legs(pp, frame, row)
    legs = legs_of(body_grid(frame, row))
    holes = []
    if legs:
        a = legs[0]
        top = min(y for _, y in a)
        r1 = sorted(x for x, y in a if y == top + 1)
        if r1:
            holes.append((r1[len(r1) // 2], top + 1))
        r3 = sorted(x for x, y in a if y == top + 3)
        if r3:
            holes.append((r3[0], top + 3))
    if len(legs) > 1:
        b = legs[-1]
        top = min(y for _, y in b)
        r2 = sorted(x for x, y in b if y == top + 2)
        if r2:
            holes.append((r2[len(r2) // 2], top + 2))
    for k in holes:
        if cloth(pp, k):
            del pp.px[k]


# ── zapatos: la fila del pie (F) y la suela (el contorno de abajo) ──
def feet(frame, row):
    g = body_grid(frame, row)
    fs = sorted(k for k, ch in g.items() if ch == "F")
    soles = [(x, y + 1) for x, y in fs if g.get((x, y + 1)) == "O"]
    return g, fs, soles


def toe(g, pp, soles, row):
    """Puntita hacia adelante (a la izquierda en diseño), solo de frente"""
    if row != 0:
        return []
    out = []
    for (x, y) in soles:
        if (x - 1, y) not in g and (x - 1, y) not in pp.px:
            out.append((x - 1, y))
    return out


def shoes_sneakers(pp, row, frame):
    g, fs, soles = feet(frame, row)
    for (x, y) in fs:
        pp.put(x, y, HI)
    for (x, y) in soles:
        pp.put(x, y, SH)
    for (x, y) in toe(g, pp, soles, row):
        pp.put(x, y, SH)


def shoes_boots(pp, row, frame):
    g, fs, soles = feet(frame, row)
    for (x, y) in soles:
        pp.put(x, y, DP)
    for (x, y) in fs:
        pp.put(x, y, BA)
        if g.get((x, y - 1)) in ("L", "F"):
            pp.put(x, y - 1, BA)


def shoes_hightops(pp, row, frame):
    g, fs, soles = feet(frame, row)
    for (x, y) in soles:
        pp.put(x, y, BA)
    for (x, y) in fs:
        pp.put(x, y, BA)
        if g.get((x, y - 1)) in ("L", "F"):
            pp.put(x, y - 1, HI)
    for (x, y) in toe(g, pp, soles, row):
        pp.put(x, y, BA)


def shoes_hightops_2(pp, row, frame):
    g, fs, soles = feet(frame, row)
    for (x, y) in soles:
        pp.put(x, y, SH)
    for (x, y) in toe(g, pp, soles, row):
        pp.put(x, y, SH)


def shoes_sandals(pp, row, frame):
    g, fs, soles = feet(frame, row)
    for (x, y) in soles:
        pp.put(x, y, SH)
    # una tira en cada pie
    rows = {}
    for (x, y) in fs:
        rows.setdefault(y, []).append(x)
    for y, xs in rows.items():
        xs.sort()
        groups = [[xs[0]]]
        for x in xs[1:]:
            if x == groups[-1][-1] + 1:
                groups[-1].append(x)
            else:
                groups.append([x])
        for grp in groups:
            pp.put(grp[len(grp) // 2], y, BA)


# ── cuello, muñecas y manos: siguen al cuerpo nuevo ──
def neck(frame, row):
    """Cuánto sube o baja el cuello respecto al cuerpo parado"""
    return torso_box(frame, row)[0] - REF[0]


def acc_scarf(pp, row, frame):
    d = neck(frame, row)
    pp.shaded(12, 15 + d, 9, 2)
    if row == 0:
        pp.shaded(13, 17 + d, 2, 3)
    else:
        pp.shaded(18, 17 + d, 2, 3)


def acc_chain(pp, row, frame):
    d = neck(frame, row)
    if row == 0:
        for x, y in ((13, 16), (14, 17), (15, 17), (16, 17), (17, 16)):
            pp.thin(x, y + d, BA)
        pp.thin(15, 18 + d, HI)
    else:
        pp.rect(13, 16 + d, 5, 1, BA)


def acc_bowtie(pp, row, frame):
    if row != 0:
        return
    d = neck(frame, row)
    pp.rect(13, 16 + d, 2, 2, BA)
    pp.rect(16, 16 + d, 2, 2, BA)
    pp.put(15, 16 + d, SH)


def wrists(frame, row):
    """{'out': (x, y), 'in': (x, y)}: la primera fila de cada mano (afuera = la
    que sostiene cosas, a la izquierda en diseño)"""
    g = body_grid(frame, row)
    _, _, cx = torso_box(frame, row)
    hs = [k for k, ch in g.items() if ch == "H"]
    out = {}
    for name, side in (("out", -1), ("in", 1)):
        mine = [k for k in hs if (k[0] - cx) * side > 0]
        if mine:
            y = min(y for _, y in mine)
            xs = [x for x, yy in mine if yy == y]
            out[name] = (max(xs) if side < 0 else min(xs), y)
    return out


def acc_watch(pp, row, frame):
    w = wrists(frame, row).get("out")
    if w:
        pp.thin(w[0], w[1], SH)
        pp.thin(w[0] - 1, w[1], HI)


def acc_bracelets(pp, row, frame):
    for name, (x, y) in wrists(frame, row).items():
        pp.thin(x, y, BA)
        pp.thin(x - 1 if name == "out" else x + 1, y, BA)


def hand_pos(frame):
    """La mano de afuera (de frente): ahí se sostienen las cosas"""
    g = body_grid(frame, 0)
    _, _, cx = torso_box(frame, 0)
    hs = [k for k, ch in g.items() if ch == "H" and k[0] < cx]
    if not hs:
        # mano escondida detrás del cuerpo: junto a la orilla del torso
        y0, y1, _ = torso_box(frame, 0)
        y = y1 - 1
        x = min(x for (x, yy), ch in g.items() if yy == y and ch == "T")
        return x - 2, y + 1
    x = min(x for x, _ in hs)
    y = max(y for _, y in hs)
    return x - 1, y + 1


# El cuerpo base: el dibujado a mano (tools/avatar-base)
for _n in ("body", "head", "face"):
    save(Image.open(os.path.join(BASE_DIR, _n + ".png")).convert("RGBA"), _n)

# Pupilas: los grises de adentro de cada ojo (114 arriba, 145 abajo), aclarados
# para pintarse del color de ojos. Con el gris de siempre (#919191) quedan igual.
_face = Image.open(os.path.join(BASE_DIR, "face.png")).convert("RGBA")
_eyes = Image.new("RGBA", _face.size, (0, 0, 0, 0))
for _y in range(_face.height):
    for _x in range(_face.width):
        _p = _face.getpixel((_x, _y))
        if _p[3] and _p[0] == _p[1] == _p[2] and _p[0] in (114, 145):
            _v = 200 if _p[0] == 114 else 255
            _eyes.putpixel((_x, _y), (_v, _v, _v, 255))
save(_eyes, "eyes")
for name, fn in [
    ("hair_short", hair_short),
    ("hair_long", hair_long),
    ("hair_spiky", hair_spiky),
    ("hair_curly", hair_curly),
    ("hair_bun", hair_bun),
    ("hair_mohawk", hair_mohawk),
    ("hat_cap", hat_cap),
    ("hat_beanie", hat_beanie),
    ("hat_headphones", hat_headphones),
    ("acc_cat_ears", acc_cat_ears),
    ("acc_bow", acc_bow),
    ("acc_flower", acc_flower),
    ("acc_horns", acc_horns),
    ("acc_hoops", acc_hoops),
    ("acc_star_earrings", acc_star_earrings),
    ("acc_scarf", acc_scarf),
    ("acc_bowtie", acc_bowtie),
    ("acc_watch", acc_watch),
    ("acc_bracelets", acc_bracelets),
    ("acc_balloon", acc_balloon),
]:
    avatar_sheet(name, fn)
# La ropa ya trae el contorno del cuerpo
avatar_sheet("bottom_skirt", bottom_skirt, outline=False)
for name, fn in [
    ("top_tee", top_tee),
    ("top_hoodie", top_hoodie),
    ("top_jacket", top_jacket),
    ("top_stripes", top_stripes),
    ("top_suit", top_suit),
    ("bottom_pants", bottom_pants),
    ("bottom_shorts", bottom_shorts),
    ("shoes_sneakers", shoes_sneakers),
    ("shoes_boots", shoes_boots),
]:
    avatar_sheet(name, fn, outline=False)
# Ropa nueva: la ropa trae el contorno del cuerpo; las capas «_2» van sin contorno
for name, fn in [
    ("top_hoodie_open", top_hoodie_open),
    ("top_jersey", top_jersey),
    ("top_flannel", top_flannel),
    ("top_sweater", top_sweater),
    ("top_varsity", top_varsity),
    ("top_tank", top_tank),
    ("bottom_track", bottom_track),
    ("bottom_ripped", bottom_ripped),
    ("shoes_hightops", shoes_hightops),
]:
    avatar_sheet(name, fn, outline=False)
avatar_sheet("shoes_sandals", shoes_sandals, outline=False)
for name, fn in [
    ("hat_snapback", hat_snapback),
    ("hat_bucket", hat_bucket),
    ("acc_sunglasses", acc_sunglasses),
    ("acc_scarf_stripes", acc_scarf_stripes),
    ("hair_ponytail", hair_ponytail),
    ("hair_twotone", hair_twotone),
]:
    avatar_sheet(name, fn)
for name, fn in [
    ("top_hoodie_open_2", top_hoodie_open_2),
    ("top_jersey_2", top_jersey_2),
    ("top_flannel_2", top_flannel_2),
    ("top_sweater_2", top_sweater_2),
    ("top_varsity_2", top_varsity_2),
    ("bottom_track_2", bottom_track_2),
    ("shoes_hightops_2", shoes_hightops_2),
    ("hat_snapback_2", hat_snapback_2),
    ("acc_sunglasses_2", acc_sunglasses_2),
    ("acc_scarf_stripes_2", acc_scarf_stripes_2),
    ("hair_twotone_2", hair_twotone_2),
]:
    avatar_sheet(name, fn, outline=False)
avatar_sheet("hat_pirate", hat_pirate, outline=False)
avatar_sheet("acc_fishing_rod", acc_fishing_rod, outline=False)
# Con su propio color (no se pintan)
avatar_sheet("hat_crown", hat_crown, color=GOLD)
avatar_sheet("acc_halo", acc_halo, color=GOLD)
avatar_sheet("acc_chain", acc_chain, color=GOLD)
avatar_sheet("acc_mic", acc_mic)
avatar_sheet("acc_sword", acc_sword, color="#c9a06b")
avatar_sheet("acc_coffee", acc_coffee)
avatar_sheet("acc_wand", acc_wand)

# Ropa y accesorios góticos
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "wear-goth.py"), encoding="utf-8").read(), globals())
# Coletas grandes con moños
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "wear-twintails.py"), encoding="utf-8").read(), globals())
# Blusa de uniforme con corbata
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "wear-blouse.py"), encoding="utf-8").read(), globals())
# Ropa medieval (túnicas, mandil, armadura, capucha, sombrero de mago y yelmo)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "wear-medieval.py"), encoding="utf-8").read(), globals())
# Ranura «cara»: maquillajes y nariz de payaso
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "wear-face.py"), encoding="utf-8").read(), globals())
# Rostros y expresiones
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "faces-px.py"), encoding="utf-8").read(), globals())

print("listo:", len(os.listdir(OUT)), "archivos en", os.path.abspath(OUT))


# ════════════════════ plantillas para dibujar fuera de la app ════════════════════
# guia_avatar_32.png: la hoja ampliada ×10 con los cuadros, la cuadrícula, la
#   silueta base, el punto de los pies y los nombres de columnas y filas.
# base_avatar_32.png: cuerpo + cabeza + cara (128×64), para dibujar encima.
# plantilla_avatar_32.png: hoja vacía de 128×64 (el tamaño exacto).

def plantillas():
    from PIL import ImageFont

    pdir = os.path.join(OUT, "plantillas")
    os.makedirs(pdir, exist_ok=True)
    W, H = CW * 4, CH * 2
    Image.new("RGBA", (W, H), (0, 0, 0, 0)).save(os.path.join(pdir, "plantilla_avatar_32.png"))
    skin = hexc("#f6d5b8")
    base = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for n in ("body", "head", "face"):
        im = Image.open(os.path.join(OUT, f"{n}.png")).convert("RGBA")
        if n != "face":
            px = im.load()
            for y in range(H):
                for x in range(W):
                    r, g, b, a = px[x, y]
                    if a:
                        px[x, y] = (r * skin[0] // 255, g * skin[1] // 255, b * skin[2] // 255, a)
        base.alpha_composite(im)
    base.save(os.path.join(pdir, "base_avatar_32.png"))

    S, ML, MT = 10, 120, 50
    gw, gh = ML + W * S + 20, MT + H * S + 70
    gimg = Image.new("RGBA", (gw, gh), (247, 246, 251, 255))
    d = ImageDraw.Draw(gimg)
    try:
        font = ImageFont.load_default(size=16)
        small = ImageFont.load_default(size=13)
    except TypeError:
        font = small = ImageFont.load_default()
    for y in range(H):
        for x in range(W):
            c = (233, 231, 242, 255) if (x + y) % 2 else (250, 249, 253, 255)
            d.rectangle([ML + x * S, MT + y * S, ML + x * S + S - 1, MT + y * S + S - 1], fill=c)
    sil = base.copy()
    sil.putalpha(sil.getchannel("A").point(lambda a: 90 if a else 0))
    gimg.alpha_composite(sil.resize((W * S, H * S), Image.NEAREST), (ML, MT))
    for x in range(W + 1):
        d.line([(ML + x * S, MT), (ML + x * S, MT + H * S)], fill=(200, 194, 224, 255) if x % CW else (125, 104, 214, 255), width=1 if x % CW else 3)
    for y in range(H + 1):
        d.line([(ML, MT + y * S), (ML + W * S, MT + y * S)], fill=(200, 194, 224, 255) if y % CH else (125, 104, 214, 255), width=1 if y % CH else 3)
    for c in range(4):
        for r in range(2):
            fx, fy = ML + (c * CW + FOOT_X) * S, MT + (r * CH + FOOT_Y) * S
            d.rectangle([fx, fy, fx + S - 1, fy + S - 1], fill=(214, 69, 69, 255))
    for c, t in enumerate(["Parado", "Paso 1", "Paso 2", "Sentado"]):
        d.text((ML + c * CW * S + 8, MT - 28), t, fill=(61, 53, 84, 255), font=font)
    for r, t in enumerate(["De frente", "De espaldas"]):
        d.text((10, MT + r * CH * S + 20), t, fill=(61, 53, 84, 255), font=font)
        d.text((10, MT + r * CH * S + 42), "mira abajo-der." if r == 0 else "mira arriba-der.", fill=(125, 104, 214, 255), font=small)
    d.text(
        (ML, MT + H * S + 12),
        "Cuadros de 32x32 (hoja de 128x64). Punto rojo = donde van los pies (16, 26). "
        "Silueta = cuerpo base.\nCada parte (cuerpo, pelo, ropa, accesorio) es su propia hoja. "
        "Para pintar con el color del jugador: dibuja en grises (blanco = su color).",
        fill=(119, 111, 146, 255),
        font=small,
    )
    gimg.save(os.path.join(pdir, "guia_avatar_32.png"))



# ════════════════════ granja 2: temporadas, animales, máquinas, frutales… ════════════════════

import random as _rnd


# ── pasto, terreno y caminos de cada temporada (primavera = el de siempre) ──


def p_grass_season(season):
    def pat(d, c):
        r = _rnd.Random(7)
        for _ in range(160):
            x, y = r.randrange(TW), r.randrange(TH)
            d.point((x, y), fill=shade(c, r.choice([0.8, 0.9, 1.15])))
        if season == "otono":
            # hojitas caídas
            for _ in range(10):
                x, y = r.randrange(8, TW - 8), r.randrange(5, TH - 5)
                col = hexc(r.choice(["#d9702f", "#e8a03a", "#b8402f", "#c98a2f"]))
                d.point((x, y), fill=col)
                d.point((x + 1, y), fill=shade(col, 0.85))
        if season == "invierno":
            # matitas que se asoman entre la nieve
            for _ in range(6):
                x, y = r.randrange(10, TW - 10), r.randrange(6, TH - 6)
                d.line([(x, y), (x - 1, y - 2)], fill=hexc("#7a9a6a"))
            for _ in range(30):
                x, y = r.randrange(TW), r.randrange(TH)
                d.point((x, y), fill=hexc("#ffffff"))

    return pat


floor("floor_grass_verano", hexc("#78a845"), p_grass_season("verano"))
floor("floor_grass_otono", hexc("#a89440"), p_grass_season("otono"))
floor("floor_grass_invierno", hexc("#e4ebf3"), p_grass_season("invierno"))


def p_wild_season(season):
    def pat(d, c):
        r = _rnd.Random(17)
        for _ in range(120):
            x, y = r.randrange(TW), r.randrange(TH)
            d.point((x, y), fill=shade(c, r.choice([0.82, 0.9, 1.1])))
        for _ in range(14):
            x, y = r.randrange(8, TW - 8), r.randrange(5, TH - 4)
            g = hexc("#8a9a6a") if season == "invierno" else shade(c, 1.25)
            d.line([(x, y), (x - 1, y - 4)], fill=g)
            d.line([(x + 1, y), (x + 1, y - 5)], fill=shade(g, 0.9))
            d.line([(x + 2, y), (x + 3, y - 3)], fill=g)

    return pat


floor("floor_wild_verano", hexc("#6a9a3c"), p_wild_season("verano"))
floor("floor_wild_otono", hexc("#968238"), p_wild_season("otono"))
floor("floor_wild_invierno", hexc("#dfe7ef"), p_wild_season("invierno"))


def p_snowy(src):
    def pat(d, c):
        src(d, c)
        r = _rnd.Random(23)
        for _ in range(5):
            x, y = r.randrange(10, TW - 16), r.randrange(8, TH - 10)
            d.ellipse([x, y, x + r.randrange(4, 9), y + r.randrange(2, 4)], fill=hexc("#eef3f9"))
        for _ in range(40):
            d.point((r.randrange(TW), r.randrange(TH)), fill=hexc("#f6f9fd"))

    return pat


floor("floor_path_invierno", hexc("#cfb48c"), p_snowy(p_path))


def p_ice(shift):
    def pat(d, c):
        r = _rnd.Random(31 + shift)
        for _ in range(5):
            x, y = r.randrange(4, TW - 16), r.randrange(4, TH - 6)
            d.line([(x, y), (x + r.randrange(6, 14), y + r.randrange(-3, 4))], fill=hexc("#e8f6fc"))
        for _ in range(3):
            x, y = r.randrange(6, TW - 10), r.randrange(6, TH - 8)
            d.line([(x, y), (x + 3, y + 2), (x + 7, y + 1)], fill=shade(c, 0.85))
        d.point((20 + shift * 9, 10), fill=hexc("#ffffff"))

    return pat


floor("floor_water_invierno", hexc("#b9dceb"), p_ice(0))
floor("floor_water2_invierno", hexc("#b9dceb"), p_ice(1))
floor("floor_plot_invierno", hexc("#b39673"), p_snowy(p_plot))


# ── árboles y arbustos de otoño e invierno ──


def snow_cap(i, cx, cy, z, rad, n=16):
    for k in range(3):
        i.flat(circle(cx, cy, rad * (1 - k * 0.25), z + k * 2 + 0.5, n), hexc("#f6f9fd" if k else "#dfe7f2"))


def bare_tree(i, trunk="#7a5236", snow=True):
    t = hexc(trunk)
    i.box(0.44, 0.44, 0, 0.12, 0.12, 60, t)
    for (dx, dy, z0, z1) in ((-0.32, 0.05, 40, 78), (0.3, -0.1, 46, 86), (0.05, 0.3, 54, 92), (-0.1, -0.3, 60, 98), (0.2, 0.25, 70, 104)):
        i.line((0.5, 0.5, z0), (0.5 + dx, 0.5 + dy, z1), shade(t, 0.9), 2)
        if snow:
            i.flat(circle(0.5 + dx, 0.5 + dy, 0.06, z1 + 0.5, 8), hexc("#f6f9fd"))
    if snow:
        i.flat(circle(0.5, 0.5, 0.1, 60.5, 10), hexc("#f6f9fd"))
        i.flat(circle(0.5, 0.5, 0.26, 0.6, 14), hexc("#f2f6fb"))


def f_tree_otono(i, w, d, r):
    i.box(0.43, 0.43, 0, 0.14, 0.14, 44, hexc("#7a5236"))
    blob(i, 0.5, 0.5, 34, 98, 0.56, "#d9702f")
    blob(i, 0.42, 0.44, 78, 112, 0.3, "#e8a03a")
    for (x, y) in ((0.15, 0.8), (0.8, 0.7), (0.3, 0.95)):
        i.flat(circle(x, y, 0.04, 0.6, 6), hexc("#c95a2f"))


def f_tree_invierno(i, w, d, r):
    bare_tree(i)


def f_pine_invierno(i, w, d, r):
    f_pine(i, w, d, r)
    for (z, rr) in ((50, 0.36), (76, 0.26), (102, 0.12)):
        snow_cap(i, 0.5, 0.5, z - 2, rr, 14)
    i.flat(circle(0.5, 0.5, 0.3, 0.6, 14), hexc("#f2f6fb"))


def f_bush_otono(i, w, d, r):
    blob(i, 0.5, 0.5, 0, 30, 0.44, "#c9702f")
    blob(i, 0.45, 0.45, 14, 32, 0.25, "#e0953a", 12)


def f_bush_invierno(i, w, d, r):
    blob(i, 0.5, 0.5, 0, 26, 0.44, "#5a7a5a")
    blob(i, 0.5, 0.5, 14, 32, 0.4, "#eef3f9", 14)


def f_flowers_otono(i, w, d, r):
    rnd = _rnd.Random(7)
    for k in range(14):
        x, y = 0.15 + rnd.random() * 0.7, 0.15 + rnd.random() * 0.7
        i.box(x, y, 0, 0.03, 0.03, 4, hexc("#8a7a3a"), outline=False)
        i.box(x - 0.02, y - 0.02, 4, 0.07, 0.07, 2, hexc(("#c97a2f", "#a0563a", "#d9a03a", "#8a4a2f")[k % 4]), outline=False)


def f_flowers_invierno(i, w, d, r):
    rnd = _rnd.Random(7)
    for k in range(7):
        x, y = 0.2 + rnd.random() * 0.6, 0.2 + rnd.random() * 0.6
        i.flat(circle(x, y, 0.07, 0.6 + k * 0.01, 8), hexc("#f6f9fd"))


def f_farmhouse_invierno(i, w, d, r):
    f_farmhouse(i, w, d, r)
    P, B, Fl = axes(i, r)
    snow = hexc("#f4f8fc")
    Fl([(0.05, 2.85, 54.5), (2.95, 2.85, 54.5), (2.95, 1.5, 96.5), (0.05, 1.5, 96.5)], snow, outline=INK)
    for k in range(1, 6):
        z = 54.5 + 42 * k / 6
        v = 2.85 - 1.35 * k / 6
        i.line(P(0.05, v, z), P(2.95, v, z), hexc("#dde6f0"), 1)
    for u in (0.3, 1.0, 1.8, 2.5):
        i.line(P(u, 2.86, 54), P(u, 2.86, 50), hexc("#cfe3f5"), 1)


def f_snowy_like(fn):
    def draw(i, w, d, r):
        fn(i, w, d, r)
        snow_cap(i, 0.5, 0.5, 98, 0.4)
        i.flat(circle(0.5, 0.5, 0.3, 0.6, 14), hexc("#f2f6fb"))

    return draw


for _n, _fn, _h in (("tree", f_tree_otono, 120), ("dc_tree", f_tree_otono, 120)):
    furni(f"{_n}_otono", 1, 1, _h, _fn)
for _n in ("tree", "dc_tree", "dc_appletree", "dc_cherry"):
    furni(f"{_n}_invierno", 1, 1, 120, f_tree_invierno)
for _n in ("pine", "dc_pine"):
    furni(f"{_n}_invierno", 1, 1, 116, f_pine_invierno)
for _n in ("bush", "dc_bush"):
    furni(f"{_n}_otono", 1, 1, 36, f_bush_otono)
    furni(f"{_n}_invierno", 1, 1, 36, f_bush_invierno)
furni("dc_appletree_otono", 1, 1, 120, f_tree_otono)
furni("flowers_otono", 1, 1, 8, f_flowers_otono)
furni("flowers_invierno", 1, 1, 8, f_flowers_invierno)
furni("farmhouse_invierno", 3, 3, 104, f_farmhouse_invierno)


# ── árboles frutales: arbolito, con hojas, con fruta (prendido) y sin hojas en invierno ──


def f_fruit_tree(leaf, fruit, light=None):
    def draw(i, w, d, r):
        i.box(0.44, 0.44, 0, 0.12, 0.12, 40, hexc("#7a5236"))
        blob(i, 0.5, 0.5, 30, 88, 0.5, leaf)
        blob(i, 0.43, 0.45, 66, 98, 0.28, light or "#%02x%02x%02x" % shade(hexc(leaf), 1.2)[:3])
        if ON:
            rnd = _rnd.Random(len(leaf))
            for _ in range(11):
                a = rnd.uniform(-0.6, 2.2)
                rr = rnd.uniform(0.3, 0.48)
                x = 0.5 + rr * _m.cos(a)
                y = 0.5 + rr * _m.sin(a)
                z = rnd.uniform(42, 84)
                i.box(x - 0.04, y - 0.04, z, 0.08, 0.08, 6, hexc(fruit))
                i.box(x - 0.015, y - 0.015, z + 6, 0.03, 0.03, 1, shade(hexc(fruit), 1.3), outline=False)

    return draw


def f_sapling(i, w, d, r):
    i.flat(circle(0.5, 0.5, 0.16, 0.6, 12), hexc("#6b4428"))
    i.box(0.48, 0.48, 0, 0.04, 0.04, 26, hexc("#7a5236"), outline=False)
    for (a, z) in ((0.4, 14), (2.6, 18), (4.2, 22), (1.4, 26)):
        leaf(i, 0.5, 0.5, z, a, 0.14, 6, hexc("#6bb04f"), 0.05)


FRUIT_ART = {
    "ft_chabacano": ("#5aa84f", "#f0a04a"),
    "ft_cerezo": ("#4f9f45", "#c9283f"),
    "ft_naranjo": ("#3f8a3f", "#f08a1f"),
    "ft_durazno": ("#5fae55", "#f4a07a"),
    "ft_manzano": ("#4f9f45", "#d6283f"),
    "ft_granado": ("#4a8a40", "#b8303f"),
}
for _id, (_leaf, _fruit) in FRUIT_ART.items():
    furni(_id, 1, 1, 104, f_fruit_tree(_leaf, _fruit), toggle=True)
    furni(f"{_id}_invierno", 1, 1, 104, f_tree_invierno)
furni("ft_sapling", 1, 1, 30, f_sapling)


# ════════════════════ árboles, pinos y arbustos dibujados a mano (pixel art) ════════════════════
# Se ven igual desde cualquier lado, así que se pintan directo como dibujo
# (no con cajas): copa de racimos redondos con luz arriba a la izquierda,
# grietas sombreadas entre racimos, contorno oscuro y tronco con raíces.

def _lramp(col):
    c = hexc(col)[:3]
    return [
        _hmix(c, (10, 26, 34), 0.78),  # contorno
        _hmix(c, (16, 40, 60), 0.42),  # sombra
        _hmix(c, (20, 50, 60), 0.16),
        c + (255,),
        _hmix(c, (240, 250, 150), 0.32),  # luz
        _hmix(c, (255, 255, 210), 0.6),  # brillo
    ]


def _paint_canopy(px, W, H, lobes, R, rnd, specks=True):
    """lobes: lista (cx, cy, r) de atrás hacia adelante. Pinta en px (dict)"""
    import math

    owner = {}
    for k, (cx, cy, rr) in enumerate(lobes):
        x0, x1 = int(cx - rr - 1), int(cx + rr + 2)
        y0, y1 = int(cy - rr - 1), int(cy + rr + 2)
        for y in range(max(0, y0), min(H, y1)):
            for x in range(max(0, x0), min(W, x1)):
                dx, dy = (x + 0.5 - cx) / rr, (y + 0.5 - cy) / rr
                # orilla un poco ondulada (no círculo perfecto)
                a = math.atan2(dy, dx)
                wob = 1 + 0.07 * math.sin(a * 5 + k * 1.7)
                if dx * dx + dy * dy <= wob * wob:
                    owner[(x, y)] = k
    top_y = min(cy - rr for cx, cy, rr in lobes)
    bot_y = max(cy + rr for cx, cy, rr in lobes)
    for (x, y), k in owner.items():
        cx, cy, rr = lobes[k]
        nx, ny = (x + 0.5 - cx) / rr, (y + 0.5 - cy) / rr
        nz = math.sqrt(max(0.0, 1 - min(1.0, nx * nx + ny * ny)))
        lit = -0.55 * nx - 0.65 * ny + 0.45 * nz
        # lo de arriba de la copa más claro, lo de abajo más oscuro
        lit += 0.35 * (1 - 2 * (y - top_y) / max(1, bot_y - top_y)) * 0.6
        t = 1 + int(max(0, min(3.99, (lit + 0.55) * 2.6)))
        # grieta: si un racimo de adelante está justo arriba o a la izquierda, sombra
        for ddx, ddy in ((0, -1), (-1, 0), (0, -2), (-1, -1)):
            o = owner.get((x + ddx, y + ddy))
            if o is not None and o > k:
                t = max(1, min(t, 2) - (1 if ddy == -1 and ddx == 0 else 0))
                break
        px[(x, y)] = R[t]
    # Hojitas: trazos cortos de luz arriba, de sombra abajo
    if specks:
        keys = list(owner.keys())
        rnd.shuffle(keys)
        n = len(keys) // 22
        for (x, y) in keys[:n]:
            c = px[(x, y)]
            if c == R[4] or c == R[3]:
                for (ax, ay) in ((0, 0), (1, -1)):
                    if (x + ax, y + ay) in owner:
                        px[(x + ax, y + ay)] = R[5] if c == R[4] else R[4]
            elif c == R[2]:
                for (ax, ay) in ((0, 0), (1, 1)):
                    if (x + ax, y + ay) in owner:
                        px[(x + ax, y + ay)] = R[1]
    return owner


def _outline(px, W, H, col):
    out = dict(px)
    for (x, y) in px:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            q = (x + dx, y + dy)
            if q not in px and 0 <= q[0] < W and 0 <= q[1] < H:
                out[q] = col
    return out


def _trunk(px, gx, gy, top, w0, col, rnd, roots=True):
    """Tronco de gx-w0/2 a gx+w0/2, del suelo (gy) hasta top, con raíces"""
    R = _tramp(col)
    h = gy - top
    for y in range(top, gy + 1):
        f = (y - top) / max(1, h)
        hw = (w0 * (0.62 + 0.38 * f)) / 2
        if roots and y > gy - 4:
            hw += (y - (gy - 4)) * 1.2
        x0, x1 = int(round(gx - hw)), int(round(gx + hw))
        for x in range(x0, x1 + 1):
            t = 3 if x <= x0 + 1 else (1 if x >= x1 - 1 else 2)
            px[(x, y)] = R[t]
    # vetas de la corteza
    for k in range(3):
        x = gx - 1 + k
        y = top + rnd.randint(3, max(4, h - 6))
        for j in range(rnd.randint(3, 6)):
            if (x, y + j) in px and px[(x, y + j)] == R[2]:
                px[(x, y + j)] = R[1]


def _shadow(img, gx, gy, rx, ry):
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([gx - rx, gy - ry, gx + rx, gy + ry], fill=(20, 16, 24, 70))
    img.alpha_composite(sh)


def _to_img(img, px):
    p = img.load()
    W, H = img.size
    for (x, y), c in px.items():
        if 0 <= x < W and 0 <= y < H:
            p[x, y] = c


def tree_sprite(W, H, leaf, seed, fruit=None, petals=None, trunk="#7a5236", size=1.0):
    import random

    rnd = random.Random(seed)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 22 * size, 7 * size)
    R = _lramp(leaf)
    px = {}
    ccy = gy - int(44 * size)
    _trunk(px, gx, gy, ccy, 10 * size, trunk, rnd)
    # Racimos: base ancha, cuerpo y copete (la copa casi del ancho de la casilla)
    lobes = []
    S_ = size
    lobes.append((gx, ccy - 30 * S_, 15 * S_))
    for k in range(2):
        lobes.append((gx + (k - 0.5) * 16 * S_ + rnd.uniform(-1, 1), ccy - 44 * S_ + rnd.uniform(-2, 1), 12 * S_))
    lobes.append((gx + rnd.uniform(-2, 2), ccy - 52 * S_, 10 * S_))
    for k in range(3):
        lobes.append((gx + (k - 1) * 17 * S_ + rnd.uniform(-1.5, 1.5), ccy - 24 * S_ + rnd.uniform(-2, 2), 12.5 * S_))
    for k in range(4):
        lobes.append((gx + (k - 1.5) * 13 * S_ + rnd.uniform(-1.5, 1.5), ccy - 8 * S_ + rnd.uniform(-1, 2), 11 * S_))
    lobes.sort(key=lambda L: L[1] + L[2] * 0.3)
    T = _tramp(trunk)
    for (x, y) in list(px):
        if ccy - 6 <= y <= ccy + 4:
            px[(x, y)] = T[0] if y < ccy + 1 else T[1]
    canopy = {}
    owner = _paint_canopy(canopy, W, H, lobes, R, rnd)
    px.update(canopy)
    px = _outline(px, W, H, R[0])
    _to_img(img, px)
    p = img.load()
    keys = [k for k in owner if owner[k] >= len(lobes) // 2]
    rnd.shuffle(keys)
    if fruit:
        F = _tramp(fruit)
        placed = []
        for (x, y) in keys:
            if len(placed) >= 7:
                break
            if any(abs(x - a) + abs(y - b) < 7 for a, b in placed):
                continue
            if not all((x + dx, y + dy) in owner for dx in (-1, 0, 1, 2, 3) for dy in (-2, -1, 0, 1, 2, 3)):
                continue
            placed.append((x, y))
            for dy in range(-1, 4):
                for dx in range(-1, 4):
                    edge = dx in (-1, 3) or dy in (-1, 3)
                    if edge and (dx, dy) in ((-1, -1), (3, -1), (-1, 3), (3, 3)):
                        continue
                    p[x + dx, y + dy] = R[0] if edge else (F[1] if dx + dy >= 3 else F[2])
            p[x, y] = F[4]
            p[x + 1, y - 1] = (90, 140, 50, 255)
    if petals:
        P = _tramp(petals)
        for (x, y) in keys[: len(keys) // 28]:
            p[x, y] = P[4]
            if (x + 1, y) in owner:
                p[x + 1, y] = P[3]
    return img


def pine_sprite(W, H, leaf, seed, snow=False, size=1.0):
    import random

    rnd = random.Random(seed)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 18 * size, 6 * size)
    R = _lramp(leaf)
    px = {}
    # Tronco: del suelo hasta dentro de la copa (se asoma abajo, entre las ramas)
    _trunk(px, gx, gy, gy - 26, 7 * size, "#6b4a32", rnd, roots=True)
    tiers = [(gy - 16, 27), (gy - 38, 22), (gy - 58, 17), (gy - 76, 11)]
    owner = {}
    for k, (by, hw) in enumerate(tiers):
        hw *= size
        th = 30 * size if k < 3 else 24 * size
        top = by - th
        for y in range(int(top), int(by) + 1):
            f = (y - top) / th
            half = hw * f ** 0.9
            # orilla de abajo con picos (ramas que cuelgan)
            for x in range(int(gx - half) - 1, int(gx + half) + 2):
                if abs(x + 0.5 - gx) > half:
                    continue
                # puntas que cuelgan: cada 4 px la orilla baja 3 px más
                seg = (x - int(gx - half)) % 7
                drop = (0, 1, 2, 3, 2, 1, 0)[seg]
                if y > by - 4 + drop:
                    continue
                owner[(x, y)] = k
                # luz: izquierda clara, derecha oscura; abajo de cada piso sombra
                rel = (x + 0.5 - gx) / max(1, half)
                t = 4 if rel < -0.45 else (3 if rel < 0.05 else (2 if rel < 0.55 else 1))
                if y > by - 4 and t > 1:
                    t -= 1
                px[(x, y)] = R[t]
    # rayitas de agujas
    keys = list(owner)
    rnd.shuffle(keys)
    for (x, y) in keys[: len(keys) // 18]:
        c = px[(x, y)]
        if c in (R[3], R[4]) and (x + 1, y + 1) in owner:
            px[(x, y)] = R[5] if c == R[4] else R[4]
    if snow:
        for k, (by, hw) in enumerate(tiers):
            th = 30 * size if k < 3 else 24 * size
            top = by - th
            for y in range(int(top), int(top + th * 0.45)):
                for x in range(int(gx - hw), int(gx + hw) + 1):
                    if (x, y) in owner and owner[(x, y)] == k:
                        px[(x, y)] = (244, 248, 252, 255) if x < gx + 2 else (206, 220, 236, 255)
    px = _outline(px, W, H, R[0])
    _to_img(img, px)
    return img


def bush_sprite(W, H, leaf, seed, berries=None, snow=False):
    import random

    rnd = random.Random(seed)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 20, 6)
    R = _lramp(leaf)
    lobes = [(gx - 9, gy - 10, 9), (gx + 9, gy - 10, 9), (gx, gy - 17, 10), (gx - 5, gy - 6, 9), (gx + 6, gy - 5, 9)]
    lobes = [(x + rnd.uniform(-1, 1), y + rnd.uniform(-1, 1), r) for x, y, r in lobes]
    px = {}
    owner = _paint_canopy(px, W, H, lobes, R, rnd)
    if snow:
        for (x, y), k in owner.items():
            cx, cy, rr = lobes[k]
            if y < cy - rr * 0.35:
                px[(x, y)] = (244, 248, 252, 255) if x < cx else (210, 222, 238, 255)
    px = _outline(px, W, H, R[0])
    _to_img(img, px)
    if berries:
        F = _tramp(berries)
        p = img.load()
        keys = [k for k in owner if owner[k] >= 2]
        rnd.shuffle(keys)
        placed = []
        for (x, y) in keys:
            if len(placed) >= 5:
                break
            if any(abs(x - a) + abs(y - b) < 6 for a, b in placed) or not all((x + dx, y + dy) in owner for dx in (-1, 0, 1, 2) for dy in (-1, 0, 1, 2)):
                continue
            placed.append((x, y))
            for (dx, dy, c) in ((0, 0, F[2]), (1, 0, F[2]), (0, 1, F[1]), (1, 1, F[1])):
                p[x + dx, y + dy] = c
            p[x, y] = F[4]
    return img


def sprite_furni(name, height, painter, toggle=False):
    """Guarda las 4 vistas (y las prendidas) de algo que se ve igual por todos lados"""
    global ON
    W, H = 64, 32 + height
    for on in ((False, True) if toggle else (False,)):
        ON = on
        for r in range(4):
            img = painter(W, H, 11 + r // 2 * 5)
            if r % 2:
                img = img.transpose(Image.FLIP_LEFT_RIGHT)
            save(img, f"{name}_{r}" + ("_on" if on else ""))
    ON = False


for _n in ("tree", "dc_tree"):
    sprite_furni(_n, 120, lambda W, H, s: tree_sprite(W, H, "#4f9a3e", s))
    sprite_furni(f"{_n}_otono", 120, lambda W, H, s: tree_sprite(W, H, "#d4762a", s, trunk="#6a4630"))
sprite_furni("dc_appletree", 120, lambda W, H, s: tree_sprite(W, H, "#4a9440", s, fruit="#d8303a"))
sprite_furni("dc_appletree_otono", 120, lambda W, H, s: tree_sprite(W, H, "#c8802e", s, fruit="#c42a30", trunk="#6a4630"))
sprite_furni("dc_cherry", 120, lambda W, H, s: tree_sprite(W, H, "#e8a0bc", s, petals="#ffe4ee", trunk="#5a3a30"))
for _n in ("pine", "dc_pine"):
    sprite_furni(_n, 116, lambda W, H, s: pine_sprite(W, H, "#2f7a4a", s))
    sprite_furni(f"{_n}_invierno", 116, lambda W, H, s: pine_sprite(W, H, "#2f6a4a", s, snow=True))
for _n in ("bush", "dc_bush"):
    sprite_furni(_n, 36, lambda W, H, s: bush_sprite(W, H, "#4f9a3e", s, berries="#d8303a"))
    sprite_furni(f"{_n}_otono", 36, lambda W, H, s: bush_sprite(W, H, "#c8702e", s))
    sprite_furni(f"{_n}_invierno", 36, lambda W, H, s: bush_sprite(W, H, "#4a6a52", s, snow=True))


def _fruit_tree_sprite(leaf, fruit):
    return lambda W, H, s: tree_sprite(W, H, leaf, s, fruit=fruit if ON else None, size=0.9)


for _id, (_leaf, _fruit) in FRUIT_ART.items():
    sprite_furni(_id, 104, _fruit_tree_sprite(_leaf, _fruit), toggle=True)


# ── corrales ──


def f_coop(i, w, d, r):
    P, B, Fl = axes(i, r)
    wall = hexc("#e8d6b0")
    roof = hexc("#b8503f")
    B(0.15, 0.2, 0, 2.7, 1.6, 4, hexc("#9a9893"))
    B(0.2, 0.25, 4, 2.6, 1.5, 34, wall)
    # tablas
    for u in (0.5, 0.9, 1.3, 1.7, 2.1, 2.5):
        Fl([(u, 1.751, 6), (u + 0.02, 1.751, 6), (u + 0.02, 1.751, 36), (u, 1.751, 36)], shade(wall, 0.85))
    # puertita con rampa y ventana redonda
    Fl([(1.2, 1.752, 4), (1.6, 1.752, 4), (1.6, 1.752, 22), (1.2, 1.752, 22)], hexc("#5a3a26"))
    Fl([(1.15, 1.76, 0.5), (1.65, 1.76, 0.5), (1.65, 2.0, 0.5), (1.15, 2.0, 0.5)], hexc("#b98552"), outline=INK)
    i.flat([P(0.55 + 0.12 * _m.cos(a / 10 * _m.tau), 1.753, 26 + 5 * _m.sin(a / 10 * _m.tau)) for a in range(10)], hexc("#7cb0d6"), outline=INK)
    # techo de dos aguas
    Fl([(0.05, 0.1, 38), (2.95, 0.1, 38), (2.95, 1.0, 62), (0.05, 1.0, 62)], shade(roof, 0.7))
    Fl([(2.8, 0.25, 38), (2.8, 1.75, 38), (2.8, 1.0, 60)], shade(wall, 0.8), outline=INK)
    Fl([(0.05, 1.9, 38), (2.95, 1.9, 38), (2.95, 1.0, 62), (0.05, 1.0, 62)], roof, outline=INK)
    for k in range(1, 4):
        z = 38 + 24 * k / 4
        v = 1.9 - 0.9 * k / 4
        i.line(P(0.05, v, z), P(2.95, v, z), shade(roof, 0.82), 1)
    # un huevo y paja afuera
    i.box(2.3, 1.8, 0, 0.3, 0.15, 3, hexc("#e8c66a"), outline=False)
    i.box(2.4, 1.85, 3, 0.07, 0.07, 4, hexc("#fffaf2"))


def f_barn(i, w, d, r):
    P, B, Fl = axes(i, r)
    wall = hexc("#b8403a")
    trim = hexc("#fffaf2")
    roof = hexc("#5a4a46")
    B(0.1, 0.15, 0, 3.8, 2.7, 4, hexc("#9a9893"))
    B(0.15, 0.2, 4, 3.7, 2.6, 56, wall)
    # portón con su X blanca
    Fl([(1.4, 2.801, 4), (2.6, 2.801, 4), (2.6, 2.801, 44), (1.4, 2.801, 44)], shade(wall, 0.8), outline=INK)
    i.line(P(1.4, 2.802, 4), P(2.6, 2.802, 44), trim, 2)
    i.line(P(2.6, 2.802, 4), P(1.4, 2.802, 44), trim, 2)
    i.line(P(2.0, 2.802, 4), P(2.0, 2.802, 44), trim, 2)
    for u0, u1 in ((0.15, 3.85),):
        i.line(P(u0, 2.801, 4), P(u1, 2.801, 4), trim, 1)
    # ventanita arriba
    Fl([(1.8, 2.802, 48), (2.2, 2.802, 48), (2.2, 2.802, 56), (1.8, 2.802, 56)], hexc("#f6d365"), outline=INK)
    # techo
    Fl([(0.0, 0.05, 60), (4.0, 0.05, 60), (4.0, 1.5, 96), (0.0, 1.5, 96)], shade(roof, 0.75))
    Fl([(3.85, 0.2, 60), (3.85, 2.8, 60), (3.85, 1.5, 92)], shade(wall, 0.8), outline=INK)
    Fl([(0.0, 2.95, 60), (4.0, 2.95, 60), (4.0, 1.5, 96), (0.0, 1.5, 96)], roof, outline=INK)
    for k in range(1, 5):
        z = 60 + 36 * k / 5
        v = 2.95 - 1.45 * k / 5
        i.line(P(0.0, v, z), P(4.0, v, z), shade(roof, 1.15), 1)
    # veleta
    B(1.95, 1.45, 96, 0.1, 0.1, 10, hexc("#5a5a66"))
    i.line(P(1.75, 1.5, 104), P(2.25, 1.5, 104), hexc("#5a5a66"), 2)


furni("coop", 3, 2, 70, f_coop, manual_turn=True)
furni("barn_a", 4, 3, 100, f_barn, manual_turn=True)


# ── máquinas artesanales (prendidas = trabajando) ──


def f_m_jar(i, w, d, r):
    wood = hexc("#a0663a")
    i.box(0.2, 0.2, 0, 0.6, 0.6, 10, wood)
    for z in range(10, 40, 2):
        i.flat(circle(0.5, 0.5, 0.22, z + 0.5, 14), shade(hexc("#cfe6ef"), 0.9 + 0.1 * ((z // 2) % 2)))
    i.flat(circle(0.5, 0.5, 0.18, 22.5, 12), hexc("#e0453a" if ON else "#b8c9d1"))
    i.box(0.3, 0.3, 40, 0.4, 0.4, 5, hexc("#d9b07a"))
    i.box(0.35, 0.35, 45, 0.3, 0.3, 2, hexc("#c9485b"))


def f_m_keg(i, w, d, r):
    c = hexc("#8a5a35")
    for z in range(0, 40, 2):
        rr = 0.3 + 0.05 * _m.sin(z / 40 * _m.pi)
        i.flat(circle(0.5, 0.5, rr, z + 0.5, 16), shade(c, 0.85 + 0.1 * ((z // 4) % 2)))
    for z in (6, 32):
        i.flat(circle(0.5, 0.5, 0.33, z + 0.5, 16), hexc("#5a5a66"))
    i.flat(circle(0.5, 0.5, 0.3, 40.5, 16), shade(c, 1.15), outline=INK)
    i.box(0.78, 0.48, 10, 0.12, 0.05, 4, hexc("#d9b07a"))
    if ON:
        i.box(0.9, 0.49, 6, 0.03, 0.03, 4, hexc("#9a2f4f"), outline=False)


def f_m_mayo(i, w, d, r):
    c = hexc("#e8e4dc")
    i.box(0.2, 0.25, 0, 0.6, 0.5, 34, c)
    i.box(0.25, 0.3, 34, 0.5, 0.4, 6, shade(c, 0.9))
    i.box(0.3, 0.75, 14, 0.4, 0.02, 12, hexc("#7cb0d6" if not ON else "#f6e3a0"))
    i.flat(circle(0.5, 0.5, 0.08, 41, 10), hexc("#fffaf2"), outline=INK)
    i.box(0.35, 0.76, 28, 0.08, 0.02, 3, hexc("#3fa34d" if ON else "#9a9893"), outline=False)


def f_m_cheese(i, w, d, r):
    wood = hexc("#b98552")
    i.box(0.15, 0.15, 0, 0.7, 0.7, 8, wood)
    i.box(0.2, 0.2, 0, 0.1, 0.1, 50, shade(wood, 0.8))
    i.box(0.7, 0.7, 0, 0.1, 0.1, 50, shade(wood, 0.8))
    i.box(0.2, 0.2, 0, 0.1, 0.1, 50, shade(wood, 0.8))
    i.box(0.15, 0.15, 50, 0.7, 0.7, 6, wood)
    i.box(0.35, 0.35, 8, 0.3, 0.3, 16 if ON else 10, hexc("#f6d365"))
    i.box(0.47, 0.47, 24 if ON else 18, 0.06, 0.06, 32 if ON else 38, hexc("#5a5a66"))


def f_m_loom(i, w, d, r):
    P, B, Fl = axes(i, r)
    wood = hexc("#a0663a")
    for u in (0.1, 0.84):
        B(u, 0.2, 0, 0.06, 0.06, 46, wood)
        B(u, 0.75, 0, 0.06, 0.06, 30, wood)
    B(0.1, 0.2, 40, 0.8, 0.06, 6, wood)
    B(0.1, 0.45, 26, 0.8, 0.3, 3, shade(wood, 1.1))
    for k in range(9):
        u = 0.18 + k * 0.08
        i.line(P(u, 0.23, 40), P(u, 0.6, 29), hexc("#f4f1e8"), 1)
    Fl([(0.18, 0.5, 29.2), (0.82, 0.5, 29.2), (0.82, 0.72, 29.2), (0.18, 0.72, 29.2)], hexc("#e98f9c" if ON else "#d9d4c6"))


furni("m_jar", 1, 1, 50, f_m_jar, toggle=True)
furni("m_keg", 1, 1, 44, f_m_keg, toggle=True)
furni("m_mayo", 1, 1, 44, f_m_mayo, toggle=True)
furni("m_cheese", 1, 1, 60, f_m_cheese, toggle=True)
furni("m_loom", 1, 1, 50, f_m_loom, toggle=True)


# ── plato de la mascota (prendido = con agua) ──


def f_pet_bowl(i, w, d, r):
    for z in range(0, 6, 2):
        i.flat(circle(0.5, 0.5, 0.22 + 0.01 * z, z + 0.5, 14), shade(hexc("#3a7bd5"), 0.85 + 0.05 * z))
    i.flat(circle(0.5, 0.5, 0.25, 6.5, 14), hexc("#5a92e0"), outline=INK)
    i.flat(circle(0.5, 0.5, 0.18, 6.6, 14), hexc("#7cc2e0" if ON else "#2f62ad"))
    if ON:
        i.flat(circle(0.45, 0.45, 0.05, 6.7, 8), hexc("#cfeaf5"))


furni("pet_bowl", 1, 1, 10, f_pet_bowl, toggle=True)


# ── cultivos gigantes (3×3) ──


def f_giant(kind):
    def draw(i, w, d, r):
        if kind == "coliflor":
            for k in range(10):
                a = k / 10 * _m.tau
                leaf(i, 1.5, 1.5, 4, a, 1.25, 26, shade(hexc("#4f9f45"), 0.85 + 0.2 * (k % 2)), 0.3)
            blob(i, 1.5, 1.5, 6, 70, 0.95, "#f4f1e0", 22)
            for (x, y, z) in ((1.2, 1.9, 50), (1.8, 1.6, 58), (1.5, 1.2, 64), (1.0, 1.4, 44), (1.9, 2.0, 40)):
                i.flat(circle(x, y, 0.16, z, 10), hexc("#fffdf2"))
        elif kind == "sandia":
            blob(i, 1.5, 1.5, 0, 72, 1.25, "#3f8a3f", 24)
            for k in range(7):
                a = -0.4 + k * 0.42
                for z in range(8, 66, 2):
                    t = (z - 37) / 36
                    rr = 1.25 * _m.sqrt(max(0.0, 1 - t * t)) * 0.99
                    x, y = 1.5 + rr * _m.cos(a), 1.5 + rr * _m.sin(a)
                    i.flat(circle(x, y, 0.07, z + 0.6, 6), hexc("#2a5f2c"))
            leaf(i, 1.5, 1.5, 70, 0.8, 0.5, 12, hexc("#5aa84f"), 0.2)
        else:
            for k in range(8):
                a = k / 8 * _m.tau
                blob(i, 1.5 + 0.55 * _m.cos(a), 1.5 + 0.55 * _m.sin(a), 0, 62, 0.75, "#e8833a" if k % 2 else "#d9702f", 18)
            blob(i, 1.5, 1.5, 6, 68, 0.9, "#f09a4a", 20)
            i.box(1.42, 1.42, 64, 0.16, 0.16, 16, hexc("#5a7a3a"))
            leaf(i, 1.5, 1.5, 66, 0.3, 0.6, 8, hexc("#5aa84f"), 0.2)

    return draw


for _g in ("coliflor", "sandia", "calabaza"):
    furni(f"giant_{_g}", 3, 3, 110, f_giant(_g))


# ── hierba, piedras y ramas · cosas silvestres (se paran en su casilla, como los cultivos) ──


def prop(name, height, draw):
    iso = Iso(1, 1, height)
    draw(iso)
    save(iso.img, name)


prop("deb_hierba", 24, lambda i: [leaf(i, 0.5, 0.5, 0, a, 0.3, 14 + (k % 3) * 4, shade(hexc("#5f9a3f"), 0.85 + 0.15 * (k % 3)), 0.06) for k, a in enumerate(sorted((k / 9 * _m.tau + 0.2 for k in range(9)), key=_m.sin))])
prop("deb_piedra", 22, lambda i: (blob(i, 0.5, 0.52, 0, 16, 0.3, "#9a9893", 10), blob(i, 0.66, 0.62, 0, 8, 0.14, "#8a8883", 8)))


def _twig(i):
    c = hexc("#7a5236")
    i.line((0.25, 0.65, 1), (0.75, 0.38, 2), c, 3)
    i.line((0.5, 0.52, 2), (0.62, 0.68, 3), c, 2)
    i.line((0.4, 0.58, 2), (0.35, 0.42, 4), c, 2)
    leaf(i, 0.62, 0.68, 3, 1.0, 0.1, 3, hexc("#6bb04f"), 0.04)


prop("deb_rama", 12, _twig)


def forage(name, draw, h=34):
    def pd(i):
        i.flat(circle(0.5, 0.5, 0.26, 0.5, 12), shade(hexc("#4f8a3c"), 0.9))
        draw(i)

    prop(f"fg_{name}", h, pd)


def _flower(petal, center="#f6d365", n=8, z=12):
    def d(i):
        for (cx, cy, zz) in ((0.44, 0.46, z + 4), (0.6, 0.58, z)):
            stalk(i, cx, cy, 0, zz, hexc("#3f8a3f"))
            leaf(i, cx, cy, 2, 0.6, 0.16, 7, hexc("#5aa84f"), 0.05)
            leaf(i, cx, cy, 2, 3.7, 0.16, 7, hexc("#5aa84f"), 0.05)
            for k in range(n):
                a = k / n * _m.tau
                i.flat(circle(cx + 0.1 * _m.cos(a), cy + 0.1 * _m.sin(a), 0.07, zz + 0.5, 6), hexc(petal), outline=shade(hexc(petal), 0.75))
            i.flat(circle(cx, cy, 0.05, zz + 1, 6), hexc(center))

    return d


def _berries(col, leafc="#4f8a3c"):
    def d(i):
        blob(i, 0.5, 0.5, 0, 22, 0.32, leafc, 12)
        for (x, y, z) in ((0.38, 0.66, 9), (0.6, 0.62, 15), (0.5, 0.76, 5), (0.72, 0.48, 11), (0.5, 0.5, 20)):
            i.box(x, y, z, 0.09, 0.09, 6, hexc(col))

    return d


def _bulb(col, leafc="#5aa84f"):
    def d(i):
        dot(i, 0.5, 0.54, 4, 0.14, hexc(col), 12)
        for a in (1.2, 2.0, 2.6, 4.0):
            leaf(i, 0.5, 0.5, 6, a, 0.16, 20, hexc(leafc), 0.05)

    return d


def _mushroom(i):
    for (cx, cy, s) in ((0.45, 0.5, 1.0), (0.64, 0.62, 0.7)):
        stalk(i, cx, cy, 0, 9 * s, hexc("#f4f1e8"), 0.1 * s)
        for z in range(int(9 * s), int(9 * s) + 9, 2):
            i.flat(circle(cx, cy, (0.22 - 0.05 * (z - 9 * s) / 2) * s, z + 0.5, 12), shade(hexc("#c9485b"), 0.9 + 0.04 * (z - 9 * s)))
        i.flat(circle(cx - 0.04, cy + 0.02, 0.035 * s, 9 * s + 8.5, 6), hexc("#fffaf2"))


def _nut(i):
    for (cx, cy) in ((0.42, 0.5), (0.6, 0.6)):
        dot(i, cx, cy, 5, 0.13, hexc("#8a5a35"), 12)
        i.flat(circle(cx, cy, 0.1, 10, 10), hexc("#d9b07a"))


def _crystal(i):
    for (x, y, h, c) in ((0.42, 0.5, 22, "#b9e6f5"), (0.6, 0.55, 16, "#d6f0fa"), (0.5, 0.66, 12, "#9fd6ec")):
        i.flat([(x - 0.08, y, 0), (x + 0.08, y, 0), (x, y, h)], hexc(c), outline=hexc("#5a92b0"))


forage("diente_leon", _flower("#f6d365", "#e8a03a", 10, 8))
forage("narciso", _flower("#fff3a6", "#f0a04a", 6, 14))
forage("puerro", _bulb("#f4f1e8", "#5aa84f"))
forage("uva_silvestre", _berries("#7a4ab0"))
forage("chicharo", _flower("#e98fc9", "#c95a9a", 5, 10))
forage("zarzamora", _berries("#3d2a4a"))
forage("hongo", _mushroom)
forage("avellana", _nut)
forage("ciruela", _berries("#8a3a6a"))
forage("raiz", _bulb("#b98552", "#6a8a5a"))
forage("cristal", _crystal)
forage("yam", _bulb("#e8e4f0", "#7a9a8a"))


# ── animales: dos cuadros (parado/paso), de lado mirando a la izquierda ──


def outline_sprite(img, col=INK):
    """Contorno de 1 pixel alrededor de lo dibujado"""
    a = img.getchannel("A")
    px = a.load()
    w, h = img.size
    out = img.copy()
    op = out.load()
    for y in range(h):
        for x in range(w):
            if px[x, y]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and px[nx, ny] > 128:
                    op[x, y] = col
                    break
    return out


def animal(name, w, h, draw):
    for f in (0, 1):
        img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        draw(d, f, w, h)
        save(outline_sprite(img), f"an_{name}_{f}")


def legs(d, xs, top, bottom, col, f, w=2):
    for k, x in enumerate(xs):
        off = (1 if (k + f) % 2 else -1) if f else 0
        d.rectangle([x + off, top, x + off + w - 1, bottom], fill=col)


def a_gallina(d, f, w, h):
    legs(d, (8, 12), 15, 19, hexc("#f0a04a"), f, 1)
    d.ellipse([5, 7, 18, 16], fill=hexc("#fffaf2"))
    d.ellipse([14, 4, 19, 10], fill=hexc("#f4efe6"))  # cola
    d.ellipse([3, 3, 9, 9], fill=hexc("#fffaf2"))  # cabeza
    d.rectangle([4, 1, 7, 3], fill=hexc("#e0453a"))
    d.polygon([(3, 5), (0, 6), (3, 7)], fill=hexc("#f6c93c"))
    d.point((5, 5), fill=INK)
    d.rectangle([3, 8, 4, 9], fill=hexc("#e0453a"))
    d.line([(9, 11), (14, 11)], fill=hexc("#e4ddd0"))


def a_pato(d, f, w, h):
    legs(d, (9, 12), 15, 19, hexc("#f08a1f"), f, 1)
    d.ellipse([5, 8, 19, 16], fill=hexc("#fffaf2"))
    d.ellipse([3, 2, 10, 9], fill=hexc("#fffaf2"))
    d.rectangle([5, 8, 8, 11], fill=hexc("#fffaf2"))
    d.polygon([(4, 5), (0, 6), (0, 8), (4, 7)], fill=hexc("#f08a1f"))
    d.point((6, 4), fill=INK)
    d.polygon([(17, 9), (21, 7), (19, 12)], fill=hexc("#f4efe6"))
    d.line([(10, 11), (16, 11)], fill=hexc("#e4ddd0"))


def a_vaca(d, f, w, h):
    legs(d, (9, 13, 26, 30), 22, 30, hexc("#f4f1e8"), f, 3)
    d.rounded_rectangle([7, 9, 36, 24], 5, fill=hexc("#fbf8f2"))
    d.ellipse([12, 11, 20, 18], fill=hexc("#2b2b2b"))
    d.ellipse([26, 14, 33, 22], fill=hexc("#2b2b2b"))
    d.polygon([(36, 12), (39, 22), (37, 22)], fill=hexc("#2b2b2b"))  # cola
    d.rounded_rectangle([0, 5, 11, 17], 4, fill=hexc("#fbf8f2"))  # cabeza
    d.rounded_rectangle([0, 12, 7, 18], 3, fill=hexc("#f0a0b0"))  # hocico
    d.point((2, 14), fill=INK)
    d.point((5, 14), fill=INK)
    d.point((4, 8), fill=INK)
    d.line([(2, 4), (1, 1)], fill=hexc("#e8d6b0"), width=2)
    d.line([(9, 4), (10, 1)], fill=hexc("#e8d6b0"), width=2)
    d.ellipse([8, 4, 12, 8], fill=hexc("#2b2b2b"))
    d.rectangle([18, 23, 22, 26], fill=hexc("#f0a0b0"))


def a_cabra(d, f, w, h):
    legs(d, (8, 11, 22, 25), 19, 27, hexc("#c9b79c"), f, 2)
    d.rounded_rectangle([6, 9, 29, 21], 5, fill=hexc("#e8dcc6"))
    d.polygon([(29, 10), (32, 7), (31, 12)], fill=hexc("#e8dcc6"))
    d.rounded_rectangle([0, 4, 9, 14], 4, fill=hexc("#e8dcc6"))
    d.polygon([(2, 14), (5, 14), (3, 19)], fill=hexc("#c9b79c"))  # barba
    d.line([(5, 4), (8, 0)], fill=hexc("#8a7a6a"), width=2)
    d.line([(8, 5), (11, 1)], fill=hexc("#8a7a6a"), width=2)
    d.point((3, 8), fill=INK)
    d.polygon([(8, 6), (12, 8), (9, 10)], fill=hexc("#d9c9ae"))


def a_oveja(d, f, w, h):
    legs(d, (9, 12, 24, 27), 20, 28, hexc("#3d3554"), f, 2)
    for (x, y, r) in ((10, 10, 6), (17, 8, 6), (24, 9, 6), (29, 12, 5), (14, 15, 6), (22, 15, 6), (28, 17, 4), (8, 16, 4)):
        d.ellipse([x - r, y - r, x + r, y + r], fill=hexc("#fbf8f2"))
    for (x, y) in ((12, 9), (20, 7), (26, 12), (18, 15)):
        d.point((x, y), fill=hexc("#e4ddd0"))
    d.rounded_rectangle([0, 7, 8, 16], 3, fill=hexc("#3d3554"))
    d.ellipse([1, 4, 9, 9], fill=hexc("#fbf8f2"))
    d.point((3, 11), fill=hexc("#fffaf2"))
    d.polygon([(7, 9), (11, 11), (8, 12)], fill=hexc("#3d3554"))


def a_perro(d, f, w, h):
    legs(d, (7, 10, 19, 22), 16, 23, hexc("#8a5a35"), f, 2)
    d.rounded_rectangle([5, 9, 24, 18], 4, fill=hexc("#b8804a"))
    d.line([(24, 11), (28, 5 + (2 if f else 0))], fill=hexc("#b8804a"), width=3)
    d.rounded_rectangle([0, 3, 10, 12], 3, fill=hexc("#b8804a"))
    d.rounded_rectangle([0, 8, 5, 12], 2, fill=hexc("#e8c69a"))
    d.point((0, 8), fill=INK)
    d.point((3, 6), fill=INK)
    d.polygon([(6, 3), (10, 3), (9, 10)], fill=hexc("#7a4a2a"))  # oreja
    d.rectangle([7, 12, 12, 13], fill=hexc("#d6455a"))  # collar


def a_gato(d, f, w, h):
    legs(d, (6, 9, 16, 19), 14, 20, hexc("#e0953a"), f, 2)
    d.rounded_rectangle([4, 8, 21, 16], 4, fill=hexc("#f0a04a"))
    for x in (9, 13, 17):
        d.line([(x, 8), (x - 1, 12)], fill=hexc("#c9702f"))
    d.line([(21, 10), (23, 3)], fill=hexc("#f0a04a"), width=2)
    d.point((23, 2), fill=hexc("#c9702f"))
    d.rounded_rectangle([0, 3, 9, 11], 3, fill=hexc("#f0a04a"))
    d.polygon([(1, 4), (2, 0), (4, 3)], fill=hexc("#f0a04a"))
    d.polygon([(6, 3), (8, 0), (9, 4)], fill=hexc("#f0a04a"))
    d.point((2, 6), fill=hexc("#3fa34d"))
    d.point((5, 6), fill=hexc("#3fa34d"))
    d.point((3, 8), fill=hexc("#e98f9c"))


animal("gallina", 22, 21, a_gallina)
animal("pato", 22, 21, a_pato)
animal("vaca", 41, 32, a_vaca)
animal("cabra", 34, 29, a_cabra)
animal("oveja", 36, 30, a_oveja)
animal("perro", 30, 25, a_perro)
animal("gato", 26, 22, a_gato)



# ════════════════════ mina ════════════════════
# Pisos de cueva por zona (tierra, hielo, lava), paredes de roca, rocas con
# minerales y gemas, la entrada con la herrería y el gremio, y los monstruos.


def p_cave(dark, light, n, seed, crack=None):
    import random

    def pat(d, c):
        rnd = random.Random(seed)
        for _ in range(n):
            x, y = rnd.randrange(TW), rnd.randrange(TH)
            col = hexc(dark if rnd.random() < 0.6 else light)
            d.rectangle([x, y, x + rnd.choice((0, 1, 1, 2)), y + rnd.choice((0, 0, 1))], fill=col)
        if crack:
            for _ in range(3):
                x, y = rnd.randrange(8, TW - 8), rnd.randrange(6, TH - 6)
                pts = [(x, y)]
                for _ in range(4):
                    x += rnd.choice((-3, -2, 2, 3))
                    y += rnd.choice((-1, 0, 1))
                    pts.append((x, y))
                d.line(pts, fill=hexc(crack))

    return pat


def cave_floor(name, base, dark, light, seed, pebbles=12, crack=None, moss=None):
    """Piso de cueva: tierra con manchas suaves, piedritas y grietas (sin rejilla:
    casilla con casilla se ve como un solo suelo)"""
    import math

    b = hexc(base)
    tex = Image.new("RGBA", (TW, TH), b)
    px = tex.load()
    rnd = random.Random(seed)
    # Manchas grandes que se repiten igual en cada orilla (empatan con la vecina)
    for y in range(TH):
        for x in range(TW):
            u, v = x / TW * 2 * math.pi, y / TH * 2 * math.pi
            n = math.sin(u + seed) * 0.5 + math.sin(v * 2 + u + seed * 2) * 0.35 + math.sin(u * 3 - v + seed) * 0.2
            if n > 0.45:
                px[x, y] = hexc(light) if (x + y) % 2 or n > 0.7 else b
            elif n < -0.5:
                px[x, y] = hexc(dark) if (x + y) % 2 or n < -0.75 else b
    d = ImageDraw.Draw(tex)
    for _ in range(pebbles):
        x, y = rnd.randrange(4, TW - 4), rnd.randrange(3, TH - 3)
        c = shade(b, rnd.choice((0.7, 0.8, 1.2, 1.3)))
        if rnd.random() < 0.5:
            d.point((x, y), fill=c)
        else:
            d.rectangle([x, y, x + 1, y], fill=c)
            d.point((x, y + 1), fill=shade(b, 0.6))
    if crack:
        for _ in range(2):
            x, y = rnd.randrange(14, TW - 14), rnd.randrange(8, TH - 8)
            pts = [(x, y)]
            for _ in range(4):
                x += rnd.choice((-3, -2, 2, 3))
                y += rnd.choice((-1, 0, 1))
                pts.append((x, y))
            d.line(pts, fill=hexc(crack))
    if moss:
        for _ in range(3):
            x, y = rnd.randrange(12, TW - 12), rnd.randrange(6, TH - 6)
            for k in range(6):
                d.point((x + rnd.randrange(-3, 4), y + rnd.randrange(-2, 2)), fill=hexc(rnd.choice(moss)))
    out = Image.new("RGBA", (TW, TH), (0, 0, 0, 0))
    out.paste(tex, (0, 0), diamond_mask())
    save(out, name)


cave_floor("floor_cave", "#6a5644", "#5a4838", "#7a6450", 3, 10)
cave_floor("floor_cave2", "#675341", "#55432f", "#7c6650", 5, 22, "#4a3a2c", ("#5f7a3a", "#4e6a30"))
cave_floor("floor_ice", "#9cbfd6", "#88acc4", "#b4d4e6", 7, 8)
cave_floor("floor_ice2", "#98bbd2", "#80a4bc", "#cfe6f2", 9, 14, "#e8f6fb")
cave_floor("floor_magma", "#3a2f35", "#2e252a", "#463a40", 11, 14)
cave_floor("floor_magma2", "#372c32", "#2a2126", "#43363c", 13, 12, "#ff7a2a")


def lava_tile(name, phase):
    import random

    base = hexc("#ff6a1f")
    tex = Image.new("RGBA", (TW, TH), base)
    d = ImageDraw.Draw(tex)
    rnd = random.Random(21)
    for k in range(14):
        x, y = rnd.randrange(TW), rnd.randrange(TH)
        x = (x + phase * 5) % TW
        r = rnd.choice((2, 3, 4))
        d.ellipse([x - r, y - r // 2, x + r, y + r // 2], fill=hexc(("#ffd23a", "#ff9a2a", "#e0451f")[k % 3]))
    out = Image.new("RGBA", (TW, TH), (0, 0, 0, 0))
    out.paste(tex, (0, 0), diamond_mask())
    save(out, name)


lava_tile("floor_lava", 0)
lava_tile("floor_lava2", 1)


def wall_block(name, col, top, vein=None, seed=1):
    """Pared de la cueva: un bloque de roca de una casilla con la cima irregular"""
    import random

    rnd = random.Random(seed)
    H = 46
    i = Iso(1, 1, H)
    c = hexc(col)
    i.box(0, 0, 0, 1, 1, H - 8, c, outline=False)
    # Cima con bultos
    for k in range(5):
        x, y = 0.15 + rnd.random() * 0.55, 0.15 + rnd.random() * 0.55
        i.box(x, y, H - 10, 0.3, 0.3, 4 + rnd.randrange(6), shade(c, 1.05 + rnd.random() * 0.1), outline=False)
    i.flat([(0, 0, H - 8), (1, 0, H - 8), (1, 1, H - 8), (0, 1, H - 8)], hexc(top))
    for k in range(4):
        x, y = 0.1 + rnd.random() * 0.7, 0.1 + rnd.random() * 0.7
        i.box(x, y, H - 8, 0.22, 0.22, 3 + rnd.randrange(5), shade(hexc(top), 0.95 + rnd.random() * 0.15), outline=False)
    # Grietas y piedritas en los lados
    dr = i.dr
    for k in range(10):
        z = rnd.randrange(4, H - 12)
        if rnd.random() < 0.5:
            a, b = i.p(rnd.random(), 1, z), i.p(rnd.random(), 1, z - rnd.randrange(2, 6))
        else:
            a, b = i.p(1, rnd.random(), z), i.p(1, rnd.random(), z - rnd.randrange(2, 6))
        dr.line([a, b], fill=shade(c, 0.55))
    if vein:
        for k in range(3):
            z = rnd.randrange(8, H - 14)
            u = rnd.random()
            pts = [i.p(u, 1, z)]
            for _ in range(3):
                u = max(0.05, min(0.95, u + (rnd.random() - 0.5) * 0.3))
                z -= rnd.randrange(2, 5)
                pts.append(i.p(u, 1, z))
            dr.line(pts, fill=hexc(vein))
    # Borde de abajo oscuro (asienta el bloque en el piso)
    dr.line([i.p(0, 1, 0), i.p(1, 1, 0), i.p(1, 0, 0)], fill=shade(c, 0.4))
    save(i.img, name)



# ── paredes de la cueva (estilo Stardew / RPG japonés) ──
# En vez de bloques sueltos: acantilados de roca en capas a lo largo del borde de
# atrás del piso (las caras siguen las mismas franjas, así que casilla con
# casilla se ven como una sola pared), un bordito bajo de piedras en el borde de
# adelante (para no taparte) y oscuridad más allá.

CLIFF_H = 60
LIP_H = 12
CAVE_PAL = {
    "t": dict(bands=["#76593f", "#6a4f39", "#7d6047", "#634a35", "#6f5540"], mortar="#2b1e15", cap="#3d2f25", capd="#2f241c", rim="#9a7a58", deco="moss", void="#17110d"),
    "h": dict(bands=["#86a6c2", "#7898b5", "#8fb0ca", "#6e8eab", "#7f9fbc"], mortar="#34475e", cap="#c9dbe8", capd="#a9c0d2", rim="#f4fbff", deco="snow", void="#0f1620"),
    "l": dict(bands=["#3f3339", "#372c32", "#463940", "#30262b", "#3b2f35"], mortar="#170f12", cap="#2a2125", capd="#211a1d", rim="#5a4a50", deco="ember", void="#150c0f"),
}
BANDS = [0, 11, 23, 36, 48, 61]


def _hash(*v):
    h = 2166136261
    for x in v:
        h = ((h ^ (int(x) & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    return h


_STONES = {}


def _stones(seed, H, letter):
    """Piedras de la cara del acantilado: centros repartidos (con copias a los lados
    para que la piedra siga en la casilla vecina). Cerca de las orillas son las
    mismas en todas las variantes: así cualquier casilla empata con cualquiera."""
    key = (seed, H, letter)
    if key in _STONES:
        return _STONES[key]
    pts = []
    edge = random.Random(_hash(*[ord(ch) for ch in letter], 99))
    inner = random.Random(seed)
    rows = int(H / 10) + 1
    for r in range(rows + 1):
        z = (r + 0.5) * 10
        cols = 4
        for c in range(cols):
            u = (c + 0.5) / cols
            near_edge = u < 0.2 or u > 0.8
            rr = edge if near_edge else inner
            pu = u + rr.uniform(-0.09, 0.09)
            pz = z + rr.uniform(-3.5, 3.5)
            if near_edge:
                pu = (c + 0.5) / cols + edge.uniform(-0.05, 0.05)
            pts.append((pu, pz, rr.randrange(5)))
    full = []
    for pu, pz, t in pts:
        for off in (-1, 0, 1):
            full.append((pu + off, pz, t))
    _STONES[key] = full
    return full


def rock_face(u, z, seed, pal, light, band_top=None, H=60, letter="t"):
    """Color de un punto de la cara de roca: piedras irregulares (como en los RPG)"""
    pts = _stones(seed, H, letter)
    best = (1e9, None)
    second = 1e9
    for pu, pz, t in pts:
        du = (u - pu) * 32
        dz = (z - pz) * 1.25
        d = du * du + dz * dz
        if d < best[0]:
            second = best[0]
            best = (d, (pu, pz, t))
        elif d < second:
            second = d
    d1 = best[0] ** 0.5
    d2 = second ** 0.5
    pu, pz, t = best[1]
    base = hexc(pal["bands"][t % len(pal["bands"])])
    gap = d2 - d1
    if gap < 1.2:
        m = hexc(pal["mortar"])
        if pal["deco"] == "ember" and _hash(int(pu * 100), int(pz)) % 5 == 0:
            return hexc("#e0541e") if _hash(int(u * 64), int(z)) % 3 else hexc("#ffb03a")
        return shade(m, light + 0.1)
    above = z > pz
    f = light * (0.78 + 0.3 * min(1.0, z / max(1, H)))
    if gap < 2.6:
        f *= 1.2 if above else 0.82
    else:
        f *= 1.0 + max(-0.12, min(0.12, (z - pz) / 40.0 - (u - pu) * 0.6))
    n = _hash(int(u * 64), int(z), seed) % 100
    if n < 6:
        f *= 0.86
    elif n > 95:
        f *= 1.1
    return shade(base, f)


def cave_cap(img, H, pal, seed, low=False):
    """Tapa de arriba: roca oscura con orilla clara (musgo, nieve o brasas)"""
    import math

    dr = ImageDraw.Draw(img)
    rnd = random.Random(seed * 13 + 1)
    cap, capd, rim = hexc(pal["cap"]), hexc(pal["capd"]), hexc(pal["rim"])
    px = img.load()
    for sy in range(0, TH + 1):
        for sx in range(TW):
            # Dentro del rombo de arriba (z = H)
            dx = abs(sx + 0.5 - HALF_W) / HALF_W
            dy = abs(sy + 0.5 - HALF_H) / HALF_H
            if dx + dy > 1.0:
                continue
            n = _hash(sx // 2, sy // 2, seed) % 100
            col = cap if n > 30 else capd
            # La orilla de adelante (lados de abajo del rombo) más clara
            front = sy > HALF_H - 1 and dx + dy > 0.78
            if front:
                col = rim if (pal["deco"] != "ember") else shade(rim, 1.0)
            px[sx, sy] = col
    # Detalles en la orilla: musgo, nieve con carámbanos o brasas
    for k in range(9 if not low else 6):
        t = rnd.random()
        left = rnd.random() < 0.5
        if left:
            x = int(t * HALF_W)
            y = int(HALF_H + t * HALF_H) - 1
        else:
            x = int(HALF_W + t * HALF_W)
            y = int(TH - t * HALF_H) - 1
        if pal["deco"] == "moss":
            c = hexc(rnd.choice(["#5f7a3a", "#7a9a48", "#4e6a30"]))
            dr.ellipse([x - 3, y - 2, x + 3, y + 2], fill=c)
            dr.point((x, y - 2), fill=hexc("#9cbc5a"))
        elif pal["deco"] == "snow":
            dr.ellipse([x - 4, y - 2, x + 4, y + 2], fill=hexc("#ffffff"))
            if not low and rnd.random() < 0.6:
                L = 3 + rnd.randrange(6)
                dr.polygon([(x - 1, y + 1), (x + 2, y + 1), (x, y + 1 + L)], fill=hexc("#d8f0ff"))
        else:
            c = hexc(rnd.choice(["#ff6a1f", "#ffb03a", "#e0451f"]))
            dr.rectangle([x, y, x + 1, y], fill=c)
    # Piedritas encima
    for k in range(4):
        x = HALF_W + rnd.randrange(-18, 18)
        y = HALF_H + rnd.randrange(-6, 6)
        c = shade(cap, 1.25)
        dr.ellipse([x - 2, y - 1, x + 2, y + 1], fill=c)
        dr.point((x - 1, y - 1), fill=shade(cap, 1.5))


def cave_block(name, letter, H, seed, low=False):
    pal = CAVE_PAL[letter]
    img = Image.new("RGBA", (TW, TH + H), (0, 0, 0, 0))
    px = img.load()
    tops = BANDS if not low else [0, H + 1]
    for sy in range(TH + H):
        for sx in range(TW):
            if sx < HALF_W:
                # Cara izquierda (mira hacia abajo-izquierda: la más iluminada)
                u = (sx + 0.5) / HALF_W
                z = (u + 1) * HALF_H + H - (sy + 0.5)
                light = 0.92
            else:
                v = (TW - sx - 0.5) / HALF_W
                u = 1 - v
                z = (1 + v) * HALF_H + H - (sy + 0.5)
                light = 0.68
            if z < 0 or z > H:
                continue
            px[sx, sy] = rock_face(u, z, seed + (0 if sx < HALF_W else 101), pal, light, tops, H, letter + ("l" if sx < HALF_W else "r"))
    # Tapa (encima de las caras)
    top = Image.new("RGBA", (TW, TH + 1), (0, 0, 0, 0))
    cave_cap(top, H, pal, seed, low)
    img.alpha_composite(top, (0, 0))
    # Sombra suave abajo (asienta la pared en el piso) y la arista del frente
    dr = ImageDraw.Draw(img)
    dr.line([(HALF_W, TH + H - 1), (HALF_W, TH)], fill=shade(hexc(pal["mortar"]), 1.1))
    for k in range(3):
        a = 90 - k * 30
        dr.line([(0, HALF_H + H - k), (HALF_W, TH + H - 1 - k)], fill=(0, 0, 0, a))
        dr.line([(HALF_W, TH + H - 1 - k), (TW - 1, HALF_H + H - k)], fill=(0, 0, 0, a))
    # Escombro al pie (solo en las paredes altas)
    if not low:
        rnd = random.Random(seed * 7)
        for k in range(5):
            t = rnd.random()
            if rnd.random() < 0.5:
                x, y = int(t * HALF_W), int(HALF_H + t * HALF_H) + H - 2
            else:
                x, y = int(HALF_W + t * HALF_W), int(TH - t * HALF_H) + H - 2
            c = hexc(pal["bands"][k % len(pal["bands"])])
            dr.ellipse([x - 3, y - 2, x + 3, y + 1], fill=shade(c, 0.85))
            dr.point((x - 1, y - 2), fill=shade(c, 1.2))
    save(img, name)


def cave_void(name, letter):
    pal = CAVE_PAL[letter]
    base = hexc(pal["void"])
    tex = Image.new("RGBA", (TW, TH), base)
    d = ImageDraw.Draw(tex)
    rnd = random.Random(3)
    for _ in range(30):
        x, y = rnd.randrange(TW), rnd.randrange(TH)
        d.point((x, y), fill=shade(base, 1.35 if rnd.random() < 0.5 else 0.7))
    out = Image.new("RGBA", (TW, TH), (0, 0, 0, 0))
    out.paste(tex, (0, 0), diamond_mask())
    save(out, name)


import random

for letter in "thl":
    for v in range(4):
        cave_block(f"mn_cliff_{letter}_{v}", letter, (CLIFF_H, CLIFF_H + 6, CLIFF_H - 4, CLIFF_H + 2)[v], 11 + v * 17 + ord(letter))
    for v in range(2):
        cave_block(f"mn_lip_{letter}_{v}", letter, LIP_H, 5 + v * 23 + ord(letter), low=True)
    cave_void(f"mn_void_{letter}", letter)
# Lo de antes (por si alguien lo personalizó): el bloque viejo sigue como respaldo
wall_block("mn_wall_t", "#5d4a3a", "#6e5a48", seed=3)
wall_block("mn_wall_h", "#7c9cb4", "#b4d4e6", seed=5)
wall_block("mn_wall_l", "#2f262b", "#3e3238", "#ff6a1f", seed=7)


def rock_shape(i, col, seed, h=22, spots=None, spot_n=0, gem=None):
    """Roca: bloques de piedra amontonados, con manchas de mineral o una gema"""
    import random

    rnd = random.Random(seed)
    c = hexc(col)
    blob(i, 0.5, 0.52, 0, h, 0.4, col, 10)
    blob(i, 0.32 + rnd.random() * 0.1, 0.62, 0, h * 0.6, 0.22, "#" + "".join(f"{int(v * 0.9):02x}" for v in c[:3]), 8)
    blob(i, 0.66, 0.4 + rnd.random() * 0.1, 0, h * 0.7, 0.2, "#" + "".join(f"{min(255, int(v * 1.08)):02x}" for v in c[:3]), 8)
    if spots:
        for k in range(spot_n):
            x, y = 0.25 + rnd.random() * 0.45, 0.3 + rnd.random() * 0.4
            z = rnd.randrange(4, max(5, int(h * 0.8)))
            i.box(x, y, z, 0.09, 0.09, 3, hexc(spots[k % len(spots)]), outline=False)
    if gem:
        import math

        for k, (x, y, hh) in enumerate(((0.5, 0.45, 12), (0.42, 0.52, 8), (0.58, 0.55, 7))):
            gc = hexc(gem)
            i.box(x - 0.05, y - 0.05, h - 4, 0.1, 0.1, hh, shade(gc, 1.0 + 0.1 * k))
            i.flat([(x - 0.05, y - 0.05, h - 4 + hh), (x + 0.05, y - 0.05, h - 4 + hh), (x, y, h + hh + 2)], shade(gc, 1.3))


def boulder_img(col, seed, h=22, spots=None, n=0, gem=None, style=None, mirror=False):
    """Roca de la mina en pixel art: tres bultos con caras (luz de arriba a la
    izquierda), contorno oscuro, grietas y vetas de mineral que brillan"""
    import math

    W, H = 64, 72
    gx, gy = 32, 56  # centro de la casilla en el piso
    rnd = random.Random(seed)
    base = hexc(col)
    tones = [shade(base, f) for f in (0.5, 0.66, 0.82, 0.98, 1.14, 1.3)]
    lumps = []
    big = 15 + h * 0.18
    lumps.append((gx + rnd.uniform(-2, 2), gy - h * 0.45, big + 2, h * 0.62 + 6, 1.0))
    lumps.append((gx - 9 + rnd.uniform(-2, 2), gy - h * 0.18 + 2, big * 0.62, h * 0.38 + 4, 0.8))
    lumps.append((gx + 10 + rnd.uniform(-2, 2), gy - h * 0.22 + 3, big * 0.58, h * 0.36 + 4, 0.75))
    lumps.sort(key=lambda L: L[1])
    L = (-0.55, -0.75, 0.55)
    ln = math.sqrt(sum(v * v for v in L))
    L = tuple(v / ln for v in L)
    owner = [[-1] * W for _ in range(H)]
    tone = [[0] * W for _ in range(H)]
    for k, (cx, cy, rx, ry, sc) in enumerate(lumps):
        jit = [rnd.uniform(-0.12, 0.12) for _ in range(7)]
        for y in range(H):
            for x in range(W):
                nx = (x + 0.5 - cx) / rx
                ny = (y + 0.5 - cy) / ry
                # Bordes chuecos (no un óvalo perfecto)
                a = math.atan2(ny, nx)
                wob = 1 + 0.08 * math.sin(a * 3 + seed) + 0.05 * math.sin(a * 5 + k)
                d = (nx * nx + ny * ny) / (wob * wob)
                if d > 1:
                    continue
                z = math.sqrt(max(0.0, 1 - d))
                sec = int((a + math.pi) / (2 * math.pi / 7)) % 7
                inten = nx * L[0] + ny * L[1] + z * L[2] + jit[sec]
                owner[y][x] = k
                tone[y][x] = max(0, min(5, int((inten + 0.25) * 4.2)))
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = img.load()
    # Sombra en el piso
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([gx - 22, gy - 7, gx + 22, gy + 6], fill=(10, 6, 8, 70))
    img.alpha_composite(sh)
    outline = shade(base, 0.32)
    for y in range(H):
        for x in range(W):
            k = owner[y][x]
            if k < 0:
                continue
            edge = any(not (0 <= x + dx < W and 0 <= y + dy < H) or owner[y + dy][x + dx] < 0 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            if edge:
                px[x, y] = outline
                continue
            # Entre bulto y bulto: grieta oscura
            if y + 1 < H and owner[y + 1][x] not in (k, -1) or x + 1 < W and owner[y][x + 1] not in (k, -1):
                px[x, y] = tones[0]
                continue
            t = tone[y][x]
            # Tramado entre tonos (se ve pixel art, no degradado)
            if (x + y) % 2 and _hash(x, y, seed) % 3 == 0:
                t = max(0, t - 1)
            px[x, y] = tones[t]
    dr = ImageDraw.Draw(img)
    # Grietas
    for _ in range(2):
        x = int(gx + rnd.uniform(-10, 8))
        y = int(gy - h * 0.5 + rnd.uniform(-4, 6))
        pts = [(x, y)]
        for _ in range(3):
            x += rnd.choice((-2, -1, 1, 2))
            y += rnd.choice((1, 2))
            pts.append((x, y))
        if all(0 <= a < W and 0 <= b < H and owner[b][a] >= 0 for a, b in pts):
            dr.line(pts, fill=tones[0])
    # Estilo de la zona
    if style == "ice":
        for _ in range(5):
            x, y = int(gx + rnd.uniform(-12, 8)), int(gy - h * 0.6 + rnd.uniform(-6, 4))
            if 0 <= y < H and owner[y][x] >= 0:
                dr.line([(x, y), (x + 2, y)], fill=hexc("#ffffff"))
    if style == "lava":
        for _ in range(3):
            x, y = int(gx + rnd.uniform(-10, 10)), int(gy - h * 0.3 + rnd.uniform(-4, 6))
            pts = [(x, y), (x + rnd.choice((-2, 2)), y + 2), (x + rnd.choice((-1, 1)), y + 4)]
            if all(0 <= a < W and 0 <= b < H and owner[b][a] >= 0 for a, b in pts):
                dr.line(pts, fill=hexc("#ff6a1f"))
    # Vetas de mineral: racimos de cristalitos con brillo
    if spots:
        tries = 0
        placed = 0
        while placed < n and tries < 200:
            tries += 1
            x, y = int(gx + rnd.uniform(-15, 15)), int(gy - rnd.uniform(4, h + 8))
            if not (1 <= x < W - 2 and 1 <= y < H - 2) or owner[y][x] < 0 or owner[y + 1][x + 1] < 0 or tone[y][x] < 2:
                continue
            c = hexc(spots[placed % len(spots)])
            dr.rectangle([x, y, x + 1, y + 1], fill=c)
            dr.point((x + 2, y + 1), fill=shade(c, 0.7))
            dr.point((x, y + 2), fill=shade(c, 0.7))
            dr.point((x, y), fill=shade(c, 1.4))
            placed += 1
    if gem:
        gc = hexc(gem)
        top = min((y for y in range(H) for x in range(W) if owner[y][x] >= 0), default=30)
        for k, (ox, hh, w) in enumerate(((0, 13, 4), (-6, 9, 3), (6, 8, 3))):
            x = gx + ox
            y = top + 6 + abs(ox) // 2
            dr.polygon([(x - w, y), (x + w, y), (x + 1, y - hh), (x - 1, y - hh)], fill=shade(gc, 1.0 - k * 0.08))
            dr.line([(x - 1, y - 1), (x - 1, y - hh + 2)], fill=shade(gc, 1.5))
            dr.polygon([(x - w, y), (x - w - 1, y + 1), (x + w + 1, y + 1), (x + w, y)], fill=outline)
    if mirror:
        img = img.transpose(Image.FLIP_LEFT_RIGHT)
    return img


def _hull(pts):
    pts = sorted(set(pts))
    if len(pts) < 3:
        return pts
    def cr(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 0:
            up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]


def _mix(a, b, t):
    return tuple(int(a[k] + (b[k] - a[k]) * t) for k in range(3)) + (255,)


def gem_ramp(col, style=None):
    """Rampa de 6 tonos con cambio de matiz: sombras frías (azul), luces cálidas o heladas"""
    c = hexc(col)[:3]
    cool = (34, 36, 72) if style != "lava" else (40, 18, 30)
    warm = (255, 246, 220) if style is None else ((236, 250, 255) if style == "ice" else (255, 214, 170))
    return [
        _mix(c, cool, 0.82),  # contorno
        _mix(c, cool, 0.56),
        _mix(c, cool, 0.3),
        c + (255,),
        _mix(c, warm, 0.4),
        _mix(c, warm, 0.72),
    ]


def _outline_layer(layer, col):
    """Contorno de 1 px por fuera de lo dibujado (y 2 px abajo, como en los RPG)"""
    W, H = layer.size
    a = layer.getchannel("A").load()
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    o = out.load()
    for y in range(H):
        for x in range(W):
            if a[x, y]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (0, -2)):
                X, Y = x + dx, y + dy
                if 0 <= X < W and 0 <= Y < H and a[X, Y]:
                    o[x, y] = col
                    break
    out.alpha_composite(layer)
    return out


def _chunk(W, H, cx, cy, rx, ry, rnd, tones, style, moss=None):
    """Un pedazo de roca facetado: cara de arriba plana y clara, biseles alrededor
    con tono según hacia dónde miran, aristas con brillo"""
    import math

    n = rnd.randint(7, 9)
    off = rnd.uniform(0, 6.28)
    pts = []
    for k in range(n):
        ang = off + k * 2 * math.pi / n + rnd.uniform(-0.25, 0.25)
        r = rnd.uniform(0.86, 1.05)
        x = cx + math.cos(ang) * rx * r
        y = cy + math.sin(ang) * ry * r
        y = min(y, cy + ry * 0.62)  # base plana sobre el piso
        pts.append((round(x), round(y)))
    hull = _hull(pts)
    # Cara de arriba: el mismo contorno encogido y subido hacia la luz
    tx, ty = cx - rx * 0.1, cy - ry * 0.34
    sc = rnd.uniform(0.46, 0.58)
    inner = [(round(tx + (x - cx) * sc * rnd.uniform(0.9, 1.08)), round(ty + (y - cy) * sc * 0.8)) for x, y in hull]
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(layer)
    L = (-0.55, -0.83)
    m = len(hull)
    ridge = []
    for k in range(m):
        a0, a1 = hull[k], hull[(k + 1) % m]
        b0, b1 = inner[k], inner[(k + 1) % m]
        ex, ey = (a0[0] + a1[0]) / 2 - cx, (a0[1] + a1[1]) / 2 - cy
        ln = math.hypot(ex, ey) or 1
        d = (ex * L[0] + ey * L[1]) / ln
        t = 3 if d > 0.45 else (2 if d > -0.2 else 1)
        if ey > ry * 0.35 and t > 1:
            t -= 1  # lo que mira al frente/abajo va en sombra
        dr.polygon([a0, a1, b1, b0], fill=tones[t])
        ridge.append((b0, a0, d))
    top = 4 if rnd.random() < 0.75 else 3
    dr.polygon(inner, fill=tones[top])
    # Aristas: líneas claras del lado de la luz, oscuras del lado de la sombra
    for b0, a0, d in ridge:
        if d > 0.1:
            dr.line([b0, a0], fill=tones[4])
        elif d < -0.5:
            dr.line([b0, a0], fill=tones[1])
    for k in range(m):
        b0, b1 = inner[k], inner[(k + 1) % m]
        mx, my = (b0[0] + b1[0]) / 2 - tx, (b0[1] + b1[1]) / 2 - ty
        if mx * L[0] + my * L[1] > 0:
            dr.line([b0, b1], fill=tones[5])
        else:
            dr.line([b0, b1], fill=tones[2])
    # Reflejo de borde arriba a la izquierda
    px = layer.load()
    a = layer.getchannel("A").load()
    for y in range(1, H):
        for x in range(1, W):
            if a[x, y] and (not a[x - 1, y] or not a[x, y - 1]) and (x - cx) * L[0] + (y - cy) * L[1] > 0:
                px[x, y] = tones[5] if px[x, y][:3] == tones[4][:3] else tones[4]
    # Musgo / nieve / brasas arriba
    if moss:
        mc = [hexc(c) for c in moss]
        mx0 = round(tx + rnd.uniform(-rx * 0.35, rx * 0.1))
        my0 = round(ty - ry * 0.12)
        mw, mh = rx * rnd.uniform(0.45, 0.7), ry * rnd.uniform(0.28, 0.4)
        for y in range(H):
            for x in range(W):
                if not a[x, y]:
                    continue
                dx, dy = (x - mx0) / mw, (y - my0) / mh
                wob = 1 + 0.25 * math.sin(x * 1.3 + y * 0.7)
                if dx * dx + dy * dy < wob:
                    below = (dx * dx + (dy + 1 / mh) ** 2) >= 1 + 0.25 * math.sin(x * 1.3 + (y + 1) * 0.7)
                    if below:
                        px[x, y] = mc[2]
                    elif dy < -0.3 and dx < 0.2:
                        px[x, y] = mc[0]
                    else:
                        px[x, y] = mc[1]
                    # gotitas de musgo que cuelgan
                if 0 < dx * dx + dy * dy - wob < 0.35 and dy > 0.2 and _hash(x, y, 9) % 4 == 0 and a[x, y]:
                    px[x, y] = mc[2]
    if style == "lava":
        # Grietas encendidas sobre las caras de sombra
        for _ in range(2):
            x, y = round(cx + rnd.uniform(0, rx * 0.5)), round(cy + rnd.uniform(-ry * 0.1, ry * 0.3))
            pts = [(x, y)]
            for _ in range(3):
                x += rnd.choice((-1, 1))
                y += rnd.choice((1, 2))
                pts.append((x, y))
            if all(0 <= p[0] < W and 0 <= p[1] < H and a[p[0], p[1]] for p in pts):
                dr.line(pts, fill=hexc("#ff7a1f"))
                dr.point(pts[0], fill=hexc("#ffd36a"))
    return _outline_layer(layer, tones[0]), hull


def _crystal(img, x, y, hh, w, lean, ca, cb, out):
    """Cristal de prisma (como los de las cuevas de los RPG): mitad clara, mitad
    con el otro color, línea de brillo y contorno"""
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(lay)
    tipx = x + lean
    sh = y - hh + w + 1
    L = [(x - w, y), (x - w + lean * 0.7, sh), (tipx, y - hh), (x + lean, y)]
    R = [(x + lean, y), (tipx, y - hh), (x + w + lean * 0.7, sh), (x + w, y)]
    dr.polygon([(round(a), round(b)) for a, b in L], fill=ca)
    dr.polygon([(round(a), round(b)) for a, b in R], fill=cb)
    dr.line([(round(x - w + 1 + lean * 0.5), y - 2), (round(x - w + 1 + lean * 0.7), round(sh))], fill=(255, 255, 255, 255))
    dr.point((round(tipx), y - hh + 1), fill=(255, 255, 255, 255))
    img.alpha_composite(_outline_layer(lay, out))


def _nugget(dr, x, y, c, out):
    """Pepita de mineral incrustada: rombito con brillo y contorno"""
    hi = _mix(c[:3], (255, 255, 255), 0.6)
    lo = _mix(c[:3], (20, 20, 50), 0.38)
    dr.polygon([(x, y - 3), (x + 3, y), (x, y + 3), (x - 3, y)], fill=out)
    dr.polygon([(x, y - 2), (x + 2, y), (x, y + 2), (x - 2, y)], fill=c)
    dr.polygon([(x, y), (x + 2, y), (x, y + 2)], fill=lo)
    dr.line([(x - 1, y), (x, y - 1)], fill=hi)
    dr.point((x, y - 2), fill=(255, 255, 255, 255))


MOSS = {None: ("#a2c25a", "#6f9440", "#46652f"), "ice": ("#ffffff", "#dff2fb", "#9fc4dc"), "lava": None}


def boulder_img(col, seed, h=22, spots=None, n=0, gem=None, style=None, mirror=False, ring=None):
    """Roca para picar, estilo RPG: pedazos facetados con contorno azul oscuro,
    cara de arriba clara, musgo/nieve, piedritas alrededor y minerales o cristales"""
    W, H = 64, 72
    gx, gy = 32, 56
    rnd = random.Random(seed)
    tones = gem_ramp(col, style)
    out = tones[0]
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([gx - 21, gy - 6, gx + 21, gy + 6], fill=(8, 6, 16, 80))
    img.alpha_composite(sh)
    big = 13 + h * 0.3
    tall = 8 + h * 0.5
    parts = [(gx + rnd.uniform(-2, 2), gy - tall * 0.62, big, tall, True)]
    if h >= 22 or rnd.random() < 0.5:
        side = rnd.choice((-1, 1))
        parts.append((gx + side * (big * 0.72), gy - 5, big * 0.5, tall * 0.42, False))
    parts.sort(key=lambda P: P[1] + P[3] * 0.62)
    moss = MOSS.get(style) if (spots is None and not gem and not ring) or style == "ice" else None
    hulls = []
    for k, (cx, cy, rx, ry, main) in enumerate(parts):
        lay, hull = _chunk(W, H, cx, cy, rx, ry, rnd, tones, style, moss if (main and rnd.random() < (0.35 if style is None else 0.7)) else None)
        img.alpha_composite(lay)
        hulls.append((cx, cy, rx, ry))
    dr = ImageDraw.Draw(img)
    a = img.getchannel("A").load()
    # Piedritas sueltas al pie
    for _ in range(rnd.randint(2, 3)):
        side = rnd.choice((-1, 1))
        x = round(gx + side * rnd.uniform(big * 0.8, big * 1.15))
        y = round(gy + rnd.uniform(-2, 4))
        w = rnd.randint(2, 3)
        lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d2 = ImageDraw.Draw(lay)
        d2.polygon([(x - w, y), (x - w, y - 1), (x - 1, y - w), (x + w - 1, y - w), (x + w, y - 1), (x + w, y)], fill=tones[2])
        d2.line([(x - w + 1, y - w + 1), (x + w - 2, y - w + 1)], fill=tones[4])
        d2.line([(x - w, y), (x + w, y)], fill=tones[1])
        img.alpha_composite(_outline_layer(lay, out))
    dr = ImageDraw.Draw(img)
    a = img.getchannel("A").load()
    cx, cy, rx, ry = hulls[-1] if len(hulls) == 1 else max(hulls, key=lambda q: q[2])
    # Vetas de mineral: pepitas en las caras
    if spots:
        placed, tries = 0, 0
        pts = []
        while placed < n and tries < 400:
            tries += 1
            x = round(cx + rnd.uniform(-rx * 0.75, rx * 0.75))
            y = round(cy + rnd.uniform(-ry * 0.7, ry * 0.45))
            if not (3 <= x < W - 3 and 3 <= y < H - 3):
                continue
            if not all(a[x + dx, y + dy] for dx, dy in ((4, 0), (-4, 0), (0, 4), (0, -4))):
                continue
            if any(abs(x - p) + abs(y - q) < 8 for p, q in pts):
                continue
            pts.append((x, y))
            _nugget(dr, x, y, hexc(spots[placed % len(spots)]), out)
            placed += 1
    # Geoda: la roca partida muestra un anillo y cristales por dentro
    if ring:
        rc = hexc(ring)
        x, y = round(cx + rx * 0.08), round(cy - ry * 0.02)
        dr.ellipse([x - 9, y - 6, x + 9, y + 6], fill=out)
        dr.ellipse([x - 8, y - 5, x + 8, y + 5], fill=_mix(rc[:3], (255, 255, 255), 0.5))
        dr.ellipse([x - 6, y - 4, x + 6, y + 4], fill=_mix(rc[:3], (30, 20, 60), 0.55))
        hi = _mix(rc[:3], (255, 255, 255), 0.35)
        lo = _mix(rc[:3], (30, 20, 60), 0.2)
        # dientes de cristal en filas (triangulitos claro/oscuro)
        for row, yy in enumerate((y - 1, y + 2)):
            for k, xx in enumerate(range(x - 5 + row, x + 5, 3)):
                dr.polygon([(xx - 1, yy + 1), (xx + 1, yy + 1), (xx, yy - 2)], fill=hi)
                dr.line([(xx + 1, yy + 1), (xx, yy - 1)], fill=lo)
        dr.point((x - 3, y - 2), fill=(255, 255, 255, 255))
        dr.point((x + 2, y + 1), fill=(255, 255, 255, 255))
    # Cristales que salen de arriba
    if gem:
        cols = gem if isinstance(gem, (list, tuple)) else (gem,)
        ca = hexc(cols[0])
        top = min((yy for yy in range(H) for xx in range(W) if a[xx, yy] and abs(xx - cx) < 8), default=30)
        light = _mix(ca[:3], (255, 255, 255), 0.35)
        alt = hexc(cols[1]) if len(cols) > 1 else _mix(ca[:3], (60, 20, 90), 0.3)
        spec = ((-8, 10, 2, -3), (7, 9, 2, 3), (-3, 15, 3, -1), (3, 18, 3, 1)) if h >= 24 else ((-6, 9, 2, -2), (5, 8, 2, 2), (0, 15, 3, 0))
        hy = top + 7
        dr.ellipse([round(cx) - 9, hy - 2, round(cx) + 9, hy + 3], fill=out)
        dr.ellipse([round(cx) - 8, hy - 1, round(cx) + 8, hy + 2], fill=tones[1])
        for ox, hh, w, lean in spec:
            _crystal(img, round(cx + ox), hy + 1 + abs(ox) // 4, hh, w, lean, light, alt, out)
    if mirror:
        img = img.transpose(Image.FLIP_LEFT_RIGHT)
    return img


def rock(name, col, seed, h=22, spots=None, n=0, gem=None, style=None, ring=None):
    for r in range(4):
        save(boulder_img(col, seed * 31 + (r // 2) * 7, h, spots, n, gem, style, mirror=r % 2 == 1, ring=ring), f"{name}_{r}")


rock("mn_rock_t1", "#9a8670", 1, 18)
rock("mn_rock_t2", "#8a7864", 2, 25)
rock("mn_rock_h1", "#8fb2cc", 3, 20, None, 0, None, "ice")
rock("mn_rock_h2", "#7ea2c0", 4, 26, None, 0, None, "ice")
rock("mn_rock_l1", "#5a4a52", 5, 20, None, 0, None, "lava")
rock("mn_rock_l2", "#62525a", 6, 26, None, 0, None, "lava")
rock("mn_ore_carbon", "#7a7068", 7, 23, ("#26222a", "#34303a"), 6)
rock("mn_ore_cobre", "#8a7a68", 8, 23, ("#e8823e", "#f09a52"), 6)
rock("mn_ore_hierro", "#7c7480", 9, 23, ("#e4e8ee", "#c8d0dc"), 6)
rock("mn_ore_oro", "#76695a", 10, 23, ("#f6c93c", "#ffd95a"), 6)
rock("mn_ore_iridio", "#5a4c66", 11, 24, ("#b05ae0", "#d07aff"), 6)
rock("mn_gem", "#7e7488", 12, 20, None, 0, ("#7ae8ff", "#e07ad8"))
rock("mn_mystic", "#3a3048", 13, 27, ("#ff5a7a", "#ffd23a", "#5ae0a0", "#5aa8ff"), 6, ("#c890ff", "#5ae0e0"))
rock("mn_geode_t", "#a08e7a", 14, 21, ring="#c79ae8")
rock("mn_geode_h", "#94b6cc", 15, 21, style="ice", ring="#bff0ff")
rock("mn_geode_l", "#5a464c", 16, 21, style="lava", ring="#ff8a3a")


def f_mn_barrel(i, w, d, r):
    for k, z in enumerate(range(0, 30, 3)):
        rad = 0.3 + 0.04 * (1 - abs(z - 15) / 15)
        i.flat(circle(0.5, 0.5, rad, z, 16), shade(hexc("#9a6a3a"), 0.8 + 0.25 * k / 10))
    for z in (5, 24):
        i.flat(circle(0.5, 0.5, 0.33, z, 16), hexc("#5a5450"))
    i.flat(circle(0.5, 0.5, 0.3, 30, 16), hexc("#b07a4a"))
    i.flat(circle(0.5, 0.5, 0.06, 30.5, 8), hexc("#6a4628"))


def f_mn_crate(i, w, d, r):
    i.box(0.15, 0.15, 0, 0.7, 0.7, 26, hexc("#a8845a"))
    for z in (0, 22):
        i.box(0.13, 0.13, z, 0.74, 0.74, 4, hexc("#7a5a3a"), outline=False)
    i.flat([(0.15, 0.85, 4), (0.85, 0.85, 22), (0.85, 0.86, 22), (0.15, 0.86, 4)], hexc("#7a5a3a"))


furni("mn_barrel", 1, 1, 40, f_mn_barrel)
furni("mn_crate", 1, 1, 40, f_mn_crate)


def f_mn_torch(i, w, d, r):
    import math

    i.box(0.46, 0.46, 0, 0.08, 0.08, 40, hexc("#6b4a32"))
    i.box(0.42, 0.42, 38, 0.16, 0.16, 6, hexc("#4a3a2c"))
    if ON:
        for k, (col, h, rad) in enumerate((("#ff6a1f", 16, 0.12), ("#ffb03a", 12, 0.08), ("#ffe27a", 7, 0.04))):
            for j in range(5):
                a = j / 5 * math.tau + k
                i.flat([(0.5 + rad * math.cos(a), 0.5 + rad * math.sin(a), 44), (0.5 + rad * math.cos(a + 1.2), 0.5 + rad * math.sin(a + 1.2), 44), (0.5, 0.5, 44 + h)], hexc(col))


def f_mn_crystal(i, w, d, r):
    cols = ("#7ad6f0", "#a8ecff", "#5ab8e0") if ON else ("#6ab0c8", "#8ac8dc", "#4a98b8")
    for k, (x, y, h, s) in enumerate(((0.45, 0.45, 34, 0.12), (0.3, 0.6, 20, 0.09), (0.62, 0.62, 24, 0.1), (0.6, 0.35, 16, 0.08))):
        c = hexc(cols[k % 3])
        i.box(x - s / 2, y - s / 2, 0, s, s, h, c)
        i.flat([(x - s / 2, y - s / 2, h), (x + s / 2, y - s / 2, h), (x, y, h + 10)], shade(c, 1.25))


def f_mn_mushroom(i, w, d, r):
    for k, (x, y, h, rad, col) in enumerate(((0.45, 0.45, 14, 0.16, "#5ae0c0"), (0.65, 0.6, 9, 0.11, "#7ab0ff"), (0.32, 0.65, 7, 0.09, "#5ae0c0"))):
        i.box(x - 0.025, y - 0.025, 0, 0.05, 0.05, h, hexc("#e8e4d8"), outline=False)
        c = hexc(col if ON else "#5a8a80")
        for z in range(3):
            i.flat(circle(x, y, rad * (1 - z * 0.3), h + z * 2, 12), shade(c, 0.85 + z * 0.15))


def f_mn_ember(i, w, d, r):
    import random

    rnd = random.Random(4)
    for k in range(9):
        x, y = 0.25 + rnd.random() * 0.45, 0.25 + rnd.random() * 0.45
        col = ("#ff6a1f", "#ffb03a", "#e0451f") if ON else ("#3a2e33", "#4a3e42", "#2c2328")
        i.box(x, y, 0, 0.12, 0.12, 3 + rnd.randrange(4), hexc(col[k % 3]))


def f_mn_icicle(i, w, d, r):
    for x, y, h, s in ((0.5, 0.5, 46, 0.2), (0.32, 0.62, 26, 0.13), (0.66, 0.6, 20, 0.12)):
        c = hexc("#c4e4f4")
        for z in range(0, h, 2):
            rr = s * (1 - z / h) + 0.01
            i.flat(circle(x, y, rr, z, 8), shade(c, 0.8 + 0.4 * z / h))


def f_mn_bones(i, w, d, r):
    c = hexc("#efe6cf")
    i.box(0.25, 0.45, 0, 0.5, 0.06, 3, c)
    i.box(0.2, 0.42, 0, 0.08, 0.12, 4, c)
    i.box(0.72, 0.42, 0, 0.08, 0.12, 4, c)
    blob(i, 0.4, 0.68, 0, 10, 0.12, "#efe6cf", 8)
    i.box(0.36, 0.64, 7, 0.04, 0.04, 2, INK, outline=False)


def f_mn_cart(i, w, d, r):
    P, B, Fl = axes(i, r)
    for u in (0.12, 0.78):
        for v in (0.18, 0.72):
            B(u, v, 0, 0.1, 0.1, 6, hexc("#2a2629"))
    B(0.1, 0.15, 5, 0.8, 0.7, 18, hexc("#7a8088"))
    B(0.08, 0.13, 22, 0.84, 0.74, 3, hexc("#5a6068"), outline=False)
    for k, col in enumerate(("#e07a3a", "#8a7a68", "#f6c93c", "#7a6a5a")):
        blob(i, 0.3 + (k % 2) * 0.35, 0.35 + (k // 2) * 0.3, 20, 30, 0.14, col, 8)


def f_mn_up(i, w, d, r):
    """Escalera de mano para subir: se recarga en la pared de atrás"""
    c = hexc("#9a6a3a")
    for u in (0.3, 0.7):
        i.box(u - 0.04, 0.15, 0, 0.08, 0.08, 70, c)
    for z in range(8, 68, 10):
        i.box(0.3, 0.17, z, 0.4, 0.05, 3, shade(c, 1.1), outline=False)
    i.flat([(0.1, 0.1, 0.3), (0.9, 0.1, 0.3), (0.9, 0.9, 0.3), (0.1, 0.9, 0.3)], (40, 30, 26, 90))


def hole(i, ladder):
    # Hoyo oscuro con orilla de piedras
    i.flat(circle(0.5, 0.5, 0.42, 0.2, 18), hexc("#3a2e28"))
    i.flat(circle(0.5, 0.5, 0.34, 0.4, 18), hexc("#0e0a0c"))
    for k in range(10):
        import math

        a = k / 10 * math.tau
        i.box(0.5 + 0.4 * math.cos(a) - 0.05, 0.5 + 0.4 * math.sin(a) - 0.05, 0, 0.1, 0.1, 3, hexc("#7a6a5a"), outline=False)
    if ladder:
        c = hexc("#9a6a3a")
        for u in (0.36, 0.64):
            i.box(u - 0.03, 0.4, 0, 0.06, 0.06, 14, c)
        for z in (4, 9):
            i.box(0.36, 0.42, z, 0.28, 0.03, 2, shade(c, 1.1), outline=False)


furni("mn_torch", 1, 1, 70, f_mn_torch, toggle=True)
furni("mn_crystal", 1, 1, 56, f_mn_crystal, toggle=True)
furni("mn_mushroom", 1, 1, 32, f_mn_mushroom, toggle=True)
furni("mn_ember", 1, 1, 20, f_mn_ember, toggle=True)
furni("mn_icicle", 1, 1, 56, f_mn_icicle)
furni("mn_bones", 1, 1, 20, f_mn_bones)
furni("mn_cart", 1, 1, 40, f_mn_cart, manual_turn=True)
furni("mn_up", 1, 1, 80, f_mn_up)
furni("mn_ladder", 1, 1, 24, lambda i, w, d, r: hole(i, True))
furni("mn_hole", 1, 1, 24, lambda i, w, d, r: hole(i, False))


def f_mn_chest(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.15, 0.25, 0, 0.7, 0.5, 18, hexc("#a8642a"))
    B(0.13, 0.23, 0, 0.74, 0.54, 3, hexc("#d6a02a"), outline=False)
    if ON:
        # Abierto: la tapa atrás y brillo adentro
        B(0.15, 0.2, 18, 0.7, 0.06, 16, hexc("#b8743a"))
        Fl([(0.2, 0.3, 18.5), (0.8, 0.3, 18.5), (0.8, 0.7, 18.5), (0.2, 0.7, 18.5)], hexc("#ffe27a"))
    else:
        B(0.15, 0.25, 18, 0.7, 0.5, 8, hexc("#b8743a"))
        B(0.13, 0.23, 24, 0.74, 0.54, 2, hexc("#d6a02a"), outline=False)
        B(0.45, 0.74, 12, 0.1, 0.03, 8, hexc("#f6c93c"))


# mn_chest (y los cofres con rareza) se dibujan en tools/chest-px.py


def f_mn_entrance(i, w, d, r):
    """La bajada a la mina: un cerro de roca con la boca del túnel (marco de
    vigas, letrero con picos, faroles), rieles que salen y un carrito"""
    rock = hexc("#7a6656")
    # Cerro de roca al fondo (escalonado, cada vez más chico)
    i.box(0.0, 0.0, 0, 2.0, 1.05, 34, rock)
    i.box(0.1, 0.0, 34, 1.8, 0.85, 18, shade(rock, 1.06))
    i.box(0.3, 0.0, 52, 1.4, 0.6, 14, shade(rock, 1.12))
    i.box(0.6, 0.0, 66, 0.8, 0.35, 8, shade(rock, 1.18))
    # Musgo arriba
    i.flat([(0.3, 0.0, 66.2), (1.7, 0.0, 66.2), (1.7, 0.6, 66.2), (0.3, 0.6, 66.2)], hexc("#5a7434"))
    i.flat([(0.6, 0.0, 74.2), (1.4, 0.0, 74.2), (1.4, 0.35, 74.2), (0.6, 0.35, 74.2)], hexc("#6e8a3e"))
    # Piedras sueltas al pie
    i.box(0.02, 1.05, 0, 0.25, 0.2, 8, shade(rock, 0.95))
    i.box(1.72, 1.05, 0, 0.22, 0.18, 7, shade(rock, 0.9))
    # Boca del túnel: negra, con un poco de luz adentro
    i.flat([(0.45, 1.06, 0), (1.55, 1.06, 0), (1.55, 1.06, 40), (0.45, 1.06, 40)], hexc("#0b0708"))
    i.flat([(0.62, 1.061, 0), (1.38, 1.061, 0), (1.38, 1.061, 26), (0.62, 1.061, 26)], hexc("#2a1a10"))
    i.flat([(0.8, 1.062, 0), (1.2, 1.062, 0), (1.2, 1.062, 14), (0.8, 1.062, 14)], hexc("#5a3418"))
    wood = hexc("#8a5a35")
    # Marco de vigas
    i.box(0.33, 1.02, 0, 0.14, 0.14, 46, wood)
    i.box(1.53, 1.02, 0, 0.14, 0.14, 46, wood)
    i.box(0.25, 1.0, 44, 1.5, 0.18, 9, shade(wood, 1.08))
    # Diagonales de refuerzo
    i.line((0.47, 1.1, 36), (0.62, 1.1, 44), shade(wood, 0.8), 2)
    i.line((1.53, 1.1, 36), (1.38, 1.1, 44), shade(wood, 0.8), 2)
    # Letrero con dos picos cruzados
    i.box(0.62, 1.12, 54, 0.76, 0.04, 16, hexc("#d8b47a"))
    i.line((0.78, 1.17, 57), (1.2, 1.17, 67), hexc("#5a3a22"), 2)
    i.line((0.8, 1.17, 67), (1.22, 1.17, 57), hexc("#5a3a22"), 2)
    i.line((0.72, 1.17, 64), (0.86, 1.17, 70), hexc("#9aa4b0"), 2)
    i.line((1.28, 1.17, 64), (1.14, 1.17, 70), hexc("#9aa4b0"), 2)
    # Faroles en los postes
    for x in (0.27, 1.6):
        i.box(x, 1.17, 30, 0.12, 0.12, 10, hexc("#3a3430"))
        i.box(x + 0.02, 1.19, 32, 0.08, 0.08, 6, hexc("#ffd36a" if ON else "#9a8a60"), outline=False)
    # Rieles que salen del túnel
    tie = hexc("#6a4426")
    for k in range(5):
        y = 1.12 + k * 0.18
        i.box(0.68, y, 0, 0.64, 0.08, 2, tie)
    for x in (0.74, 1.2):
        i.box(x, 1.08, 2, 0.06, 0.9, 1.5, hexc("#a8aeb6"))
    # Carrito con mineral (a un lado, sin tapar la boca)
    cart = hexc("#5a5e66")
    i.box(0.04, 1.42, 4, 0.36, 0.42, 13, cart)
    i.box(0.07, 1.46, 17, 0.3, 0.34, 3, hexc("#e8823e"))
    for (x, y) in ((0.06, 1.44), (0.06, 1.78), (0.33, 1.44), (0.33, 1.78)):
        i.box(x, y, 0, 0.05, 0.05, 5, hexc("#2a2a2e"))


def f_mn_elevator(i, w, d, r):
    c = hexc("#6a7480")
    for (x, y) in ((0.1, 0.1), (0.82, 0.1), (0.1, 0.82), (0.82, 0.82)):
        i.box(x, y, 0, 0.08, 0.08, 74, c)
    i.box(0.08, 0.08, 72, 0.84, 0.84, 6, shade(c, 1.1))
    i.flat([(0.1, 0.1, 1), (0.9, 0.1, 1), (0.9, 0.9, 1), (0.1, 0.9, 1)], hexc("#4a5058"))
    for z in range(10, 70, 12):
        i.box(0.1, 0.1, z, 0.8, 0.02, 1, shade(c, 0.9), outline=False)
        i.box(0.1, 0.1, z, 0.02, 0.8, 1, shade(c, 0.9), outline=False)
    i.box(0.4, 0.4, 78, 0.2, 0.2, 6, hexc("#ffe27a" if ON else "#8a8070"))
    i.box(0.86, 0.45, 30, 0.06, 0.1, 14, hexc("#3a3e44"))
    i.box(0.87, 0.47, 38, 0.04, 0.06, 3, hexc("#e0453a"), outline=False)


def stall(i, r, wood, awn, sign_draw):
    P, B, Fl = axes(i, r)
    B(0.05, 0.12, 0, 0.07, 0.07, 64, hexc(wood))
    B(1.88, 0.12, 0, 0.07, 0.07, 64, hexc(wood))
    B(0.05, 0.25, 0, 1.9, 0.65, 26, shade(hexc(wood), 1.15))
    B(0.0, 0.2, 26, 2.0, 0.75, 4, hexc("#4a3a2c"))
    awning(i, P, B, Fl, 0.0, 2.0, 58, awn)
    Fl([(0.55, 0.12, 64), (1.45, 0.12, 64), (1.45, 0.12, 80), (0.55, 0.12, 80)], hexc("#efe2c4"))
    sign_draw(P, B, Fl)
    return P, B, Fl


def f_mn_smith(i, w, d, r):
    def sign(P, B, Fl):
        # martillo
        Fl([(0.85, 0.115, 70), (1.15, 0.115, 70), (1.15, 0.115, 76), (0.85, 0.115, 76)], hexc("#5a6068"))
        Fl([(0.97, 0.115, 66), (1.03, 0.115, 66), (1.03, 0.115, 70), (0.97, 0.115, 70)], hexc("#8a5a35"))

    P, B, Fl = stall(i, r, "#6a4a32", ("#8a2a2a", "#2a2226"), sign)
    # barras y lingotes en el mostrador
    for k, col in enumerate(("#e07a3a", "#d4dae2", "#f6c93c", "#b05ae0")):
        B(0.2 + k * 0.42, 0.45, 30.5, 0.3, 0.14, 4, hexc(col))


def f_mn_guild(i, w, d, r):
    def sign(P, B, Fl):
        # espadas cruzadas
        Fl([(0.8, 0.115, 66), (0.85, 0.115, 66), (1.2, 0.115, 78), (1.15, 0.115, 78)], hexc("#c8d0dc"))
        Fl([(1.2, 0.115, 66), (1.15, 0.115, 66), (0.8, 0.115, 78), (0.85, 0.115, 78)], hexc("#c8d0dc"))

    P, B, Fl = stall(i, r, "#4a3a5a", ("#3a6a4a", "#e8d6a0"), sign)
    # pociones y un escudo en el mostrador
    for k, col in enumerate(("#e0453a", "#5ab8e0", "#5ae0a0")):
        B(0.25 + k * 0.3, 0.5, 30.5, 0.12, 0.12, 9, hexc(col))
    B(1.3, 0.4, 30.5, 0.5, 0.1, 18, hexc("#a8642a"))
    B(1.47, 0.39, 36, 0.16, 0.02, 6, hexc("#f6c93c"), outline=False)


def f_mn_furnace(i, w, d, r):
    P, B, Fl = axes(i, r)
    c = hexc("#7a7068")
    B(0.1, 0.15, 0, 0.8, 0.75, 40, c)
    B(0.3, 0.3, 40, 0.4, 0.4, 22, shade(c, 0.9))
    B(0.3, 0.88, 6, 0.4, 0.03, 18, hexc("#1a1214"))
    if ON:
        B(0.33, 0.89, 8, 0.34, 0.03, 8, hexc("#ff6a1f"), outline=False)
        B(0.38, 0.895, 10, 0.24, 0.03, 4, hexc("#ffd23a"), outline=False)


def f_mn_anvil(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.35, 0.35, 0, 0.3, 0.3, 14, hexc("#6b4a32"))
    B(0.3, 0.38, 14, 0.4, 0.24, 6, hexc("#4a5058"))
    B(0.15, 0.4, 20, 0.7, 0.2, 7, hexc("#5a6068"))
    Fl([(0.15, 0.4, 27), (0.05, 0.5, 25), (0.15, 0.6, 27)], hexc("#5a6068"))


def f_mn_rack(i, w, d, r):
    P, B, Fl = axes(i, r)
    B(0.1, 0.3, 0, 0.8, 0.12, 56, hexc("#6b4a32"))
    for k, col in enumerate(("#c8d0dc", "#e07a3a", "#8fe0f0")):
        u = 0.22 + k * 0.25
        B(u, 0.44, 8, 0.05, 0.03, 40, hexc(col))
        B(u - 0.04, 0.44, 10, 0.13, 0.04, 3, hexc("#8a5a35"), outline=False)


# mn_entrance, mn_elevator, mn_smith, mn_guild, mn_furnace, mn_anvil y mn_rack
# ahora se dibujan en pixel art en tools/mine-px.py (al final de este archivo)


# ── monstruos: dos cuadros, de lado mirando a la izquierda (como los animales) ──


def monster(name, w, h, draw):
    for f in (0, 1):
        img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        draw(d, f, w, h)
        save(outline_sprite(img), f"mo_{name}_{f}")


def m_slime(body, light, dark):
    def draw(d, f, w, h):
        squash = 2 if f else 0
        d.ellipse([2, 4 + squash, w - 3, h - 2], fill=hexc(body))
        d.rectangle([2, (h + 4) // 2, w - 3, h - 3], fill=hexc(body))
        d.ellipse([5, 6 + squash, 12, 11 + squash], fill=hexc(light))
        d.line([(3, h - 4), (w - 4, h - 4)], fill=hexc(dark))
        ey = 11 + squash
        d.rectangle([7, ey, 9, ey + 3], fill=INK)
        d.rectangle([14, ey, 16, ey + 3], fill=INK)
        d.point((7, ey), fill=hexc("#ffffff"))
        d.point((14, ey), fill=hexc("#ffffff"))

    return draw


def m_bicho(d, f, w, h):
    for k, x in enumerate((6, 11, 16, 21)):
        off = (1 if (k + f) % 2 else -1)
        d.line([(x, 12), (x + off, h - 1)], fill=hexc("#3a2e28"))
    d.ellipse([4, 4, w - 2, 14], fill=hexc("#8a5a2a"))
    for x in (9, 14, 19):
        d.line([(x, 5), (x, 13)], fill=hexc("#6a4220"))
    d.ellipse([0, 6, 8, 13], fill=hexc("#5a3a1a"))
    d.point((2, 8), fill=hexc("#ff5a5a"))
    d.line([(1, 6), (0, 2)], fill=hexc("#3a2e28"))


def m_mosca(d, f, w, h):
    wing = hexc("#d8f0ff")
    if f:
        d.ellipse([8, 0, 18, 8], fill=wing)
    else:
        d.ellipse([10, 4, 22, 10], fill=wing)
    d.ellipse([4, 8, 20, 17], fill=hexc("#4a6a3a"))
    d.ellipse([0, 8, 8, 15], fill=hexc("#3a4a2a"))
    d.ellipse([1, 9, 4, 12], fill=hexc("#e0453a"))
    for x in (8, 12, 16):
        d.line([(x, 17), (x - 1, 20)], fill=INK)


def m_cangrejo(shell, claw):
    def draw(d, f, w, h):
        for k, x in enumerate((7, 11, 16, 20)):
            off = (1 if (k + f) % 2 else -1)
            d.line([(x, 13), (x + off * 2, h - 1)], fill=hexc(claw))
        d.ellipse([4, 4, w - 3, 16], fill=hexc(shell))
        d.ellipse([6, 5, 14, 9], fill=shade(hexc(shell), 1.2))
        d.ellipse([0, 8 - f, 7, 14 - f], fill=hexc(claw))
        d.ellipse([w - 7, 8 + f, w - 1, 14 + f], fill=hexc(claw))
        d.line([(10, 4), (9, 1)], fill=INK)
        d.line([(15, 4), (16, 1)], fill=INK)
        d.point((9, 1), fill=hexc("#ffffff"))
        d.point((16, 1), fill=hexc("#ffffff"))

    return draw


def m_murcielago(body, wing):
    def draw(d, f, w, h):
        if f:
            d.polygon([(14, 9), (1, 0), (4, 6), (0, 9), (6, 12)], fill=hexc(wing))
            d.polygon([(16, 9), (w - 1, 0), (w - 5, 6), (w - 1, 9), (w - 7, 12)], fill=hexc(wing))
        else:
            d.polygon([(14, 9), (1, 16), (4, 12), (0, 11), (6, 8)], fill=hexc(wing))
            d.polygon([(16, 9), (w - 1, 16), (w - 5, 12), (w - 1, 11), (w - 7, 8)], fill=hexc(wing))
        d.ellipse([10, 4, 20, 15], fill=hexc(body))
        d.polygon([(11, 5), (11, 0), (14, 4)], fill=hexc(body))
        d.polygon([(19, 5), (19, 0), (16, 4)], fill=hexc(body))
        d.point((13, 8), fill=hexc("#ff5a5a"))
        d.point((17, 8), fill=hexc("#ff5a5a"))
        d.point((14, 12), fill=hexc("#ffffff"))
        d.point((16, 12), fill=hexc("#ffffff"))

    return draw


def m_zombie(skin, shirt, pants):
    def draw(d, f, w, h):
        # piernas
        a, b = (2, -2) if f else (0, 0)
        d.rectangle([8 + a, 30, 11 + a, h - 2], fill=hexc(pants))
        d.rectangle([14 + b, 30, 17 + b, h - 2], fill=hexc(pants))
        d.rectangle([7 + a, h - 3, 12 + a, h - 1], fill=hexc("#3a2e28"))
        d.rectangle([13 + b, h - 3, 18 + b, h - 1], fill=hexc("#3a2e28"))
        # cuerpo
        d.rectangle([7, 15, 19, 31], fill=hexc(shirt))
        d.line([(9, 20), (12, 24)], fill=shade(hexc(shirt), 0.7))
        d.rectangle([15, 26, 17, 28], fill=shade(hexc(shirt), 0.6))
        # brazos estirados hacia adelante
        d.rectangle([0, 16 + f, 9, 19 + f], fill=hexc(skin))
        d.rectangle([0, 21 - f, 8, 24 - f], fill=hexc(skin))
        # cabeza
        d.rectangle([6, 2, 19, 15], fill=hexc(skin))
        d.rectangle([6, 2, 19, 5], fill=hexc("#3a2e28"))
        d.rectangle([8, 7, 10, 9], fill=hexc("#f0e070"))
        d.point((9, 8), fill=INK)
        d.rectangle([13, 7, 14, 8], fill=INK)
        d.line([(8, 12), (13, 12)], fill=INK)
        d.point((10, 13), fill=hexc("#ffffff"))
        # casco de minero
        d.rectangle([5, 0, 20, 3], fill=hexc("#c8a83a"))
        d.rectangle([4, 3, 9, 4], fill=hexc("#c8a83a"))

    return draw


def m_fantasma(d, f, w, h):
    c = hexc("#e8eef8")
    d.ellipse([3, 2, w - 3, 22], fill=c)
    d.rectangle([3, 12, w - 3, h - 6], fill=c)
    for k in range(4):
        x = 3 + k * (w - 6) // 4
        y = h - 6 + (2 if (k + f) % 2 else 0)
        d.polygon([(x, y - 2), (x + (w - 6) // 4, y - 2), (x + (w - 6) // 8, y + 4)], fill=c)
    d.ellipse([7, 9, 11, 15], fill=INK)
    d.ellipse([16, 9, 20, 15], fill=INK)
    d.ellipse([11, 17, 16, 23 - f], fill=hexc("#5a5a7a"))
    d.ellipse([4, 4, 10, 8], fill=hexc("#ffffff"))


def m_esqueleto(d, f, w, h):
    bone = hexc("#efe6cf")
    a, b = (2, -2) if f else (0, 0)
    d.rectangle([9 + a, 30, 10 + a, h - 2], fill=bone)
    d.rectangle([15 + b, 30, 16 + b, h - 2], fill=bone)
    d.rectangle([8 + a, h - 2, 12 + a, h - 1], fill=bone)
    d.rectangle([14 + b, h - 2, 18 + b, h - 1], fill=bone)
    d.rectangle([12, 15, 13, 30], fill=bone)
    for y in (17, 20, 23):
        d.line([(8, y), (17, y)], fill=bone)
    d.rectangle([9, 27, 16, 29], fill=bone)
    d.line([(8, 16), (2, 22 + f)], fill=bone, width=2)
    d.line([(17, 16), (21, 23 - f)], fill=bone, width=2)
    d.ellipse([6, 1, 19, 14], fill=bone)
    d.rectangle([9, 11, 16, 15], fill=bone)
    d.ellipse([8, 5, 11, 9], fill=INK)
    d.ellipse([14, 5, 17, 9], fill=INK)
    d.point((9, 7), fill=hexc("#ff5a5a"))
    d.point((15, 7), fill=hexc("#ff5a5a"))
    for x in (10, 12, 14):
        d.point((x, 13), fill=INK)


def m_bruto(d, f, w, h):
    body = hexc("#2a2232")
    a, b = (2, -2) if f else (0, 0)
    d.rectangle([9 + a, 34, 14 + a, h - 2], fill=body)
    d.rectangle([20 + b, 34, 25 + b, h - 2], fill=body)
    d.ellipse([5, 12, 30, 38], fill=body)
    d.ellipse([1, 16 + f, 9, 32 + f], fill=body)
    d.ellipse([26, 16 - f, w - 1, 32 - f], fill=body)
    d.ellipse([9, 2, 26, 18], fill=body)
    d.polygon([(10, 5), (6, 0), (13, 3)], fill=body)
    d.polygon([(25, 5), (29, 0), (22, 3)], fill=body)
    d.rectangle([12, 8, 15, 10], fill=hexc("#b05ae0"))
    d.rectangle([20, 8, 23, 10], fill=hexc("#b05ae0"))
    d.line([(14, 14), (21, 14)], fill=hexc("#5a4a6a"))
    for k in range(6):
        d.point((10 + k * 3, 22 + (k % 2) * 6), fill=hexc("#4a3a5a"))


# ── monstruos estilo RPG 16 bits: volumen con luz arriba-izquierda, contorno
#    de color (no negro), ojos con brillo; dos cuadros, mirando a la izquierda ──


def mramp(col):
    c = hexc(col)[:3]
    return [
        _mix(c, (22, 16, 40), 0.8),  # contorno
        _mix(c, (34, 24, 72), 0.4),  # sombra
        c + (255,),
        _mix(c, (255, 250, 228), 0.34),  # luz
        _mix(c, (255, 255, 250), 0.72),  # brillo
    ]


def _ol1(layer, col):
    """Contorno de 1 px (4 vecinos) alrededor de lo dibujado"""
    W, H = layer.size
    a = layer.getchannel("A").load()
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    o = out.load()
    for y in range(H):
        for x in range(W):
            if a[x, y]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                X, Y = x + dx, y + dy
                if 0 <= X < W and 0 <= Y < H and a[X, Y] > 40:
                    o[x, y] = col
                    break
    out.alpha_composite(layer)
    return out


class Spr:
    def __init__(s, w, h, out):
        s.w, s.h, s.out = w, h, out
        s.img = Image.new("RGBA", (w, h), (0, 0, 0, 0))

    def part(s, fn, col, line=True, alpha=255, light=True):
        """Dibuja una pieza con volumen: luz arriba a la izquierda, sombra abajo
        y a la derecha, contorno propio (separa la pieza de lo de atrás)"""
        R = col if isinstance(col, list) else mramp(col)
        m = Image.new("L", (s.w, s.h), 0)
        fn(ImageDraw.Draw(m))
        bb = m.getbbox()
        if not bb:
            return
        a = m.load()
        x0, y0, x1, y1 = bb
        W, H = max(1, x1 - x0 - 1), max(1, y1 - y0 - 1)
        lay = Image.new("RGBA", (s.w, s.h), (0, 0, 0, 0))
        p = lay.load()

        def ins(x, y):
            return 0 <= x < s.w and 0 <= y < s.h and a[x, y] > 0

        for y in range(y0, y1):
            for x in range(x0, x1):
                if not a[x, y]:
                    continue
                u, v = (x - x0) / W, (y - y0) / H
                t = 2
                if not light:
                    pass
                elif not ins(x, y + 1) or (not ins(x + 1, y) and v > 0.3):
                    t = 1
                elif v > 0.74 and H > 5:
                    t = 1
                elif (not ins(x - 1, y) or not ins(x, y - 1)) and v < 0.55:
                    t = 3
                elif v < 0.36 and u < 0.55 and H > 4:
                    t = 3
                c = R[t]
                p[x, y] = c[:3] + (alpha,)
        if line:
            lay = _ol1(lay, s.out)
        s.img.alpha_composite(lay)
        return R

    def d(s):
        return ImageDraw.Draw(s.img)

    def eye(s, x, y, w=2, h=3, col=None, glint=True):
        d = s.d()
        d.rectangle([x, y, x + w - 1, y + h - 1], fill=col or s.out)
        if glint:
            d.point((x, y), fill=(255, 255, 255, 255))

    def glow_eye(s, x, y, col):
        d = s.d()
        c = hexc(col)
        d.rectangle([x, y, x + 1, y + 1], fill=c)
        d.point((x, y), fill=_mix(c[:3], (255, 255, 255), 0.7))

    def done(s, name, f):
        save(_ol1(s.img, s.out), f"mo_{name}_{f}")


def mon2(name, w, h, draw):
    for f in (0, 1):
        draw(name, f, w, h)


# ── slimes ──
def k_slime(col, kind):
    def draw(name, f, w, h):
        R = mramp(col)
        s = Spr(w, h, R[0])
        top = 3 if f == 0 else 6
        side = 2 if f == 0 else 1

        def body(d):
            d.ellipse([side, top, w - 1 - side, h + (h - top) // 2 - 2], fill=255)
            d.ellipse([side - 1 if f else side, h - 6, w - (0 if f else 1) - side, h - 2], fill=255)
            d.rectangle([0, h - 1, w, h], fill=0)

        s.part(body, R)
        d = s.d()
        # Brillo de gelatina arriba a la izquierda
        d.line([(side + 4, top + 3), (side + 5, top + 2), (side + 7, top + 1)], fill=R[4])
        d.point((side + 3, top + 5), fill=R[4])
        d.point((side + 3, top + 4), fill=R[3])
        # Núcleo más claro (se ve translúcido)
        d.ellipse([w // 2 + 2, top + 3, w // 2 + 6, top + 6], fill=R[3][:3] + (150,))
        ey = top + (7 if f == 0 else 6)
        s.eye(7, ey, 2, 5 if f == 0 else 4)
        s.eye(13, ey, 2, 5 if f == 0 else 4)
        # Mejillas
        d.line([(4, ey + 5), (5, ey + 5)], fill=_mix(R[2][:3], (255, 120, 140), 0.5))
        d.line([(16, ey + 5), (17, ey + 5)], fill=_mix(R[2][:3], (255, 120, 140), 0.5))
        if kind == "verde":
            # Burbujita que sube
            by = 1 if f == 0 else 2
            d.ellipse([w - 7, by, w - 4, by + 3], fill=R[2])
            d.point((w - 6, by + 1), fill=R[4])
            d.rectangle([w - 6, by - 1, w - 5, by - 1], fill=R[0])
            d.rectangle([w - 8, by + 1, w - 8, by + 2], fill=R[0])
            d.rectangle([w - 3, by + 1, w - 3, by + 2], fill=R[0])
            d.rectangle([w - 6, by + 4, w - 5, by + 4], fill=R[0])
        if kind == "hielo":
            # Picos de hielo en la espalda
            for k, (x, hh) in enumerate(((w - 11, 5), (w - 8, 7), (w - 5, 4))):
                y = top + 1 + k
                lay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
                ld = ImageDraw.Draw(lay)
                ld.polygon([(x - 1, y + 2), (x + 1, y + 2), (x, y - hh + 2)], fill=hexc("#e4f8ff"))
                ld.line([(x, y + 1), (x, y - hh + 3)], fill=hexc("#ffffff"))
                ld.point((x + 1, y + 1), fill=hexc("#9ad4ee"))
                s.img.alpha_composite(_ol1(lay, R[0]))
        if kind == "magma":
            # Grietas de lava en la piel
            glow, hot = hexc("#ffb43a"), hexc("#fff09a")
            for pts in (((w - 9, top + 4), (w - 7, top + 6), (w - 8, top + 9)), ((5, h - 6), (8, h - 5), (10, h - 6)), ((w - 6, h - 7), (w - 4, h - 5))):
                d.line(pts, fill=glow)
                d.point(pts[0], fill=hot)
        s.done(name, f)

    return draw


# ── murciélagos ──
def k_bat(body, wing, eye="#ff4a4a"):
    def draw(name, f, w, h):
        R, Wn = mramp(body), mramp(wing)
        s = Spr(w, h, R[0])
        cx = w // 2
        if f == 0:
            L = [(cx - 3, 8), (cx - 7, 3), (cx - 11, 1), (cx - 14, 4), (cx - 13, 8), (cx - 14, 11), (cx - 10, 11), (cx - 8, 14), (cx - 3, 12)]
        else:
            L = [(cx - 3, 9), (cx - 8, 9), (cx - 13, 11), (cx - 14, 15), (cx - 11, 14), (cx - 9, 18), (cx - 6, 15), (cx - 3, 14)]
        Rw = [(2 * cx - x - 1, y) for x, y in L]
        s.part(lambda d: d.polygon(Rw, fill=255), [Wn[0], _mix(Wn[2][:3], (30, 20, 60), 0.35), Wn[2], Wn[3], Wn[4]], light=False)
        s.part(lambda d: d.polygon(L, fill=255), Wn)
        d = s.d()
        # Dedos de las alas
        for pts in (L, Rw):
            for k in (2, 4, 6):
                if k < len(pts):
                    d.line([pts[0], pts[k]], fill=Wn[1])

        def bod(d):
            d.ellipse([cx - 4, 5, cx + 3, 15], fill=255)
            d.polygon([(cx - 4, 7), (cx - 4, 2), (cx - 2, 5)], fill=255)
            d.polygon([(cx + 3, 7), (cx + 3, 2), (cx + 1, 5)], fill=255)

        s.part(bod, R)
        d = s.d()
        d.point((cx - 3, 4), fill=_mix(R[2][:3], (255, 140, 170), 0.5))
        d.point((cx + 2, 4), fill=_mix(R[2][:3], (255, 140, 170), 0.5))
        s.glow_eye(cx - 3, 8, eye)
        s.glow_eye(cx + 1, 8, eye)
        d.point((cx - 2, 12), fill=(255, 255, 255, 255))
        d.point((cx + 1, 12), fill=(255, 255, 255, 255))
        d.line([(cx - 2, 11), (cx + 1, 11)], fill=R[0])
        # Barriga más clara
        d.line([(cx - 1, 13), (cx, 13)], fill=R[3])
        s.done(name, f)

    return draw


# ── cangrejos de roca ──
def k_crab(shell, claw, style=None):
    def draw(name, f, w, h):
        Rs, Rc = mramp(shell), mramp(claw)
        s = Spr(w, h, Rs[0])
        d = s.d()
        # Patas (atrás)
        for k, x in enumerate((8, 12, 16, 20)):
            off = 1 if (k + f) % 2 else -1
            d.line([(x, 12), (x - 2, 15), (x - 2 + off, h - 2)], fill=Rc[1])
            d.point((x - 2 + off, h - 2), fill=Rc[0])
        # Caparazón de roca facetado
        s.part(lambda d: d.polygon([(6, 12), (8, 6), (13, 3), (20, 3), (25, 7), (26, 12), (22, 15), (9, 15)], fill=255), Rs)
        d = s.d()
        d.polygon([(11, 7), (14, 5), (19, 5), (21, 8), (16, 9)], fill=Rs[3])
        d.line([(11, 7), (16, 9), (21, 8)], fill=Rs[4])
        d.line([(16, 9), (16, 13)], fill=Rs[1])
        if style == "hielo":
            d.line([(13, 4), (19, 4)], fill=hexc("#ffffff"))
            d.point((14, 5), fill=hexc("#ffffff"))
        if style == "lava":
            d.line([(20, 10), (22, 12), (21, 14)], fill=hexc("#ff8a2a"))
            d.point((20, 10), fill=hexc("#ffe08a"))
        # Ojos en antenitas
        for x, y in ((8, 2), (11, 1)):
            d.line([(x + 1, 7), (x, y + 2)], fill=Rc[1])
        for x, y in ((7, 1), (10, 0)):
            d.rectangle([x, y + 1, x + 1, y + 2], fill=hexc("#ffffff"))
            d.point((x, y + 2), fill=Rs[0])
        # Pinzas (adelante, a la izquierda)
        open_ = 2 if f == 0 else 0
        s.part(lambda d: (d.ellipse([1, 8 - open_, 8, 14], fill=255), d.polygon([(1, 9 - open_), (0, 6 - open_), (4, 8 - open_)], fill=255)), Rc)
        s.part(lambda d: d.ellipse([4, 11, 10, 16], fill=255), Rc)
        d = s.d()
        d.line([(1, 11), (3, 11)], fill=Rc[0])
        s.done(name, f)

    return draw


# ── zombies mineros ──
def k_zombie(skin, shirt, pants, style=None):
    def draw(name, f, w, h):
        Rk, Rs, Rp = mramp(skin), mramp(shirt), mramp(pants)
        s = Spr(w, h, _mix(hexc(pants)[:3], (16, 12, 30), 0.82))
        step = 2 if f == 0 else -2
        # Pierna de atrás, pierna de adelante
        s.part(lambda d: d.rectangle([14 - step, 32, 17 - step, h - 4], fill=255), [Rp[0], Rp[1], Rp[1], Rp[2], Rp[3]])
        s.part(lambda d: d.rectangle([13 - step, h - 4, 18 - step, h - 2], fill=255), mramp("#3a2e2a"))
        # Brazo de atrás (estirado)
        s.part(lambda d: d.rectangle([3, 20, 12, 22], fill=255), [Rk[0], Rk[1], Rk[1], Rk[2], Rk[3]])
        # Torso con camisa rota
        def torso(d):
            d.rectangle([8, 16, 19, 31], fill=255)
            for x in range(8, 20, 3):
                d.polygon([(x, 31), (x + 2, 31), (x + 1, 33)], fill=255)

        s.part(torso, Rs)
        d = s.d()
        d.line([(15, 18), (17, 22), (16, 25)], fill=Rs[1])  # rasgón
        d.point((16, 22), fill=Rk[2])
        # Pantalón y pierna de adelante
        s.part(lambda d: d.rectangle([9 + step, 31, 13 + step, h - 4], fill=255), Rp)
        s.part(lambda d: d.rectangle([8 + step, h - 4, 14 + step, h - 2], fill=255), mramp("#4a3a32"))
        # Cabeza
        s.part(lambda d: d.rounded_rectangle([7, 4, 19, 16], 3, fill=255), Rk)
        # Casco de minero con lámpara (mira a la izquierda)
        hc = "#e0b43a" if style is None else ("#9ab0c0" if style == "hielo" else "#5a3a2a")
        s.part(lambda d: (d.chord([6, 1, 20, 12], 180, 360, fill=255), d.rectangle([5, 6, 21, 7], fill=255)), hc)
        d = s.d()
        lamp = hexc("#fff4b0") if style != "lava" else hexc("#ff8a3a")
        d.rectangle([4, 3, 6, 5], fill=s.out)
        d.rectangle([4, 3, 5, 4], fill=lamp)
        # Cara: ojo blanco hueco y ojo que brilla, boca chueca
        d.rectangle([9, 9, 10, 10], fill=hexc("#f4f0d8"))
        d.point((9, 10), fill=s.out)
        eyec = "#ff5a3a" if style != "hielo" else "#7ae8ff"
        s.glow_eye(13, 9, eyec)
        d.line([(9, 13), (10, 14), (13, 13)], fill=Rk[0])
        d.point((11, 14), fill=hexc("#f4f0d8"))
        # Puntos podridos
        d.point((16, 12), fill=Rk[1])
        d.point((17, 8), fill=Rk[1])
        if style == "hielo":
            d.line([(8, 16), (8, 18)], fill=hexc("#e4f8ff"))
            d.line([(12, 16), (12, 17)], fill=hexc("#e4f8ff"))
        if style == "lava":
            d.line([(10, 22), (12, 25), (11, 28)], fill=hexc("#ff8a2a"))
            d.point((16, 6), fill=hexc("#ff8a2a"))
        # Brazo de adelante (estirado hacia la izquierda)
        reach = 0 if f == 0 else 1
        s.part(lambda d: d.rectangle([4 - reach, 17, 13, 19], fill=255), Rs)
        s.part(lambda d: d.rectangle([1 - reach, 17, 4 - reach, 20], fill=255), Rk)
        s.done(name, f)

    return draw


# ── esqueleto con espada y escudo ──
def k_skeleton(name, f, w, h):
    B = mramp("#e8dfc4")
    s = Spr(w, h, _mix((232, 223, 196), (30, 20, 40), 0.85))
    step = 2 if f == 0 else -2
    bone = lambda pts, R=B: s.part(lambda d: d.line(pts, fill=255, width=2), R)
    # Escudo atrás (brazo derecho)
    s.part(lambda d: d.ellipse([15, 17, 25, 29], fill=255), mramp("#8a5a34"))
    d = s.d()
    d.ellipse([16, 18, 24, 28], outline=hexc("#b8c0c8"))
    d.rectangle([19, 22, 21, 24], fill=hexc("#d8dee4"))
    d.point((19, 22), fill=(255, 255, 255, 255))
    # Piernas
    bone([(15, 31), (16 - step, 37), (16 - step, h - 3)], [B[0], B[1], B[1], B[2], B[3]])
    bone([(10, 31), (10 + step, 37), (10 + step, h - 3)])
    d = s.d()
    d.rectangle([14 - step, h - 3, 18 - step, h - 2], fill=B[1])
    d.rectangle([8 + step, h - 3, 12 + step, h - 2], fill=B[2])
    # Pelvis y columna
    s.part(lambda d: d.polygon([(9, 29), (17, 29), (16, 32), (10, 32)], fill=255), B)
    s.part(lambda d: d.rectangle([12, 15, 13, 29], fill=255), B)
    # Costillas
    for y in (18, 21, 24):
        s.part(lambda d, y=y: d.chord([8, y - 1, 17, y + 3], 180, 360, fill=255), B)
    # Calavera grande
    s.part(lambda d: (d.ellipse([5, 0, 19, 13], fill=255), d.rectangle([8, 10, 16, 15], fill=255)), B)
    d = s.d()
    d.rectangle([7, 6, 9, 8], fill=s.out)
    d.rectangle([12, 6, 14, 8], fill=s.out)
    d.point((8, 7), fill=hexc("#ff3a3a"))
    d.point((13, 7), fill=hexc("#ff3a3a"))
    d.point((10, 10), fill=s.out)
    d.line([(9, 13), (15, 13)], fill=B[1])
    for x in (10, 12, 14):
        d.point((x, 14), fill=B[1])
    # Brazo con espada (adelante, a la izquierda)
    up = 0 if f == 0 else -3
    bone([(10, 17), (6, 22), (4, 26 + up)])
    blade = mramp("#c8d0d8")
    s.part(lambda d: d.polygon([(3, 25 + up), (5, 25 + up), (5, 10 + up), (4, 8 + up), (3, 10 + up)], fill=255), blade)
    d = s.d()
    d.line([(4, 10 + up), (4, 24 + up)], fill=blade[4])
    s.part(lambda d: d.rectangle([1, 25 + up, 7, 26 + up], fill=255), mramp("#8a5a34"))
    s.part(lambda d: d.rectangle([3, 27 + up, 5, 29 + up], fill=255), B)
    s.done(name, f)


# ── fantasma ──
def k_ghost(name, f, w, h):
    R = mramp("#dfe4ff")
    R[1] = _mix((223, 228, 255), (110, 100, 190), 0.45)
    s = Spr(w, h, _mix((223, 228, 255), (40, 30, 90), 0.8))
    wav = 0 if f == 0 else 2

    def body(d):
        d.ellipse([4, 1, 24, 22], fill=255)
        d.rectangle([4, 11, 24, h - 6], fill=255)
        for k, x in enumerate(range(4, 25, 5)):
            yy = h - 6 + (3 if (k + f) % 2 else 1)
            d.polygon([(x, h - 6), (x + 5, h - 6), (x + 2 + (1 if f else -1), yy + wav // 2)], fill=255)
        d.ellipse([0, 13 + wav, 6, 18 + wav], fill=255)  # bracito

    s.part(body, R, alpha=225)
    d = s.d()
    d.line([(8, 4), (10, 3), (12, 3)], fill=R[4])
    d.point((7, 6), fill=R[4])
    d.ellipse([8, 9, 11, 14], fill=hexc("#2a2050"))
    d.ellipse([14, 9, 17, 14], fill=hexc("#2a2050"))
    d.point((9, 10), fill=(255, 255, 255, 255))
    d.point((15, 10), fill=(255, 255, 255, 255))
    d.ellipse([11, 16 + (0 if f == 0 else 1), 14, 19], fill=hexc("#2a2050"))
    d.point((7, 15), fill=hexc("#ffb0c8"))
    d.point((18, 15), fill=hexc("#ffb0c8"))
    s.done(name, f)


# ── escarabajo de cueva ──
def k_beetle(name, f, w, h):
    R = mramp("#a0602a")
    s = Spr(w, h, _mix((160, 96, 42), (24, 14, 30), 0.82))
    d = s.d()
    for k, x in enumerate((9, 14, 19)):
        off = 1 if (k + f) % 2 else -1
        d.line([(x, 12), (x - 1 + off, h - 2)], fill=R[0])
        d.line([(x + 2, 12), (x + 3 - off, h - 2)], fill=R[1])
    # Cabeza y cuernito
    s.part(lambda d: (d.ellipse([2, 7, 10, 14], fill=255), d.polygon([(3, 8), (1, 3), (5, 7)], fill=255)), mramp("#5a3a22"))
    d = s.d()
    s.glow_eye(4, 9, "#ffd23a")
    # Caparazón brillante con la raya del medio
    s.part(lambda d: d.ellipse([7, 2, 25, 15], fill=255), R)
    d = s.d()
    d.line([(9, 8), (24, 8)], fill=R[0])
    d.line([(11, 5), (14, 4), (17, 4)], fill=R[4])
    d.point((10, 6), fill=R[4])
    d.line([(12, 11), (20, 11)], fill=R[3])
    d.point((21, 5), fill=_mix(R[2][:3], (120, 255, 140), 0.35))
    s.done(name, f)


# ── mosca de cueva ──
def k_fly(name, f, w, h):
    R = mramp("#4a8a6a")
    s = Spr(w, h, _mix((74, 138, 106), (20, 14, 36), 0.82))
    wing = [hexc("#2a3a5a"), hexc("#7aa8c8"), hexc("#bfe4f4"), hexc("#e8f8ff"), hexc("#ffffff")]
    # Alas translúcidas (arriba o abajo según el cuadro)
    if f == 0:
        s.part(lambda d: d.ellipse([12, 0, 22, 8], fill=255), wing, alpha=190)
        s.part(lambda d: d.ellipse([7, 1, 15, 9], fill=255), wing, alpha=200)
    else:
        s.part(lambda d: d.ellipse([13, 6, 23, 11], fill=255), wing, alpha=190)
        s.part(lambda d: d.ellipse([8, 6, 16, 11], fill=255), wing, alpha=200)
    d = s.d()
    # Patitas colgando
    for x in (9, 12, 15):
        d.line([(x, 16), (x - 1, h - 2)], fill=R[0])
    # Abdomen con rayas
    s.part(lambda d: d.ellipse([10, 9, 22, 18], fill=255), R)
    d = s.d()
    for x in (14, 17, 20):
        d.line([(x, 10), (x, 17)], fill=_mix(R[2][:3], (230, 200, 60), 0.5))
    # Cabeza con ojos grandes rojos
    s.part(lambda d: d.ellipse([3, 8, 12, 17], fill=255), mramp("#2e3a3a"))
    s.part(lambda d: d.ellipse([3, 9, 8, 14], fill=255), mramp("#e0403a"))
    d = s.d()
    d.point((4, 10), fill=(255, 255, 255, 255))
    d.point((5, 12), fill=hexc("#ff9a8a"))
    d.line([(4, 16), (2, 19)], fill=R[0])  # trompa
    s.done(name, f)


# ── bruto sombrío ──
def k_brute(name, f, w, h):
    R = mramp("#4a3a6a")
    s = Spr(w, h, _mix((74, 58, 106), (14, 8, 26), 0.8))
    step = 2 if f == 0 else -2
    # Brazo de atrás
    s.part(lambda d: (d.rectangle([24, 16, 30, 32], fill=255), d.ellipse([23, 30, 32, 38], fill=255)), [R[0], R[1], R[1], R[2], R[3]])
    # Piernas
    s.part(lambda d: d.rectangle([19 - step, 34, 25 - step, h - 3], fill=255), [R[0], R[1], R[1], R[2], R[3]])
    s.part(lambda d: d.rectangle([9 + step, 34, 15 + step, h - 3], fill=255), R)
    # Torso grande
    s.part(lambda d: d.polygon([(6, 14), (28, 14), (26, 36), (9, 36)], fill=255), R)
    d = s.d()
    d.ellipse([12, 22, 22, 33], fill=R[3])  # panza
    d.line([(13, 26), (21, 26)], fill=R[2])
    d.line([(14, 30), (20, 30)], fill=R[2])
    # Cabeza con cuernos
    s.part(lambda d: d.rounded_rectangle([10, 4, 24, 16], 3, fill=255), R)
    horn = mramp("#d8ccb0")
    s.part(lambda d: d.polygon([(11, 6), (6, 3), (5, 0), (9, 2), (13, 4)], fill=255), horn)
    s.part(lambda d: d.polygon([(23, 6), (28, 3), (29, 0), (25, 2), (21, 4)], fill=255), horn)
    d = s.d()
    s.glow_eye(12, 9, "#7affe8")
    s.glow_eye(17, 9, "#7affe8")
    d.rectangle([12, 13, 19, 14], fill=s.out)
    d.point((13, 13), fill=hexc("#f4f0d8"))
    d.point((18, 13), fill=hexc("#f4f0d8"))
    # Brazo de adelante con puño
    sw = 0 if f == 0 else 2
    s.part(lambda d: d.rectangle([3, 16 + sw, 9, 32 + sw], fill=255), R)
    s.part(lambda d: d.ellipse([1, 30 + sw, 10, 39 + sw], fill=255), R)
    d = s.d()
    d.line([(3, 34 + sw), (8, 34 + sw)], fill=R[1])
    # Marcas que brillan
    d.line([(20, 18), (22, 20), (21, 23)], fill=hexc("#7affe8"))
    s.done(name, f)


mon2("slime_verde", 26, 22, k_slime("#5ac85a", "verde"))
mon2("slime_azul", 26, 22, k_slime("#4aa8f0", "hielo"))
mon2("slime_rojo", 26, 22, k_slime("#d8402e", "magma"))
mon2("bicho", 26, 18, k_beetle)
mon2("mosca", 24, 22, k_fly)
mon2("cangrejo", 28, 20, k_crab("#8a7c6c", "#c06a44"))
mon2("cangrejo_hielo", 28, 20, k_crab("#9ab8cc", "#4a7ab0", "hielo"))
mon2("cangrejo_lava", 28, 20, k_crab("#4a3e44", "#e0582a", "lava"))
mon2("murcielago", 30, 20, k_bat("#5e3a8a", "#9a5ac8"))
mon2("murcielago_hielo", 30, 20, k_bat("#3a5a9a", "#7ab8e8", "#bff4ff"))
mon2("murcielago_lava", 30, 20, k_bat("#6a2a2a", "#e0582a", "#ffd23a"))
mon2("zombie", 26, 44, k_zombie("#8ab06a", "#7a5a3a", "#4a4a6a"))
mon2("zombie_hielo", 26, 44, k_zombie("#9ec0d0", "#5a6a8a", "#3a4a5a", "hielo"))
mon2("zombie_lava", 26, 44, k_zombie("#8a6a5a", "#3a2a26", "#2a2226", "lava"))
mon2("fantasma", 28, 34, k_ghost)
mon2("esqueleto", 26, 44, k_skeleton)
mon2("bruto", 34, 50, k_brute)


# ── armas y picos de la mina: pixel art en diagonal (mango abajo a la
#    izquierda, punta arriba a la derecha), 24×24, con contorno teñido ──


def _wmix(a, b, t):
    return tuple(int(a[k] + (b[k] - a[k]) * t) for k in range(3)) + (255,)


def wramp(col):
    """5 tonos: sombra fría → color → luz cálida → brillo"""
    c = hexc(col)[:3]
    return [_wmix(c, (20, 18, 46), 0.6), _wmix(c, (30, 26, 70), 0.3), c + (255,), _wmix(c, (255, 250, 230), 0.4), _wmix(c, (255, 255, 255), 0.75)]


WS = 24


def weapon_img(spec):
    """spec: kind, blade, guard, grip, pommel + opciones. Cada pixel se mide
    sobre el eje diagonal: s = a lo largo (punta = +), d = a lo ancho.
    En la diagonal, 1 pixel equivale a 2 unidades de s (o de d)."""
    kind = spec["kind"]
    B = wramp(spec["blade"])
    G = wramp(spec.get("guard", "#c8a040"))
    H = wramp(spec.get("grip", "#6a4228"))
    P = wramp(spec.get("pommel", spec.get("guard", "#c8a040")))
    ink = _wmix(hexc(spec.get("ink", spec["blade"]))[:3], (12, 10, 26), 0.82)
    px = {}

    def side(d, half, R, bright=False):
        """Tono según el lado: arriba-izquierda claro, abajo-derecha oscuro"""
        if half <= 0:
            return R[2]
        k = d / half
        if k < -0.85 and bright:
            return R[4]
        return R[3] if k < -0.3 else (R[2] if k < 0.35 else R[1])

    for y in range(WS):
        for x in range(WS):
            s = x - y
            d = x + y - (WS - 1)
            c = None
            if kind in ("espada", "daga"):
                L = spec.get("len", 28 if kind == "espada" else 20)
                w = spec.get("w", 3)
                base = spec.get("base", -9 if kind == "espada" else -5)
                tip = base + L
                curve = spec.get("curve", 0)
                dd = d - curve * ((s - base) / L) ** 2 if s >= base else d
                if base <= s <= tip:
                    taper = 2 * w
                    half = w if s <= tip - taper else w * (tip - s) / taper
                    if abs(dd) <= half + 0.01:
                        c = side(dd, max(half, 1), B, True)
                        if spec.get("fuller") and abs(dd) < 0.6 and s < tip - taper:
                            c = B[1]
                gw = spec.get("gw", 7 if kind == "espada" else 5)
                if base - 3 <= s <= base - 1 and abs(d) <= gw:
                    c = side(d, gw, G)
                    if abs(d) >= gw - 1:
                        c = G[3] if d < 0 else G[1]
                if base - 9 <= s <= base - 4 and abs(d) <= 1:
                    c = H[3] if (s + d) % 4 == 0 else (H[2] if d <= 0 else H[1])
                if base - 12 <= s <= base - 10 and abs(d) <= 2:
                    c = side(d, 2, P, True)
            elif kind == "mazo":
                hs, he, hw = spec.get("hs", 7), spec.get("he", 17), spec.get("hw", 7)
                if -20 <= s < hs and abs(d) <= 1:
                    c = H[3] if (s + d) % 4 == 0 else (H[2] if d <= 0 else H[1])
                if hs <= s <= he and abs(d) <= hw:
                    c = side(d, hw, B, True)
                    if s >= he - 1:
                        c = B[3] if d < 2 else B[2]
                    if s <= hs + 1:
                        c = B[1]
                if spec.get("bands") and s in (hs + 3, hs + 4, he - 4, he - 3) and abs(d) <= hw:
                    c = side(d, hw, G, True)
                if spec.get("spikes") and ((he < s <= he + 3 and abs(d) in (0, 1) ) or (hw < abs(d) <= hw + 3 and abs(s - (hs + he) / 2) <= 1)):
                    c = G[4] if d <= 0 else G[2]
                if -23 <= s <= -21 and abs(d) <= 2:
                    c = side(d, 2, P, True)
            elif kind == "pico":
                top = spec.get("top", 12)
                if -21 <= s <= top and abs(d) <= 1:
                    c = H[3] if (s + d) % 4 == 0 else (H[2] if d <= 0 else H[1])
                sc = top - (d * d) / 20.0
                th = 2.6 if abs(d) < 11 else 1.4
                if abs(d) <= 15 and abs(s - sc) <= th:
                    e = s - sc
                    c = B[3] if e > 0.9 else (B[2] if e > -0.9 else B[1])
                    if abs(d) >= 13 and d < 0:
                        c = B[4]
                if top - 4 <= s <= top - 1 and abs(d) <= 2:
                    c = side(d, 2, G)
                if -24 <= s <= -22 and abs(d) <= 2:
                    c = side(d, 2, P, True)
            if c:
                px[(x, y)] = c
    img = Image.new("RGBA", (WS, WS), (0, 0, 0, 0))
    p = img.load()
    for (x, y), c in px.items():
        p[x, y] = c
    for (x, y, k) in spec.get("sparkle", []):
        if (x, y) in px:
            p[x, y] = (255, 255, 255, 255)
    if spec.get("stars"):
        for (x, y) in ((15, 8), (18, 6), (12, 11), (16, 9)):
            if (x, y) in px:
                p[x, y] = (255, 240, 255, 255)
    if spec.get("gem"):
        gc = hexc(spec["gem"])
        base = spec.get("base", -9 if kind == "espada" else -5)
        s0 = base - 2
        gx, gy = (s0 + WS - 1) // 2, (WS - 1 - s0) // 2
        for (x, y) in ((gx, gy), (gx + 1, gy), (gx, gy + 1), (gx + 1, gy + 1)):
            if (x, y) in px:
                p[x, y] = gc
        if (gx, gy) in px:
            p[gx, gy] = _wmix(gc[:3], (255, 255, 255), 0.65)
    # Contorno
    a = img.getchannel("A").load()
    out = img.copy()
    o = out.load()
    for y in range(WS):
        for x in range(WS):
            if a[x, y]:
                continue
            if any(0 <= x + dx < WS and 0 <= y + dy < WS and a[x + dx, y + dy] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                o[x, y] = ink
    return out


WEAPON_ART = {
    "espada_oxidada": dict(kind="espada", blade="#9a8a6a", guard="#7a5a3a", grip="#5a3a22", fuller=True),
    "daga_cobre": dict(kind="daga", blade="#e0884a", guard="#8a5a34", grip="#4a2e1c"),
    "garrote": dict(kind="mazo", blade="#a8743e", guard="#5a3a22", grip="#7a5030", hw=5, hs=5, he=17),
    "espada_acero": dict(kind="espada", blade="#c8d0dc", guard="#4a5a7a", grip="#3a2e4a", gem="#5ab0ff", fuller=True),
    "daga_hueso": dict(kind="daga", blade="#efe6cf", guard="#b8a888", grip="#6a4a3a", ink="#7a6a50"),
    "mazo_hierro": dict(kind="mazo", blade="#8a96a8", guard="#5a6478", grip="#4a3a32", bands=True, spikes=True, hw=6),
    "espada_cristal": dict(kind="espada", blade="#8fe8f8", guard="#e0b040", grip="#3a4a6a", gem="#ffffff", w=4, sparkle=[(15, 8, 0), (18, 5, 0)]),
    "daga_hielo": dict(kind="daga", blade="#bff0ff", guard="#5a9ad0", grip="#2a3a5a", gem="#ffffff", sparkle=[(14, 8, 0)]),
    "espada_obsidiana": dict(kind="espada", blade="#4e3e72", guard="#2a2238", grip="#1e1828", gem="#c45aff", w=4, ink="#2a1e3a"),
    "mazo_lava": dict(kind="mazo", blade="#e0582a", guard="#4a3434", grip="#2a1e1e", bands=True, spikes=True, hw=6),
    "daga_dragon": dict(kind="daga", blade="#e0403a", guard="#3a2a2a", grip="#2a1a1a", gem="#ffd23a", curve=-5, len=22),
    "espada_galaxia": dict(kind="espada", blade="#c86aff", guard="#3a2a5a", grip="#2a1e3a", gem="#5ae0ff", w=4, stars=True, ink="#3a1e5a"),
}
PICK_ART = [
    dict(kind="pico", blade="#9aa4b0", guard="#6a5a4a", grip="#8a5a34"),
    dict(kind="pico", blade="#e0884a", guard="#6a5a4a", grip="#8a5a34"),
    dict(kind="pico", blade="#c8d0dc", guard="#4a5a7a", grip="#5a3a22"),
    dict(kind="pico", blade="#f6c93c", guard="#8a5a34", grip="#5a3a22"),
    dict(kind="pico", blade="#b05ae0", guard="#3a2a5a", grip="#2a1e3a", sparkle=[(16, 5, 0)]),
]
for wid, sp in WEAPON_ART.items():
    save(weapon_img(sp), f"wp_{wid}")
for k, sp in enumerate(PICK_ART):
    save(weapon_img(sp), f"pk_{k}")
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "classes-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "weapons-px.py"), encoding="utf-8").read(), globals())


exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "cave-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "mine-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "karaoke-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "zombie-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "boss-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "boss2-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "boss-ruinas-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "chest-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "biomes-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "pxmap.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "biome-mons-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fire-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "world-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "flora-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "tavern-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "magic-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "outdoor-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "terrain-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "mina-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "market-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "build-px.py"), encoding="utf-8").read(), globals())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fx-px.py"), encoding="utf-8").read(), globals())

plantillas()
print("plantillas listas")

# Peinados dibujados a mano pixel por pixel (tools/hair20): van al final para que
# reemplacen a las versiones viejas de los mismos artículos
import sys as _sys
_sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "hair20"))
from make import build_all as _hair_build
print(len(_hair_build(OUT)), "peinados a mano listos")
