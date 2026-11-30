# Toques de magia y fantasía medieval para Zedria y sus zonas (y la taberna).
# Se ejecuta DENTRO de tools/hotel-art.py al final (después de tavern-px.py):
# usa PX (mine-px), vox/spr/save_anim (tavern-px) y las llamas (fire-px).
import math as _mm

ARC = "#8a5ae0"  # violeta arcano
ARC_L = "#c8a8ff"
CYAN = "#5ad8f0"
CYAN_L = "#c8f8ff"
STONE = "#8a8690"
STONE_D = "#5a5662"


def _px_glow(img, cx, cy, r, col, a=110):
    """Resplandor suave (no lleva contorno: va encima)"""
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    c = _c(col)
    for k in range(4):
        rr = r * (1 - k * 0.22)
        d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=c[:3] + (a // 4,))
    img.alpha_composite(lay)


def _sparkle(img, x, y, col, big=False):
    d = ImageDraw.Draw(img)
    c = _c(col)
    d.point((x, y), fill=(255, 255, 255, 255))
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        d.point((x + dx, y + dy), fill=c)
    if big:
        for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -2)):
            d.point((x + dx, y + dy), fill=c[:3] + (150,))


def _crystal_rows():
    return [
        "....k....",
        "...kLk...",
        "..kLlak..",
        "..kLlak..",
        ".kLllaak.",
        ".kLllaak.",
        "kLlllaaak",
        "kLlllaaak",
        ".kllaadk.",
        ".klaaddk.",
        "..kaadk..",
        "..kaddk..",
        "...kdk...",
        "....k....",
    ]


def _crystal(col_a, col_l, col_d):
    return spr(_crystal_rows(), {"k": "#1e1430", "L": "#ffffff", "l": col_l, "a": col_a, "d": col_d})


def _pedestal(c, z=16):
    """Pedestal de piedra con runas"""
    c.box(0.22, 0.22, 0, 0.56, 0.56, 4, STONE_D, t_cobble)
    c.box(0.3, 0.3, 4, 0.4, 0.4, z - 8, STONE, t_brick)
    c.box(0.24, 0.24, z - 4, 0.52, 0.52, 4, STONE_D, t_cobble)


def make_wd_crystal(k=0):
    """Cristal arcano que flota sobre su pedestal"""
    c = PX(1, 1, 86)
    c.shadow(0.18, 0.18, 0.84, 0.84)
    _pedestal(c, 20)
    on = ON

    def runes(a, b):
        if 5 < b < 12 and int(a) % 4 == 1:
            return _c(CYAN_L if on and (int(a) + k) % 3 == 0 else CYAN) if on else _c("#4a4a5a")
        return None

    c.plane("left", ((0.3, 0.7), (0.7, 0.7), (4, 16)), runes)
    img = c.outline()
    bob = (0, 1, 2, 1)[k] if on else 0
    cr = _crystal(ARC, ARC_L, "#4a2a8a") if on else _crystal("#6a5a8a", "#9a8ab0", "#3a2a4a")
    X, Y = c.P(0.5, 0.5, 20)
    if on:
        _px_glow(img, round(X), round(Y) - 34 - bob, 16, ARC_L, 150)
    img.alpha_composite(cr, (round(X - cr.width / 2), round(Y - 26 - cr.height - bob) if on else round(Y - cr.height)))
    if on:
        for j, (dx, dy) in enumerate(((-10, -40), (9, -30), (-6, -22), (11, -46))):
            if (j + k) % 2 == 0:
                _sparkle(img, round(X + dx), round(Y + dy - bob), CYAN_L)
    return img


