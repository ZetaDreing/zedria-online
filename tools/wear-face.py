# Ranura «cara»: maquillajes y la nariz de payaso. Se ejecuta DENTRO de
# tools/hotel-art.py (al final), como wear-goth.py. Solo se ven de frente.
# Aquí se dibuja directo en las coordenadas FINALES de la hoja (sin voltear),
# tomando como referencia la cara parada: ojos en x 14-16 y 20-22 (filas 10-12),
# boca en x 16-18 (fila 14). Cada cuadro se mueve con la cara (sentado baja).

_HEAD = Image.open(os.path.join(BASE_DIR, "head.png")).convert("RGBA")
_FACE = Image.open(os.path.join(BASE_DIR, "face.png")).convert("RGBA")


def _face_dy(c):
    ys = [y for y in range(CH) for x in range(CW) if _FACE.getpixel((c * CW + x, y))[3]]
    return min(ys) - 10


def _skin(c):
    """Pixeles de piel de la cara (cabeza sin contorno, sin ojos ni boca)"""
    out = set()
    for y in range(CH):
        for x in range(CW):
            ph = _HEAD.getpixel((c * CW + x, y))
            if ph[3] and ph[0] >= 60 and not _FACE.getpixel((c * CW + x, y))[3]:
                out.add((x, y))
    return out


def face_sheet(name, paint, outline=False):
    img = Image.new("RGBA", (CW * 4, CH * 2), (0, 0, 0, 0))
    for c in range(4):
        dy = _face_dy(c)
        pts = {}
        paint(pts, dy, c)
        if outline:
            for (x, y) in list(pts):
                for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if q not in pts:
                        pts.setdefault(q, OUT_INK)
        for (x, y), col in pts.items():
            if 0 <= x < CW and 0 <= y < CH:
                img.putpixel((c * CW + x, y), col)
    save(img, name)


def _put(pts, items, dy):
    for x, y, col in items:
        pts[(x, y + dy)] = col


def f_nose(pts, dy, c):
    # bolita redonda: 2 arriba, 4 en medio, 2 abajo, con brillo
    _put(pts, [(17, 12, BA), (16, 13, BA), (17, 13, HI), (18, 13, SH), (17, 14, SH)], dy)


def f_clown(pts, dy, c):
    for k in _skin(c):
        pts[k] = HI


def f_clown_2(pts, dy, c):
    _put(pts, [(15, 8, BA), (15, 9, BA), (21, 8, BA), (21, 9, BA), (15, 13, BA), (21, 13, BA), (14, 13, SH), (22, 13, SH), (15, 14, BA), (19, 14, BA)], dy)


def f_blush(pts, dy, c):
    _put(pts, [(14, 13, BA), (15, 13, BA), (21, 13, BA), (22, 13, BA)], dy)


def f_goth(pts, dy, c):
    _put(pts, [(16, 14, BA), (17, 14, SH), (18, 14, BA)], dy)


def f_goth_2(pts, dy, c):
    _put(pts, [(14, 10, BA), (13, 9, BA), (22, 9, BA), (15, 13, SH), (21, 13, SH)], dy)


def f_tear(pts, dy, c):
    _put(pts, [(21, 13, BA), (21, 14, SH)], dy)


def f_heart(pts, dy, c):
    _put(pts, [(20, 13, BA), (22, 13, BA), (21, 14, BA), (21, 13, SH)], dy)


def f_star(pts, dy, c):
    _put(pts, [(21, 12, BA), (20, 13, BA), (21, 13, HI), (22, 13, BA), (21, 14, BA)], dy)


def f_freckles(pts, dy, c):
    _put(pts, [(14, 13, BA), (16, 13, BA), (20, 13, BA), (22, 13, BA), (15, 14, BA)], dy)


def f_stitches(pts, dy, c):
    _put(pts, [(19, 14, BA), (20, 14, BA), (21, 14, BA), (20, 13, SH), (21, 13, SH)], dy)


def f_piercing(pts, dy, c):
    _put(pts, [(19, 14, (200, 208, 224, 255)), (17, 15, (200, 208, 224, 255))], dy)


face_sheet("face_clown_nose", f_nose)
for _name, _fn in [
    ("face_clown", f_clown),
    ("face_clown_2", f_clown_2),
    ("face_blush", f_blush),
    ("face_goth", f_goth),
    ("face_goth_2", f_goth_2),
    ("face_tear", f_tear),
    ("face_heart", f_heart),
    ("face_star", f_star),
    ("face_freckles", f_freckles),
    ("face_stitches", f_stitches),
    ("face_piercing", f_piercing),
]:
    face_sheet(_name, _fn)
print("maquillajes listos")
