# Edificios y utilería del mundo abierto (plaza, montes, valle, barrio).
# Se ejecuta dentro de tools/hotel-art.py (usa furni, axes, FONT, awning…).
#
# La fuente y la piedra de viaje guardan 4 cuadros prendidos (_on, _on_a1…3):
# render.ts los va turnando.

import math

WFRAME = 0
FONT.update({
    "K": ["#.#", "#.#", "##.", "#.#", "#.#"],
    "R": ["##.", "#.#", "##.", "#.#", "#.#"],
    "E": ["###", "#..", "##.", "#..", "###"],
    "G": ["###", "#..", "#.#", "#.#", "###"],
    "J": ["..#", "..#", "..#", "#.#", "###"],
    "M": ["#.#", "###", "###", "#.#", "#.#"],
    " ": ["...", "...", "...", "...", "..."],
})


def furni_frames(name, w, d, height, draw, frames=4):
    """Como furni(..., toggle=True) pero con varios cuadros prendido"""
    global WFRAME
    furni(name, w, d, height, draw, toggle=True)
    for k in range(1, frames):
        WFRAME = k
        _ON_SAVE = globals()["ON"]
        for r in (0, 1, 2, 3):
            ww, dd = (d, w) if r % 2 else (w, d)
            globals()["ON"] = True
            globals()["TURN"] = False
            iso = Iso(ww, dd, height, half_turn=r >= 2)
            draw(iso, ww, dd, r % 2)
            iso.finish()
            save(iso.img, f"{name}_{r}_on_a{k}")
        globals()["ON"] = False
    WFRAME = 0


def front_text(Fl, txt, u0, u1, fv, ztop, zh, col, r, W):
    """Letras de la fuente de 3×5 sobre la cara del frente (+v), centradas entre u0 y u1"""
    cols = len(txt) * 4 - 1
    cw = (u1 - u0) / cols
    for k, ch in enumerate(txt):
        for row, bits in enumerate(FONT.get(ch, FONT[" "])):
            for c, b in enumerate(bits):
                if b != "#":
                    continue
                u = u0 + (k * 4 + c) * cw
                if r:
                    u = W - u - cw
                z = ztop - row * zh
                Fl([(u, fv, z - zh), (u + cw, fv, z - zh), (u + cw, fv, z), (u, fv, z)], col)


def win(Fl, u, fv, z0, z1, wu, glass, frame, lit=False):
    """Ventana con marco y cruz"""
    Fl([(u - 0.03, fv, z0 - 2), (u + wu + 0.03, fv, z0 - 2), (u + wu + 0.03, fv, z1 + 2), (u - 0.03, fv, z1 + 2)], frame)
    Fl([(u, fv + 0.001, z0), (u + wu, fv + 0.001, z0), (u + wu, fv + 0.001, z1), (u, fv + 0.001, z1)], hexc("#ffd98a") if lit else glass)
    m = u + wu / 2
    Fl([(m - 0.012, fv + 0.002, z0), (m + 0.012, fv + 0.002, z0), (m + 0.012, fv + 0.002, z1), (m - 0.012, fv + 0.002, z1)], frame)
    zm = (z0 + z1) / 2
    Fl([(u, fv + 0.002, zm - 1), (u + wu, fv + 0.002, zm - 1), (u + wu, fv + 0.002, zm + 1), (u, fv + 0.002, zm + 1)], frame)


def side_win(Fl, fu, v, z0, z1, wv, glass, frame):
    """Ventana en la cara derecha (+u)"""
    Fl([(fu, v - 0.03, z0 - 2), (fu, v + wv + 0.03, z0 - 2), (fu, v + wv + 0.03, z1 + 2), (fu, v - 0.03, z1 + 2)], frame)
    Fl([(fu + 0.001, v, z0), (fu + 0.001, v + wv, z0), (fu + 0.001, v + wv, z1), (fu + 0.001, v, z1)], glass)


def bricks(i, P, u0, u1, fv, z0, z1, col, step=7):
    """Hiladas de ladrillo en el frente"""
    k = 0
    z = z0 + step
    while z < z1:
        i.line(P(u0, fv + 0.001, z), P(u1, fv + 0.001, z), col, 1)
        off = 0.12 if k % 2 else 0.0
        u = u0 + off
        while u < u1:
            i.line(P(u, fv + 0.001, z), P(u, fv + 0.001, min(z1, z + step)), col, 1)
            u += 0.25
        z += step
        k += 1


# ════════════════════ Casino ════════════════════
def f_wd_casino(i, w, d, r):
    P, B, Fl = axes(i, r)
    W = 6
    wall = hexc("#7a2a3a")
    trim = hexc("#e0b850")
    B(0.1, 0.2, 0, 5.8, 4.6, 6, hexc("#5a4a4a"))
    B(0.2, 0.3, 6, 5.6, 4.4, 92, wall)
    fv = 4.701
    bricks(i, P, 0.2, 5.8, fv, 6, 98, shade(wall, 0.82), 8)
    # cornisa dorada y parapeto
    B(0.1, 0.2, 98, 5.8, 4.6, 6, trim)
    B(0.2, 0.3, 104, 5.6, 4.4, 8, shade(wall, 0.8))
    # columnas al frente
    for u in (0.5, 1.7, 4.1, 5.3):
        B(u, 4.55, 6, 0.22, 0.22, 92, hexc("#f0e2c0"))
        B(u - 0.04, 4.51, 94, 0.3, 0.3, 4, trim)
    # entrada: puerta doble dorada con marquesina
    Fl([(2.45, fv, 6), (3.55, fv, 6), (3.55, fv, 52), (2.45, fv, 52)], hexc("#3a1420"))
    Fl([(2.5, fv + 0.002, 8), (2.98, fv + 0.002, 8), (2.98, fv + 0.002, 48), (2.5, fv + 0.002, 48)], hexc("#c89a3a"))
    Fl([(3.02, fv + 0.002, 8), (3.5, fv + 0.002, 8), (3.5, fv + 0.002, 48), (3.02, fv + 0.002, 48)], hexc("#c89a3a"))
    for u in (2.9, 3.1):
        Fl([(u, fv + 0.003, 26), (u + 0.04, fv + 0.003, 26), (u + 0.04, fv + 0.003, 30), (u, fv + 0.003, 30)], hexc("#fff0b0"))
    # marquesina
    B(2.1, 4.7, 54, 1.8, 0.7, 6, trim)
    for k in range(9):
        u = 2.15 + k * 0.2
        on = ON and (k + WFRAME) % 2 == 0
        Fl([(u, 5.401, 55), (u + 0.08, 5.401, 55), (u + 0.08, 5.401, 59), (u, 5.401, 59)], hexc("#fff6d0") if on else hexc("#a88a4a"))
    # ventanas
    for u in (0.85, 4.45):
        win(Fl, u, fv, 20, 46, 0.55, hexc("#3a5a7a"), trim, lit=ON)
        win(Fl, u, fv, 60, 86, 0.55, hexc("#3a5a7a"), trim, lit=ON)
    for v in (0.9, 2.4, 3.5):
        side_win(Fl, 5.801, v, 30, 70, 0.6, hexc("#3a5a7a"), trim)
    # letrero grande en el frente con focos
    Fl([(1.4, fv + 0.004, 64), (4.6, fv + 0.004, 64), (4.6, fv + 0.004, 92), (1.4, fv + 0.004, 92)], hexc("#2a0c18"))
    front_text(Fl, "CASINO", 1.6, 4.4, fv + 0.005, 88, 4, hexc("#ffe08a") if ON else hexc("#c9a96a"), r, W)
    for k in range(14):
        u = 1.45 + k * 0.227
        for z in (65, 91):
            on = ON and (k + (z > 70) + WFRAME) % 2 == 0
            Fl([(u, fv + 0.006, z - 1), (u + 0.06, fv + 0.006, z - 1), (u + 0.06, fv + 0.006, z + 1), (u, fv + 0.006, z + 1)], hexc("#fff6d0") if on else hexc("#a88a4a"))
    # alfombra roja al pie
    Fl([(2.4, 4.75, 1), (3.6, 4.75, 1), (3.6, 5.6, 1), (2.4, 5.6, 1)], hexc("#b8283a"))


