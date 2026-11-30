# Fuego animado y utilería de las salas de acertijos (pixel art a mano).
# Se ejecuta dentro de tools/hotel-art.py, después de biomes-px.py y pxmap.py.
#
# Todo lo que tiene fuego guarda 4 cuadros prendido: «_on» y «_on_a1…_a3»
# (render.ts los va turnando). Las llamas son mapas de letras dibujados a mano.
import os as _fos
from collections import deque as _fdq

FIRE_COL = {
    "o": (150, 30, 30, 255),  # orilla roja oscura
    "r": (232, 84, 32, 255),
    "y": (255, 160, 42, 255),
    "Y": (255, 214, 74, 255),
    "w": (255, 246, 200, 255),
}

FLAME_M = [
    [
        ".....o.....",
        ".....o.....",
        "....oro....",
        "....oro....",
        "...orrro...",
        "...oryro...",
        "..orryyro..",
        "..oryyyro..",
        ".orryYyrro.",
        ".oryYYYyro.",
        ".oryYwYyro.",
        "oryyYwwYyro",
        "oryYwwwYyro",
        "oryYwwwYyro",
        "orryYwYyrro",
        ".orryyyrro.",
        "..ooorrooo.",
    ],
    [
        "........o..",
        ".......oo..",
        "......oro..",
        ".....orro..",
        "....orrro..",
        "...orryro..",
        "...oryyro..",
        "..orryyrro.",
        ".orryYyyro.",
        ".oryYYYyro.",
        ".oryYwYyrro",
        "oryyYwwYyro",
        "oryYwwwYyro",
        "oryYwwwYyro",
        "orryYwYyrro",
        ".orryyyrro.",
        "..ooorrooo.",
    ],
    [
        "...o....o..",
        "...oo..oo..",
        "..oro..oro.",
        "..oro.orro.",
        "..orroorro.",
        "..orryrrro.",
        "..oryyyro..",
        ".orryyyrro.",
        ".orryYyyro.",
        ".oryYYYyro.",
        ".oryYwYyro.",
        "oryyYwwYyro",
        "oryYwwwYyro",
        "oryYwwwYyro",
        "orryYwYyrro",
        ".orryyyrro.",
        "..ooorrooo.",
    ],
    [
        "..o........",
        "..oo.......",
        "..oro......",
        "..orro.....",
        "..orrro....",
        "..oryrro...",
        "..oryyro...",
        ".orryyrro..",
        ".oryyYyrro.",
        ".oryYYYyro.",
        "orryYwYyro.",
        "oryyYwwYyro",
        "oryYwwwYyro",
        "oryYwwwYyro",
        "orryYwYyrro",
        ".orryyyrro.",
        "..ooorrooo.",
    ],
]
FLAME_S = [
    ["...o...", "..oro..", "..oro..", ".orryo.", ".oryyo.", "oryYyro", "oryYwyo", "oryYwyo", "orryyro", ".ooroo."],
    [".....o.", "....oo.", "...oro.", "..orro.", ".oryro.", "oryYyro", "oryYwyo", "oryYwyo", "orryyro", ".ooroo."],
    ["..o..o.", "..oooo.", "..orro.", ".orrro.", ".oryyo.", "oryYyro", "oryYwyo", "oryYwyo", "orryyro", ".ooroo."],
    [".o.....", ".oo....", ".oro...", ".orro..", ".oryro.", "oryYyro", "oryYwyo", "oryYwyo", "orryyro", ".ooroo."],
]
FLAME_T = [
    [".o.", ".o.", "oyo", "oyo", "oYo", ".o."],
    ["..o", ".oo", "oyo", "oyo", "oYo", ".o."],
    [".o.", "oyo", "oyo", "oYo", "oYo", ".o."],
    ["o..", "oo.", "oyo", "oyo", "oYo", ".o."],
]


