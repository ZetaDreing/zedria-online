# Cofres de la mina en pixel art "gordito" (como cofres de RPG): se dibujan a
# la mitad de tamaño y se guardan al doble, con contorno oscuro de 1 px.
# Cada rareza tiene su cofre: madera, plata, arcano, real y de cristal; y el
# cofre del tesoro (cada 10 pisos). La tapa es redonda (rebanadas) y se abre
# (prendido = abierto, con monedas adentro). Se ejecuta DENTRO de hotel-art.py.
import math as _cm

_CW, _CTOP = 32, 0  # lienzo a la mitad: una casilla = 32 de ancho


def _c(h):
    return hexc(h)


class _Chest:
    """Lienzo a la mitad de tamaño con cajas isométricas pintadas pixel por pixel"""

    def __init__(self, H):
        self.H = H
        self.img = Image.new("RGBA", (_CW, H), (0, 0, 0, 0))
        self.p = self.img.load()
        self.top = H - 16  # donde queda la casilla

    def P(self, x, y, z):
        return (16 + (x - y) * 16, self.top + (x + y) * 8 - z)

    def box(self, x0, x1, y0, y1, z0, z1, paint):
        """Caja: arriba, cara izquierda (y = y1) y cara derecha (x = x1)"""
        cx = 16
        for sy in range(self.H):
            for sx in range(_CW):
                X = sx + 0.5
                Y = sy + 0.5
                # Arriba (z = z1)
                a = (X - cx) / 16  # x - y
                b = (Y - self.top + z1) / 8  # x + y
                x = (a + b) / 2
                y = (b - a) / 2
                if x0 <= x <= x1 and y0 <= y <= y1:
                    c = paint("top", x, y, z1)
                    if c:
                        self.p[sx, sy] = c
                    continue
                # Izquierda (y = y1): x de la pantalla; z de la altura
                x = (X - cx) / 16 + y1
                z = self.top + (x + y1) * 8 - Y
                if x0 <= x <= x1 and z0 <= z <= z1:
                    c = paint("left", x, y1, z)
                    if c:
                        self.p[sx, sy] = c
                    continue
                # Derecha (x = x1)
                y = x1 - (X - cx) / 16
                z = self.top + (x1 + y) * 8 - Y
                if y0 <= y <= y1 and z0 <= z <= z1:
                    c = paint("right", x1, y, z)
                    if c:
                        self.p[sx, sy] = c

    def outline(self, col):
        a = [[self.p[x, y][3] for y in range(self.H)] for x in range(_CW)]
        for y in range(self.H):
            for x in range(_CW):
                if a[x][y]:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    X, Y = x + dx, y + dy
                    if 0 <= X < _CW and 0 <= Y < self.H and a[X][Y]:
                        self.p[x, y] = col
                        break


# Paletas: cuerpo (claro, medio, oscuro), herrajes (claro, medio, oscuro), gema
CHEST_STYLES = {
    "comun": dict(main=("#d08a46", "#a8642e", "#74401e"), trim=("#c4c8d4", "#8e93a2", "#5c6070"), gem=None, mat="wood"),
    "raro": dict(main=("#e04848", "#b02c34", "#781c26"), trim=("#eef0f6", "#b4bac8", "#767c8e"), gem=None, mat="plank"),
    "epico": dict(main=("#a45ae0", "#7a38b4", "#50227c"), trim=("#ffe066", "#e4a42c", "#a6641c"), gem="#7ae8ff", mat="panel"),
    "legend": dict(main=("#f0a830", "#c87a1c", "#8a4a12"), trim=("#fff6c0", "#ffd650", "#c8901e"), gem="#ff3048", mat="ornate"),
    "mitico": dict(main=("#5a96ff", "#3462dc", "#1e3c9e"), trim=("#d4faff", "#82dcf4", "#3c9ccc"), gem="#ffffff", mat="crystal"),
    "tesoro": dict(main=("#3aa86a", "#24804c", "#165a36"), trim=("#ffe066", "#e4a42c", "#a6641c"), gem="#ff3048", mat="panel"),
}

