# Ropa medieval (para los jugadores y para los NPC de Zedria). Se ejecuta DENTRO
# de tools/hotel-art.py, después de wear-goth.py (usa _tails, _keep, dress…).
# Las de dos colores traen su hoja «_2» (la parte del segundo color, en grises).


def _belt(pp, frame, row, keys_only=False):
    """El cinturón: la última fila del torso"""
    y0, y1, cx = torso_box(frame, row)
    g = body_grid(frame, row)
    return {k for k, ch in g.items() if ch == "T" and k[1] == y1}


def _paint(pp, cover, base=BA):
    for (x, y) in cover:
        c = base
        if (x - 1, y) not in cover:
            c = HI
        if (x + 1, y) not in cover:
            c = SH
        pp.put(x, y, c)


def _ink_around(pp, cover):
    for (x, y) in list(cover):
        for q in ((x + 1, y), (x - 1, y), (x, y + 1)):
            if q not in cover and q not in pp.px:
                pp.put(q[0], q[1], GINK)


# ════════════ túnica (con cinturón del segundo color) ════════════
def top_tunic(pp, row, frame):
    g, cover = top_cover(frame, row)
    tails = _tails(frame, row, 3)
    dress(pp, g, cover)
    _paint(pp, tails)
    _ink_around(pp, tails)
    if row == 0:
        put_on(pp, at(frame, row, 15, 16), SH)  # cuello en V
        put_on(pp, at(frame, row, 16, 17), SH)


def top_tunic_2(pp, row, frame):
    belt = _belt(pp, frame, row)
    for (x, y) in belt:
        pp.put(x, y, SH)
    if row == 0 and belt:
        _, y1, cx = torso_box(frame, row)
        pp.put(cx, y1, HI)  # hebilla


# ════════════ túnica larga de mago (orillas del segundo color) ════════════
def top_robe(pp, row, frame):
    g, cover = top_cover(frame, row)
    tails = _tails(frame, row, 9)
    # cubre también hasta el tobillo (los pies quedan fuera)
    feet = {k for k, ch in g.items() if ch == "F"}
    tails = {k for k in tails if k not in feet}
    dress(pp, g, cover)
    _paint(pp, tails)
    _ink_around(pp, tails)


def top_robe_2(pp, row, frame):
    g = body_grid(frame, row)
    y0, y1, cx = torso_box(frame, row)
    tails = _tails(frame, row, 9)
    feet = {k for k, ch in g.items() if ch == "F"}
    tails = {k for k in tails if k not in feet}
    pts = set()
    if row == 0:
        # franja de enfrente, de cuello a pies
        for y in range(y0, (max(y for _, y in tails) + 1) if tails else y1 + 1):
            pts.add((cx, y))
        pts |= {at(frame, row, x, 16) for x in (14, 15, 16, 17)}  # cuello
    if tails:
        ty = max(y for _, y in tails)
        pts |= {(x, ty) for (x, y) in tails if y == ty}  # dobladillo
    pts |= _belt(pp, frame, row)
    for (x, y) in pts:
        pp.put(x, y, BA if (x + y) % 3 else HI)


# ════════════ camisa con mandil (comerciantes) ════════════
def top_apron(pp, row, frame):
    garment_top(pp, frame, row, "long")
    if row == 0:
        put_on(pp, at(frame, row, 15, 16), SH)


def top_apron_2(pp, row, frame):
    y0, y1, cx = torso_box(frame, row)
    if row == 1:
        # de espaldas solo se ve el moño del mandil
        for x in (cx - 1, cx, cx + 1):
            pp.put(x, y1, SH)
        return
    g = body_grid(frame, row)
    cover = {(x, y) for (x, y), ch in g.items() if ch == "T" and y >= y0 + 2 and abs(x - cx) <= 3}
    tails = {k for k in _tails(frame, row, 4) if abs(k[0] - cx) <= 3}
    allc = cover | tails
    _paint(pp, allc)
    for (x, y) in allc:
        if y == y0 + 2:
            pp.put(x, y, SH)  # la cinta de arriba
    _ink_around(pp, allc)


