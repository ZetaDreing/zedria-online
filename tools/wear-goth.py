# Ropa y accesorios góticos. Se ejecuta DENTRO de tools/hotel-art.py (usa sus
# funciones: body_grid, garment_top, dress, layer_of…), al final, con
#   exec(open("tools/wear-goth.py").read(), globals())
# Las de dos colores traen su hoja «_2» (la parte del segundo color, en grises).
# Lo que tiene color propio (plata, hueso) no se pinta.

SILVER = (200, 208, 224, 255)
SILVER_D = (122, 130, 150, 255)
BONE = (238, 230, 208, 255)
BONE_D = (160, 150, 128, 255)
GOLD_C = (232, 190, 80, 255)


def _keep(pp, keys, c=None):
    """Deja solo esos pixeles (opcionalmente con otro color)"""
    for k in list(pp.px):
        if k not in keys:
            del pp.px[k]
        elif c is not None:
            pp.px[k] = c
    pp.post.clear()


def _silhouette(frame, row):
    """{y: (x mínimo, x máximo)} del cuerpo de cada fila (sin la cabeza)"""
    g = body_grid(frame, row)
    out = {}
    for (x, y) in g:
        lo, hi = out.get(y, (99, -99))
        out[y] = (min(lo, x), max(hi, x))
    return out


# ════════════ partes de arriba ════════════
def top_goth_crop(pp, row, frame):
    """Top corto sin mangas con escote en forma de corazón (ombligo al aire)"""
    g = body_grid(frame, row)
    y0, y1, cx = torso_box(frame, row)
    cover = {k for k, ch in g.items() if ch == "T" and k[1] < y1}
    dress(pp, g, cover)
    if row == 0:
        # el corte del escote (se ve la piel)
        for k in (at(frame, row, 15, 17), at(frame, row, 16, 17)):
            if cloth(pp, k):
                del pp.px[k]
        put_on(pp, at(frame, row, 14, 17), GINK)
        put_on(pp, at(frame, row, 17, 17), GINK)
        put_on(pp, at(frame, row, 15, 18), GINK)
        put_on(pp, at(frame, row, 16, 18), GINK)


def top_goth_crop_2(pp, row, frame):
    """Las franjas de color del top"""
    top_goth_crop(pp, row, frame)
    if row == 0:
        pts = [(13, 19), (14, 19), (17, 19), (18, 19), (14, 20), (15, 20), (16, 20), (17, 20)]
    else:
        pts = [(x, 18) for x in range(13, 20)]
    keys = {at(frame, row, x, y) for x, y in pts}
    _keep(pp, {k for k in keys if k in pp.px and pp.px[k] != GINK}, BA)


def top_goth_corset(pp, row, frame):
    """Blusa de manga larga; el corsé va en la hoja _2"""
    garment_top(pp, frame, row)
    if row == 0:
        put_on(pp, at(frame, row, 15, 16), HI)  # cuello de encaje
        put_on(pp, at(frame, row, 14, 16), HI)
        put_on(pp, at(frame, row, 16, 16), HI)


def top_goth_corset_2(pp, row, frame):
    g = body_grid(frame, row)
    y0, y1, cx = torso_box(frame, row)
    cover = {k for k, ch in g.items() if ch == "T" and k[1] >= y0 + 2}
    for (x, y) in cover:
        c = BA
        if (x - 1, y) not in cover:
            c = HI
        if (x + 1, y) not in cover or y == y1:
            c = SH
        pp.put(x, y, c)
    if row == 0:
        lx, _ = at(frame, row, 15, 18)
        for y in range(y0 + 2, y1 + 1):
            pp.put(lx, y, DP)
            if (y - y0) % 2 == 0:
                pp.put(lx - 1, y, HI)  # cordones
                pp.put(lx + 1, y, HI)
    else:
        lx, _ = at(frame, row, 16, 18)
        for y in range(y0 + 2, y1 + 1):
            pp.put(lx, y, HI if (y - y0) % 2 else DP)


def _tails(frame, row, n=3):
    """Faldones del abrigo sobre las piernas"""
    g = body_grid(frame, row)
    legs = legs_of(g)
    if not legs:
        return set()
    top = min(y for leg in legs for _, y in leg)
    n = 2 if frame == "sit" else n
    cover = set()
    for y in range(top, top + n):
        xs = [x for leg in legs for x, yy in leg if yy == y]
        if xs:
            for x in range(min(xs) - (1 if y > top else 0), max(xs) + 1 + (1 if y > top else 0)):
                cover.add((x, y))
    return cover


