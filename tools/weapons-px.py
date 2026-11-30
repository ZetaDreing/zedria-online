# Todas las armas (wp_<id>) en pixel art de 32×32, en diagonal: la punta arriba a la
# derecha y el mango abajo a la izquierda.
# Cada arma se arma POR PIEZAS (hoja, filo, guarda, gema, mango, bandas, remaches…).
# Cada pieza lleva su propio bisel (orilla de arriba a la izquierda brillante y de
# abajo a la derecha oscura) y una línea oscura donde toca a la pieza que va encima,
# como en las referencias. Al final, todo lleva el contorno oscuro de afuera.
# Se ejecuta DENTRO de hotel-art.py (después de las armas viejas, así las pisa).
import math as _wm

WN = 32
_OUT = (20, 12, 28, 255)


def _wmix(a, b, t):
    return tuple(int(round(a[i] * (1 - t) + b[i] * t)) for i in range(3)) + (255,)


def _ramp(col):
    """5 tonos: sombra (tirando a morado) → medio → luz (tirando a crema) → brillo"""
    c = hexc(col)[:3] if isinstance(col, str) else col[:3]
    sh = (int(c[0] * 0.3 + 18), int(c[1] * 0.25 + 10), int(c[2] * 0.4 + 36))
    return [
        _wmix(c, sh, 0.82),
        _wmix(c, sh, 0.45),
        c + (255,),
        _wmix(c, (255, 246, 220), 0.42),
        _wmix(c, (255, 255, 250), 0.78),
    ]


def _hash(x, y, k=0):
    return ((x * 73856093) ^ (y * 19349663) ^ (k * 83492791)) & 1023


