# Muebles de exterior (parques y cafetería al aire libre) con temática medieval
# de fantasía. Se ejecuta DENTRO de tools/hotel-art.py al final (después de
# magic-px.py): usa PX (mine-px), vox/spr/_barrel_fn/_round_top/save_anim
# (tavern-px), _px_glow/_sparkle (magic-px) y las llamas (fire-px).
import math as _om

OW = "#8a5a36"  # madera
OWD = "#5a3824"  # madera oscura
OWL = "#b07a4a"  # madera clara
OST = "#9a968e"  # piedra
OSTD = "#6a665e"
ORED = "#a83a32"
OCREAM = "#efe2c2"
MUG = ["kkkkk.", "kwwwkk", "kyyyk.k", "kyyykk", "kyyyk.", "kkkkk."]
MUG_PAL = {"k": "#2a2228", "w": "#f4ecd8", "y": "#c8963a"}
CUP = [".kkk.", "kwwwk", "kcccKk", "kcccK.", ".kkk."]
CUP_PAL = {"k": "#3a2a24", "w": "#f4ecd8", "c": "#e8e0d0", "K": "#3a2a24"}
BREAD = [".kkkk.", "kbBbbk", "kbbBbk", ".kkkk."]
BREAD_PAL = {"k": "#5a3418", "b": "#c8803a", "B": "#e8b060"}
APPLE = [".g.", "krk", "krk", ".k."]
APPLE_PAL = {"g": "#4a8a3a", "k": "#5a1a14", "r": "#c83a2a"}


# ════════════ parque ════════════
def make_swing():
    """Columpio de madera con dos asientos"""
    c = PX(2, 1, 92)
    c.shadow(0.05, 0.1, 1.95, 0.9)
    for u in (0.12, 1.8):
        c.line((u, 0.12, 0), (u + 0.04, 0.5, 74), OWD, 4)
        c.line((u, 0.88, 0), (u + 0.04, 0.5, 74), OW, 4)
    c.box(0.06, 0.44, 72, 1.88, 0.12, 6, OWD, t_wood)
    for u in (0.55, 1.25):
        for du in (0.0, 0.26):
            c.line((u + du, 0.52, 72), (u + du, 0.56, 24), "#c8b890", 1)
        c.box(u - 0.04, 0.46, 20, 0.34, 0.16, 3, OWL, t_wood)
    return c.outline()


def make_seesaw():
    """Subibaja de tablón sobre un tronco"""
    c = PX(2, 1, 44)
    c.shadow(0.05, 0.2, 1.95, 0.8)

    def fn(x, y, z):
        # tronco (pivote)
        dy, dz = (y - 0.5) * 32, z - 6
        if 0.85 <= x < 1.15 and _om.hypot(dy, dz) < 6:
            return ("#6a4630", (0, dy / 6, dz / 6))
        if 0.08 <= x < 1.92 and 0.4 <= y < 0.6:
            top = 12 + (x - 1.0) * 9
            if top - 3 <= z < top:
                return OWL if z >= top - 1 else OW
        # agarraderas
        for hx, top in ((0.25, 12 + (0.25 - 1) * 9), (1.75, 12 + (1.75 - 1) * 9)):
            if abs(x - hx) < 0.04 and 0.42 <= y < 0.58 and top <= z < top + 7:
                return "#3a3a42"
        return None

    vox(c, fn, 0.05, 1.95, 0.3, 0.7, 0, 30)
    return c.outline()