def top_goth_coat(pp, row, frame):
    """Gabardina larga con faldones"""
    g, cover = top_cover(frame, row)
    tails = _tails(frame, row)
    dress(pp, g, cover)
    for (x, y) in tails:
        c = BA
        if (x - 1, y) not in tails:
            c = HI
        if (x + 1, y) not in tails:
            c = SH
        pp.put(x, y, c)
    if row == 0 and tails:
        # la abertura de enfrente
        _, _, cx = torso_box(frame, row)
        ty = min(y for _, y in tails)
        for y in range(ty, ty + 3):
            put_on(pp, (cx - 1, y), DP)
    for (x, y) in list(tails):
        for q in ((x + 1, y), (x - 1, y), (x, y + 1)):
            if q not in tails and q not in pp.px:
                pp.put(q[0], q[1], GINK)
    y0, y1, _ = torso_box(frame, row)
    if row == 0:
        for x in range(13, 18):
            put_on(pp, at(frame, row, x, 16), HI)  # cuello alto


def top_goth_coat_2(pp, row, frame):
    """Botones (dos hileras) y puños"""
    top_goth_coat(pp, row, frame)
    keys = set()
    g = body_grid(frame, row)
    if row == 0:
        for y in (17, 19, 21):
            keys.add(at(frame, row, 14, y))
            keys.add(at(frame, row, 16, y))
    for k, ch in g.items():
        if ch == "A" and g.get((k[0], k[1] + 1)) == "H":
            keys.add(k)
    _keep(pp, {k for k in keys if k in pp.px and pp.px[k] != GINK}, BA)


def top_goth_band(pp, row, frame):
    """Playera de banda con calavera"""
    garment_top(pp, frame, row, "short")
    if row == 0:
        put_on(pp, at(frame, row, 15, 16), SH)


def top_goth_band_2(pp, row, frame):
    if row != 0:
        # letras en la espalda
        for x in range(13, 19, 2):
            pp.put(*at(frame, row, x, 17), BA)
        return
    skull = [(14, 17), (15, 17), (16, 17), (14, 18), (16, 18), (15, 18), (14, 19), (16, 19)]
    for x, y in skull:
        k = at(frame, row, x, y)
        pp.put(k[0], k[1], HI if (x, y) != (15, 18) else SH)


# ════════════ partes de abajo ════════════
def bottom_goth_pleated(pp, row, frame):
    """Minifalda tableada con cinturón de calavera y medias de rayas"""
    g = body_grid(frame, row)
    garment_legs(pp, frame, row)
    bottom_skirt(pp, row, frame)
    legs = legs_of(g)
    if not legs:
        return
    top = min(y for leg in legs for _, y in leg)
    n = 2 if frame == "sit" else 3
    # tablas de la falda
    for (x, y) in list(pp.px):
        if top < y < top + n and x % 2 == 0 and pp.px[(x, y)] in (BA, HI):
            pp.put(x, y, SH)
    # cinturón y hebilla de calavera
    for (x, y) in list(pp.px):
        if y == top and pp.px[(x, y)] != GINK:
            pp.put(x, y, DP)
    if row == 0:
        _, _, cx = torso_box(frame, row)
        pp.thin(cx, top, BONE)
        pp.thin(cx + 1, top, BONE)
        pp.thin(cx, top + 1, BONE_D)


def bottom_goth_pleated_2(pp, row, frame):
    """Las rayas claras de las medias"""
    g = body_grid(frame, row)
    legs = legs_of(g)
    if not legs:
        return
    top = min(y for leg in legs for _, y in leg)
    n = 2 if frame == "sit" else 3
    for leg in legs:
        for (x, y) in leg:
            if y >= top + n and g[(x, y)] != "F" and (y - top) % 2 == 1:
                pp.put(x, y, BA)


def bottom_goth_plaid(pp, row, frame):
    """Falda escocesa (con medias del mismo color)"""
    bottom_skirt(pp, row, frame)


