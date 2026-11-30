# Jefe de las Ruinas: EL REY PENITENTE (id boss_caballero).
#
# Concepto: el último rey de las ruinas no murió: se arrastra flotando por su
# reino hundido, envuelto en el manto real hecho jirones. Bajo la capucha no
# hay cara, solo dos brasas frías; la corona flota sobre su cabeza, separada
# del cuerpo. Pelea con una guadaña-cetro y llama espadas espectrales de los
# caballeros que juraron servirle.
#
# Estilo (ARTE.md, «Personajes grandes»): silueta alta y triangular, colores
# apagados (morado ceniza, vino, hueso) y UN acento que brilla (cian
# espectral), manchas grandes de 3-4 tonos, jirones en el borde del manto.
#
# Animaciones (todas con la misma caja, el piso abajo y mirando a la
# izquierda; el juego las voltea):
#   mo_boss_caballero_idle_0..3   flota y respira
#   mo_boss_caballero_move_0..3   se desliza inclinado, el manto atrás
#   mo_boss_caballero_swing_0..3  guadaña: 0-1 carga atrás, 2 tajo, 3 remate
#   mo_boss_caballero_cast_0..2   brazos arriba (llama espadas), suelta
#   mo_boss_caballero_hurt_0      retrocede
#   mo_boss_caballero_stun_0..1   encorvado, la corona chueca
#   mo_boss_caballero_death_0..7  se rompe en luz y el manto cae vacío
# Además los cuadros viejos mo_boss_caballero_0..3 (por compatibilidad) y los
# proyectiles proj_espada_0..7 (las 8 direcciones del piso) y proj_orbe_0..1.
#
# Se ejecuta DENTRO de hotel-art.py después de boss2-px.py (usa _B2Scene).
import math as _rpm

_RP_W, _RP_H = 220, 200  # lienzo a 1x (se guarda al doble)
_RP_CX, _RP_GY = 120, 186


def _rp_mats():
    return {
        "robe": _B2Mat("#5c5664", tatter=2.8),
        "robe2": _B2Mat("#46404e", tatter=2.2),
        "mantle": _B2Mat("#7a3446", tatter=1.8),
        "fur": _B2Mat("#ddd2bc", rough=0.5, rfreq=0.4, tatter=1.0),
        "hood": _B2Mat("#55505e"),
        "void": _B2Mat("#07050b"),
        "bone": _B2Mat("#cfc6b4", spec=0.5, gloss=10),
        "gold": _B2Mat("#b89048", spec=1.1, gloss=7),
        "iron": _B2Mat("#5a5862", spec=0.6, gloss=8),
        "blade": _B2Mat("#a8b0bc", spec=1.3, gloss=6),
        "ghost": _B2Mat("#7af0ff", emit=True),
        "ember": _B2Mat("#c8fbff", emit=True),
    }


