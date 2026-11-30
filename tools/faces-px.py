# Rostros (para siempre, se eligen en el armario) y expresiones (por un ratito,
# desde el menú de gestos). Se ejecuta DENTRO de tools/hotel-art.py, como
# wear-face.py. Coordenadas FINALES de la hoja (sin voltear), tomando la cara
# parada: ojo A en x 14-16 (contorno 14, blanco 15, pupila 16), ojo B en x 20-22
# (pupila 20, blanco 21, contorno 22), filas 10-12; boca en x 16-18 (fila 14).
# Cada cuadro se mueve con la cara (sentado baja 3).
#
# Cada una guarda dos hojas: la cara (contorno, blancos, boca y adornos) y sus
# pupilas en grises claros, que el juego pinta del color de ojos de cada quien:
#   face_<id> / eyes_<id>   (rostros)      expr_<id> / expr_<id>_eyes   (expresiones)

K = (0, 0, 0, 255)
WH = (255, 255, 255, 255)
WG = (234, 234, 234, 255)
P1 = (200, 200, 200, 255)  # pupila (arriba): se pinta con el color de ojos
P2 = (255, 255, 255, 255)  # pupila (abajo)
RED = (214, 52, 70, 255)
PINK = (240, 140, 160, 255)
BLUE = (96, 172, 236, 255)
BLUE_L = (180, 220, 250, 255)
ZZ = (210, 214, 236, 255)

_FACE_IMG = Image.open(os.path.join(BASE_DIR, "face.png")).convert("RGBA")


def _fdy(c):
    ys = [y for y in range(CH) for x in range(CW) if _FACE_IMG.getpixel((c * CW + x, y))[3]]
    return min(ys) - 10


def face_sheets(name, face, eyes=None):
    """face(put) y eyes(put) dibujan con put(x, y, color) en coordenadas de la cara parada"""
    for fn, out in ((face, name), (eyes, name + "_eyes" if name.startswith("expr_") else "eyes_" + name[5:])):
        if fn is None:
            continue
        img = Image.new("RGBA", (CW * 4, CH * 2), (0, 0, 0, 0))
        for c in range(4):
            dy = _fdy(c)
            pts = {}
            fn(lambda x, y, col: pts.__setitem__((x, y + dy), col))
            for (x, y), col in pts.items():
                if 0 <= x < CW and 0 <= y < CH:
                    img.putpixel((c * CW + x, y), col)
        save(img, out)


# ── piezas ──
def eye_box(put, side, top=10):
    """Ojo de siempre (contorno y blanco); la pupila va en la otra hoja"""
    if side == "A":
        put(15, top, K), put(16, top, K)
        for y in (top + 1, top + 2):
            put(14, y, K)
        put(15, top + 1, WG), put(15, top + 2, WH)
    else:
        put(20, top, K), put(21, top, K)
        for y in (top + 1, top + 2):
            put(22, y, K)
        put(21, top + 1, WG), put(21, top + 2, WH)


def pupils(put, side="AB", top=10):
    if "A" in side:
        put(16, top + 1, P1), put(16, top + 2, P2)
    if "B" in side:
        put(20, top + 1, P1), put(20, top + 2, P2)


def mouth_line(put, y=14):
    for x in (16, 17, 18):
        put(x, y, K)


def mouth_smile(put):
    put(15, 13, K), put(19, 13, K)
    for x in (16, 17, 18):
        put(x, 14, K)


def closed(put, side, y=11):
    xs = (14, 15, 16) if side == "A" else (20, 21, 22)
    for x in xs:
        put(x, y, K)


def happy_eye(put, side):
    if side == "A":
        put(14, 11, K), put(15, 10, K), put(16, 11, K)
    else:
        put(20, 11, K), put(21, 10, K), put(22, 11, K)


def blush(put):
    for x in (13, 14, 22, 23):
        put(x, 13, PINK)


# ══════════ rostros ══════════
def f_lashes(put):
    eye_box(put, "A"), eye_box(put, "B")
    put(13, 10, K), put(14, 9, K), put(22, 9, K), put(23, 10, K)
    mouth_line(put)


def f_sleepy(put):
    for s in "AB":
        eye_box(put, s)
    for x in (15, 16, 20, 21):
        put(x, 11, K)  # párpado a la mitad
    put(17, 14, K), put(18, 14, K)


def f_sleepy_eyes(put):
    put(16, 12, P2), put(20, 12, P2)


def f_cat(put):
    eye_box(put, "A"), eye_box(put, "B")
    for x, y in ((15, 13), (16, 14), (17, 13), (18, 14), (19, 13)):
        put(x, y, K)


def f_fang(put):
    eye_box(put, "A"), eye_box(put, "B")
    mouth_line(put)
    put(18, 15, WH)


def f_smile(put):
    eye_box(put, "A"), eye_box(put, "B")
    mouth_smile(put)


def f_dots(put):
    for x in (15, 16, 20, 21):
        for y in (11, 12):
            put(x, y, K)
    put(15, 11, (90, 90, 90, 255)), put(20, 11, (90, 90, 90, 255))
    mouth_line(put)