def bottom_goth_plaid_2(pp, row, frame):
    bottom_skirt(pp, row, frame)
    legs = legs_of(body_grid(frame, row))
    if not legs:
        return
    top = min(y for leg in legs for _, y in leg)
    keep = {k for k, c in pp.px.items() if c != GINK and (k[0] % 3 == 0 or k[1] == top + 1)}
    _keep(pp, keep, BA)


def bottom_goth_chains(pp, row, frame):
    """Pantalón con cadenas colgando"""
    garment_legs(pp, frame, row)
    legs = legs_of(body_grid(frame, row))
    if not legs:
        return
    a = legs[0] if row == 0 else legs[-1]
    top = min(y for _, y in a)
    xs = sorted(x for x, y in a if y == top)
    x0 = xs[0] if row == 0 else xs[-1]
    for k, (dx, dy) in enumerate(((0, 0), (0, 1), (1, 2), (2, 2), (3, 1))):
        pp.thin(x0 + dx * (1 if row == 0 else -1), top + dy, SILVER if k % 2 == 0 else SILVER_D)


# ════════════ zapatos ════════════
def shoes_goth_platform(pp, row, frame):
    """Botas altas de plataforma con hebilla, telaraña y picos"""
    g, fs, soles = feet(frame, row)
    shaft = set()
    for (x, y) in fs:
        shaft.add((x, y))
        for up in (1, 2):
            if g.get((x, y - up)) in ("L", "F"):
                shaft.add((x, y - up))
    for (x, y) in shaft:
        c = BA
        if (x - 1, y) not in shaft:
            c = HI
        if (x + 1, y) not in shaft:
            c = SH
        pp.put(x, y, c)
    for (x, y) in soles:
        pp.put(x, y, DP)
    for (x, y) in toe(g, pp, soles, row):
        pp.put(x, y, DP)
    # hebilla arriba de cada bota
    tops = {}
    for (x, y) in shaft:
        tops.setdefault(x, y)
        tops[x] = min(tops[x], y)
    ys = sorted(set(tops.values()))
    if ys:
        for x, y in tops.items():
            if y == ys[0] and (x + 1, y) in shaft and (x - 1, y) in shaft:
                pp.thin(x, y, SILVER)
    # picos de plata en la punta
    if row == 0:
        for (x, y) in soles:
            if (x - 1, y) not in soles and (x - 1, y) in pp.px:
                pp.thin(x - 2, y, SILVER)


def shoes_goth_platform_2(pp, row, frame):
    """La suela gruesa y la telaraña"""
    g, fs, soles = feet(frame, row)
    for (x, y) in soles:
        pp.put(x, y, BA)
        pp.put(x, y + 1, SH)
    for (x, y) in toe(g, pp, soles, row):
        pp.put(x, y, BA)
        pp.put(x, y + 1, SH)
    for (x, y) in fs:
        if (x + y) % 3 == 0:
            pp.put(x, y, HI)


# ════════════ pelo ════════════
def hair_goth_messy(pp, row, frame):
    """Pelo despeinado con mechones y una antenita"""
    d = drop(frame)
    pts = cap_pts(row, d, back_to=15, front_to=13)
    if row == 0:
        for x, y in ((9, 10), (9, 11), (8, 12), (23, 12), (24, 13), (24, 14), (23, 15), (22, 16), (12, 10), (14, 10)):
            pts.add((x, y + d))
    else:
        for y in range(15, 18):
            for x in range(10, 23):
                if not (y == 17 and x % 3 == 0):
                    pts.add((x, y + d))
        pts.update({(9, 13 + d), (23, 13 + d), (8, 15 + d), (24, 15 + d)})
    # antenita
    pts.update({(16, 3 + d), (16, 2 + d), (17, 1 + d)})
    pp.blob(pts)


hair_goth_messy_2 = layer_of(hair_goth_messy, lambda x, y, row: y >= (13 if row == 0 else 16) or y <= 2)


def hair_goth_bangs(pp, row, frame):
    """Largo y lacio con fleco recto"""
    d = drop(frame)
    pts = cap_pts(row, d, back_to=19, front_to=15, fringe=False)
    if row == 0:
        for x in range(11, 20):
            pts.add((x, 9 + d))
        for x in (11, 12):
            pts.add((x, 10 + d))
        for y in range(9, 17):
            pts.add((10, y + d))
    else:
        for y in range(15, 21):
            for x in range(10, 23):
                pts.add((x, y + d))
    pp.blob(pts)
    if row == 0:
        for x in range(11, 20, 2):
            pp.put(x, 9 + d, SH)  # el corte del fleco