def _rp_body(s, P):
    """El cuerpo según la pose P (diccionario de números)"""
    lean = P.get("lean", 0.0)  # + hacia adelante (izquierda)
    bob = P.get("bob", 0.0)
    sink = P.get("sink", 0.0)  # se hunde (muerte)
    squash = P.get("squash", 1.0)  # el manto se vacía
    trail = P.get("trail", 0.0)  # el manto se va atrás al moverse
    H0 = -16 - bob + sink  # borde de abajo del manto (flota sobre el piso)
    top = (-104 - bob) * squash + sink * (1 - squash) + sink * squash
    sh_y = top + 24 * squash  # hombros
    hx = -lean * 0.55  # cabeza
    # ── manto: campana alta hecha de pliegues que se abren hacia abajo ──
    s.ell((hx * 0.6, sh_y + 4, 0), (15, 10 * squash + 1, 16), "robe", blend=3)
    folds = ((-17, 0.9, 6), (-10, 1.0, 7.5), (-3, 0.96, 8), (4, 1.03, 8), (11, 0.95, 7.5), (17, 0.85, 6))
    for k, (z, ln, w) in enumerate(folds):
        x0 = hx * 0.5 + z * 0.15
        x1 = 6 + trail * (0.6 + 0.4 * (k % 2)) - lean * 0.15 + (k % 3 - 1) * 2.5
        y1 = sh_y + (H0 - sh_y) * ln
        s.cap((x0, sh_y + 6, z * 0.55), (x1, y1, z * 1.05), 5.5, w, "robe" if k % 2 else "robe2", 1.8)
    # el forro oscuro por dentro de la abertura de enfrente
    s.cap((hx - 4, sh_y + 14, 0), (-8 + trail * 0.3 - lean * 0.3, H0 + 6, 0), 4, 7, "robe2", 1.4)
    # ── manto real sobre los hombros, con cuello de piel ──
    s.ell((hx * 0.7 + 2, sh_y + 2, 0), (14, 7 * squash + 1, 19), "mantle", blend=1.8)
    s.cap((hx * 0.6 + 6, sh_y + 4, -15), (10 + trail, sh_y + 34 * squash, -19), 5, 7, "mantle", 1.6)
    s.cap((hx * 0.6 + 6, sh_y + 4, 15), (10 + trail, sh_y + 30 * squash, 19), 5, 7, "mantle", 1.6)
    s.cap((hx * 0.7 + 8, sh_y + 2, 0), (14 + trail * 1.2, sh_y + 46 * squash, 0), 8, 11, "mantle", 1.8)
    s.cap((hx * 0.7 - 2, sh_y - 2, -13), (hx * 0.7 - 2, sh_y - 2, 13), 4.2, 4.2, "fur", 1.2)
    s.ell((hx * 0.7 - 1, sh_y - 1, 0), (6, 4.5, 15), "fur", blend=1.2)
    return hx, sh_y, top


def _rp_head(s, P, hx, sh_y):
    tilt = P.get("tilt", 0.0)
    eyes = P.get("eyes", 1.0)
    hy = sh_y - 11 + P.get("droop", 0.0)
    hxx = hx - 3 + P.get("droop", 0.0) * -0.4
    s.ell((hxx + 1, hy, 0), (8.5, 10, 8.5), "hood", blend=1.4)
    s.cap((hxx + 5, hy - 7, 0), (hxx + 13 + tilt, hy - 3, 0), 4.5, 1.6, "hood", 1.8)
    s.ell((hxx - 5.2, hy + 2, 0), (4.8, 7, 6.2), "void", sub=True, blend=0.7)
    s.ell((hxx - 0.5, hy + 2.5, 0), (3, 6, 5), "void")
    if eyes > 0.2:
        for z in (-2.6, 2.6):
            s.ell((hxx - 4.6, hy + 1.0, z), (1.2 * eyes, 1.3 * eyes, 1.0), "ember")
    return hxx, hy


def _rp_crown(s, P, hxx, hy):
    cx, cy, roll = hxx + 1, hy - 17 - P.get("float", 0.0), P.get("crownroll", 0.0)
    t = P.get("crownfall")
    if t:
        # cae hacia adelante y rebota en el piso, ladeada
        cy0 = -116 - P.get("bob", 0)
        cx = -2 - 20 * t
        cy = cy0 + (-5 - cy0) * t * t
        roll = 3.0 * t if t < 0.95 else 0.35
    rot = (0.0, 0.0, roll)
    s.ell((cx, cy, 0), (7.5, 1.6, 7.5), "gold", rot=rot)
    s.ell((cx, cy, 0), (5.5, 2.6, 5.5), "gold", sub=True, rot=rot)
    ca, sa = _rpm.cos(roll), _rpm.sin(roll)
    for k in range(5):
        a = k / 5 * 6.283 + 0.3
        px, pz = _rpm.cos(a) * 6.6, _rpm.sin(a) * 6.6
        bx, by = cx + px * ca, cy + px * sa
        tx, ty = bx + 4.5 * sa, by - 4.5 * ca
        s.spike((bx, by, pz), (tx, ty, pz), 1.3, "gold", 0.3)
    s.ell((cx - 6.4 * ca, cy - 6.4 * sa - 0.5, 0), (1.1, 1.1, 1.1), "ghost")