def make_well():
    """Pozo de los deseos: piedra, techito de tejas y su cubeta"""
    c = PX(2, 2, 120)
    c.shadow(0.1, 0.1, 1.9, 1.9)

    def fn(x, y, z):
        dx, dy = (x - 1) * 32, (y - 1) * 32
        d = _om.hypot(dx, dy)
        n = (dx / max(d, 0.1), dy / max(d, 0.1), 0)
        if z < 24 and d <= 22:
            if d < 16:
                return ("#1e3a5a" if z < 16 else None) if z >= 15 else None
            if z >= 22:
                return ("#b8b2a6", (0, 0, 1))
            row = int(z // 6)
            a = _om.atan2(dy, dx)
            if z % 6 < 1 or ((a / (2 * _om.pi)) * 14 + (0.5 if row % 2 else 0)) % 1 < 0.08:
                return (OSTD, n)
            return (_sh(_c(OST), 0.92 + ((row * 3 + int(a * 7)) % 4) * 0.04), n)
        # techo de dos aguas (a lo largo de x)
        if 74 <= z < 100 and 0.25 <= x < 1.75:
            half = (100 - z) * 0.95
            if abs(dy) <= half and abs(dy) > half - 4:
                return ("#8a3a2a" if int(z) % 4 else "#6a2a1e", (0, 0.6 if dy > 0 else -0.6, 0.8))
            if abs(dy) <= half and (x < 0.27 or x >= 1.73):
                return OWD
        return None

    vox(c, fn, 0.2, 1.8, 0.2, 1.8, 0, 100)
    for u in (0.4, 1.52):
        c.box(u, 0.94, 20, 0.08, 0.12, 56, OWD, t_wood)
    c.line((0.4, 1.0, 62), (1.6, 1.0, 62), "#4a2e1a", 3)
    c.line((1.0, 1.0, 62), (1.0, 1.0, 40), "#c8b890", 1)
    c.box(0.92, 0.94, 30, 0.16, 0.14, 10, OW, t_wood)
    return c.outline()


def make_gazebo():
    """Glorieta: piso de piedra, seis postes y techo de pizarra morado"""
    c = PX(3, 3, 170)
    c.shadow(0.1, 0.1, 2.9, 2.9, 70)
    posts = [(_om.cos(k * _om.pi / 3 + 0.5) * 36, _om.sin(k * _om.pi / 3 + 0.5) * 36) for k in range(6)]

    def fn(x, y, z):
        dx, dy = (x - 1.5) * 32, (y - 1.5) * 32
        d = _om.hypot(dx, dy)
        a = _om.atan2(dy, dx)
        n = (dx / max(d, 0.1), dy / max(d, 0.1), 0)
        if z < 6:
            if d <= 44:
                if z == 5:
                    return "#c8c2b6" if d < 42 else "#8a8478"
                return (OSTD, n)
            return None
        if z < 82:
            for (px, py) in posts:
                if _om.hypot(dx - px, dy - py) < 2.6:
                    return ("#e8dcc0" if z > 76 or z < 9 else OCREAM, ((dx - px) / 2.6, (dy - py) / 2.6, 0))
            # barandal bajito entre los postes
            if 24 <= z < 27 and 34 < d < 38:
                return (OW, n)
            return None
        if z < 86:
            return ("#4a2e1a", (0, 0, 1)) if d < 48 else None
        if z < 140:
            t = (z - 86) / 54
            rr = 48 * (1 - t) ** 1.1
            if d > rr:
                return None
            row = int((z - 86) // 5)
            sh = 1.0 if int((a / (2 * _om.pi)) * 18 + row * 0.5) % 2 else 0.9
            if (z - 86) % 5 < 1:
                sh = 0.72
            return (_sh(_c("#5a3a8a"), sh), (n[0] * 0.7, n[1] * 0.7, 0.7))
        if z < 148 and d < 2:
            return "#d8b050"
        return None

    # Primero el piso y los postes; el techo va después y los tapa bien
    vox(c, lambda x, y, z: fn(x, y, z) if z < 86 else None, 0.1, 2.9, 0.1, 2.9, 0, 86)
    vox(c, lambda x, y, z: fn(x, y, z) if z >= 82 else None, 0.1, 2.9, 0.1, 2.9, 82, 148)
    img = c.outline()
    X, Y = c.P(1.5, 1.5, 148)
    star = spr(["..k..", ".kyk.", "kyYyk", ".kyk.", "..k.."], {"k": "#5a4a1a", "y": "#e8c050", "Y": "#fff4b0"})
    img.alpha_composite(star, (round(X) - 2, round(Y) - 5))
    return img


def make_haybale():
    c = PX(1, 1, 34)
    c.shadow(0.12, 0.12, 0.92, 0.92)

    def fn(x, y, z):
        if not (0.15 <= x < 0.85 and 0.2 <= y < 0.8 and z < 20):
            return None
        # orillas redondeadas
        ex = min(x - 0.15, 0.85 - x) * 32
        ey = min(y - 0.2, 0.8 - y) * 32
        ez = min(z, 20 - z)
        if min(ex, ez) < 3 and _om.hypot(max(0, 3 - ex), max(0, 3 - ez)) > 3:
            return None
        if abs(x - 0.35) < 0.02 or abs(x - 0.65) < 0.02:
            return "#8a5a2a"  # cordel
        k = (int(x * 64) * 7 + int(z) * 13 + int(y * 64) * 3) % 9
        return "#d8b050" if k < 5 else "#e8c868" if k < 7 else "#b89038"

    vox(c, fn, 0.1, 0.9, 0.15, 0.85, 0, 20)
    return c.outline()


def make_lantern_post(k=0):
    """Farol colgante en un poste de gancho (luz cálida)"""
    c = PX(1, 1, 100)
    c.shadow(0.32, 0.32, 0.72, 0.72)
    c.box(0.4, 0.4, 0, 0.2, 0.2, 6, OSTD, t_cobble)
    c.box(0.46, 0.46, 6, 0.08, 0.08, 78, "#2a2a34", t_iron)
    c.line((0.5, 0.5, 82), (0.5, 0.82, 82), "#2a2a34", 2)
    c.line((0.5, 0.82, 82), (0.5, 0.82, 76), "#2a2a34", 1)
    c.box(0.43, 0.76, 62, 0.14, 0.12, 13, "#2a2a34", t_iron)
    img = c.outline()
    X, Y = c.P(0.5, 0.88, 66)
    X, Y = round(X), round(Y)
    d = ImageDraw.Draw(img)
    d.rectangle([X - 2, Y - 7, X + 1, Y - 1], fill=_c("#ffd070" if ON else "#5a4a3a"))
    if ON:
        _px_glow(img, X, Y - 4, 13, "#ffc060", 150)
        paste_flame(img, X, Y - 1, k, size="T", sparks=False)
    return img


def make_rose_arch():
    """Arco de rosas (se puede pasar por debajo)"""
    c = PX(2, 1, 96)
    rnd = _om.sin
    cx, cz, R = 1.0, 50, 26

    def fn(x, y, z):
        if not (0.38 <= y < 0.62):
            return None
        u = (x - cx) * 32
        if z < cz:
            if abs(abs(u) - R) > 5:
                return None
        else:
            if abs(_om.hypot(u, z - cz) - R) > 5:
                return None
        h = (int(x * 97) * 31 + int(z) * 17 + int(y * 61) * 7) % 23
        xi, zi, yi = int(x * 32) // 3, int(z) // 3, int(y * 32) // 3
        cl = ((xi * 73856093) ^ (zi * 19349663) ^ (yi * 83492791)) % 7
        if cl == 0:
            return "#d83a5a" if h % 2 else "#f06a80"  # racimo de rosas
        if cl == 5 and h % 3 == 0:
            return "#fff0f4"
        if h in (11, 15):
            return "#2e6a2e"
        return "#4a8a3a" if h % 3 else "#5ea04a"

    vox(c, fn, 0.05, 1.95, 0.38, 0.62, 0, 82)
    return c.outline()


def make_knight_statue():
    """Estatua de un caballero con escudo y espada, en su pedestal"""
    c = PX(1, 1, 112)
    c.shadow(0.12, 0.12, 0.9, 0.9)
    c.box(0.18, 0.18, 0, 0.64, 0.64, 6, OSTD, t_cobble)
    c.box(0.24, 0.24, 6, 0.52, 0.52, 18, OST, t_brick)
    c.box(0.2, 0.2, 24, 0.6, 0.6, 3, OSTD, t_cobble)
    S = "#a8a49c"

    def fn(x, y, z):
        dx, dy = (x - 0.5) * 32, (y - 0.5) * 32
        d = _om.hypot(dx, dy)
        n = (dx / max(d, 0.1), dy / max(d, 0.1), 0.2)
        if 27 <= z < 46 and abs(dx) < 3.5 and (abs(dy - 2) < 2 or abs(dy + 2) < 2):
            return (S, n)  # piernas
        if 46 <= z < 68 and d < 6.5 - (z - 46) * 0.03:
            return (S, n)  # torso
        if 68 <= z < 70 and d < 4:
            return S
        if 70 <= z < 81 and _om.hypot(dx, dy, (z - 75) * 1.0) < 5.5:
            return (S if not (z < 76 and dy > 3 and abs(dx) < 3 and int(z) % 2) else "#5a5650", (dx / 5, dy / 5, (z - 75) / 5))
        # escudo (a la izquierda, al frente)
        if 48 <= z < 66 and -9 < dx < -3 and 5 < dy < 8:
            return ("#8a8478" if abs(dx + 6) > 1 else "#c8b890", (0, 1, 0))
        # espada en alto (a la derecha)
        if abs(dx - 8) < 1.2 and abs(dy) < 1.2 and 56 <= z < 96:
            return "#c8c4bc"
        if abs(dx - 8) < 3.2 and abs(dy) < 1 and 62 <= z < 64:
            return "#8a8478"
        return None

    vox(c, fn, 0.1, 0.9, 0.1, 0.9, 27, 96)
    return c.outline()


def make_banner():
    """Estandarte con un escudo de armas"""
    c = PX(1, 1, 120)
    c.shadow(0.4, 0.4, 0.62, 0.62)
    c.box(0.42, 0.42, 0, 0.16, 0.16, 5, OSTD, t_cobble)
    c.box(0.47, 0.47, 5, 0.06, 0.06, 104, OWD, t_wood)
    c.box(0.2, 0.5, 100, 0.6, 0.04, 3, OWD, t_wood)

    def flag(a, b):
        u = a / 32
        W = 0.56 * 32
        if b < 6 and int(a) % 5 in (2, 3) and b < 6 - (a % 5):
            return None  # puntas rasgadas abajo
        cx = W / 2
        # escudo dorado con un león de pixeles simplificado (chevrón y estrella)
        if 22 < b < 52 and abs(a - cx) < 9 - max(0, 30 - b) * 0.35:
            if abs(a - cx) > 8 - max(0, 30 - b) * 0.35:
                return _c("#5a3a10")
            if abs((b - 36) - abs(a - cx) * 0.8) < 2:
                return _c(ORED)
            if b > 44 and abs(a - cx) < 2:
                return _c("#fff4b0")
            return _c("#d8a83a")
        if b > 66 or a < 1.5 or a > W - 1.5:
            return _c("#d8a83a")
        return _c("#2a4a8a") if int(a + b) % 9 else _c("#22407a")

    c.plane("left", ((0.22, 0.78), (0.54, 0.54), (28, 98)), flag)
    return c.outline()


# ════════════ cafetería al aire libre ════════════
def make_cafe_table():
    """Mesita redonda con sombrilla de rayas, café y pan"""
    c = PX(1, 1, 104)
    c.shadow(0.12, 0.12, 0.9, 0.9)
    c.box(0.38, 0.38, 0, 0.24, 0.24, 3, OWD, t_wood)
    c.box(0.46, 0.46, 3, 0.08, 0.08, 24, OWD, t_wood)
    vox(c, _round_top(0.5, 0.5, 0.4, 27, 30, OWL), 0.08, 0.92, 0.08, 0.92, 27, 30)
    c.paste(spr(CUP, CUP_PAL), 0.36, 0.6, 30)
    c.paste(spr(CUP, CUP_PAL), 0.62, 0.36, 30)
    c.paste(spr(BREAD, BREAD_PAL), 0.6, 0.62, 30)
    # palo y sombrilla
    c.box(0.485, 0.485, 30, 0.03, 0.03, 50, "#4a2e1a", ink=False)

    def umb(x, y, z):
        if not (74 <= z < 88):
            return None
        dx, dy = (x - 0.5) * 32, (y - 0.5) * 32
        d = _om.hypot(dx, dy)
        rr = 22 * (1 - (z - 74) / 14) ** 0.8
        if d > rr or d < rr - 3.5:
            return None
        a = _om.atan2(dy, dx)
        col = ORED if int((a + _om.pi) / (2 * _om.pi) * 10) % 2 else OCREAM
        if z == 74 and int(d) % 3 == 0:
            col = "#d8a83a"  # flequito
        return (col, (dx / max(d, 0.1) * 0.6, dy / max(d, 0.1) * 0.6, 0.8))

    vox(c, umb, -0.3, 1.3, -0.3, 1.3, 74, 88)
    return c.outline()


def make_trestle():
    """Mesa de caballete con pan, queso y tarros"""
    c = PX(2, 1, 54)
    c.shadow(0.05, 0.15, 1.95, 0.85)
    for u in (0.3, 1.6):
        c.line((u - 0.1, 0.25, 0), (u + 0.1, 0.75, 26), OWD, 3)
        c.line((u + 0.1, 0.25, 0), (u - 0.1, 0.75, 26), OW, 3)
    c.box(0.3, 0.46, 10, 1.4, 0.08, 3, OWD, t_wood)
    c.box(0.05, 0.2, 26, 1.9, 0.6, 4, OWL, t_wood)
    c.paste(spr(MUG, MUG_PAL), 0.35, 0.55, 30)
    c.paste(spr(MUG, MUG_PAL), 1.55, 0.4, 30)
    c.paste(spr(BREAD, BREAD_PAL), 0.95, 0.5, 30)
    cheese = spr(["..kkk", ".kyyk", "kyyYk", "kkkkk"], {"k": "#6a4a10", "y": "#e8c040", "Y": "#fff0a0"})
    c.paste(cheese, 1.25, 0.6, 30)
    c.paste(spr(APPLE, APPLE_PAL), 0.7, 0.65, 30)
    return c.outline()


def make_menu_board():
    """Pizarrón de caballete con el menú del día"""
    c = PX(1, 1, 64)
    c.shadow(0.2, 0.25, 0.8, 0.8)
    c.line((0.25, 0.42, 0), (0.28, 0.6, 50), OWD, 3)
    c.line((0.72, 0.42, 0), (0.7, 0.6, 50), OWD, 3)
    c.line((0.3, 0.3, 0), (0.5, 0.5, 46), OW, 2)
    c.box(0.22, 0.6, 14, 0.56, 0.05, 38, OWD, t_wood)
    TXT = ["###..#..###.###", "#...#.#.#...#..", "#...###.##..##.", "#...#.#.#...#..", "###.#.#.#...###"]

    def board(a, b):
        W = 0.56 * 32
        if a < 1.5 or a > W - 1.5 or b < 1.5 or b > 36.5:
            return _c(OWL)
        bb = 36 - b
        # «MENU» arriba, renglones abajo
        tx, ty = int(a - 1.5), int(bb - 3)
        if 0 <= ty < 5 and 0 <= tx < len(TXT[0]) and TXT[ty][tx] == "#":
            return _c("#f4f0e0")
        if bb > 12 and int(bb) % 6 == 0 and 3 < a < W - 3 - (int(bb) % 4) * 2:
            return _c("#c8c4b4")
        if bb > 12 and int(bb) % 6 == 0 and W - 6 < a < W - 3:
            return _c("#f0c060")
        return _c("#2a302c")

    c.plane("left", ((0.22, 0.78), (0.65, 0.65), (14, 52)), board)
    return c.outline()


def make_planter():
    """Jardinera de madera con flores"""
    c = PX(1, 1, 46)
    c.shadow(0.12, 0.12, 0.92, 0.92)
    c.box(0.15, 0.15, 0, 0.7, 0.7, 16, OW, t_wood)
    c.box(0.18, 0.18, 15, 0.64, 0.64, 1, "#3a2416", ink=False, rim=False)

    def fn(x, y, z):
        dx, dy = (x - 0.5) * 32, (y - 0.5) * 32
        if not (16 <= z < 30) or abs(dx) > 10 or abs(dy) > 10:
            return None
        bump = 30 - 4 * ((dx / 10) ** 2 + (dy / 10) ** 2) - (int(dx * 3 + dy * 5) % 3)
        if z >= bump:
            return None
        h = (int(x * 64) * 13 + int(y * 64) * 7 + int(z) * 5) % 17
        if z > bump - 3 and h in (0, 5, 9):
            return ("#e8506a", "#f6d365", "#b39ce8")[h % 3]
        if z > bump - 3 and h == 2:
            return "#ffffff"
        return "#4f9a3e" if h % 4 else "#3a7a2e"

    vox(c, fn, 0.15, 0.85, 0.15, 0.85, 16, 30)
    return c.outline()


def make_food_cart():
    """Carreta de pan y café con toldo de rayas"""
    c = PX(2, 1, 110)
    c.shadow(0.05, 0.1, 1.95, 0.92)
    c.box(0.15, 0.2, 14, 1.7, 0.6, 26, OW, t_wood)
    c.box(0.1, 0.16, 40, 1.8, 0.68, 3, OWL, t_wood)

    # ruedas a los lados (discos en el plano x-z, del lado de enfrente)
    def wheel(x, y, z):
        for wx in (0.45, 1.55):
            dx, dz = (x - wx) * 32, z - 12
            r = _om.hypot(dx, dz)
            if 0.8 <= y < 0.9 and r < 12:
                if r > 9.5 or abs(dx) < 1 or abs(dz) < 1 or abs(abs(dx) - abs(dz)) < 1:
                    return (OWD, (0, 1, 0))
                return None
        return None

    vox(c, wheel, 0.05, 1.95, 0.8, 0.9, 0, 25)
    for u in (0.15, 1.78):
        c.box(u, 0.2, 43, 0.06, 0.06, 44, OWD, t_wood)

    def awning(x, y, z):
        if not (0.05 <= x < 1.95):
            return None
        top = 92 - (y - 0.1) * 24
        if 0.1 <= y < 0.95 and top - 3 <= z < top:
            stripe = int((x - 0.05) * 32 / 8) % 2
            return (ORED if stripe else OCREAM, (0, 0.4, 0.9))
        if 0.9 <= y < 0.95 and top - 8 <= z < top and int(x * 32) % 8 < 6:
            return ORED if int((x - 0.05) * 32 / 8) % 2 else OCREAM  # flequito
        return None

    vox(c, awning, 0.05, 1.95, 0.1, 0.95, 60, 92)
    for (u, v, im) in ((0.4, 0.5, spr(BREAD, BREAD_PAL)), (0.7, 0.4, spr(BREAD, BREAD_PAL)), (1.1, 0.55, spr(CUP, CUP_PAL)), (1.35, 0.45, spr(CUP, CUP_PAL)), (1.6, 0.6, spr(APPLE, APPLE_PAL))):
        c.paste(im, u, v, 43)
    return c.outline()


def make_string_lights(k=0):
    """Guirnalda de farolitos entre dos postes"""
    c = PX(2, 1, 92)
    c.shadow(0.1, 0.4, 0.3, 0.6)
    c.shadow(1.7, 0.4, 1.9, 0.6)
    for u in (0.15, 1.78):
        c.box(u, 0.46, 0, 0.07, 0.07, 80, OWD, t_wood)
    img = c.outline()
    d = ImageDraw.Draw(img)
    pts = []
    for j in range(25):
        t = j / 24
        x = 0.18 + t * 1.63
        z = 78 - 14 * _om.sin(t * _om.pi)
        pts.append(c.P(x, 0.5, z))
    d.line(pts, fill=_c("#2a2228"), width=1)
    cols = ("#ffd070", "#ff9a5a", "#c8f0ff", "#ffb0d8")
    for j in range(2, 24, 3):
        X, Y = pts[j]
        X, Y = round(X), round(Y)
        col = cols[(j // 3) % len(cols)]
        if ON:
            _px_glow(img, X, Y + 3, 6, col, 120)
        dd = ImageDraw.Draw(img)
        dd.rectangle([X - 1, Y + 1, X + 1, Y + 4], fill=_c(col) if ON and (j + k) % 4 else _c("#6a5a3a") if not ON else _sh(_c(col), 0.8))
        dd.point((X, Y), fill=_c("#2a2228"))
    return img


def make_barrel_table():
    """Barril de pie que hace de mesa, con tarros"""
    c = PX(1, 1, 50)
    c.shadow(0.15, 0.15, 0.88, 0.88)
    vox(c, _barrel_fn(0.5, 0.5, 0, 30, 0.26, 0.04), 0.15, 0.85, 0.15, 0.85, 0, 31)
    vox(c, _round_top(0.5, 0.5, 0.36, 30, 33, OWL), 0.1, 0.9, 0.1, 0.9, 30, 33)
    c.paste(spr(MUG, MUG_PAL), 0.4, 0.58, 33)
    c.paste(spr(MUG, MUG_PAL), 0.62, 0.42, 33)
    return c.outline()


def f_cafe_chair(i, w, d, r):
    """Silla de madera de respaldo alto con cojín"""
    P, B, Fl = axes(i, r)
    wood, dark = hexc(OW), hexc(OWD)
    for (u, v) in ((0.22, 0.22), (0.7, 0.22), (0.22, 0.7), (0.7, 0.7)):
        B(u, v, 0, 0.08, 0.08, 15, dark)
    B(0.18, 0.18, 15, 0.64, 0.64, 3, wood)
    B(0.22, 0.22, 18, 0.56, 0.56, 2, hexc(ORED))
    for u in (0.2, 0.72):
        B(u, 0.16, 18, 0.08, 0.08, 22, dark, part="back")
    B(0.2, 0.15, 30, 0.6, 0.06, 6, wood, part="back")
    B(0.2, 0.15, 22, 0.6, 0.06, 3, wood, part="back")


def f_stool(i, w, d, r):
    """Banquito de madera: asiento grueso con orillas cortadas, cuatro patas y travesaños"""
    P, B, Fl = axes(i, r)
    wood, dark, light = hexc(OW), hexc(OWD), hexc(OWL)
    # patas
    for (u, v) in ((0.3, 0.3), (0.62, 0.3), (0.3, 0.62), (0.62, 0.62)):
        B(u, v, 0, 0.08, 0.08, 16, dark)
    # travesaños
    B(0.34, 0.32, 6, 0.3, 0.04, 2, wood)
    B(0.32, 0.34, 6, 0.04, 0.3, 2, wood)
    B(0.34, 0.64, 6, 0.3, 0.04, 2, wood)
    B(0.64, 0.34, 6, 0.04, 0.3, 2, wood)
    # asiento (en cruz para que se vea redondeado) y su tapa más clara
    B(0.24, 0.3, 16, 0.52, 0.4, 3, wood)
    B(0.3, 0.24, 16, 0.4, 0.52, 3, wood)
    B(0.26, 0.32, 19, 0.48, 0.36, 1, light)
    B(0.32, 0.26, 19, 0.36, 0.48, 1, light)


save4("ex_swing", make_swing)
furni("ex_stool", 1, 1, 30, f_stool)
save4("ex_seesaw", make_seesaw)
save4("ex_well", make_well)
save4("ex_gazebo", make_gazebo)
save4("ex_haybale", make_haybale)
save_anim("ex_lantern_post", make_lantern_post)
save4("ex_rose_arch", make_rose_arch)
save4("ex_knight_statue", make_knight_statue)
save4("ex_banner", make_banner)
save4("ex_cafe_table", make_cafe_table)
save4("ex_trestle", make_trestle)
save4("ex_menu_board", make_menu_board)
save4("ex_planter", make_planter)
save4("ex_food_cart", make_food_cart)
save_anim("ex_string_lights", make_string_lights)
save4("ex_barrel_table", make_barrel_table)
furni("ex_cafe_chair", 1, 1, 44, f_cafe_chair, seat_front=True)
print("exterior listo")
