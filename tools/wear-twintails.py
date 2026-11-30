# Coletas grandes (peinado original del club). El pelo se tiñe con el color que
# elija el jugador; los moños redondos van en la hoja «_2» (segundo color).

def _tw_sway(frame):
    return {"walk1": 1, "walk2": -1}.get(frame, 0)


def _tw_tail(pts, x0, y0, y1, w, sway, d, curl):
    """Una coleta: nace angosta, se esponja y termina en un rizo"""
    import math
    for y in range(y0, y1 + 1):
        t = (y - y0) / max(1, y1 - y0)
        ww = w if 0.12 < t < 0.85 else w - 1  # angosta en el moño y en la punta
        wave = round(math.sin(t * 5.2) * 1.0 + sway * t)  # ondulada; se mece al caminar
        for k in range(ww):
            pts.add((x0 + wave + k, y + d))
    # rizo de la punta (hacia adentro)
    yb = y1 + d
    bx = x0 + round(sway)
    pts.update({(bx + curl, yb + 1), (bx + curl * 2, yb + 1), (bx + curl * 2, yb)})


def _tw_bow_pts(cx, cy, d):
    """Moño redondo: dos lazos y el nudo"""
    pts = set()
    for dx, dy in ((-2, -1), (-2, 1), (-1, -1), (-1, 0), (-1, 1), (0, 0), (1, -1), (1, 0), (1, 1), (2, -1), (2, 1)):
        pts.add((cx + dx, cy + dy + d))
    return pts


_TW_BOWS = {0: [(23, 7), (9, 7)], 1: [(8, 7), (24, 7)]}


def hair_twintails(pp, row, frame):
    """Fleco de lado y dos coletas grandes onduladas hasta la cadera"""
    d = drop(frame)
    s = _tw_sway(frame)
    end = 23 if frame != "sit" else 21  # sentado la punta descansa más arriba
    pts = cap_pts(row, d, back_to=12, front_to=11, fringe=False)
    if row == 0:
        # fleco de lado (más largo hacia la cara)
        for x in range(11, 20, 2):
            pts.add((x, 9 + d))
        pts.update({(17, 9 + d), (18, 9 + d), (19, 10 + d)})  # mechón de lado (lejos de los ojos)
        # la coleta que se ve, por detrás de la cabeza
        _tw_tail(pts, 23, 8, end, 3, s, d, 1)
        # la otra se asoma del lado de la cara (más angosta: queda más lejos)
        _tw_tail(pts, 7, 9, end - 1, 2, s, d, -1)
    else:
        # de espaldas se ven las dos
        _tw_tail(pts, 7, 8, end, 3, -s, d, 1)
        _tw_tail(pts, 23, 8, end, 3, s, d, -1)
    for cx, cy in _TW_BOWS[row]:
        pts |= _tw_bow_pts(cx, cy, d)
    pp.blob(pts)
    if row == 0:
        for x in range(12, 20, 3):
            pp.put(x, 9 + d, SH)  # mechones del fleco
    # rayitas de mechón en las coletas
    for (x, y) in list(pp.px):
        yy = y - d
        if yy >= 10 and (x + yy) % 5 == 0 and pp.px[(x, y)] == BA:
            pp.put(x, y, SH)


def _tw_is_bow(x, y, row):
    return any(abs(x - cx) <= 2 and abs(y - cy) <= 1 for cx, cy in _TW_BOWS[row])


hair_twintails_2 = layer_of(hair_twintails, _tw_is_bow)

avatar_sheet("hair_twintails", hair_twintails)
avatar_sheet("hair_twintails_2", hair_twintails_2, outline=False)
print("coletas listas")