def flame_img(frames, k):
    rows = frames[k % 4]
    W, H = len(rows[0]), len(rows)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    p = im.load()
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch in FIRE_COL:
                p[x, y] = FIRE_COL[ch]
    return im


def paste_flame(img, cx, bottom, k, size="M", sparks=True):
    """Pega una llama con la base centrada en (cx, bottom)"""
    frames = {"M": FLAME_M, "S": FLAME_S, "T": FLAME_T}[size]
    fl = flame_img(frames, k)
    x0 = int(round(cx - fl.width / 2))
    y0 = int(bottom - fl.height + 1)
    img.alpha_composite(fl, (max(0, x0), max(0, y0)))
    if sparks and size != "T":
        # Chispas que suben (una posición distinta en cada cuadro)
        p = img.load()
        h = fl.height
        for sx, sy, col in (((k * 3) % 7 - 3, h + 2 + k * 2, "Y"), (((k * 5 + 2) % 9) - 4, h + 6 + (k * 3) % 5, "y")):
            X, Y = int(cx + sx), int(bottom - sy)
            if 0 <= X < img.width and 0 <= Y < img.height:
                p[X, Y] = FIRE_COL[col]


def place_px(img, spr, gx, gy):
    """Pone un dibujo de pxmap con su base al centro (gx) y el pie en gy"""
    img.alpha_composite(spr, (int(gx - spr.width // 2), int(gy - spr.height + 1)))


def save_frames(name, height, paint, toggle=True, anim=False):
    """Guarda las 4 vistas; paint(W, H, on, k) → imagen. Con anim: 4 cuadros prendido."""
    W, H = 64, 32 + height
    states = [(False, 0)]
    if toggle:
        states += [(True, k) for k in range(4 if anim else 1)]
    for on, k in states:
        im = paint(W, H, on, k)
        for r in range(4):
            out = im.transpose(Image.FLIP_LEFT_RIGHT) if r % 2 else im
            suffix = ("_on" if on else "") + (f"_a{k}" if on and k else "")
            save(out, f"{name}_{r}{suffix}")


# ════════════════════ braseros ════════════════════
PZ_FIRE = [
    "..kkekkkkkkkkekkkkek..",
    "iIIIIIIIIIIIIIIIIIIIIi",
    "iiiiiiiiiiiiiiiiiiiiii",
    ".iiiiiiiiiiiiiiiiiiii.",
    "..iiIiiiiiiiiiiiIiii..",
    "....iiiiiiiiiiiiii....",
    "......ssssssssss......",
    ".......ssssssss.......",
    ".......ssssssss.......",
    ".......sssgssss.......",
    ".......ssgggsss.......",
    ".......sssgssss.......",
    ".......ssgsgsss.......",
    ".......ssssssss.......",
    ".......ssssssss.......",
    "......ssssssssss......",
    ".....ssssssssssss.....",
    "....ttttttttttttttt...",
    "...tttttttttttttttttt.",
    "...tttttttttttttttttt.",
]


def pz_fire_paint(W, H, on, k):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 13, 5)
    pal = {"i": "#5a5462", "I": ("i", 1), "s": "#9a9284", "t": "#847c70", "k": ("=", "#2a2024"),
           "e": ("=", "#ff8a3a" if on else "#6a2a20"), "g": ("=", "#ffb84a" if on else "#4e4856")}
    spr = px_render(PZ_FIRE, pal)
    place_px(img, spr, gx, gy + 3)
    if on:
        top = gy + 3 - spr.height + 2
        paste_flame(img, gx - 4, top + 1, k + 1, "S")
        paste_flame(img, gx + 5, top + 1, k + 2, "S")
        paste_flame(img, gx, top + 1, k, "M")
    return img


save_frames("mn_pz_fire", 64, pz_fire_paint, anim=True)

BRAZIER = [
    "..kkekkkkkkkkkek..",
    "iIIIIIIIIIIIIIIIIi",
    "iiiiiiiiiiiiiiiiii",
    ".iiiiiiiiiiiiiiii.",
    "..iiIiiiiiiiiiii..",
    "....iiiiiiiiii....",
    ".....l..ll..l.....",
    "....l...ll...l....",
    "...l....ll....l...",
    "..l.....ll.....l..",
    ".l......ll......l.",
    "ll.....llll.....ll",
]


def brazier_paint(W, H, on, k):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 11, 4)
    pal = {"i": "#6a5a52", "I": ("i", 1), "l": "#4a4048", "k": ("=", "#2a2024"), "e": ("=", "#ff8a3a" if on else "#6a2a20")}
    spr = px_render(BRAZIER, pal)
    place_px(img, spr, gx, gy + 2)
    if on:
        top = gy + 2 - spr.height + 2
        paste_flame(img, gx - 3, top + 1, k + 2, "S")
        paste_flame(img, gx + 2, top + 1, k, "M")
    return img


save_frames("mn_brazier", 44, brazier_paint, anim=True)


# ════════════════════ piedra de reinicio ════════════════════
RESET = [
    ".....ssssss.....",
    "...ssssssssss...",
    "..ssssssssssss..",
    ".sssssggggsssss.",
    ".sssggssssggsss.",
    "ssssgsssssssgsss",
    "sssgssssssssssss",
    "sssgssssssgsssss",
    "sssgsssssgggssss",
    "ssssgssssgggggss",
    "sssssggssssssSss",
    "sssssssggggsssSs",
    "sSsssssssssssSSs",
    "ssssssssssssssSs",
    "sSsssssssssssSSs",
    "ssssssssssssssSs",
    "SSssssssssssSSSS",
    "SSSSSSSSSSSSSSSS",
    "tttttttttttttttttt",
    "tttttttttttttttttt",
]
RESET = [r.center(18, ".") for r in RESET]


def reset_paint(W, H, on, k):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 11, 4)
    # on = el acertijo ya se resolvió: la runa se apaga
    pal = {"s": "#7e7890", "S": ("s", -1), "t": "#6a6476", "g": ("=", "#4e4a5a" if on else "#9af0ff")}
    place_px(img, px_render(RESET, pal), gx, gy + 3)
    return img


