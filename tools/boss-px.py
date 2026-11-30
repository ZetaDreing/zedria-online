# Jefes de la mina (uno por zona) y los pilares de sus arenas.
# Cada jefe es una bestia encorvada hecha de bloques de roca facetados (cada
# cara con su luz: arriba a la izquierda claro, abajo a la derecha oscuro),
# con grietas, musgo/nieve/ceniza encima, cristales en la espalda y garras de
# cristal. Se dibuja a 1x y se guarda al doble con Scale2x (pxkit).
# Cuadros: 0 y 1 caminar, 2 preparando un golpe (brazos arriba), 3 aturdido.
# Miran a la izquierda (el juego los voltea). Se ejecuta DENTRO de hotel-art.py.
import math as _bm
import random as _br

BW, BH = 80, 80  # lienzo a 1x
OY = 6  # margen de arriba (los brazos suben en el golpe)
GROUND = 77


def _bramp(col, n=6):
    """De oscuro (frío) a claro (cálido)"""
    c = hexc(col)[:3]
    out = []
    for k in range(n):
        t = k / (n - 1)
        if t < 0.5:
            out.append(_mix((20, 18, 34), c, 0.3 + t * 1.4))
        else:
            out.append(_mix(c, (255, 248, 230), (t - 0.5) * 0.9))
    return out


def _pal(*cols):
    return [hexc(c) for c in cols]


_LX, _LY = -0.62, -0.78  # de dónde viene la luz