# ════════════════════ Karaoke ════════════════════
def f_wd_karaoke(i, w, d, r):
    P, B, Fl = axes(i, r)
    W = 5
    wall = hexc("#3e4a7a")
    trim = hexc("#f0c060")
    B(0.1, 0.2, 0, 4.8, 4.6, 6, hexc("#4a4a5a"))
    B(0.2, 0.3, 6, 4.6, 4.4, 84, wall)
    fv = 4.701
    bricks(i, P, 0.2, 4.8, fv, 6, 90, shade(wall, 0.84), 8)
    # techo curvo (bóveda) a lo largo
    for k in range(8):
        z0 = 90 + 22 * math.sin(k / 8 * math.pi)
        z1 = 90 + 22 * math.sin((k + 1) / 8 * math.pi)
        v0 = 0.3 + 4.4 * k / 8
        v1 = 0.3 + 4.4 * (k + 1) / 8
        Fl([(0.15, v0, z0), (4.85, v0, z0), (4.85, v1, z1), (0.15, v1, z1)], shade(hexc("#8a3a5a"), 0.75 + 0.05 * (k % 2)), outline=INK)
    # puerta con arco
    Fl([(1.9, fv, 6), (3.1, fv, 6), (3.1, fv, 46), (1.9, fv, 46)], hexc("#2a1a30"))
    Fl([(1.95, fv + 0.002, 8), (3.05, fv + 0.002, 8), (3.05, fv + 0.002, 42), (1.95, fv + 0.002, 42)], hexc("#7a3a5a"))
    Fl([(2.48, fv + 0.003, 8), (2.52, fv + 0.003, 8), (2.52, fv + 0.003, 42), (2.48, fv + 0.003, 42)], hexc("#2a1a30"))
    # ventana redonda (como una bocina) y nota musical
    cx, cz = 2.5, 73
    pts = [(cx + 0.55 * math.cos(a / 16 * 2 * math.pi), fv + 0.003, cz + 13 * math.sin(a / 16 * 2 * math.pi)) for a in range(16)]
    Fl(pts, trim)
    pts = [(cx + 0.45 * math.cos(a / 16 * 2 * math.pi), fv + 0.004, cz + 10.5 * math.sin(a / 16 * 2 * math.pi)) for a in range(16)]
    Fl(pts, hexc("#ffd98a") if ON else hexc("#2a2a4a"))
    note = hexc("#2a1a30") if ON else trim
    Fl([(2.38, fv + 0.005, 67), (2.52, fv + 0.005, 67), (2.52, fv + 0.005, 71), (2.38, fv + 0.005, 71)], note)
    Fl([(2.48, fv + 0.005, 69), (2.52, fv + 0.005, 69), (2.52, fv + 0.005, 81), (2.48, fv + 0.005, 81)], note)
    Fl([(2.5, fv + 0.005, 79), (2.66, fv + 0.005, 77), (2.66, fv + 0.005, 80), (2.5, fv + 0.005, 82)], note)
    # ventanas de los lados
    for u in (0.55, 3.75):
        win(Fl, u, fv, 22, 44, 0.6, hexc("#3a5a8a"), trim, lit=ON)
    for v in (1.0, 2.6):
        side_win(Fl, 4.801, v, 28, 60, 0.7, hexc("#3a5a8a"), trim)
    # letrero sobre la puerta
    Fl([(0.6, fv + 0.004, 46), (4.4, fv + 0.004, 46), (4.4, fv + 0.004, 56), (0.6, fv + 0.004, 56)], hexc("#2a1a30"))
    front_text(Fl, "KARAOKE", 0.75, 4.25, fv + 0.005, 54.5, 1.6, hexc("#ffe08a") if ON else trim, r, W)
    # carteles a los lados de la puerta
    Fl([(1.2, fv + 0.003, 14), (1.7, fv + 0.003, 14), (1.7, fv + 0.003, 38), (1.2, fv + 0.003, 38)], hexc("#e0c8a0"))
    Fl([(1.28, fv + 0.004, 24), (1.62, fv + 0.004, 24), (1.62, fv + 0.004, 34), (1.28, fv + 0.004, 34)], hexc("#c84a6a"))
    Fl([(3.3, fv + 0.003, 14), (3.8, fv + 0.003, 14), (3.8, fv + 0.003, 38), (3.3, fv + 0.003, 38)], hexc("#e0c8a0"))
    Fl([(3.38, fv + 0.004, 24), (3.72, fv + 0.004, 24), (3.72, fv + 0.004, 34), (3.38, fv + 0.004, 34)], hexc("#4a8ac8"))


# ════════════════════ casas del barrio ════════════════════
def house(wall_hex, roof_hex, door_hex):
    def draw(i, w, d, r):
        P, B, Fl = axes(i, r)
        wall = hexc(wall_hex)
        roof = hexc(roof_hex)
        B(0.15, 0.25, 0, 3.7, 3.5, 5, hexc("#8a8680"))
        B(0.25, 0.35, 5, 3.5, 3.3, 52, wall)
        fv = 3.651
        # tablas horizontales
        for z in range(13, 57, 8):
            i.line(P(0.25, fv, z), P(3.75, fv, z), shade(wall, 0.88), 1)
        # puerta con escalón
        Fl([(2.1, fv, 5), (2.7, fv, 5), (2.7, fv, 40), (2.1, fv, 40)], hexc(door_hex))
        Fl([(2.55, fv + 0.002, 20), (2.6, fv + 0.002, 20), (2.6, fv + 0.002, 24), (2.55, fv + 0.002, 24)], hexc("#f6d365"))
        Fl([(2.06, fv + 0.001, 40), (2.74, fv + 0.001, 40), (2.74, fv + 0.001, 43), (2.06, fv + 0.001, 43)], shade(wall, 0.7))
        B(1.95, 3.65, 0, 0.9, 0.3, 4, hexc("#b8b6b1"))
        # ventanas con jardinera
        for u in (0.6, 3.0):
            win(Fl, u, fv, 22, 42, 0.55, hexc("#7cb0d6"), hexc("#f4f1e8"), lit=ON)
            B(u - 0.05, 3.62, 17, 0.65, 0.16, 5, hexc("#8a5a35"))
            for k in range(4):
                Fl([(u + k * 0.17, 3.79, 22), (u + k * 0.17 + 0.08, 3.79, 22), (u + k * 0.17 + 0.08, 3.79, 25), (u + k * 0.17, 3.79, 25)], hexc(("#e0453a", "#f6d365", "#c84ab0", "#f08a3c")[k]))
        side_win(Fl, 3.751, 1.3, 26, 44, 0.7, hexc("#7cb0d6"), hexc("#f4f1e8"))
        # chimenea y techo de dos aguas
        B(0.7, 1.0, 60, 0.35, 0.35, 44, hexc("#9a5a45"))
        Fl([(0.05, 0.15, 57), (3.95, 0.15, 57), (3.95, 2.0, 96), (0.05, 2.0, 96)], shade(roof, 0.7))
        Fl([(3.75, 0.35, 57), (3.75, 3.65, 57), (3.75, 2.0, 92)], shade(wall, 0.82), outline=INK)
        Fl([(0.05, 3.85, 57), (3.95, 3.85, 57), (3.95, 2.0, 96), (0.05, 2.0, 96)], roof, outline=INK)
        for k in range(1, 7):
            z = 57 + 39 * k / 7
            v = 3.85 - 1.85 * k / 7
            i.line(P(0.05, v, z), P(3.95, v, z), shade(roof, 0.8), 1)
        # ventanita del ático
        side_win(Fl, 3.752, 1.75, 64, 76, 0.5, hexc("#7cb0d6"), hexc("#f4f1e8"))

    return draw