def _rp_arm(s, sh, hand, side, mat="robe2"):
    """Manga larga y floja; de la punta sale la mano de hueso"""
    mx = ((sh[0] + hand[0]) / 2, (sh[1] + hand[1]) / 2 + 4, (sh[2] + hand[2]) / 2)
    s.cap(sh, mx, 4.5, 5.2, mat, 1.2)
    s.cap(mx, (hand[0] + 1.5, hand[1] - 1, hand[2]), 5.2, 6.4, "robe", 1.2)
    s.ell(hand, (2.6, 2.4, 2.2), "bone")
    for k in range(3):
        s.cap(hand, (hand[0] - 3.2, hand[1] + 1.4 + k * 0.4, hand[2] - 1.4 + k * 1.4), 0.75, 0.45, "bone", 0.3)


def _rp_scythe(s, hand, ang, glow=0.0):
    """Guadaña-cetro: asta de hierro, remate de oro y hoja curva. `ang` es la
    dirección del asta en pantalla (radianes, 0 = derecha, -pi/2 = arriba)"""
    ux, uy = _rpm.cos(ang), _rpm.sin(ang)
    a = (hand[0] - ux * 26, hand[1] - uy * 26, hand[2])  # pie
    b = (hand[0] + ux * 30, hand[1] + uy * 30, hand[2])  # cabeza
    s.cap(a, b, 1.3, 1.3, "iron")
    s.ell(b, (2.6, 2.6, 2.6), "gold")
    s.spike(a, (a[0] - ux * 5, a[1] - uy * 5, a[2]), 1.3, "gold")
    s.ell((hand[0] + ux * 8, hand[1] + uy * 8, hand[2]), (1.9, 1.9, 1.9), "gold")
    # hoja: arco que sale de la cabeza hacia «adelante» (perpendicular)
    nx, ny = uy, -ux  # perpendicular: la hoja apunta hacia adelante (izquierda)
    if nx > 0.15 or (abs(nx) <= 0.15 and ny < 0):
        nx, ny = -nx, -ny
    pts = []
    for k in range(7):
        t = k / 6
        r = 4 + 26 * t
        bend = t * t * 13
        pts.append((b[0] + nx * r - ux * bend, b[1] + ny * r - uy * bend, b[2]))
    for k in range(6):
        s.cap(pts[k], pts[k + 1], 3.2 * (1 - k / 7) + 0.5, 3.2 * (1 - (k + 1) / 7) + 0.4, "blade", 0.8)
    # filo que brilla
    for k in range(1, 6):
        e0 = (pts[k][0] - ux * 1.6, pts[k][1] - uy * 1.6, pts[k][2] - 0.6)
        e1 = (pts[k + 1][0] - ux * 1.6, pts[k + 1][1] - uy * 1.6, pts[k + 1][2] - 0.6)
        if glow > 0 or k % 2:
            s.cap(e0, e1, 0.55, 0.45, "ghost", 0.2)