save_frames("mn_pz_reset", 34, reset_paint)


# ════════════════════ palancas ════════════════════
LEVER = [
    "..ccc.............",
    ".cCccc............",
    ".ccccc............",
    "..ccc.............",
    "...hh.............",
    "....hh............",
    ".....hh...........",
    "......hh..........",
    ".......hh.........",
    "........hh........",
    "....bbbbbbbbbb....",
    "..bbbbbbbb#bbbbb..",
    ".bbbbbbb###bbbbbb.",
    ".BBBBBBBBBBBBBBBB.",
    ".BBBBBBBcBBBBBBBB.",
    ".BBBBBBcCcBBBBBBB.",
    ".BBBBBBBcBBBBBBBB.",
    "..BBBBBBBBBBBBBB..",
]


def lever_paint(col):
    def paint(W, H, on, k):
        img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        gx, gy = W // 2, H - 16
        _shadow(img, gx, gy, 10, 4)
        rows = [r[::-1] for r in LEVER] if on else LEVER
        pal = {"c": col, "C": ("c", 2), "h": "#8a5a34", "b": "#9a9284", "B": ("b", -1)}
        place_px(img, px_render(rows, pal), gx, gy + 3)
        return img

    return paint


for _c, _hex in (("rojo", "#e04a3a"), ("azul", "#3a7ae0"), ("verde", "#4ac04a"), ("amarillo", "#f0c83a")):
    save_frames(f"mn_lever_{_c}", 40, lever_paint(_hex))