# ════════════════════ boca de la mina ════════════════════
def f_wd_cave(i, w, d, r):
    P, B, Fl = axes(i, r)
    rock = hexc("#7a7068")
    # montículo de roca escalonado
    for (u, v, z, su, sv, sz, k) in (
        (0.0, 0.2, 0, 5.0, 2.8, 40, 1.0),
        (0.2, 0.3, 40, 4.6, 2.4, 26, 0.92),
        (0.6, 0.4, 66, 3.6, 1.9, 20, 0.85),
        (1.3, 0.5, 86, 2.2, 1.2, 12, 0.8),
        (0.1, 1.6, 0, 1.0, 1.35, 52, 0.95),
        (3.9, 1.5, 0, 1.0, 1.45, 48, 0.9),
    ):
        B(u, v, z, su, sv, sz, shade(rock, k))
    fv = 2.951
    # arco oscuro
    pts = [(2.5 + 0.95 * math.cos(math.pi * a / 12), fv, 4 + 50 * math.sin(math.pi * a / 12)) for a in range(13)]
    Fl([(1.55, fv, 0)] + pts + [(3.45, fv, 0)], hexc("#140c10"))
    # marco de madera
    wood = hexc("#7a5236")
    B(1.5, 2.85, 0, 0.18, 0.18, 54, wood)
    B(3.32, 2.85, 0, 0.18, 0.18, 54, wood)
    B(1.4, 2.82, 54, 2.2, 0.24, 8, wood)
    # letrero
    Fl([(1.95, fv + 0.08, 64), (3.05, fv + 0.08, 64), (3.05, fv + 0.08, 76), (1.95, fv + 0.08, 76)], hexc("#c9a06b"))
    front_text(Fl, "MINA", 2.02, 2.98, fv + 0.081, 74.5, 2.0, hexc("#3a2614"), r, 5)
    # vías que entran
    for u in (2.15, 2.8):
        Fl([(u, 2.9, 0.5), (u + 0.06, 2.9, 0.5), (u + 0.06, 3.0, 0.5), (u, 3.0, 0.5)], hexc("#5a5a62"))
    # faroles
    for u in (1.2, 3.65):
        B(u, 2.9, 30, 0.14, 0.14, 12, hexc("#3a3436"))
        Fl([(u + 0.02, 3.041, 32), (u + 0.12, 3.041, 32), (u + 0.12, 3.041, 40), (u + 0.02, 3.041, 40)], hexc("#ffd060") if ON else hexc("#6a5a3a"))
    # musgo y piedritas
    for (u, v, z) in ((0.3, 2.95, 40), (4.2, 2.95, 46), (1.0, 2.45, 66), (3.6, 2.2, 66)):
        Fl([(u, v, z), (u + 0.4, v, z), (u + 0.4, v, z + 2), (u, v, z + 2)], hexc("#5a8a3a"))


# ════════════════════ portón de la granja ════════════════════
def f_wd_gate(i, w, d, r):
    P, B, Fl = axes(i, r)
    W = 3
    wood = hexc("#8a5a35")
    B(0.15, 0.3, 0, 0.3, 0.3, 74, wood)
    B(2.55, 0.3, 0, 0.3, 0.3, 74, wood)
    B(0.0, 0.25, 70, 3.0, 0.4, 10, shade(wood, 1.1))
    # letrero colgando
    for u in (0.9, 2.1):
        i.line(P(u, 0.45, 70), P(u, 0.45, 62), hexc("#3a2614"), 1)
    Fl([(0.75, 0.46, 46), (2.25, 0.46, 46), (2.25, 0.46, 62), (0.75, 0.46, 62)], hexc("#e8d2a6"))
    front_text(Fl, "GRANJA", 0.85, 2.15, 0.461, 59, 2.2, hexc("#5a3a1a"), r, W)
    # hojas del portón abiertas hacia adentro
    for u0, u1 in ((0.45, 0.9), (2.1, 2.55)):
        for z in (8, 20, 32):
            Fl([(u0, 0.4, z), (u1, 0.2, z), (u1, 0.2, z + 3), (u0, 0.4, z + 3)], shade(wood, 1.15))
    # flores en los postes
    for u in (0.2, 2.6):
        for k, col in enumerate(("#e0453a", "#f6d365", "#c84ab0")):
            Fl([(u + k * 0.07, 0.61, 76), (u + k * 0.07 + 0.06, 0.61, 76), (u + k * 0.07 + 0.06, 0.61, 79), (u + k * 0.07, 0.61, 79)], hexc(col))


# ════════════════════ fuente de la plaza (animada) ════════════════════
def f_wd_fountain(i, w, d, r):
    P, B, Fl = axes(i, r)
    stone = hexc("#b8b2a6")
    water = hexc("#5ab0e0")
    # pila redonda de dos niveles
    i.flat(circle(1.5, 1.5, 1.42, 0, 28), shade(stone, 0.8))
    i.flat(circle(1.5, 1.5, 1.42, 12, 28), stone, outline=INK)
    i.flat(circle(1.5, 1.5, 1.22, 12.5, 28), water)
    # olas en el agua (cambian con el cuadro)
    for k in range(10):
        a = (k / 10) * 2 * math.pi + WFRAME * 0.4
        rr = 0.6 + 0.5 * ((k * 7 + WFRAME * 3) % 5) / 5
        x, y = 1.5 + rr * math.cos(a), 1.5 + rr * math.sin(a) * 0.9
        i.line(P(x - 0.08, y, 13), P(x + 0.08, y, 13), hexc("#c8ecff"), 1)
    B(1.3, 1.3, 12, 0.4, 0.4, 22, stone)
    i.flat(circle(1.5, 1.5, 0.55, 34, 18), stone, outline=INK)
    i.flat(circle(1.5, 1.5, 0.45, 34.5, 18), water)
    B(1.42, 1.42, 34, 0.16, 0.16, 12, stone)
    # chorro y caída del agua
    if ON:
        top = 54 + (WFRAME % 2) * 2
        i.line(P(1.5, 1.5, 46), P(1.5, 1.5, top), hexc("#e8f8ff"), 2)
        for k in range(6):
            a = k / 6 * 2 * math.pi + WFRAME * 0.5
            for t in range(4):
                f = t / 3
                x = 1.5 + math.cos(a) * 0.5 * f
                y = 1.5 + math.sin(a) * 0.5 * f
                z = top - 4 - 18 * f * f
                i.line(P(x, y, z), P(x, y, z - 2), hexc("#c8ecff" if (t + WFRAME) % 2 else "#ffffff"), 1)


