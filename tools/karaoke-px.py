# Muebles del karaoke en pixel art (mismo estilo que tools/mine-px.py: contorno
# de tinta, rampas de color y texturas). Se ejecuta DENTRO de tools/hotel-art.py,
# después de mine-px.py (usa su lienzo PX y sus texturas).
#
# La pantalla gigante deja un hueco oscuro donde la página pone el video de
# YouTube: sus medidas están en src/hotel/karaoke.ts (KR_SCREEN) y aquí (abajo).
import math as _m
import random as _r

METAL = "#2a2a34"
METAL_L = "#4a4a58"
PLUM = "#6a2a5a"
GOLD = "#e0b04a"

# Hueco de la pantalla (en la cara de enfrente, y = SCR_Y): de a0 a a1 casillas a lo
# largo y de z0 a z1 pixeles de alto. Igual que KR_SCREEN en src/hotel/karaoke.ts.
SCR_A0, SCR_A1, SCR_Y, SCR_Z0, SCR_Z1 = 0.35, 5.65, 0.62, 72, 168


def _truss(c, x, y, sx, sy, z0, z1, vertical=True):
    """Torre de truss: dos largueros y zigzag"""
    c.box(x, y, z0, sx, sy, z1 - z0, METAL, t_iron)
    lay = c.layer()
    d = ImageDraw.Draw(lay)
    # zigzag en la cara de enfrente (y + sy)
    steps = int((z1 - z0) / 12)
    for k in range(steps):
        za, zb = z0 + k * 12, z0 + (k + 1) * 12
        a = c.P(x + (0 if k % 2 else sx), y + sy, za)
        b = c.P(x + (sx if k % 2 else 0), y + sy, zb)
        d.line([a, b], fill=_c(METAL_L))
    c.img.alpha_composite(lay)


def make_screen():
    c = PX(6, 1, 202)
    c.shadow(0.0, 0.2, 6.0, 0.9, 50)
    # Torres de truss a los lados y viga arriba
    _truss(c, 0.0, 0.42, 0.22, 0.22, 0, 194)
    _truss(c, 5.78, 0.42, 0.22, 0.22, 0, 194)
    c.box(0.0, 0.42, 186, 6.0, 0.22, 10, METAL, t_iron)
    # Pantalla: marco grueso negro con orilla
    c.box(0.22, 0.48, SCR_Z0 - 8, 5.56, 0.14, (SCR_Z1 - SCR_Z0) + 16, "#18161e", t_iron)

    def face(a, b):
        u = a / 32
        if not (SCR_A0 - 0.22 <= u <= SCR_A1 - 0.22) or not (8 <= b <= 8 + SCR_Z1 - SCR_Z0):
            return None
        # apagada: azul muy oscuro con rejilla de pixeles y un reflejo en diagonal
        bb = b - 8
        if int(u * 32 - bb * 0.9) % 70 in range(0, 14):
            return _c("#1c2440")
        return _c("#10142a") if (int(a) + int(bb)) % 2 else _c("#0e1226")

    c.plane("left", ((0.22, 5.78), (0.62, 0.62), (SCR_Z0 - 8, SCR_Z1 + 8)), face)
    # Focos colgados de la viga (latas)
    for k, x in enumerate((0.6, 1.8, 4.2, 5.4)):
        c.box(x, 0.46, 178, 0.16, 0.16, 8, "#1e1e26", t_iron)
        lx, ly = c.P(x + 0.08, 0.62, 178)
        ImageDraw.Draw(c.img).rectangle([lx - 2, ly - 1, lx + 1, ly + 1], fill=_c(("#ffe08a", "#ff9ad0", "#9ad0ff", "#ffe08a")[k]))
    # Monitores de piso al pie de la pantalla
    for x in (1.0, 4.4):
        c.box(x, 0.66, 0, 0.6, 0.3, 12, "#22202a", t_iron)

        def grille(a, b):
            return _c("#3a3844") if (int(a) + int(b)) % 2 else _c("#2a2832")

        c.plane("left", ((x + 0.06, x + 0.54), (0.96, 0.96), (2, 10)), grille)
    return c.outline()