class _Canvas:
    def __init__(self):
        self.img = Image.new("RGBA", (BW, BH), (0, 0, 0, 0))
        self.p = self.img.load()
        # qué hay en cada pixel: 0 nada, 1 roca, 2 cristal, 3 brillo
        self.kind = [[0] * BH for _ in range(BW)]

    def put(self, x, y, c, k=1):
        if 0 <= x < BW and 0 <= y < BH:
            self.p[x, y] = c
            self.kind[x][y] = k

    def chunk(self, cx, cy, rx, ry, R, seed, nv=7, dark=0, edge=True):
        """Bloque de roca facetado: un polígono con caras que reciben la luz distinto"""
        rnd = _br.Random(seed)
        cy += OY
        a0 = rnd.random() * 6.28
        verts = []
        for k in range(nv):
            a = a0 + k * 6.283 / nv + rnd.uniform(-0.25, 0.25)
            f = rnd.uniform(0.82, 1.08)
            verts.append((a, rx * f, ry * f))
        verts.sort()
        pts = [(cx + _bm.cos(a) * fx, cy + _bm.sin(a) * fy) for a, fx, fy in verts]
        mask = Image.new("L", (BW, BH), 0)
        ImageDraw.Draw(mask).polygon(pts, fill=255)
        m = mask.load()
        n = len(pts)
        # normal de cada cara (borde del polígono)
        norms = []
        for k in range(n):
            (x0, y0), (x1, y1) = pts[k], pts[(k + 1) % n]
            mx, my = (x0 + x1) / 2 - cx, (y0 + y1) / 2 - cy
            l = _bm.hypot(mx, my) or 1
            norms.append((mx / l, my / l, _bm.atan2(my, mx)))
        top = len(R) - 1
        for y in range(max(0, int(cy - ry - 2)), min(BH, int(cy + ry + 3))):
            for x in range(max(0, int(cx - rx - 2)), min(BW, int(cx + rx + 3))):
                if m[x, y] < 128:
                    continue
                dx, dy = x - cx, y - cy
                d = _bm.hypot(dx / max(1, rx), dy / max(1, ry))
                # cara más cercana por ángulo
                ang = _bm.atan2(dy, dx)
                best = min(range(n), key=lambda k: abs(((ang - norms[k][2] + 3.1416) % 6.2832) - 3.1416))
                nx, ny, _ = norms[best]
                lit = -(nx * _LX + ny * _LY)  # -1..1
                if d < 0.5:
                    # la cara de enfrente (plana)
                    idx = 3 if cy < 48 + OY else 2
                    if lit > 0.3 and d > 0.36:
                        idx += 1
                else:
                    idx = 2 + round(lit * 2.4)
                # (sin motas al azar: el tono lo deciden solo las caras)
                idx -= dark
                if edge and d > 0.9 and lit < 0.2:
                    idx -= 1
                self.put(x, y, R[max(0, min(top, idx))])
        # contorno oscuro dentro (para separar los bloques)
        if edge:
            for k in range(n):
                (x0, y0), (x1, y1) = pts[k], pts[(k + 1) % n]
                if norms[k][1] > -0.2 or norms[k][0] > 0.4:
                    steps = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
                    for s in range(steps + 1):
                        t = s / max(1, steps)
                        X, Y = int(round(x0 + (x1 - x0) * t)), int(round(y0 + (y1 - y0) * t))
                        if 0 <= X < BW and 0 <= Y < BH and m[min(BW - 1, max(0, X)), min(BH - 1, max(0, Y))] > 0:
                            self.put(X, Y, R[0])
        return pts

    def crack(self, x, y, n, col, glow=None, seed=0):
        rnd = _br.Random(seed)
        y += OY
        for _ in range(n):
            if 0 <= x < BW and 0 <= y < BH and self.kind[x][y] == 1:
                self.put(x, y, col)
                if glow:
                    self.put(x, y, glow, 3)
            x += rnd.choice((-1, 0, 1))
            y += rnd.choice((0, 1, 1))

    def shard(self, bx, by, tx, ty, w, C):
        """Cristal: de la base (bx,by) a la punta (tx,ty)"""
        by += OY
        ty += OY
        ang = _bm.atan2(ty - by, tx - bx)
        px, py = -_bm.sin(ang) * w, _bm.cos(ang) * w
        pts = [(bx + px, by + py), (tx, ty), (bx - px, by - py)]
        lay = Image.new("L", (BW, BH), 0)
        ImageDraw.Draw(lay).polygon(pts, fill=255)
        m = lay.load()
        for y in range(BH):
            for x in range(BW):
                if m[x, y] > 127:
                    # lado claro / lado oscuro del cristal
                    side = (x - bx) * px + (y - by) * py
                    self.put(x, y, C[3] if side > 0 else C[1], 2)
        # arista brillante y punta
        steps = int(_bm.hypot(tx - bx, ty - by))
        for s in range(steps):
            t = s / max(1, steps)
            X = int(round(bx + (tx - bx) * t + px * 0.2))
            Y = int(round(by + (ty - by) * t + py * 0.2))
            self.put(X, Y, C[4] if t > 0.3 else C[2], 2)
        self.put(int(round(tx)), int(round(ty)), C[5], 2)

    def topcover(self, T, seed, chance=0.6, drip=3):
        """Musgo / nieve / ceniza sobre lo de arriba de las rocas, con gotitas"""
        rnd = _br.Random(seed)
        for x in range(BW):
            for y in range(1, BH):
                if self.kind[x][y] != 1 or self.kind[x][y - 1] != 0:
                    continue
                if rnd.random() > chance:
                    continue
                self.put(x, y - 1, T[1]) if rnd.random() < 0.5 else None
                self.put(x, y, T[2])
                k = rnd.randint(0, drip)
                for j in range(1, k + 1):
                    if y + j < BH and self.kind[x][y + j] == 1:
                        self.put(x, y + j, T[1] if j == k else T[2])
                if rnd.random() < 0.2:
                    self.put(x, y, T[3])

    def ink(self, col):
        a = [[self.p[x, y][3] for y in range(BH)] for x in range(BW)]
        for y in range(BH):
            for x in range(BW):
                if a[x][y]:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    X, Y = x + dx, y + dy
                    if 0 <= X < BW and 0 <= Y < BH and a[X][Y]:
                        self.p[x, y] = col
                        break