# ════════════════════ mural ════════════════════
def _mural_rows():
    W, H = 26, 30
    R = []
    for y in range(H):
        row = ""
        for x in range(W):
            # arco arriba
            if y < 4 and abs(x - (W - 1) / 2) > 5 + y * 2.6:
                row += "."
            elif x in (0, W - 1) or y in (H - 1,):
                row += "S"
            else:
                row += "s"
        R.append(row)
    # marco tallado
    for y in range(5, 25):
        R[y] = R[y][:2] + "#" + R[y][3:-3] + "#" + R[y][-2:]
    R[5] = R[5][:2] + "#" * 22 + R[5][-2:]
    R[24] = R[24][:2] + "#" * 22 + R[24][-2:]
    # gemas de colores
    gem = "  11  22  33  44  "
    for yy in (8, 9):
        r = list(R[yy])
        for i, ch in enumerate(gem):
            if ch != " ":
                r[4 + i] = ch
        R[yy] = "".join(r)
    # dibujos de palancas talladas (rayas)
    for y, pat in ((14, "  d   d    d   d  "), (15, "   d   d    d   d "), (16, "  ddd ddd  ddd ddd"), (19, "  dddddddddddddddd"), (21, "  dd dd  ddd  dd d")):
        r = list(R[y])
        for i, ch in enumerate(pat):
            if ch != " ":
                r[4 + i] = ch
        R[y] = "".join(r)
    # base
    R.append("." + "t" * (W - 2) + ".")
    R.append("t" * W)
    return R


def mural_paint(W, H, on, k):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 14, 5)
    pal = {"s": "#9a9284", "S": ("s", -1), "t": "#7a7266", "d": ("=", "#5e584e"),
           "1": ("=", "#e04a3a"), "2": ("=", "#3a7ae0"), "3": ("=", "#4ac04a"), "4": ("=", "#f0c83a")}
    place_px(img, px_render(_mural_rows(), pal), gx, gy + 3)
    return img


save_frames("mn_mural", 52, mural_paint)


# ════════════════════ altar ════════════════════
ALTAR = [
    ".......oooo.......",
    "......oOOooo......",
    "......oOoooo......",
    "......oooooo......",
    ".......oooo.......",
    ".....pppppppp.....",
    "......pppppp......",
    "......sssssS......",
    "......sssssS......",
    "......sgsgsS......",
    "......sssssS......",
    "......sssssS......",
    "....ssssssssSS....",
    "..ttttttttttttTT..",
    ".tttttttttttttttT.",
    ".TTTTTTTTTTTTTTTT.",
]


def altar_paint(W, H, on, k):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 12, 4)
    pal = {"o": "#ffc83a" if on else "#6a6478", "O": ("o", 2), "p": "#c8a050", "s": "#9a9284", "S": ("s", -1),
           "t": "#8a8274", "T": ("t", -1), "g": ("=", "#ffe07a" if on else "#5e584e")}
    place_px(img, px_render(ALTAR, pal), gx, gy + 3)
    return img


save_frames("mn_altar", 40, altar_paint)