hair_goth_bangs_2 = layer_of(hair_goth_bangs, lambda x, y, row: (row == 0 and x in (13, 14)) or (row == 1 and x in (18, 19)))


# ════════════ cabeza ════════════
def hat_goth_witch(pp, row, frame):
    """Sombrero de bruja (la cinta en la hoja _2)"""
    d = drop(frame)
    pts = set()
    widths = [(15, 17), (14, 18), (14, 18), (13, 19), (12, 20), (12, 20)]
    for k, (a, b) in enumerate(widths):
        for x in range(a, b + 1):
            pts.add((x, 1 + k + d))
    pts.update({(18, 0 + d), (19, 0 + d), (20, 1 + d)})  # la punta doblada
    pp.blob(pts)
    pp.rect(7, 7 + d, 19, 1, BA)  # ala
    pp.rect(8, 8 + d, 17, 1, SH)
    pp.put(7, 7 + d, HI)


def hat_goth_witch_2(pp, row, frame):
    d = drop(frame)
    pp.rect(12, 5 + d, 9, 2, BA)
    pp.rect(12, 6 + d, 9, 1, SH)
    if row == 0:
        pp.thin(14, 5 + d, GOLD_C)
        pp.thin(14, 6 + d, GOLD_C)


def _horn(cx, side, d):
    """Cuerno enroscado (side −1 adelante, 1 atrás)"""
    s = side
    pts = [(0, 0), (s, -1), (2 * s, -1), (3 * s, 0), (3 * s, 1), (2 * s, 2), (s, 2), (s, 1), (4 * s, 2), (4 * s, 3), (3 * s, 3)]
    return [(cx + dx, 6 + dy + d) for dx, dy in pts]


def acc_goth_horns(pp, row, frame):
    """Cuernos de carnero enroscados con pompones (pompones en la hoja _2)"""
    d = drop(frame)
    for cx, s in ((10, -1), (22, 1)):
        pts = _horn(cx, s, d)
        for k, (x, y) in enumerate(pts):
            pp.put(x, y, HI if k in (1, 2) else (SH if k % 2 else BA))
    # antenita
    pp.put(16, 3 + d, SH)
    pp.put(16, 2 + d, SH)


def acc_goth_horns_2(pp, row, frame):
    d = drop(frame)
    for x0 in (4, 26):
        pp.rect(x0, 9 + d, 2, 2, BA)
        pp.put(x0, 9 + d, HI)
    pp.rect(16, 0 + d, 2, 2, BA)
    pp.put(16, 0 + d, HI)


def acc_goth_cross(pp, row, frame):
    """Aretes de cruz"""
    d = drop(frame)
    x, y = EAR
    pp.thin(x, y + 1 + d, SH)
    for dx, dy in ((0, 0), (-1, 1), (0, 1), (1, 1), (0, 2), (0, 3)):
        pp.thin(x + dx, y + 2 + d + dy, BA)


def acc_goth_choker(pp, row, frame):
    """Gargantilla con picos de plata"""
    d = neck(frame, row)
    pp.rect(12, 15 + d, 9, 2, BA)
    pp.rect(12, 16 + d, 9, 1, SH)
    for x in range(13, 21, 2):
        pp.put(x, 17 + d, SILVER)
    if row == 0:
        pp.put(16, 17 + d, SILVER_D)
        pp.put(16, 18 + d, SILVER)