# ════════════════════ piedra de viaje (animada) ════════════════════
def f_wd_stone(i, w, d, r):
    """Piedra de viaje: obelisco de bloques tallados sobre un pedestal de tres
    escalones con musgo, runas grabadas en marcos hundidos que se encienden de
    abajo hacia arriba, aro de bronce, garras que sostienen el cristal y el
    cristal flotando con chispas a su alrededor."""
    P, B, Fl = axes(i, r)
    rock = hexc("#6e6880")
    rock_l = shade(rock, 1.18)
    rock_d = shade(rock, 0.72)
    seam = shade(rock, 0.55)
    moss = hexc("#5f8a3a")
    moss_l = hexc("#86b04c")
    bronze = hexc("#b07a3a")
    bronze_l = hexc("#e0b060")
    # ── pedestal de tres escalones ──
    B(0.06, 0.06, 0, 0.88, 0.88, 4, shade(rock, 0.7))
    B(0.13, 0.13, 4, 0.74, 0.74, 4, shade(rock, 0.82))
    B(0.2, 0.2, 8, 0.6, 0.6, 3, shade(rock, 0.95))
    # bloques del escalón de abajo (juntas) y musgo en las orillas
    for u in (0.3, 0.52, 0.74):
        i.line(P(u, 0.94, 0.5), P(u, 0.94, 3.5), seam, 1)
        i.line(P(0.94, u, 0.5), P(0.94, u, 3.5), seam, 1)
    for (a, b, z, side) in ((0.1, 0.32, 4, "v"), (0.6, 0.78, 8, "v"), (0.2, 0.42, 8, "u"), (0.66, 0.9, 4, "u")):
        if side == "v":
            Fl([(a, 0.94 if z == 4 else 0.87, z), (b, 0.94 if z == 4 else 0.87, z), (b, 0.94 if z == 4 else 0.87, z - 1.5), (a + 0.04, 0.94 if z == 4 else 0.87, z - 2.2)], moss)
            i.line(P(a, 0.941 if z == 4 else 0.871, z), P(b, 0.941 if z == 4 else 0.871, z), moss_l, 1)
        else:
            Fl([(0.94 if z == 4 else 0.87, a, z), (0.94 if z == 4 else 0.87, b, z), (0.94 if z == 4 else 0.87, b, z - 2), (0.94 if z == 4 else 0.87, a + 0.05, z - 1.2)], moss)
    # ── el obelisco: se angosta hacia arriba (dos caras al frente) ──
    z0, z1 = 11, 56
    a0, b0, a1, b1 = 0.27, 0.73, 0.33, 0.67

    def at(z):
        t = (z - z0) / (z1 - z0)
        return a0 + (a1 - a0) * t, b0 + (b1 - b0) * t

    Fl([(a0, b0, z0), (b0, b0, z0), (b1, b1, z1), (a1, b1, z1)], rock, outline=INK)  # frente (+v)
    Fl([(b0, a0, z0), (b0, b0, z0), (b1, b1, z1), (b1, a1, z1)], rock_d, outline=INK)  # lado (+u)
    # arista iluminada y sombra al pie
    i.line(P(b0 - 0.01, b0, z0 + 1), P(b1 - 0.01, b1, z1 - 1), rock_l, 1)
    i.line(P(a0 + 0.02, b0, z0 + 1), P(a1 + 0.02, b1, z1 - 1), shade(rock, 1.08), 1)
    # juntas de los bloques
    for z in (21, 32, 44):
        a, b = at(z)
        i.line(P(a, b, z), P(b, b, z), seam, 1)
        i.line(P(b, a, z), P(b, b, z), shade(seam, 0.9), 1)
    # grietas y desgaste
    for (u0, z0_, u1, z1_) in ((0.36, 17, 0.4, 14), (0.4, 14, 0.38, 12), (0.6, 40, 0.63, 37)):
        a, b = at(z0_)
        i.line(P(u0, b + 0.001, z0_), P(u1, b + 0.001, z1_), seam, 1)
    a, b = at(27)
    i.line(P(b + 0.001, 0.4, 27), P(b + 0.001, 0.44, 24), seam, 1)
    # musgo que sube por la esquina de abajo
    Fl([(a0, b0 + 0.001, z0), (a0 + 0.1, b0 + 0.001, z0), (a0 + 0.04, b0 + 0.001, z0 + 5)], moss)
    Fl([(b0 + 0.001, b0 - 0.12, z0), (b0 + 0.001, b0, z0), (b0 + 0.001, b0 - 0.03, z0 + 4)], moss)
    # ── runas: un marco hundido en cada bloque y un glifo distinto en cada uno ──
    glow = [hexc("#4ac8f0"), hexc("#7ae0ff"), hexc("#c8f6ff"), hexc("#7ae0ff")]
    dark = hexc("#3a3848")
    # glifos en una rejilla de 3×4 (columna, fila de arriba a abajo)
    GLYPHS = [
        [(1, 0), (1, 1), (0, 1), (2, 1), (1, 2), (1, 3)],
        [(0, 0), (1, 0), (2, 0), (2, 1), (1, 2), (0, 3), (1, 3), (2, 3)],
        [(0, 0), (0, 1), (0, 2), (1, 1), (2, 0), (2, 2), (2, 3)],
        [(1, 0), (0, 1), (2, 1), (1, 2), (0, 3), (2, 3)],
    ]
    for k, zc in enumerate((15, 26, 37, 48)):
        on = glow[(k + WFRAME) % 4] if ON else hexc("#4e4c60")
        halo = shade(on, 0.75) if ON else dark
        a, b = at(zc)
        mid = (a + b) / 2
        # frente: marco hundido
        Fl([(mid - 0.09, b + 0.001, zc - 4), (mid + 0.09, b + 0.001, zc - 4), (mid + 0.09, b + 0.001, zc + 4), (mid - 0.09, b + 0.001, zc + 4)], dark)
        i.line(P(mid - 0.09, b + 0.002, zc - 4), P(mid + 0.09, b + 0.002, zc - 4), rock_l, 1)
        # lado: marco hundido
        Fl([(b + 0.001, mid - 0.09, zc - 4), (b + 0.001, mid + 0.09, zc - 4), (b + 0.001, mid + 0.09, zc + 4), (b + 0.001, mid - 0.09, zc + 4)], shade(dark, 0.85))
        for gx, gy in GLYPHS[k]:
            u = mid - 0.05 + gx * 0.05
            z = zc + 2.6 - gy * 1.9
            Fl([(u - 0.02, b + 0.003, z - 0.8), (u + 0.02, b + 0.003, z - 0.8), (u + 0.02, b + 0.003, z + 0.8), (u - 0.02, b + 0.003, z + 0.8)], on)
        for gx, gy in GLYPHS[(k + 2) % 4]:
            u = mid - 0.05 + gx * 0.05
            z = zc + 2.6 - gy * 1.9
            Fl([(b + 0.003, u - 0.02, z - 0.8), (b + 0.003, u + 0.02, z - 0.8), (b + 0.003, u + 0.02, z + 0.8), (b + 0.003, u - 0.02, z + 0.8)], halo if ON else shade(on, 0.85))
    # ── aro de bronce arriba del obelisco ──
    B(a1 - 0.03, a1 - 0.03, z1, (b1 - a1) + 0.06, (b1 - a1) + 0.06, 3, bronze)
    i.line(P(a1 - 0.03, b1 + 0.031, z1 + 2.5), P(b1 + 0.03, b1 + 0.031, z1 + 2.5), bronze_l, 1)
    for u in (a1 + 0.05, (a1 + b1) / 2, b1 - 0.05):
        Fl([(u - 0.015, b1 + 0.032, z1 + 0.8), (u + 0.015, b1 + 0.032, z1 + 0.8), (u + 0.015, b1 + 0.032, z1 + 2), (u - 0.015, b1 + 0.032, z1 + 2)], bronze_l)
    # ── punta en pirámide ──
    zt = z1 + 3
    top = (0.5, 0.5, zt + 8)
    Fl([(a1, b1, zt), (b1, b1, zt), top], shade(rock, 1.1), outline=INK)
    Fl([(b1, a1, zt), (b1, b1, zt), top], shade(rock, 0.82), outline=INK)
    # ── garras de bronce que sostienen el cristal ──
    for (u, v) in ((a1 + 0.04, b1 - 0.02), (b1 - 0.02, a1 + 0.04), (b1 - 0.04, b1 - 0.04)):
        i.line(P(u, v, zt + 1), P(0.5 + (u - 0.5) * 0.7, 0.5 + (v - 0.5) * 0.7, zt + 11), bronze, 2)
        i.line(P(0.5 + (u - 0.5) * 0.7, 0.5 + (v - 0.5) * 0.7, zt + 11), P(0.5 + (u - 0.5) * 0.5, 0.5 + (v - 0.5) * 0.5, zt + 13), bronze_l, 1)
    # ── cristal flotando, con caras y chispas ──
    if ON:
        zc = zt + 22 + (1, 2, 1, 0)[WFRAME]
        c0, c1, c2, c3 = hexc("#5ac8ee"), hexc("#9ae6ff"), hexc("#dafcff"), hexc("#ffffff")
        tipU, tipD = (0.5, 0.5, zc + 10), (0.5, 0.5, zc - 9)
        L_, R_, F_ = (0.38, 0.62, zc), (0.62, 0.38, zc), (0.62, 0.62, zc + 1)
        Fl([tipU, L_, F_], c2, outline=INK)
        Fl([tipU, F_, R_], c1, outline=INK)
        Fl([tipD, L_, F_], c1, outline=INK)
        Fl([tipD, F_, R_], c0, outline=INK)
        i.line(P(0.5, 0.5, zc + 8), P(0.56, 0.56, zc + 2), c3, 1)  # brillo
        # chispas que giran alrededor
        for k in range(3):
            ang = WFRAME * (math.pi / 2) + k * (2 * math.pi / 3)
            sx, sy = 0.5 + math.cos(ang) * 0.3, 0.5 + math.sin(ang) * 0.3
            sz = zc - 3 + k * 4
            col = c3 if (k + WFRAME) % 2 else c1
            i.line(P(sx, sy, sz), P(sx, sy, sz + 1), col, 1)
        # luz que cae del cristal a la punta
        i.line(P(0.5, 0.5, zc - 10), P(0.5, 0.5, zt + 9), shade(c1, 0.9), 1)