# ════════════════════ estatua guardiana (4 vistas) ════════════════════
GUARD_FRONT = [
    "..........ccc...........",
    ".........ccc............",
    "........mmmmmm..........",
    ".......mmmmmmmm.........",
    "......mmmmmmmmmm........",
    "......mMMMMMMMmm........",
    "......#gg#gg#Mmm........",
    "......mMMMMMMMmm........",
    ".......mmmmmmmm.........",
    ".....ppppmmmmpppp.......",
    "....pppppppppppppp......",
    "...ppppppmmmmpppppp.....",
    "...pppmmmmmmmmmmppp.....",
    "...aammmmmmmmmmmmmdddd..",
    "..aa.mmmmmmmmmmmmdddddd.",
    "..a..mmmmGmmmmmmmddDddd.",
    ".aa..mmmGGGmmmmmmdDDDdd.",
    ".a...mmmmGmmmmmmmddDddd.",
    "aa...mmmmmmmmmmmmdddddd.",
    "a....mmmmmmmmmmmmdddddd.",
    "W....bbbbbbbbbbbb.dddd..",
    "WW...mmmmmmmmmmmm..dd...",
    "WWW..mmmmmmmmmmmm.......",
    ".....mmmmm..mmmmm.......",
    ".....mmmmm..mmmmm.......",
    ".....mmmmm..mmmmm.......",
    ".....mmmmm..mmmmm.......",
    "....mmmmmm..mmmmmm......",
    "....mmmmmm..mmmmmm......",
    "..tttttttttttttttttttt..",
    ".tttttttttttttttttttttt.",
    ".TTTTTTTTTTTTTTTTTTTTTT.",
    ".TTTTTTTTTTTTTTTTTTTTTT.",
]
GUARD_BACK = [
    "W.......................",
    "WW........ccc...........",
    ".aa......ccc............",
    "..aa....mmmmmm..........",
    "...aa..mmmmmmmm.........",
    "....aammmmmmmmmm........",
    "......mmmmmmmmmm........",
    "......mmmmmmmmMm........",
    "......MmmmmmmmMm........",
    ".......MMMMMMMM.........",
    ".....ppppmmmmpppp.......",
    "....pppppppppppppp......",
    "...ppkkkkkkkkkkkkpp.....",
    "...pkkkkkkkkkkkkkkp.....",
    "...mkkkkkkkkkkkkkkm.....",
    "...mkkkkkkkkkkkkkkm.....",
    "...mkkkkkkkkkkkkkkm.....",
    "...mkkkKkkkkkKkkkkm.....",
    "....kkkKkkkkkKkkkk......",
    "....kkkkkkkkkkkkkk......",
    "....kkkKkkkkkKkkkk......",
    ".....kkkkkkkkkkkk.......",
    ".....mmmmm..mmmmm.......",
    ".....mmmmm..mmmmm.......",
    ".....mmmmm..mmmmm.......",
    ".....mmmmm..mmmmm.......",
    "....mmmmmm..mmmmmm......",
    "....mmmmmm..mmmmmm......",
    "..tttttttttttttttttttt..",
    ".tttttttttttttttttttttt.",
    ".TTTTTTTTTTTTTTTTTTTTTT.",
    ".TTTTTTTTTTTTTTTTTTTTTT.",
]
_GPAL = {"m": "#a8a090", "M": ("m", -1), "p": "#b8b0a0", "c": "#8a8274", "a": "#a0784a", "W": ("=", "#e8e4dc"),
         "d": "#9a9284", "D": ("=", "#c8a050"), "G": ("=", "#c8a050"), "b": "#8a8274", "k": "#9a9080", "K": ("k", -1),
         "t": "#8a8274", "T": ("t", -1), "g": ("=", "#ffd060")}
# r: 0 → abajo-izq (de frente) · 1 → arriba-izq (de espaldas) · 2 → arriba-der · 3 → abajo-der
for _r4, (_rows, _flip) in enumerate(((GUARD_FRONT, False), (GUARD_BACK, False), (GUARD_BACK, True), (GUARD_FRONT, True))):
    _im = Image.new("RGBA", (64, 32 + 60), (0, 0, 0, 0))
    _shadow(_im, 32, 32 + 60 - 16, 14, 5)
    _spr = px_render(_rows, _GPAL)
    if _flip:
        _spr = _spr.transpose(Image.FLIP_LEFT_RIGHT)
    place_px(_im, _spr, 32, 32 + 60 - 16 + 3)
    save(_im, f"mn_pstatue_{_r4}")


