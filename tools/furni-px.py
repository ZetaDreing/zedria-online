"""Muebles de la tienda en pixel art (el estilo nuevo: volumen, rampas con
cambio de matiz, contorno del color del material y detalles pintados).

Se carga desde tools/hotel-art.py después de los muebles viejos y los pisa.
Cada mueble se dibuja dos veces: de frente (vista 0) y de espaldas (vista 2);
las vistas 1 y 3 son esas mismas volteadas como espejo. Los asientos guardan
además su respaldo aparte («_front») en las vistas de espaldas, para que el
renderizador lo dibuje encima de quien está sentado.
"""

import math
import os

from PIL import Image, ImageDraw

TW, TH = 64, 32
HW, HH = TW // 2, TH // 2


def _c(h):
    h = h.lstrip("#")
    return tuple(int(h[k : k + 2], 16) for k in (0, 2, 4))


def _mx(a, b, t):
    return tuple(int(a[k] + (b[k] - a[k]) * t) for k in range(3)) + (255,)


def ramp(col, cool=(34, 28, 84), warm=(255, 244, 210)):
    """contorno, sombra, media sombra, color, luz, brillo"""
    c = _c(col) if isinstance(col, str) else col[:3]
    return [_mx(c, (24, 14, 22), 0.74), _mx(c, cool, 0.42), _mx(c, cool, 0.2), c + (255,), _mx(c, warm, 0.34), _mx(c, (255, 255, 244), 0.68)]


class PI:
    """Lienzo isométrico de pixeles. p() igual que en hotel-art.py"""

    def __init__(s, w, d, height):
        s.w, s.d = w, d
        s.W = (w + d) * HW
        s.base = (w + d) * HH
        s.H = s.base + height
        s.px = {}

    def p(s, x, y, z=0):
        return ((x - y) * HW + s.d * HW, (x + y) * HH + (s.H - s.base) - z)

    def put(s, x, y, c):
        x, y = int(x), int(y)
        if 0 <= x < s.W and 0 <= y < s.H:
            s.px[(x, y)] = c

    # ── figuras ──
    def poly(s, pts, c, ink=None):
        im = Image.new("L", (s.W, s.H), 0)
        dr = ImageDraw.Draw(im)
        q = [(round(a), round(b)) for a, b in pts]
        dr.polygon(q, fill=255, outline=255 if ink is None else 128)
        a = im.load()
        bb = im.getbbox()
        if not bb:
            return
        for y in range(bb[1], bb[3]):
            for x in range(bb[0], bb[2]):
                v = a[x, y]
                if v == 255:
                    s.px[(x, y)] = c
                elif v == 128:
                    s.px[(x, y)] = ink

    def line(s, a, b, c):
        (ax, ay), (bx, by) = a, b
        n = int(max(abs(bx - ax), abs(by - ay))) + 1
        for k in range(n + 1):
            s.put(round(ax + (bx - ax) * k / n), round(ay + (by - ay) * k / n), c)

    def box(s, x, y, z, sx, sy, sz, col, bevel=True, ink=True, faces="tlr"):
        """Caja: tapa clara, frente (izq.) color, lado (der.) sombra fría,
        contorno del material y bisel claro en las orillas de enfrente"""
        R = col if isinstance(col, list) else ramp(col)
        P = s.p
        top = [P(x, y, z + sz), P(x + sx, y, z + sz), P(x + sx, y + sy, z + sz), P(x, y + sy, z + sz)]
        left = [P(x, y + sy, z + sz), P(x + sx, y + sy, z + sz), P(x + sx, y + sy, z), P(x, y + sy, z)]
        right = [P(x + sx, y, z + sz), P(x + sx, y + sy, z + sz), P(x + sx, y + sy, z), P(x + sx, y, z)]
        k = R[0] if ink else None
        if "l" in faces:
            s.poly(left, R[3], k)
        if "r" in faces:
            s.poly(right, R[2], k)
        if "t" in faces:
            s.poly(top, R[4], k)
        if bevel and sx * HW > 5 and sy * HW > 3:
            a, b, c = top[3], top[2], top[1]
            s.line((a[0] + 1, a[1]), (b[0], b[1] - 1 + 1), R[5])
            s.line((b[0], b[1]), (c[0] - 1, c[1]), R[5])
            if sz >= 5:
                s.line((b[0] - 1, b[1] + 2), (b[0] - 1, left[2][1] - 2), R[4])
        return top, left, right

    def cyl(s, cx, cy, z, r, h, col, taper=1.0, ink=True, top=True, bands=()):
        """Cilindro (o cono si taper ≠ 1) parado en (cx, cy, z); r en casillas.
        Se apilan rebanadas de abajo hacia arriba: el frente queda sombreado de
        izquierda (luz) a derecha (sombra) y arriba va la tapa."""
        R = col if isinstance(col, list) else ramp(col)
        rx0, ry0 = r * HW * 1.414, r * HH * 1.414
        steps = max(1, int(round(h)))
        for k in range(steps + 1):
            t = k / steps
            rx = rx0 * (1 + (taper - 1) * t)
            ry = ry0 * (1 + (taper - 1) * t)
            ox, oy = s.p(cx, cy, z + h * t)
            for Y in range(int(oy - ry) - 1, int(oy + ry) + 2):
                for X in range(int(ox - rx) - 1, int(ox + rx) + 2):
                    dx, dy = (X + 0.5 - ox) / max(rx, 0.5), (Y + 0.5 - oy) / max(ry, 0.5)
                    if dx * dx + dy * dy > 1:
                        continue
                    edge = ink and (dx * dx + dy * dy > 1 - 2.0 / max(rx, 1.5)) and dy > -0.2
                    tone = 4 if dx < -0.55 else 3 if dx < 0.15 else 2 if dx < 0.65 else 1
                    s.put(X, Y, R[0] if edge and k == 0 else R[tone])
            # orillas izquierda/derecha con tinta
            if ink:
                s.put(round(ox - rx) - 0, round(oy), R[0])
                s.put(round(ox + rx), round(oy), R[0])
        for (bt, bc) in bands:
            rxb = rx0 * (1 + (taper - 1) * bt)
            ryb = ry0 * (1 + (taper - 1) * bt)
            bx, by = s.p(cx, cy, z + h * bt)
            for X in range(int(bx - rxb) + 1, int(bx + rxb)):
                uu = (X + 0.5 - bx) / max(rxb, 0.5)
                if abs(uu) < 1:
                    s.put(X, round(by + ryb * math.sqrt(1 - uu * uu)), bc)
        if top:
            tx, ty = s.p(cx, cy, z + h)
            s.ellipse(tx, ty, rx0 * taper, ry0 * taper, R[4], R[0] if ink else None, rim=R[5])

    def ellipse(s, cx, cy, rx, ry, c, ink=None, rim=None):
        for Y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for X in range(int(cx - rx) - 1, int(cx + rx) + 2):
                dx, dy = (X + 0.5 - cx) / max(rx, 0.5), (Y + 0.5 - cy) / max(ry, 0.5)
                d = dx * dx + dy * dy
                if d <= 1:
                    edge = d > 1 - 2.2 / max(rx, 1)
                    if ink is not None and edge:
                        s.put(X, Y, ink)
                    elif rim is not None and d > 1 - 4.5 / max(rx, 1) and dy > 0.2:
                        s.put(X, Y, rim)
                    else:
                        s.put(X, Y, c)

    def ball(s, cx, cy, rx, ry, col, spec=True):
        R = col if isinstance(col, list) else ramp(col)
        for Y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for X in range(int(cx - rx) - 1, int(cx + rx) + 2):
                dx, dy = (X + 0.5 - cx) / rx, (Y + 0.5 - cy) / ry
                d = dx * dx + dy * dy
                if d > 1:
                    continue
                nz = math.sqrt(max(0, 1 - d))
                lit = -0.55 * dx - 0.65 * dy + 0.5 * nz
                t = 4 if lit > 0.75 else 3 if lit > 0.25 else 2 if lit > -0.25 else 1
                s.put(X, Y, R[t])
        if spec and rx > 2:
            s.put(cx - rx * 0.45, cy - ry * 0.5, R[5])
            s.put(cx - rx * 0.45 + 1, cy - ry * 0.5, R[5])

    def face(s, side, x, y, z, ln, h, paint):
        """Pinta detalles en una cara: side "l" = plano y (a lo largo de x),
        "r" = plano x (a lo largo de y). paint(u, v, W, H) → color o None
        (u de izquierda a derecha en pantalla, v de arriba a abajo)"""
        if side == "l":
            a = s.p(x, y, z + h)
            b = s.p(x + ln, y, z + h)
            slope = 0.5
        else:
            a = s.p(x, y + ln, z + h)
            b = s.p(x, y, z + h)
            slope = -0.5
        W = int(round(abs(b[0] - a[0])))
        H = int(round(h))
        for u in range(W):
            off = int(round(u * slope))
            for v in range(H):
                c = paint(u, v, W, H)
                if c is not None:
                    s.put(a[0] + u, a[1] + off + v, c)

    def outline(s, ink):
        add = {}
        for (x, y) in s.px:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy)
                if q not in s.px and 0 <= q[0] < s.W and 0 <= q[1] < s.H:
                    add[q] = ink
        s.px.update(add)

    def image(s):
        im = Image.new("RGBA", (s.W, s.H), (0, 0, 0, 0))
        p = im.load()
        for (x, y), c in s.px.items():
            p[x, y] = c
        return im


INK = (38, 24, 26, 255)
WOOD = "#9a6236"
WOOD_D = "#6e4226"
BLACK = "#3a3640"
METAL = "#b8c0cc"
GOLD = "#e8b43a"


def shadow(P, cx, cy, r, alpha=60):
    x, y = P.p(cx, cy, 0)
    rx, ry = r * HW * 1.414, r * HH * 1.414
    for Y in range(int(y - ry), int(y + ry) + 1):
        for X in range(int(x - rx), int(x + rx) + 1):
            if ((X + 0.5 - x) / rx) ** 2 + ((Y + 0.5 - y) / ry) ** 2 <= 1:
                P.put(X, Y, (20, 14, 24, alpha))


# ═══════════════ muebles ═══════════════
# draw(P, back, on) dibuja la vista 0 (back=False) o la 2 (back=True).


def d_plant(P, back, on):
    shadow(P, 0.5, 0.5, 0.3)
    pot = ramp("#c4683e")
    # maceta de barro: cono, borde grueso y tierra
    P.cyl(0.5, 0.5, 0, 0.2, 13, pot, taper=1.22, top=False, bands=((0.3, pot[2]),))
    P.cyl(0.5, 0.5, 13, 0.27, 4, pot, top=False)
    tx, ty = P.p(0.5, 0.5, 17)
    P.ellipse(tx, ty, 0.25 * HW * 1.414, 0.25 * HH * 1.414, ramp("#5a3a26")[2], pot[0])
    # hojas grandes (tipo costilla de Adán) que salen de la tierra
    G = ramp("#3f8a3c")
    G2 = ramp("#56a646")
    G3 = ramp("#6cba52")
    # de atrás hacia adelante: primero las que van hacia arriba y atrás
    leaves = [(-1.95, 24, 5.2, G), (-1.2, 24, 5.2, G), (-1.57, 28, 5.6, G2), (-2.5, 20, 4.8, G2), (-0.64, 20, 4.8, G2), (-2.95, 14, 4.2, G3), (-0.2, 14, 4.2, G3), (-1.75, 16, 4.4, G3), (-1.35, 15, 4.4, G3)]
    if back:
        leaves = [(-math.pi - a, l, w, R) for a, l, w, R in leaves]
    for a, ln, wd, R in leaves:
        _leaf(P, tx, ty - 1, a, ln, wd, R, droop=ln * 0.16)


def _leaf(P, x0, y0, ang, ln, wd, R, droop=3.0):
    """Hoja grande y lisa con su propio contorno y nervadura"""
    ux, uy = math.cos(ang), math.sin(ang)
    vx, vy = -uy, ux
    pts = {}
    n = int(ln * 2.4) + 2
    for i in range(n + 1):
        u = i / n
        half = wd * (math.sin(math.pi * min(1, u * 1.04)) ** 0.65)
        steps = max(1, int(half * 2.4))
        for j in range(-steps, steps + 1):
            v = j / steps * half
            x = x0 + ux * u * ln + vx * v
            y = y0 + uy * u * ln + vy * v + u * u * droop
            lit = (vx * -0.55 + vy * -0.65) * (1 if v >= 0 else -1) > 0
            t = 4 if lit else 2
            if abs(v) > half * 0.7:
                t = 3 if lit else 1
            pts[(round(x), round(y))] = (t, abs(v) < 0.55 and 0.08 < u < 0.92)
    # contorno de la hoja (se dibuja primero, la hoja encima)
    for (x, y) in list(pts):
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (x + dx, y + dy) not in pts:
                P.put(x + dx, y + dy, R[0])
    for (x, y), (t, rib) in pts.items():
        P.put(x, y, R[3] if rib else R[t])


def d_lamp(P, back, on):
    shadow(P, 0.5, 0.5, 0.22)
    met = ramp("#4a4450")
    P.cyl(0.5, 0.5, 0, 0.17, 3, met)
    P.cyl(0.5, 0.5, 3, 0.035, 54, met, top=False)
    shade = ramp("#f4dfa0" if on else "#e8d6a6", warm=(255, 250, 220))
    if on:
        shade = [shade[0], _mx(_c("#ffe9a8"), (200, 140, 60), 0.3), _mx(_c("#ffe9a8"), (220, 170, 80), 0.12), _c("#fff0b8") + (255,), _c("#fff8d8") + (255,), (255, 255, 240, 255)]
    # pantalla de tela: cono truncado con pliegues
    P.cyl(0.5, 0.5, 50, 0.27, 22, shade, taper=0.62, top=True, bands=((0.0, shade[2]), (1.0, shade[1])))
    cx, cy = P.p(0.5, 0.5, 50)
    for k in (-10, -5, 0, 5, 10):
        for v in range(3, 19):
            x = cx + k * (1 - v / 40)
            yy = cy - v + 6
            if (round(x), round(yy)) in P.px:
                P.put(x, yy, shade[2] if k > 0 else shade[3])
    tx, ty = P.p(0.5, 0.5, 72)
    P.ellipse(tx, ty, 0.27 * 0.62 * HW * 1.414, 0.27 * 0.62 * HH * 1.414, shade[1] if not on else (255, 246, 200, 255), shade[0])


def d_trophy(P, back, on):
    shadow(P, 0.5, 0.5, 0.26)
    marble = ramp("#4a3a5a")
    P.box(0.27, 0.27, 0, 0.46, 0.46, 8, marble)
    P.box(0.32, 0.32, 8, 0.36, 0.36, 6, ramp("#5a4a6a"))
    # placa dorada en el frente
    if not back:
        P.face("l", 0.36, 0.68, 9, 0.28, 4, lambda u, v, W, H: _c(GOLD) + (255,) if 0 < u < W - 1 and 0 < v < H else None)
    G = ramp(GOLD, warm=(255, 250, 200))
    P.cyl(0.5, 0.5, 14, 0.09, 4, G, taper=0.5, top=False)
    P.cyl(0.5, 0.5, 18, 0.03, 8, G, top=False)
    # copa: bola cortada arriba
    cx, cy = P.p(0.5, 0.5, 34)
    P.ball(cx, cy, 11, 10, G)
    P.ellipse(cx, cy - 7, 10, 3.6, G[1], G[0], rim=G[4])
    # asas
    for side in (-1, 1):
        for k in range(10):
            a = k / 9 * math.pi
            P.put(cx + side * (11 + math.sin(a) * 4), cy - 6 + k * 1.1, G[2] if side > 0 else G[4])
            P.put(cx + side * (12 + math.sin(a) * 4), cy - 6 + k * 1.1, G[0])
    # estrella
    for (dx, dy) in ((0, -2), (-1, -1), (0, -1), (1, -1), (-2, 0), (-1, 0), (0, 0), (1, 0), (2, 0), (-1, 1), (1, 1)):
        P.put(cx - 1 + dx, cy + 1 + dy, G[5])


def d_chair_gamer(P, back, on, only_back=False):
    red, blk = ramp("#d8403a"), ramp("#36323e")
    if not only_back:
        shadow(P, 0.5, 0.5, 0.36)
        # base de estrella con rueditas
        for a in range(5):
            ang = a / 5 * math.tau + 0.3
            x1, y1 = 0.5 + math.cos(ang) * 0.36, 0.5 + math.sin(ang) * 0.36
            P.line(P.p(0.5, 0.5, 3), P.p(x1, y1, 2), blk[2])
            P.line(P.p(0.5, 0.5, 4), P.p(x1, y1, 3), blk[3])
            wx, wy = P.p(x1, y1, 1)
            P.ball(wx, wy, 1.8, 1.6, blk, spec=False)
        P.cyl(0.5, 0.5, 3, 0.05, 11, ramp("#8a8e98"), top=False)
    if back:
        # de espaldas: primero el asiento, el respaldo queda adelante
        if not only_back:
            _gamer_seat(P, red, blk)
        _gamer_back(P, red, blk, back=True)
    else:
        _gamer_back(P, red, blk, back=False)
        if not only_back:
            _gamer_seat(P, red, blk)


def _gamer_seat(P, red, blk):
    P.box(0.16, 0.18, 14, 0.68, 0.64, 6, blk)
    P.box(0.2, 0.22, 20, 0.6, 0.56, 3, red)
    # costura del cojín
    a, b = P.p(0.2, 0.5, 23), P.p(0.8, 0.5, 23)
    P.line(a, b, red[2])
    # descansabrazos
    for x in (0.1, 0.8):
        P.box(x, 0.35, 18, 0.1, 0.1, 10, blk)
        P.box(x - 0.01, 0.28, 28, 0.12, 0.38, 3, blk)


def _gamer_back(P, red, blk, back):
    # respaldo alto con orejas laterales (franjas negras) y cojín de cabeza
    y0 = 0.14 if not back else 0.73
    P.box(0.16, y0, 22, 0.68, 0.13, 40, red if not back else blk)
    if not back:
        P.face("l", 0.16, y0 + 0.13, 22, 0.68, 40, _gamer_front(red, blk))
        cx, cy = P.p(0.5, y0 + 0.14, 54)
        P.ball(cx, cy, 6, 3.4, blk, spec=False)
        P.put(cx - 2, cy - 1, blk[4])
    else:
        P.face("l", 0.16, y0 + 0.13, 22, 0.68, 40, _gamer_rear(red, blk))