# ════════════════════ letrero de caminos ════════════════════
def f_wd_sign(i, w, d, r):
    P, B, Fl = axes(i, r)
    wood = hexc("#8a5a35")
    B(0.44, 0.44, 0, 0.12, 0.12, 52, shade(wood, 0.85))
    for z, u0, u1, col in ((44, 0.1, 0.85, "#c9a06b"), (34, 0.25, 0.95, "#b98552"), (24, 0.05, 0.75, "#c9a06b")):
        Fl([(u0, 0.57, z), (u1, 0.57, z), (u1 + 0.1, 0.57, z + 3.5), (u1, 0.57, z + 7), (u0, 0.57, z + 7)], hexc(col), outline=INK)
        i.line(P(u0 + 0.08, 0.571, z + 3.5), P(u1 - 0.08, 0.571, z + 3.5), hexc("#5a3a1a"), 1)


# ════════════════════ tablón (granjas / casas de otros) ════════════════════
def f_wd_board(i, w, d, r):
    P, B, Fl = axes(i, r)
    wood = hexc("#7a5236")
    B(0.15, 0.45, 0, 0.12, 0.12, 58, wood)
    B(1.73, 0.45, 0, 0.12, 0.12, 58, wood)
    B(0.1, 0.5, 22, 1.8, 0.1, 34, hexc("#a07448"))
    # techito
    Fl([(0.0, 0.35, 56), (2.0, 0.35, 56), (2.0, 0.75, 62), (0.0, 0.75, 62)], hexc("#7a3a2a"), outline=INK)
    # papeles
    for (u, z, col) in ((0.25, 40, "#f4f1e8"), (0.7, 44, "#f6e8b0"), (1.15, 38, "#e8f0f8"), (1.5, 44, "#f4f1e8"), (0.45, 27, "#f6d6d0"), (1.1, 26, "#f4f1e8")):
        Fl([(u, 0.601, z), (u + 0.3, 0.601, z), (u + 0.3, 0.601, z + 10), (u, 0.601, z + 10)], hexc(col))
        i.line(P(u + 0.05, 0.602, z + 7), P(u + 0.25, 0.602, z + 7), hexc("#8a8a9a"), 1)
        i.line(P(u + 0.05, 0.602, z + 4), P(u + 0.2, 0.602, z + 4), hexc("#8a8a9a"), 1)
        Fl([(u + 0.13, 0.603, z + 9), (u + 0.17, 0.603, z + 9), (u + 0.17, 0.603, z + 11), (u + 0.13, 0.603, z + 11)], hexc("#d84a3a"))


# ════════════════════ puestos del mercado ════════════════════
def stall(cols, goods):
    def draw(i, w, d, r):
        P, B, Fl = axes(i, r)
        B(0.05, 0.12, 0, 0.07, 0.07, 64, hexc("#8a5a35"))
        B(1.88, 0.12, 0, 0.07, 0.07, 64, hexc("#8a5a35"))
        B(0.05, 0.25, 0, 1.9, 0.65, 26, hexc("#a07448"))
        B(0.0, 0.2, 26, 2.0, 0.75, 4, hexc("#e8d2a6"))
        for k, col in enumerate(goods):
            u = 0.15 + k * 0.36
            B(u, 0.4, 30, 0.28, 0.32, 4, hexc("#8a5a35"))
            for j in range(3):
                Fl([(u + 0.04 + j * 0.08, 0.5, 34), (u + 0.1 + j * 0.08, 0.5, 34), (u + 0.1 + j * 0.08, 0.5, 38), (u + 0.04 + j * 0.08, 0.5, 38)], hexc(col))
        awning(i, P, B, Fl, 0.0, 2.0, 58, cols)

    return draw