class _W:
    def __init__(self):
        self.px = {}
        self.part = {}
        self.layer = 0
        self.glow = []

    # ── coordenadas ──
    def each(self):
        for y in range(WN):
            for x in range(WN):
                yield x, y, x - y, x + y - (WN - 1)

    @staticmethod
    def at(s, d):
        return int(round((s + d + WN - 1) / 2)), int(round((d - s + WN - 1) / 2))

    @staticmethod
    def sd(x, y):
        return x - y, x + y - (WN - 1)

    # ── pintar ──
    def put(self, x, y, c, pid):
        if 0 <= x < WN and 0 <= y < WN:
            self.px[(x, y)] = c
            self.part[(x, y)] = pid

    def detail(self, x, y, c):
        """Cambia el color sin cambiar de pieza (rayas, runas, brillos)"""
        if (x, y) in self.px:
            self.px[(x, y)] = c

    def detail_sd(self, s, d, c):
        self.detail(*self.at(s, d), c)

    def cut(self, x, y):
        self.px.pop((x, y), None)
        self.part.pop((x, y), None)

    def spark(self, s, d, c):
        x, y = self.at(s, d)
        self.glow.append((x, y, c))

    def shape(self, fn, R, grad=None, rim=True):
        """Pieza nueva con bisel. fn(s, d) dice qué pixeles son; grad(s, d) → tono base 1..3"""
        self.layer += 1
        pid = self.layer
        pts = [(x, y, s, d) for x, y, s, d in self.each() if fn(s, d)]
        S = {(x, y) for x, y, _, _ in pts}
        for x, y, s, d in pts:
            ul = ((x - 1, y) not in S) + ((x, y - 1) not in S)
            dr = ((x + 1, y) not in S) + ((x, y + 1) not in S)
            base = grad(s, d) if grad else 2
            if not rim:
                i = base
            elif ul and not dr:
                i = 4 if ul == 2 or base >= 2 else 3
            elif dr and not ul:
                i = 0 if dr == 2 or base <= 1 else 1
            elif ul and dr:
                i = min(3, base + 1)
            elif (x - 1, y - 1) not in S:
                i = min(4, base + 1)
            elif (x + 1, y + 1) not in S:
                i = max(0, base - 1)
            else:
                i = base
            self.put(x, y, R[i], pid)
        return S

    def ball(self, s, d, r, R):
        """Esfera (radio en unidades s/d) con luz de arriba a la izquierda"""
        self.layer += 1
        pid = self.layer
        cx, cy = (s + d + WN - 1) / 2, (d - s + WN - 1) / 2
        rp = r / 1.414
        for y in range(WN):
            for x in range(WN):
                dx, dy = x - cx, y - cy
                q = (dx * dx + dy * dy) / (rp * rp) if rp > 0 else 9
                if q <= 1.0:
                    nz = (1 - q) ** 0.5
                    lit = (-dx * 0.6 - dy * 0.7) / max(rp, 0.5) + nz * 0.55
                    c = R[4] if lit > 0.95 else R[3] if lit > 0.5 else R[2] if lit > 0.0 else R[1] if lit > -0.45 else R[0]
                    self.put(x, y, c, pid)
        return pid

    def gem(self, s, d, col, r=2.4):
        """Gema facetada con destello blanco"""
        G = _ramp(col)
        S = self.shape(lambda ss, dd: abs(ss - s) + abs(dd - d) <= r * 1.5, G,
                       grad=lambda ss, dd: 3 if (ss - s) - (dd - d) > 0 else 2 if (ss - s) - (dd - d) > -2 else 1)
        x, y = self.at(s + 0.6, d - 1.2)
        if (x, y) in S:
            self.detail(x, y, (255, 255, 255, 255))

    def rivet(self, s, d, R):
        x, y = self.at(s, d)
        self.detail(x, y, R[4])
        self.detail(x + 1, y + 1, R[0])

    # ── terminar ──
    def render(self):
        img = Image.new("RGBA", (WN, WN), (0, 0, 0, 0))
        p = img.load()
        for (x, y), c in self.px.items():
            p[x, y] = c
        # Línea oscura donde una pieza toca a otra que va encima
        for (x, y), pa in self.part.items():
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                pb = self.part.get((x + dx, y + dy))
                if pb is not None and pb > pa:
                    p[x, y] = _wmix(self.px[(x, y)], _OUT, 0.72)
                    break
        a = img.getchannel("A").load()
        out = img.copy()
        o = out.load()
        for y in range(WN):
            for x in range(WN):
                if a[x, y]:
                    continue
                if any(0 <= x + dx < WN and 0 <= y + dy < WN and a[x + dx, y + dy] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    o[x, y] = _OUT
        for (x, y, c) in self.glow:
            if 0 <= x < WN and 0 <= y < WN and not o[x, y][3]:
                o[x, y] = c
        return out


def _side(dd):
    return 3 if dd < -0.5 else 2 if dd < 1.5 else 1


def _grip(w, s0, s1, R, half=2.6, wrap=True):
    """Mango con vendas: rayas oscuras en diagonal"""
    S = w.shape(lambda s, d: s0 <= s <= s1 and abs(d) <= half, R, grad=lambda s, d: _side(d))
    if wrap:
        for (x, y) in S:
            s, d = w.sd(x, y)
            if (s - d) % 6 == 0:
                w.detail(x, y, R[0])
            elif (s - d) % 6 == 1:
                w.detail(x, y, R[3])
    return S


def _band(w, s0, s1, half, R):
    return w.shape(lambda s, d: s0 <= s <= s1 and abs(d) <= half, R, grad=lambda s, d: _side(d))


# ════════════════════ espadas y dagas ════════════════════


def sword(blade, guard="#d8a83a", grip="#5a3424", gem=None, L=34, base=-8, wid=5.0, curve=0.0, gstyle="wing", gw=11,
          fx=None, edge=None, wavy=0.0, pommel=True):
    w = _W()
    B, G, H = _ramp(blade), _ramp(guard), _ramp(grip)
    E = _ramp(edge) if edge else None
    tip = base + L
    taper = wid * 2.4

    def mid(s):
        t = (s - base) / L
        return curve * t * t * L * 0.3 + (wavy * _wm.sin(s * 0.62) * min(1, (tip - s) / 6) if wavy else 0)

    def half(s):
        return wid if s <= tip - taper else wid * max(0, tip - s) / taper

    _grip(w, base - 15, base - 3, H)
    if pommel:
        w.ball(base - 18, 0, 4.2, G)
        if gem:
            w.gem(base - 18, 0, gem, 1.2)
    S = w.shape(lambda s, d: base - 2 <= s <= tip and abs(d - mid(s)) <= half(s) + 0.01, B,
                grad=lambda s, d: 3 if d - mid(s) < -0.5 else 2 if d - mid(s) < 2 else 1)
    for (x, y) in S:
        s, d = w.sd(x, y)
        dd = round(d - mid(s))
        # Canal y lomo: línea clara pegada a una oscura, por el centro
        if base + 3 <= s <= tip - taper - 1:
            if dd == 1:
                w.detail(x, y, B[1])
            elif dd == -1:
                w.detail(x, y, B[4])
        if fx == "rust" and _hash(x, y) % 6 == 0:
            w.detail(x, y, _ramp("#8a4a24")[1 + _hash(x, y, 2) % 2])
        if fx == "facets" and 1 < abs(dd) < half(s) - 1:
            k = ((s + abs(dd)) // 4) % 2
            w.detail(x, y, (B[4] if k else B[3]) if dd < 0 else (B[2] if k else B[1]))
        if fx == "stars" and _hash(x, y, 5) % 8 == 0 and 1 < abs(dd) < half(s) - 1:
            w.detail(x, y, (255, 255, 255, 255) if _hash(x, y, 6) % 2 else _ramp("#8ae0ff")[3])
        if fx == "runes" and dd == 0 and s % 4 == 0 and base + 3 < s < tip - taper:
            w.detail(x, y, _ramp(edge or "#c45aff")[4])
    # Filo (pieza aparte): el borde de abajo a la derecha
    if E:
        w.shape(lambda s, d: base + 1 <= s <= tip and half(s) - 1.6 < d - mid(s) <= half(s) + 0.01, E, grad=lambda s, d: 3)
    if fx == "chips":
        for k, s0 in enumerate((base + 7, base + 15)):
            x, y = w.at(s0, mid(s0) + half(s0))
            w.cut(x, y)
    # Guarda
    gs = base - 2
    if gstyle in ("bar", "cross"):
        w.shape(lambda s, d: gs - 2 <= s <= gs + 1 and abs(d) <= gw, G, grad=lambda s, d: 3 if s >= gs else 2)
        if gstyle == "bar":
            for side in (-1, 1):
                w.ball(gs - 0.5, side * (gw + 1), 3.0, G)
    elif gstyle == "wing":
        def wing(s, d):
            k = abs(d) / gw
            lo = gs - 2 + k * k * 8
            return k <= 1 and lo <= s <= lo + 3.4
        w.shape(wing, G, grad=lambda s, d: 3 if d < 0 else 2)
        for side in (-1, 1):
            w.ball(gs + 8, side * gw, 2.6, G)
    elif gstyle == "spike":
        def spk(s, d):
            k = abs(d)
            if gs - 2 <= s <= gs + 1 and k <= gw:
                return True
            return gw - 3 <= k <= gw and gs <= s <= gs + 2 + (k - gw + 3) * 2.2
        w.shape(spk, G, grad=lambda s, d: 3 if d < 0 else 2)
    elif gstyle == "bone":
        w.shape(lambda s, d: gs - 1 <= s <= gs + 1 and abs(d) <= gw - 2, G, grad=lambda s, d: 3 if d < 0 else 2)
        for side in (-1, 1):
            w.ball(gs, side * (gw - 2), 3.6, G)
    if gstyle in ("bar", "wing", "spike"):
        w.shape(lambda s, d: abs(s - gs) * 0.9 + abs(d) * 0.7 <= 4.2, G, grad=lambda s, d: 3 if s - d > 0 else 2)
        if gem:
            w.gem(gs, 0, gem, 1.8)
    if fx in ("facets", "stars"):
        for (s, d) in ((tip - 3, -8), (tip - 13, 9), (base + 9, -9), (tip + 3, 3)):
            w.spark(s, d, B[4])
    return w.render()


def dagger(blade, guard="#c8a040", grip="#4a2e1c", gem=None, curve=0.0, L=27, wid=4.4, gstyle="wing", gw=9, **kw):
    return sword(blade, guard, grip, gem, L=L, base=0, wid=wid, curve=curve, gstyle=gstyle, gw=gw, **kw)


# ════════════════════ hachas ════════════════════


def axe(body, edge, haft="#6a4228", metal="#8a6a4a", double=False, gem=None, fx=None):
    w = _W()
    B, E, H, M = _ramp(body), _ramp(edge), _ramp(haft), _ramp(metal)
    C = 6
    w.shape(lambda s, d: -30 <= s <= 22 and abs(d) <= 2.3, H, grad=lambda s, d: _side(d))
    _grip(w, -27, -14, _ramp("#4a2e1c"), half=2.8)
    w.ball(-29, 0, 3.0, M)
    reach = 22 if not double else 19

    def outer(s):
        return reach - ((s - C + 1) / 14.0) ** 2 * 7

    def blade(s, d, side):
        e = d * side
        if not 3 <= e <= outer(s):
            return False
        t = max(0, e - 3) / (reach - 3)
        # media luna: el cuerno de abajo baja más que el de arriba
        up = 3.5 + t ** 1.6 * 10
        down = 3.5 + t ** 1.4 * 15
        return -down <= s - C <= up

    for side in ((1, -1) if double else (1,)):
        S = w.shape(lambda s, d, side=side: blade(s, d, side), B, grad=lambda s, d: 3 if (s - C) > 2 else 2 if (s - C) > -3 else 1)
        for (x, y) in S:
            s, d = w.sd(x, y)
            if fx == "frost" and _hash(x, y, 3) % 7 == 0:
                w.detail(x, y, B[4])
            if fx == "lava" and ((s * 2 + d * side) % 9 == 0 or (s - d * side * 2) % 11 == 0):
                w.detail(x, y, E[3])
        # Filo: banda ancha y brillante en la curva de afuera
        w.shape(lambda s, d, side=side: blade(s, d, side) and d * side > outer(s) - 3.2, E, grad=lambda s, d: 3)
        # Emblema calado
        w.shape(lambda s, d, side=side: abs(s - C + 1) + abs(d * side - 11) * 0.8 <= 1.2, _ramp("#2a1e2e"), rim=False, grad=lambda s, d: 1)
    if not double:
        def spike(s, d):
            e = -d
            if not 3 <= e <= 12:
                return False
            c = C + (e - 3) * 0.55 + ((e - 3) / 9) ** 2 * 3
            return abs(s - c) <= 3.2 * (1 - (e - 3) / 10)
        w.shape(spike, M, grad=lambda s, d: 3 if s > C else 2)
    w.shape(lambda s, d: C - 6 <= s <= C + 6 and abs(d) <= 3.6, M, grad=lambda s, d: _side(d))
    for k in (C - 4, C + 4):
        w.rivet(k, 0, M)
    _band(w, C - 8, C - 7, 3.0, M)
    w.shape(lambda s, d: 22 < s <= 29 and abs(d) <= 3.2 * (29 - s) / 7 + 0.4, E, grad=lambda s, d: 3 if d < 0 else 2)
    if gem:
        w.gem(C, 0, gem, 1.6)
    return w.render()


# ════════════════════ martillos, mazos y garrote ════════════════════


def hammer(head, plate, haft="#6a4228", band="#c8a040", gem=None, emblem=None, spike=True):
    w = _W()
    B, P, H, A = _ramp(head), _ramp(plate), _ramp(haft), _ramp(band)
    hs, he, hw = 7, 18, 12
    w.shape(lambda s, d: -30 <= s <= hs + 1 and abs(d) <= 2.3, H, grad=lambda s, d: _side(d))
    _grip(w, -27, -14, _ramp("#4a2e1c"), half=2.8)
    w.ball(-29, 0, 3.0, A)
    _band(w, hs - 3, hs - 1, 3.6, A)
    if spike:
        w.shape(lambda s, d: he < s <= he + 7 and abs(d) <= 3.6 * (he + 7 - s) / 7 + 0.3, A, grad=lambda s, d: 3 if d < 0 else 2)
    w.shape(lambda s, d: hs <= s <= he and abs(d) <= hw - 2, B, grad=lambda s, d: 3 if s > (hs + he) / 2 + 2 else 2 if s > hs + 2 else 1)
    for side in (-1, 1):
        w.shape(lambda s, d, side=side: hs - 1 <= s <= he + 1 and hw - 3 <= d * side <= hw + 1, P, grad=lambda s, d, side=side: 3 if side < 0 else 1)
    w.shape(lambda s, d: hs <= s <= he and abs(d) <= 3.2, A, grad=lambda s, d: _side(d))
    for k in (hs + 2, he - 2):
        for dd in (-6, 6):
            w.rivet(k, dd, B)
    if emblem == "sun":
        Y = _ramp("#ffd04a")
        for a in range(0, 360, 45):
            r = _wm.radians(a)
            w.detail_sd((hs + he) / 2 + _wm.cos(r) * 5, _wm.sin(r) * 5, Y[4])
    if gem:
        w.gem((hs + he) / 2, 0, gem, 2.0)
    return w.render()


def mace(head, haft="#4a3a32", band="#6a7488", gem=None, fx=None):
    w = _W()
    B, H, A = _ramp(head), _ramp(haft), _ramp(band)
    m, r = 15, 8.5
    w.shape(lambda s, d: -30 <= s <= m and abs(d) <= 2.3, H, grad=lambda s, d: _side(d))
    _grip(w, -27, -14, _ramp("#3a2a2a"), half=2.8)
    w.ball(-29, 0, 3.0, A)
    for ang in (0, 50, 100, -50, -100, 150, -150):
        a = _wm.radians(ang)
        cs, cd = _wm.cos(a), _wm.sin(a)

        def spk(s, d, cs=cs, cd=cd):
            u = (s - m) * cs + d * cd
            v = -(s - m) * cd + d * cs
            return r - 1 <= u <= r + 6 and abs(v) <= 3.2 * (r + 6 - u) / 7
        w.shape(spk, A, grad=lambda s, d: 3 if d < 0 else 2)
    w.ball(m, 0, r + 1, B)
    if fx == "lava":
        for x, y, s, d in w.each():
            if (s - m) ** 2 + d * d < (r - 1) ** 2 and ((s * 3 + d) % 8 == 0 or (s - d * 2) % 10 == 0):
                w.detail(x, y, _ramp("#ffc84a")[3])
    _band(w, m - r - 3, m - r - 1, 3.8, A)
    if gem:
        w.gem(m, 0, gem, 2.2)
    return w.render()


def club():
    w = _W()
    W, D, M = _ramp("#a8743e"), _ramp("#6a4228"), _ramp("#a8b0bc")

    def half(s):
        return 2.4 + max(0, s + 8) / 30 * 6.5

    w.shape(lambda s, d: -30 <= s <= 22 and abs(d) <= half(s) and not (s > 17 and (s - 17) ** 2 / 25 + d * d / half(17) ** 2 > 1), W,
            grad=lambda s, d: 3 if d < -1 else 2 if d < 3 else 1)
    _grip(w, -28, -13, _ramp("#5a3a22"), half=3.0)
    for (s, d) in ((2, 3), (12, -4)):
        w.shape(lambda ss, dd, s=s, d=d: (ss - s) ** 2 / 4 + (dd - d) ** 2 / 3 <= 1, D, grad=lambda s, d: 1, rim=False)
    for (s, d) in ((8, -5), (10, 5), (15, 0), (17, -6), (19, 5), (4, 1)):
        w.ball(s, d, 1.8, M)
    return w.render()


# ════════════════════ arcos ════════════════════


def bow(limb, grip="#5a3424", tipc="#d8b070", string="#ece4d2", fx=None):
    w = _W()
    B, H, T = _ramp(limb), _ramp(grip), _ramp(tipc)
    R = 27

    def curve(s):
        a = abs(s) / R
        c = -15 * (1 - a * a)
        if abs(s) > 19:
            c += ((abs(s) - 19) / 8) ** 2 * 5
        return c

    def half(s):
        return 3.0 - abs(s) / R * 1.6

    w.layer += 1
    for x, y, s, d in w.each():
        if abs(s) <= R - 3 and d == 3:
            w.put(x, y, hexc(string), w.layer)
    if fx == "flame":
        F = _ramp("#ffb43a")
        w.shape(lambda s, d: abs(s) <= R - 4 and half(s) < curve(s) - d <= half(s) + 4.2 - ((abs(s) * 3 + int(abs(d))) % 5) * 0.7, F,
                grad=lambda s, d: 3 if curve(s) - d < half(s) + 2 else 2, rim=False)
    if fx == "frost":
        for s0 in (-14, -6, 6, 14):
            w.shape(lambda s, d, s0=s0: 0 <= curve(s0) - half(s0) - d <= 6 and abs(s - s0) <= 2.2 - (curve(s0) - half(s0) - d) * 0.3,
                    _ramp("#e0f8ff"), grad=lambda s, d: 3)
    w.shape(lambda s, d: abs(s) <= R and abs(d - curve(s)) <= half(s), B, grad=lambda s, d: 3 if d < curve(s) else 2)
    for sg in (-1, 1):
        w.shape(lambda s, d, sg=sg: s * sg >= R - 5 and abs(s) <= R + 1 and abs(d - curve(s)) <= half(s) + 1, T, grad=lambda s, d: 3)
        w.ball(sg * (R - 6), curve(R - 6), 2.4, T)
    S = w.shape(lambda s, d: abs(s) <= 5 and abs(d - curve(s)) <= 3.8, H, grad=lambda s, d: 3 if d < curve(s) else 2)
    for (x, y) in S:
        s, d = w.sd(x, y)
        if (s + d) % 4 == 0:
            w.detail(x, y, H[0])
    w.shape(lambda s, d: 6 <= abs(s) <= 7 and abs(d - curve(s)) <= 4, T, grad=lambda s, d: 3 if d < curve(s) else 2)
    if fx == "flame":
        for (s, d) in ((-10, -25), (4, -24), (16, -16), (-20, -14)):
            w.spark(s, d, _ramp("#ffe07a")[4])
    return w.render()


# ════════════════════ bastones y orbes ════════════════════


def staff(shaft, metal, gem, style):
    w = _W()
    H, M, G = _ramp(shaft), _ramp(metal), _ramp(gem)
    top = 12
    w.shape(lambda s, d: -30 <= s <= top and abs(d) <= 2.3, H, grad=lambda s, d: _side(d))
    _grip(w, -22, -12, _ramp("#3a2a2a"), half=2.8)
    w.ball(-29, 0, 3.2, M)
    for k in (-24, -10, 2):
        _band(w, k, k + 1, 3.4, M)
    if style == "roble":
        c = 19
        for side in (-1, 1):
            def branch(s, d, side=side):
                r = ((s - c) ** 2 + d * d) ** 0.5
                th = _wm.degrees(_wm.atan2(d * side, s - c))
                return 7 <= r <= 9.6 and 45 <= th <= 165
            w.shape(branch, H, grad=lambda s, d: 3 if d < 0 else 1)
        L = _ramp("#5ac86a")
        for (s, d) in ((9, -9), (10, 9), (26, -9)):
            w.shape(lambda ss, dd, s=s, d=d: ((ss - s) * 0.7 + (dd - d) * 0.7) ** 2 / 20 + ((ss - s) * 0.7 - (dd - d) * 0.7) ** 2 / 5 <= 1, L,
                    grad=lambda ss, dd: 2)
        w.ball(c, 0, 7, G)
        w.spark(c + 9, -12, G[4])
    elif style == "luna":
        c = 19
        w.shape(lambda s, d: ((s - c) ** 2 + d * d) <= 12 ** 2 and ((s - c - 4.5) ** 2 + (d + 1) ** 2) > 9.5 ** 2 and s > 8, M,
                grad=lambda s, d: 3 if d < 0 else 2)
        for a in (130, 160, 200, 230):
            r = _wm.radians(a)
            w.detail_sd(c + _wm.cos(r) * 10, _wm.sin(r) * 10, M[0])
        w.shape(lambda s, d: top <= s <= c - 2 and abs(d) <= 2.3, M, grad=lambda s, d: _side(d))
        w.gem(c, 0, gem, 3.0)
        for (s, d) in ((c + 9, -9), (c + 9, 9)):
            w.gem(s, d, gem, 1.0)
    elif style == "cristal":
        for (cs, cd, L, wd, lean) in ((11, -6, 12, 3.2, -0.45), (11, 6, 12, 3.2, 0.45), (12, 0, 18, 4.4, 0)):
            def shard(s, d, cs=cs, cd=cd, L=L, wd=wd, lean=lean):
                t = (s - cs) / L
                if not 0 <= t <= 1:
                    return False
                c0 = cd + t * L * lean
                h = wd * (1 if t < 0.6 else (1 - t) / 0.4)
                return abs(d - c0) <= h
            w.shape(shard, G, grad=lambda s, d, cd=cd, cs=cs, lean=lean: 3 if d - (cd + (s - cs) * lean) < 0 else 1)
        for side in (-1, 1):
            w.shape(lambda s, d, side=side: top - 1 <= s <= top + 6 and 2 <= d * side <= 6 - (s - top) * 0.3, M, grad=lambda s, d: 3 if d < 0 else 1)
        _band(w, top - 2, top, 5, M)
        for (s, d) in ((31, -2), (26, 11), (24, -12)):
            w.spark(s, d, G[4])
    elif style == "estelar":
        c = 17
        for side in (-1, 1):
            for (ln, off) in ((15, 0), (12, 3), (8, 6)):
                def feather(s, d, ln=ln, off=off, side=side):
                    e = d * side
                    if not 3 <= e <= ln:
                        return False
                    lo = c - 4 - off + (e - 3) * 0.55
                    return lo <= s <= lo + 4 - (e - 3) * 0.12
                w.shape(feather, M, grad=lambda s, d, side=side: 3 if side < 0 else 2)
        w.shape(lambda s, d: abs(s - c) + abs(d) * 2.6 <= 12 or abs(d) + abs(s - c) * 2.6 <= 10, G,
                grad=lambda s, d: 3 if (s - c) - d > 0 else 2 if (s - c) - d > -4 else 1)
        w.gem(c, 0, "#ffffff", 1.6)
        for (s, d) in ((30, -1), (24, -13), (25, 12), (8, -14)):
            w.spark(s, d, (255, 246, 190, 255))
    return w.render()


def orb(core, metal, swirl):
    w = _W()
    C, M, S = _ramp(core), _ramp(metal), _ramp(swirl)
    m, r = 8, 12.5
    _grip(w, -30, -9, _ramp("#3a2a3a"), half=2.8)
    w.ball(-30, 0, 3.0, M)
    _band(w, -18, -17, 3.4, M)
    w.shape(lambda s, d: -10 <= s <= -4 and abs(d) <= 6 + (s + 10) * 0.6, M, grad=lambda s, d: 3 if s > -6 else 2 if d < 0 else 1)
    w.ball(m, 0, r, C)
    for x, y, s, d in w.each():
        rr = ((s - m) ** 2 + d * d) ** 0.5
        th = _wm.atan2(d, s - m)
        if rr < r - 2.5:
            if (th * 2.0 + rr * 0.5) % (2 * _wm.pi) < 0.7:
                w.detail(x, y, S[3])
            if rr < 3.2:
                w.detail(x, y, S[4] if rr < 1.8 else S[3])
    for side in (-1, 1):
        def claw(s, d, side=side):
            t = (s + 6) / 15
            if not 0 <= t <= 1:
                return False
            cd = side * (r - 1 - t * t * 5 + t * 2)
            return abs(d - cd) <= 2.6 * (1 - t * 0.7)
        w.shape(claw, M, grad=lambda s, d, side=side: 3 if side < 0 else 1)
    w.gem(-7, 0, swirl, 1.6)
    w.spark(m + 10, -11, (255, 255, 255, 255))
    w.spark(m + 14, 4, S[4])
    return w.render()


# ════════════════════ guadañas ════════════════════


def scythe(blade, edge, shaft="#3a2a3a", metal="#c8a040", gem=None, fx=None):
    w = _W()
    B, E, H, M = _ramp(blade), _ramp(edge), _ramp(shaft), _ramp(metal)
    w.shape(lambda s, d: -30 <= s <= 22 and abs(d) <= 2.3, H, grad=lambda s, d: _side(d))
    _grip(w, -27, -16, _ramp("#2a1e24"), half=2.8)
    w.ball(-29, 0, 3, M)
    w.shape(lambda s, d: -3 <= s <= -1 and -2 <= d <= 9, M, grad=lambda s, d: 3 if s > -2 else 1)
    cs, R, tmax = 0.0, 24.5, _wm.radians(122)

    def wd(th):
        return 13 * (1 - th / tmax) ** 0.6 + 0.8

    def polar(s, d):
        return ((s - cs) ** 2 + d * d) ** 0.5, _wm.atan2(-d, s - cs)

    def blade(s, d):
        rr, th = polar(s, d)
        return 0 <= th <= tmax and R - wd(th) <= rr <= R

    w.shape(blade, B, grad=lambda s, d: 3 if polar(s, d)[0] > R - 3 else 2)
    if fx == "spikes":
        for a in (30, 58, 86):
            t = _wm.radians(a)
            c1, c2 = _wm.cos(t), -_wm.sin(t)
            w.shape(lambda s, d, c1=c1, c2=c2: R - 1 <= (s - cs) * c1 + d * c2 <= R + 4.5 and abs(-(s - cs) * c2 + d * c1) <= 2.6 * (R + 4.5 - ((s - cs) * c1 + d * c2)) / 5.5, B,
                    grad=lambda s, d: 3)
    # Filo: el borde de adentro (el que corta)
    w.shape(lambda s, d: blade(s, d) and polar(s, d)[0] <= R - wd(polar(s, d)[1]) + 2.2, E, grad=lambda s, d: 3)
    if fx == "souls":
        for (s, d) in ((6, -12), (-4, -10), (12, -6)):
            w.spark(s, d, E[4])
    w.shape(lambda s, d: 17 <= s <= 24 and abs(d) <= 4, M, grad=lambda s, d: _side(d))
    w.rivet(18, -2, M)
    if gem:
        w.gem(21, 0, gem, 1.8)
    return w.render()


# ════════════════════ laúdes ════════════════════


def lute(body, top, trim="#f0d8a0", wood="#5a3a22", gem=None, inlay=None):
    w = _W()
    B, T, K, H = _ramp(body), _ramp(top), _ramp(trim), _ramp(wood)

    def pear(s, d, k=1.0):
        q1 = ((s + 12) / (15.0 * k)) ** 2 + (d / (14.0 * k)) ** 2
        q2 = ((s - 1) / (9.0 * k)) ** 2 + (d / (9.0 * k)) ** 2
        return min(q1, q2 * 1.05) <= 1

    w.shape(lambda s, d: 4 <= s <= 22 and abs(d) <= 2.6, H, grad=lambda s, d: _side(d))
    w.shape(lambda s, d: 22 < s <= 30 and -2.5 <= d - (s - 22) * 0.7 <= 3.5, H, grad=lambda s, d: 3 if d - (s - 22) * 0.7 < 0.5 else 2)
    for k in (24, 27, 30):
        w.ball(k, -4.5 + (k - 22) * 0.7, 1.6, K)
        w.ball(k, 6.5 + (k - 22) * 0.7, 1.6, K)
    w.shape(pear, B, grad=lambda s, d: 2 if d < 0 else 1)
    w.shape(lambda s, d: pear(s, d, 0.84), T, grad=lambda s, d: 3 if (s + 8) - d > 6 else 2 if (s + 8) - d > -10 else 1)
    w.shape(lambda s, d: (s + 5) ** 2 + d * d <= 26, K, grad=lambda s, d: 3 if s + 5 - d > 0 else 2)
    w.shape(lambda s, d: (s + 5) ** 2 + d * d <= 11, _ramp("#2a1418"), rim=False, grad=lambda s, d: 1)
    w.shape(lambda s, d: -21 <= s <= -19 and abs(d) <= 6, H, grad=lambda s, d: 2)
    for x, y, s, d in w.each():
        if s in (8, 12, 16, 20) and abs(d) <= 2 or s in (9, 13, 17, 21) and abs(d) <= 2:
            if (x, y) in w.px and w.px[(x, y)] in H:
                w.detail(x, y, K[3] if s % 4 == 0 else H[0])
    for x, y, s, d in w.each():
        if -20 <= s <= 23 and d in (-1, 1) and (s + 5) ** 2 + d * d > 26:
            w.detail(x, y, (246, 238, 222, 255))
    if inlay:
        I = _ramp(inlay)
        for (s, d) in ((-14, -8), (-14, 8), (-18, 0)):
            w.detail_sd(s, d, I[3])
    if gem:
        w.gem(25, 3.6, gem, 1.2)
    return w.render()


# ════════════════════ puños / guanteletes ════════════════════


def fist(metal, cuff, gem=None, claws=None, trim=None):
    w = _W()
    M, C = _ramp(metal), _ramp(cuff)
    Tm = _ramp(trim or metal)
    w.shape(lambda s, d: -24 <= s <= -6 and abs(d) <= 8 + (-6 - s) * 0.12, C, grad=lambda s, d: _side(d))
    for k in (-24, -9):
        _band(w, k, k + 2, 8 + (-6 - k) * 0.12 + 1, Tm)
    for dd in (-5, 0, 5):
        w.rivet(-16, dd, C)
    w.shape(lambda s, d: -7 <= s <= 7 and abs(d) <= 9 and not (s > 4 and abs(d) > 8), M, grad=lambda s, d: 3 if d < -3 else 2 if d < 4 else 1)
    w.shape(lambda s, d: -4 <= s <= 7 and -14 <= d <= -8 and not (s > 4 and d < -12), M, grad=lambda s, d: 3)
    for k, cd in enumerate((-6.6, -2.2, 2.2, 6.6)):
        for (a, b) in ((6, 11), (12, 16 - abs(k - 1.5) * 0.8)):
            w.shape(lambda s, d, a=a, b=b, cd=cd: a <= s <= b and abs(d - cd) <= 2.0, M, grad=lambda s, d: 3 if s > 10 else 2)
    w.shape(lambda s, d: 4 <= s <= 6 and abs(d) <= 9.5, Tm, grad=lambda s, d: 3 if d < 0 else 2)
    for cd in (-6.6, -2.2, 2.2, 6.6):
        w.rivet(5, cd, Tm)
    if claws:
        K = _ramp(claws)
        for cd in (-6.6, 0, 6.6):
            w.shape(lambda s, d, cd=cd: 14 <= s <= 30 and abs(d - cd - ((s - 14) / 16) ** 2 * 5) <= 1.8 * (30 - s) / 16 + 0.4, K,
                    grad=lambda s, d: 3)
    if gem:
        w.gem(-1, 1, gem, 2.4)
    return w.render()


# ════════════════════ todas las armas ════════════════════

ALL_WEAPONS = {
    # Espadas y dagas
    "espada_oxidada": lambda: sword("#9a8a72", "#6a5a4a", "#5a3a22", None, wid=4.6, gstyle="cross", gw=9, fx="rust"),
    "daga_cobre": lambda: dagger("#e0904a", "#8a5a34", "#4a2e1c", None, gstyle="bar", gw=7),
    "garrote": club,
    "espada_acero": lambda: sword("#c0ccdc", "#4a6a9a", "#3a2e4a", "#5ab0ff", wid=5.2, gstyle="wing", gw=11, edge="#eef4fa"),
    "daga_hueso": lambda: dagger("#efe6cf", "#d8ccb0", "#6a4a3a", None, curve=-0.4, gstyle="bone", gw=8, fx="chips"),
    "mazo_hierro": lambda: mace("#9aa6b8"),
    "espada_cristal": lambda: sword("#8ae0f8", "#e0b040", "#3a4a6a", "#ff6ab0", wid=5.6, gstyle="wing", gw=12, fx="facets"),
    "daga_hielo": lambda: dagger("#b8ecff", "#5a9ad0", "#2a3a5a", "#ffffff", L=29, gstyle="spike", gw=8, fx="facets"),
    "espada_obsidiana": lambda: sword("#4a3a6a", "#2a2238", "#1e1828", "#c45aff", wid=5.6, gstyle="spike", gw=11, fx="runes", edge="#8a6ac8"),
    "mazo_lava": lambda: mace("#4a3434", "#2a1e1e", "#e0602a", gem="#ffd23a", fx="lava"),
    "daga_dragon": lambda: dagger("#c83a34", "#ffc84a", "#2a1a1a", "#ffd23a", L=29, wid=4.8, wavy=1.4, gstyle="wing", gw=10, edge="#ffb43a"),
    "espada_galaxia": lambda: sword("#3a2a7a", "#ffd04a", "#2a1e3a", "#5ae0ff", wid=6, gstyle="wing", gw=13, fx="stars", edge="#c88aff"),
    # Hachas
    "hacha_bronce": lambda: axe("#b87a40", "#e8b878", "#6a4228", "#8a5a34"),
    "hacha_guerra": lambda: axe("#8a96a8", "#e0e8f0", "#3a2e4a", "#5a5a6a", gem="#e04848"),
    "hacha_escarcha": lambda: axe("#6ab8e0", "#e0f8ff", "#2a3a5a", "#c8d8e8", double=True, gem="#ffffff", fx="frost"),
    "hacha_volcan": lambda: axe("#4a3434", "#ff8a3a", "#2a1e1e", "#c8843a", double=True, gem="#ffe07a", fx="lava"),
    # Martillos
    "martillo_madera": lambda: hammer("#c8a060", "#8a6a3a", "#6a4228", "#7a5a3a", spike=False),
    "martillo_plata": lambda: hammer("#c8ccd8", "#8a92a8", "#4a4a5a", "#e0e4ee", gem="#5ab0ff"),
    "martillo_aurora": lambda: hammer("#f0e0a8", "#ff9ac8", "#6a4228", "#ffffff", gem="#ff6ab0"),
    "martillo_sol": lambda: hammer("#e08a2a", "#ffd04a", "#4a2e1c", "#ffe07a", gem="#e0453a", emblem="sun"),
    # Arcos
    "arco_corto": lambda: bow("#a87a4a", "#5a3424", "#d8b070"),
    "arco_largo": lambda: bow("#7a5a34", "#3a2a1a", "#e8d8a0"),
    "arco_glaciar": lambda: bow("#7ac0e0", "#2a3a5a", "#ffffff", fx="frost"),
    "arco_fenix": lambda: bow("#d04a2a", "#5a2a1a", "#ffe07a", fx="flame"),
    # Bastones
    "baston_roble": lambda: staff("#7a5030", "#a8743e", "#7ae0a0", "roble"),
    "baston_arcano": lambda: staff("#3a2a5a", "#e0b040", "#b07aff", "luna"),
    "baston_escarcha": lambda: staff("#2a3a5a", "#a8c0d8", "#a8ecff", "cristal"),
    "baston_estelar": lambda: staff("#2a1e3a", "#ffd04a", "#e06aff", "estelar"),
    # Orbes
    "orbe_cristal": lambda: orb("#a8d0f0", "#c8c8d8", "#ffffff"),
    "orbe_brasas": lambda: orb("#e05a2a", "#5a3a34", "#ffe07a"),
    "orbe_tormenta": lambda: orb("#4a4ad0", "#d8a83a", "#fff07a"),
    "orbe_elemental": lambda: orb("#2aa080", "#e0b040", "#ff8a3a"),
    # Guadañas
    "guadana_hueso": lambda: scythe("#d8ccb0", "#fff4dc", "#5a4a3a", "#b8a888"),
    "guadana_sombra": lambda: scythe("#5a4a7a", "#b89ae0", "#2a1e3a", "#6a4a8a", "#c45aff"),
    "guadana_almas": lambda: scythe("#3a7a6a", "#9affd0", "#1e2a24", "#c8d0dc", "#7affc8", fx="souls"),
    "guadana_muerte": lambda: scythe("#5a2a6a", "#e070ff", "#1e1428", "#e0453a", "#ff3048", fx="spikes"),
    # Laúdes
    "laud_viejo": lambda: lute("#7a4a2a", "#c89058", "#e8d0a0"),
    "laud_plata": lambda: lute("#5a5a6a", "#d8dce8", "#ffffff", "#4a4a5a", gem="#5ab0ff"),
    "laud_sirena": lambda: lute("#2a6a7a", "#7ad8e0", "#e0f6ff", "#2a4a5a", gem="#ff8ac8", inlay="#ff8ac8"),
    "laud_dorado": lambda: lute("#8a4a1a", "#ffd04a", "#fff0a0", "#6a4228", gem="#e0453a", inlay="#e0453a"),
    # Puños
    "punos_cuero": lambda: fist("#c89a6a", "#6a4a2a", trim="#8a6a4a"),
    "punos_hierro": lambda: fist("#a8b4c4", "#4a4a5a", "#e04848", trim="#d8dce8"),
    "punos_tigre": lambda: fist("#ffb43a", "#3a2a1a", None, "#f0ece0", trim="#5a3a1a"),
    "punos_dragon": lambda: fist("#c83a34", "#2a1a1a", "#ffd23a", "#ffd23a", trim="#ffc84a"),
}
for _wid, _fn in ALL_WEAPONS.items():
    save(_fn(), f"wp_{_wid}")
print("armas listas")