def make_speaker():
    c = PX(1, 1, 84)
    c.shadow(0.1, 0.1, 0.92, 0.92)
    c.box(0.16, 0.2, 0, 0.68, 0.6, 80, "#24222c", t_iron)
    c.box(0.14, 0.18, 80, 0.72, 0.64, 3, "#3a3844")

    def cones(a, b):
        u = a / 32
        # bocina grande abajo, mediana y tweeter arriba
        for (cu, cz, r) in ((0.34, 22, 13), (0.34, 50, 9), (0.34, 70, 4)):
            d = _m.hypot((u - cu) * 32, (b - cz) * 1.0)
            if d <= r:
                if d <= r * 0.28:
                    return _c("#5a5866")
                if d >= r - 1.2:
                    return _c("#8a8898")
                ring = int(d) % 3 == 0
                return _c("#1a1820") if ring else _c("#2c2a34")
        return None

    c.plane("left", ((0.16, 0.84), (0.8, 0.8), (0, 80)), cones)
    # Lucecita de encendido
    lx, ly = c.P(0.78, 0.8, 76)
    ImageDraw.Draw(c.img).point((lx, ly), fill=_c("#5ad46a"))
    return c.outline()


def make_mic():
    c = PX(1, 1, 66)
    c.shadow(0.25, 0.25, 0.8, 0.8)
    d = ImageDraw.Draw(c.img)
    base = c.P(0.5, 0.5, 0)
    for (dx, dy) in ((0.28, 0.0), (-0.16, 0.24), (-0.12, -0.26)):
        d.line([c.P(0.5, 0.5, 4), c.P(0.5 + dx, 0.5 + dy, 0)], fill=_c("#2a2a34"), width=2)
    # Tubo
    d.line([c.P(0.5, 0.5, 2), c.P(0.5, 0.5, 46)], fill=_c("#5a5a68"), width=2)
    d.line([c.P(0.5, 0.5, 2), c.P(0.5, 0.5, 46)], fill=_c("#8a8a98"), width=1)
    # Brazo hacia enfrente y el micrófono
    d.line([c.P(0.5, 0.5, 46), c.P(0.5, 0.86, 54)], fill=_c("#5a5a68"), width=2)
    mx, my = c.P(0.5, 0.9, 56)
    d.rectangle([mx - 1, my - 1, mx + 1, my + 5], fill=_c("#2a2a34"))
    d.ellipse([mx - 3, my - 6, mx + 3, my], fill=_c("#9aa0ac"))
    for k in range(-2, 3):
        d.point((mx + k, my - 3), fill=_c("#5a5e6a"))
    d.point((mx - 1, my - 5), fill=_c("#e4e8ee"))
    return c.outline()


def make_spot():
    c = PX(1, 1, 80)
    c.shadow(0.2, 0.2, 0.85, 0.85)
    d = ImageDraw.Draw(c.img)
    for (dx, dy) in ((0.3, 0.0), (-0.18, 0.26), (-0.14, -0.28)):
        d.line([c.P(0.5, 0.5, 30), c.P(0.5 + dx, 0.5 + dy, 0)], fill=_c("#2a2a34"), width=2)
    d.line([c.P(0.5, 0.5, 26), c.P(0.5, 0.5, 52)], fill=_c("#4a4a58"), width=2)
    # Horquilla y lata del reflector (mirando hacia el escenario, arriba a la derecha)
    c.box(0.36, 0.36, 50, 0.28, 0.28, 18, "#1e1e26", t_iron)
    c.box(0.4, 0.4, 68, 0.2, 0.2, 4, "#2a2a34", ink=False)
    # aletas
    c.line((0.36, 0.64, 68), (0.3, 0.72, 74), "#3a3a46")
    c.line((0.64, 0.36, 68), (0.72, 0.3, 74), "#3a3a46")
    # lente (cara de enfrente)
    lens = "#fff4c8" if ON else "#4a4a56"

    def lensf(a, b):
        d2 = _m.hypot(a - 4.5, b - 9)
        if d2 <= 6.5:
            return _c("#ffffff") if ON and d2 < 2.2 else _c(lens)
        if d2 <= 7.5:
            return _c("#8a8a98")
        return None

    c.plane("left", ((0.36, 0.64), (0.64, 0.64), (50, 68)), lensf)
    return c.outline()