furni("wd_cave", 5, 3, 110, f_wd_cave, toggle=True)
furni("wd_gate", 3, 1, 90, f_wd_gate)
furni_frames("wd_fountain", 3, 3, 70, f_wd_fountain)
furni_frames("wd_stone", 1, 1, 96, f_wd_stone)
furni("wd_sign", 1, 1, 60, f_wd_sign)
furni("wd_board", 2, 1, 70, f_wd_board)


def f_wd_qboard(i, w, d, r):
    """Tablón de misiones: el de siempre con un sello dorado y un estandarte"""
    f_wd_board(i, w, d, r)
    P, B, Fl = axes(i, r)
    Fl([(0.85, 0.604, 46), (1.15, 0.604, 46), (1.15, 0.604, 54), (0.85, 0.604, 54)], hexc("#e0b850"))
    Fl([(0.93, 0.605, 48), (1.07, 0.605, 48), (1.07, 0.605, 52), (0.93, 0.605, 52)], hexc("#a8283a"))
    B(1.88, 0.42, 58, 0.06, 0.06, 18, hexc("#4a3020"))
    Fl([(1.94, 0.45, 76), (1.94, 0.45, 64), (2.2, 0.45, 67), (1.94, 0.45, 70)], hexc("#c83a3a"), outline=INK)


furni("wd_qboard", 2, 1, 80, f_wd_qboard)
furni("wd_stall_a", 2, 1, 80, stall(("#e0453a", "#f4f1e8"), ("#e0453a", "#f6d365", "#7cc25a", "#f08a3c", "#c84ab0")))
furni("wd_stall_b", 2, 1, 80, stall(("#3e7ab8", "#f4f1e8"), ("#d8b070", "#c8955a", "#f0e0b0", "#a8643a", "#e8c880")))


# ════════════════════ estética medieval (Zedria) ════════════════════
FONT.update({
    "U": ["#.#", "#.#", "#.#", "#.#", "###"],
    "T": ["###", ".#.", ".#.", ".#.", ".#."],
    "B": ["##.", "#.#", "##.", "#.#", "##."],
    "D": ["##.", "#.#", "#.#", "#.#", "##."],
})
TIMBER = hexc("#4a3020")


def beams(i, P, u0, u1, fv, z0, z1, step=0.7, cross=True):
    """Entramado de madera en una cara del frente (+v): postes, travesaño y aspas"""
    u = u0
    posts = []
    while u <= u1 + 0.001:
        posts.append(u)
        u += step
    for u in posts:
        i.line(P(u, fv, z0), P(u, fv, z1), TIMBER, 2)
    i.line(P(u0, fv, z0), P(u1, fv, z0), TIMBER, 2)
    i.line(P(u0, fv, z1), P(u1, fv, z1), TIMBER, 2)
    if cross:
        for a, b in zip(posts, posts[1:]):
            i.line(P(a, fv, z0), P(b, fv, z1), TIMBER, 1)
            i.line(P(a, fv, z1), P(b, fv, z0), TIMBER, 1)


def side_beams(i, P, fu, v0, v1, z0, z1, step=0.7):
    v = v0
    while v <= v1 + 0.001:
        i.line(P(fu, v, z0), P(fu, v, z1), TIMBER, 2)
        v += step
    i.line(P(fu, v0, z0), P(fu, v1, z0), TIMBER, 2)
    i.line(P(fu, v0, z1), P(fu, v1, z1), TIMBER, 2)


def stone_front(i, P, u0, u1, fv, z0, z1, col, step=6):
    """Sillares de piedra en el frente"""
    k = 0
    z = z0
    while z < z1:
        i.line(P(u0, fv, z), P(u1, fv, z), shade(col, 0.72), 1)
        u = u0 + (0.18 if k % 2 else 0.0)
        while u < u1:
            i.line(P(u, fv, z), P(u, fv, min(z1, z + step)), shade(col, 0.72), 1)
            u += 0.36
        z += step
        k += 1


def leaded(Fl, u, fv, z0, z1, wu, lit):
    """Ventanita de vitral emplomado con postigos"""
    glass = hexc("#ffcf70") if lit else hexc("#3a4a5a")
    Fl([(u - 0.04, fv, z0 - 2), (u + wu + 0.04, fv, z0 - 2), (u + wu + 0.04, fv, z1 + 2), (u - 0.04, fv, z1 + 2)], TIMBER)
    Fl([(u, fv + 0.001, z0), (u + wu, fv + 0.001, z0), (u + wu, fv + 0.001, z1), (u, fv + 0.001, z1)], glass)
    for k in range(1, 3):
        z = z0 + (z1 - z0) * k / 3
        Fl([(u, fv + 0.002, z - 0.5), (u + wu, fv + 0.002, z - 0.5), (u + wu, fv + 0.002, z + 0.5), (u, fv + 0.002, z + 0.5)], shade(glass, 0.6))
    m = u + wu / 2
    Fl([(m - 0.01, fv + 0.002, z0), (m + 0.01, fv + 0.002, z0), (m + 0.01, fv + 0.002, z1), (m - 0.01, fv + 0.002, z1)], shade(glass, 0.6))
    # postigos abiertos
    sh = hexc("#6a4a2a")
    Fl([(u - 0.2, fv + 0.003, z0), (u - 0.05, fv + 0.003, z0), (u - 0.05, fv + 0.003, z1), (u - 0.2, fv + 0.003, z1)], sh)
    Fl([(u + wu + 0.05, fv + 0.003, z0), (u + wu + 0.2, fv + 0.003, z0), (u + wu + 0.2, fv + 0.003, z1), (u + wu + 0.05, fv + 0.003, z1)], sh)


def arch_door(Fl, i, P, uc, fv, z0, h, wu, wood="#6a4024"):
    """Puerta de madera con arco y clavos de hierro"""
    pts = [(uc - wu / 2, fv, z0)]
    for a in range(0, 9):
        t = math.pi - math.pi * a / 8
        pts.append((uc + wu / 2 * math.cos(t), fv, z0 + h - wu * 6 + wu * 6 * math.sin(t)))
    pts.append((uc + wu / 2, fv, z0))
    Fl(pts, hexc("#2a1a10"))
    pts2 = [(x if abs(x - uc) < wu / 2 - 0.04 else (uc - wu / 2 + 0.04 if x < uc else uc + wu / 2 - 0.04), v + 0.001, max(z0, z - 1.5)) for (x, v, z) in pts]
    Fl(pts2, hexc(wood))
    for du in (-wu / 4, 0, wu / 4):
        i.line(P(uc + du, fv + 0.002, z0 + 1), P(uc + du, fv + 0.002, z0 + h - wu * 6 - 2), shade(hexc(wood), 0.7), 1)
    for z in (z0 + 8, z0 + h * 0.55):
        Fl([(uc - wu / 2 + 0.05, fv + 0.003, z), (uc + wu / 2 - 0.05, fv + 0.003, z), (uc + wu / 2 - 0.05, fv + 0.003, z + 2), (uc - wu / 2 + 0.05, fv + 0.003, z + 2)], hexc("#3a3436"))
    Fl([(uc + wu / 4, fv + 0.004, z0 + h * 0.4), (uc + wu / 4 + 0.05, fv + 0.004, z0 + h * 0.4), (uc + wu / 4 + 0.05, fv + 0.004, z0 + h * 0.4 + 3), (uc + wu / 4, fv + 0.004, z0 + h * 0.4 + 3)], hexc("#c8a050"))


