# Blusa de uniforme con corbata (diseño del club). La blusa se pinta del color
# que elija el jugador; la corbata va en la hoja «_2» (segundo color).

def _bl_tie(frame, row):
    """Pixeles de la corbata: nudo, cuerpo y punta"""
    if row != 0:
        return []
    pts = [(15, 17), (15, 18), (15, 19), (15, 20), (14, 20), (16, 20)]
    return [at(frame, row, x, y) for x, y in pts]


def top_blouse_tie(pp, row, frame):
    """Blusa tipo camiseta (manga corta) con cuello de picos"""
    # manga corta de camiseta: las primeras 3 filas de cada brazo
    g = body_grid(frame, row)
    cover = {k for k, ch in g.items() if ch == "T"}
    arm = {k for k, ch in g.items() if ch == "A"}
    tops = {}
    for (x, y) in arm:
        tops[x] = min(tops.get(x, 99), y)
    cover |= {(x, y) for (x, y) in arm if y < tops[x] + 3}
    dress(pp, g, cover)
    if row == 0:
        # cuello de picos y la abertura
        for x, y in ((13, 16), (14, 16), (16, 16), (17, 16), (14, 17), (16, 17)):
            put_on(pp, at(frame, row, x, y), HI)
        put_on(pp, at(frame, row, 15, 16), SH)
        # la corbata deja ver la blusa a los lados: botones abajo de la punta
        put_on(pp, at(frame, row, 15, 21, "bot"), DP)
        for k in _bl_tie(frame, row):
            put_on(pp, k, BA)
    else:
        # de espaldas: el cuello
        y0, _, _ = torso_box(frame, row)
        for x in range(13, 19):
            put_on(pp, at(frame, row, x, 16), HI)


def top_blouse_tie_2(pp, row, frame):
    """La corbata (con su sombra)"""
    top_blouse_tie(pp, row, frame)
    keep = {}
    for i, k in enumerate(_bl_tie(frame, row)):
        if k in pp.px and pp.px[k] != GINK:
            keep[k] = SH if i == 0 else (HI if i in (1, 4) else BA)
    pp.px = keep
    pp.post.clear()


avatar_sheet("top_blouse_tie", top_blouse_tie, outline=False)
avatar_sheet("top_blouse_tie_2", top_blouse_tie_2, outline=False)
print("blusa lista")