def make_runestone(k=0):
    """Menhir con runas que brillan"""
    c = PX(1, 1, 76)
    c.shadow(0.15, 0.2, 0.88, 0.86)

    def fn(x, y, z):
        if z >= 62:
            return None
        t = z / 62
        rx, ry = 0.26 * (1 - 0.35 * t), 0.16 * (1 - 0.25 * t)
        dx, dy = (x - 0.5) / rx, (y - 0.52) / ry
        if dx * dx + dy * dy > 1 - (t > 0.85) * (t - 0.85) * 5:
            return None
        n = (dx * 0.5, dy * 0.9, 0.3)
        col = _c(STONE)
        h = (int(x * 64) * 7 + int(z) * 3) % 11
        if h == 0:
            col = _sh(col, 0.85)
        if z < 10 and h < 4:
            col = _c("#4a6a3a")  # musgo
        return (col, n)

    vox(c, fn, 0.2, 0.8, 0.3, 0.75, 0, 62)
    img = c.outline()
    if ON:
        d = ImageDraw.Draw(img)
        X, Y = c.P(0.58, 0.6, 0)
        X, Y = round(X), round(Y)
        RUNES = [["#.#", ".#.", "#.#"], ["###", "#..", "###"], [".#.", "###", ".#."], ["#..", "##.", "#.#"]]
        pulse = (0.75, 0.9, 1.0, 0.9)[k]
        col = _sh(_c(CYAN_L), pulse)
        for j, rr in enumerate(RUNES):
            oy = Y - 16 - j * 11
            for yy, row in enumerate(rr):
                for xx, ch in enumerate(row):
                    if ch == "#":
                        d.point((X - 2 + xx, oy + yy), fill=col)
        _px_glow(img, X, Y - 30, 14, CYAN, int(60 + 50 * pulse))
    return img


def _blue_flame(k):
    fl = flame_img(FLAME_S, k)
    p = fl.load()
    for y in range(fl.height):
        for x in range(fl.width):
            r, g, b, a = p[x, y]
            if a:
                p[x, y] = (min(255, b + 60), min(255, g + 40), min(255, r + 30), a)
    return fl