def _gamer_front(red, blk):
    def paint(u, v, W, H):
        if u in (0, W - 1) or v in (0, H - 1):
            return None
        side = u < 6 or u > W - 7
        if side:
            return blk[3] if u < 6 else blk[2]
        if abs(u - W // 2) <= 1 and 6 < v < H - 4:
            return red[4]
        if v % 8 == 4 and 7 < u < W - 8:
            return red[2]
        if v < 5:
            return red[4]
        return None

    return paint


def _gamer_rear(red, blk):
    def paint(u, v, W, H):
        if u in (0, W - 1) or v in (0, H - 1):
            return None
        if u < 5 or u > W - 6:
            return red[3] if u < 5 else red[2]
        # logo
        cx, cy = W // 2, H // 2 - 4
        if abs(u - cx) + abs(v - cy) < 4:
            return red[4]
        return None

    return paint


def d_tv(P, back, on):
    shadow(P, 0.5, 0.5, 0.36)
    wood = ramp(WOOD_D)
    # mueble bajo con cajones
    P.box(0.08, 0.3, 0, 0.84, 0.42, 14, wood)
    if not back:
        P.face("l", 0.08, 0.72, 0, 0.84, 14, _drawers(wood, 2))
    # pantalla plana en su pie
    blk = ramp("#2e2a34")
    P.box(0.44, 0.44, 14, 0.12, 0.1, 4, blk)
    P.box(0.06, 0.44, 18, 0.88, 0.08, 34, blk)
    if not back:
        P.face("l", 0.06, 0.52, 18, 0.88, 34, _screen(on))
    else:
        P.face("l", 0.06, 0.52, 18, 0.88, 34, lambda u, v, W, H: blk[2] if (u + v) % 7 == 0 and 3 < u < W - 3 and 3 < v < H - 3 else None)


def _drawers(R, n):
    def paint(u, v, W, H):
        if u in (0, W - 1) or v in (0, H - 1):
            return None
        cw = W / n
        k = int(u // cw)
        lu = u - k * cw
        if lu < 1.5 or v < 2 or v > H - 3:
            return R[1] if lu < 1.5 and k > 0 else None
        if abs(lu - cw / 2) <= 1.5 and abs(v - H / 2) <= 0.6:
            return _c(GOLD) + (255,)
        if v == 2:
            return R[4]
        return None

    return paint


def _screen(on):
    def paint(u, v, W, H):
        if u < 2 or u > W - 3 or v < 2 or v > H - 3:
            return None
        if not on:
            # vidrio oscuro con reflejo diagonal
            if 0 < (u - v * 0.9) % 26 < 4:
                return (78, 84, 104, 255)
            return (24, 26, 36, 255)
        # imagen: cielo, sol, cerros
        t = v / H
        if (u - W * 0.7) ** 2 + (v - H * 0.3) ** 2 < 14:
            return (255, 226, 120, 255)
        hill = H * 0.62 + math.sin(u * 0.22) * 3
        if v > hill:
            return (92, 170, 80, 255) if v < hill + 3 else (70, 140, 64, 255)
        return _mx((120, 190, 255), (210, 236, 255), t)

    return paint


def d_fridge(P, back, on):
    shadow(P, 0.5, 0.5, 0.36)
    W_ = ramp("#e6ecf2", cool=(60, 70, 120), warm=(255, 252, 240))
    P.box(0.12, 0.14, 0, 0.76, 0.72, 74, W_)
    if not back:
        def paint(u, v, Wd, H):
            if u in (0, Wd - 1) or v in (0, H - 1):
                return None
            if v >= H - 4:
                return (60, 64, 76, 255) if v > H - 3 else (100, 106, 120, 255)
            if v == int(H * 0.36):
                return W_[0]
            if v == int(H * 0.36) + 1:
                return W_[4]
            # manijas cromadas
            if u in (Wd - 5, Wd - 4) and (6 < v < int(H * 0.3) or int(H * 0.42) < v < int(H * 0.7)):
                return (150, 160, 176, 255) if u == Wd - 4 else (220, 226, 236, 255)
            # imanes
            for (mu, mv, mc) in ((8, 40, (230, 80, 80)), (14, 48, (80, 150, 230)), (9, 56, (250, 200, 70))):
                if abs(u - mu) <= 1 and abs(v - mv) <= 1:
                    return mc + (255,)
            if v == 1:
                return W_[5]
            return None

        P.face("l", 0.12, 0.86, 0, 0.76, 74, paint)
    else:
        P.face("l", 0.12, 0.86, 0, 0.76, 74, lambda u, v, Wd, H: (90, 96, 110, 255) if 4 < u < Wd - 5 and 10 < v < H - 10 and v % 4 == 0 else None)


# ═══════════════ maquinitas de arcade (forma de gabinete clásico) ═══════════════
# El gabinete es un perfil de lado (y = hacia el frente, z = altura) estirado de
# un lado al otro: abajo el frente con la puerta de monedas, el tablero de
# controles salido hacia adelante, la pantalla metida e inclinada, el letrero
# arriba que sobresale y la espalda alta. El lado derecho se ve completo.
CAB_PROFILE = [
    (0.20, 0), (0.72, 0), (0.72, 38), (0.88, 42), (0.88, 47), (0.66, 52),
    (0.58, 80), (0.76, 83), (0.76, 97), (0.22, 100), (0.20, 100),
]
CAB_X = (0.16, 0.84)


def _quad_paint(P, A, B, C, D, paint, ink=None):
    """Rellena el paralelogramo A-B-C-D (pantalla) con paint(u, v, W, H): u va de A a B, v de A a D"""
    xs = [q[0] for q in (A, B, C, D)]
    ys = [q[1] for q in (A, B, C, D)]
    ux, uy = B[0] - A[0], B[1] - A[1]
    vx, vy = D[0] - A[0], D[1] - A[1]
    det = ux * vy - uy * vx
    if abs(det) < 1e-6:
        return
    W = max(1, int(round(math.hypot(ux, uy))))
    H = max(1, int(round(math.hypot(vx, vy))))
    for Y in range(int(min(ys)), int(max(ys)) + 1):
        for X in range(int(min(xs)), int(max(xs)) + 1):
            px_, py_ = X + 0.5 - A[0], Y + 0.5 - A[1]
            u = (px_ * vy - py_ * vx) / det
            v = (ux * py_ - uy * px_) / det
            if 0 <= u < 1 and 0 <= v < 1:
                c = paint(int(u * W), int(v * H), W, H)
                if c is not None:
                    P.put(X, Y, c)


def cabinet(P, back, body, trim, deco=None):
    """Gabinete clásico. deco: {"screen", "marquee", "lower", "side", "deck"} con
    pintores paint(u, v, W, H) para las caras (solo de frente) y "extra"(P) al final"""
    deco = deco or {}
    R = ramp(body)
    Tm = ramp(trim)
    x0, x1 = CAB_X
    prof = CAB_PROFILE
    if back:  # de espaldas: el perfil al revés (el frente queda atrás)
        prof = [(1 - y, z) for (y, z) in reversed(prof)]
    shadow(P, 0.5, 0.52, 0.38)
    n = len(prof)
    faces = []
    for k in range(n):
        (ya, za), (yb, zb) = prof[k], prof[(k + 1) % n]
        A = P.p(x0, ya, za)
        B = P.p(x1, ya, za)
        C = P.p(x1, yb, zb)
        D = P.p(x0, yb, zb)
        area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip((A, B, C, D), (B, C, D, A)))
        dy, dz = yb - ya, zb - za
        faces.append((k, area, (A, B, C, D), (ya + yb) / 2, (za + zb) / 2, dy, dz))
    # la base (z = 0) nunca se ve: las que tienen el signo contrario miran a la cámara
    bottom = next(f for f in faces if f[4] == 0)
    vis = [f for f in faces if f[1] * bottom[1] < 0]
    vis.sort(key=lambda f: (f[3], f[4]))
    for k, _, (A, B, C, D), ym, zm, dy, dz in vis:
        # color según hacia dónde mira: arriba = claro, frente = base, abajo = sombra
        if abs(dy) > 1e-6 and abs(dz) < 6 * abs(dy) * 16:
            col = R[4] if (dy < 0) != back else R[1]
        else:
            col = R[3]
        P.poly([A, B, C, D], col, R[0])
        if back:
            continue
        name = {1: "lower", 4: "deck", 5: "screen", 7: "marquee"}.get(k)
        if name == "screen":
            # marco oscuro y la pantalla adentro
            P.poly([A, B, C, D], Tm[1], R[0])
            inset = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
            a2 = inset(inset(A, B, 0.1), D, 0.12)
            b2 = inset(inset(B, A, 0.1), C, 0.12)
            c2 = inset(inset(C, D, 0.1), B, 0.12)
            d2 = inset(inset(D, C, 0.1), A, 0.12)
            P.poly([a2, b2, c2, d2], (16, 14, 26, 255))
            if deco.get("screen"):
                _quad_paint(P, d2, c2, b2, a2, deco["screen"])
        elif name and deco.get(name):
            # u de izquierda a derecha, v de arriba a abajo
            top0, top1 = (D, C) if name in ("lower", "marquee") else (A, B)
            bot0 = A if name in ("lower", "marquee") else D
            _quad_paint(P, top0, top1, None or (top1[0] + bot0[0] - top0[0], top1[1] + bot0[1] - top0[1]), bot0, deco[name])
    # el lado derecho completo, con su orilla clara
    side = [P.p(x1, y, z) for (y, z) in prof]
    P.poly(side, R[2], R[0])
    if deco.get("side"):
        ys = [q[1] for q in side]
        xs = [q[0] for q in side]
        for Y in range(int(min(ys)), int(max(ys)) + 1):
            for X in range(int(min(xs)), int(max(xs)) + 1):
                if P.px.get((X, Y)) == R[2]:
                    c = deco["side"](X - min(xs), Y - min(ys), max(xs) - min(xs), max(ys) - min(ys))
                    if c is not None:
                        P.put(X, Y, c)
    # franja de color a lo largo del lado (como las calcomanías de las maquinitas)
    for k in range(len(prof) - 1):
        pass
    if not back:
        # palanca y botones en el tablero
        jx, jy = P.p(0.36, 0.8, 47)
        P.line((jx, jy), (jx, jy - 5), (200, 200, 210, 255))
        P.put(jx, jy - 6, (230, 60, 60, 255))
        P.put(jx + 1, jy - 6, (250, 110, 110, 255))
        P.put(jx, jy - 7, (250, 140, 140, 255))
        for k, colb in enumerate(deco.get("buttons", ((250, 210, 60), (90, 200, 240), (240, 110, 150)))):
            bx, by = P.p(0.56 + k * 0.08, 0.8, 47)
            P.put(bx, by - 1, colb + (255,))
            P.put(bx + 1, by - 1, colb + (255,))
    if deco.get("extra"):
        deco["extra"](P, back)


def _coin_door(u, v, W, H):
    """Puerta de monedas en el frente de abajo"""
    cx = W // 2
    if abs(u - cx) <= 5 and 6 <= v <= H - 8:
        if abs(u - cx) == 5 or v in (6, H - 8):
            return (40, 30, 30, 255)
        if v in (10, 11) and abs(u - cx) <= 1:
            return (250, 200, 70, 255)  # ranura con luz
        return (90, 70, 60, 255)
    return None


def d_arcade(P, back, on):
    def screen(u, v, W, H):
        if not on:
            return (22, 24, 34, 255) if (u - v) % 14 > 1 else (60, 64, 84, 255)
        if (u * 7 + v * 13) % 23 == 0:
            return (255, 255, 255, 255)
        cx = W // 2
        if v > H - 6 and abs(u - cx) < (v - (H - 6)) + 1:
            return (90, 230, 120, 255)
        if v < 6 and (u // 3 + v // 3) % 2 == 0 and 2 < u < W - 3:
            return (240, 80, 160, 255)
        return (14, 12, 34, 255)

    def marquee(u, v, W, H):
        if v in (0, H - 1) or u in (0, W - 1):
            return None
        if 2 <= v <= H - 3 and 3 <= u <= W - 4 and (u // 2) % 3 != 2:
            return (255, 250, 220, 255) if on else (230, 210, 160, 255)
        return (255, 210, 80, 255) if on else (180, 140, 60, 255)

    cabinet(P, back, "#5a3aa8", "#2e2a34", {"screen": screen, "marquee": marquee, "lower": _coin_door})


def d_arcade_bloquis(P, back, on):
    """Arcade de Bloquis: gabinete azul con piezas de colores (en la pantalla, el
    letrero, los lados y unos bloques encima del mueble)"""
    BC = [(224, 72, 72), (240, 136, 58), (246, 201, 60), (90, 200, 74), (74, 200, 232), (74, 122, 224), (168, 106, 224)]

    def cell(u, v, size, k):
        """Bloquecito con bisel dentro de una cuadrícula"""
        c = BC[k % len(BC)]
        a, b = u % size, v % size
        if a == size - 1 or b == size - 1:
            return (16, 14, 30, 255)
        if a == 0 or b == 0:
            return tuple(min(255, x + 60) for x in c) + (255,)
        return c + (255,)

    def screen(u, v, W, H):
        # tablero con piezas apiladas abajo y una cayendo
        cx, cy = u // 3, v // 3
        stack = H // 3 - 1 - cx % 3 - (1 if cx % 5 == 0 else 0)
        if cy >= stack:
            return cell(u, v, 3, cx * 3 + cy)
        if cx in (4, 5) and cy in (3, 4) or (cx == 5 and cy == 5):
            return cell(u, v, 3, 2)
        return (14, 12, 26, 255)

    def marquee(u, v, W, H):
        if u in (0, W - 1) or v in (0, H - 1):
            return None
        # letras de bloques de colores
        k = (u - 3) // 4
        if 2 <= v <= H - 3 and 3 <= u <= W - 4 and (u - 3) % 4 != 3:
            if (v + k) % 3 != 0 or v in (2, H - 3):
                return BC[k % len(BC)] + (255,)
        return (24, 22, 44, 255)

    def lower(u, v, W, H):
        c = _coin_door(u, v, W, H)
        if c:
            return c
        # una pieza «T» de adorno a cada lado de la puerta
        for ox in (3, W - 12):
            if 8 <= v <= 15 and ox <= u < ox + 9:
                du, dv = u - ox, v - 8
                if (dv < 4 and du < 9) or (dv >= 4 and 3 <= du < 6):
                    return cell(du, dv, 3, 6 if ox == 3 else 3)
        return None

    def side(u, v, W, H):
        # piezas pintadas en el lado
        if 20 <= v < 32 and 4 <= u < 20:
            du, dv = u - 4, v - 20
            if (dv < 6 and du < 12) or (dv >= 6 and du >= 6 and du < 12):
                return cell(du, dv, 6, 5)
        if 48 <= v < 60 and 10 <= u < 22:
            du, dv = u - 10, v - 48
            if dv < 6 or du < 6:
                return cell(du, dv, 6, 1)
        return None

    def blocks_on_top(P, back):
        # una pieza «L» naranja acostada en el techo y un bloque azul encima
        cubes = [(0.2, 0.3, 100, 1), (0.36, 0.3, 100, 1), (0.52, 0.3, 100, 1), (0.52, 0.46, 100, 1), (0.36, 0.3, 106, 4)]
        if back:
            cubes = [(1 - x - 0.16, 1 - y - 0.16 + 0.02, z, k) for x, y, z, k in cubes]
        for x, y, z, k in sorted(cubes, key=lambda c: (c[0] + c[1], c[2])):
            P.box(x, y, z, 0.16, 0.16, 6, "#%02x%02x%02x" % BC[k])

    cabinet(P, back, "#3a5ac8", "#1a1e3a", {"screen": screen, "marquee": marquee, "lower": lower, "side": side, "extra": blocks_on_top, "buttons": ((224, 72, 72), (246, 201, 60), (90, 200, 74))})


def d_arcade_gatoman(P, back, on):
    """Arcade de Gatomán: gabinete naranja de gatito con orejas, huellitas y la
    pantalla del laberinto (siempre prendida)"""

    def screen(u, v, W, H):
        gx, gy = u % 6, v % 5
        if gx == 0 or (gy == 0 and (u // 6 + v // 5) % 2 == 0):
            return (210, 110, 230, 255)
        if gx == 3 and gy == 2:
            return (240, 170, 60, 255)
        if abs(u - W // 2) + abs(v - H // 2 - 1) <= 1:
            return (250, 150, 60, 255)
        return (26, 14, 44, 255)

    def marquee(u, v, W, H):
        if u in (0, W - 1) or v in (0, H - 1):
            return None
        cx = W // 2
        if v in (3, 4) and u in (cx - 3, cx + 2):
            return (40, 26, 30, 255)
        if v == 7 and cx - 2 <= u <= cx + 1:
            return (220, 80, 110, 255)
        if 2 <= v <= H - 3 and abs(u - cx) <= 6:
            return (250, 150, 60, 255)
        if (u % 6 in (1, 3) and v == 4) or (u % 6 == 2 and v in (6, 7)):
            return (240, 110, 150, 255)
        return (255, 240, 214, 255)

    def lower(u, v, W, H):
        c = _coin_door(u, v, W, H)
        if c:
            return c
        if (u % 10 in (1, 3) and v % 12 == 3) or (u % 10 == 2 and v % 12 in (5, 6)):
            return (255, 226, 190, 255)
        return None

    def side(u, v, W, H):
        # huellitas por el lado
        if (u % 9 in (2, 4) and v % 14 == 4) or (u % 9 == 3 and v % 14 in (6, 7)):
            return (250, 196, 150, 255)
        return None

    def ears(P, back):
        body = ramp("#f08a3c")
        pink = ramp("#f08aa8")
        for ex in (0.17, 0.61):
            for k, (dx, w) in enumerate(((0.0, 0.22), (0.04, 0.14), (0.07, 0.08))):
                P.box(ex + dx, 0.44 if not back else 0.3, 98 + k * 4, w, 0.08, 4, body)
            if not back:
                P.box(ex + 0.06, 0.52, 99, 0.1, 0.01, 5, pink)

    cabinet(P, back, "#f08a3c", "#3a2440", {"screen": screen, "marquee": marquee, "lower": lower, "side": side, "extra": ears, "buttons": ((240, 110, 150), (250, 210, 60), (90, 200, 240))})


def d_speaker(P, back, on):
    shadow(P, 0.5, 0.5, 0.3)
    wood = ramp("#3a3440")
    P.box(0.22, 0.28, 0, 0.56, 0.44, 52, wood)
    if not back:
        def paint(u, v, W, H):
            for (cy, r) in ((H * 0.3, 7), (H * 0.7, 10)):
                d = math.hypot(u - W / 2, v - cy)
                if d < r:
                    if d < 2:
                        return (120, 120, 134, 255)
                    if d > r - 1.5:
                        return (24, 22, 28, 255)
                    pulse = on and (int(d) % 3 == 0)
                    return (70, 66, 80, 255) if not pulse else (150, 120, 230, 255)
            if on and v in (2, 3) and 3 < u < W - 3:
                return (150, 120, 255, 255)
            return None

        P.face("l", 0.22, 0.72, 0, 0.56, 52, paint)


def d_fishbowl(P, back, on):
    shadow(P, 0.5, 0.5, 0.28)
    wood = ramp(WOOD)
    P.box(0.26, 0.26, 0, 0.48, 0.48, 18, wood)
    cx, cy = P.p(0.5, 0.5, 34)
    # agua y vidrio
    water = ramp("#4aa8e0", warm=(220, 250, 255))
    P.ball(cx, cy, 15, 14, water, spec=False)
    for X in range(int(cx - 15), int(cx + 16)):
        for Y in range(int(cy - 14), int(cy - 7)):
            if (X, Y) in P.px and ((X + 0.5 - cx) / 15) ** 2 + ((Y + 0.5 - cy) / 14) ** 2 <= 1:
                P.put(X, Y, (210, 236, 248, 150))
    P.ellipse(cx, cy - 8, 9, 3, (170, 220, 244, 255), (90, 140, 180, 255))
    # pez naranja y burbujas
    fx, fy = cx - 3 + (5 if back else 0), cy + 2
    P.ball(fx, fy, 4, 2.6, ramp("#f08a2a"), spec=False)
    P.put(fx + 4 if not back else fx - 4, fy, (240, 120, 40, 255))
    P.put(fx - 2 if not back else fx + 2, fy - 1, (20, 20, 30, 255))
    for (bx, by) in ((cx + 5, cy - 2), (cx + 6, cy - 5)):
        P.put(bx, by, (240, 250, 255, 255))
    # brillo del vidrio
    for k in range(5):
        P.put(cx - 10 + k * 0.4, cy - 4 + k, (255, 255, 255, 220))


def d_duck(P, back, on):
    shadow(P, 0.5, 0.5, 0.34)
    Y = ramp("#f6cf3a", warm=(255, 252, 210))
    cx, cy = P.p(0.5, 0.5, 18)
    flip = -1 if back else 1
    P.ball(cx, cy, 20, 14, Y)
    P.ball(cx - 9 * flip, cy - 18, 11, 10, Y)
    # cola
    P.ball(cx + 17 * flip, cy - 8, 5, 4, Y, spec=False)
    # pico y ojo
    if not back:
        P.ball(cx - 20, cy - 16, 6, 3.2, ramp("#f08a2a"), spec=False)
        P.put(cx - 12, cy - 21, (30, 24, 30, 255))
        P.put(cx - 12, cy - 22, (30, 24, 30, 255))
        P.put(cx - 13, cy - 22, (255, 255, 255, 255))
    # ala
    for k in range(8):
        P.put(cx + 2 * flip + k * flip, cy - 3 + abs(k - 4) // 2, Y[2])


def d_crate(P, back, on):
    shadow(P, 0.5, 0.5, 0.34)
    W_ = ramp("#b07a44")
    P.box(0.14, 0.14, 0, 0.72, 0.72, 32, W_)

    def planks(u, v, Wd, H):
        if u in (0, Wd - 1) or v in (0, H - 1):
            return None
        if u < 3 or u > Wd - 4 or v < 3 or v > H - 4:
            return W_[4] if (u < 3 or v < 3) else W_[2]
        if abs((u / Wd) - (v / H)) < 0.08:
            return W_[4]
        if v % 7 == 0:
            return W_[1]
        return None

    P.face("l", 0.14, 0.86, 0, 0.72, 32, planks)
    P.face("r", 0.86, 0.14, 0, 0.72, 32, planks)


def d_beanbag(P, back, on):
    shadow(P, 0.5, 0.5, 0.36)
    R = ramp("#e0703a")
    cx, cy = P.p(0.5, 0.5, 10)
    P.ball(cx, cy + 1, 22, 11, R)
    P.ball(cx + (5 if not back else -5), cy - 9, 15, 10, R)
    # hundido del asiento y costuras
    P.ball(cx - (4 if not back else -4), cy - 4, 9, 4, [R[0], R[1], R[1], R[2], R[2], R[3]], spec=False)
    for k in range(-14, 15, 7):
        P.put(cx + k, cy + 8 - abs(k) // 5, R[2])


def d_table_small(P, back, on):
    shadow(P, 0.5, 0.5, 0.34)
    W_ = ramp(WOOD)
    for (lx, ly) in ((0.22, 0.22), (0.7, 0.22), (0.22, 0.7), (0.7, 0.7)):
        P.box(lx, ly, 0, 0.08, 0.08, 20, ramp(WOOD_D))
    P.box(0.14, 0.14, 20, 0.72, 0.72, 4, W_)
    # mantelito y florero
    cx, cy = P.p(0.5, 0.5, 24)
    P.ellipse(cx, cy, 13, 6.5, (244, 236, 220, 255), (190, 180, 170, 255))
    P.cyl(0.5, 0.5, 24, 0.05, 8, ramp("#5a9ad8"), top=True)
    fx, fy = P.p(0.5, 0.5, 34)
    for (dx, dy, col) in ((-3, 0, "#e04a5a"), (2, -2, "#f6c445"), (0, -4, "#e86aa0")):
        P.ball(fx + dx, fy + dy, 2.4, 2.4, col, spec=False)


def d_table_long(P, back, on):
    shadow(P, 1.0, 0.5, 0.5)
    W_ = ramp(WOOD)
    for (lx, ly) in ((0.18, 0.2), (1.74, 0.2), (0.18, 0.72), (1.74, 0.72)):
        P.box(lx, ly, 0, 0.08, 0.08, 22, ramp(WOOD_D))
    P.box(0.08, 0.12, 22, 1.84, 0.76, 4, W_)
    # camino de mesa y frutero
    P.poly([P.p(0.3, 0.38, 26), P.p(1.7, 0.38, 26), P.p(1.7, 0.62, 26), P.p(0.3, 0.62, 26)], (196, 64, 58, 255))
    cx, cy = P.p(1.0, 0.5, 27)
    P.ellipse(cx, cy, 9, 4, (230, 230, 240, 255), (150, 150, 170, 255))
    for (dx, dy, col) in ((-3, -2, "#e0453a"), (2, -2, "#f6c445"), (0, -4, "#7ac25a")):
        P.ball(cx + dx, cy + dy, 2.6, 2.4, col, spec=False)


def d_chair_wood(P, back, on, only_back=False):
    W_ = ramp(WOOD)
    if not only_back:
        shadow(P, 0.5, 0.5, 0.3)
    by = 0.15 if not back else 0.77
    oy = 0.7 if not back else 0.17

    def backrest():
        y = by
        for k, x in enumerate((0.17, 0.75)):
            P.box(x, y, 0 if not only_back else 18, 0.08, 0.08, 46 if not only_back else 28, ramp(WOOD_D))
        P.box(0.17, y, 40, 0.66, 0.08, 6, W_)
        for x in (0.33, 0.45, 0.57):
            P.box(x, y + 0.01, 22, 0.06, 0.06, 18, ramp(WOOD_D))

    def seat():
        for (lx, ly) in ((0.17, oy), (0.75, oy)):
            P.box(lx, ly, 0, 0.08, 0.08, 14, ramp(WOOD_D))
        P.box(0.15, 0.15, 14, 0.7, 0.7, 4, W_)
        P.poly([P.p(0.25, 0.3, 18.2), P.p(0.75, 0.3, 18.2), P.p(0.75, 0.75, 18.2), P.p(0.25, 0.75, 18.2)], ramp("#c8543a")[3])

    if only_back:
        backrest()
    elif back:
        seat()
        backrest()
    else:
        backrest()
        seat()


def d_pc_desk(P, back, on):
    shadow(P, 1.0, 0.5, 0.5)
    W_ = ramp("#e8e2d8", cool=(60, 60, 110))
    leg = ramp("#3a3640")
    for (lx, ly) in ((0.12, 0.18), (1.8, 0.18), (0.12, 0.76), (1.8, 0.76)):
        P.box(lx, ly, 0, 0.07, 0.07, 26, leg)
    # torre de PC
    tower = ramp("#2e2a34")
    P.box(1.55, 0.2, 0, 0.26, 0.56, 22, tower)
    if not back:
        P.face("l", 1.55, 0.76, 0, 0.26, 22, lambda u, v, W, H: ((255, 90, 200, 255) if v % 6 < 3 else (90, 200, 255, 255)) if on and u == 2 and 2 < v < H - 2 else ((70, 66, 80, 255) if v % 4 == 0 and 3 < u < W - 2 else None))
    P.box(0.06, 0.14, 26, 1.88, 0.74, 3, W_)
    # monitor y teclado
    blk = ramp("#2e2a34")
    P.box(0.92, 0.26, 29, 0.16, 0.12, 3, blk)
    P.box(0.98, 0.3, 32, 0.04, 0.04, 6, blk)
    P.box(0.5, 0.26, 38, 1.0, 0.06, 26, blk)
    if not back:
        P.face("l", 0.5, 0.32, 38, 1.0, 26, _monitor(on))
        P.box(0.66, 0.5, 29, 0.62, 0.16, 1.5, ramp("#4a4652"))
        kx, ky = P.p(0.68, 0.64, 30.5)
        for k in range(0, 18, 3):
            P.put(kx + k, ky + k // 2 - 2, (140, 140, 160, 255) if not on else ((255, 120, 200, 255) if k % 2 else (120, 220, 255, 255)))
        P.box(1.42, 0.56, 29, 0.08, 0.08, 1.5, ramp("#4a4652"))
    else:
        P.face("l", 0.5, 0.32, 38, 1.0, 26, lambda u, v, W, H: blk[2] if v % 5 == 0 and 3 < u < W - 3 else None)


def _monitor(on):
    def paint(u, v, W, H):
        if u < 2 or u > W - 3 or v < 2 or v > H - 3:
            return None
        if not on:
            return (24, 26, 36, 255) if (u - v) % 30 > 3 else (70, 76, 96, 255)
        # ventana de chat del stream
        if v < 5:
            return (60, 60, 80, 255)
        if u > W * 0.68:
            return (34, 34, 48, 255) if v % 4 else (110, 230, 120, 255) if u < W * 0.8 else (34, 34, 48, 255)
        return _mx((60, 40, 140), (230, 90, 160), v / H)

    return paint


FURNI = {
    "plant": (1, 1, 62, d_plant, False, False),
    "lamp": (1, 1, 88, d_lamp, True, False),
    "trophy": (1, 1, 56, d_trophy, False, False),
    "chair_gamer": (1, 1, 72, d_chair_gamer, False, True),
    "chair_wood": (1, 1, 56, d_chair_wood, False, True),
    "tv": (1, 1, 60, d_tv, True, False),
    "fridge": (1, 1, 82, d_fridge, False, False),
    "arcade": (1, 1, 98, d_arcade, True, False),
    "arcade_gatoman": (1, 1, 106, d_arcade_gatoman, False, False),
    "arcade_bloquis": (1, 1, 110, d_arcade_bloquis, False, False),
    "speaker": (1, 1, 60, d_speaker, True, False),
    "fishbowl": (1, 1, 56, d_fishbowl, False, False),
    "duck": (1, 1, 52, d_duck, False, False),
    "crate": (1, 1, 40, d_crate, False, False),
    "beanbag": (1, 1, 40, d_beanbag, False, False),
    "table_small": (1, 1, 40, d_table_small, False, False),
    "table_long": (2, 1, 36, d_table_long, False, False),
    "pc_desk": (2, 1, 70, d_pc_desk, True, False),
}


def render(name, back, on, only_back=False):
    w, d, h, fn, toggle, seat = FURNI[name]
    P = PI(w, d, h)
    if seat:
        fn(P, back, on, only_back=only_back)
    else:
        fn(P, back, on)
    # sombras transparentes aparte para que el contorno no las rodee
    shade_px = {k: v for k, v in P.px.items() if v[3] < 255}
    P.px = {k: v for k, v in P.px.items() if v[3] == 255}
    P.outline(INK)
    for k, v in shade_px.items():
        P.px.setdefault(k, v)
    return P.image()


def build(save):
    for name, (w, d, h, fn, toggle, seat) in FURNI.items():
        for on in ((False, True) if toggle else (False,)):
            suf = "_on" if on else ""
            front = render(name, False, on)
            backv = render(name, True, on)
            save(front, f"{name}_0{suf}")
            save(front.transpose(Image.FLIP_LEFT_RIGHT), f"{name}_1{suf}")
            save(backv, f"{name}_2{suf}")
            save(backv.transpose(Image.FLIP_LEFT_RIGHT), f"{name}_3{suf}")
            if seat and not on:
                fr = render(name, True, False, only_back=True)
                save(fr, f"{name}_2_front")
                save(fr.transpose(Image.FLIP_LEFT_RIGHT), f"{name}_3_front")


# ═══════════════ variantes de color y muebles nuevos ═══════════════


def prism(P, pts, z, h, col, top_col=None):
    """Prisma con base poligonal (x, y en casillas): lados visibles con su tono y tapa"""
    R = col if isinstance(col, list) else ramp(col)
    n = len(pts)
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    sides = []
    for i in range(n):
        (ax, ay), (bx, by) = pts[i], pts[(i + 1) % n]
        nx, ny = (by - ay, -(bx - ax)) if area > 0 else (-(by - ay), bx - ax)
        if nx + ny > 0:
            sides.append(((ax + bx + ay + by) / 2, (ax, ay), (bx, by), nx, ny))
    for _, (ax, ay), (bx, by), nx, ny in sorted(sides):
        tone = R[3] if ny >= nx * 1.2 else R[2] if nx > ny * 1.2 else R[3]
        P.poly([P.p(ax, ay, z), P.p(bx, by, z), P.p(bx, by, z + h), P.p(ax, ay, z + h)], tone, R[0])
    P.poly([P.p(x, y, z + h) for x, y in pts], top_col or R[4], R[0])


def d_bed_px(frame, sheet, blanket, pillow, deco=None):
    def draw(P, back, on, only_back=False):
        F_, S_, B_, PL = ramp(frame), ramp(sheet, warm=(255, 252, 245)), ramp(blanket), ramp(pillow, warm=(255, 252, 245))

        hy = 0.02 if not back else 1.86

        def headboard():
            P.box(0.04, hy, 0, 0.92, 0.12, 44, F_)
            P.face("l", 0.04, hy + 0.12, 14, 0.92, 30, lambda u, v, W, H: (F_[1] if (u in (3, W - 4) or v in (3, H - 4)) and 2 < u < W - 3 and 2 < v < H - 3 else F_[4] if (deco == "cruz" and abs(u - W // 2) <= 1 and 6 < v < H - 6) or (deco == "cruz" and abs(v - 11) <= 1 and W // 2 - 5 < u < W // 2 + 5) else None))

        if only_back:
            headboard()
            return
        shadow(P, 0.5, 1.0, 0.5)
        if not back:
            headboard()
        P.box(0.04, 0.14, 0, 0.92, 1.82, 12, F_)
        P.box(0.08, 0.16, 12, 0.84, 1.76, 6, S_)
        # almohada
        cx, cy = P.p(0.5, 0.36 if not back else 1.64, 21)
        P.ball(cx, cy, 11, 5, PL, spec=False)
        P.put(cx - 4, cy - 2, PL[5])
        # cobija con dobladillo y patrón
        b0 = 0.66 if not back else 0.06
        P.box(0.06, b0, 14, 0.88, 1.28, 6, B_)
        P.box(0.06, 0.62 if not back else 1.28, 14, 0.88, 0.1, 7, ramp(sheet, warm=(255, 252, 245)))
        P.face("l", 0.06, b0 + 1.28, 14, 0.88, 6, lambda u, v, W, H: B_[4] if (u + v * 2) % 6 == 0 and 0 < v < H - 1 else None)
        P.face("r", 0.94, b0, 14, 1.28, 6, lambda u, v, W, H: B_[1] if (u - v * 2) % 6 == 0 and 0 < v < H - 1 else None)
        if back:
            headboard()

    return draw


def d_coffin(P, back, on, only_back=False):
    wood = ramp("#3a2630")
    satin = ramp("#8a3aa8", warm=(250, 220, 255))
    gold = ramp(GOLD)
    fy = (lambda y: y) if not back else (lambda y: 2 - y)
    out = [(x, fy(y)) for x, y in [(0.3, 0.06), (0.7, 0.06), (0.92, 0.52), (0.74, 1.94), (0.26, 1.94), (0.08, 0.52)]]
    inner = [(x, fy(y)) for x, y in [(0.34, 0.14), (0.66, 0.14), (0.83, 0.54), (0.68, 1.84), (0.32, 1.84), (0.17, 0.54)]]
    ly = 0.0 if not back else 1.92
    if only_back:
        # la cabecera del ataúd (la tapa recargada) va encima de quien se acuesta
        P.box(0.22, ly, 14, 0.56, 0.08, 34, wood)
        P.face("l", 0.22, ly + 0.08, 14, 0.56, 34, _coffin_lid(gold) if not back else (lambda u, v, W, H: None))
        return
    shadow(P, 0.5, 1.0, 0.52)
    if not back:
        P.box(0.22, ly, 14, 0.56, 0.08, 34, wood)
        P.face("l", 0.22, ly + 0.08, 14, 0.56, 34, _coffin_lid(gold) if not back else (lambda u, v, W, H: None))
    prism(P, out, 0, 14, wood)
    prism(P, inner, 14, 0.01, satin, top_col=satin[2])
    # tela acolchada (botones) y almohada de satín
    for k in range(6):
        x, y = P.p(0.5 + (0.12 if k % 2 else -0.12), fy(0.6 + k * 0.2), 14.2)
        P.put(x, y, satin[1])
        P.put(x + 1, y, satin[4])
    cx, cy = P.p(0.5, fy(0.32), 16)
    P.ball(cx, cy, 8, 3.6, satin, spec=False)
    # agarraderas doradas en el costado
    for y in (0.6, 1.0, 1.4):
        a, b = P.p(0.86 - (y - 0.6) * 0.1, y, 7), P.p(0.86 - (y - 0.6) * 0.1, y + 0.18, 7)
        P.line(a, b, gold[4])
        P.line((a[0], a[1] + 1), (b[0], b[1] + 1), gold[1])
    if back:
        P.box(0.22, ly, 14, 0.56, 0.08, 34, wood)
        P.face("l", 0.22, ly + 0.08, 14, 0.56, 34, _coffin_lid(gold) if not back else (lambda u, v, W, H: None))


def _coffin_lid(gold):
    def paint(u, v, W, H):
        cx = W // 2
        if abs(u - cx) <= 1 and 5 < v < H - 5:
            return gold[4] if u <= cx else gold[2]
        if abs(v - 13) <= 1 and cx - 6 < u < cx + 6:
            return gold[4] if v <= 13 else gold[2]
        return None

    return paint


def d_gamer_c(main):
    def draw(P, back, on, only_back=False):
        global_red = ramp(main)
        blk = ramp("#36323e")
        if not only_back:
            shadow(P, 0.5, 0.5, 0.36)
            for a in range(5):
                ang = a / 5 * math.tau + 0.3
                x1, y1 = 0.5 + math.cos(ang) * 0.36, 0.5 + math.sin(ang) * 0.36
                P.line(P.p(0.5, 0.5, 3), P.p(x1, y1, 2), blk[2])
                P.line(P.p(0.5, 0.5, 4), P.p(x1, y1, 3), blk[3])
                wx, wy = P.p(x1, y1, 1)
                P.ball(wx, wy, 1.8, 1.6, blk, spec=False)
            P.cyl(0.5, 0.5, 3, 0.05, 11, ramp("#8a8e98"), top=False)
        if back:
            if not only_back:
                _gamer_seat(P, global_red, blk)
            _gamer_back(P, global_red, blk, back=True)
        else:
            _gamer_back(P, global_red, blk, back=False)
            if not only_back:
                _gamer_seat(P, global_red, blk)

    return draw


def d_beanbag_c(col):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.36)
        R = ramp(col)
        cx, cy = P.p(0.5, 0.5, 10)
        P.ball(cx, cy + 1, 22, 11, R)
        P.ball(cx + (5 if not back else -5), cy - 9, 15, 10, R)
        P.ball(cx - (4 if not back else -4), cy - 4, 9, 4, [R[0], R[1], R[1], R[2], R[2], R[3]], spec=False)
        for k in range(-14, 15, 7):
            P.put(cx + k, cy + 8 - abs(k) // 5, R[2])

    return draw


def d_lamp_c(shade_col, glow):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.22)
        met = ramp("#4a4450")
        P.cyl(0.5, 0.5, 0, 0.17, 3, met)
        P.cyl(0.5, 0.5, 3, 0.035, 54, met, top=False)
        sh = ramp(glow if on else shade_col, warm=(255, 252, 235))
        P.cyl(0.5, 0.5, 50, 0.27, 22, sh, taper=0.62, top=True, bands=((0.0, sh[1]), (1.0, sh[1])))
        cx, cy = P.p(0.5, 0.5, 50)
        for k in (-10, -5, 0, 5, 10):
            for v in range(3, 19):
                x = cx + k * (1 - v / 40)
                yy = cy - v + 6
                if (round(x), round(yy)) in P.px:
                    P.put(x, yy, sh[2] if k > 0 else sh[3])
        tx, ty = P.p(0.5, 0.5, 72)
        P.ellipse(tx, ty, 0.27 * 0.62 * HW * 1.414, 0.27 * 0.62 * HH * 1.414, sh[1] if not on else (255, 250, 230, 255), sh[0])

    return draw


# letras de 3×5 para letreros
FONT3 = {
    "E": ["111", "100", "111", "100", "111"], "N": ["101", "111", "111", "111", "101"], "V": ["101", "101", "101", "101", "010"],
    "I": ["111", "010", "010", "010", "111"], "O": ["111", "101", "101", "101", "111"], " ": ["000"] * 5,
}


def d_neon(P, back, on):
    shadow(P, 0.5, 0.5, 0.3)
    blk = ramp("#2e2a34")
    P.box(0.2, 0.42, 0, 0.6, 0.14, 4, blk)
    P.box(0.46, 0.46, 4, 0.08, 0.06, 14, blk)
    P.box(0.08, 0.44, 18, 0.84, 0.08, 30, blk)
    if back:
        return
    txt = "VIVO"
    col = (255, 70, 110, 255) if on else (120, 50, 70, 255)
    hot = (255, 210, 225, 255)

    def paint(u, v, W, H):
        if u < 2 or u > W - 3 or v < 2 or v > H - 3:
            return None
        # marco de neón
        if u in (3, W - 4) or v in (3, H - 4):
            return (90, 200, 255, 255) if on else (50, 80, 100, 255)
        x0 = (W - len(txt) * 4) // 2
        yv = v - (H // 2 - 3)
        k = (u - x0) // 4
        if 0 <= k < len(txt) and 0 <= yv < 5:
            g = FONT3[txt[k]]
            cu = (u - x0) % 4
            if cu < 3 and g[yv][cu] == "1":
                return hot if on and cu == 1 else col
        return None

    P.face("l", 0.08, 0.52, 18, 0.84, 30, paint)


def d_ring_light(P, back, on):
    shadow(P, 0.5, 0.5, 0.28)
    blk = ramp("#3a3640")
    for ang in (0.6, 2.6, 4.6):
        x1, y1 = 0.5 + math.cos(ang) * 0.3, 0.5 + math.sin(ang) * 0.3
        P.line(P.p(0.5, 0.5, 26), P.p(x1, y1, 0), blk[3])
        P.line(P.p(0.5, 0.5, 27), P.p(x1 + 0.01, y1, 0), blk[1])
    P.cyl(0.5, 0.5, 24, 0.03, 34, blk, top=False)
    cx, cy = P.p(0.5, 0.5, 72)
    ring = (255, 255, 245, 255) if on else (200, 204, 214, 255)
    edge = (230, 236, 246, 255) if on else (130, 136, 150, 255)
    for a in range(0, 360, 2):
        r = math.radians(a)
        for rr, c in ((14, edge), (13, ring), (12, ring), (11, edge)):
            P.put(cx + math.cos(r) * rr * 0.75, cy + math.sin(r) * rr, c)
    # celular en el centro
    P.box(0.47, 0.49, 64, 0.06, 0.02, 14, ramp("#2e2a34"))


def d_mic(P, back, on):
    shadow(P, 0.5, 0.5, 0.22)
    blk = ramp("#3a3640")
    P.cyl(0.5, 0.5, 0, 0.17, 3, blk)
    P.cyl(0.5, 0.5, 3, 0.025, 44, blk, top=False)
    a, b = P.p(0.5, 0.5, 47), P.p(0.3 if not back else 0.7, 0.78, 54)
    P.line(a, b, blk[3])
    P.line((a[0], a[1] + 1), (b[0], b[1] + 1), blk[1])
    # micrófono con rejilla y filtro antipop
    P.ball(b[0], b[1] - 2, 4, 5, ramp("#9aa0ac"), spec=True)
    for k in range(-3, 4, 2):
        P.put(b[0] + k, b[1] - 2, (70, 74, 84, 255))
    if not back:
        fx, fy = b[0] - 7, b[1] - 3
        for Y in range(-5, 6):
            for X in range(-4, 5):
                if (X / 4.5) ** 2 + (Y / 5.5) ** 2 <= 1:
                    P.put(fx + X, fy + Y, (40, 40, 50, 150) if (X + Y) % 2 else (70, 70, 84, 170))


def d_guitar(P, back, on):
    shadow(P, 0.5, 0.5, 0.26)
    blk = ramp("#3a3640")
    P.line(P.p(0.35, 0.55, 0), P.p(0.5, 0.45, 18), blk[2])
    P.line(P.p(0.65, 0.55, 0), P.p(0.5, 0.45, 18), blk[2])
    body = ramp("#c8402e")
    cx, cy = P.p(0.5, 0.5, 18)
    flip = -1 if back else 1
    P.ball(cx, cy, 11, 9, body)
    P.ball(cx + 2 * flip, cy - 12, 8, 7, body)
    if not back:
        P.ball(cx + 1, cy - 4, 3, 3, ramp("#2a1e1e"), spec=False)
        P.put(cx - 3, cy + 3, (240, 230, 210, 255))
    # mástil y clavijero
    wood = ramp("#7a4a2a")
    for k in range(26):
        P.put(cx + 2 * flip + (k // 9) * flip, cy - 14 - k, wood[3])
        P.put(cx + 3 * flip + (k // 9) * flip, cy - 14 - k, wood[2])
    hx, hy = cx + 5 * flip, cy - 42
    P.ball(hx, hy, 3, 4, wood, spec=False)
    if not back:
        for k in range(6):
            P.put(cx - 1 + k % 3, cy + 1 - k * 6, (230, 230, 236, 255))


def d_candelabra(P, back, on):
    shadow(P, 0.5, 0.5, 0.2)
    G = ramp(GOLD)
    P.cyl(0.5, 0.5, 0, 0.14, 4, G)
    P.cyl(0.5, 0.5, 4, 0.03, 18, G, top=False)
    cx, cy = P.p(0.5, 0.5, 22)
    for dx in (-10, 0, 10):
        P.line((cx, cy), (cx + dx, cy - 4 - (0 if dx else 4)), G[3])
    for dx in (-10, 0, 10):
        x, y = cx + dx, cy - 4 - (0 if dx else 4)
        for k in range(10):
            P.put(x, y - k, (246, 240, 228, 255))
            P.put(x + 1, y - k, (214, 204, 188, 255))
        if on:
            for (fx, fy, c) in ((0, -11, (255, 200, 80)), (1, -11, (255, 160, 60)), (0, -12, (255, 240, 170)), (1, -12, (255, 200, 80)), (0, -13, (255, 250, 220)), (0, -14, (255, 220, 120))):
                P.put(x + fx, y + fy, c + (255,))
        else:
            P.put(x, y - 11, (50, 40, 40, 255))


def d_skull(P, back, on):
    shadow(P, 0.5, 0.5, 0.24)
    P.box(0.3, 0.3, 0, 0.4, 0.4, 12, ramp("#4a3a5a"))
    B = ramp("#ece4cc", warm=(255, 252, 240))
    cx, cy = P.p(0.5, 0.5, 24)
    P.ball(cx, cy - 2, 10, 9, B)
    P.ball(cx, cy + 6, 6, 4, B, spec=False)
    if not back:
        for ex in (-4, 3):
            P.ball(cx + ex, cy, 2.6, 2.6, [B[0], (30, 20, 30, 255), (30, 20, 30, 255), (40, 28, 40, 255), (40, 28, 40, 255), (40, 28, 40, 255)], spec=False)
        P.put(cx, cy + 3, (40, 28, 40, 255))
        for k in range(-3, 4, 2):
            P.put(cx + k, cy + 7, (40, 28, 40, 255))


def d_pumpkin(P, back, on):
    shadow(P, 0.5, 0.5, 0.3)
    O = ramp("#e8833a")
    cx, cy = P.p(0.5, 0.5, 13)
    for ox in (-9, 9, -5, 5, 0):
        P.ball(cx + ox, cy, 7, 12, O, spec=ox == 0)
    P.line((cx, cy - 12), (cx + 2, cy - 17), ramp("#5a3a22")[3])
    if back:
        return
    glow = (255, 220, 90, 255) if on else (70, 34, 22, 255)
    inner = (255, 250, 200, 255) if on else (44, 22, 16, 255)
    # ojos triangulares
    for ex in (-7, 4):
        for (x, y) in ((0, 0), (1, 0), (2, 0), (0, -1), (1, -1), (2, -1), (1, -2)):
            P.put(cx + ex + x, cy - 3 + y, glow if y > -2 else inner)
    # boca con dientes
    for x in range(-8, 9):
        top = 3 if abs(x) < 7 else 2
        for y in range(top, 7 - abs(x) // 4):
            if not (y == top and x % 4 == 0):
                P.put(cx + x, cy + y, inner if (abs(x) < 5 and y > top) else glow)


def d_jukebox(P, back, on):
    shadow(P, 0.5, 0.5, 0.36)
    body = ramp("#8a2a3a")
    P.box(0.14, 0.24, 0, 0.72, 0.52, 46, body)
    cx, cy = P.p(0.5, 0.76, 46)
    # arco de arriba
    for k in range(0, 23):
        r = 23 - k
        w = math.sqrt(max(0, 23 * 23 - (k * 1.0) ** 2))
    P.cyl(0.5, 0.5, 44, 0.36, 12, body, taper=0.7)
    if back:
        return

    def paint(u, v, W, H):
        if u < 2 or u > W - 3 or v < 1 or v > H - 2:
            return None
        # tubos de luz a los lados
        if u in (3, 4, W - 5, W - 4):
            if on:
                return [(255, 90, 120), (255, 200, 80), (90, 220, 255), (160, 120, 255)][(v // 3 + int(u > W / 2)) % 4] + (255,)
            return (120, 70, 80, 255)
        # ventana con discos
        if 7 < u < W - 8 and 4 < v < 18:
            if (u - 7) % 4 == 0:
                return (40, 30, 40, 255)
            return (240, 220, 160, 255) if on else (120, 100, 80, 255)
        # bocina con rejilla
        if 7 < u < W - 8 and 24 < v < 40:
            return (60, 40, 46, 255) if (u + v) % 3 else (170, 140, 120, 255)
        return None

    P.face("l", 0.14, 0.76, 0, 0.72, 46, paint)


def d_vending(P, back, on):
    shadow(P, 0.5, 0.5, 0.36)
    body = ramp("#d83a3a")
    P.box(0.12, 0.2, 0, 0.76, 0.62, 80, body)
    if back:
        return

    def paint(u, v, W, H):
        if u < 2 or u > W - 3 or v < 2 or v > H - 3:
            return None
        if v < 9:
            return (255, 250, 230, 255) if on and 4 < u < W - 10 and v in (4, 5) else None
        # vidrio con latas
        if 3 < u < W - 9 and 10 < v < H - 20:
            row = (v - 10) // 9
            if (v - 10) % 9 == 8:
                return (120, 130, 150, 255)
            cols = [(240, 60, 60), (60, 160, 230), (250, 200, 50), (90, 200, 110)]
            if (u - 4) % 4 < 3 and (v - 10) % 9 > 2:
                c = cols[(row + (u - 4) // 4) % 4]
                return c + (255,) if (u - 4) % 4 else _mx(c, (255, 255, 255), 0.4)
            return (190, 220, 240, 255) if on else (90, 100, 120, 255)
        # botones y ranura
        if u >= W - 8 and 12 < v < 40:
            return (40, 40, 50, 255) if v % 5 == 0 else (230, 230, 236, 255)
        if 6 < u < W - 12 and H - 15 < v < H - 7:
            return (30, 30, 40, 255)
        return None

    P.face("l", 0.12, 0.82, 0, 0.76, 80, paint)


def d_clock(P, back, on):
    shadow(P, 0.5, 0.5, 0.28)
    W_ = ramp("#6e3e22")
    P.box(0.26, 0.34, 0, 0.48, 0.3, 84, W_)
    P.box(0.22, 0.3, 84, 0.56, 0.38, 6, W_)
    if back:
        return

    def paint(u, v, W, H):
        cx = W // 2
        # carátula
        d = math.hypot(u - cx, v - 12)
        if d < 8:
            if d > 6.8:
                return _c(GOLD) + (255,)
            if (u == cx and 7 <= v <= 12) or (v == 12 and cx <= u <= cx + 4):
                return (40, 30, 30, 255)
            return (246, 238, 220, 255)
        # ventana del péndulo
        if 4 < u < W - 5 and 26 < v < H - 10:
            px_ = cx + int(round(math.sin(v * 0.0) * 0))
            if abs(u - cx) <= 0 and v < H - 18:
                return _c(GOLD) + (255,)
            if math.hypot(u - cx, v - (H - 18)) < 4:
                return ramp(GOLD)[4]
            return (40, 26, 22, 255)
        return None

    P.face("l", 0.26, 0.64, 0, 0.48, 84, paint)


def d_mirror(P, back, on):
    shadow(P, 0.5, 0.5, 0.26)
    W_ = ramp("#a0663a")
    P.box(0.24, 0.42, 0, 0.52, 0.14, 4, W_)
    P.box(0.22, 0.44, 4, 0.56, 0.08, 66, W_)
    if back:
        return

    def paint(u, v, W, H):
        if u < 3 or u > W - 4 or v < 3 or v > H - 4:
            return None
        t = (u - v * 0.4) % 30
        if t < 3 or 6 < t < 7:
            return (236, 246, 255, 255)
        return _mx((150, 190, 220), (200, 225, 245), v / H)

    P.face("l", 0.22, 0.52, 4, 0.56, 66, paint)


def d_globe(P, back, on):
    shadow(P, 0.5, 0.5, 0.24)
    W_ = ramp("#7a4a2a")
    P.cyl(0.5, 0.5, 0, 0.16, 4, W_)
    P.cyl(0.5, 0.5, 4, 0.03, 12, W_, top=False)
    cx, cy = P.p(0.5, 0.5, 30)
    sea = ramp("#3a7ad0", warm=(200, 240, 255))
    P.ball(cx, cy, 13, 13, sea)
    land = ramp("#5ab04a")
    for (x, y, r) in ((-5, -5, 4), (-3, -1, 3), (4, 2, 4), (5, -6, 2.5), (1, 7, 3)):
        lx, ly = cx + (x if not back else -x), cy + y
        for Y in range(int(ly - r), int(ly + r) + 1):
            for X in range(int(lx - r), int(lx + r) + 1):
                if (X - lx) ** 2 + (Y - ly) ** 2 <= r * r and (X - cx) ** 2 + (Y - cy) ** 2 < 12 * 12:
                    P.put(X, Y, land[3] if X < cx else land[2])
    # meridiano de latón
    G = ramp(GOLD)
    for a in range(0, 360, 3):
        r = math.radians(a)
        P.put(cx + math.cos(r) * 15 * 0.35, cy + math.sin(r) * 15, G[3])


def d_bonsai(P, back, on):
    shadow(P, 0.5, 0.5, 0.26)
    pot = ramp("#3a5a8a")
    P.box(0.26, 0.32, 0, 0.48, 0.36, 9, pot)
    tx, ty = P.p(0.5, 0.5, 9)
    trunk = ramp("#6a4630")
    flip = -1 if back else 1
    pts = [(tx, ty), (tx + 3 * flip, ty - 6), (tx - 2 * flip, ty - 12), (tx + 4 * flip, ty - 18)]
    for (a, b) in zip(pts, pts[1:]):
        P.line(a, b, trunk[3])
        P.line((a[0] + 1, a[1]), (b[0] + 1, b[1]), trunk[2])
    G = ramp("#4f9a44")
    for (x, y, r) in ((-8, -16, 6), (6, -20, 7), (-1, -26, 6)):
        P.ball(tx + x * flip, ty + y, r, r * 0.7, G, spec=False)
        P.put(tx + x * flip - 2, ty + y - 2, G[5])


def d_cactus_pot(P, back, on):
    shadow(P, 0.5, 0.5, 0.24)
    pot = ramp("#e0a868")
    P.cyl(0.5, 0.5, 0, 0.16, 10, pot, taper=1.15, bands=((0.6, ramp("#3a8ac0")[3]), (0.7, ramp("#3a8ac0")[3])))
    tx, ty = P.p(0.5, 0.5, 10)
    C = ramp("#4f9f6a")
    P.ball(tx, ty - 12, 6, 13, C)
    flip = -1 if back else 1
    P.ball(tx - 8 * flip, ty - 14, 3.5, 6, C, spec=False)
    P.ball(tx + 8 * flip, ty - 18, 3.5, 5, C, spec=False)
    for (x, y) in ((-2, -18), (2, -12), (-1, -6), (1, -22)):
        P.put(tx + x, ty + y, (246, 242, 232, 255))
    P.ball(tx, ty - 25, 2.4, 2, ramp("#f06aa0"), spec=False)


NEW = {
    # id: (w, d, alto, dibujo, se prende, asiento)
    "bed_black": (1, 2, 48, d_bed_px("#2e2a34", "#5a5666", "#26222c", "#7a4ab0", deco="cruz"), False, True),
    "bed_pink": (1, 2, 48, d_bed_px("#f0d8e0", "#fbf3f6", "#e870a8", "#ffffff"), False, True),
    "bed_coffin": (1, 2, 52, d_coffin, False, True),
    "chair_gamer_blue": (1, 1, 72, d_gamer_c("#3a7bd5"), False, True),
    "chair_gamer_pink": (1, 1, 72, d_gamer_c("#e86aa8"), False, True),
    "chair_gamer_green": (1, 1, 72, d_gamer_c("#3fb86a"), False, True),
    "beanbag_blue": (1, 1, 40, d_beanbag_c("#4a8ae0"), False, False),
    "beanbag_pink": (1, 1, 40, d_beanbag_c("#f08ab8"), False, False),
    "beanbag_purple": (1, 1, 40, d_beanbag_c("#8a5ad0"), False, False),
    "lamp_pink": (1, 1, 88, d_lamp_c("#f0a8c8", "#ffd8e8"), True, False),
    "lamp_mint": (1, 1, 88, d_lamp_c("#9ad8c0", "#d8fff0"), True, False),
    "neon_live": (1, 1, 56, d_neon, True, False),
    "ring_light": (1, 1, 92, d_ring_light, True, False),
    "mic_stand": (1, 1, 70, d_mic, False, False),
    "guitar": (1, 1, 72, d_guitar, False, False),
    "candelabra": (1, 1, 52, d_candelabra, True, False),
    "skull": (1, 1, 44, d_skull, False, False),
    "pumpkin_lantern": (1, 1, 40, d_pumpkin, True, False),
    "jukebox": (1, 1, 72, d_jukebox, True, False),
    "vending": (1, 1, 92, d_vending, True, False),
    "grandfather_clock": (1, 1, 100, d_clock, False, False),
    "mirror": (1, 1, 80, d_mirror, False, False),
    "globe": (1, 1, 56, d_globe, False, False),
    "bonsai": (1, 1, 48, d_bonsai, False, False),
    "cactus_pot": (1, 1, 48, d_cactus_pot, False, False),
}
FURNI.update(NEW)


# ═══════════════ set gatito (3 combinaciones de color) ═══════════════

CAT_PAL = {
    "": dict(body="#4a4458", acc="#8a56c8", acc2="#563088", glow="#b8b0ff", nose="#f08ab4", wood="#423a50", fur_hi="#6a6280"),
    "_pink": dict(body="#efe6e0", acc="#f08ab8", acc2="#c85a90", glow="#ffd0ea", nose="#e86a8a", wood="#e2d2cc", fur_hi="#ffffff"),
    "_blue": dict(body="#8a8e9e", acc="#4aa0d8", acc2="#2a6a9a", glow="#b0f0ff", nose="#f0a0b0", wood="#4a4e5e", fur_hi="#b8bcc8"),
}


def top_paint(P, x0, y0, w, d, z, fn):
    """Pinta un dibujo plano sobre el piso (o una tapa): fn(fx, fy) con fx, fy de 0 a 1"""
    a = P.p(x0, y0, z)
    pts = [P.p(x0, y0, z), P.p(x0 + w, y0, z), P.p(x0 + w, y0 + d, z), P.p(x0, y0 + d, z)]
    xs = [q[0] for q in pts]
    ys = [q[1] for q in pts]
    for Y in range(int(min(ys)), int(max(ys)) + 1):
        for X in range(int(min(xs)), int(max(xs)) + 1):
            # de pantalla a casillas
            u = (X + 0.5 - P.d * HW) / HW
            v = (Y + 0.5 - (P.H - P.base) + z) / HH
            x = (u + v) / 2
            y = (v - u) / 2
            fx, fy = (x - x0) / w, (y - y0) / d
            if 0 <= fx < 1 and 0 <= fy < 1:
                c = fn(fx, fy)
                if c is not None:
                    P.put(X, Y, c)


def cat_head(P, cx, cy, r, R, face=True, nose="#e87aa8", eye_open=False, ears_acc=None):
    """Cabeza de gato: bola con dos orejas en punta (y cara si se ve de frente)"""
    for side in (-1, 1):
        ex = cx + side * r * 0.62
        tip = (ex + side * r * 0.18, cy - r * 1.25)
        base = [(ex - r * 0.42, cy - r * 0.45), (ex + r * 0.42, cy - r * 0.45)]
        P.poly([base[0], tip, base[1]], R[3] if side < 0 else R[2], R[0])
        if ears_acc:
            inner = [(ex - r * 0.2, cy - r * 0.55), (tip[0] - side * r * 0.04, cy - r * 1.02), (ex + r * 0.2, cy - r * 0.55)]
            P.poly(inner, _c(ears_acc) + (255,))
    P.ball(cx, cy, r, r * 0.86, R, spec=False)
    if face:
        ink = (30, 22, 32, 255)
        for side in (-1, 1):
            x = cx + side * r * 0.38
            y = cy - r * 0.05
            if eye_open:
                P.put(x, y, ink)
                P.put(x, y - 1, ink)
            else:
                # ojitos cerrados (curvos)
                P.put(x - 1, y, ink)
                P.put(x, y + 1, ink)
                P.put(x + 1, y, ink)
        n = _c(nose) + (255,)
        P.put(cx, cy + r * 0.22, n)
        P.put(cx - 1, cy + r * 0.22, n)
        P.put(cx - 1, cy + r * 0.22 + 1, n)
        # bigotes
        for side in (-1, 1):
            for k in range(3):
                P.put(cx + side * (r * 0.62 + k), cy + r * 0.3 + (k % 2), R[1] if R[3][0] > 120 else R[4])


def paw(P, x, y, R, nose):
    P.ball(x, y, 6, 4.4, R, spec=False)
    pk = _c(nose) + (255,)
    for (dx, dy) in ((-3, -1), (0, -2), (3, -1)):
        P.put(x + dx, y + dy, pk)
    P.put(x, y + 1, pk)
    P.put(x - 1, y + 1, pk)


def d_cat_bed(pal):
    def draw(P, back, on, only_back=False):
        B, A, A2 = ramp(pal["body"]), ramp(pal["acc"]), ramp(pal["acc2"])

        def head():
            P.box(0.06, 0.02, 0, 0.88, 0.14, 30, B)
            hx, hy = P.p(0.5, 0.1, 44)
            cat_head(P, hx, hy, 17, B, face=not back, nose=pal["nose"], ears_acc=pal["acc"])

        if only_back:
            head()
            return
        shadow(P, 0.5, 1.0, 0.5)
        if not back:
            head()
        P.box(0.06, 0.14, 0, 0.88, 1.82, 12, B)
        P.box(0.1, 0.16, 12, 0.8, 1.76, 6, A)
        # almohada y cobija de cuadros
        px_, py_ = P.p(0.5, 0.36, 21)
        P.ball(px_, py_, 11, 5, A, spec=False)
        P.box(0.08, 0.7, 14, 0.84, 1.22, 6, A2)
        top_paint(P, 0.08, 0.7, 0.84, 1.22, 20, lambda fx, fy: A2[2] if (int(fx * 6) + int(fy * 8)) % 2 else A2[3])
        P.face("l", 0.08, 1.92, 14, 0.84, 6, lambda u, v, W, H: A2[2] if (u // 4 + v // 3) % 2 else None)
        # patitas al pie de la cama
        for x in (0.14, 0.86):
            wx, wy = P.p(x, 1.86, 13)
            paw(P, wx, wy, B, pal["nose"])
        if back:
            head()

    return draw


def d_cat_chair(pal):
    def draw(P, back, on, only_back=False):
        B, A = ramp(pal["body"]), ramp(pal["acc"])

        def backrest():
            P.box(0.14, 0.12, 14, 0.72, 0.14, 26, B)
            hx, hy = P.p(0.5, 0.18, 44)
            cat_head(P, hx, hy, 13, B, face=False, ears_acc=pal["acc"])

        if only_back:
            backrest()
            return
        shadow(P, 0.5, 0.5, 0.34)
        if not back:
            backrest()
        P.box(0.12, 0.14, 0, 0.76, 0.74, 14, B)
        P.box(0.16, 0.2, 14, 0.68, 0.64, 5, A)
        cx, cy = P.p(0.5, 0.52, 19)
        P.put(cx, cy, A[1])
        for x in (0.1, 0.8):
            P.box(x, 0.3, 14, 0.12, 0.56, 9, B)
            wx, wy = P.p(x + 0.06, 0.86, 23)
            paw(P, wx, wy, B, pal["nose"])
        if back:
            backrest()

    return draw


def d_cat_nightstand(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.3)
        B, A = ramp(pal["wood"]), ramp(pal["acc"])
        P.box(0.2, 0.24, 0, 0.6, 0.52, 26, B)
        if not back:
            def paint(u, v, W, H):
                if u in (0, W - 1) or v in (0, H - 1):
                    return None
                if v == H // 2:
                    return B[0]
                cx, cy = W // 2, H // 4
                # carita de gato en el cajón de arriba
                if (abs(u - cx) <= 4 and abs(v - cy) <= 2) or (u in (cx - 4, cx + 4) and v == cy - 3):
                    return A[3]
                if abs(u - cx) <= 1 and abs(v - (H * 3 // 4)) <= 0:
                    return A[4]
                return None

            P.face("l", 0.2, 0.76, 0, 0.6, 26, paint)
        # velita encima
        P.cyl(0.38, 0.4, 26, 0.05, 8, ramp(pal["acc2"]))
        x, y = P.p(0.38, 0.4, 35)
        P.put(x, y, (255, 214, 110, 255))
        P.put(x, y - 1, (255, 246, 200, 255))

    return draw


def d_cat_shelf(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.36)
        B, A, A2 = ramp(pal["wood"]), ramp(pal["acc"]), ramp(pal["acc2"])
        P.box(0.08, 0.14, 0, 0.84, 0.36, 76, B)
        # orejas de gato arriba
        for side in (-1, 1):
            bx, by = P.p(0.5 + side * 0.28, 0.32, 76)
            P.poly([(bx - 7, by + 2), (bx + side * 3, by - 12), (bx + 7, by + 2)], B[3] if side < 0 else B[2], B[0])
            P.poly([(bx - 3, by), (bx + side * 2, by - 7), (bx + 3, by)], A[3])
        if back:
            return
        gl = ramp(pal["glow"], warm=(255, 255, 255))

        def paint(u, v, W, H):
            if u in (0, W - 1) or v in (0, H - 1):
                return None
            if u < 3 or u > W - 4:
                return None
            # dos puertas abajo
            if v > H * 0.7:
                if u == W // 2:
                    return B[0]
                if v == int(H * 0.82) and u in (W // 2 - 3, W // 2 + 2):
                    return A[4]
                return None
            # estantes
            for sv in (int(H * 0.27), int(H * 0.48), int(H * 0.69)):
                if v == sv:
                    return B[4]
                if v == sv + 1:
                    return B[1]
            row = 0 if v < H * 0.27 else 1 if v < H * 0.48 else 2
            top = (4, int(H * 0.27) + 3, int(H * 0.48) + 3)[row]
            bot = (int(H * 0.27) - 1, int(H * 0.48) - 1, int(H * 0.69) - 1)[row]
            # fondo oscuro
            c = (30, 22, 36, 255)
            if row == 0:
                # frascos de poción
                for k, x0 in enumerate((5, 11, 17)):
                    if x0 <= u <= x0 + 3 and bot - 6 <= v <= bot:
                        return (A if k % 2 else A2)[3 if u < x0 + 2 else 2] if v > bot - 5 else gl[4]
            if row == 1:
                # libros
                if bot - 7 <= v <= bot and 4 <= u <= W - 8:
                    k = (u - 4) // 2
                    return (A[3], A2[3], B[4], A[2])[k % 4] if (u - 4) % 2 == 0 or True else c
            if row == 2:
                # bola de cristal
                d = math.hypot(u - W * 0.62, v - (bot - 3))
                if d < 3.6:
                    return gl[4] if d < 1.5 else gl[3]
                if 5 <= u <= 7 and bot - 6 <= v <= bot:
                    return (40, 34, 46, 255)
            return c

        P.face("l", 0.08, 0.5, 0, 0.84, 76, paint)

    return draw


def d_cat_lamp(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.22)
        P.cyl(0.5, 0.5, 0, 0.16, 4, ramp(pal["body"]))
        P.cyl(0.5, 0.5, 4, 0.09, 26, ramp(pal["body"]), taper=0.7, top=True)
        G = ramp(pal["glow"] if on else pal["acc"], warm=(255, 255, 255))
        cx, cy = P.p(0.5, 0.5, 40)
        for side in (-1, 1):
            P.poly([(cx + side * 4, cy - 6), (cx + side * 8, cy - 14), (cx + side * 10, cy - 4)], G[3] if side < 0 else G[2], G[0])
        P.ball(cx, cy, 10, 9.5, G)
        if on:
            P.put(cx - 3, cy - 3, (255, 255, 255, 255))
            P.put(cx + 3, cy - 5, (255, 255, 255, 255))
        # carita
        ink = (40, 30, 50, 255)
        for side in (-1, 1):
            P.put(cx + side * 3 - 1, cy + 1, ink)
            P.put(cx + side * 3, cy + 2, ink)
            P.put(cx + side * 3 + 1, cy + 1, ink)

    return draw


def d_cat_candles(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.26)
        for (x, y, h, col) in ((0.36, 0.38, 18, pal["body"]), (0.62, 0.42, 24, pal["acc2"]), (0.48, 0.64, 12, pal["body"]), (0.68, 0.66, 9, pal["acc"])):
            P.cyl(x, y, 0, 0.07, h, ramp(col))
            fx, fy = P.p(x, y, h + 1)
            P.put(fx, fy, (60, 50, 50, 255))
            if on:
                for (dx, dy, c) in ((0, -1, (255, 190, 80)), (0, -2, (255, 230, 140)), (0, -3, (255, 250, 220)), (1, -1, (255, 160, 60))):
                    P.put(fx + dx, fy + dy, c + (255,))

    return draw


def d_cat_rug(pal):
    def draw(P, back, on):
        A, A2, B = ramp(pal["acc"]), ramp(pal["acc2"]), ramp(pal["body"])

        def fn(fx, fy):
            if back:
                fx, fy = 1 - fx, 1 - fy
            # orilla con olanes
            e = min(fx, fy, 1 - fx, 1 - fy)
            if e < 0.045:
                k = (fx + fy) * 30
                return B[2] if (int(k) % 2) else B[1]
            if e < 0.06:
                return A2[1]
            # cara de gato grande al centro
            X, Y = (fx - 0.5) * 2, (fy - 0.52) * 2
            head = (X / 0.55) ** 2 + (Y / 0.48) ** 2 < 1
            ear = any(Y < -0.25 and Y > -0.82 and abs(X - sx * 0.36) < (Y + 0.82) * 0.42 for sx in (-1, 1))
            if head or ear:
                eye = any(abs(X - sx * 0.22) < 0.07 and abs(Y + 0.02) < 0.05 for sx in (-1, 1))
                if eye:
                    return A[4]
                if abs(X) < 0.06 and 0.12 < Y < 0.2:
                    return _c(pal["nose"]) + (255,)
                return B[3] if X - Y < 0.2 else B[2]
            return A2[3] if (int(fx * 10) + int(fy * 10)) % 2 else A2[2]

        top_paint(P, 0.02, 0.02, P.w - 0.04, P.d - 0.04, 0, fn)

    return draw


def d_cat_cushion(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.3)
        A = ramp(pal["acc"])
        cx, cy = P.p(0.5, 0.5, 6)
        P.ball(cx, cy, 16, 8, A, spec=False)
        P.ball(cx, cy - 2, 13, 6, A, spec=True)
        P.put(cx, cy - 2, A[1])
        P.put(cx - 1, cy - 2, A[1])
        for side in (-1, 1):
            P.put(cx + side * 17, cy + 1, A[2])
            P.put(cx + side * 18, cy + 2, A[1])

    return draw


def d_cat_table(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.4)
        A2, B = ramp(pal["acc2"]), ramp(pal["body"])
        # mantel redondo hasta el piso con olanes
        P.cyl(0.5, 0.5, 0, 0.36, 20, A2, taper=0.92, top=True, bands=((0.15, A2[1]),))
        cx, cy = P.p(0.5, 0.5, 20)
        # orejitas de gato en el mantel (de frente)
        if not back:
            fx, fy = P.p(0.5, 0.86, 10)
            for side in (-1, 1):
                P.poly([(fx + side * 3, fy - 2), (fx + side * 7, fy - 8), (fx + side * 9, fy)], B[3] if side < 0 else B[2], B[0])
            P.ball(fx, fy + 2, 7, 5, B, spec=False)
        # tetera negra con pico
        T = ramp(pal["body"])
        P.ball(cx + 2, cy - 6, 6, 5, T)
        P.line((cx + 7, cy - 6), (cx + 11, cy - 10), T[2])
        P.line((cx - 3, cy - 8), (cx - 5, cy - 5), T[2])
        P.put(cx + 2, cy - 11, T[4])
        # tacita
        P.ball(cx - 8, cy + 1, 3, 2, ramp("#ffffff"), spec=False)

    return draw


def d_cat_figure(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.32)
        A, B = ramp(pal["acc"]), ramp(pal["body"])
        cx, cy = P.p(0.5, 0.5, 4)
        # cojín
        P.ball(cx, cy, 15, 7, A, spec=False)
        flip = -1 if back else 1
        # gato enroscado durmiendo
        P.ball(cx + 1 * flip, cy - 6, 11, 7, B)
        # cola alrededor
        for k in range(14):
            a = math.pi * 0.1 + k / 13 * math.pi * 0.9
            P.put(cx + math.cos(a) * 12 * flip, cy - 3 + math.sin(a) * 4, B[2])
            P.put(cx + math.cos(a) * 12 * flip, cy - 2 + math.sin(a) * 4, B[1])
        cat_head(P, cx - 7 * flip, cy - 10, 6, B, face=not back, nose=pal["nose"])
        # «zzz»
        for (dx, dy) in ((6, -22), (9, -26)):
            P.put(cx + dx * flip, cy + dy, (255, 255, 255, 220))

    return draw


CAT_ITEMS = {
    # base: (w, d, alto, fábrica de dibujo, se prende, asiento)
    "cat_bed": (1, 2, 70, d_cat_bed, False, True),
    "cat_chair": (1, 1, 60, d_cat_chair, False, True),
    "cat_nightstand": (1, 1, 40, d_cat_nightstand, False, False),
    "cat_shelf": (1, 1, 96, d_cat_shelf, False, False),
    "cat_lamp": (1, 1, 56, d_cat_lamp, True, False),
    "cat_candles": (1, 1, 36, d_cat_candles, True, False),
    "cat_rug": (2, 2, 4, d_cat_rug, False, False),
    "cat_cushion": (1, 1, 24, d_cat_cushion, False, False),
    "cat_table": (1, 1, 44, d_cat_table, False, False),
    "cat_figure": (1, 1, 40, d_cat_figure, False, False),
}
for _base, (_w, _d, _h, _mk, _tg, _st) in CAT_ITEMS.items():
    for _suf, _pal in CAT_PAL.items():
        FURNI[_base + _suf] = (_w, _d, _h, _mk(_pal), _tg, _st)


# ═══════════════ set gatito v2: siluetas planas con grosor y detalles a mano ═══════════════


def sil(P, side, x, y, z, ln, h, mask, R, detail=None, depth=3):
    """Pieza plana con silueta (cabecera, respaldo, frente de librero…) en el
    plano y (side "l") o x (side "r"), con grosor hacia atrás de `depth` px.
    mask(u, v, W, H) → True si el pixel es parte de la pieza (v desde arriba).
    detail(u, v, W, H) → color para pintar encima (o None)."""
    if side == "l":
        a = P.p(x, y, z + h)
        slope, ddx = 0.5, 1
    else:
        a = P.p(x, y + ln, z + h)
        slope, ddx = -0.5, -1
    W = int(round(ln * HW))
    H = int(round(h))
    M = [[bool(mask(u, v, W, H)) for v in range(H)] for u in range(W)]

    def inside(u, v):
        return 0 <= u < W and 0 <= v < H and M[u][v]

    def scr(u, v, k=0):
        return (a[0] + u + ddx * k, a[1] + int(round(u * slope)) + v - (k + 1) // 2)

    # grosor (capas de atrás hacia adelante)
    for k in range(depth, 0, -1):
        for u in range(W):
            for v in range(H):
                if M[u][v]:
                    edge = not (inside(u - 1, v) and inside(u + 1, v) and inside(u, v - 1) and inside(u, v + 1))
                    P.put(*scr(u, v, k), R[0] if k == depth else R[1] if edge else R[2])
    for u in range(W):
        for v in range(H):
            if not M[u][v]:
                continue
            if not (inside(u - 1, v) and inside(u + 1, v) and inside(u, v - 1) and inside(u, v + 1)):
                c = R[0]
            elif not inside(u, v - 2) or not inside(u - 2, v):
                c = R[4]
            elif not inside(u, v + 2) or not inside(u + 2, v):
                c = R[2]
            else:
                c = R[3]
                if detail:
                    d = detail(u, v, W, H)
                    if d is not None:
                        c = d
            P.put(*scr(u, v), c)
    return scr


def blit(P, x0, y0, rows, pal, flip=False):
    """Dibujo a mano: cada letra es un color de `pal` ('.' = nada)"""
    W = max(len(r) for r in rows)
    for v, row in enumerate(rows):
        for u, ch in enumerate(row):
            if ch != "." and ch in pal:
                P.put(x0 + ((W - 1 - u) if flip else u), y0 + v, pal[ch])


def _cat_top(u, v, W, H, top, ears=True, ear_w=None):
    """Silueta: rectángulo con la parte de arriba en cúpula y dos orejas"""
    cx = (W - 1) / 2
    r = W / 2
    dome_y = top + r * 0.55
    if v >= dome_y:
        return True
    dx = (u - cx) / r
    if v >= top and ((v - dome_y) / (r * 0.55)) ** 2 + dx * dx <= 1:
        return True
    if ears:
        ew = ear_w or W * 0.26
        for s_ in (-1, 1):
            ex = cx + s_ * W * 0.3
            # triángulo con la punta en v = top - ew
            tipv = top - ew * 0.9
            if tipv <= v <= dome_y and abs(u - ex) <= (v - tipv) * 0.62:
                return True
    return False


def _closed_eyes(u, v, cx, cy, ink, sep=5):
    if sum(ink[:3]) < 200:
        ink = (210, 200, 230, 255)
    for s_ in (-1, 1):
        ex = cx + s_ * sep
        if (v == cy and abs(u - ex) == 2) or (v == cy + 1 and abs(u - ex) <= 1):
            return ink
    return None


def _ruffle(R):
    def paint(u, v, W, H):
        if v >= H - 3 and (u // 3) % 2 == 0:
            return R[2]
        if v == H - 4:
            return R[4]
        return None

    return paint


def _paw_beans(u, v, cx, cy, pink, pad):
    if (u - cx) ** 2 + (v - cy - 1) ** 2 <= 3:
        return pink
    for dx in (-3, 0, 3):
        if (u - cx - dx) ** 2 + (v - cy + 3) ** 2 <= 1:
            return pink
    return None


def d_cat_bed2(pal):
    def draw(P, back, on, only_back=False):
        B, A, A2 = ramp(pal["body"]), ramp(pal["acc"]), ramp(pal["acc2"])
        pink = _c(pal["nose"]) + (255,)
        ink = B[0]

        def headboard(front):
            yy = 0.14 if not back else 1.86
            face = (lambda u, v, W, H: _closed_eyes(u, v, W // 2, 20, ink) or ((pink if (abs(u - W // 2) <= 1 and v == 24) else None)) or (B[4] if v in (12, 13) and abs(u - W // 2) <= 3 else None)) if front else (lambda u, v, W, H: B[2] if abs(u - W // 2) <= 1 and v > 20 else None)
            sil(P, "l", 0.0, yy, 6, 1.0, 58, lambda u, v, W, H: _cat_top(u, v, W, H, 8), B, face, depth=3)

        def footboard():
            yy = 1.94 if not back else 0.04
            sil(P, "l", 0.0, yy, 0, 1.0, 26, lambda u, v, W, H: v >= 6 or ((u - W * 0.22) ** 2 / (W * 0.2) ** 2 + (v - 7) ** 2 / 36 <= 1) or ((u - W * 0.78) ** 2 / (W * 0.2) ** 2 + (v - 7) ** 2 / 36 <= 1), B,
                lambda u, v, W, H: _paw_beans(u, v, int(W * 0.22), 9, pink, B) or _paw_beans(u, v, int(W * 0.78), 9, pink, B) or (B[2] if abs(u - W // 2) <= 0 and v > 12 else None), depth=3)

        if only_back:
            headboard(False)
            return
        shadow(P, 0.5, 1.0, 0.52)
        if not back:
            headboard(True)
        else:
            footboard()
        P.box(0.04, 0.14, 0, 0.92, 1.8, 12, B)
        P.box(0.08, 0.18, 12, 0.84, 1.72, 5, A)
        py = 0.34 if not back else 1.66
        x_, y_ = P.p(0.5, py, 19)
        P.ball(x_, y_, 11, 5, ramp(pal["glow"], warm=(255, 255, 255)), spec=False)
        by0 = 0.72 if not back else 0.18
        P.box(0.06, by0, 13, 0.88, 1.1, 6, A2)
        top_paint(P, 0.06, by0, 0.88, 1.1, 19, lambda fx, fy: A2[4] if (int(fx * 5) + int(fy * 7)) % 2 else A2[3])
        P.face("l", 0.06, by0 + 1.1, 13, 0.88, 6, _ruffle(A2))
        P.face("r", 0.94, by0, 13, 1.1, 6, _ruffle(A2))
        # patitas que abrazan la almohada (de la cabecera)
        if not back:
            for x in (0.18, 0.82):
                wx, wy = P.p(x, 0.26, 20)
                paw(P, wx, wy, B, pal["nose"])
            footboard()
        else:
            for x in (0.18, 0.82):
                wx, wy = P.p(x, 1.74, 20)
                paw(P, wx, wy, B, pal["nose"])
            headboard(False)

    return draw


def d_cat_chair2(pal):
    def draw(P, back, on, only_back=False):
        B, A = ramp(pal["body"]), ramp(pal["acc"])
        ink = B[0]
        pink = _c(pal["nose"]) + (255,)

        def backrest(front):
            yy = 0.2 if not back else 0.86
            face = (lambda u, v, W, H: _closed_eyes(u, v, W // 2, 14, ink, 4) or (pink if abs(u - W // 2) <= 0 and v == 17 else None)) if front else (lambda u, v, W, H: B[2] if (u - W // 2 - 4) ** 2 + (v - 32) ** 2 in range(20, 32) else None)
            sil(P, "l", 0.08, yy, 14, 0.84, 46, lambda u, v, W, H: _cat_top(u, v, W, H, 7), B, face, depth=3)

        if only_back:
            backrest(False)
            return
        shadow(P, 0.5, 0.5, 0.36)
        if not back:
            backrest(True)
        P.box(0.1, 0.2, 0, 0.8, 0.68, 16, B)
        P.face("l", 0.1, 0.88, 0, 0.8, 16, lambda u, v, W, H: B[2] if v == H - 4 or (v > H - 4 and u % 4 == 0) else None)
        P.box(0.18, 0.26 if not back else 0.22, 16, 0.64, 0.56, 6, A)
        cx, cy = P.p(0.5, 0.54, 22)
        for (dx, dy) in ((0, 0), (-4, -2), (4, 2), (4, -2), (-4, 2)):
            P.put(cx + dx, cy + dy, A[1])
        for x in (0.06, 0.8):
            P.box(x, 0.24, 16, 0.14, 0.62, 12, B)
            wx, wy = P.p(x + 0.07, 0.86 if not back else 0.26, 28)
            paw(P, wx, wy, B, pal["nose"])
        if back:
            backrest(False)

    return draw


SHELF_ITEMS = None


def d_cat_shelf2(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.4)
        B, A, A2 = ramp(pal["wood"]), ramp(pal["acc"]), ramp(pal["acc2"])
        G = ramp(pal["glow"], warm=(255, 255, 255))
        dark = (28, 20, 34, 255)
        def detail(u, v, W, H):
            if back:
                return B[2] if v % 9 == 0 and 16 < v < H - 4 else None
            # cara arriba (ojitos en la cúpula)
            e = _closed_eyes(u, v, W // 2, 12, B[0], 5)
            if e:
                return e
            inn = 4 <= u <= W - 5
            # estantes: 3 huecos
            rows = ((22, 38), (42, 58), (62, 76))
            for k, (t0, t1) in enumerate(rows):
                if inn and t0 <= v <= t1:
                    if v == t1:
                        return B[4]
                    c = dark
                    if k == 0:
                        for j, x0 in enumerate((6, 12, 18)):
                            if x0 <= u <= x0 + 3 and t1 - 7 <= v < t1:
                                if v == t1 - 7:
                                    return G[3]
                                return (A if j % 2 else A2)[4 if u == x0 else 3]
                        if W - 9 <= u <= W - 6 and t1 - 9 <= v < t1:
                            return (238, 230, 214, 255) if v < t1 - 4 else (190, 180, 170, 255)
                    if k == 1:
                        if 5 <= u <= W - 10 and t1 - 11 <= v < t1:
                            j = (u - 5) // 2
                            col = (A, A2, B, G)[j % 4]
                            if v < t1 - 11 + (j * 3) % 4:
                                return dark
                            return col[4] if (u - 5) % 2 == 0 else col[2]
                        if (u - (W - 7)) ** 2 + (v - (t1 - 5)) ** 2 <= 12:
                            return G[4] if (u + v) % 3 == 0 else G[3]
                    if k == 2:
                        if (u - W // 2) ** 2 + (v - (t1 - 6)) ** 2 <= 20:
                            return G[5] if u < W // 2 - 1 and v < t1 - 7 else G[3]
                        if abs(u - W // 2) <= 3 and t1 - 2 <= v < t1:
                            return A2[2]
                    return c
            # puertas abajo
            if v > 78 and v < H - 2:
                if u == W // 2:
                    return B[0]
                if v == 86 and u in (W // 2 - 3, W // 2 + 2):
                    return A[4]
                if u in (4, W - 5) or v in (80,):
                    return B[2]
            return None

        sil(P, "l", 0.06, 0.6, 0, 0.88, 98, lambda u, v, W, H: _cat_top(u, v, W, H, 8), B, detail, depth=10)

    return draw


def d_cat_lamp2(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.24)
        C = ramp(pal["body"])
        Wx = ramp(pal["acc"])
        P.cyl(0.5, 0.5, 0, 0.13, 28, C, top=True)
        # cera morada que escurre
        x0, y0 = P.p(0.5, 0.5, 28)
        for k, (dx, ln) in enumerate(((-5, 6), (-2, 10), (2, 4), (5, 8))):
            for j in range(ln):
                P.put(x0 + dx, y0 + 2 + j, Wx[3] if j < ln - 1 else Wx[2])
        P.ellipse(x0, y0, 7, 3.4, Wx[4], C[0])
        G = ramp(pal["glow"] if on else pal["acc"], warm=(255, 255, 255))
        cx, cy = P.p(0.5, 0.5, 36)
        for s_ in (-1, 1):
            P.poly([(cx + s_ * 3, cy - 6), (cx + s_ * 8, cy - 15), (cx + s_ * 10, cy - 3)], G[3] if s_ < 0 else G[2], G[0])
        P.ball(cx, cy, 10, 9.5, G)
        # brillo interior tipo esfera de cristal
        for (dx, dy) in ((-4, -4), (-3, -5), (-5, -3)):
            P.put(cx + dx, cy + dy, (255, 255, 255, 255))
        if on:
            for (dx, dy) in ((-13, -10), (12, -12), (14, 2), (-12, 4)):
                P.put(cx + dx, cy + dy, (255, 255, 255, 230))
                P.put(cx + dx + 1, cy + dy, (220, 220, 255, 160))
        ink = G[0]
        for s_ in (-1, 1):
            P.put(cx + s_ * 3 - 1, cy + 1, ink)
            P.put(cx + s_ * 3, cy + 2, ink)
            P.put(cx + s_ * 3 + 1, cy + 1, ink)

    return draw


def d_cat_candles2(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.28)
        Wx = ramp(pal["acc"])
        cx, cy = P.p(0.5, 0.52, 0)
        P.ellipse(cx, cy, 16, 7, Wx[3], Wx[0], rim=Wx[2])
        for (x, y, h, col) in ((0.38, 0.4, 22, pal["body"]), (0.62, 0.44, 28, pal["body"]), (0.46, 0.64, 14, pal["acc2"]), (0.66, 0.68, 10, pal["body"])):
            R = ramp(col)
            P.cyl(x, y, 0, 0.075, h, R)
            fx, fy = P.p(x, y, h)
            for (dx, ln) in ((-2, 5), (1, 3), (2, 7)):
                for j in range(ln):
                    P.put(fx + dx, fy + 1 + j, Wx[3])
            P.put(fx, fy - 1, (60, 50, 50, 255))
            if on:
                for (dx, dy, c) in ((0, -2, (255, 180, 70)), (0, -3, (255, 220, 120)), (0, -4, (255, 248, 210)), (-1, -2, (255, 150, 60)), (1, -3, (255, 200, 90)), (0, -5, (255, 230, 150))):
                    P.put(fx + dx, fy + dy, c + (255,))

    return draw


RUG_CAT = [
    "..........................##.",
    "#....#....................##.",
    "##..##.....................#.",
    "######.....................##",
    "######.....................##",
    "#######...................##.",
    ".#####################...##..",
    "..######################.#...",
    "...######################....",
    "...#####################.....",
    "...####..##......###..##.....",
    "...##.....##.....##....##....",
    "...##......#......#.....#....",
]


def d_cat_rug2(pal):
    def draw(P, back, on):
        A, A2, B = ramp(pal["acc"]), ramp(pal["acc2"]), ramp(pal["body"])
        Hh, Ww = len(RUG_CAT), len(RUG_CAT[0])

        def fn(fx, fy):
            if back:
                fx, fy = 1 - fx, 1 - fy
            e = min(fx, fy, 1 - fx, 1 - fy)
            # olanes: borde ondulado
            along = fx if min(fy, 1 - fy) < min(fx, 1 - fx) else fy
            wave = 0.025 + 0.018 * (0.5 + 0.5 * math.sin(along * 60))
            if e < wave:
                return None if e < 0.006 else B[1]
            if e < wave + 0.02:
                return B[3] if int(along * 40) % 2 else B[2]
            if e < wave + 0.03:
                return A[4]
            # gato caminando
            u = (fx - 0.16) / 0.68
            v = (fy - 0.3) / 0.42
            if 0 <= u < 1 and 0 <= v < 1:
                ch = RUG_CAT[int(v * Hh)][int(u * Ww)]
                if ch == "#":
                    return B[3] if v < 0.5 else B[2]
            return A2[3] if (int(fx * 12) + int(fy * 12)) % 2 else A2[2]

        top_paint(P, 0.0, 0.0, P.w, P.d, 0, fn)

    return draw


def d_cat_cushion2(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.32)
        A = ramp(pal["acc"])
        cx, cy = P.p(0.5, 0.5, 6)
        # cojín cuadrado con esquinas redondas y olanes
        for Y in range(int(cy - 10), int(cy + 10)):
            for X in range(int(cx - 18), int(cx + 19)):
                dx, dy = (X - cx) / 18, (Y - cy) / 9.5
                if abs(dx) ** 3 + abs(dy) ** 3 <= 1:
                    lit = -0.6 * dx - 0.8 * dy
                    P.put(X, Y, A[4] if lit > 0.45 else A[3] if lit > -0.3 else A[2])
        # botón y pliegues en cruz
        for k in range(-6, 7):
            P.put(cx + k, cy + k * 0.5, A[2])
            P.put(cx + k, cy - k * 0.5, A[2])
        P.put(cx, cy, A[1])
        P.put(cx - 4, cy - 5, A[5])
        P.put(cx - 3, cy - 5, A[5])
        # orejitas
        for s_ in (-1, 1):
            P.poly([(cx + s_ * 7, cy - 6), (cx + s_ * 12, cy - 14), (cx + s_ * 15, cy - 5)], A[3] if s_ < 0 else A[2], A[0])

    return draw


def d_cat_table2(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.42)
        A2, B = ramp(pal["acc2"]), ramp(pal["body"])
        # orejas del mantel (atrás)
        P.cyl(0.5, 0.5, 0, 0.37, 22, A2, taper=0.9, top=True)
        cx, cy = P.p(0.5, 0.5, 0)
        # olanes abajo
        for X in range(int(cx - 18), int(cx + 19)):
            u = (X - cx) / 18.5
            if abs(u) < 1:
                yb = cy + 9 * math.sqrt(1 - u * u)
                if (X // 3) % 2 == 0:
                    P.put(X, yb, A2[1])
                    P.put(X, yb - 1, A2[2])
        tx, ty = P.p(0.5, 0.5, 22)
        P.ellipse(tx, ty, 15, 7.4, A2[4], A2[0], rim=A2[5])
        # tetera de gato
        T = ramp(pal["body"])
        P.ball(tx + 2, ty - 7, 6.5, 5.5, T)
        for s_ in (-1, 1):
            P.poly([(tx + 2 + s_ * 2, ty - 11), (tx + 2 + s_ * 4, ty - 16), (tx + 2 + s_ * 6, ty - 11)], T[3], T[0])
        P.line((tx + 8, ty - 6), (tx + 12, ty - 11), T[3])
        P.line((tx + 9, ty - 6), (tx + 13, ty - 11), T[1])
        for k in range(5):
            P.put(tx - 5, ty - 9 + k, T[2])
        P.put(tx - 6, ty - 9, T[2])
        P.put(tx - 6, ty - 5, T[2])
        # tacitas
        for (dx, dy) in ((-9, 1), (8, 3)):
            P.ball(tx + dx, ty + dy, 2.6, 1.8, ramp("#f4f0ea"), spec=False)
            P.put(tx + dx, ty + dy - 1, ramp(pal["acc"])[3])

    return draw


SLEEP_CAT = [
    "...k.......k..............",
    "..kbk.....kbk.............",
    "..kbpk...kpbk.............",
    ".kbhbbkkkbbbbk............",
    ".kbhhbbbbbbbbbkkkkkkk.....",
    "kbbbbbbbbbbbbbbbbbbbbkk...",
    "kbbekkbbbbkkebbbbbbbbbbk..",
    "kbbbbbbbpbbbbbbbbbbbbbbbk.",
    "kbbbbbbbbbbbbbbbbbbbbbbdbk",
    ".kbbbbbbbbbbbbbbbbbbbbddbk",
    ".kddbbbbbbbbbbbbbbbbbddbbk",
    "..kdddbbbbbbbbbbbbbdddbbk.",
    "...kkdddddddbbbddddddbbk..",
    ".....kkkkddddddddddddkk...",
    ".........kkkkkkkkkkkk.....",
]


def d_cat_figure2(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.34)
        A = ramp(pal["acc"])
        B = ramp(pal["body"])
        cx, cy = P.p(0.5, 0.5, 5)
        for Y in range(int(cy - 8), int(cy + 8)):
            for X in range(int(cx - 17), int(cx + 18)):
                dx, dy = (X - cx) / 17, (Y - cy) / 7.5
                if dx * dx + dy * dy <= 1:
                    P.put(X, Y, A[4] if dy < -0.3 else A[3] if dy < 0.4 else A[2])
        palc = {"k": B[0], "b": B[3], "d": B[2], "h": B[4], "p": _c(pal["nose"]) + (255,), "e": B[0]}
        blit(P, int(cx - 13), int(cy - 16), SLEEP_CAT, palc, flip=back)
        for (dx, dy) in ((10, -22), (13, -26), (15, -30)):
            P.put(cx + (dx if not back else -dx), cy + dy, (255, 255, 255, 230))

    return draw


def d_cat_nightstand2(pal):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.32)
        B, A = ramp(pal["wood"]), ramp(pal["acc"])
        pink = _c(pal["nose"]) + (255,)
        P.box(0.18, 0.2, 0, 0.64, 0.6, 26, B)
        if not back:
            def paint(u, v, W, H):
                if u in (0, W - 1) or v in (0, H - 1):
                    return None
                if v == H // 2:
                    return B[0]
                if v == H // 2 + 1:
                    return B[4]
                for cy in (H // 4, 3 * H // 4):
                    b = _paw_beans(u, v, W // 2, cy, pink, B)
                    if b:
                        return b
                return None

            P.face("l", 0.18, 0.8, 0, 0.64, 26, paint)
        # orejas en la tapa
        sil(P, "l", 0.18, 0.24, 26, 0.64, 10, lambda u, v, W, H: any(abs(u - (W * 0.5 + s_ * W * 0.32)) <= v * 0.6 for s_ in (-1, 1)), B, depth=2)
        P.cyl(0.62, 0.52, 26, 0.06, 9, ramp(pal["body"]))
        x, y = P.p(0.62, 0.52, 36)
        P.put(x, y, (255, 214, 110, 255))
        P.put(x, y - 1, (255, 246, 200, 255))

    return draw


CAT_ITEMS2 = {
    "cat_bed": (1, 2, 76, d_cat_bed2, False, True),
    "cat_chair": (1, 1, 70, d_cat_chair2, False, True),
    "cat_nightstand": (1, 1, 42, d_cat_nightstand2, False, False),
    "cat_shelf": (1, 1, 104, d_cat_shelf2, False, False),
    "cat_lamp": (1, 1, 62, d_cat_lamp2, True, False),
    "cat_candles": (1, 1, 40, d_cat_candles2, True, False),
    "cat_rug": (2, 2, 4, d_cat_rug2, False, False),
    "cat_cushion": (1, 1, 30, d_cat_cushion2, False, False),
    "cat_table": (1, 1, 48, d_cat_table2, False, False),
    "cat_figure": (1, 1, 40, d_cat_figure2, False, False),
}
for _base, (_w, _d, _h, _mk, _tg, _st) in CAT_ITEMS2.items():
    for _suf, _pal in CAT_PAL.items():
        FURNI[_base + _suf] = (_w, _d, _h, _mk(_pal), _tg, _st)


# ═══════════════ paredes divisorias ═══════════════
WALL_THEMES = {
    "": ("#d7cfc4", "plain", "Crema"),
    "_ladrillo": ("#b5563c", "bricks", "Ladrillo"),
    "_madera": ("#8a5a35", "wood", "Madera"),
    "_rosa": ("#f0bcd0", "trim", "Rosa"),
    "_lavanda": ("#c4b2e6", "trim", "Lavanda"),
    "_menta": ("#aee0c8", "trim", "Menta"),
    "_gris": ("#5e5c6c", "panel", "Gris oscuro"),
}
WH = 72  # alto de la pared divisoria
T0, T1 = 0.42, 0.58  # grosor (centrada en la casilla)


def wall_paint(col, kind, window=False):
    R = ramp(col)

    def paint(u, v, W, H):
        # rodapié y moldura
        if v >= H - 6:
            return R[1] if v == H - 6 else R[2]
        if v <= 2:
            return R[4]
        if window and W > 20 and 12 <= v <= 40 and 6 <= u <= W - 7:
            if u in (6, W - 7) or v in (12, 40):
                return R[0]
            if u == W // 2 or v == 26:
                return R[1]
            t = (u - v * 0.6) % 18
            return (236, 246, 255, 255) if t < 2 else (150, 196, 228, 255)
        if window and W > 20 and v == 41 and 5 <= u <= W - 6:
            return R[4]
        if kind == "bricks":
            row = v // 6
            if v % 6 == 0:
                return R[1]
            if (u + (4 if row % 2 else 0)) % 10 == 0:
                return R[1]
            return R[4] if v % 6 == 1 and u % 10 < 3 else None
        if kind == "wood":
            if u % 6 == 0:
                return R[1]
            if (u * 7 + v // 9) % 13 == 0:
                return R[2]
            return None
        if kind == "trim":
            if v in (14, 15):
                return R[4] if v == 14 else R[2]
            if v > 15 and (u // 4) % 2 == 0 and v < H - 7:
                return R[2] if False else None
            return None
        if kind == "panel":
            if v in (H - 26,):
                return R[4]
            if v > H - 26 and u % 8 == 0:
                return R[2]
            return None
        if v == H - 7:
            return R[4]
        return None

    return paint


def _arm_x(P, x0, x1, col, kind, window=False, s=0.0):
    P.box(x0, T0 + s, 0, x1 - x0, T1 - T0, WH, col)
    P.face("l", x0, T1 + s, 0, x1 - x0, WH, wall_paint(col, kind, window))


def _arm_y(P, y0, y1, col, kind, window=False, s=0.0):
    P.box(T0 + s, y0, 0, T1 - T0, y1 - y0, WH, col)
    P.face("r", T1 + s, y0, 0, y1 - y0, WH, wall_paint(col, kind, window))


SHIFT = 0.42  # pared corrida al frente / atrás de su casilla (igual que en el juego)


def _door(P, col, kind, along_x):
    R = ramp(col)
    lint = lambda u, v, W, H: R[4] if v <= 2 else (R[1] if v == H - 1 else None)
    if along_x:
        for x0 in (0.0, 0.84):
            P.box(x0, T0, 0, 0.16, T1 - T0, WH, col)
            P.face("l", x0, T1, 0, 0.16, WH, wall_paint(col, kind))
        P.box(0.0, T0, WH - 16, 1.0, T1 - T0, 16, col)
        P.face("l", 0.0, T1, WH - 16, 1.0, 16, lint)
    else:
        for y0 in (0.0, 0.84):
            P.box(T0, y0, 0, T1 - T0, 0.16, WH, col)
            P.face("r", T1, y0, 0, 0.16, WH, wall_paint(col, kind))
        P.box(T0, 0.0, WH - 16, T1 - T0, 1.0, 16, col)
        P.face("r", T1, 0.0, WH - 16, 1.0, 16, lint)


CORNER_DIRS = {0: "XY", 1: "xY", 2: "xy", 3: "Xy"}


def wall_conns(piece, r):
    """Por dónde sale la pieza a la orilla de su casilla: x = −x, X = +x, y = −y, Y = +y"""
    if piece == "corner":
        return CORNER_DIRS[r]
    return "xX" if r % 2 == 0 else "yY"


def draw_wall(P, piece, col, kind, r, s=0.0):
    """s: corrida de la pieza (esquinas) o de la pared de donde sale el brazo (brazos en T)"""
    if piece.startswith("stub_"):
        # Brazo corto (de la pared recta a la orilla de la casilla): lo pone el juego
        # junto a una pared recta cuando otra pared le llega de lado (forma una T)
        d = piece[-1]
        if d == "x":
            _arm_x(P, 0.0, T0 + s, col, kind)
        elif d == "X":
            _arm_x(P, T1 + s, 1.0, col, kind)
        elif d == "y":
            _arm_y(P, 0.0, T0 + s, col, kind)
        else:
            _arm_y(P, T1 + s, 1.0, col, kind)
        return
    if piece in ("seg", "win"):
        if r % 2 == 0:
            _arm_x(P, 0.0, 1.0, col, kind, piece == "win")
        else:
            _arm_y(P, 0.0, 1.0, col, kind, piece == "win")
    elif piece == "door":
        _door(P, col, kind, r % 2 == 0)
    else:
        d = CORNER_DIRS[r]
        ax = (T0 + s, 1.0) if "X" in d else (0.0, T1 + s)
        ay = (T0 + s, 1.0) if "Y" in d else (0.0, T1 + s)
        far, near = [], []
        (near if "X" in d else far).append(lambda: _arm_x(P, ax[0], ax[1], col, kind, s=s))
        (near if "Y" in d else far).append(lambda: _arm_y(P, ay[0], ay[1], col, kind, s=s))
        for f in far:
            f()
        P.box(T0 + s, T0 + s, 0, T1 - T0, T1 - T0, WH, col)
        for f in near:
            f()


def wall_image(piece, col, kind, r, joined, s=0.0, bs=0.0):
    """Dibuja la pieza; en los lados `joined` (que tocan otra pared) no lleva
    la línea negra, para que las piezas juntas se vean como una sola pared"""
    P = PI(1, 1, WH + 4)
    draw_wall(P, piece, col, kind, r, s)
    sil_ = set(P.px)
    P.outline(INK)
    inks = {INK, ramp(col)[0]}
    for dch in joined:
        band = set()
        for k in range(15):
            t = T0 + bs - 0.04 + (T1 - T0 + 0.08) * k / 14
            for z in range(-2, WH + 3):
                if dch in "xX":
                    q = P.p(0.0 if dch == "x" else 1.0, t, z)
                else:
                    q = P.p(t, 0.0 if dch == "y" else 1.0, z)
                X, Y = int(round(q[0])), int(round(q[1]))
                for dx in (-1, 0, 1):
                    band.add((X + dx, Y))
        step = 1 if dch in "xY" else -1  # hacia dónde queda el interior de la pieza
        for (X, Y) in band:
            c = P.px.get((X, Y))
            if c is None or c[:3] not in {i[:3] for i in inks}:
                continue
            if (X, Y) not in sil_:
                del P.px[(X, Y)]
                continue
            for k in range(1, 6):
                n = P.px.get((X + step * k, Y))
                if n is not None and n[:3] not in {i[:3] for i in inks}:
                    P.px[(X, Y)] = n
                    break
    return P.image()


def _subsets(s_):
    out = [""]
    for ch in s_:
        out += [o + ch for o in out]
    return out


WALL_PIECES = ("seg", "win", "door", "corner")

_build_old = build


def build(save):  # noqa: F811
    _build_old(save)
    # paredes divisorias: cada giro aparte y una versión por cada combinación
    # de lados que tocan otra pared («_j<lados>», con lados en orden xXyY)
    order = "xXyY"
    for suf, (col, kind, _nm) in WALL_THEMES.items():
        for piece in WALL_PIECES:
            name = f"wall_{'seg' if piece == 'seg' else piece}{suf}"
            for r in range(4):
                conns = wall_conns(piece, r)
                for sub in _subsets(conns):
                    j = "".join(ch for ch in order if ch in sub)
                    save(wall_image(piece, col, kind, r, j), f"{name}_{r}" + (f"_j{j}" if j else ""))
        # Brazos de unión en T (uno por lado): wall_stub<tema>_<lado>; los «_f»/«_b»
        # salen de una pared corrida al frente / atrás (el juego los mueve de lado)
        for d in "xXyY":
            save(wall_image("stub_" + d, col, kind, 0, d), f"wall_stub{suf}_{d}")
            for s_, tag in ((SHIFT, "f"), (-SHIFT, "b")):
                ln = (T0 + s_) if d in "xy" else (1.0 - T1 - s_)
                if ln > 0.02:
                    save(wall_image("stub_" + d, col, kind, 0, d, s_), f"wall_stub{suf}_{d}_{tag}")
        # Esquinas corridas al frente / atrás: wall_corner<tema>_<giro>_<f|b>[_j…]
        for r in range(4):
            conns = wall_conns("corner", r)
            for s_, tag in ((SHIFT, "f"), (-SHIFT, "b")):
                for sub in _subsets(conns):
                    j = "".join(ch for ch in order if ch in sub)
                    save(wall_image("corner", col, kind, r, j, s_, s_), f"wall_corner{suf}_{r}_{tag}" + (f"_j{j}" if j else ""))


# ═══════════════ cocina: 4 estilos con barras que se unen ═══════════════
KSTYLES = {
    "rustico": dict(body="#9a6236", top="#d09a5e", handle="#e0b45a", accent="#c8543a", app="#e8e2d4", name="rústico"),
    "moderno": dict(body="#eef0f2", top="#3a3a44", handle="#a8b0bc", accent="#3a7bd5", app="#c8ced8", name="moderno"),
    "retro": dict(body="#8fd8c4", top="#f6f0e2", handle="#d8dce4", accent="#e8505a", app="#f2a6b8", name="retro"),
    "industrial": dict(body="#3c3e48", top="#a4a49e", handle="#c88a4a", accent="#c88a4a", app="#8a8e98", name="industrial"),
}
KH = 30  # alto de la barra


def _cabinet_front(st, kind):
    B, Hn, A = ramp(st["body"]), _c(st["handle"]) + (255,), ramp(st["accent"])

    def paint(u, v, W, H):
        if u in (0, W - 1) or v in (0, H - 1):
            return None
        if v >= H - 3:
            return B[1]  # zoclo
        if kind == "stove":
            if v <= 5:
                if v in (2, 3) and u % 6 == 3:
                    return (40, 40, 46, 255)
                return ramp(st["app"])[2]
            if 4 < u < W - 5 and 9 < v < H - 7:
                if v in (10, 11) and 6 < u < W - 7:
                    return Hn
                return (40, 34, 40, 255) if not (u - v) % 9 == 0 else (120, 110, 120, 255)
            return ramp(st["app"])[3]
        if kind == "sink":
            # dos puertas
            if u == W // 2:
                return B[0]
            if v == 4 and abs(u - W // 2) in (3, 4):
                return Hn
            if u in (3, W - 4) or v == 2:
                return B[4]
            return None
        # cajón arriba y puerta abajo
        if v == 8:
            return B[0]
        if v == 9:
            return B[4]
        if v == 4 and abs(u - W // 2) <= 3:
            return Hn
        if v == 16 and u in (W - 6, W - 5):
            return Hn
        if st is KSTYLES["rustico"] and (u + v * 3) % 11 == 0 and v > 9:
            return B[2]
        if u in (3, W - 4) and v > 10:
            return B[2]
        return None

    return paint


def _counter(P, st, kind, back, on):
    B = ramp(st["body"])
    T = ramp(st["top"])
    fy = (lambda y: y) if not back else (lambda y: 1 - y)
    y0, y1 = (0.12, 0.88)
    P.box(0.0, y0, 0, 1.0, y1 - y0, KH, B)
    if not back:
        P.face("l", 0.0, y1, 0, 1.0, KH, _cabinet_front(st, kind))
    P.box(0.0, 0.06, KH, 1.0, 0.9, 4, T)
    top = KH + 4
    if kind == "sink":
        ax, ay = P.p(0.5, 0.5, top)
        P.poly([P.p(0.2, 0.32, top + 0.2), P.p(0.8, 0.32, top + 0.2), P.p(0.8, 0.74, top + 0.2), P.p(0.2, 0.74, top + 0.2)], (150, 160, 176, 255), (90, 96, 110, 255))
        P.poly([P.p(0.26, 0.38, top + 0.3), P.p(0.74, 0.38, top + 0.3), P.p(0.74, 0.68, top + 0.3), P.p(0.26, 0.68, top + 0.3)], (96, 104, 120, 255))
        fx, fy_ = P.p(0.5, fy(0.2), top)
        Hm = ramp(st["handle"])
        P.line((fx, fy_), (fx, fy_ - 10), Hm[3])
        P.line((fx + 1, fy_), (fx + 1, fy_ - 10), Hm[2])
        P.line((fx, fy_ - 10), (fx + (5 if not back else -5), fy_ - 8), Hm[3])
    elif kind == "stove":
        for (x, y) in ((0.3, 0.32), (0.7, 0.32), (0.3, 0.68), (0.7, 0.68)):
            cx, cy = P.p(x, y, top + 0.3)
            P.ellipse(cx, cy, 6, 3, (50, 48, 56, 255), (24, 22, 28, 255))
            P.ellipse(cx, cy, 3, 1.5, (90, 88, 98, 255))
            if on:
                for k in range(-4, 5, 2):
                    P.put(cx + k, cy - 1 - (k % 4 == 0), (90, 160, 255, 255))
                    P.put(cx + k, cy - 2, (180, 220, 255, 255))
        # olla
        px_, py_ = P.p(0.7, 0.68, top + 1)
        P.cyl(0.7, 0.68, top, 0.11, 8, ramp(st["accent"]))
    elif kind == "coffee":
        Ap = ramp("#3a3640")
        P.box(0.32, fy(0.3) - (0.0 if not back else 0.32), top, 0.36, 0.32, 18, Ap)
        cx, cy = P.p(0.5, fy(0.62), top + 1)
        P.cyl(0.5, fy(0.6), top, 0.05, 5, ramp("#f4f0ea"))
        x, y = P.p(0.5, fy(0.46), top + 12)
        P.put(x, y, (220, 60, 60, 255) if on else (120, 40, 40, 255))
    elif kind == "micro":
        Ap = ramp(st["app"])
        P.box(0.16, 0.26, top, 0.68, 0.46, 16, Ap)
        if not back:
            P.face("l", 0.16, 0.72, top, 0.68, 16, lambda u, v, W, H: ((24, 26, 34, 255) if 2 < u < W - 8 and 2 < v < H - 3 else ((60, 60, 70, 255) if u >= W - 6 and v % 3 == 0 and 2 < v < H - 3 else None)))
    elif kind == "plain":
        # tabla de picar y frasco
        P.poly([P.p(0.2, 0.36, top + 0.3), P.p(0.55, 0.36, top + 0.3), P.p(0.55, 0.64, top + 0.3), P.p(0.2, 0.64, top + 0.3)], ramp("#c8925a")[4], ramp("#c8925a")[0])
        P.cyl(0.72, fy(0.42), top, 0.07, 9, ramp(st["accent"]), bands=((0.7, (240, 236, 226, 255)),))


def d_counter(st, kind):
    def draw(P, back, on):
        _counter(P, st, kind, back, on)

    return draw


def d_kfridge(st):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.36)
        F = ramp(st["app"] if st is not KSTYLES["rustico"] else "#e8e2d4", cool=(60, 70, 120), warm=(255, 252, 240))
        P.box(0.1, 0.12, 0, 0.8, 0.76, 78, F)
        if back:
            return
        Hn = _c(st["handle"]) + (255,)
        A = ramp(st["accent"])

        def paint(u, v, W, H):
            if u in (0, W - 1) or v in (0, H - 1):
                return None
            if v == int(H * 0.34):
                return F[0]
            if u in (3, 4) and (8 < v < int(H * 0.28) or int(H * 0.4) < v < int(H * 0.62)):
                return Hn
            if st is KSTYLES["retro"] and v in (H - 6, H - 5):
                return A[3]
            if st is KSTYLES["rustico"] and (u == W // 2 and v > H * 0.34):
                return F[2]
            if v >= H - 3:
                return F[1]
            return None

        P.face("l", 0.1, 0.88, 0, 0.8, 78, paint)

    return draw


def d_kstool(st):
    def draw(P, back, on):
        shadow(P, 0.5, 0.5, 0.24)
        L = ramp(st["handle"] if st is not KSTYLES["rustico"] else st["body"])
        for (x, y) in ((0.36, 0.36), (0.64, 0.36), (0.36, 0.64), (0.64, 0.64)):
            P.line(P.p(x, y, 0), P.p(0.5 + (x - 0.5) * 0.6, 0.5 + (y - 0.5) * 0.6, 26), L[2])
        a, b = P.p(0.36, 0.64, 10), P.p(0.64, 0.64, 10)
        P.line(a, b, L[3])
        P.cyl(0.5, 0.5, 26, 0.2, 5, ramp(st["accent"] if st is not KSTYLES["moderno"] else st["top"]))

    return draw


def d_jar_shelf(P, back, on):
    shadow(P, 0.5, 0.5, 0.36)
    W_ = ramp(WOOD)
    P.box(0.1, 0.3, 0, 0.8, 0.34, 76, W_)
    if back:
        return
    cols = ["#e8a03a", "#c8543a", "#7ab04a", "#f0d070", "#8a5a35", "#d8d0c0"]

    def paint(u, v, W, H):
        if u < 2 or u > W - 3:
            return None
        for sv in (18, 37, 56):
            if v in (sv, sv + 1):
                return W_[4] if v == sv else W_[1]
        if v < 2 or v > H - 2:
            return None
        row = v // 19
        lv = v % 19
        k = (u - 3) // 6
        lu = (u - 3) % 6
        if 1 <= lu <= 4 and lv >= 8:
            c = ramp(cols[(k + row * 2) % len(cols)])
            if lv == 8:
                return (200, 200, 210, 255)
            return c[4] if lu == 1 else c[3] if lu < 4 else c[2]
        return (40, 28, 22, 255)

    P.face("l", 0.1, 0.64, 0, 0.8, 76, paint)


def d_herbs(P, back, on):
    shadow(P, 0.5, 0.5, 0.34)
    P.box(0.14, 0.3, 0, 0.72, 0.4, 14, ramp("#c4683e"))
    G = [ramp("#4f9a44"), ramp("#6cba52"), ramp("#3f7a3c")]
    for k, x in enumerate((0.26, 0.5, 0.74)):
        cx, cy = P.p(x, 0.5, 14)
        for j in range(6):
            a = -math.pi / 2 + (j - 2.5) * 0.4
            _leaf(P, cx, cy, a, 7 + (j % 2) * 3, 1.6, G[k], droop=1)


def d_trash(P, back, on):
    shadow(P, 0.5, 0.5, 0.22)
    M = ramp("#a8b0bc")
    P.cyl(0.5, 0.5, 0, 0.18, 24, M, top=False)
    P.cyl(0.5, 0.5, 24, 0.19, 3, ramp("#5a5e6a"))
    x, y = P.p(0.5, 0.5, 6)
    P.put(x - 3, y, (60, 64, 72, 255))
    P.put(x + 3, y, (60, 64, 72, 255))


def d_water(P, back, on):
    """Despachador de agua: mueble blanco con nicho y llaves (fría y caliente) y
    el garrafón azul de cabeza encima (con anillos, cuello y brillo)"""
    shadow(P, 0.5, 0.5, 0.26)
    body = ramp("#eef2f6", cool=(60, 70, 120))
    P.box(0.29, 0.29, 0, 0.42, 0.42, 38, body)
    if not back:
        def front(u, v, W, H):
            # nicho oscuro para el vaso
            if 2 <= u <= W - 3 and 7 <= v <= 21:
                if v == 7 or u in (2, W - 3):
                    return (150, 160, 176, 255)
                if v >= 19:
                    return (120, 128, 140, 255) if (u + v) % 2 else (90, 96, 108, 255)  # rejilla
                return (52, 58, 72, 255)
            # llaves: roja (caliente) y azul (fría)
            for x0, col in ((W // 3, (220, 60, 60, 255)), (2 * W // 3, (60, 140, 230, 255))):
                if v in (4, 5) and u in (x0 - 1, x0):
                    return col
            if v == 25 and 3 <= u <= W - 4:
                return (200, 208, 220, 255)  # puertita
            if v == 26 and 3 <= u <= W - 4:
                return (170, 178, 192, 255)
            return None

        P.face("l", 0.29, 0.71, 0, 0.42, 38, front)
        # los chorritos (llaves) dentro del nicho
        for xx, col in ((0.42, (220, 60, 60, 255)), (0.58, (60, 140, 230, 255))):
            tx, ty = P.p(xx, 0.71, 29)
            P.put(tx, ty, (220, 224, 230, 255))
            P.put(tx, ty + 1, col)
    # asiento del garrafón
    P.cyl(0.5, 0.5, 38, 0.15, 3, ramp("#b8c2ce"))
    # garrafón de cabeza: cuello, hombros, cuerpo con anillos y fondo redondo
    blue = ramp("#86c8f0", cool=(40, 70, 140), warm=(230, 250, 255))
    P.cyl(0.5, 0.5, 41, 0.06, 3, blue, top=False)
    P.cyl(0.5, 0.5, 44, 0.07, 4, blue, taper=2.6, top=False)
    P.cyl(0.5, 0.5, 48, 0.185, 18, blue, top=False, bands=((0.3, blue[2]), (0.62, blue[2])))
    P.cyl(0.5, 0.5, 66, 0.185, 3, blue, taper=0.75, ink=False)
    # brillo del plástico y burbujitas
    for k in range(14):
        bx, by = P.p(0.5, 0.5, 50 + k)
        P.put(bx - 6, by, (240, 252, 255, 255))
        if k % 3 == 0:
            P.put(bx - 5, by, (200, 236, 252, 255))
    for (dx, dz) in ((2, 54), (-1, 60), (3, 63), (1, 57)):
        bx, by = P.p(0.5, 0.5, dz)
        P.put(bx + dx, by, (220, 244, 255, 255))


def d_dining_round(P, back, on):
    shadow(P, 0.5, 0.5, 0.4)
    W_ = ramp(WOOD)
    P.cyl(0.5, 0.5, 0, 0.06, 22, ramp(WOOD_D), top=False)
    P.cyl(0.5, 0.5, 0, 0.18, 2, ramp(WOOD_D))
    P.cyl(0.5, 0.5, 22, 0.4, 3, W_)
    for (x, y) in ((0.34, 0.4), (0.66, 0.6)):
        cx, cy = P.p(x, y, 25)
        P.ellipse(cx, cy, 5, 2.4, (246, 242, 236, 255), (170, 166, 170, 255))
        P.ball(cx, cy - 1, 2, 1.2, ramp("#e0453a"), spec=False)
    cx, cy = P.p(0.6, 0.36, 25)
    P.cyl(0.6, 0.36, 25, 0.04, 6, ramp("#a8d8f0"))


def d_bread(P, back, on):
    shadow(P, 0.5, 0.5, 0.3)
    P.box(0.2, 0.26, 0, 0.6, 0.48, 16, ramp("#b07a44"))
    cx, cy = P.p(0.5, 0.5, 18)
    for (dx, dy, rx) in ((-4, 0, 6), (4, -1, 5), (0, -3, 6)):
        P.ball(cx + dx, cy + dy, rx, 3, ramp("#d89a4a"), spec=False)
        P.line((cx + dx - 2, cy + dy - 1), (cx + dx + 2, cy + dy - 1), ramp("#d89a4a")[1])


KITCHEN = {}  # nombre → (dibujo, se prende, se une)
for _k, _st in KSTYLES.items():
    for _kind in ("plain", "sink", "stove", "coffee", "micro"):
        KITCHEN[f"k_{_kind}_{_k}"] = (d_counter(_st, _kind), _kind in ("stove", "coffee"), _st)
    FURNI[f"k_fridge_{_k}"] = (1, 1, 92, d_kfridge(_st), False, False)
    FURNI[f"k_stool_{_k}"] = (1, 1, 40, d_kstool(_st), False, False)
FURNI.update({
    "k_jars": (1, 1, 92, d_jar_shelf, False, False),
    "k_herbs": (1, 1, 40, d_herbs, False, False),
    "k_trash": (1, 1, 40, d_trash, False, False),
    "k_water": (1, 1, 76, d_water, False, False),
    "k_dining": (1, 1, 40, d_dining_round, False, False),
    "k_bread": (1, 1, 32, d_bread, False, False),
})


def clean_joins(P, sil_, joined, inks, y_lo, y_hi, zmax):
    """Quita el contorno en los lados que tocan otra pieza (planos x=0 / x=1)"""
    ink3 = {i[:3] for i in inks}
    for dch in joined:
        band = set()
        for k in range(21):
            t = y_lo + (y_hi - y_lo) * k / 20
            for z in range(-2, zmax + 3):
                q = P.p(0.0 if dch == "x" else 1.0, t, z)
                X, Y = int(round(q[0])), int(round(q[1]))
                for dx in (-1, 0, 1):
                    band.add((X + dx, Y))
        step = 1 if dch == "x" else -1
        for (X, Y) in band:
            c = P.px.get((X, Y))
            if c is None or c[:3] not in ink3:
                continue
            if (X, Y) not in sil_:
                del P.px[(X, Y)]
                continue
            for k in range(1, 6):
                n = P.px.get((X + step * k, Y))
                if n is not None and n[:3] not in ink3:
                    P.px[(X, Y)] = n
                    break


_build_old2 = build


def build(save):  # noqa: F811
    _build_old2(save)
    # barras de cocina: frente (0) y espaldas (2), cada una sin unir, unida a la
    # izquierda, a la derecha o a los dos lados; 1 y 3 son el espejo (x ↔ y)
    swap = {"x": "y", "X": "Y"}
    for name, (fn, toggle, st) in KITCHEN.items():
        for on in ((False, True) if toggle else (False,)):
            suf = "_on" if on else ""
            for back, r in ((False, 0), (True, 2)):
                for j in ("", "x", "X", "xX"):
                    P = PI(1, 1, KH + 32)
                    fn(P, back, on)
                    sil_ = set(P.px)
                    inks = {INK} | {v for v in P.px.values() if sum(v[:3]) < 150}
                    P.outline(INK)
                    clean_joins(P, sil_, j, {INK, ramp(st["body"])[0], ramp(st["top"])[0]}, 0.0, 1.0, KH + 4)
                    im = P.image()
                    jj = f"_j{j}" if j else ""
                    save(im, f"{name}_{r}{jj}{suf}")
                    jm = "".join(swap[c] for c in j)
                    save(im.transpose(Image.FLIP_LEFT_RIGHT), f"{name}_{r + 1}" + (f"_j{''.join(sorted(jm, key='xXyY'.index))}" if j else "") + suf)