# Medidas (en casillas y en pixeles de alto a la mitad)
_X0, _X1, _Y0, _Y1 = 0.08, 0.92, 0.2, 0.8
_BODY = 11  # alto del cuerpo
_LID = 7  # lo más alto de la tapa


def _chest_painter(st, part):
    M = [_c(h) for h in st["main"]]
    T = [_c(h) for h in st["trim"]]
    G = _c(st["gem"]) if st["gem"] else None
    mat = st["mat"]
    L = (_X1 - _X0)
    D = (_Y1 - _Y0)
    INK = _c("#1a1420")

    def shade(face, k):
        # cara de arriba clara, izquierda media, derecha oscura
        base = {"top": 0, "left": 1, "right": 2}[face]
        return max(0, min(2, base + k))

    def paint(face, x, y, z):
        u = (x - _X0) / L  # a lo largo (0 atrás-izquierda … 1 enfrente-derecha)
        w = (y - _Y0) / D  # a lo ancho
        # Pixeles de cada cara (para que los bordes y herrajes salgan parejos)
        pu = u * L * 32  # ~ pixeles a lo largo
        pw = w * D * 32
        # ── herrajes ──
        corner_u = pu < 2.2 or pu > L * 32 - 2.2
        corner_w = pw < 2.2 or pw > D * 32 - 2.2
        strap = abs(pu - L * 32 * 0.27) < 1.3 or abs(pu - L * 32 * 0.73) < 1.3
        if part == "body":
            band = z < 1.6 or z > _BODY - 1.6
            is_trim = band or (face == "left" and corner_u) or (face == "right" and corner_w)
            if face == "left" and mat in ("plank", "ornate", "crystal") and strap:
                is_trim = True
        else:  # tapa
            band = z < _BODY + 1.4
            is_trim = band or (face == "left" and corner_u) or (face in ("right",) and corner_w) or strap
            if face == "top" and (corner_u or strap):
                is_trim = True
        if is_trim:
            k = shade(face, 0)
            # brillito en la orilla de arriba de los herrajes
            if face != "top" and ((part == "body" and z > _BODY - 0.8) or (part == "lid" and z > _BODY + _LID - 0.8)):
                k = max(0, k - 1)
            return T[k]
        # ── cuerpo / tapa ──
        k = shade(face, 0)
        if mat == "wood":
            # tablas: rayitas oscuras
            if face != "top" and int(z) % 3 == 0:
                k = min(2, k + 1)
            if face == "top" and int(pw) % 4 == 0:
                k = min(2, k + 1)
        elif mat == "plank":
            if face != "top" and int(z) % 4 == 0:
                k = min(2, k + 1)
        elif mat == "panel":
            # recuadro hundido con orilla clara
            if face == "left" and (abs(pu - 4) < 0.6 or abs(pu - (L * 32 - 4)) < 0.6):
                k = min(2, k + 1)
        elif mat == "ornate":
            # volutas: rombitos en las caras
            if face != "top" and ((int(pu) + int(z)) % 6 == 0):
                k = max(0, k - 1)
        elif mat == "crystal":
            # vetas diagonales claras
            if face != "top" and (int(pu * 0.9 + z) % 7 == 0 or int(pw + z) % 7 == 0):
                k = max(0, k - 1)
            if face == "top" and (int(pu + pw) % 6 == 0):
                k = max(0, k - 1)
        return M[k]

    return paint