def acc_goth_cape(pp, row, frame):
    """Capa de vampiro: de frente se ven las orillas y el cuello alto; de espaldas, toda"""
    sil = _silhouette(frame, row)
    d = neck(frame, row)
    y0, _, _ = torso_box(frame, row)
    ybot = max(sil)
    if row == 0:
        for y in range(y0, ybot + 1):
            if y not in sil:
                continue
            lo, hi = sil[y]
            pp.put(lo - 1, y, BA)
            pp.put(hi + 1, y, SH)
            if y > y0 + 2:
                pp.put(lo - 2, y, SH)
                pp.put(hi + 2, y, DP)
        for x, y in ((10, 12), (9, 11), (10, 13), (11, 14), (22, 12), (23, 11), (22, 13), (21, 14)):
            pp.put(x, y + d, HI)
    else:
        for y in range(y0 - 1, ybot + 1):
            if y not in sil and y != y0 - 1:
                continue
            lo, hi = sil.get(y, sil[y0])
            for x in range(lo - 1, hi + 2):
                c = BA
                if (x - lo) % 3 == 1:
                    c = SH  # pliegues
                if x == lo - 1:
                    c = HI
                pp.put(x, y, c)
        for x in range(11, 23):
            pp.put(x, 14 + d, HI)  # cuello alto


def acc_goth_cape_2(pp, row, frame):
    """El forro (se ve por dentro, de frente)"""
    if row != 0:
        return
    acc_goth_cape(pp, row, frame)
    sil = _silhouette(frame, row)
    keep = set()
    for (x, y), c in pp.px.items():
        if y in sil and (x == sil[y][0] - 1 or x == sil[y][1] + 1):
            keep.add((x, y))
    _keep(pp, keep, BA)


def acc_goth_warmers(pp, row, frame):
    """Mangas de rayas con puños de picos"""
    g = body_grid(frame, row)
    cover = {k for k, ch in g.items() if ch == "A"}
    dress(pp, g, cover)
    for name, (x, y) in wrists(frame, row).items():
        pp.thin(x - 1 if name == "out" else x + 1, y, SILVER)
        pp.thin(x - 2 if name == "out" else x + 2, y, SILVER_D)


def acc_goth_warmers_2(pp, row, frame):
    g = body_grid(frame, row)
    for (x, y), ch in g.items():
        if ch == "A" and y % 2 == 0:
            pp.put(x, y, BA)


def acc_goth_rose(pp, row, frame):
    """Rosa negra en la mano (el tallo en la hoja _2)"""
    x, y = hand_pos(frame)
    rx, ry = x - 4, y - 7
    for dx, dy, c in ((0, 0, BA), (1, 0, SH), (-1, 1, HI), (0, 1, SH), (1, 1, BA), (2, 1, SH), (0, 2, BA), (1, 2, SH), (0, -1, HI)):
        pp.put(rx + dx, ry + dy, c)