def steep_roof(i, P, Fl, u0, u1, v0, v1, z0, ztop, col, kind, wall):
    """Techo de dos aguas empinado (paja o teja) con su hastial a la derecha"""
    vm = (v0 + v1) / 2
    Fl([(u0, v0, z0), (u1, v0, z0), (u1, vm, ztop), (u0, vm, ztop)], shade(col, 0.68))
    Fl([(u1 - 0.2, v0 + 0.2, z0), (u1 - 0.2, v1 - 0.2, z0), (u1 - 0.2, vm, ztop - 4)], shade(wall, 0.8), outline=INK)
    Fl([(u0, v1, z0), (u1, v1, z0), (u1, vm, ztop), (u0, vm, ztop)], col, outline=INK)
    n = 9 if kind == "teja" else 7
    for k in range(1, n):
        z = z0 + (ztop - z0) * k / n
        v = v1 - (v1 - vm) * k / n
        i.line(P(u0, v, z), P(u1, v, z), shade(col, 0.78), 1)
    if kind == "paja":
        # mechones de paja colgando en el alero
        for k in range(int((u1 - u0) / 0.18)):
            u = u0 + 0.09 + k * 0.18
            i.line(P(u, v1, z0), P(u, v1 + 0.04, z0 - 3 - (k % 2) * 2), shade(col, 0.82), 1)
    else:
        for k in range(int((u1 - u0) / 0.3)):
            u = u0 + 0.15 + k * 0.3
            for j in range(1, n):
                z = z0 + (ztop - z0) * j / n
                v = v1 - (v1 - vm) * j / n
                i.line(P(u + (0.15 if j % 2 else 0), v, z), P(u + (0.15 if j % 2 else 0), v + (v1 - vm) / n, z - (ztop - z0) / n), shade(col, 0.82), 1)
    # cumbrera
    i.line(P(u0, vm, ztop), P(u1, vm, ztop), shade(col, 0.55), 2)


def medieval_house(plaster, roof_hex, kind, door_hex):
    def draw(i, w, d, r):
        P, B, Fl = axes(i, r)
        stone = hexc("#9a948a")
        wall = hexc(plaster)
        fv = 3.651
        # planta baja de piedra, alta de entramado (un poco volada)
        B(0.2, 0.3, 0, 3.6, 3.4, 30, stone)
        stone_front(i, P, 0.2, 3.8, fv + 0.0005, 0, 30, stone)
        B(0.15, 0.25, 30, 3.7, 3.5, 30, wall)
        beams(i, P, 0.15, 3.85, 3.751, 30, 60, step=0.74)
        side_beams(i, P, 3.851, 0.25, 3.75, 30, 60)
        # puerta y ventanas
        arch_door(Fl, i, P, 2.4, fv + 0.001, 0, 28, 0.6, door_hex)
        leaded(Fl, 0.75, fv + 0.001, 10, 22, 0.4, ON)
        for u in (0.7, 2.7):
            leaded(Fl, u, 3.752, 38, 52, 0.38, ON)
        side_win(Fl, 3.852, 1.6, 38, 52, 0.4, hexc("#ffcf70") if ON else hexc("#3a4a5a"), TIMBER)
        # farol junto a la puerta
        B(1.88, 3.66, 22, 0.1, 0.1, 8, hexc("#2a2a2e"))
        Fl([(1.89, 3.761, 23), (1.97, 3.761, 23), (1.97, 3.761, 29), (1.89, 3.761, 29)], hexc("#ffd060") if ON else hexc("#5a4a2a"))
        # chimenea de piedra y techo
        B(0.6, 1.0, 60, 0.45, 0.45, 58, stone)
        steep_roof(i, P, Fl, 0.0, 4.0, 0.05, 3.95, 60, 114, hexc(roof_hex), kind, wall)
        B(0.58, 0.98, 116, 0.5, 0.5, 4, shade(stone, 0.8))

    return draw


def f_games_hall(i, w, d, r):
    """Casa de Juegos (el casino): salón de piedra con estandartes y letrero colgante"""
    P, B, Fl = axes(i, r)
    W = 6
    stone = hexc("#8e8478")
    wall = hexc("#e8d8b8")
    fv = 4.701
    B(0.2, 0.3, 0, 5.6, 4.4, 48, stone)
    stone_front(i, P, 0.2, 5.8, fv + 0.0005, 0, 48, stone, 7)
    B(0.15, 0.25, 48, 5.7, 4.5, 34, wall)
    beams(i, P, 0.15, 5.85, 4.751, 48, 82, step=0.76)
    side_beams(i, P, 5.851, 0.25, 4.75, 48, 82, step=0.75)
    # portón doble con arco
    arch_door(Fl, i, P, 3.0, fv + 0.001, 0, 40, 1.1, "#5a3420")
    i.line(P(3.0, fv + 0.003, 1), P(3.0, fv + 0.003, 33), hexc("#2a1a10"), 1)
    # ventanas
    for u in (0.8, 1.7, 3.9, 4.8):
        leaded(Fl, u, fv + 0.001, 16, 34, 0.45, ON)
    for u in (0.9, 2.4, 3.6, 4.9):
        leaded(Fl, u - 0.2, 4.752, 58, 74, 0.4, ON)
    # estandartes rojos con un dado dorado
    for u in (1.35, 4.25):
        B(u - 0.05, 4.66, 80, 0.5, 0.06, 2, hexc("#4a3020"))
        Fl([(u, 4.73, 79), (u + 0.4, 4.73, 79), (u + 0.4, 4.73, 52), (u + 0.2, 4.73, 47), (u, 4.73, 52)], hexc("#a8283a"), outline=INK)
        Fl([(u + 0.12, 4.731, 62), (u + 0.28, 4.731, 62), (u + 0.28, 4.731, 70), (u + 0.12, 4.731, 70)], hexc("#e0b850"))
        for (du, dz) in ((0.16, 64), (0.24, 68), (0.2, 66)):
            Fl([(u + du - 0.01, 4.732, dz - 0.5), (u + du + 0.01, 4.732, dz - 0.5), (u + du + 0.01, 4.732, dz + 0.5), (u + du - 0.01, 4.732, dz + 0.5)], hexc("#5a1020"))
    # letrero colgante de madera
    B(2.0, 4.7, 46, 2.0, 0.08, 2, hexc("#2a2a2e"))
    for u in (2.25, 3.75):
        i.line(P(u, 4.79, 46), P(u, 4.79, 44), hexc("#2a2a2e"), 1)
    Fl([(2.1, 4.8, 36), (3.9, 4.8, 36), (3.9, 4.8, 44), (2.1, 4.8, 44)], hexc("#8a5a35"), outline=INK)
    front_text(Fl, "JUEGOS", 2.2, 3.8, 4.801, 42.5, 1.3, hexc("#ffe08a") if ON else hexc("#e8d2a6"), r, W)
    # antorchas a los lados del portón
    for u in (2.15, 3.75):
        B(u, 4.68, 22, 0.1, 0.12, 10, hexc("#4a3020"))
        if ON:
            Fl([(u - 0.02, 4.8, 32), (u + 0.12, 4.8, 32), (u + 0.05, 4.8, 39)], hexc("#ffb03a"))
    # techo de teja oscura y torrecita
    steep_roof(i, P, Fl, 0.0, 6.0, 0.05, 4.95, 82, 140, hexc("#5a4a5a"), "teja", wall)