def _rp_pose(anim, i):
    """Pose de cada cuadro"""
    P = {"lean": 0.0, "bob": 0.0, "trail": 0.0}
    t = i / 4
    if anim == "idle":
        P["bob"] = 2.0 * _rpm.sin(t * 6.283)
        P["trail"] = 1.5 * _rpm.sin(t * 6.283 + 1)
        P["float"] = 1.2 * _rpm.sin(t * 6.283 + 0.8)
        P["arm"] = ("rest", t)
    elif anim == "move":
        P["lean"] = 7.0
        P["bob"] = 1.5 * _rpm.sin(t * 6.283)
        P["trail"] = 7 + 2.5 * _rpm.sin(t * 6.283 + 1.4)
        P["float"] = 1.5 * _rpm.sin(t * 6.283 + 0.5) - 1
        P["arm"] = ("rest", t)
    elif anim == "swing":
        P["lean"] = (-4, -6, 10, 7)[i]
        P["trail"] = (-3, -5, 8, 6)[i]
        P["bob"] = (1, 2, -1, 0)[i]
        P["arm"] = ("swing", i)
    elif anim == "cast":
        P["lean"] = (-2, -3, 6)[i]
        P["bob"] = (2, 4, 1)[i]
        P["trail"] = (-2, -3, 4)[i]
        P["float"] = (2, 4, 0)[i]
        P["arm"] = ("cast", i)
    elif anim == "hurt":
        P["lean"] = -8
        P["trail"] = -5
        P["bob"] = 1
        P["tilt"] = 3
        P["arm"] = ("hurt", 0)
    elif anim == "stun":
        P["lean"] = 5
        P["bob"] = -6 - i
        P["droop"] = 5 + i
        P["crownroll"] = 0.45
        P["float"] = -3
        P["eyes"] = 0.6
        P["arm"] = ("limp", i)
    elif anim == "death":
        k = i / 7
        P["lean"] = (-8, -6, -3, 0, 2, 3, 3, 3)[i]
        P["bob"] = (2, 4, 5, 2, 0, 0, 0, 0)[i]
        P["sink"] = (0, 0, 0, 3, 8, 14, 18, 19)[i]
        P["squash"] = (1, 1, 1, 0.84, 0.66, 0.48, 0.36, 0.34)[i]
        P["eyes"] = (1.3, 1.6, 1.8, 1.2, 0.4, 0, 0, 0)[i]
        P["trail"] = (-4, -2, 0, 2, 4, 6, 7, 7)[i]
        P["arm"] = ("death", i)
        P["death"] = i
        # la corona cae al piso dando vueltas (0 = en su lugar, 1 = en el piso)
        P["crownfall"] = (0, 0.04, 0.1, 0.25, 0.45, 0.7, 0.95, 1.0)[i]
    return P