def f_big(put):
    for s, (o, w, p) in (("A", (14, 15, 16)), ("B", (22, 21, 20))):
        put(w, 9, K), put(p, 9, K)
        for y in (10, 11, 12):
            put(o, y, K)
        put(w, 10, WH), put(w, 11, WG), put(w, 12, WG)
    put(17, 14, K), put(16, 14, K)


def f_big_eyes(put):
    for p in (16, 20):
        put(p, 10, P1), put(p, 11, P1), put(p, 12, P2)


def f_serious(put):
    eye_box(put, "A"), eye_box(put, "B")
    put(14, 9, K), put(15, 9, K), put(16, 9, K), put(20, 9, K), put(21, 9, K), put(22, 9, K)
    put(16, 14, K), put(17, 14, K), put(18, 14, K)


def f_std_eyes(put):
    pupils(put)


FACES = [
    ("lashes", f_lashes, f_std_eyes),
    ("sleepy", f_sleepy, f_sleepy_eyes),
    ("cat", f_cat, f_std_eyes),
    ("fang", f_fang, f_std_eyes),
    ("smile", f_smile, f_std_eyes),
    ("dots", f_dots, None),
    ("big", f_big, f_big_eyes),
    ("serious", f_serious, f_std_eyes),
]


# ══════════ expresiones ══════════
def x_happy(put):
    happy_eye(put, "A"), happy_eye(put, "B")
    mouth_smile(put)
    put(17, 13, PINK)


def x_sad(put):
    eye_box(put, "A"), eye_box(put, "B")
    put(15, 8, K), put(16, 7, K)  # cejas tristes (lo de adentro arriba)
    put(21, 8, K), put(20, 7, K)
    put(17, 13, K), put(16, 14, K), put(18, 14, K)


def x_sad_eyes(put):
    put(16, 12, P2), put(20, 12, P2)


def x_angry(put):
    eye_box(put, "A"), eye_box(put, "B")
    put(14, 8, K), put(15, 8, K), put(16, 9, K)  # cejas enojadas
    put(22, 8, K), put(21, 8, K), put(20, 9, K)
    mouth_line(put, 14)
    put(17, 13, K)
    # la venita roja sobre la cabeza
    vein = [".R.R.", "RR.RR", ".....", "RR.RR", ".R.R."]
    for j, row in enumerate(vein):
        for i, ch in enumerate(row):
            if ch == "R":
                put(24 + i, j, RED)


def x_surprised(put):
    for (lo, hi) in ((13, 16), (19, 22)):
        for x in range(lo + 1, hi):
            put(x, 9, K), put(x, 13, K)
        for y in range(10, 13):
            put(lo, y, K), put(hi, y, K)
        for x in range(lo + 1, hi):
            for y in range(10, 13):
                put(x, y, WH)
    put(17, 14, K), put(16, 15, K), put(18, 15, K)


def x_surprised_eyes(put):
    put(15, 11, P1), put(20, 11, P1)


def x_cry(put):
    closed(put, "A"), closed(put, "B")
    for y in range(12, 16):
        put(15, y, BLUE if y % 2 else BLUE_L)
        put(21, y, BLUE if y % 2 else BLUE_L)
    put(16, 14, K), put(17, 13, K), put(18, 14, K)


def x_blush(put):
    happy_eye(put, "A"), happy_eye(put, "B")
    blush(put)
    put(16, 14, K), put(17, 13, K), put(18, 14, K)
    put(25, 5, BLUE), put(25, 6, BLUE), put(24, 6, BLUE_L)  # gotita


def x_sleep(put):
    closed(put, "A", 12), closed(put, "B", 12)
    put(17, 14, K)
    # zetas
    for ox, oy in ((23, 3), (27, 0)):
        for j, row in enumerate(["####", "..#.", ".#..", "####"]):
            for i, ch in enumerate(row):
                if ch == "#":
                    put(ox + i, oy + j, ZZ)


def x_wink(put):
    eye_box(put, "A")
    happy_eye(put, "B")
    mouth_smile(put)
    put(24, 8, (250, 210, 70, 255)), put(23, 9, (250, 210, 70, 255)), put(25, 9, (250, 210, 70, 255)), put(24, 10, (250, 210, 70, 255))


def x_wink_eyes(put):
    pupils(put, "A")


def x_love(put):
    for ox in (14, 20):
        for x, y in ((0, 10), (2, 10), (0, 11), (1, 11), (2, 11), (1, 12)):
            put(ox + x, y, RED)
        put(ox, 10, (250, 120, 140, 255))
    mouth_smile(put)
    blush(put)


EXPRS = [
    ("happy", x_happy, None),
    ("sad", x_sad, x_sad_eyes),
    ("angry", x_angry, f_std_eyes),
    ("surprised", x_surprised, x_surprised_eyes),
    ("cry", x_cry, None),
    ("blush", x_blush, None),
    ("sleep", x_sleep, None),
    ("wink", x_wink, x_wink_eyes),
    ("love", x_love, None),
]

for _id, _f, _e in FACES:
    face_sheets("face_" + _id, _f, _e)
for _id, _f, _e in EXPRS:
    face_sheets("expr_" + _id, _f, _e)
print("rostros y expresiones listos")