def f_tavern(i, w, d, r):
    """Taberna del Bardo (el karaoke): dos pisos de entramado, letrero con un tarro"""
    P, B, Fl = axes(i, r)
    W = 5
    stone = hexc("#9a8e7e")
    wall = hexc("#e8cfa0")
    fv = 4.701
    B(0.2, 0.3, 0, 4.6, 4.4, 38, stone)
    stone_front(i, P, 0.2, 4.8, fv + 0.0005, 0, 38, stone, 7)
    B(0.12, 0.22, 38, 4.76, 4.56, 36, wall)
    beams(i, P, 0.12, 4.88, 4.781, 38, 74, step=0.68)
    side_beams(i, P, 4.881, 0.22, 4.78, 38, 74, step=0.7)
    arch_door(Fl, i, P, 2.5, fv + 0.001, 0, 32, 0.8, "#6a3a20")
    for u in (0.6, 3.75):
        leaded(Fl, u, fv + 0.001, 12, 28, 0.55, ON)
    for u in (0.5, 1.7, 2.9, 4.0):
        leaded(Fl, u, 4.782, 46, 64, 0.42, ON)
    # letrero colgante: tarro de cerveza
    B(3.3, 4.6, 34, 0.8, 0.08, 2, hexc("#2a2a2e"))
    Fl([(3.45, 4.75, 20), (4.05, 4.75, 20), (4.05, 4.75, 33), (3.45, 4.75, 33)], hexc("#8a5a35"), outline=INK)
    Fl([(3.58, 4.751, 22), (3.86, 4.751, 22), (3.86, 4.751, 30), (3.58, 4.751, 30)], hexc("#e0a030"))
    Fl([(3.58, 4.752, 29), (3.86, 4.752, 29), (3.86, 4.752, 31.5), (3.58, 4.752, 31.5)], hexc("#fff4e0"))
    Fl([(3.86, 4.752, 24), (3.95, 4.752, 24), (3.95, 4.752, 28), (3.86, 4.752, 28)], hexc("#e0a030"))
    # tabla con el nombre sobre la puerta
    Fl([(1.4, fv + 0.004, 34), (3.6, fv + 0.004, 34), (3.6, fv + 0.004, 41), (1.4, fv + 0.004, 41)], hexc("#5a3420"))
    front_text(Fl, "TABERNA", 1.5, 3.5, fv + 0.005, 39.8, 1.1, hexc("#ffe08a") if ON else hexc("#e8d2a6"), r, W)
    # barriles junto a la puerta
    for u in (0.5, 0.95):
        B(u, 4.75, 0, 0.38, 0.38, 14, hexc("#8a5a35"))
        i.line(P(u, 5.13, 4), P(u + 0.38, 5.13, 4), hexc("#3a3436"), 1)
        i.line(P(u, 5.13, 10), P(u + 0.38, 5.13, 10), hexc("#3a3436"), 1)
    steep_roof(i, P, Fl, 0.0, 5.0, 0.05, 4.95, 74, 128, hexc("#c8a050"), "paja", wall)
    B(3.6, 1.0, 74, 0.5, 0.5, 66, stone)


def f_dungeon(i, w, d, r):
    """Puerta de la mazmorra: arco de piedra con rastrillo, calavera y cadenas"""
    P, B, Fl = axes(i, r)
    W = 5
    stone = hexc("#6e6a72")
    fv = 2.951
    B(0.0, 0.3, 0, 5.0, 2.65, 30, shade(stone, 0.9))
    B(0.3, 0.5, 30, 4.4, 2.3, 22, stone)
    B(0.9, 0.7, 52, 3.2, 1.9, 16, shade(stone, 1.08))
    stone_front(i, P, 0.0, 5.0, fv - 0.0005, 0, 30, stone, 7)
    # arco y rastrillo
    pts = [(2.5 + 0.9 * math.cos(math.pi * a / 12), fv, 2 + 46 * math.sin(math.pi * a / 12)) for a in range(13)]
    Fl([(1.6, fv, 0)] + pts + [(3.4, fv, 0)], hexc("#0c0810"))
    for k in range(7):
        u = 1.72 + k * 0.26
        i.line(P(u, fv + 0.002, 0), P(u, fv + 0.002, 40 if 0 < k < 6 else 28), hexc("#4a4650"), 2)
    for z in (10, 22, 34):
        i.line(P(1.65, fv + 0.002, z), P(3.35, fv + 0.002, z), hexc("#4a4650"), 2)
    # cadenas en cruz (sellada)
    for a, b in (((1.6, 40), (3.4, 4)), ((1.6, 4), (3.4, 40))):
        i.line(P(a[0], fv + 0.004, a[1]), P(b[0], fv + 0.004, b[1]), hexc("#8a8690"), 2)
    Fl([(2.38, fv + 0.005, 18), (2.62, fv + 0.005, 18), (2.62, fv + 0.005, 26), (2.38, fv + 0.005, 26)], hexc("#c8a050"))
    # calavera en la clave del arco
    Fl([(2.3, fv + 0.003, 50), (2.7, fv + 0.003, 50), (2.7, fv + 0.003, 60), (2.3, fv + 0.003, 60)], hexc("#e8e0d0"))
    Fl([(2.36, fv + 0.004, 54), (2.46, fv + 0.004, 54), (2.46, fv + 0.004, 57), (2.36, fv + 0.004, 57)], hexc("#2a1a20"))
    Fl([(2.54, fv + 0.004, 54), (2.64, fv + 0.004, 54), (2.64, fv + 0.004, 57), (2.54, fv + 0.004, 57)], hexc("#2a1a20"))
    # hiedra
    for (u, z) in ((0.3, 26), (0.5, 20), (4.4, 28), (4.6, 18), (1.1, 48), (3.8, 46)):
        Fl([(u, fv + 0.003, z), (u + 0.25, fv + 0.003, z), (u + 0.25, fv + 0.003, z + 5), (u, fv + 0.003, z + 5)], hexc("#4a7a3a"))
    # ojos rojos en la oscuridad
    if ON:
        for u in (2.3, 2.6):
            Fl([(u, fv + 0.001, 24), (u + 0.06, fv + 0.001, 24), (u + 0.06, fv + 0.001, 26), (u, fv + 0.001, 26)], hexc("#ff3a3a"))


furni("wd_casino", 6, 5, 160, f_games_hall, toggle=True)
furni("wd_karaoke", 5, 5, 150, f_tavern, toggle=True)
furni("wd_house_a", 4, 4, 140, medieval_house("#efe2c4", "#c8a050", "paja", "#6a4024"), toggle=True)
furni("wd_house_b", 4, 4, 140, medieval_house("#e8d8b0", "#a8483a", "teja", "#5a3a2a"), toggle=True)
furni("wd_house_c", 4, 4, 140, medieval_house("#f2ece0", "#5a6474", "teja", "#7a4a2a"), toggle=True)
furni("wd_dungeon", 5, 3, 90, f_dungeon, toggle=True)
print("mundo listo")