# ── letras para el letrero (5 × 7) ──
_LET = {
    "K": ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
    "A": [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    "R": ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
    "O": [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    "E": ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
}


def make_sign():
    c = PX(3, 1, 96)
    c.shadow(0.0, 0.2, 3.0, 0.9, 50)
    # Postes y tablero
    for x in (0.3, 2.6):
        c.box(x, 0.45, 0, 0.1, 0.1, 40, METAL, t_iron)
    c.box(0.06, 0.4, 38, 2.88, 0.18, 52, "#3a1a36", t_wood)

    # Foquitos de la orilla (marquesina de teatro) y las letras
    def board(a, b):
        u = a / 32
        if b < 0 or b > 52 or u < 0 or u > 2.88:
            return None
        on = ON
        # orilla de focos cada 6 pixeles
        W = 2.88 * 32
        if b < 6 or b > 46 or a < 6 or a > W - 6:
            if int(a) % 6 in (2, 3) and int(b) % 6 in (2, 3):
                return _c("#fff0b0") if on else _c("#8a7a50")
            return _c("#2a1026")
        # letras
        txt = "KARAOKE"
        lw = len(txt) * 11 - 1
        lx0 = (2.88 * 32 - lw) / 2
        ly0 = (52 - 14) / 2
        if lx0 <= a < lx0 + lw and ly0 <= b < ly0 + 14:
            k = int((a - lx0) // 11)
            i = int(((a - lx0) % 11) // 2) if (a - lx0) % 11 < 10 else 9
            j = int(6 - (b - ly0) // 2)
            if i < 5 and 0 <= j < 7 and _LET[txt[k]][j][i] == "#":
                return _c("#ffe08a") if on else _c("#a08a5a")
        return None

    c.plane("left", ((0.06, 2.94), (0.58, 0.58), (38, 90)), board)
    return c.outline()


def make_jukebox():
    c = PX(1, 1, 92)
    c.shadow(0.08, 0.08, 0.94, 0.94)
    c.box(0.14, 0.24, 0, 0.72, 0.5, 64, "#7a3a2a", t_wood)
    # Panel de adelante: rejilla, botones y el arco de colores de arriba
    def front(a, b):
        u = a / 32
        if b < 3 or b > 64 or u < 0.06 or u > 0.66:
            return None
        cx = 0.36 * 32
        if b > 40:
            # arco
            d = _m.hypot(a - cx, (b - 40) * 1.2)
            if d > 12:
                return None
            if d > 9.5:
                return _c(("#e0453a", "#f0b83a", "#4ac46a", "#3a8ae0")[int((b - 40) // 6) % 4])
            return _c("#fff4d0") if (int(a) + int(b)) % 3 else _c("#f6dca0")
        if b > 26:
            # ventanita de los discos
            return _c("#1a1420") if not (30 <= b <= 36 and 4 <= a <= 18) else _c(("#e0b04a", "#c8d0dc")[int(a) % 2])
        if b > 18:
            # botones
            return _c("#e4e8ee") if int(a) % 3 == 1 else _c("#3a1a14")
        # rejilla de la bocina
        return _c("#b88a4a") if int(a) % 2 == 0 or int(b) % 3 == 0 else _c("#3a1a14")

    c.plane("left", ((0.14, 0.86), (0.74, 0.74), (0, 70)), front)
    # tapa curva arriba
    c.box(0.18, 0.28, 64, 0.64, 0.42, 4, "#9a4a32", t_wood)
    c.box(0.24, 0.34, 68, 0.52, 0.3, 3, "#b45a3a", t_wood)
    return c.outline()


def make_table():
    c = PX(1, 1, 56)
    c.shadow(0.2, 0.2, 0.85, 0.85)
    d = ImageDraw.Draw(c.img)
    bx, by = c.P(0.5, 0.5, 0)
    d.ellipse([bx - 9, by - 4, bx + 9, by + 4], fill=_c("#22202a"), outline=INKC)
    d.rectangle([bx - 1, by - 38, bx + 1, by], fill=_c("#8a8a98"))
    d.line([(bx + 1, by - 38), (bx + 1, by)], fill=_c("#5a5a68"))
    tx, ty = c.P(0.5, 0.5, 38)
    d.ellipse([tx - 15, ty - 7, tx + 15, ty + 7], fill=_c("#3a1a36"), outline=INKC)
    d.ellipse([tx - 14, ty - 7, tx + 14, ty + 5], fill=_c("#5a2a54"))
    d.arc([tx - 14, ty - 7, tx + 14, ty + 5], 200, 320, fill=_c("#8a4a80"))
    # vasos
    for (gx, gy, col) in ((tx - 6, ty - 2, "#f0b83a"), (tx + 5, ty, "#e05a8a")):
        d.rectangle([gx - 2, gy - 8, gx + 2, gy], fill=_c("#d8e4ee"), outline=INKC)
        d.rectangle([gx - 1, gy - 5, gx + 1, gy - 1], fill=_c(col))
        d.point((gx + 2, gy - 10), fill=_c("#4ac46a"))
        d.line([(gx + 1, gy - 8), (gx + 2, gy - 11)], fill=_c("#e4e8ee"))
    return c.outline()


# ── sillón con respaldo (4 vistas de verdad, con respaldo aparte de espaldas) ──
VELVET = "#8a2a4a"


def _sofa(r, only_back=False):
    w, d = (1, 2) if r % 2 else (2, 1)
    c = PX(w, d, 52)
    if not only_back:
        c.shadow(0.0, 0.0, w, d, 60)
    # dónde va el respaldo: 0 atrás (y = 0), 1 a la izquierda (x = 0), 2 enfrente (y = d), 3 a la derecha (x = w)
    back = {
        0: (0.04, 0.04, w - 0.08, 0.26),
        1: (0.04, 0.04, 0.26, d - 0.08),
        2: (0.04, d - 0.3, w - 0.08, 0.26),
        3: (w - 0.3, 0.04, 0.26, d - 0.08),
    }[r]
    seat = {
        0: (0.04, 0.26, w - 0.08, d - 0.3),
        1: (0.26, 0.04, w - 0.3, d - 0.08),
        2: (0.04, 0.04, w - 0.08, d - 0.3),
        3: (0.04, 0.04, w - 0.3, d - 0.08),
    }[r]

    def tufted(f, a, b, cc):
        if f == "top":
            return cc
        if int(a) % 10 == 5 and int(b) % 8 == 4:
            return _c(GOLD)
        if (int(a) + int(b)) % 10 == 0 or (int(a) - int(b)) % 10 == 0:
            return _sh(cc, 0.8)
        return cc

    def draw_back():
        x, y, sx, sy = back
        c.box(x, y, 0, sx, sy, 34, VELVET, tufted)
        c.box(x, y, 34, sx, sy, 2, "#c89a3c", ink=True)

    def draw_seat():
        x, y, sx, sy = seat
        c.box(x, y, 0, sx, sy, 12, "#5a1a30", t_plain)
        c.box(x + 0.03, y + 0.03, 12, sx - 0.06, sy - 0.06, 8, VELVET, tufted)
        # brazos
        if r % 2 == 0:
            for ax in (0.0, w - 0.14):
                c.box(ax, 0.04, 0, 0.14, d - 0.08, 26, VELVET, tufted)
        else:
            for ay in (0.0, d - 0.14):
                c.box(0.04, ay, 0, w - 0.08, 0.14, 26, VELVET, tufted)

    if only_back:
        draw_back()
    elif r in (0, 1):
        draw_back()
        draw_seat()
    else:
        draw_seat()
        draw_back()
    return c.outline()


def save_sofa(name):
    for r in range(4):
        save(_sofa(r), f"{name}_{r}")
        if r >= 2:
            save(_sofa(r, True), f"{name}_{r}_front")


save4("kr_screen", make_screen)
save4("kr_speaker", make_speaker)
save4("kr_mic", make_mic)
save4("kr_spot", make_spot, toggle=True)
save4("kr_sign", make_sign, toggle=True)
save4("kr_jukebox", make_jukebox)
save4("kr_table", make_table)
save_sofa("kr_sofa")
print("karaoke listo")