def acc_goth_rose_2(pp, row, frame):
    x, y = hand_pos(frame)
    for k in range(0, 5):
        pp.put(x - 1 - k // 2, y - k, BA)
    pp.put(x - 3, y - 3, HI)  # hojita


def acc_goth_parasol(pp, row, frame):
    """Sombrilla de encaje"""
    x, y = hand_pos(frame)
    for k in range(0, 18):
        pp.put(x - 1 + k // 9, y + 1 - k, (58, 44, 52, 255))  # mango
    cx, top = x + 1, y - 18
    for j in range(4):
        w = 2 + j * 2
        for i in range(-w, w + 1):
            pp.put(cx + i, top + j, HI if i < -w + 2 else (SH if i > w - 2 else BA))
    pp.put(cx, top - 1, DP)


def acc_goth_parasol_2(pp, row, frame):
    x, y = hand_pos(frame)
    cx, top = x + 1, y - 18
    for i in range(-7, 8):
        if i % 2 == 0:
            pp.put(cx + i, top + 4, BA)  # encaje


# ════════════ hojas ════════════
for _name, _fn in [
    ("top_goth_crop", top_goth_crop),
    ("top_goth_corset", top_goth_corset),
    ("top_goth_coat", top_goth_coat),
    ("top_goth_band", top_goth_band),
    ("bottom_goth_pleated", bottom_goth_pleated),
    ("bottom_goth_plaid", bottom_goth_plaid),
    ("bottom_goth_chains", bottom_goth_chains),
    ("shoes_goth_platform", shoes_goth_platform),
]:
    avatar_sheet(_name, _fn, outline=False)
for _name, _fn in [
    ("hair_goth_messy", hair_goth_messy),
    ("hair_goth_bangs", hair_goth_bangs),
    ("hat_goth_witch", hat_goth_witch),
    ("acc_goth_horns", acc_goth_horns),
    ("acc_goth_cross", acc_goth_cross),
    ("acc_goth_choker", acc_goth_choker),
    ("acc_goth_cape", acc_goth_cape),
    ("acc_goth_warmers", acc_goth_warmers),
    ("acc_goth_rose", acc_goth_rose),
    ("acc_goth_parasol", acc_goth_parasol),
]:
    avatar_sheet(_name, _fn)
for _name, _fn in [
    ("top_goth_crop_2", top_goth_crop_2),
    ("top_goth_corset_2", top_goth_corset_2),
    ("top_goth_coat_2", top_goth_coat_2),
    ("top_goth_band_2", top_goth_band_2),
    ("bottom_goth_pleated_2", bottom_goth_pleated_2),
    ("bottom_goth_plaid_2", bottom_goth_plaid_2),
    ("shoes_goth_platform_2", shoes_goth_platform_2),
    ("hair_goth_messy_2", hair_goth_messy_2),
    ("hair_goth_bangs_2", hair_goth_bangs_2),
    ("hat_goth_witch_2", hat_goth_witch_2),
    ("acc_goth_horns_2", acc_goth_horns_2),
    ("acc_goth_cape_2", acc_goth_cape_2),
    ("acc_goth_warmers_2", acc_goth_warmers_2),
    ("acc_goth_rose_2", acc_goth_rose_2),
    ("acc_goth_parasol_2", acc_goth_parasol_2),
]:
    avatar_sheet(_name, _fn, outline=False)
print("ropa gótica lista")


# ── minifalda con cinturón de cráneo (como la referencia) ──
SKULL_L = (206, 226, 232, 255)  # hueso azulado
SKULL_M = (150, 178, 190, 255)
SKULL_D = (40, 52, 64, 255)


def _skirt_top(frame, row):
    legs = legs_of(body_grid(frame, row))
    if not legs:
        return None
    return min(y for leg in legs for _, y in leg)


def bottom_goth_skullbelt(pp, row, frame):
    """Minifalda tableada (el cinturón con estoperoles va en la hoja _2; el cráneo
    tiene su color propio)"""
    bottom_skirt(pp, row, frame)
    top = _skirt_top(frame, row)
    if top is None:
        return
    n = 2 if frame == "sit" else 3
    for (x, y) in list(pp.px):
        if top < y < top + n and x % 2 == 1 and pp.px[(x, y)] in (BA, HI):
            pp.put(x, y, SH)  # tablas
    if row == 0:
        _, _, cx = torso_box(frame, row)
        # cráneo: frente con ojos, quijada y cuernitos
        for x, y, c in (
            (cx - 1, top, SKULL_L), (cx, top, SKULL_L), (cx + 1, top, SKULL_L),
            (cx - 2, top, SKULL_M), (cx + 2, top, SKULL_M),
            (cx - 1, top + 1, SKULL_D), (cx, top + 1, SKULL_L), (cx + 1, top + 1, SKULL_D),
            (cx - 1, top + 2, SKULL_M), (cx, top + 2, SKULL_D), (cx + 1, top + 2, SKULL_M),
        ):
            if frame == "sit" and y >= top + 2:
                continue
            pp.thin(x, y, c)


def bottom_goth_skullbelt_2(pp, row, frame):
    """El cinturón: cruzado en V, con estoperoles"""
    bottom_skirt(pp, row, frame)
    top = _skirt_top(frame, row)
    if top is None:
        return
    keep = {}
    belt = [(x, y) for (x, y), c in pp.px.items() if y == top and c != GINK]
    for (x, y) in belt:
        keep[(x, y)] = HI if x % 2 == 0 else SH
    if row == 0 and frame != "sit":
        _, _, cx = torso_box(frame, row)
        # la otra correa baja en diagonal desde la cadera
        xs = sorted(x for x, _ in belt)
        if xs:
            for x, y in ((xs[0], top + 1), (xs[0] + 1, top + 1), (xs[-1], top + 1), (xs[-1] - 1, top + 1)):
                if (x, y) in pp.px and pp.px[(x, y)] != GINK:
                    keep[(x, y)] = BA
    pp.px = {k: c for k, c in keep.items()}
    pp.post.clear()


avatar_sheet("bottom_goth_skullbelt", bottom_goth_skullbelt, outline=False)
avatar_sheet("bottom_goth_skullbelt_2", bottom_goth_skullbelt_2, outline=False)
print("cinturón de cráneo listo")