# ════════════════════ placa de runa (va pegada al piso) ════════════════════
def _plate_rows(on):
    W, H = 46, 25
    R = []
    for y in range(H):
        row = ""
        for x in range(W):
            u = abs(x - (W - 1) / 2) / (W / 2)
            v = abs(y - 11) / 11.5
            if u + v <= 1.0:
                row += "s"
            elif y > 11 and u + abs(y - 2 - 11) / 11.5 <= 1.0:
                row += "S"  # canto de la losa
            else:
                row += "."
        R.append(row)
    # runa: aro y cruz
    for y in range(H):
        r = list(R[y])
        for x in range(W):
            dx, dy = (x - (W - 1) / 2) / 12, (y - 11) / 6
            d = dx * dx + dy * dy
            if r[x] == "s" and (0.72 <= d <= 1.0 or (abs(y - 11) < 0.6 and abs(x - (W - 1) / 2) < 7) or (abs(x - (W - 1) / 2) < 0.6 and abs(y - 11) < 4)):
                r[x] = "g"
            if r[x] == "s" and abs(abs(x - (W - 1) / 2) / 2 - abs(y - 11)) < 0.5 and 2 < abs(y - 11) < 4:
                r[x] = "g"
        R[y] = "".join(r)
    return R


def plate_paint(W, H, on, k):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    pal = {"s": "#6a6676", "S": ("s", -1), "g": ("=", "#a8f4ff" if on else "#4a4656")}
    spr = px_render(_plate_rows(on), pal)
    img.alpha_composite(spr, (gx - spr.width // 2, gy - 12))
    return img


save_frames("mn_plate", 8, plate_paint)


# ════════════════════ Gaspar, el mercader errante ════════════════════
MERCHANT = [
    "................rrrrrr....",
    "...............rRrrrRrr...",
    "...............rrrrrrrr...",
    "..........hhhh..bbbbbbbb..",
    "........hhhhhhhhbbbbbbbbb.",
    ".......hhhhhhhhhhbbbbbbbb.",
    "..w...hhhhhhhhhhhhbbbbbbb.",
    ".www.hhhhhhhhhhhhhhbbbbbb.",
    "..w.HHHHHHHHHHHHHHHHbbbbb.",
    "..w....ffffffffff.bbbbbbb.",
    ".lll...f1ff1fffff.bbbbbbb.",
    "lLLLl..ffffffffff.bbpppbb.",
    "lLWLl..dddddddddd.bbpPpbb.",
    "lLLLl..ddddddddd..bbpppbb.",
    ".lll....ddddddd.cbbbbbbbb.",
    "..w...cccccccccccbbbbbbb..",
    "..w..ccccccccccccbbbbbbb..",
    "..waaccccccccccccbbbbbb...",
    "..wa.ccccccccccccccbbbb...",
    "..w..cccccgcccccccccc.....",
    "..w..eeeeeeeeeeeeeeee.....",
    "..w..ccccccccccccccccc....",
    "..w..cccccccccsssccccc....",
    "..w..cccccccccsssccccc....",
    "..w..ccccccccccccccccc....",
    "..w...cccccccccccccccc....",
    "..w...ccccccc..cccccc.....",
    "..w...kkkkk....kkkkk......",
    "..w..kkkkkk...kkkkkk......",
]
_LANTERN = ["#ffe07a", "#ffd060", "#fff0a0", "#ffc850"]


def merchant_paint(W, H, on, k):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 14, 5)
    rows = MERCHANT if k % 2 == 0 else px_bob(MERCHANT, 15)
    pal = {"r": "#8a5a3a", "R": ("r", -1), "h": "#5a3a6a", "H": ("h", -1), "b": "#9a6a3a", "p": "#7a7a88",
           "P": ("=", "#3a3a44"), "w": "#7a5a3a", "l": "#4a4048", "L": ("=", _LANTERN[k % 4]), "W": ("=", "#fffbe0"),
           "f": "#e8b88a", "1": ("=", "#2a1a20"), "d": "#d8d0c8", "c": "#4a6a5a", "a": "#3e5a4c", "g": ("=", "#e0b850"),
           "e": "#5a3a2a", "s": "#a87a4a", "k": "#4a3a30"}
    place_px(img, px_render(rows, pal), gx, gy + 3)
    return img


save_frames("mn_merchant", 70, merchant_paint, anim=True)


def _merch_rug_rows():
    W, H = 44, 22
    R = []
    for y in range(H):
        row = ""
        for x in range(W):
            u = abs(x - (W - 1) / 2) / (W / 2)
            v = abs(y - (H - 1) / 2) / (H / 2)
            row += "Q" if 0.86 <= u + v <= 1.0 else "q" if u + v < 0.86 else "."
        R.append(row)

    def put(x, y, t):
        for i, ch in enumerate(t):
            if ch != " ":
                r = list(R[y])
                r[x + i] = ch
                R[y] = "".join(r)

    # Mercancía: pociones, una espada, una gema y un pergamino
    put(12, 7, " 5 ")
    put(12, 8, "666")
    put(12, 9, "666")
    put(17, 9, " 7 ")
    put(17, 10, "888")
    put(17, 11, "888")
    put(22, 5, "        9")
    put(22, 6, "       9 ")
    put(22, 7, "      9  ")
    put(22, 8, "     9   ")
    put(22, 9, "   aa    ")
    put(22, 10, "  a  a   ")
    put(14, 13, "  bb  ")
    put(14, 14, " bbbb ")
    put(14, 15, "  bb  ")
    put(25, 12, "cccc")
    put(25, 13, "cddc")
    put(25, 14, "cccc")
    return R


def merch_rug_paint(W, H, on, k):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    pal = {"q": "#8a3a4a", "Q": "#d8a848", "5": ("=", "#e8e0d0"), "6": ("=", "#e04a4a"), "7": ("=", "#e8e0d0"),
           "8": ("=", "#4a8ae0"), "9": ("=", "#d8dce8"), "a": ("=", "#c8a050"), "b": ("=", "#7af0c8"),
           "c": ("=", "#e8d8b0"), "d": ("=", "#a08060")}
    spr = px_render(_merch_rug_rows(), pal)
    img.alpha_composite(spr, (gx - spr.width // 2, gy - spr.height // 2 + 1))
    return img


save_frames("mn_merch_rug", 8, merch_rug_paint, toggle=False)


# ════════════════════ fuego animado de lo que ya existía ════════════════════
def _fire_from_diff(name, comps_min=3):
    """Antorchas, fogatas, velas: con su dibujo apagado y el prendido se ubica
    cada llama (lo que cambia) y se cambia por una llama animada a mano."""
    for r in range(4):
        po = _fos.path.join(OUT, f"{name}_{r}.png")
        pn = _fos.path.join(OUT, f"{name}_{r}_on.png")
        if not (_fos.path.exists(po) and _fos.path.exists(pn)):
            return
        off = Image.open(po).convert("RGBA")
        onm = Image.open(pn).convert("RGBA")
        W, H = off.size
        a, b = off.load(), onm.load()
        diff = [[a[x, y] != b[x, y] and b[x, y][3] > 0 for x in range(W)] for y in range(H)]
        seen = [[False] * W for _ in range(H)]
        comps = []
        for y in range(H):
            for x in range(W):
                if diff[y][x] and not seen[y][x]:
                    q = _fdq([(x, y)])
                    seen[y][x] = True
                    pts = []
                    while q:
                        cx, cy = q.popleft()
                        pts.append((cx, cy))
                        for dx in (-1, 0, 1):
                            for dy in (-1, 0, 1):
                                X, Y = cx + dx, cy + dy
                                if 0 <= X < W and 0 <= Y < H and diff[Y][X] and not seen[Y][X]:
                                    seen[Y][X] = True
                                    q.append((X, Y))
                    if len(pts) >= comps_min:
                        comps.append(pts)
        if not comps:
            return
        for k in range(4):
            fr = off.copy()
            for j, pts in enumerate(comps):
                xs = [p[0] for p in pts]
                ys = [p[1] for p in pts]
                h = max(ys) - min(ys) + 1
                w = max(xs) - min(xs) + 1
                cx = (min(xs) + max(xs)) / 2
                bottom = max(ys)
                size = "T" if h < 9 else "S" if h < 17 else "M"
                if size == "M" and w > 16:
                    paste_flame(fr, cx - 6, bottom - 1, k + j + 1, "S", sparks=False)
                    paste_flame(fr, cx + 6, bottom - 1, k + j + 2, "S", sparks=False)
                paste_flame(fr, cx, bottom, k + j, size)
            save(fr, f"{name}_{r}_on" + (f"_a{k}" if k else ""))


for _n in ("mn_torch", "campfire", "dc_campfire", "candelabra", "cat_candles", "cat_candles_pink", "cat_candles_blue"):
    _fire_from_diff(_n)

print("fuego animado listo")


# ════════════════════ Capitana Ilse (misiones de Zedria) ════════════════════
ILSE = [
    "............rr..........",
    "...........rrrr.........",
    "..........rrRrr.........",
    ".......mmmmmmr..........",
    "......mmmmmmmm..........",
    ".....mmMMMMMmmm.........",
    ".....mffffffMmm.........",
    ".....f1ff1fffhh.........",
    ".....fffffffhhh.........",
    "......fffwffhhh.........",
    ".......ffffhhhh.........",
    ".....cccffffhhhcc.......",
    "....cpppbbbbbbppcc......",
    "...ccpppbbbbbbpppcc.....",
    "...ccppbbbGGbbbppcc.....",
    "...cc.pbbGGGGbbp.cc.....",
    "..scc.pbbbGGbbbp.cc.....",
    "..ssc.pbbbbbbbbp.cc.....",
    "..ssS.eeeeeeeeee.cc.....",
    "..Ssf.bbbbbbbbbb.cc.....",
    "...f..bbbbbbbbbb..c.....",
    "......bbbbbbbbbbb.c.....",
    "......bbbbb.bbbbb.......",
    "......lllll.lllll.......",
    "......lllll.lllll.......",
    "......lllll.lllll.......",
    ".....kkkkkk.kkkkkk......",
    ".....kkkkkk.kkkkkk......",
]


def ilse_paint(W, H, on, k):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 12, 5)
    rows = ILSE if k % 2 == 0 else px_bob(ILSE, 12)
    pal = {"r": "#c83a3a", "R": ("r", -1), "m": "#9aa4b8", "M": ("m", -2), "f": "#e8b88a", "1": ("=", "#2a1a20"),
           "w": ("=", "#b8505a"), "h": "#a8542a", "c": "#a83040", "p": "#9aa4b8", "b": "#3a5a9a", "G": ("=", "#e0b850"),
           "e": "#6a4a2a", "l": "#5a5a68", "k": "#4a3a30", "s": "#f0e4c8", "S": ("s", -1)}
    place_px(img, px_render(rows, pal), gx, gy + 3)
    # Un «!» dorado flotando encima (invita a hablar con ella)
    p = img.load()
    bx, by = gx - 1, gy + 3 - px_render(rows, pal).height - 10 - (1 if k in (1, 2) else 0)
    for (dx, dy, col) in [(0, 0, (255, 224, 122, 255)), (1, 0, (255, 224, 122, 255)), (0, 1, (255, 224, 122, 255)), (1, 1, (255, 224, 122, 255)),
                          (0, 2, (240, 190, 70, 255)), (1, 2, (240, 190, 70, 255)), (0, 3, (240, 190, 70, 255)), (1, 3, (240, 190, 70, 255)),
                          (0, 5, (255, 224, 122, 255)), (1, 5, (255, 224, 122, 255))]:
        if 0 <= bx + dx < W and 0 <= by + dy < H:
            p[bx + dx, by + dy] = col
    return img


save_frames("wd_npc_ilse", 64, ilse_paint, anim=True)