def _pose(f):
    """Posición de cada pieza según el cuadro"""
    P = dict(
        b=0,
        head=(31, 27),
        hand_f=(11, 62),
        hand_b=(66, 61),
        fore_f=(12, 50),
        fore_b=(65, 49),
        leg_f=(28, 63),
        leg_b=(49, 63),
        eyes="on",
    )
    if f == 1:
        P.update(b=1, hand_f=(14, 60), fore_f=(13, 49), hand_b=(63, 63), fore_b=(64, 51), leg_f=(29, 62), leg_b=(48, 64))
    elif f == 2:
        # Brazos arriba con los puños juntos: va a azotar el suelo
        P.update(b=3, head=(31, 30), hand_f=(20, 1), fore_f=(17, 14), hand_b=(55, 0), fore_b=(60, 13), eyes="rage")
    elif f == 3:
        # Aturdido: se desploma, manos en el piso, ojos apagados
        P.update(b=5, head=(29, 36), hand_f=(7, 66), fore_f=(9, 55), hand_b=(70, 66), fore_b=(68, 55), eyes="off")
    return P


def boss_sprite(name, rock, cover, crys, eye, glowcrack=None, horns=False, lush=0.5):
    R = _pal(*rock)
    T = _pal(*cover)
    C = _pal(*crys)
    E = hexc(eye)
    for f in range(4):
        P = _pose(f)
        b = P["b"]
        cv = _Canvas()
        s0 = len(name) * 13
        # ── atrás: cristales de la joroba ──
        for (bx, by, tx, ty, w) in ((44, 16, 40, 2, 2.6), (50, 15, 52, -1, 3.2), (56, 18, 63, 5, 2.4), (39, 19, 33, 9, 1.8), (61, 22, 70, 14, 2)):
            cv.shard(bx, by + b, tx, ty + b, w, C)
        # ── brazo de atrás (más oscuro) ──
        fb, hb = P["fore_b"], P["hand_b"]
        cv.chunk(62, 36 + b, 9, 10, R, s0 + 1, dark=1)
        cv.chunk((62 + fb[0]) // 2, (36 + b + fb[1]) // 2, 7, 7, R, s0 + 31, dark=1)
        cv.chunk(fb[0], fb[1] + (b if f != 2 else 0), 7, 8, R, s0 + 2, dark=1)
        cv.chunk(hb[0], hb[1], 8, 6, R, s0 + 3, dark=1)
        # garras de atrás
        if f == 2:
            for k in range(3):
                cv.shard(hb[0] - 4 + k * 4, hb[1] - 3, hb[0] - 5 + k * 4, hb[1] - 9, 1.4, C)
        else:
            for k in range(3):
                cv.shard(hb[0] - 5 + k * 4, hb[1] + 3, hb[0] - 8 + k * 4, hb[1] + 9, 1.5, C)
        # ── piernas ──
        lf, lb = P["leg_f"], P["leg_b"]
        cv.chunk(lb[0], lb[1], 8, 9, R, s0 + 4, dark=1)
        cv.chunk(lb[0] + 1, GROUND - OY - 3, 9, 4, R, s0 + 5, dark=1)
        cv.chunk(lf[0], lf[1], 8, 9, R, s0 + 6)
        cv.chunk(lf[0] - 1, GROUND - OY - 3, 10, 4, R, s0 + 7)
        # ── cuerpo: joroba enorme, pecho y panza ──
        cv.chunk(45, 26 + b, 21, 16, R, s0 + 8)
        cv.chunk(40, 44 + b, 18, 14, R, s0 + 9)
        cv.chunk(39, 55 + b, 13, 8, R, s0 + 10, dark=1)
        cv.chunk(58, 31 + b, 10, 9, R, s0 + 11)
        # grietas (o venas de lava)
        for k, (x, y) in enumerate(((44, 38), (52, 22), (35, 48), (47, 52), (57, 30))):
            cv.crack(x, y + b, 6, R[0], glowcrack if (glowcrack and f != 3) else None, s0 + 20 + k)
        # núcleo: cristal clavado en el pecho
        if f != 3:
            cv.shard(42, 46 + b, 44, 38 + b, 2.2, C)
        # ── hombro y brazo de enfrente ──
        ff, hf = P["fore_f"], P["hand_f"]
        cv.chunk(19, 34 + b, 12, 11, R, s0 + 12)
        cv.chunk((17 + ff[0]) // 2, (36 + b + ff[1]) // 2, 8, 7, R, s0 + 32)
        cv.chunk(ff[0], ff[1] + (b if f != 2 else 0), 8, 9, R, s0 + 13)
        cv.chunk(hf[0], hf[1], 9, 7, R, s0 + 14)
        # ── cabeza: hundida entre los hombros, mirando un poco a la izquierda ──
        hx, hy = P["head"]
        hy += b
        cv.chunk(hx - 1, hy + 6, 8, 4, R, s0 + 16, dark=1)  # quijada
        cv.chunk(hx, hy, 9, 7, R, s0 + 15)
        cv.chunk(hx, hy - 4, 10, 3, R, s0 + 17)  # ceja
        for x in range(hx - 7, hx + 6):
            for yy in (hy + OY - 1, hy + OY, hy + OY + 1):
                if cv.kind[x][yy] == 1:
                    cv.put(x, yy, R[0])
        if horns:
            cv.shard(hx - 6, hy - 4, hx - 12, hy - 12, 1.6, C)
            cv.shard(hx + 6, hy - 4, hx + 11, hy - 13, 1.6, C)
        # ojos
        Y = hy + OY
        for ex in (hx - 5, hx + 2):
            if P["eyes"] == "off":
                for k in range(3):
                    cv.put(ex + k, Y + k - 1, R[0])
                    cv.put(ex + 2 - k, Y + k - 1, R[0])
            else:
                for (dx, dy) in ((0, 0), (1, 0), (2, 0), (1, -1) if P["eyes"] == "rage" else (1, 1)):
                    cv.put(ex + dx, Y + dy, E, 3)
                cv.put(ex + 1, Y, (255, 255, 255, 255), 3)
        # boca (con colmillos de roca), abierta y encendida cuando ruge
        if f == 2:
            for x in range(hx - 4, hx + 4):
                cv.put(x, Y + 5, R[0])
                cv.put(x, Y + 6, E, 3)
                cv.put(x, Y + 7, R[0])
            cv.put(hx - 3, Y + 6, R[5])
            cv.put(hx + 2, Y + 6, R[5])
        else:
            for x in range(hx - 4, hx + 4):
                cv.put(x, Y + 5, R[0])
            cv.put(hx - 3, Y + 4, R[5])
            cv.put(hx + 2, Y + 4, R[5])
        # ── garras de cristal de enfrente ──
        if f == 2:
            for k in range(3):
                cv.shard(hf[0] - 4 + k * 4, hf[1] - 3, hf[0] - 6 + k * 5, hf[1] - 10, 1.5, C)
        else:
            for k in range(3):
                cv.shard(hf[0] - 6 + k * 4, hf[1] + 3, hf[0] - 10 + k * 4, hf[1] + 10, 1.6, C)
        # ── encima: musgo / nieve / ceniza ──
        cv.topcover(T, s0 + f, lush, 3 if lush > 0.6 else 2)
        cv.ink(hexc("#120e16"))
        img = cv.img
        bb = img.getbbox()
        img = img.crop((max(0, bb[0] - 1), max(0, bb[1] - 1), min(BW, bb[2] + 1), BH - (BH - GROUND - 1)))
        # al doble con Scale2x (diagonales limpias de 1 px), no con bloques de 2×2
        img = pxkit.scale2x(img)
        save(img, f"mo_{name}_{f}")


# Gólem de Piedra: roca gris oscura, musgo, cristales de amatista
boss_sprite(
    "boss_golem",
    ("#141218", "#2a2830", "#423f46", "#5e5a5c", "#7e7a74", "#a6a092"),
    ("#1e3420", "#3a5a2c", "#5a7e36", "#88aa4a"),
    ("#2a1040", "#5a2a8a", "#8a3ad0", "#b46aff", "#dcb0ff", "#ffffff"),
    "#c890ff",
    lush=0.8,
)
# Coloso de Hielo: roca azul pizarra, nieve, cristales de hielo y cuernos
boss_sprite(
    "boss_coloso",
    ("#10141e", "#232c40", "#38465e", "#52667e", "#728aa0", "#9ab2c4"),
    ("#8aa4bc", "#c4d6e4", "#e8f2f8", "#ffffff"),
    ("#123048", "#2a6a9a", "#4aa8d8", "#8ad8f4", "#d4f4ff", "#ffffff"),
    "#aef0ff",
    horns=True,
)
# Titán de Magma: basalto negro con venas de lava, ceniza, cristales de fuego
boss_sprite(
    "boss_titan",
    ("#0e0a0c", "#1e1618", "#2e2426", "#42363a", "#5a4c4e", "#7a6a68"),
    ("#2a2224", "#4a4040", "#6e6460", "#9a8e86"),
    ("#4a0e0a", "#9a2a12", "#e0541a", "#ff8a2a", "#ffd07a", "#fff4d0"),
    "#ffb040",
    glowcrack=hexc("#ff6a1a"),
    horns=True,
)


# ── pilares de las arenas y vigas de las galerías ──
def _pillar(W, H, s, col, vein=None, ice=False):
    rnd = _br.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy + 1, 20, 7)
    R = _bramp(col)
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    p = lay.load()
    top = 14
    for y in range(top, gy + 3):
        f = (y - top) / (gy - top)
        hw = 11 + (4 if y > gy - 6 else 0) + (3 if y < top + 6 else 0) + (1 if (y // 9) % 2 else 0)
        for x in range(gx - hw, gx + hw + 1):
            t = (x - (gx - hw)) / (2 * hw)
            k = 4 if t < 0.18 else 3 if t < 0.42 else 2 if t < 0.72 else 1
            if y < top + 2 or (y == top + 6) or (y == gy - 6):
                k = min(5, k + 1)
            if y % 9 == 0 and 0.1 < t < 0.95:
                k = 0
            h = (x * 7 + y * 13 + s) % 17
            if h == 0:
                k = max(0, k - 1)
            p[x, y] = R[k]
    # grietas / vetas
    for _ in range(3):
        x, y = gx + rnd.randint(-8, 8), rnd.randint(top + 8, gy - 8)
        for _s in range(rnd.randint(4, 9)):
            if p[x, y][3]:
                p[x, y] = hexc(vein) if vein else R[0]
            x += rnd.choice((-1, 0, 1))
            y += 1
    if ice:
        for k in range(6):
            x, y = gx + rnd.randint(-9, 9), rnd.randint(top + 2, gy)
            if p[x, y][3]:
                p[x, y] = (244, 252, 255, 255)
    img.alpha_composite(_outline_layer(lay, R[0]))
    img.alpha_composite(lay)
    return img


sprite_furni("mn_pillar", 70, lambda W, H, s: _pillar(W, H, s, "#8a7e6e"))
sprite_furni("mn_pillar_h", 70, lambda W, H, s: _pillar(W, H, s, "#8ab4cc", None, True))
sprite_furni("mn_pillar_l", 70, lambda W, H, s: _pillar(W, H, s, "#3e3438", "#ff7a2a"))


def _support(W, H, s):
    """Marco de madera de mina: dos postes y la viga de arriba"""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy + 1, 22, 6)
    R = _bramp("#8a5a34")
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    top = 10
    for x0 in (gx - 18, gx + 13):
        d.rectangle([x0, top + 4, x0 + 5, gy + 2 - (4 if x0 > gx else 0)], fill=R[2])
        d.line([(x0, top + 4), (x0, gy)], fill=R[4])
        d.line([(x0 + 5, top + 4), (x0 + 5, gy)], fill=R[1])
        for y in range(top + 10, gy, 7):
            d.point((x0 + 2, y), fill=R[1])
    d.rectangle([gx - 22, top, gx + 22, top + 6], fill=R[3])
    d.line([(gx - 22, top), (gx + 22, top)], fill=R[5])
    d.line([(gx - 22, top + 6), (gx + 22, top + 6)], fill=R[1])
    for x in (gx - 16, gx + 15):
        d.point((x, top + 3), fill=(40, 34, 40, 255))
    # Linterna colgada
    d.line([(gx, top + 6), (gx, top + 10)], fill=(40, 34, 40, 255))
    d.rectangle([gx - 2, top + 10, gx + 2, top + 15], fill=(255, 210, 110, 255) if ON else (120, 100, 80, 255))
    img.alpha_composite(_outline_layer(lay, R[0]))
    img.alpha_composite(lay)
    return img


sprite_furni("mn_support", 60, _support, toggle=True)
print("jefes listos")