def _rp_scene(anim, i):
    s = _B2Scene(_rp_mats())
    P = _rp_pose(anim, i)
    hx, sh_y, top = _rp_body(s, P)
    death = P.get("death", -1)
    if death < 6:
        hxx, hy = _rp_head(s, P, hx, sh_y)
    else:
        hxx, hy = hx, sh_y
    _rp_crown(s, P, hxx, hy)
    kind, ph = P.get("arm", ("rest", 0))
    shF = (hx * 0.7 - 2, sh_y + 6, -14)  # hombro de enfrente
    shB = (hx * 0.7 + 2, sh_y + 6, 14)
    glow = 0.0
    if kind == "rest":
        bob = _rpm.sin(ph * 6.283) * 1.5
        handF = (hx - 13, sh_y + 30 + bob, -16)
        handB = (hx - 6, sh_y + 32 + bob, 15)
        sang = -1.85 - 0.06 * _rpm.sin(ph * 6.283)
    elif kind == "swing":
        handF = ((hx + 10, sh_y - 8, -16), (hx + 14, sh_y - 14, -16), (hx - 24, sh_y + 22, -16), (hx - 20, sh_y + 30, -16))[ph]
        handB = ((hx + 6, sh_y - 4, 12), (hx + 10, sh_y - 10, 12), (hx - 16, sh_y + 20, 12), (hx - 14, sh_y + 26, 12))[ph]
        sang = (-1.0, -0.7, 2.75, 2.3)[ph]
        glow = 1.0 if ph >= 2 else 0.0
    elif kind == "cast":
        handF = ((hx - 12, sh_y + 2, -17), (hx - 8, sh_y - 22, -17), (hx - 26, sh_y + 6, -17))[ph]
        handB = ((hx - 4, sh_y, 17), (hx - 2, sh_y - 24, 17), (hx - 20, sh_y + 4, 17))[ph]
        sang = -1.7
    elif kind == "hurt":
        handF = (hx - 6, sh_y + 16, -18)
        handB = (hx + 2, sh_y + 12, 17)
        sang = -1.45
    elif kind == "limp":
        handF = (hx - 10, sh_y + 36, -15)
        handB = (hx - 4, sh_y + 36, 14)
        sang = 2.0
    else:  # death
        k = ph
        handF = (hx - 18 + k, sh_y + 6 + k * 4, -19)
        handB = (hx - 6, sh_y + 2 + k * 3, 18)
        sang = -1.85 + k * 0.3
    if death < 0 or death < 4:
        _rp_arm(s, shB, handB, 1)
    # guadaña (con la mano de enfrente). Al morir se le cae
    if death < 0 or death < 3:
        _rp_scythe(s, handF, sang, glow)
    else:
        lay = min(1, (death - 2) / 3)
        hand = (-34 - 8 * lay, -6 - 40 * (1 - lay), -16)
        _rp_scythe(s, hand, -1.2 + 1.25 * lay)
    if death < 0 or death < 4:
        _rp_arm(s, shF, handF, -1)
    # cast: la luz en las manos y espadas que aparecen alrededor
    if kind == "cast":
        r = (2.0, 3.6, 2.6)[ph]
        s.ell((handF[0] - 2, handF[1] - 2, handF[2] - 3), (r, r, r), "ghost")
        s.ell((handB[0] - 2, handB[1] - 2, handB[2]), (r * 0.8, r * 0.8, r * 0.8), "ghost")
        if ph >= 1:
            # espadas espectrales que aparecen sobre él, apuntando al frente
            for k in range(3):
                bx, by = hx - 10 - k * 9, sh_y - 30 + abs(k - 1) * 8 + (0 if ph == 1 else 6)
                s.cap((bx + 7, by - 1, -10), (bx - 7, by + 2, -10), 1.5, 0.3, "ghost", 0.2)
                s.cap((bx + 7, by - 4, -10), (bx + 7, by + 2, -10), 0.7, 0.7, "gold", 0.2)
    if kind == "swing" and ph == 2:
        # estela del tajo: un arco de luz delante (pocos pixeles, sin degradado)
        for k in range(7):
            a = 4.6 - k * 0.4
            x0, y0 = hx - 4 + _rpm.cos(a) * 46, sh_y + 14 + _rpm.sin(a) * 42
            x1, y1 = hx - 4 + _rpm.cos(a - 0.4) * 46, sh_y + 14 + _rpm.sin(a - 0.4) * 42
            s.cap((x0, y0, -26), (x1, y1, -26), 1.6 if 1 < k < 5 else 0.8, 1.3, "ghost", 0.2)
    if death >= 0:
        # grietas de luz que se abren y el alma que se escapa
        n = (2, 4, 7, 9, 6, 3, 0, 0)[death]
        rnd = _b2rand.Random(400 + death)
        for k in range(n):
            y = rnd.uniform(top + 20, -24) + P.get("sink", 0) * 0.6
            x = rnd.uniform(-10, 10)
            s.cap((x, y, -14), (x + rnd.uniform(-4, 4), y + rnd.uniform(3, 8), -15), 0.9, 0.5, "ghost", 0.2)
        if death >= 2:
            for k in range(6 + death * 2):
                s.dot(rnd.uniform(-26, 26), rnd.uniform(-118, -30) + death * 6, _b2rgb("#a8f8ff") if k % 3 else _b2rgb("#e8ffff"))
    if anim in ("idle", "move") and i % 2 == 0:
        rnd = _b2rand.Random(31 + i)
        for k in range(3):
            s.dot(rnd.uniform(-18, 26), rnd.uniform(-60, -18), _b2rgb("#7af0ff"))
    return s


def _rp_shoot(s, zoom=0.7):
    """Foto con el lienzo propio (más grande que el de los otros jefes)"""
    global _B2W, _B2H, _B2CX, _B2GY
    keep = (_B2W, _B2H, _B2CX, _B2GY)
    _B2W, _B2H, _B2CX, _B2GY = _RP_W, _RP_H, _RP_CX, _RP_GY
    try:
        return s.shoot(-0.62, 0.22, zoom)
    finally:
        _B2W, _B2H, _B2CX, _B2GY = keep


_RP_ANIMS = [("idle", 4), ("move", 4), ("swing", 4), ("cast", 3), ("hurt", 1), ("stun", 2), ("death", 8)]