def _chest_sprite(style):
    st = CHEST_STYLES[style]
    T = [_c(h) for h in st["trim"]]
    G = _c(st["gem"]) if st["gem"] else None
    INK = _c("#1a1420")

    def painter(W, H, s):
        h = H // 2
        cv = _Chest(h)
        body = _chest_painter(st, "body")
        lid = _chest_painter(st, "lid")
        # Cuerpo
        cv.box(_X0, _X1, _Y0, _Y1, 0, _BODY, body)
        if ON:
            # Abierto: adentro oscuro con monedas y la tapa parada atrás
            def inside(face, x, y, z):
                if face != "top":
                    return None
                k = int((x - _X0) * 40 + (y - _Y0) * 23) % 5
                return [_c("#ffe27a"), _c("#f6c33a"), _c("#d89a20"), _c("#fff4c0"), _c("#f6c33a")][k] if (y - _Y0) > 0.06 and (x - _X0) > 0.05 and (_X1 - x) > 0.05 else _c("#2a1a14")
            cv.box(_X0 + 0.04, _X1 - 0.04, _Y0 + 0.04, _Y1 - 0.04, 0, _BODY - 1, inside)
            cv.box(_X0, _X1, _Y0 - 0.08, _Y0, _BODY, _BODY + 10, lid)
        else:
            # Tapa redonda: rebanadas de atrás hacia enfrente
            n = 8
            for k in range(n):
                y0 = _Y0 + (_Y1 - _Y0) * k / n
                y1 = _Y0 + (_Y1 - _Y0) * (k + 1) / n
                t = (k + 0.5) / n
                zz = _BODY + 2 + (_LID - 2) * _cm.sqrt(max(0, 1 - (2 * t - 1) ** 2))
                cv.box(_X0, _X1, y0, y1, _BODY, zz, lid)
        p = cv.p
        # Cerradura en la cara de enfrente (izquierda)
        lx, ly = cv.P((_X0 + _X1) / 2, _Y1, _BODY + (1 if not ON else -2))
        lx, ly = int(lx), int(ly)
        for dx in range(-2, 2):
            for dy in range(0, 5):
                if 0 <= lx + dx < _CW and 0 <= ly + dy < h:
                    p[lx + dx, ly + dy] = T[0] if dy == 0 else T[1] if dx < 0 else T[2]
        if not ON:
            p[lx - 1, ly + 2] = INK
            p[lx - 1, ly + 3] = INK
            if G:
                p[lx, ly + 2] = G
        # Gemas en la tapa (los raros para arriba)
        if G and not ON:
            gx, gy = cv.P((_X0 + _X1) / 2, (_Y0 + _Y1) / 2, _BODY + _LID)
            gx, gy = int(gx), int(gy)
            for (dx, dy, col) in ((0, 0, G), (1, 0, G), (0, 1, _mix(G[:3], (0, 0, 0), 0.35)), (1, 1, _mix(G[:3], (0, 0, 0), 0.35)), (0, -1, (255, 255, 255, 255))):
                if 0 <= gx + dx < _CW and 0 <= gy + dy < h:
                    p[gx + dx, gy + dy] = col
        cv.outline(INK)
        out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        _shadow(out, W // 2, H - 16, 22, 7)
        big = cv.img.resize((_CW * 2, h * 2), Image.NEAREST)
        out.alpha_composite(big, (0, H - h * 2))
        # Brillo que sale del cofre abierto (sin contorno)
        if ON:
            gl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            d = ImageDraw.Draw(gl)
            for k in range(6):
                x = W // 2 - 14 + k * 6
                d.rectangle([x, H - 60 - (k % 3) * 6, x + 1, H - 56 - (k % 3) * 6], fill=(255, 240, 160, 200))
            out.alpha_composite(gl)
        return out

    return painter


def mimic_sprite(style, name):
    """Mímico en tres cuartos (como la referencia): se ve el frente y el lado
    derecho del cofre en perspectiva, la tapa redonda echada para atrás, una
    bocota con colmillos y la lengua enroscada. Se dibuja mirando a la derecha y
    se voltea (los monstruos miran a la izquierda)."""
    st = CHEST_STYLES[style]
    M = [_c(h) for h in st["main"]]
    T = [_c(h) for h in st["trim"]]
    INK = _c("#1a1420")
    TEETH = (_c("#fff6e4"), _c("#e8dcc0"), _c("#b8a88a"))
    GUM = (_c("#e85a6a"), _c("#b02a40"), _c("#6a1024"), _c("#2a0610"))
    TONG = (_c("#ffa8b8"), _c("#ee6a84"), _c("#b23a58"))
    W, H = 50, 54
    lerp = lambda a, b, t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    ip = lambda q: (int(round(q[0])), int(round(q[1])))
    for f in range(2):
        img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        p = img.load()
        # Esquinas del cofre (frente un poco girado: el lado derecho se aleja)
        FL, FR = (3, 35), (27, 38)  # orilla de arriba del frente
        BL, BR = (3, 50), (27, 52)  # abajo
        KR, KRb = (38, 32), (38, 47)  # esquina de atrás a la derecha (arriba / abajo)
        KL = (14, 30)  # esquina de atrás a la izquierda (arriba)
        # Bisagra = orilla de atrás (KL→KR). La tapa abierta: su orilla de enfrente arriba
        v = (-6, -15) if f == 0 else (-4, -10)
        LF1, LF2 = (KL[0] + v[0], KL[1] + v[1]), (KR[0] + v[0], KR[1] + v[1])
        # ── la tapa: domo de madera (lo de afuera) por encima de su orilla ──
        # Perfil casi cuadrado: lados rectos y solo las esquinas redondeadas
        prof = lambda t: 8 * max(0.0, 1 - abs(2 * t - 1) ** 8) ** 0.35
        dome = [LF1]
        for k in range(17):
            t = k / 16
            q = lerp(LF1, LF2, t)
            dome.append((q[0], q[1] - prof(t) - 2))
        dome.append(LF2)
        d.polygon(dome, fill=M[0])
        # tablas del domo
        for t in (0.25, 0.5, 0.75):
            q = lerp(LF1, LF2, t)
            d.line([ip((q[0], q[1] - 1)), ip((q[0], q[1] - 1 - prof(t)))], fill=M[1])
        # herrajes del domo: las dos puntas y la orilla
        for t in (0.0, 0.94):
            q = lerp(LF1, LF2, t)
            d.line([ip((q[0] + 1, q[1])), ip((q[0] + 1, q[1] - 2 - prof(0.1 if t < 0.5 else 0.9)))], fill=T[1], width=2)
        # Orilla de herraje arriba de la tapa
        d.line([ip((x, y - 1)) for (x, y) in dome[2:-2]], fill=T[0])
        d.line([ip(LF1), ip(LF2)], fill=T[1], width=2)
        # Lado de la tapa (lo grueso, a la derecha): de la orilla a la bisagra
        d.polygon([ip(LF2), ip((LF2[0] + 3, LF2[1] + 1)), ip((KR[0] + 2, KR[1] - 1)), ip(KR)], fill=T[2])
        # ── la boca: de la tapa al cofre ──
        mouth = [ip(LF1), ip(LF2), ip(KR), ip(FR), ip(FL), ip((LF1[0] - 1, (LF1[1] + FL[1]) / 2))]
        d.polygon(mouth, fill=GUM[1])
        # paladar (adentro de la tapa) un poco más claro arriba y la garganta oscura
        inner = [ip(lerp(LF1, KL, 0.12)), ip(lerp(LF2, KR, 0.12)), ip(lerp(KR, FR, 0.35)), ip(lerp(FL, KL, 0.3))]
        d.polygon(inner, fill=GUM[2])
        cx, cy = (LF1[0] + KR[0] + FL[0]) / 3 + 2, (LF1[1] + FR[1]) / 2 + 4
        d.ellipse([cx - 8, cy - 6, cx + 6, cy + 6], fill=GUM[3])
        # ── colmillos de arriba: cuelgan de la orilla de la tapa ──
        n = 7
        for k in range(n):
            t = 0.04 + k / n * 0.92
            q = ip(lerp(LF1, LF2, t))
            ln = (8 if k % 2 == 0 else 5) - (2 if f else 0)
            pts = [(q[0], q[1] + 1), (q[0] + 4, q[1] + 1), (q[0] + 2, q[1] + 1 + ln)]
            d.polygon(pts, fill=TEETH[0])
            d.line([(q[0] + 3, q[1] + 1), (q[0] + 2, q[1] + 1 + ln)], fill=TEETH[2])
        # ── el cofre: frente y lado derecho en perspectiva ──
        d.polygon([FL, FR, BR, BL], fill=M[1])
        d.polygon([FR, KR, KRb, BR], fill=M[2])
        # tablas (siguen la inclinación)
        for k in range(1, 4):
            t = k / 4
            a, b = lerp(FL, BL, t), lerp(FR, BR, t)
            d.line([ip(a), ip(b)], fill=M[2])
            a2 = lerp(KR, KRb, t)
            d.line([ip(b), ip(a2)], fill=_mix(M[2][:3], (0, 0, 0), 0.25))
        d.line([ip(lerp(FL, BL, 0.1)), ip(lerp(FR, BR, 0.1))], fill=M[0])
        # herrajes: marco del frente, esquinas y orilla de arriba
        d.line([FL, FR], fill=T[0], width=2)
        d.line([FR, KR], fill=T[0], width=2)
        d.line([BL, BR], fill=T[1], width=2)
        d.line([BR, KRb], fill=T[2], width=2)
        d.line([FL, BL], fill=T[1], width=3)
        d.line([FR, BR], fill=T[0], width=3)
        d.line([KR, KRb], fill=T[2], width=2)
        # cerradura (en el frente, cerca de la esquina como en la referencia)
        lq = ip(lerp(lerp(FL, FR, 0.72), lerp(BL, BR, 0.72), 0.25))
        d.rectangle([lq[0] - 2, lq[1], lq[0] + 2, lq[1] + 6], fill=T[1])
        d.line([(lq[0] - 2, lq[1]), (lq[0] + 2, lq[1])], fill=T[0])
        d.line([(lq[0], lq[1] + 2), (lq[0], lq[1] + 4)], fill=INK)
        if st["gem"]:
            p[lq[0] - 1, lq[1] + 1] = _c(st["gem"])
        # ── colmillos de abajo: en la orilla del frente y del lado ──
        for k in range(6):
            t = 0.07 + k / 6 * 0.86
            q = ip(lerp(FL, FR, t))
            ln = 6 if k % 2 else 4
            d.polygon([(q[0], q[1] - 1), (q[0] + 4, q[1] - 1), (q[0] + 2, q[1] - 1 - ln)], fill=TEETH[0])
            d.line([(q[0] + 3, q[1] - 1), (q[0] + 2, q[1] - 1 - ln)], fill=TEETH[2])
        for t in (0.25, 0.6):
            q = ip(lerp(FR, KR, t))
            d.polygon([(q[0] - 1, q[1] - 1), (q[0] + 2, q[1] - 2), (q[0], q[1] - 6)], fill=TEETH[1])
        # ── la lengua: sale de la garganta, pasa sobre los dientes y se enrosca ──
        if f == 0:
            pts = [(cx - 2, cy + 2), (cx + 6, cy + 5), (30, 27), (37, 25), (42, 21), (45, 16), (44, 11), (41, 10), (40, 13)]
        else:
            pts = [(cx - 2, cy + 3), (cx + 6, cy + 6), (30, 28), (37, 27), (42, 24), (45, 20), (45, 16), (43, 15)]
        pts = [ip(q) for q in pts]
        d.line(pts, fill=TONG[2], width=5, joint="curve")
        d.line(pts, fill=TONG[1], width=3, joint="curve")
        d.line([(x, y - 1) for x, y in pts[1:-2]], fill=TONG[0], width=1)
        ex, ey = pts[-1]
        d.ellipse([ex - 2, ey - 2, ex + 1, ey + 1], fill=TONG[1])
        for x, y in pts[2:-2]:
            p[x, y] = TONG[2]
        # Contorno
        a = [[p[x, y][3] for y in range(H)] for x in range(W)]
        for y in range(H):
            for x in range(W):
                if a[x][y]:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    X, Y = x + dx, y + dy
                    if 0 <= X < W and 0 <= Y < H and a[X][Y]:
                        p[x, y] = INK
                        break
        bb = img.getbbox()
        img = img.crop((max(0, bb[0] - 1), max(0, bb[1] - 1), min(W, bb[2] + 1), min(H, bb[3] + 1)))
        img = img.resize((img.width * 2, img.height * 2), Image.NEAREST)
        img = img.transpose(Image.FLIP_LEFT_RIGHT)
        save(img, f"mo_{name}_{f}")


mimic_sprite("comun", "mimico")
mimic_sprite("raro", "mimico_hielo")
mimic_sprite("epico", "mimico_lava")

for _st in ("comun", "raro", "epico", "legend", "mitico"):
    sprite_furni(f"mn_chest_{_st}", 48, _chest_sprite(_st), toggle=True)
# El del tesoro conserva su nombre (mn_chest)
sprite_furni("mn_chest", 48, _chest_sprite("tesoro"), toggle=True)
print("cofres listos")