def make_magic_lamp(k=0):
    """Farol con una llama azul que flota adentro"""
    c = PX(1, 1, 92)
    c.shadow(0.3, 0.3, 0.76, 0.76)
    c.box(0.38, 0.38, 0, 0.24, 0.24, 6, STONE_D, t_cobble)
    c.box(0.46, 0.46, 6, 0.08, 0.08, 58, "#2a2a34", t_iron)
    c.box(0.34, 0.34, 64, 0.32, 0.32, 3, "#2a2a34", t_iron)
    # jaula del farol (barrotes en las esquinas) y techito
    for (x, y) in ((0.36, 0.36), (0.6, 0.36), (0.36, 0.6), (0.6, 0.6)):
        c.box(x, y, 67, 0.04, 0.04, 14, "#2a2a34", ink=False)
    c.box(0.32, 0.32, 81, 0.36, 0.36, 3, "#2a2a34", t_iron)
    c.box(0.42, 0.42, 84, 0.16, 0.16, 4, ARC, t_plain)
    img = c.outline()
    X, Y = c.P(0.5, 0.5, 68)
    X, Y = round(X), round(Y)
    if ON:
        _px_glow(img, X, Y - 6, 15, CYAN, 170)
        fl = _blue_flame(k)
        img.alpha_composite(fl, (X - fl.width // 2, Y - fl.height - (0, 1, 1, 0)[k]))
    else:
        ImageDraw.Draw(img).rectangle([X - 1, Y - 4, X + 1, Y - 2], fill=_c("#4a5a6a"))
    return img


def make_cauldron(k=0):
    """Caldero de bruja burbujeando sobre brasas"""
    c = PX(1, 1, 64)
    c.shadow(0.12, 0.12, 0.9, 0.9)
    for (lx, ly) in ((0.24, 0.3), (0.7, 0.26), (0.5, 0.74)):
        c.box(lx, ly, 0, 0.07, 0.07, 8, "#2a2a30", ink=True)
    liquid = "#5ae04a" if ON else "#3a5a3a"

    def fn(x, y, z):
        if not (6 <= z < 30):
            return None
        dx, dy = (x - 0.5) * 32, (y - 0.5) * 32
        d = _mm.hypot(dx, dy)
        t = (z - 6) / 24
        R = 11 + 3.5 * _mm.sin(_mm.pi * (0.2 + 0.7 * t))
        if z >= 28:
            R = 13.5
        if d > R:
            return None
        if z >= 29:
            if d < R - 2.5:
                return liquid
            return "#4a4a54"
        n = (dx / max(d, 0.1), dy / max(d, 0.1), -0.5 * _mm.cos(_mm.pi * t))
        return ("#2e2e36", n)

    vox(c, fn, 0.0, 1.0, 0.0, 1.0, 6, 30)
    img = c.outline()
    X, Y = c.P(0.5, 0.5, 30)
    X, Y = round(X), round(Y)
    d = ImageDraw.Draw(img)
    # brasas debajo
    bx, by = c.P(0.5, 0.5, 2)
    for j, (dx, dy) in enumerate(((-6, 0), (-2, 1), (3, 0), (6, 1), (0, -1))):
        d.point((round(bx + dx), round(by + dy)), fill=_c("#ff8a3a" if (j + k) % 2 else "#ffd060"))
    if ON:
        # burbujas que suben y vapor verde
        for j, (dx, dy) in enumerate(((-5, 0), (3, -1), (0, 1), (6, 0))):
            if (j + k) % 4 < 2:
                d.ellipse([X + dx - 1, Y + dy - 2, X + dx + 1, Y + dy], fill=_c("#aaff8a"))
        for j in range(3):
            sy = Y - 8 - ((k * 5 + j * 9) % 22)
            sx = X - 4 + j * 4 + (1 if (k + j) % 2 else -1)
            d.ellipse([sx - 2, sy - 2, sx + 2, sy + 2], fill=(150, 240, 140, 120))
        _px_glow(img, X, Y - 4, 13, "#7af06a", 130)
    return img


def make_portal(k=0):
    """Arco de piedra con un remolino arcano (2 casillas)"""
    c = PX(2, 1, 110)
    c.shadow(0.0, 0.2, 2.0, 0.85)
    c.box(0.05, 0.3, 0, 1.9, 0.42, 4, STONE_D, t_cobble)
    for u in (0.12, 1.6):
        c.box(u, 0.34, 4, 0.28, 0.34, 70, STONE, t_brick)
    # arco: dovelas en semicírculo
    cx, cz, R0, R1 = 1.0, 74, 0.6, 0.88
    for j in range(9):
        a0 = _mm.pi * j / 9
        a1 = _mm.pi * (j + 1) / 9
        u0 = cx - _mm.cos(a0) * R1
        u1 = cx - _mm.cos(a1) * R1
        z0 = cz + _mm.sin(a0) * 20
        z1 = cz + _mm.sin(a1) * 20
        c.box(min(u0, u1), 0.34, min(z0, z1), max(0.08, abs(u1 - u0)), 0.34, abs(z1 - z0) + 8, STONE if j % 2 else "#9a96a0", t_plain)
    c.box(0.92, 0.32, 92, 0.16, 0.38, 10, ARC, t_plain)
    on = ON

    def vortex(a, b):
        u = a / 32
        if not (0.4 <= u <= 1.6):
            return None
        du, dz = (u - 1.0) * 32, b - 40
        # dentro del arco: rectángulo con tapa redonda
        if b > 70:
            if _mm.hypot(du, (b - 70) * 1.0) > 19:
                return None
        if abs(du) > 19:
            return None
        if not on:
            return _c("#2a2236") if (int(a) + int(b)) % 5 else _c("#3a3048")
        r = _mm.hypot(du, dz * 0.7)
        ang = _mm.atan2(dz, du) + r * 0.12 - k * _mm.pi / 4
        band = (ang / (2 * _mm.pi) * 3) % 1
        if r < 4:
            return _c("#ffffff")
        if band < 0.32:
            return _c(ARC_L) if r < 18 else _c(ARC)
        if band < 0.6:
            return _c(ARC)
        return _c("#3a1e6a")

    c.plane("left", ((0.4, 1.6), (0.52, 0.52), (4, 90)), vortex)
    # runas en los pilares
    def prune(a, b):
        if int(b) % 12 in (4, 5, 6) and 2 < a < 7:
            return _c(CYAN_L) if on else _c("#5a5a6a")
        return None

    for u in (0.12, 1.6):
        c.plane("left", ((u, u + 0.28), (0.68, 0.68), (10, 70)), prune)
    img = c.outline()
    if on:
        X, Y = c.P(1.0, 0.52, 44)
        _px_glow(img, round(X), round(Y), 30, ARC_L, 120)
        for j, (dx, dy) in enumerate(((-22, -30), (20, -14), (-16, 18), (24, 10), (0, -46))):
            if (j + k) % 3:
                _sparkle(img, round(X + dx), round(Y + dy), ARC_L, big=(j + k) % 2 == 0)
    return img


def make_fairy_ring(k=0):
    """Círculo de hongos que brillan (anillo de hadas)"""
    c = PX(1, 1, 40)
    img = c.img
    d = ImageDraw.Draw(img)
    cx, cy = c.P(0.5, 0.5, 0)
    cols = ("#ff8ad0", "#8ad0ff", "#c8a8ff")
    shrooms = []
    for j in range(9):
        a = j / 9 * 2 * _mm.pi
        shrooms.append((cx + _mm.cos(a) * 22, cy + _mm.sin(a) * 11, j))
    shrooms.sort(key=lambda s: s[1])
    for (x, y, j) in shrooms:
        x, y = round(x), round(y)
        h = 4 + (j * 3) % 4
        cap = _c(cols[j % 3]) if ON else _c("#c8b8a8")
        d.rectangle([x, y - h, x + 1, y], fill=_c("#efe6d4"))
        d.rectangle([x - 2, y - h - 2, x + 3, y - h], fill=cap)
        d.point((x - 1, y - h - 2), fill=_c("#ffffff"))
    img = c.outline()
    if ON:
        _px_glow(img, round(cx), round(cy) - 3, 24, "#ffb0e8", 70)
        d = ImageDraw.Draw(img)
        for j in range(5):
            a = (j / 5 + k / 16) * 2 * _mm.pi
            x = round(cx + _mm.cos(a) * 12)
            y = round(cy - 10 - ((j * 7 + k * 3) % 14) + _mm.sin(a) * 4)
            _sparkle(img, x, y, ("#ffd0f0", "#d0f0ff", "#fff0a0")[j % 3])
    return img


def make_mage_tower(k=0):
    """Torre del mago (3×3): piedra, ventanas que brillan y techo cónico morado"""
    c = PX(3, 3, 230)
    c.shadow(0.15, 0.15, 2.9, 2.9, 80)
    on = ON
    CX = CY = 1.5
    R = 30.0

    def fn(x, y, z):
        dx, dy = (x - CX) * 32, (y - CY) * 32
        if abs(dx) > 40 or abs(dy) > 40:
            return None
        d = _mm.hypot(dx, dy)
        ang = _mm.atan2(dy, dx)
        n = (dx / max(d, 0.1), dy / max(d, 0.1), 0)
        if z < 132:
            Rz = R + (3 if z < 8 else 0)
            if d > Rz:
                return None
            # puerta al frente (mirando a la cámara: ángulo ~45°)
            fa = abs(ang - _mm.pi / 4)
            if fa < 0.32 and z < 30 + _mm.sqrt(max(0, 0.1 - fa * fa / 1.1)) * 20:
                return ("#5a3424" if int(ang * 60) % 4 else "#3a2014", n) if z < 30 else ("#4a2a1a", n)
            if fa < 0.38 and z < 34:
                return ("#6a6670", n)
            # ventanas
            for (wz, wa) in ((54, _mm.pi / 4), (54, _mm.pi / 4 + 0.95), (54, _mm.pi / 4 - 0.95), (94, _mm.pi / 4 + 0.5), (94, _mm.pi / 4 - 0.5)):
                if abs(ang - wa) < 0.13 and wz <= z < wz + 16 + (2 if abs(ang - wa) < 0.07 else 0):
                    if abs(ang - wa) > 0.1 or z >= wz + 15:
                        return ("#3a3640", n)
                    if on:
                        return ("#ffe08a" if z < wz + 9 else "#ffc860", (0, 0, 1))
                    return ("#1e2234", n)
            # banda de runas
            if 116 <= z < 121:
                if on and int(ang * 40) % 3 == 0:
                    return (CYAN_L, (0, 0, 1))
                return ("#4a4652", n)
            # sillares
            row = int(z // 8)
            col = int(((ang / (2 * _mm.pi)) * 22 + (0.5 if row % 2 else 0)) // 1)
            if z % 8 < 1 or ((ang / (2 * _mm.pi)) * 22 + (0.5 if row % 2 else 0)) % 1 < 0.06:
                return ("#5a5662", n)
            tint = 0.9 + ((row * 7 + col * 13) % 5) * 0.04
            base = _sh(_c(STONE), tint)
            if z < 14 and (row + col) % 3 == 0:
                base = _c("#5a7a4a")
            return (base, n)
        if z < 137:
            # alero de madera
            if d > R + 6:
                return None
            return ("#4a2e1e", n if d > R + 4 else (0, 0, 1))
        if z < 214:
            t = (z - 137) / 77
            rr = (R + 7) * (1 - t) ** 1.15
            if d > rr:
                return None
            row = int((z - 137) // 6)
            sh = 1.0 if (int((ang / (2 * _mm.pi)) * 24 + row * 0.5) % 2) else 0.9
            if (z - 137) % 6 < 1:
                sh = 0.72
            col = _sh(_c("#5a3a8a"), sh)
            if row % 5 == 2 and int(ang * 30) % 7 == 0:
                col = _c("#d8b050")  # estrellitas doradas
            return (col, (n[0] * 0.75, n[1] * 0.75, 0.66))
        return None

    vox(c, fn, 0.2, 2.8, 0.2, 2.8, 0, 214)
    img = c.outline()
    X, Y = c.P(1.5, 1.5, 214)
    X, Y = round(X), round(Y)
    d = ImageDraw.Draw(img)
    # remate: varita dorada con una estrella
    d.line([(X, Y), (X, Y - 10)], fill=_c("#b08a3a"), width=1)
    star = spr(["..k..", ".kyk.", "kyYyk", ".kyk.", "k.k.k"], {"k": "#5a4a1a", "y": "#e8c050", "Y": "#fff4b0"})
    img.alpha_composite(star, (X - 2, Y - 15))
    if on:
        _px_glow(img, X, Y - 13, 12, "#fff0a0", 150)
    return img, X, Y


def tower_orbs(img, X, Y, k):
    img = img.copy()
    if True:
        # orbes que giran alrededor del techo
        for j in range(3):
            a = (j / 3 + k / 12) * 2 * _mm.pi
            ox = round(X + _mm.cos(a) * 30)
            oy = round(Y + 40 + _mm.sin(a) * 12)
            _px_glow(img, ox, oy, 6, (ARC_L, CYAN_L, "#ffd0f0")[j], 170)
            _sparkle(img, ox, oy, (ARC_L, CYAN_L, "#ffd0f0")[j])
    return img


# ── taberna ──
def make_potions(k=0):
    """Repisa angosta de pociones que brillan"""
    c = PX(1, 1, 92)
    c.shadow(0.05, 0.05, 0.95, 0.5)
    c.box(0.05, 0.02, 0, 0.9, 0.14, 86, T_DARK, t_wood)
    for u in (0.05, 0.85):
        c.box(u, 0.16, 0, 0.1, 0.32, 84, T_WOOD, t_wood)
    for z in (0, 28, 56, 84):
        c.box(0.15, 0.16, z, 0.7, 0.32, 3, T_WOOD, t_wood)
    img = c.outline()
    POT = [("#e04a8a", "#ff9ad0"), ("#4ad0e0", "#b0f4ff"), ("#8a5ae0", "#d0b0ff"), ("#5ae04a", "#c0ffa0"), ("#f0c040", "#fff0a0")]
    j = 0
    for z in (3, 31, 59):
        for u in (0.3, 0.5, 0.7):
            a, b = POT[(j * 2 + z) % len(POT)]
            if j % 2:
                rows = [".c.", ".k.", "kak", "kbak"[:3], "kaak"[:3], "kkk"]
                rows = [".c..", ".kk.", "kbak", "kaak", "kaak", ".kk."]
            else:
                rows = ["..c..", "..k..", ".kbk.", "kbaak", "kaaak", "kaaak", ".kkk."]
            im = spr(rows, {"k": "#1a1418", "a": a if ON else _sh(_c(a), 0.6), "b": b, "c": "#b88a5a"})
            X, Y = c.P(u, 0.32, z)
            img.alpha_composite(im, (round(X - im.width / 2), round(Y - im.height)))
            if ON and (j + k) % 3 == 0:
                _sparkle(img, round(X), round(Y - im.height - 2), b)
            j += 1
    return img


def make_crystal_ball(k=0):
    """Mesita con mantel y una bola de cristal con humo de colores"""
    c = PX(1, 1, 60)
    c.shadow(0.15, 0.15, 0.88, 0.88)
    c.box(0.2, 0.2, 0, 0.6, 0.6, 26, "#4a2a5a", t_plain)

    def fringe(a, b):
        if b < 4:
            return _c("#d8b050") if int(a) % 3 == 0 else None
        if 22 < b:
            return _c("#d8b050") if int(a) % 4 == 0 else None
        return None

    c.plane("left", ((0.2, 0.8), (0.8, 0.8), (0, 26)), fringe)
    c.box(0.42, 0.42, 26, 0.16, 0.16, 3, T_BRASS, t_plain)
    img = c.outline()
    X, Y = c.P(0.5, 0.5, 29)
    X, Y = round(X), round(Y)
    d = ImageDraw.Draw(img)
    R = 7
    for yy in range(-R, R + 1):
        for xx in range(-R, R + 1):
            dd = _mm.hypot(xx, yy)
            if dd > R:
                continue
            if dd > R - 1:
                col = _c("#5a6a8a")
            else:
                a = _mm.atan2(yy, xx) + dd * 0.5 - k * 0.8
                band = (a / (2 * _mm.pi) * 2) % 1
                col = _c("#b0e8ff") if not ON else (_c("#d0b0ff") if band < 0.35 else _c("#7ad8f0") if band < 0.6 else _c("#5a3a9a"))
                if xx < -2 and yy < -2 and dd < 4:
                    col = _c("#ffffff")
            d.point((X + xx, Y - R - 1 + yy), fill=col)
    if ON:
        _px_glow(img, X, Y - R - 1, 14, ARC_L, 150)
    return img


def make_floating_candles(k=0):
    """Velas que flotan solas en el aire"""
    c = PX(1, 1, 110)
    img = c.img
    d = ImageDraw.Draw(img)
    spots = [(0.3, 0.4, 70), (0.65, 0.35, 84), (0.5, 0.7, 62), (0.75, 0.65, 76), (0.25, 0.75, 88)]
    tops = []
    for j, (x, y, z) in enumerate(sorted(spots, key=lambda s: s[0] + s[1])):
        bob = ((j + k) % 4 in (1, 2)) * 1
        X, Y = c.P(x, y, z + bob)
        X, Y = round(X), round(Y)
        h = 9 + (j * 3) % 5
        d.rectangle([X - 1, Y - h, X + 1, Y], fill=_c("#f0e6cc"))
        d.line([(X + 1, Y - h), (X + 1, Y)], fill=_c("#c8b898"))
        d.point((X - 1, Y - h + 3), fill=_c("#ffffff"))
        d.point((X, Y - h - 1), fill=_c("#3a3030"))
        tops.append((X, Y - h - 1, j))
    img = c.outline()
    if ON:
        for (X, Y, j) in tops:
            _px_glow(img, X, Y - 3, 5, "#ffc060", 70)
            paste_flame(img, X, Y - 1, k + j, size="T", sparks=False)
    return img


save_anim("wd_crystal", make_wd_crystal)
save_anim("wd_runestone", make_runestone)
save_anim("wd_magic_lamp", make_magic_lamp)
save_anim("wd_cauldron", make_cauldron)
save_anim("wd_portal", make_portal)
save_anim("wd_fairy_ring", make_fairy_ring)
save_anim("tv_potions", make_potions)
save_anim("tv_crystal_ball", make_crystal_ball)
save_anim("tv_candles", make_floating_candles)


def _tower_all():
    global ON
    ON = False
    off, _, _ = make_mage_tower(0)
    for r in range(4):
        save(off.transpose(Image.FLIP_LEFT_RIGHT) if r % 2 else off, f"wd_mage_tower_{r}")
    ON = True
    body, X, Y = make_mage_tower(0)
    for k in range(4):
        im = tower_orbs(body, X, Y, k)
        for r in range(4):
            save(im.transpose(Image.FLIP_LEFT_RIGHT) if r % 2 else im, f"wd_mage_tower_{r}_on" + (f"_a{k}" if k else ""))
    ON = False


_tower_all()
print("magia lista")


# ════════════════════ fuente de la plaza ════════════════════
def _fountain_body(on, k):
    c = PX(3, 3, 118)
    c.shadow(0.05, 0.05, 2.95, 2.95, 60)
    W_D, W_M, W_L = "#2a6aa8", "#3a8ac8", "#7ac8f0"
    S = "#a8a298"

    def stone(dx, dy, z, n, light=1.0):
        a = _mm.atan2(dy, dx)
        row = int(z // 5)
        col = int((a / (2 * _mm.pi) * 28 + (0.5 if row % 2 else 0)) // 1)
        if z % 5 < 1 or ((a / (2 * _mm.pi) * 28 + (0.5 if row % 2 else 0)) % 1) < 0.07:
            return (_sh(_c(S), 0.68 * light), n)
        t = 0.9 + ((row * 7 + col * 11) % 5) * 0.04
        return (_sh(_c(S), t * light), n)

    def water(d, z):
        col = W_M
        if (d - k * 2.5) % 8 < 1:
            col = "#5eaae2"
        if d < 2:
            col = W_L
        return (col, (0, 0, 1))

    def fn(x, y, z):
        z = int(z)
        dx, dy = (x - 1.5) * 32, (y - 1.5) * 32
        ad, bd = abs(dx), abs(dy)
        do = max(ad, bd, (ad + bd) / 1.414)
        d = _mm.hypot(dx, dy)
        n = (dx / max(d, 0.1), dy / max(d, 0.1), 0)
        # pila octagonal
        if z < 16 and do <= 44:
            if do > 37:
                if z >= 14:
                    return ("#c8c2b6", (0, 0, 1))  # borde
                if z < 2:
                    return (_sh(_c(S), 0.7), n)
                # runas en la cara de afuera
                if on and 6 <= z < 10 and int((_mm.atan2(dy, dx) + 3.2) * 9) % 4 == 0:
                    return (CYAN_L, (0, 0, 1))
                return stone(dx, dy, z, n)
            if z < 11:
                if z == 10:
                    return water(d, z)
                return (W_D, n)
        # columna, tazón de en medio, columna alta y tazón de arriba
        if z < 36 and d <= 6.5:
            return stone(dx, dy, z, n, 0.95)
        if 34 <= z < 41:
            R = 9 + (z - 34) * 1.5
            if d <= R:
                if z >= 39 and d < R - 2:
                    return water(d, z) if z == 39 else None
                return ("#c8c2b6", (0, 0, 1)) if z == 40 else stone(dx, dy, z, n)
        if 40 <= z < 62 and d <= 4:
            return stone(dx, dy, z, n, 0.95)
        if 60 <= z < 66:
            R = 4 + (z - 60) * 1.3
            if d <= R:
                if z >= 64 and d < R - 1.6:
                    return water(d, z) if z == 64 else None
                return ("#c8c2b6", (0, 0, 1)) if z == 65 else stone(dx, dy, z, n)
        return None

    vox(c, fn, 0.05, 2.95, 0.05, 2.95, 0, 66)
    img = c.outline()
    d = ImageDraw.Draw(img)
    # Cascadas: del tazón de arriba al de en medio y de ahí a la pila (solo las de enfrente)
    def stream(r0, z0, r1, z1, n_streams, ph):
        for j in range(n_streams):
            a = (j / n_streams) * 2 * _mm.pi + ph
            if _mm.cos(a) + _mm.sin(a) < 0.2:
                continue
            steps = int(z0 - z1) * 2
            for s in range(steps):
                t = s / steps
                rr = r0 + (r1 - r0) * (t ** 0.5)
                zz = z0 - (z0 - z1) * t
                X, Y = c.P(1.5 + _mm.cos(a) * rr / 32, 1.5 + _mm.sin(a) * rr / 32, zz)
                lit = ((s // 2 + k * 2 + j) % 5) < 2
                col = (220, 244, 255, 230) if lit else (120, 190, 240, 200)
                if on:
                    d.point((round(X), round(Y)), fill=col)
            if on:
                X, Y = c.P(1.5 + _mm.cos(a) * r1 / 32, 1.5 + _mm.sin(a) * r1 / 32, z1)
                sp = (k + j) % 3
                d.point((round(X) - 1 - sp, round(Y) - 1 - sp), fill=(230, 248, 255, 255))
                d.point((round(X) + 1 + sp, round(Y) - 1 - (sp + 1) % 3), fill=(200, 236, 255, 255))

    stream(9.5, 64, 13, 40, 8, 0.2)
    stream(19, 40, 26, 11, 10, 0.0)
    # Cristal mágico que flota arriba
    X, Y = c.P(1.5, 1.5, 66)
    X, Y = round(X), round(Y)
    bob = (0, 1, 2, 1)[k] if on else 0
    cr = _crystal(CYAN, CYAN_L, "#2a6a8a") if on else _crystal("#6a8a9a", "#9ab0c0", "#3a4a5a")
    if on:
        _px_glow(img, X, Y - 18 - bob, 14, CYAN_L, 140)
    img.alpha_composite(cr, (X - cr.width // 2, Y - 10 - cr.height - bob if on else Y - cr.height))
    if on:
        for j, (dx, dy) in enumerate(((-9, -26), (8, -18), (-5, -34), (10, -30))):
            if (j + k) % 2 == 0:
                _sparkle(img, X + dx, Y + dy - bob, CYAN_L)
        # brillitos en el agua de la pila
        for j in range(6):
            a = j / 6 * 2 * _mm.pi + k * 0.5
            wx, wy = c.P(1.5 + _mm.cos(a) * 0.9, 1.5 + _mm.sin(a) * 0.9, 10)
            if (j + k) % 2:
                d.point((round(wx), round(wy)), fill=(240, 252, 255, 255))
    return img


def _fountain_all():
    global ON
    ON = False
    off = _fountain_body(False, 0)
    for r in range(4):
        save(off.transpose(Image.FLIP_LEFT_RIGHT) if r % 2 else off, f"wd_fountain_{r}")
    for k in range(4):
        im = _fountain_body(True, k)
        for r in range(4):
            save(im.transpose(Image.FLIP_LEFT_RIGHT) if r % 2 else im, f"wd_fountain_{r}_on" + (f"_a{k}" if k else ""))


_fountain_all()
print("fuente lista")