def _rp_build():
    frames = {}
    for anim, n in _RP_ANIMS:
        for i in range(n):
            frames[(anim, i)] = _rp_shoot(_rp_scene(anim, i))
    # una sola caja para TODO (no brinca al cambiar de animación)
    bb = None
    for im in frames.values():
        b = im.getbbox()
        if b:
            bb = b if bb is None else (min(bb[0], b[0]), min(bb[1], b[1]), max(bb[2], b[2]), max(bb[3], b[3]))
    x0, y0, x1, y1 = bb
    # centrada en el origen (el juego la dibuja centrada en la casilla)
    half = max(_RP_CX - x0, x1 - _RP_CX)
    x0, x1 = _RP_CX - half, _RP_CX + half
    y1 = _RP_GY + 1
    out = {}
    for key, im in frames.items():
        c = im.crop((x0, y0, x1, y1))
        c = pxkit.finish(c, shadows=False, merge=4.0, noise=14.0, clean=22.0)
        out[key] = c.resize((c.width * 2, c.height * 2), Image.NEAREST)
    for (anim, i), im in out.items():
        save(im, f"mo_boss_caballero_{anim}_{i}")
    # los 4 cuadros de siempre (los usa quien no conoce las animaciones)
    for k, key in enumerate((("idle", 0), ("idle", 2), ("swing", 1), ("stun", 1))):
        save(out[key], f"mo_boss_caballero_{k}")


def _rp_projectiles():
    """Espada espectral en las 8 direcciones del piso y el orbe"""
    HWp, HHp = 32, 16
    dirs = [(0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1)]
    for d, (dx, dy) in enumerate(dirs):
        vx, vy = (dx - dy) * HWp, (dx + dy) * HHp
        ang = _rpm.atan2(vy, vx)
        ux, uy = _rpm.cos(ang), _rpm.sin(ang)
        s = _B2Scene({"blade": _B2Mat("#b8dcea", spec=1.2, gloss=6), "ghost": _B2Mat("#7af0ff", emit=True), "gold": _B2Mat("#b89048", spec=1.0, gloss=7)})
        L = 13
        tip = (ux * L, -20 + uy * L, 0)
        base = (-ux * 4, -20 - uy * 4, 0)
        s.cap(base, tip, 1.7, 0.3, "blade", 0.4)
        s.cap((base[0] + ux * 1, base[1] + uy * 1, -0.8), (tip[0] - ux * 3, tip[1] - uy * 3, -0.8), 0.5, 0.3, "ghost", 0.1)
        s.cap((-ux * 4 - uy * 3.5, -20 - uy * 4 + ux * 3.5, 0), (-ux * 4 + uy * 3.5, -20 - uy * 4 - ux * 3.5, 0), 1, 1, "gold", 0.3)
        s.cap((-ux * 4, -20 - uy * 4, 0), (-ux * 9, -20 - uy * 9, 0), 0.9, 0.9, "ghost", 0.2)
        global _B2W, _B2H, _B2CX, _B2GY
        keep = (_B2W, _B2H, _B2CX, _B2GY)
        _B2W, _B2H, _B2CX, _B2GY = 44, 44, 22, 42
        try:
            im = s.shoot(0.0, 0.0, 1.0)
        finally:
            _B2W, _B2H, _B2CX, _B2GY = keep
        im = pxkit.finish(im, shadows=False)
        bb = im.getbbox()
        # centrada: el juego la pone en el centro de la casilla
        cx, cy = 22, 22
        h = max(cx - bb[0], bb[2] - cx, cy - bb[1], bb[3] - cy) + 1
        im = im.crop((cx - h, cy - h, cx + h, cy + h))
        save(im.resize((im.width * 2, im.height * 2), Image.NEAREST), f"proj_espada_{d}")
    for f in range(2):
        s = _B2Scene({"ghost": _B2Mat("#7af0ff", emit=True), "core": _B2Mat("#e8ffff", emit=True)})
        r = 4.2 + f * 0.8
        s.ell((0, -20, 0), (r, r, r), "ghost")
        s.ell((-1, -21, -3), (2, 2, 2), "core")
        keep = (_B2W, _B2H, _B2CX, _B2GY)
        _B2W, _B2H, _B2CX, _B2GY = 24, 24, 12, 32
        try:
            im = s.shoot(0.0, 0.0, 1.0)
        finally:
            _B2W, _B2H, _B2CX, _B2GY = keep
        save(im.resize((im.width * 2, im.height * 2), Image.NEAREST), f"proj_orbe_{f}")


if globals().get("_RP_SKIP") is None:
    _rp_build()
    _rp_projectiles()
    print("rey penitente listo")