# ════════════ armadura de malla y placas ════════════
def top_armor(pp, row, frame):
    g, cover = top_cover(frame, row)
    tails = _tails(frame, row, 2)
    dress(pp, g, cover)
    _paint(pp, tails, SH)
    _ink_around(pp, tails)
    y0, y1, cx = torso_box(frame, row)
    # malla: puntitos
    for (x, y) in cover:
        if (x + y) % 2 == 0 and pp.px.get((x, y)) == BA:
            pp.put(x, y, SH)
    # hombreras
    xs = sorted(x for (x, y) in cover if y == y0)
    if xs:
        for x in (xs[0] - 1, xs[0], xs[-1], xs[-1] + 1):
            pp.put(x, y0, HI)
            pp.put(x, y0 + 1, BA)
    # cinturón
    for (x, y) in _belt(pp, frame, row):
        pp.put(x, y, DP)


# ════════════ capucha, sombrero de mago y yelmo ════════════
def hat_hood(pp, row, frame):
    d = drop(frame)
    if row == 0:
        pp.shaded(9, 1 + d, 15, 8, round_=3)
        for y in range(8, 17):
            for x in (9, 10):
                pp.put(x, y + d, BA if x == 10 else HI)
            for x in (22, 23):
                pp.put(x, y + d, SH if x == 23 else BA)
        for x in range(11, 22):
            pp.put(x, 8 + d, SH)  # la orilla de la capucha sobre la frente
    else:
        pp.shaded(9, 1 + d, 15, 16, round_=3)
        for y in range(9, 16, 2):
            pp.put(16, y + d, SH)  # costura


def hat_wizard(pp, row, frame):
    d = drop(frame)
    # ala ancha
    for x in range(7, 26):
        pp.put(x, 7 + d, SH if x in (7, 25) else BA)
        pp.put(x, 8 + d, SH)
    # cono que se dobla hacia atrás en la punta
    rows = [(6, 10, 22), (5, 11, 21), (4, 12, 20), (3, 13, 20), (2, 14, 19), (1, 15, 19), (0, 17, 20)]
    for (y, x0, x1) in rows:
        for x in range(x0, x1 + 1):
            c = HI if x == x0 else (SH if x == x1 else BA)
            pp.put(x, y + d, c)
    # cinta
    for x in range(10, 23):
        pp.put(x, 6 + d, DP)
    if row == 0:
        pp.put(13, 4 + d, HI)  # estrellita
        pp.put(12, 4 + d, HI)
        pp.put(13, 3 + d, HI)


def hat_helmet(pp, row, frame):
    d = drop(frame)
    pp.shaded(10, 1 + d, 13, 8, round_=4)
    for x in range(10, 23):
        pp.put(x, 8 + d, SH)  # el borde
    for y in range(2, 8):
        pp.put(16, y + d, HI if row == 0 else SH)  # la cresta
    if row == 0:
        for y in range(9, 12):
            pp.put(16, y + d, DP)  # el protector de la nariz
    else:
        for x in range(10, 23):
            pp.put(x, 9 + d, SH)  # protector de la nuca


for _name, _fn in [
    ("top_tunic", top_tunic),
    ("top_robe", top_robe),
    ("top_apron", top_apron),
    ("top_armor", top_armor),
]:
    avatar_sheet(_name, _fn, outline=False)
for _name, _fn in [
    ("top_tunic_2", top_tunic_2),
    ("top_robe_2", top_robe_2),
    ("top_apron_2", top_apron_2),
]:
    avatar_sheet(_name, _fn, outline=False)
for _name, _fn in [
    ("hat_hood", hat_hood),
    ("hat_wizard", hat_wizard),
    ("hat_helmet", hat_helmet),
]:
    avatar_sheet(_name, _fn)
print("ropa medieval lista")
