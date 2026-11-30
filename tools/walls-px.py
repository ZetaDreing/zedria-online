"""Paredes, pisos y molduras de la casa en pixel art (el estilo nuevo).

Se carga desde tools/hotel-art.py al final y pisa los pisos y paredes viejos
con los mismos nombres (los que la gente ya compró siguen funcionando).

PAREDES: cada diseño se pinta «de frente» en una tira plana de 32 × 112 (lo
que mide una casilla de pared) y luego se inclina para cada lado:
  <id>_l  pared izquierda (más oscura)    <id>_r  pared derecha
Las paredes «anchas» (murales) miden dos casillas: además guardan <id>_l1 y
<id>_r1, que el juego usa en las casillas impares para que el dibujo siga.

PISOS: se pintan vistos desde arriba en un cuadro de 32 × 32 texeles por
casilla y se pasan al rombo isométrico (cada texel = 2 × 1 pixeles, así las
líneas salen con la escalera 2:1 de siempre). Los pisos «cuádruples» miden
2 × 2 casillas (64 × 64) y guardan <id>, <id>_q1, <id>_q2 y <id>_q3.

PINTABLES: los diseños en grises (R = G = B) los pinta el juego del color que
elija el dueño (multiplicando). Lo que tiene color (zoclos de madera, etc.) se
queda igual.

MOLDURAS: trim_<id>_l/_r son capas transparentes (zoclo, lambrín, cenefas,
guirnaldas…) que van encima de cualquier pared.
"""

import colorsys
import math
import os

import numpy as np
from PIL import Image

WH = 112  # alto de la pared
TOP = 4  # filas del canto de arriba
BOARD = 8  # filas del zoclo


# ════════════════════ colores ════════════════════


def C(h):
    if isinstance(h, tuple):
        return h[:3]
    h = h.lstrip("#")
    return tuple(int(h[k : k + 2], 16) for k in (0, 2, 4))


def tone(c, k):
    """El mismo color k pasos más oscuro (k < 0) o más claro (k > 0), con
    cambio de matiz (sombras hacia violeta, luces hacia amarillo). Los grises
    se quedan grises (para que se puedan pintar)."""
    c = C(c)
    r, g, b = [v / 255 for v in c]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    gray = max(c) - min(c) <= 3
    if k < 0:
        v *= 0.86 ** (-k)
        if not gray:
            s = min(1.0, s * (1 + 0.1 * -k) + 0.02 * -k)
            h = _toward(h, 0.70, 0.022 * -k)
    elif k > 0:
        v = min(1.0, v + (1 - v) * 0.32 * k + 0.02 * k)
        if not gray:
            s *= 0.86**k
            h = _toward(h, 0.13, 0.018 * k)
    if gray:
        g8 = int(round(v * 255))
        return (g8, g8, g8)
    r, g, b = colorsys.hsv_to_rgb(h % 1, max(0, min(1, s)), max(0, min(1, v)))
    out = (int(round(r * 255)), int(round(g * 255)), int(round(b * 255)))
    # que siga teniendo color (si no, el juego lo pintaría)
    if max(out) - min(out) <= 4:
        out = (min(255, out[0] + 3), out[1], max(0, out[2] - 3))
    return out


def _toward(h, t, amt):
    d = ((t - h + 0.5) % 1) - 0.5
    return h + max(-abs(amt), min(abs(amt), d))


def G(v):
    """Gris (pintable)"""
    return (v, v, v)


def mix(a, b, t):
    a, b = C(a), C(b)
    return tuple(int(round(a[k] + (b[k] - a[k]) * t)) for k in range(3))


# ════════════════════ lienzo ════════════════════


class Cv:
    """Lienzo de pixeles que se repite a lo ancho (y a lo alto si wrapy)"""

    def __init__(s, w, h, base=None, wrapy=False):
        s.w, s.h, s.wrapy = w, h, wrapy
        s.a = np.zeros((h, w, 4), np.uint8)
        if base is not None:
            s.fill(base)

    def fill(s, c):
        s.a[:, :, :3] = C(c)
        s.a[:, :, 3] = 255

    def px(s, x, y, c):
        x = int(x) % s.w
        y = int(y)
        if s.wrapy:
            y %= s.h
        elif not 0 <= y < s.h:
            return
        if c is None:
            s.a[y, x] = 0
            return
        s.a[y, x, :3] = C(c)
        s.a[y, x, 3] = 255

    def get(s, x, y):
        x = int(x) % s.w
        y = int(y) % s.h if s.wrapy else max(0, min(s.h - 1, int(y)))
        return tuple(int(v) for v in s.a[y, x, :3])

    def rect(s, x, y, w, h, c):
        for yy in range(int(y), int(y + h)):
            for xx in range(int(x), int(x + w)):
                s.px(xx, yy, c)

    def hline(s, x, y, w, c):
        s.rect(x, y, w, 1, c)

    def vline(s, x, y, h, c):
        s.rect(x, y, 1, h, c)

    def stamp(s, rows, x, y, pal, flip=False):
        for j, row in enumerate(rows):
            if flip:
                row = row[::-1]
            for i, ch in enumerate(row):
                if ch in pal and pal[ch] is not None:
                    s.px(x + i, y + j, pal[ch])

    def speck(s, rng, dens, cols, y0=0, y1=None, only=None):
        y1 = s.h if y1 is None else y1
        for y in range(y0, y1):
            for x in range(s.w):
                if rng.random() < dens:
                    if only is not None and s.get(x, y) != C(only):
                        continue
                    s.px(x, y, cols[rng.integers(len(cols))])

    def line(s, x0, y0, x1, y1, c):
        n = int(max(abs(x1 - x0), abs(y1 - y0))) or 1
        for k in range(n + 1):
            s.px(round(x0 + (x1 - x0) * k / n), round(y0 + (y1 - y0) * k / n), c)

    def disc(s, cx, cy, r, c):
        for y in range(int(cy - r - 1), int(cy + r + 2)):
            for x in range(int(cx - r - 1), int(cx + r + 2)):
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r:
                    s.px(x, y, c)


def mirror(rows):
    """Motivo simétrico: se escribe la mitad izquierda (con la columna del centro)"""
    return [r + r[-2::-1] for r in rows]


def pnoise(n, beta, seed, m=None):
    """Ruido periódico (1/f^beta) de n × m, 0..1"""
    m = m or n
    r = np.random.default_rng(seed)
    w = r.standard_normal((m, n))
    fx, fy = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(m))
    rad = np.sqrt(fx * fx + fy * fy)
    rad[0, 0] = 1
    spec = np.fft.fft2(w) / rad**beta
    spec[0, 0] = 0
    out = np.real(np.fft.ifft2(spec))
    out -= out.min()
    return out / max(out.max(), 1e-9)


# ════════════════════ motivos (pixel art a mano) ════════════════════

DAMASK = mirror([
    ".....a",
    "....ab",
    ".....a",
    "..a..a",
    ".aa.aa",
    "a..aa.",
    "a.a..a",
    ".a..aa",
    "...aa.",
    "..a...",
    ".a..a.",
    ".a.aa.",
    "..aa..",
    "...a.a",
    "....aa",
    "...a.a",
    "..a..a",
    ".....a",
    "....a.",
])
FLEUR = mirror([
    "...a",
    "..ab",
    "a.ab",
    "aa.a",
    ".aaa",
    "..aa",
    ".aaa",
    "a..a",
    "...a",
])
ROSE = [
    "..bbb..",
    ".baaab.",
    "bacbcab",
    "babbcab",
    "baacaab",
    ".baaab.",
    "..bbbg.",
    ".gg.gg.",
    "g.....g",
]
SPRIG = [
    ".a.",
    "aba",
    ".ag",
    "..g",
    ".g.",
]
HEART = [
    ".aa.aa.",
    "abbabba",
    "abbbbba",
    "abbbbba",
    ".abbba.",
    "..aba..",
    "...a...",
]
STAR5 = [
    "..a..",
    "..a..",
    "aabaa",
    ".aaa.",
    ".a.a.",
]
TWINKLE = [
    ".a.",
    "aba",
    ".a.",
]
MOON = [
    ".aaa.",
    "aab..",
    "ab...",
    "aab..",
    ".aaa.",
]
SKULL = [
    ".aaaa.",
    "abbbba",
    "abbbba",
    "bccbcc",
    "bccbcc",
    "abbcbb",
    ".bbbb.",
    ".bcbc.",
]
CROSS = [
    ".a.",
    "aaa",
    ".a.",
    ".a.",
]
BAT = [
    "a.......a",
    "aa.a.a.aa",
    "aaaaaaaaa",
    "aaaabaaaa",
    ".aa.a.aa.",
    "..a...a..",
]
PAW = [
    ".a.a.",
    "a...a",
    "..b..",
    ".bbb.",
    ".bbb.",
]
STRAWB = [
    "..gg..",
    ".gggg.",
    "aabbaa",
    "abaaba",
    "aaaaba",
    ".abaa.",
    ".aaaa.",
    "..aa..",
]
CHERRY_B = [  # flor de cerezo
    ".a.a.",
    "aabaa",
    ".aca.",
    "aabaa",
    ".a.a.",
]
FISH = [
    "..aaa..b",
    ".acaaabb",
    "aaaaaab.",
    ".aaaaabb",
    "..aaa..b",
]
CLOUD = [
    "....aaa.....",
    "..aabbbaa...",
    ".abbbbbbba..",
    "abbbbbbbbbaa",
    "abbbbbbbbbbb",
    ".acccccccca.",
]
BOOK_TOPS = "abcdef"


# ════════════════════ paredes ════════════════════

WALLS = {}  # id → (función, ancha)
TRIMS = {}


def wall(name, wide=False):
    def deco(f):
        WALLS[name] = (f, wide)
        return f

    return deco


def trim(name):
    def deco(f):
        TRIMS[name] = f
        return f

    return deco


def finish(c, base, board="wood", cap=None, ink=None, shadow=True):
    """Canto de arriba (grosor de la pared) y zoclo de abajo"""
    gray = max(C(base)) - min(C(base)) <= 3
    capc = C(cap) if cap else tone(base, 2)
    ink = ink or (G(90) if gray else tone(base, -5))
    c.hline(0, 0, c.w, ink)
    c.hline(0, 1, c.w, capc)
    c.hline(0, 2, c.w, tone(capc, -1) if not gray else G(max(0, capc[0] - 14)))
    c.hline(0, 3, c.w, tone(base, -2))
    if shadow:
        for x in range(c.w):
            c.px(x, 4, mix(c.get(x, 4), tone(base, -2), 0.55))
    if board:
        b = {"wood": "#7a4a2c", "dark": "#3a2c2a", "white": "#efe8da", "stone": "#7d7670"}.get(board, board)
        y = WH - BOARD
        for x in range(c.w):
            c.px(x, y - 1, mix(c.get(x, y - 1), tone(base, -2), 0.6))
        c.hline(0, y, c.w, tone(b, -3))
        c.hline(0, y + 1, c.w, tone(b, 2))
        c.rect(0, y + 2, c.w, 4, b)
        c.hline(0, y + 3, c.w, tone(b, 1))
        c.hline(0, y + 6, c.w, tone(b, -1))
        c.hline(0, y + 7, c.w, tone(b, -3))


def project(flat, side, f):
    """La tira plana inclinada para el lado izquierdo o derecho"""
    w = flat.shape[1]
    out = np.zeros((WH + 16, w, 4), np.uint8)
    for x in range(w):
        dy = (w - 1 - x) // 2 if side == "l" else x // 2
        col = flat[:, x].astype(float)
        col[:, :3] *= f
        out[dy : dy + WH, x] = np.clip(col, 0, 255).astype(np.uint8)
    return out


def save_wall(save, name, c, wide):
    """Guarda <name>_l/_r (y _l1/_r1 si es ancha)"""
    if not wide:
        save(Image.fromarray(project(c.a, "l", 0.86)), f"{name}_l")
        save(Image.fromarray(project(c.a, "r", 1.0)), f"{name}_r")
        return
    a, b = c.a[:, :32], c.a[:, 32:]
    # Derecha: x = 0, 1, 2… va de izquierda a derecha en pantalla
    save(Image.fromarray(project(a, "r", 1.0)), f"{name}_r")
    save(Image.fromarray(project(b, "r", 1.0)), f"{name}_r1")
    # Izquierda: y = 0, 1, 2… va de derecha a izquierda en pantalla
    save(Image.fromarray(project(b, "l", 0.86)), f"{name}_l")
    save(Image.fromarray(project(a, "l", 0.86)), f"{name}_l1")


# ── papeles reutilizables ──


def plaster(c, base, rng, dens=0.05):
    c.fill(base)
    c.speck(rng, dens, [tone(base, -1), tone(base, 1)])
    c.speck(rng, dens / 5, [tone(base, -2)])


def stripes(c, base, s1, s2=None, rng=None):
    s2 = s2 or tone(s1, -1)
    c.fill(base)
    for x0 in range(0, c.w, 16):
        c.rect(x0 + 9, 0, 6, WH, s1)
        c.vline(x0 + 8, 0, WH, s2)
        c.vline(x0 + 15, 0, WH, s2)
        c.vline(x0 + 3, 0, WH, tone(base, 1))
        c.vline(x0 + 4, 0, WH, tone(base, -1) if max(C(base)) > 60 else tone(base, 1))
    if rng is not None:
        c.speck(rng, 0.02, [tone(base, -1)], only=base)


def bricks(c, base, mortar, rng, bw=16, bh=7, hi=True):
    c.fill(mortar)
    for row, y in enumerate(range(0, WH, bh + 1)):
        off = 0 if row % 2 else bw // 2
        for x0 in range(off - bw, c.w, bw):
            col = tone(base, float(rng.choice([-0.6, -0.3, 0, 0, 0.3])))
            c.rect(x0 + 1, y + 1, bw - 1, bh, col)
            if hi:
                c.hline(x0 + 1, y + 1, bw - 2, tone(col, 1))
                c.vline(x0 + 1, y + 1, bh - 1, tone(col, 1))
                c.hline(x0 + 2, y + bh, bw - 2, tone(col, -1))
            for _ in range(2):
                c.px(x0 + 2 + rng.integers(bw - 3), y + 2 + rng.integers(max(1, bh - 2)), tone(col, rng.choice([-1, 1])))


def planks_v(c, base, rng, pw=8, gap=None, knots=True):
    c.fill(base)
    gap = gap or tone(base, -3)
    for x0 in range(0, c.w, pw):
        k = int(rng.choice([-1, 0, 0, 1]))
        col = tone(base, k)
        c.rect(x0, 0, pw, WH, col)
        c.vline(x0, 0, WH, gap)
        c.vline(x0 + 1, 0, WH, tone(col, 1))
        # vetas
        for _ in range(7):
            gx = x0 + 2 + rng.integers(pw - 3)
            gy = rng.integers(WH)
            c.vline(gx, gy, 4 + rng.integers(14), tone(col, -1))
        if knots and rng.random() < 0.6:
            ky = 10 + rng.integers(WH - 30)
            kx = x0 + 3 + rng.integers(max(1, pw - 5))
            c.px(kx, ky, tone(col, -2))
            c.px(kx + 1, ky, tone(col, -2))
            c.px(kx, ky - 1, tone(col, -1))
            c.px(kx + 1, ky + 1, tone(col, -1))
        # uniones de tabla
        jy = rng.integers(20, WH - 20)
        c.hline(x0 + 1, jy, pw - 1, gap)


def grid_tiles(c, base, grout, tw, th, rng, y0=0, y1=WH, stagger=False, bevel=True, var=True):
    c.rect(0, y0, c.w, y1 - y0, grout)
    for row, y in enumerate(range(y0, y1, th)):
        off = (tw // 2) if (stagger and row % 2) else 0
        for x in range(off - tw, c.w, tw):
            col = tone(base, int(rng.choice([-1, 0, 0, 0]))) if var else C(base)
            hh = min(th - 1, y1 - y - 1)
            if hh <= 0:
                continue
            c.rect(x + 1, y + 1, tw - 1, hh, col)
            if bevel:
                c.hline(x + 1, y + 1, tw - 2, tone(col, 2))
                c.vline(x + 1, y + 1, hh - 1, tone(col, 1))
                if hh > 2:
                    c.hline(x + 2, y + hh, tw - 2, tone(col, -1))
                c.px(x + 2, y + 2, tone(col, 3))


def damask(c, base, motif, hi=None, rng=None, sx=16, sy=24, shape=DAMASK):
    c.fill(base)
    if rng is not None:
        c.speck(rng, 0.03, [tone(base, -1), tone(base, 1)])
    pal = {"a": motif, "b": hi or tone(motif, 2)}
    w = len(shape[0])
    for k, y in enumerate(range(-sy, WH + sy, sy // 2)):
        x = (sx // 2 if k % 2 else 0) - w // 2 + sx // 2
        for xx in range(x, c.w + x, sx):
            c.stamp(shape, xx, y, pal)


def halfdrop(c, motif, pal, sx, sy, ox=0, oy=0, flipalt=False):
    w = len(motif[0])
    for k, y in enumerate(range(-sy + oy, WH + sy, sy // 2)):
        x = ox + (sx // 2 if k % 2 else 0) - w // 2
        for xx in range(x, c.w + x, sx):
            c.stamp(motif, xx, y, pal, flip=flipalt and k % 2 == 1)


# ── diseños ──


@wall("wall_plain")
def _(c, rng):
    plaster(c, "#d8cbb5", rng)
    finish(c, "#d8cbb5", "wood")


@wall("wall_bricks")
def _(c, rng):
    bricks(c, "#b3523a", "#8c7466", rng)
    finish(c, "#b3523a", "stone", cap="#c9b8a4")


@wall("wall_white_bricks")
def _(c, rng):
    bricks(c, "#ece5d8", "#bfb3a2", rng)
    finish(c, "#ece5d8", "#8a8178")


@wall("wall_wood")
def _(c, rng):
    planks_v(c, "#8a5a35", rng)
    finish(c, "#8a5a35", "dark", cap="#b07a4a")


@wall("wall_light_wood")
def _(c, rng):
    planks_v(c, "#dcb98a", rng)
    finish(c, "#dcb98a", "wood", cap="#ecd3aa")


@wall("wall_stripes")
def _(c, rng):
    stripes(c, "#a8d0d2", "#7fb0b5", "#5f949a", rng)
    finish(c, "#a8d0d2", "white")


for _sid, _b, _s1, _s2, _bd in [
    ("wall_stripes_redblack", "#c63d4f", "#2b2b33", "#1f1f26", "dark"),
    ("wall_stripes_pink", "#f6d3dc", "#e9a9b9", None, "white"),
    ("wall_stripes_lilac", "#ddd4f4", "#bcaee9", None, "white"),
    ("wall_stripes_mint", "#cdeee0", "#a3d6c0", None, "white"),
    ("wall_stripes_yellow", "#f8e7b4", "#ebcf83", None, "wood"),
    ("wall_stripes_peach", "#f9dac4", "#eeb48f", None, "white"),
    ("wall_stripes_blue", "#c6ddf0", "#9dbfe0", None, "white"),
    ("wall_stripes_bw", "#f3efe7", "#3d3554", "#2a2440", "dark"),
    ("wall_stripes_navy", "#2f3a5c", "#4a5880", "#232b45", "dark"),
]:

    def _mk(b=_b, s1=_s1, s2=_s2, bd=_bd):
        def f(c, rng):
            stripes(c, b, s1, s2, rng)
            finish(c, b, bd)

        return f

    WALLS[_sid] = (_mk(), False)


def trellis(c, base, line, rng):
    c.fill(base)
    c.speck(rng, 0.03, [tone(base, -1)])
    for x in range(c.w):
        for y in range(WH):
            u = (x + y // 2) % 16
            v = (x - y // 2) % 16
            if u == 0 or v == 0:
                c.px(x, y, line)
    for y in range(0, WH, 16):
        for x in range(0, c.w, 16):
            for dx, dy in ((0, 0), (8, 16)):
                c.px(x + dx, y + dy, tone(line, -1))


@wall("wall_pink")
def _(c, rng):
    trellis(c, "#f6d3dc", "#eab2c1", rng)
    halfdrop(c, ["a"], {"a": "#ffffff"}, 16, 32, 8, 8)
    finish(c, "#f6d3dc", "white")


@wall("wall_lavender")
def _(c, rng):
    trellis(c, "#ddd4f4", "#c2b4ea", rng)
    finish(c, "#ddd4f4", "white")


@wall("wall_dots")
def _(c, rng):
    c.fill("#cdeee0")
    dot = [".a.", "aba", ".a."]
    halfdrop(c, dot, {"a": "#a3d6c0", "b": "#ffffff"}, 12, 12, 0, 6)
    finish(c, "#cdeee0", "white")


@wall("wall_checker")
def _(c, rng):
    c.fill("#f8e7b4")
    for y in range(0, WH, 8):
        for x in range(0, c.w, 8):
            if (x // 8 + y // 8) % 2:
                c.rect(x, y, 8, 8, "#eccf7c")
                c.hline(x, y, 8, "#f3dc98")
    finish(c, "#f8e7b4", "wood")


@wall("wall_kitchen")
def _(c, rng):
    plaster(c, "#f3ecdd", rng, 0.03)
    grid_tiles(c, "#a9d6e6", "#e8f2f4", 8, 8, rng, 44, WH)
    c.hline(0, 43, c.w, "#6f9fb2")
    c.hline(0, 44, c.w, "#d6eef5")
    finish(c, "#f3ecdd", "#6f9fb2")


@wall("wall_flowers")
def _(c, rng):
    plaster(c, "#fbf3e4", rng, 0.02)
    for k, col in enumerate(["#e06a7a", "#7a8ae0", "#e8b44a"]):
        halfdrop(c, SPRIG, {"a": col, "b": "#fff4c8", "g": "#6fa45a"}, 32, 36, 4 + k * 11, k * 12)
    finish(c, "#fbf3e4", "#d9a3ae")


@wall("wall_stone")
def _(c, rng):
    stone_blocks(c, "#a9a39a", "#6f6a64", rng)
    finish(c, "#a9a39a", "dark", cap="#bdb7ad")


def stone_blocks(c, base, joint, rng, hmin=9, hmax=13, wmin=9, wmax=16):
    c.fill(joint)
    y = 0
    while y < WH:
        h = int(rng.integers(hmin, hmax + 1))
        x = int(rng.integers(0, 8))
        start = x
        widths = []
        while sum(widths) < c.w:
            widths.append(int(rng.integers(wmin, wmax + 1)))
        widths[-1] -= sum(widths) - c.w
        if widths[-1] < 5:
            extra = widths.pop()
            widths[-1] += extra
        for w in widths:
            col = tone(base, int(rng.choice([-1, 0, 0, 1])))
            for yy in range(y + 1, min(WH, y + h)):
                for xx in range(x + 1, x + w):
                    c.px(xx, yy, col)
            c.hline(x + 1, y + 1, w - 2, tone(col, 1))
            c.vline(x + 1, y + 1, h - 2, tone(col, 1))
            c.hline(x + 2, y + h - 1, w - 2, tone(col, -1))
            c.vline(x + w - 1, y + 2, h - 2, tone(col, -1))
            for _ in range(3):
                c.px(x + 2 + rng.integers(max(1, w - 3)), y + 2 + rng.integers(max(1, h - 3)), tone(col, int(rng.choice([-1, 1]))))
            x += w
        y += h
    _ = start


@wall("wall_window")
def _(c, rng):
    plaster(c, "#ece2d0", rng, 0.03)
    window(c, 4, 22, 24, 52)
    finish(c, "#ece2d0", "wood")


def window(c, x, y, w, h, curtain="#e07a8e"):
    fr, frd = "#f4efe6", "#b8ab98"
    c.rect(x - 1, y - 1, w + 2, h + 3, tone("#ece2d0", -2))
    c.rect(x, y, w, h, fr)
    # vidrio: cielo con brillo
    gx, gy, gw, gh = x + 2, y + 2, w - 4, h - 4
    for yy in range(gh):
        col = mix("#8cc8ee", "#cfe9f8", yy / gh)
        c.hline(gx, gy + yy, gw, col)
    c.disc(gx + gw - 6, gy + 8, 3, "#ffffff")
    for k in range(4):
        c.px(gx + 3 + k, gy + gh - 6 - k, "#e8f6ff")
        c.px(gx + 4 + k, gy + gh - 6 - k, "#e8f6ff")
    c.vline(x + w // 2, y + 1, h - 2, fr)
    c.hline(x + 1, y + h // 2, w - 2, fr)
    c.vline(x + w // 2 + 1, y + 1, h - 2, frd)
    c.hline(x + 1, y + h // 2 + 1, w - 2, frd)
    # repisa
    c.rect(x - 2, y + h, w + 4, 2, "#ffffff")
    c.hline(x - 2, y + h + 2, w + 4, frd)
    # cortinas
    cd = tone(curtain, -1)
    for side in (0, 1):
        cx = x - 2 if side == 0 else x + w - 3
        for yy in range(y - 3, y + h - 6):
            wv = 5 if yy < y + h // 2 else 5 - min(3, (yy - y - h // 2) // 4)
            for k in range(wv):
                xx = cx + (k if side == 0 else 4 - k)
                c.px(xx, yy, curtain if (xx + yy // 3) % 3 else cd)
        c.px(cx + 2, y + h // 2, "#f8d77a")
    c.rect(x - 4, y - 5, w + 8, 2, "#8a5a35")
    c.px(x - 5, y - 5, "#5a3a22")
    c.px(x + w + 4, y - 5, "#5a3a22")


@wall("wall_hearts")
def _(c, rng):
    plaster(c, "#f9dbe1", rng, 0.02)
    halfdrop(c, HEART, {"a": "#d94a6a", "b": "#f27c96"}, 16, 22, 0, 4)
    halfdrop(c, TWINKLE, {"a": "#ffffff", "b": "#ffffff"}, 16, 22, 8, 15)
    finish(c, "#f9dbe1", "white")


@wall("wall_wainscot")
def _(c, rng):
    plaster(c, "#bcd7ea", rng, 0.02)
    beadboard(c, "#f4f0e6", 62)
    finish(c, "#bcd7ea", "white")


def beadboard(c, col, y0, y1=WH):
    c.rect(0, y0, c.w, y1 - y0, col)
    for x in range(0, c.w, 4):
        c.vline(x, y0 + 4, y1 - y0 - 4, tone(col, -2))
        c.vline(x + 1, y0 + 4, y1 - y0 - 4, tone(col, 1))
    c.hline(0, y0, c.w, tone(col, -3))
    c.hline(0, y0 + 1, c.w, tone(col, 2))
    c.hline(0, y0 + 2, c.w, col)
    c.hline(0, y0 + 3, c.w, tone(col, -2))


@wall("wall_space", wide=True)
def _(c, rng):
    n = pnoise(64, 1.6, 5, WH)
    for y in range(WH):
        for x in range(64):
            v = n[y, x]
            col = "#141838"
            if v > 0.62:
                col = "#2a2058" if (x + y) % 2 or v > 0.7 else "#141838"
            if v > 0.74:
                col = "#3e2a72"
            if v > 0.82:
                col = "#5a3a8a" if (x + y) % 2 or v > 0.86 else "#3e2a72"
            c.px(x, y, col)
    c.speck(rng, 0.02, ["#8a8ac8", "#5a5a9a"])
    for _ in range(9):
        c.stamp(TWINKLE, rng.integers(64), rng.integers(6, WH - 12), {"a": "#9ab8ff", "b": "#ffffff"})
    # planeta con anillo
    cx, cy = 44, 34
    for y in range(-7, 8):
        for x in range(-7, 8):
            d = x * x + y * y
            if d <= 49:
                col = "#e8884a" if (y + 7) % 4 < 2 else "#d0663a"
                if x + y < -5:
                    col = "#f6b07a"
                if x + y > 5:
                    col = "#9a4a2a"
                c.px(cx + x, cy + y, col)
    for x in range(-12, 13):
        y = round(x * 0.25)
        if not (x * x + y * y < 49 and x > -2):
            c.px(cx + x, cy + y + 1, "#f0d8a8")
            c.px(cx + x, cy + y + 2, "#b89a70")
    c.disc(14, 70, 3, "#c8d8e8")
    c.px(13, 69, "#ffffff")
    c.px(15, 72, "#8a9ab0")
    finish(c, "#141838", "#2a2a4a", cap="#3a3a6a")


# ── nuevos ──

for _id, _base, _mot, _hi, _bd in [
    ("wall_damask_red", "#7a1f2b", "#b4444c", "#d8707a", "dark"),
    ("wall_damask_green", "#1f4d3a", "#3a8060", "#62a882", "dark"),
    ("wall_damask_navy", "#1f2a4d", "#b89a4e", "#e0c47a", "dark"),
    ("wall_damask_gold", "#e3c98a", "#c4a058", "#f2e0aa", "wood"),
    ("wall_damask_black", "#1c1820", "#4a3c58", "#6e5a82", "dark"),
]:

    def _mk(b=_base, m=_mot, h=_hi, bd=_bd):
        def f(c, rng):
            damask(c, b, m, h, rng)
            finish(c, b, bd)

        return f

    WALLS[_id] = (_mk(), False)


@wall("wall_roses")
def _(c, rng):
    plaster(c, "#f4e7d4", rng, 0.02)
    # enredadera fina
    for x0 in (8, 24):
        for y in range(WH):
            c.px(x0 + round(2 * math.sin(y / 5)), y, "#a8b88a")
    halfdrop(c, ROSE, {"a": "#d24a5a", "b": "#a32c3e", "c": "#f07a86", "g": "#5e8a4a"}, 16, 28, 0, 2)
    halfdrop(c, ["ab", "b."], {"a": "#e8b4be", "b": "#7aa05e"}, 16, 28, 8, 16)
    finish(c, "#f4e7d4", "#7a4a2c")


@wall("wall_sakura", wide=True)
def _(c, rng):
    c.fill("#fbeef0")
    c.speck(rng, 0.02, ["#f4dde2"])
    br, brl = "#5a3a3a", "#7a5050"
    # ramas
    pts = [(-4, 30), (10, 36), (22, 33), (36, 42), (50, 38), (68, 30)]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        c.line(x0, y0, x1, y1, br)
        c.line(x0, y0 - 1, x1, y1 - 1, brl)
    for (x0, y0, x1, y1) in [(22, 33, 28, 20), (36, 42, 32, 56), (50, 38, 58, 50), (10, 36, 6, 24)]:
        c.line(x0, y0, x1, y1, br)
    pts2 = [(-4, 84), (14, 78), (30, 88), (46, 80), (68, 84)]
    for (x0, y0), (x1, y1) in zip(pts2, pts2[1:]):
        c.line(x0, y0, x1, y1, br)
        c.line(x0, y0 - 1, x1, y1 - 1, brl)
    for (x0, y0, x1, y1) in [(14, 78, 18, 66), (46, 80, 42, 68), (30, 88, 36, 96)]:
        c.line(x0, y0, x1, y1, br)
    for x, y in [(28, 19), (6, 23), (32, 56), (58, 50), (18, 65), (42, 67), (36, 96), (12, 34), (24, 31), (48, 37), (2, 82), (28, 86), (60, 82), (40, 41), (54, 39), (20, 77)]:
        c.stamp(CHERRY_B, x - 2, y - 2, {"a": "#f29ab2", "b": "#fcd2de", "c": "#c8506e"})
    for _ in range(10):
        x, y = rng.integers(64), rng.integers(8, WH - 12)
        c.px(x, y, "#f6b8c8")
        c.px(x + 1, y, "#f29ab2")
    finish(c, "#fbeef0", "#5a3a3a")


def leaf(c, cx, cy, ang, ln, col, dk, vein):
    """Hoja grande (monstera) con cortes"""
    ca, sa = math.cos(ang), math.sin(ang)
    for t in range(ln):
        wv = math.sin(math.pi * t / ln) * ln * 0.42
        for s in range(-int(wv), int(wv) + 1):
            if abs(s) > 2 and (t % 5 == 0) and abs(s) > wv * 0.35:
                continue  # cortes de monstera
            x = cx + ca * t - sa * s
            y = cy + sa * t + ca * s
            c.px(round(x), round(y), dk if s < 0 else col)
        c.px(round(cx + ca * t), round(cy + sa * t), vein)


@wall("wall_monstera", wide=True)
def _(c, rng):
    c.fill("#1f3d33")
    c.speck(rng, 0.03, ["#264a3e", "#1a342b"])
    specs = [(4, 10, 0.6, 18), (34, 4, 1.9, 16), (50, 30, 0.9, 20), (16, 44, -0.4, 20), (40, 62, 2.6, 18), (6, 74, 0.3, 17), (56, 86, 1.6, 16), (24, 92, -0.8, 14)]
    for k, (x, y, a, ln) in enumerate(specs):
        col = ["#4a9a5a", "#3f8a52", "#5aaa64"][k % 3]
        leaf(c, x, y, a, ln, col, tone(col, -2), tone(col, 2))
    finish(c, "#1f3d33", "dark")


TALAVERA = mirror([
    "aaaaaaaa",
    "a..bb...",
    "a.b..c..",
    "ab.cc.d.",
    "ab.c.cdd",
    "a.c.cd.d",
    "a.cdd.b.",
    "a..d.bbc",
])


@wall("wall_talavera")
def _(c, rng):
    c.fill("#f6f2e6")
    for y in range(0, WH, 16):
        for x in range(0, c.w, 16):
            t = TALAVERA + TALAVERA[-2::-1]
            c.stamp(t[:15], x, y, {"a": "#dcd3bf", "b": "#2f56a8", "c": "#1f3a7a", "d": "#e8a63a"})
            c.hline(x, y + 15, 16, "#cfc5ae")
            c.vline(x + 15, y, 16, "#cfc5ae")
    finish(c, "#f6f2e6", "#1f3a7a")


@wall("wall_subway")
def _(c, rng):
    grid_tiles(c, "#f4f4ef", "#c9cdc8", 16, 8, rng, 0, WH, stagger=True, var=False)
    finish(c, "#f4f4ef", "#c9cdc8")


@wall("wall_boiserie")
def _(c, rng):
    base = "#6a3424"
    planks_v(c, base, rng, pw=32, knots=False)
    for (y0, y1) in [(10, 66), (72, 100)]:
        x0, x1 = 5, 27
        c.rect(x0, y0, x1 - x0, y1 - y0, tone(base, -1))
        c.hline(x0, y0, x1 - x0, tone(base, -3))
        c.vline(x0, y0, y1 - y0, tone(base, -3))
        c.hline(x0, y1, x1 - x0 + 1, tone(base, 2))
        c.vline(x1, y0, y1 - y0, tone(base, 2))
        c.rect(x0 + 3, y0 + 3, x1 - x0 - 6, y1 - y0 - 6, base)
        c.hline(x0 + 3, y0 + 3, x1 - x0 - 6, tone(base, 1))
        c.vline(x0 + 3, y0 + 3, y1 - y0 - 6, tone(base, 1))
    c.hline(0, 68, c.w, tone(base, 2))
    c.hline(0, 69, c.w, tone(base, -2))
    c.vline(0, 0, WH, tone(base, -3))
    finish(c, base, "dark", cap="#8a4a32")


@wall("wall_shiplap")
def _(c, rng):
    base = "#f2efe8"
    c.fill(base)
    for y in range(0, WH, 8):
        c.hline(0, y, c.w, "#bdb6aa")
        c.hline(0, y + 1, c.w, "#ffffff")
        c.speck(rng, 0.02, [tone(base, -1)], y + 2, y + 7)
        c.px(rng.integers(32), y + 4, "#c9c2b6")
    finish(c, base, "wood")


@wall("wall_bamboo")
def _(c, rng):
    c.fill("#5a4a2a")
    for x0 in range(0, c.w, 6):
        col = C(rng.choice(["#c8b060", "#bca452", "#d4bc6c"]))
        c.rect(x0, 0, 5, WH, col)
        c.vline(x0, 0, WH, tone(col, -2))
        c.vline(x0 + 1, 0, WH, tone(col, 1))
        c.vline(x0 + 4, 0, WH, tone(col, -1))
        n = int(rng.integers(4, 14))
        for y in range(n, WH, 22):
            c.hline(x0, y, 5, tone(col, -2))
            c.hline(x0, y + 1, 5, tone(col, 2))
    finish(c, "#c8b060", "#5a4a2a")


@wall("wall_logs")
def _(c, rng):
    c.fill("#d8c8a8")
    for y in range(0, WH, 12):
        col = C(rng.choice(["#8a5a35", "#7e5030", "#946238"]))
        prof = [-3, -1, 0, 1, 1, 0, 0, -1, -1, -2, -3]
        for k, t in enumerate(prof):
            c.hline(0, y + k, c.w, tone(col, t))
        for _ in range(8):
            c.hline(rng.integers(32), y + 2 + rng.integers(7), 3 + rng.integers(6), tone(col, -1))
        c.hline(0, y + 11, c.w, "#e8dcc0")
    finish(c, "#8a5a35", "dark")


def marble(c, base, vein, rng, w=None, y0=0, y1=WH):
    c.rect(0, y0, c.w, y1 - y0, base)
    c.speck(rng, 0.04, [tone(base, -1)], y0, y1)
    for _ in range(4):
        x, y = rng.integers(c.w), rng.integers(y0, y1)
        dx = rng.choice([-1, 1])
        for _ in range(60):
            c.px(x, y, vein)
            if rng.random() < 0.25:
                c.px(x + 1, y, tone(vein, 2))
            y += 1
            x += dx if rng.random() < 0.55 else 0
            if rng.random() < 0.08:
                dx = -dx
            if y >= y1:
                break


@wall("wall_marble")
def _(c, rng):
    marble(c, "#efebe4", "#b8b0a8", rng)
    for y in (36, 72):
        c.hline(0, y, c.w, "#d4cec4")
    c.vline(31, 0, WH, "#d4cec4")
    finish(c, "#efebe4", "#3a3434", cap="#f8f6f2")


@wall("wall_concrete")
def _(c, rng):
    base = "#a8a6a0"
    n = pnoise(32, 1.2, 9, WH)
    for y in range(WH):
        for x in range(32):
            c.px(x, y, tone(base, -1) if n[y, x] > 0.7 else tone(base, 1) if n[y, x] < 0.25 else base)
    c.speck(rng, 0.03, [tone(base, -2)])
    for y in (0, 52):
        c.hline(0, y + 1, 32, tone(base, -2))
    c.vline(0, 0, WH, tone(base, -2))
    for x, y in [(8, 14), (24, 14), (8, 40), (24, 40), (8, 66), (24, 66), (8, 92), (24, 92)]:
        c.rect(x, y, 2, 2, tone(base, -3))
        c.px(x + 1, y + 2, tone(base, 1))
    finish(c, base, "#5a5856", cap="#bebcb6")


@wall("wall_skulls")
def _(c, rng):
    c.fill("#1e1a22")
    c.speck(rng, 0.03, ["#26202c"])
    halfdrop(c, SKULL, {"a": "#cfc6b0", "b": "#efe6cf", "c": "#1e1a22"}, 16, 26, 0, 4)
    halfdrop(c, CROSS, {"a": "#6a3a7a"}, 16, 26, 8, 17)
    finish(c, "#1e1a22", "dark", cap="#3a2e44")


@wall("wall_bats")
def _(c, rng):
    c.fill("#3a2550")
    c.speck(rng, 0.02, ["#442e5c", "#30203f"])
    halfdrop(c, BAT, {"a": "#16101e", "b": "#e84a5a"}, 16, 24, 0, 6)
    halfdrop(c, MOON, {"a": "#f2e2a0", "b": "#d8c47a"}, 32, 48, 8, 30)
    finish(c, "#3a2550", "dark")


@wall("wall_sky", wide=True)
def _(c, rng):
    for y in range(WH):
        c.hline(0, y, 64, mix("#7cc0ee", "#cfeaf8", y / WH))
    for x, y in [(4, 14), (38, 30), (18, 60), (48, 78), (-6, 88)]:
        c.stamp(CLOUD, x, y, {"a": "#a8d4ee", "b": "#ffffff", "c": "#d8ecf8"})
    for _ in range(4):
        x, y = rng.integers(64), rng.integers(10, 90)
        c.px(x, y, "#5a6a8a")
        c.px(x + 1, y + 1, "#5a6a8a")
        c.px(x + 2, y, "#5a6a8a")
    finish(c, "#cfeaf8", "white")


@wall("wall_night_kids")
def _(c, rng):
    c.fill("#253260")
    c.speck(rng, 0.02, ["#3a4a80"])
    halfdrop(c, STAR5, {"a": "#f8d86a", "b": "#fff4c0"}, 16, 24, 0, 6)
    halfdrop(c, TWINKLE, {"a": "#9ab8ff", "b": "#ffffff"}, 16, 24, 8, 18)
    c.stamp(MOON, 20, 40, {"a": "#f8e8a8", "b": "#e0cc80"})
    finish(c, "#253260", "white")


@wall("wall_paws")
def _(c, rng):
    plaster(c, "#f8e4d4", rng, 0.02)
    halfdrop(c, PAW, {"a": "#c98a6a", "b": "#e8a6a0"}, 16, 20, 0, 4)
    halfdrop(c, PAW, {"a": "#e8b49a", "b": "#f2c4c0"}, 16, 20, 8, 12)
    finish(c, "#f8e4d4", "#e8a6a0")


@wall("wall_rainbow")
def _(c, rng):
    c.fill("#fffaf2")
    bands = ["#f4a6b4", "#f8c89a", "#f8e8a0", "#b8e6b0", "#a8d4f0", "#c8b4ec"]
    for k, col in enumerate(bands):
        c.rect(0, 8 + k * 16, 32, 16, col)
        c.hline(0, 8 + k * 16, 32, tone(col, 1))
        c.hline(0, 23 + k * 16, 32, tone(col, -1))
    halfdrop(c, TWINKLE, {"a": "#ffffff", "b": "#ffffff"}, 16, 32, 4, 12)
    finish(c, "#fffaf2", "white")


@wall("wall_strawberry")
def _(c, rng):
    plaster(c, "#fde6ea", rng, 0.02)
    halfdrop(c, STRAWB, {"a": "#e04a5a", "b": "#ffe0a0", "g": "#5aa04a"}, 16, 24, 0, 4)
    halfdrop(c, [".a.", "aba", ".a."], {"a": "#ffffff", "b": "#f8d86a"}, 16, 24, 8, 16)
    finish(c, "#fde6ea", "white")


def gingham(c, base, col):
    c.fill("#ffffff")
    for y in range(WH):
        for x in range(c.w):
            a = (x // 4) % 2
            b = (y // 4) % 2
            if a and b:
                c.px(x, y, tone(col, -1))
            elif a or b:
                c.px(x, y, col)


@wall("wall_gingham_pink")
def _(c, rng):
    gingham(c, "#ffffff", "#f4b4c4")
    finish(c, "#f4b4c4", "white")


@wall("wall_gingham_blue")
def _(c, rng):
    gingham(c, "#ffffff", "#a8c8ec")
    finish(c, "#a8c8ec", "white")


@wall("wall_shoji")
def _(c, rng):
    paper, wood = "#f4eedc", "#6a4a2a"
    c.fill(paper)
    c.speck(rng, 0.03, ["#ece4cc"])
    for x in range(0, 32, 8):
        c.vline(x, 0, WH, wood)
    for y in range(6, 78, 12):
        c.hline(0, y, 32, wood)
    c.vline(0, 0, WH, tone(wood, -2))
    c.vline(1, 0, WH, tone(wood, 1))
    c.rect(0, 78, 32, 26, tone(wood, 1))
    c.hline(0, 78, 32, tone(wood, -2))
    for x in range(0, 32, 8):
        c.vline(x, 79, 25, tone(wood, -1))
    finish(c, paper, wood)


@wall("wall_retro")
def _(c, rng):
    base = "#f2dcb0"
    c.fill(base)
    cols = ["#d8742a", "#8a4a22", "#e8a63a", "#5a3a22"]
    for y0 in range(-8, WH + 8, 16):
        for x0 in range(0, 32, 16):
            cx, cy = x0 + 8, y0 + 8 + (8 if (x0 // 16) % 2 else 0)
            for y in range(cy - 8, cy + 8):
                for x in range(cx - 8, cx + 8):
                    d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                    if d < 8:
                        c.px(x, y, cols[int(d // 2) % 4])
    finish(c, base, "#5a3a22")


@wall("wall_chevron")
def _(c, rng):
    for y in range(WH):
        for x in range(32):
            t = (y + abs((x % 16) - 8)) // 6 % 2
            c.px(x, y, "#2f3a5c" if t else "#f2efe8")
    finish(c, "#2f3a5c", "white")


@wall("wall_argyle")
def _(c, rng):
    a, b, ln = "#3a6a5a", "#2a4e44", "#e8d8a8"
    for y in range(WH):
        for x in range(32):
            u = abs(((x % 16) - 8) / 8) + abs(((y % 24) - 12) / 12)
            c.px(x, y, a if u < 1 else b)
    for y in range(WH):
        for x in range(32):
            if ((x * 3 - y * 2) % 48 == 0 or (x * 3 + y * 2) % 48 == 0) and (x + y) % 3:
                c.px(x, y, ln)
    finish(c, a, "dark")


@wall("wall_circuit")
def _(c, rng):
    c.fill("#0d1a20")
    c.speck(rng, 0.02, ["#13242c"])
    cy, dk = "#3ae0e8", "#1a7a84"
    paths = [[(4, 0), (4, 20), (12, 28), (12, 60), (6, 66), (6, WH)], [(22, 0), (22, 12), (28, 18), (28, 44), (20, 52), (20, 80), (26, 86), (26, WH)], [(16, 30), (16, 44)], [(0, 90), (10, 90), (14, 94)]]
    for path in paths:
        for (x0, y0), (x1, y1) in zip(path, path[1:]):
            c.line(x0, y0, x1, y1, cy)
            c.line(x0 + 1, y0, x1 + 1, y1, dk)
    for x, y in [(12, 28), (16, 30), (16, 44), (20, 52), (14, 94), (28, 18)]:
        c.rect(x - 1, y - 1, 3, 3, "#bff8fa")
        c.px(x, y, "#0d1a20")
    for x, y in [(8, 40), (24, 64)]:
        c.rect(x - 2, y - 3, 5, 7, "#1e2e36")
        for k in range(3):
            c.px(x - 3, y - 2 + k * 2, "#8a9aa0")
            c.px(x + 3, y - 2 + k * 2, "#8a9aa0")
    finish(c, "#0d1a20", "#1e2e36", cap="#2a4a52")


@wall("wall_forest", wide=True)
def _(c, rng):
    for y in range(WH):
        c.hline(0, y, 64, mix("#bfe4f0", "#e8f4e0", min(1, y / 60)))
    # montañas lejanas
    for x in range(64):
        h = 46 + 8 * math.sin(x / 64 * 2 * math.pi * 2) + 4 * math.sin(x / 64 * 2 * math.pi * 3 + 1)
        for y in range(int(h), WH):
            c.px(x, y, "#9ab8b8" if y < h + 1 else "#a8c4c0")
    for x in range(64):
        h = 64 + 6 * math.sin(x / 64 * 2 * math.pi + 2)
        for y in range(int(h), WH):
            c.px(x, y, "#6a9a78")
    # pinos
    for k, (px0, base_y, hgt, col) in enumerate([(6, 92, 30, "#2f6a4a"), (22, 98, 40, "#285e42"), (40, 94, 34, "#2f6a4a"), (54, 100, 44, "#244e3a"), (30, 80, 18, "#3f7a58"), (60, 84, 20, "#3f7a58")]):
        for t in range(hgt):
            wv = int((t / hgt) * hgt * 0.32) - (1 if t % 6 < 2 else 0)
            yy = base_y - hgt + t
            for s in range(-wv, wv + 1):
                c.px(px0 + s, yy, tone(col, 1) if s < -wv // 2 else col if s < wv // 2 else tone(col, -1))
        c.vline(px0, base_y, 4, "#5a3a22")
    for y in range(100, WH):
        c.hline(0, y, 64, "#3a6a3a")
    finish(c, "#6a9a78", "dark")


@wall("wall_ocean", wide=True)
def _(c, rng):
    for y in range(WH):
        t = y / WH
        col = mix("#3ab0d8", "#123a6a", t)
        c.hline(0, y, 64, col)
    for y in range(0, WH, 2):
        for x in range(64):
            if (x + y * 3) % 23 == 0:
                c.px(x, y, "#7ad8f0")
    # rayos de luz
    for k in range(3):
        for y in range(0, 60):
            c.px(10 + k * 22 + y // 4, y, mix(c.get(10 + k * 22 + y // 4, y), "#bff0ff", 0.35))
    # algas
    for x0 in (4, 18, 44, 58):
        h = int(rng.integers(30, 52))
        for t in range(h):
            x = x0 + round(2 * math.sin(t / 4 + x0))
            c.px(x, WH - 8 - t, "#3a9a5a")
            c.px(x + 1, WH - 8 - t, "#2a7a4a")
    c.stamp(FISH, 26, 40, {"a": "#f8a03a", "b": "#e0782a", "c": "#ffffff"})
    c.stamp(FISH, 46, 62, {"a": "#f8e04a", "b": "#e8b83a", "c": "#1a1a1a"}, flip=True)
    c.stamp(FISH, 8, 70, {"a": "#e86ab0", "b": "#c84a90", "c": "#ffffff"})
    for _ in range(10):
        x, y = rng.integers(64), rng.integers(10, 90)
        c.px(x, y, "#bff0ff")
    for y in range(WH - 10, WH):
        c.hline(0, y, 64, "#d8c08a")
    finish(c, "#123a6a", "#d8c08a", cap="#5ac8e8")


@wall("wall_sunset", wide=True)
def _(c, rng):
    bands = ["#3a2a6a", "#6a3a8a", "#a84a8a", "#e0608a", "#f08a6a", "#f8b46a", "#fcd88a"]
    for y in range(WH):
        t = y / 84 * (len(bands) - 1)
        k = min(len(bands) - 2, int(t))
        f = t - k
        col = bands[k] if (f < 0.5 or (f < 0.75 and (y % 2))) else bands[k + 1]
        c.hline(0, y, 64, col)
    c.disc(32, 78, 12, "#fff0b0")
    c.disc(32, 78, 10, "#ffe48a")
    for y in range(84, WH):
        c.hline(0, y, 64, "#3a2440" if y % 3 else "#4a3050")
        for x in range(64):
            if abs(x - 32) < 10 - (y - 84) // 2 and (x + y) % 3 == 0:
                c.px(x, y, "#f8c46a")
    # palmeras
    for px0 in (8, 52):
        for t in range(46):
            c.px(px0 + t // 9, 84 - t, "#24142a")
            c.px(px0 + t // 9 + 1, 84 - t, "#24142a")
        tx, ty = px0 + 5, 38
        for ang in (-2.6, -2.0, -1.2, -0.5, 0.2):
            for r in range(14):
                c.px(tx + round(math.cos(ang) * r), ty + round(math.sin(ang) * r * 0.6 + r * r * 0.03), "#24142a")
    finish(c, "#3a2a6a", "#24142a")


@wall("wall_library")
def _(c, rng):
    wood = "#6a4026"
    c.fill(tone(wood, -2))
    for y0 in range(4, 100, 24):
        c.rect(0, y0 + 20, 32, 3, wood)
        c.hline(0, y0 + 20, 32, tone(wood, 2))
        c.hline(0, y0 + 23, 32, tone(wood, -3))
        x = 1
        while x < 31:
            bw = int(rng.integers(2, 5))
            bh = int(rng.integers(13, 20))
            col = C(rng.choice(["#a83a3a", "#3a6aa8", "#3a8a5a", "#c8a03a", "#7a4a8a", "#d8c8a8", "#2a3a5a", "#a8642a"]))
            if rng.random() < 0.12:
                x += 2
                continue
            top = y0 + 20 - bh
            c.rect(x, top, bw, bh, col)
            c.vline(x, top, bh, tone(col, 1))
            c.vline(x + bw - 1, top, bh, tone(col, -2))
            c.hline(x, top + 3, bw, "#e8d08a")
            c.hline(x, top + bh - 4, bw, "#e8d08a")
            x += bw
    c.vline(0, 0, WH, tone(wood, -3))
    c.vline(31, 0, WH, tone(wood, 1))
    finish(c, wood, "dark", cap="#8a5a35")


@wall("wall_neon_bricks")
def _(c, rng):
    bricks(c, "#2e2a3a", "#1a1822", rng)
    for y in range(30, 34):
        for x in range(32):
            if y in (31, 32):
                c.px(x, y, "#ff5ab8" if y == 31 else "#ffb8e0")
            else:
                c.px(x, y, mix(c.get(x, y), "#ff5ab8", 0.4))
    for y in range(72, 76):
        for x in range(32):
            if y in (73, 74):
                c.px(x, y, "#3ae0e8" if y == 73 else "#bff8fa")
            else:
                c.px(x, y, mix(c.get(x, y), "#3ae0e8", 0.4))
    finish(c, "#2e2a3a", "dark", cap="#4a4458")


# ── pintables (en grises: el juego los pinta del color elegido) ──


@wall("wall_paint")
def _(c, rng):
    plaster(c, G(238), rng, 0.05)
    finish(c, G(238), "white")


@wall("wall_paint_stripes")
def _(c, rng):
    stripes(c, G(240), G(214), G(200), rng)
    finish(c, G(240), "white")


@wall("wall_paint_damask")
def _(c, rng):
    damask(c, G(232), G(204), G(250), rng)
    finish(c, G(232), "white")


@wall("wall_paint_dots")
def _(c, rng):
    c.fill(G(240))
    halfdrop(c, [".a.", "aba", ".a."], {"a": G(208), "b": G(255)}, 12, 12, 0, 6)
    finish(c, G(240), "white")


@wall("wall_paint_bricks")
def _(c, rng):
    bricks(c, G(232), G(186), rng)
    finish(c, G(232), "#8a8178")


@wall("wall_paint_panels")
def _(c, rng):
    base = G(236)
    c.fill(base)
    for (y0, y1) in [(10, 64), (70, 100)]:
        x0, x1 = 5, 27
        c.hline(x0, y0, x1 - x0, G(206))
        c.vline(x0, y0, y1 - y0, G(206))
        c.hline(x0, y1, x1 - x0 + 1, G(252))
        c.vline(x1, y0, y1 - y0, G(252))
        c.hline(x0 + 2, y0 + 2, x1 - x0 - 3, G(250))
        c.vline(x0 + 2, y0 + 2, y1 - y0 - 3, G(250))
        c.hline(x0 + 2, y1 - 2, x1 - x0 - 3, G(214))
        c.vline(x1 - 2, y0 + 2, y1 - y0 - 3, G(214))
    c.hline(0, 66, 32, G(252))
    c.hline(0, 67, 32, G(206))
    finish(c, base, "white")


@wall("wall_paint_tiles")
def _(c, rng):
    grid_tiles(c, G(240), G(200), 8, 8, rng, 0, WH, var=False)
    finish(c, G(240), "white")


@wall("wall_paint_fleur")
def _(c, rng):
    c.fill(G(236))
    halfdrop(c, FLEUR, {"a": G(212), "b": G(250)}, 16, 20, 0, 4)
    finish(c, G(236), "white")


# ════════════════════ molduras (capas encima de la pared) ════════════════════


def baseboard(c, col, h=10):
    y = WH - h
    c.hline(0, y, c.w, tone(col, -3))
    c.hline(0, y + 1, c.w, tone(col, 2))
    c.rect(0, y + 2, c.w, h - 3, col)
    c.hline(0, y + 3, c.w, tone(col, 1))
    c.hline(0, y + h - 3, c.w, tone(col, -1))
    c.hline(0, WH - 2, c.w, tone(col, -2))
    c.hline(0, WH - 1, c.w, tone(col, -3))


def rail(c, y, col):
    c.hline(0, y, c.w, tone(col, -3))
    c.hline(0, y + 1, c.w, tone(col, 2))
    c.hline(0, y + 2, c.w, col)
    c.hline(0, y + 3, c.w, tone(col, -2))


def crown(c, col):
    c.hline(0, 4, c.w, tone(col, 2))
    c.hline(0, 5, c.w, col)
    c.hline(0, 6, c.w, tone(col, 1))
    c.hline(0, 7, c.w, tone(col, -1))
    c.hline(0, 8, c.w, tone(col, -3))


@trim("zocalo_madera")
def _(c, rng):
    baseboard(c, C("#7a4a2c"))


@trim("zocalo_blanco")
def _(c, rng):
    baseboard(c, G(242))


@trim("zocalo_negro")
def _(c, rng):
    baseboard(c, C("#2e2a2e"), 12)


@trim("moldura")
def _(c, rng):
    crown(c, G(244))
    rail(c, 64, G(244))
    baseboard(c, G(244), 12)


@trim("lambrin_madera")
def _(c, rng):
    wood = C("#7a4a2c")
    y0 = 60
    planks_v_area(c, wood, rng, y0)
    for x0 in range(0, 32, 16):
        c.rect(x0 + 3, y0 + 9, 10, 26, tone(wood, -1))
        c.hline(x0 + 3, y0 + 9, 10, tone(wood, -3))
        c.vline(x0 + 3, y0 + 9, 26, tone(wood, -3))
        c.hline(x0 + 3, y0 + 35, 11, tone(wood, 2))
        c.vline(x0 + 13, y0 + 9, 27, tone(wood, 2))
        c.rect(x0 + 5, y0 + 11, 6, 22, wood)
    rail(c, y0, tone(wood, 1))
    rail(c, y0 + 4, wood)
    baseboard(c, tone(wood, -1), 8)


def planks_v_area(c, col, rng, y0):
    for x in range(c.w):
        for y in range(y0, WH):
            c.px(x, y, col)
    for _ in range(14):
        c.vline(rng.integers(32), y0 + rng.integers(WH - y0), 2 + rng.integers(6), tone(col, -1))


@trim("lambrin_blanco")
def _(c, rng):
    beadboard(c, G(244), 62)
    baseboard(c, G(244), 8)


@trim("lambrin_azulejo")
def _(c, rng):
    grid_tiles(c, C("#f4f4ef"), C("#c9cdc8"), 8, 8, rng, 64, WH)
    for x in range(0, 32, 2):
        c.px(x, 66 + 8, "#2f56a8")
    c.rect(0, 72, 32, 4, "#2f56a8")
    c.hline(0, 72, 32, "#6a8ad0")
    c.hline(0, 75, 32, "#1f3a7a")
    rail(c, 60, C("#2f56a8"))
    baseboard(c, C("#1f3a7a"), 6)


@trim("lambrin_piedra")
def _(c, rng):
    tmp = Cv(32, WH)
    stone_blocks(tmp, "#9a948a", "#5f5a54", rng, 7, 9, 7, 12)
    c.a[66:] = tmp.a[66:]
    rail(c, 63, C("#8a847a"))


@trim("cenefa_flores")
def _(c, rng):
    band = C("#f4e7d4")
    c.rect(0, 5, 32, 13, band)
    c.hline(0, 5, 32, "#a3c08a")
    c.hline(0, 17, 32, "#a3c08a")
    for x in range(32):
        c.px(x, 11 + round(1.5 * math.sin(x / 32 * 4 * math.pi)), "#6f9a5a")
    for x in (2, 18):
        c.stamp(ROSE[:6], x, 8, {"a": "#d24a5a", "b": "#a32c3e", "c": "#f07a86", "g": "#5e8a4a"})
    for x in (11, 27):
        c.stamp(["ab", "bb"], x, 10, {"a": "#f8d86a", "b": "#e8a0b0"})
    baseboard(c, C("#7a4a2c"), 8)


@trim("cenefa_grecas")
def _(c, rng):
    gold, dk = C("#d8b04a"), C("#8a6a2a")
    c.rect(0, 54, 32, 12, C("#3a2e2a"))
    key = [
        "aaaaaaa.",
        "a.....a.",
        "a.aaa.a.",
        "a.a...a.",
        "a.aaaaa.",
        "a.......",
        "aaaaaaaa",
    ]
    for x in range(0, 32, 8):
        c.stamp(key, x, 56, {"a": gold})
    c.hline(0, 54, 32, gold)
    c.hline(0, 65, 32, dk)
    baseboard(c, C("#3a2e2a"), 10)


@trim("guirnalda")
def _(c, rng):
    for x in range(32):
        y = 10 + round(5 * math.sin(math.pi * (x % 16) / 16))
        c.px(x, y, "#3a3a3a")
    cols = ["#ff6a6a", "#ffd24a", "#6ae08a", "#5ab0ff", "#e07aff"]
    for k, x in enumerate(range(4, 32, 8)):
        y = 10 + round(5 * math.sin(math.pi * (x % 16) / 16))
        col = C(cols[k % len(cols)])
        c.px(x, y + 1, "#5a5a5a")
        c.rect(x - 1, y + 2, 3, 3, col)
        c.px(x - 1, y + 2, tone(col, 2))
        c.px(x, y + 5, tone(col, -1))
        for dx, dy in ((-2, 3), (2, 3), (0, 6)):
            c.px(x + dx, y + dy, mix(col, (255, 255, 255), 0.3) + ())
    c.a[..., 3] = np.where(c.a[..., 3] > 0, 255, 0)


@trim("enredadera")
def _(c, rng):
    lv = [C("#3f8a4a"), C("#5aaa5a"), C("#2f6a3a")]
    for x0, ln in ((3, 30), (12, 16), (21, 40), (28, 22)):
        x = x0
        for y in range(4, 4 + ln):
            x += int(rng.choice([-1, 0, 0, 1])) if y % 3 == 0 else 0
            c.px(x, y, "#4a5a2a")
            if y % 4 == 0:
                side = 1 if (y // 4) % 2 else -1
                c.px(x + side, y, lv[1])
                c.px(x + side * 2, y, lv[0])
                c.px(x + side, y + 1, lv[2])
                c.px(x + side * 2, y - 1, lv[1])
    for x in range(32):
        c.px(x, 4, lv[2])
        if x % 3:
            c.px(x, 5, lv[0])
        if x % 4 == 1:
            c.px(x, 6, lv[1])


@trim("cuadros")
def _(c, rng):
    """Cuadritos colgados (uno por casilla)"""
    frame = C("#b8862a")
    c.rect(9, 28, 14, 18, tone(frame, -2))
    c.rect(10, 29, 12, 16, frame)
    c.hline(10, 29, 12, tone(frame, 2))
    pic = Cv(8, 12)
    for y in range(12):
        pic.hline(0, y, 8, mix("#8ac8ee", "#f8e0a8", y / 11))
    for x in range(8):
        h = 7 + round(1.5 * math.sin(x))
        for y in range(h, 12):
            pic.px(x, y, "#5a9a5a" if y < 10 else "#3a7a3a")
    pic.px(5, 2, "#fff8c8")
    c.a[31:43, 12:20] = pic.a
    c.px(16, 24, "#5a5a5a")
    c.line(16, 24, 11, 28, "#7a7a7a")
    c.line(16, 24, 21, 28, "#7a7a7a")
    baseboard(c, C("#7a4a2c"), 8)


# ════════════════════ pisos ════════════════════

FLOORS = {}  # id → (función, cuádruple)


def floor(name, quad=False):
    def deco(f):
        FLOORS[name] = (f, quad)
        return f

    return deco


def _floor_map():
    """Para cada pixel del rombo (64 × 32): texel (u, v) del cuadro de 32 × 32.
    Las orillas se agrandan 1-2 pixeles (como antes) para que no haya rendijas."""
    us = np.full((32, 64), -1, int)
    vs = np.full((32, 64), -1, int)
    for Y in range(32):
        k = Y if Y < 16 else 31 - Y
        for X in range(max(0, 30 - 2 * k), min(64, 34 + 2 * k)):
            a = (X + 0.5 - 32) / 32
            b = (Y + 0.5) / 16
            u = (a + b) / 2
            v = (b - a) / 2
            us[Y, X] = min(31, max(0, int(math.floor(u * 32))))
            vs[Y, X] = min(31, max(0, int(math.floor(v * 32))))
    return us, vs


FMAP = _floor_map()


def save_floor(save, name, c, quad):
    us, vs = FMAP
    n = 2 if quad else 1
    for qj in range(n):
        for qi in range(n):
            out = np.zeros((32, 64, 4), np.uint8)
            m = us >= 0
            out[m] = c.a[vs[m] + qj * 32, us[m] + qi * 32]
            q = qi | (qj << 1)
            save(Image.fromarray(out), name if q == 0 else f"{name}_q{q}")


def fl_planks(c, base, rng, pw=6, lmin=14, lmax=40, gap=None, grain=True, nails=False):
    """Duela: tablas a lo largo de u (columnas), uniones escalonadas"""
    S = c.w
    gap = gap or tone(base, -3)
    c.fill(base)
    for y0 in range(0, S, pw):
        x = int(rng.integers(0, lmax))
        while x < S + lmax:
            ln = int(rng.integers(lmin, lmax + 1))
            col = tone(base, float(rng.choice([-0.6, -0.3, 0, 0, 0.3, 0.6])))
            for xx in range(x, x + ln):
                for yy in range(y0, y0 + pw):
                    c.px(xx, yy, col)
            c.hline(x, y0, ln, tone(col, 1))
            if grain:
                for _ in range(ln // 10):
                    c.hline(x + rng.integers(ln), y0 + 1 + rng.integers(max(1, pw - 1)), 2 + rng.integers(5), tone(col, -1))
            c.vline(x, y0, pw, gap)
            if nails:
                c.px(x + 2, y0 + 1, tone(col, -3))
                c.px(x + ln - 2, y0 + pw - 2, tone(col, -3))
            x += ln
        c.hline(0, y0 + pw - 1, S, gap)


def fl_tiles(c, base, grout, ts, rng, alt=None, bevel=True, var=True):
    S = c.w
    c.fill(grout)
    for y in range(0, S, ts):
        for x in range(0, S, ts):
            col = alt if (alt is not None and (x // ts + y // ts) % 2) else base
            col = tone(col, int(rng.choice([-1, 0, 0, 0]))) if var else C(col)
            c.rect(x + 1, y + 1, ts - 1, ts - 1, col)
            if bevel:
                c.hline(x + 1, y + 1, ts - 1, tone(col, 1))
                c.vline(x + 1, y + 1, ts - 1, tone(col, 1))
                c.px(x + 2, y + 2, tone(col, 2))
                c.hline(x + 2, y + ts - 1, ts - 2, tone(col, -1))
                c.vline(x + ts - 1, y + 2, ts - 2, tone(col, -1))


def fl_noise(c, cols, seed, beta=0.9, steps=None):
    n = pnoise(c.w, beta, seed)
    steps = steps or [1 / len(cols) * k for k in range(1, len(cols))]
    for y in range(c.h):
        for x in range(c.w):
            v = n[y, x]
            k = sum(v > s for s in steps)
            c.px(x, y, cols[k])


def voronoi(c, pts, base_fn, grout, rng, wrap=None):
    """Piedras/losas: cada texel toma la semilla más cercana (en toro)"""
    S = c.w
    P = np.array(pts, float)
    yy, xx = np.mgrid[0:S, 0:S]
    best = np.full((S, S), 1e9)
    second = np.full((S, S), 1e9)
    lab = np.zeros((S, S), int)
    for k, (px_, py_) in enumerate(P):
        dx = np.abs(xx + 0.5 - px_)
        dx = np.minimum(dx, S - dx)
        dy = np.abs(yy + 0.5 - py_)
        dy = np.minimum(dy, S - dy)
        d = np.sqrt(dx * dx + dy * dy)
        upd = d < best
        second = np.where(upd, best, np.minimum(second, d))
        lab = np.where(upd, k, lab)
        best = np.where(upd, d, best)
    cols = [base_fn(k) for k in range(len(P))]
    for y in range(S):
        for x in range(S):
            k = lab[y, x]
            edge = second[y, x] - best[y, x]
            if edge < 1.0:
                c.px(x, y, grout)
            else:
                col = cols[k]
                # luz arriba-izquierda: si el vecino (x-1,y-1) es grout, brillo
                c.px(x, y, col)
    for y in range(S):
        for x in range(S):
            if c.get(x, y) == C(grout):
                continue
            if c.get(x - 1, y) == C(grout) or c.get(x, y - 1) == C(grout):
                c.px(x, y, tone(c.get(x, y), 1))
            elif c.get(x + 1, y) == C(grout) or c.get(x, y + 1) == C(grout):
                c.px(x, y, tone(c.get(x, y), -1))
    return lab


def jitter_pts(n, S, rng, jit=0.35):
    pts = []
    step = S / n
    for j in range(n):
        for i in range(n):
            pts.append(((i + 0.5 + rng.uniform(-jit, jit)) * step + (step / 2 if j % 2 else 0), (j + 0.5 + rng.uniform(-jit, jit)) * step))
    return pts


# ── los de siempre, rehechos ──


@floor("floor_wood", quad=True)
def _(c, rng):
    fl_planks(c, "#b98552", rng)


@floor("floor_light_wood", quad=True)
def _(c, rng):
    fl_planks(c, "#e2c296", rng)


@floor("floor_parquet", quad=True)
def _(c, rng):
    base = C("#c89668")
    c.fill(base)
    for by in range(0, 64, 8):
        for bx in range(0, 64, 8):
            horiz = (bx // 8 + by // 8) % 2 == 0
            for k in range(2):
                col = tone(base, int(rng.choice([-1, 0, 1])))
                if horiz:
                    c.rect(bx, by + k * 4, 8, 4, col)
                    c.hline(bx, by + k * 4, 8, tone(col, 1))
                    c.hline(bx, by + k * 4 + 3, 8, tone(col, -2))
                    c.hline(bx + 1 + rng.integers(4), by + k * 4 + 1 + rng.integers(2), 3, tone(col, -1))
                else:
                    c.rect(bx + k * 4, by, 4, 8, col)
                    c.vline(bx + k * 4, by, 8, tone(col, 1))
                    c.vline(bx + k * 4 + 3, by, 8, tone(col, -2))
                    c.vline(bx + k * 4 + 1 + rng.integers(2), by + 1 + rng.integers(4), 3, tone(col, -1))


@floor("floor_tiles")
def _(c, rng):
    fl_tiles(c, "#dfe3e8", "#a8b0bc", 16, rng, alt="#c8d0da")


@floor("floor_carpet", quad=True)
def _(c, rng):
    base = C("#7a3b52")
    fl_noise(c, [tone(base, -1), base, base, tone(base, 1)], 3, 0.6)
    c.speck(rng, 0.03, [tone(base, -1), tone(base, 1)])


@floor("floor_pink_carpet", quad=True)
def _(c, rng):
    base = C("#f2c3cf")
    fl_noise(c, [tone(base, -1), base, base, tone(base, 1)], 4, 0.6)
    c.speck(rng, 0.03, [tone(base, -1), tone(base, 1)])


@floor("floor_lilac_carpet", quad=True)
def _(c, rng):
    base = C("#cfc3ef")
    fl_noise(c, [tone(base, -1), base, base, tone(base, 1)], 5, 0.6)
    c.speck(rng, 0.03, [tone(base, -1), tone(base, 1)])


@floor("floor_meadow", quad=True)
def _(c, rng):
    base = C("#5aa04a")
    fl_noise(c, [tone(base, -1), base, tone(base, 1)], 6, 1.0)
    for _ in range(170):
        x, y = rng.integers(64), rng.integers(64)
        col = tone(c.get(x, y), int(rng.choice([-2, 1, 2])))
        c.px(x, y, col)
        c.px(x, y - 1, tone(col, 1))
    for _ in range(6):
        x, y = rng.integers(64), rng.integers(64)
        c.stamp([".a.", "aba", ".a."], x, y, {"a": rng.choice(["#ffffff", "#f8e06a", "#f4a6c4"]), "b": "#f8c43a"})


@floor("floor_marble", quad=True)
def _(c, rng):
    base = C("#ece8e0")
    c.wrapy = True
    c.fill(base)
    c.speck(rng, 0.05, [tone(base, -1), tone(base, 1)])
    for _ in range(6):
        x, y = rng.integers(64), rng.integers(64)
        for _ in range(50):
            c.px(x, y, "#bab2a8")
            if rng.random() < 0.3:
                c.px(x, y + 1, "#d4cec4")
            x += 1
            y += int(rng.choice([-1, 0, 0, 1]))
    for k in (0, 32):
        c.hline(0, k, 64, "#cfc8bc")
        c.vline(k, 0, 64, "#cfc8bc")


@floor("floor_chess")
def _(c, rng):
    fl_tiles(c, "#f3efe7", "#9a96a8", 16, rng, alt="#3d3554", var=False)


@floor("floor_mint")
def _(c, rng):
    c.fill("#bfe5d6")
    for x in range(0, 32, 8):
        c.rect(x, 0, 4, 32, "#a8d8c4")
        c.vline(x, 0, 32, "#d4f0e4")
    c.speck(rng, 0.03, ["#d4f0e4"])


@floor("floor_hex")
def _(c, rng):
    c.wrapy = True
    pts = []
    for j in range(4):
        for i in range(2):
            pts.append((i * 16 + 8 + (8 if j % 2 else 0), j * 8 + 4))
    voronoi(c, pts, lambda k: tone("#e6eef0", int([0, -1, 0, 0][k % 4])), C("#a8b8c0"), rng)


@floor("floor_terracotta", quad=True)
def _(c, rng):
    c.wrapy = True
    fl_tiles(c, "#d08a63", "#8a5a40", 16, rng)
    c.speck(rng, 0.03, ["#b8704a", "#e0a07a"])


@floor("floor_concrete", quad=True)
def _(c, rng):
    base = C("#b8b6b1")
    fl_noise(c, [tone(base, -1), base, base, tone(base, 1)], 9, 1.3)
    c.speck(rng, 0.04, [tone(base, -2), tone(base, 2)])
    c.hline(0, 0, 64, tone(base, -2))
    c.vline(0, 0, 64, tone(base, -2))


@floor("floor_dunes", quad=True)
def _(c, rng):
    base = C("#ecd6a5")
    c.fill(base)
    for y in range(64):
        for x in range(64):
            if (y + round(2 * math.sin(x / 64 * 2 * math.pi * 2))) % 8 == 0:
                c.px(x, y, tone(base, -1))
            elif (y + round(2 * math.sin(x / 64 * 2 * math.pi * 2))) % 8 == 1:
                c.px(x, y, tone(base, 1))
    c.speck(rng, 0.04, [tone(base, -1), "#d8bc88", "#f8e8c4"])


@floor("floor_pool")
def _(c, rng):
    fl_tiles(c, "#6cc0e0", "#4a9ac0", 8, rng, var=True)
    for y in range(32):
        for x in range(32):
            if (x + round(3 * math.sin(y / 32 * 2 * math.pi * 2))) % 16 == 0:
                c.px(x, y, "#bff0fa")


@floor("floor_clouds", quad=True)
def _(c, rng):
    n = pnoise(64, 1.7, 12)
    for y in range(64):
        for x in range(64):
            v = n[y, x]
            c.px(x, y, "#ffffff" if v > 0.66 else "#e8f4fc" if v > 0.58 else "#c8e4f6" if v > 0.42 else "#b4d8f2")


@floor("floor_night", quad=True)
def _(c, rng):
    n = pnoise(64, 1.5, 13)
    for y in range(64):
        for x in range(64):
            v = n[y, x]
            c.px(x, y, "#3a3070" if v > 0.7 else "#2e3264" if v > 0.55 else "#262a58")
    c.speck(rng, 0.02, ["#8a8ac8", "#c8c8ff"])
    for _ in range(5):
        c.stamp(TWINKLE, rng.integers(64), rng.integers(64), {"a": "#9ab8ff", "b": "#ffffff"})


# ── nuevos ──


@floor("floor_walnut", quad=True)
def _(c, rng):
    fl_planks(c, "#6a4228", rng)


@floor("floor_cherry", quad=True)
def _(c, rng):
    fl_planks(c, "#a4523a", rng)


@floor("floor_white_wood", quad=True)
def _(c, rng):
    fl_planks(c, "#e8e2d6", rng, gap="#b8afa0")


@floor("floor_rustic", quad=True)
def _(c, rng):
    fl_planks(c, "#9a6a42", rng, pw=8, lmin=30, lmax=64, nails=True)


@floor("floor_ebony", quad=True)
def _(c, rng):
    fl_planks(c, "#3a2a2a", rng, gap="#1a1214")


@floor("floor_herringbone", quad=True)
def _(c, rng):
    base = C("#c08a5a")
    c.wrapy = True
    c.fill(base)
    W, L = 4, 8
    # espiga: tablas horizontales y verticales que se turnan en escalera
    for k in range(16):
        for m in range(4):
            ox, oy = m * 16 + k * 4, k * 4
            for kind, (x0, y0, w, h) in (("h", (ox, oy, L, W)), ("v", (ox, oy + W, W, L))):
                col = tone(base, int(rng.choice([-1, 0, 0, 1])))
                for yy in range(y0, y0 + h):
                    for xx in range(x0, x0 + w):
                        c.px(xx, yy, col)
                if kind == "h":
                    c.hline(x0, y0, w, tone(col, 1))
                    c.hline(x0, y0 + h - 1, w, tone(col, -2))
                    c.vline(x0 + w - 1, y0, h, tone(col, -2))
                else:
                    c.vline(x0, y0, h, tone(col, 1))
                    c.vline(x0 + w - 1, y0, h, tone(col, -2))
                    c.hline(x0, y0 + h - 1, w, tone(col, -2))


@floor("floor_bamboo", quad=True)
def _(c, rng):
    fl_planks(c, "#d8bc72", rng, pw=4, lmin=64, lmax=64, grain=False)
    for y0 in range(0, 64, 4):
        off = int(rng.integers(0, 16))
        for x in range(off, 64 + off, 16):
            c.px(x, y0 + 1, "#a88a42")
            c.px(x, y0 + 2, "#a88a42")


@floor("floor_cobble", quad=True)
def _(c, rng):
    c.wrapy = True
    pts = jitter_pts(8, 64, rng, 0.3)
    voronoi(c, pts, lambda k: tone("#9a948c", int(rng.choice([-1, 0, 0, 1]))), C("#5a564f"), rng)
    c.speck(rng, 0.03, ["#b0aaa0", "#7a756e"], only=None)


@floor("floor_flagstone", quad=True)
def _(c, rng):
    c.wrapy = True
    pts = jitter_pts(4, 64, rng, 0.38)
    cols = ["#b8a88a", "#a8987a", "#c4b494", "#9a9a88", "#b4a080"]
    voronoi(c, pts, lambda k: C(cols[k % len(cols)]), C("#6a6a52"), rng)
    c.speck(rng, 0.04, ["#8a7a62", "#d4c4a4"])


@floor("floor_marble_black", quad=True)
def _(c, rng):
    base = C("#2a262c")
    c.wrapy = True
    c.fill(base)
    c.speck(rng, 0.05, [tone(base, 1)])
    for _ in range(6):
        x, y = rng.integers(64), rng.integers(64)
        for _ in range(50):
            c.px(x, y, "#c8b88a" if rng.random() < 0.3 else "#8a8490")
            x += 1
            y += int(rng.choice([-1, 0, 0, 1]))
    for k in (0, 32):
        c.hline(0, k, 64, "#4a4450")
        c.vline(k, 0, 64, "#4a4450")


@floor("floor_terrazzo", quad=True)
def _(c, rng):
    c.fill("#ece6dc")
    for _ in range(140):
        x, y = rng.integers(64), rng.integers(64)
        col = rng.choice(["#e07a6a", "#6ab0a0", "#f2c46a", "#8a8a9a", "#c8a0c8"])
        c.px(x, y, col)
        if rng.random() < 0.5:
            c.px(x + 1, y, col)
        if rng.random() < 0.3:
            c.px(x, y + 1, tone(C(col), -1))
    c.speck(rng, 0.05, ["#d8d2c8"])


@floor("floor_slate", quad=True)
def _(c, rng):
    c.wrapy = True
    for y in range(0, 64, 16):
        for x in range(0, 64, 32):
            off = 16 if (y // 16) % 2 else 0
            col = tone("#4a525a", int(rng.choice([-1, 0, 1])))
            c.rect(x + off, y, 32, 16, col)
            c.hline(x + off, y, 32, "#2a3036")
            c.vline(x + off, y, 16, "#2a3036")
            c.hline(x + off + 1, y + 1, 30, tone(col, 1))
            for _ in range(5):
                c.hline(x + off + rng.integers(30), y + 2 + rng.integers(12), 3 + rng.integers(8), tone(col, -1))


@floor("floor_talavera")
def _(c, rng):
    for y in range(0, 32, 16):
        for x in range(0, 32, 16):
            t = TALAVERA + TALAVERA[-2::-1]
            c.rect(x, y, 16, 16, "#f6f2e6")
            c.stamp(t[:15], x, y, {"a": "#dcd3bf", "b": "#2f56a8", "c": "#1f3a7a", "d": "#e8a63a"})
            c.hline(x, y + 15, 16, "#b8ae98")
            c.vline(x + 15, y, 16, "#b8ae98")


@floor("floor_hydraulic")
def _(c, rng):
    cols = {0: "#f2ead8", 1: "#c84a3a", 2: "#2f4a6a", 3: "#e8b44a"}
    for y in range(32):
        for x in range(32):
            u, v = (x % 16) - 7.5, (y % 16) - 7.5
            r = abs(u) + abs(v)
            m = max(abs(u), abs(v))
            k = 0
            if r < 3:
                k = 3
            elif r < 6:
                k = 1
            elif m > 6.5:
                k = 2
            elif abs(abs(u) - abs(v)) < 1 and r > 8:
                k = 2
            c.px(x, y, cols[k])
    for k in range(0, 32, 16):
        c.hline(0, k, 32, "#b8ae98")
        c.vline(k, 0, 32, "#b8ae98")


@floor("floor_mosaic")
def _(c, rng):
    cols = ["#3a8ab0", "#5ab0d0", "#2a6a90", "#e8f2f4", "#6ac0c8"]
    c.fill("#d8dcd8")
    for y in range(0, 32, 4):
        for x in range(0, 32, 4):
            col = C(rng.choice(cols))
            c.rect(x, y, 3, 3, col)
            c.px(x, y, tone(col, 1))


@floor("floor_diner")
def _(c, rng):
    fl_tiles(c, "#f4f0e8", "#bcb4a8", 8, rng, alt="#d23a3a", var=False)


@floor("floor_bath")
def _(c, rng):
    fl_tiles(c, "#9ad0e8", "#e8f4f8", 8, rng)


@floor("floor_persian", quad=True)
def _(c, rng):
    pal = ["#7a1f2b", "#a8343f", "#e8c88a", "#1f2a4d", "#c87a3a", "#f2e4c4"]
    for y in range(64):
        for x in range(64):
            u, v = x - 31.5, y - 31.5
            m = max(abs(u), abs(v))
            d = abs(u) + abs(v)
            if m > 29:
                k = 3
            elif m > 27:
                k = 2
            elif m > 23:
                k = 4 if (int(abs(u) + abs(v)) // 2) % 2 else 1
            elif m > 22:
                k = 2
            elif d < 6:
                k = 5
            elif d < 9:
                k = 3
            elif d < 12:
                k = 2
            elif d < 20:
                k = 1 if (int(d) % 3) else 4
            else:
                k = 0
            c.px(x, y, pal[k])
    c.speck(rng, 0.04, ["#5a1420"])


@floor("floor_redcarpet", quad=True)
def _(c, rng):
    base = C("#b81f2e")
    fl_noise(c, [tone(base, -1), base, base, tone(base, 1)], 21, 0.6)
    for y in (0, 1, 62, 63):
        pass


@floor("floor_tatami", quad=True)
def _(c, rng):
    straw, edge = C("#c8c48a"), C("#2f4a3a")
    c.wrapy = True
    c.fill(straw)
    for y in range(64):
        if y % 2:
            c.hline(0, y, 64, tone(straw, -1))
    # dos tatamis horizontales arriba, dos verticales abajo
    for (x0, y0, w, h) in [(0, 0, 64, 16), (0, 16, 64, 16), (0, 32, 32, 32), (32, 32, 32, 32)]:
        c.hline(x0, y0, w, edge)
        c.hline(x0, y0 + 1, w, tone(edge, 1))
        c.vline(x0, y0, h, edge)
    for y in range(32, 64):
        for x in range(64):
            if (x % 2) and c.get(x, y) != edge and c.get(x, y) != tone(edge, 1):
                c.px(x, y, tone(straw, -1))
            elif c.get(x, y) not in (edge, tone(edge, 1)):
                c.px(x, y, straw)
    for x0 in (0, 32):
        c.vline(x0, 32, 32, edge)
        c.vline(x0 + 1, 32, 32, tone(edge, 1))


@floor("floor_metal")
def _(c, rng):
    base = C("#8a9098")
    c.fill(base)
    for y in range(0, 32, 8):
        for x in range(0, 32, 8):
            ox = 4 if (y // 8) % 2 else 0
            for k in range(3):
                c.px(x + ox + k, y + 2 + k, tone(base, 2))
                c.px(x + ox + k + 1, y + 2 + k, tone(base, -2))
    c.hline(0, 0, 32, tone(base, -2))
    c.vline(0, 0, 32, tone(base, -2))
    for x, y in ((2, 2), (29, 2), (2, 29), (29, 29)):
        c.px(x, y, tone(base, 3))


@floor("floor_galaxy", quad=True)
def _(c, rng):
    n = pnoise(64, 1.6, 31)
    n2 = pnoise(64, 1.2, 32)
    for y in range(64):
        for x in range(64):
            v, w = n[y, x], n2[y, x]
            col = "#1a1438"
            if v > 0.55:
                col = "#3a2068"
            if v > 0.68:
                col = "#6a2a8a" if w > 0.5 else "#2a4a8a"
            if v > 0.8:
                col = "#c85ab0" if w > 0.5 else "#5aa0d8"
            c.px(x, y, col)
    c.speck(rng, 0.02, ["#ffffff", "#c8c8ff"])
    for _ in range(6):
        c.stamp(TWINKLE, rng.integers(64), rng.integers(64), {"a": "#f8d0ff", "b": "#ffffff"})


@floor("floor_neon")
def _(c, rng):
    c.fill("#120e24")
    c.speck(rng, 0.02, ["#1e1838"])
    for k in (0, 16):
        c.hline(0, k, 32, "#ff4ab8")
        c.vline(k, 0, 32, "#3ae0e8")
        c.hline(0, k + 1, 32, "#5a1a4a")
        c.vline(k + 1, 0, 32, "#1a4a5a")


@floor("floor_rainbow", quad=True)
def _(c, rng):
    cols = ["#f4a6b4", "#f8c89a", "#f8e8a0", "#b8e6b0", "#a8d4f0", "#c8b4ec", "#f4a6b4", "#f8c89a"]
    for y in range(64):
        for x in range(64):
            c.px(x, y, cols[((x + y) // 8) % 8])


@floor("floor_candy")
def _(c, rng):
    for y in range(32):
        for x in range(32):
            c.px(x, y, "#f8b4c8" if ((x - y) // 4) % 2 else "#fff4f6")
    for _ in range(14):
        x, y = rng.integers(32), rng.integers(32)
        col = rng.choice(["#5ab0e0", "#f8d84a", "#7ad07a", "#c87ae0"])
        c.px(x, y, col)
        c.px(x + 1, y, col)


@floor("floor_snow", quad=True)
def _(c, rng):
    base = C("#eef4fa")
    fl_noise(c, [C("#d8e4f0"), base, base, C("#ffffff")], 33, 1.1)
    c.speck(rng, 0.03, ["#c8d8ea", "#ffffff"])


@floor("floor_moss", quad=True)
def _(c, rng):
    base = C("#5a7a3a")
    fl_noise(c, [tone(base, -1), base, tone(base, 1), tone(base, 2)], 34, 0.8)
    c.speck(rng, 0.06, [tone(base, -2)])


# ── pintables ──


@floor("floor_paint")
def _(c, rng):
    c.fill(G(240))
    c.speck(rng, 0.04, [G(230), G(248)])


@floor("floor_paint_wood", quad=True)
def _(c, rng):
    fl_planks(c, G(232), rng, gap=G(176))


@floor("floor_paint_carpet", quad=True)
def _(c, rng):
    fl_noise(c, [G(214), G(232), G(232), G(246)], 41, 0.6)
    c.speck(rng, 0.08, [G(200), G(252)])


@floor("floor_paint_tiles")
def _(c, rng):
    fl_tiles(c, G(240), G(190), 16, rng, var=False)


@floor("floor_paint_check")
def _(c, rng):
    fl_tiles(c, G(246), G(186), 16, rng, alt=G(206), var=False)


@floor("floor_paint_hex")
def _(c, rng):
    c.wrapy = True
    pts = []
    for j in range(4):
        for i in range(2):
            pts.append((i * 16 + 8 + (8 if j % 2 else 0), j * 8 + 4))
    voronoi(c, pts, lambda k: G(236), G(188), rng)


# ════════════════════ karaoke ════════════════════


@wall("wall_karaoke")
def _(c, rng):
    """Taberna: zócalo de piedra abajo y arriba aplanado con vigas de madera"""
    stone_blocks(c, "#8a8278", "#4e4a44", rng, hmin=8, hmax=11)
    base = C("#d6c6a0")
    TOP = 66
    for y in range(TOP):
        for x in range(c.w):
            c.px(x, y, base)
    c.speck(rng, 0.05, [tone(base, -1), tone(base, 1)], 0, TOP)
    c.speck(rng, 0.01, [tone(base, -2)], 0, TOP)
    beam = C("#5a3a26")

    def wood(x, y, k=0):
        c.px(x, y, tone(beam, k))

    # viga de abajo (sobre la piedra)
    for y in range(TOP - 6, TOP):
        for x in range(c.w):
            wood(x, y, 1 if y == TOP - 6 else (-2 if y == TOP - 1 else (0 if (x + y * 7) % 11 else -1)))
    # poste y tornapunta en diagonal
    for y in range(0, TOP - 6):
        for x in range(0, 5):
            wood(x, y, 1 if x == 0 else (-2 if x == 4 else (0 if (y * 3 + x) % 13 else -1)))
    for k in range(TOP - 8):
        x = 5 + int(k * 26 / (TOP - 8))
        y = TOP - 7 - k
        for t in range(4):
            if 5 <= x + t < c.w:
                wood(x + t, y, 1 if t == 0 else (-2 if t == 3 else 0))
    # sombrita bajo la viga
    for x in range(c.w):
        c.px(x, TOP, mix(c.get(x, TOP), C("#2a2420"), 0.5))
    finish(c, "#8a8278", "dark", cap="#6a4a32")


@floor("floor_kr_carpet", quad=True)
def _(c, rng):
    """Piso de la taberna: duela vieja y gastada con clavos"""
    fl_planks(c, "#7a5234", rng, pw=8, lmin=24, lmax=56, nails=True)
    c.speck(rng, 0.015, [C("#4a3020"), C("#9a7048")])


@floor("floor_kr_stage")
def _(c, rng):
    """Tarima del bardo: tablas oscuras y anchas"""
    fl_planks(c, "#5a3824", rng, pw=8, lmin=20, lmax=32, nails=True)


def _dance(c, inner, lit):
    """Losa de piedra con una runa tallada; prendida, la runa brilla del color"""
    st = C("#7a7266")
    c.fill(tone(st, -3))
    c.rect(1, 1, 30, 30, st)
    c.hline(1, 1, 30, tone(st, 2))
    c.vline(1, 1, 30, tone(st, 1))
    c.hline(1, 30, 30, tone(st, -2))
    c.vline(30, 1, 30, tone(st, -2))
    for (x, y) in ((6, 9), (22, 6), (9, 24), (25, 21), (14, 4)):
        c.px(x, y, tone(st, -1))
        c.px(x + 1, y, tone(st, 1))
    RUNE = [
        "....#....",
        "...###...",
        "..#.#.#..",
        ".#..#..#.",
        "#########",
        ".#..#..#.",
        "..#.#.#..",
        "...###...",
        "....#....",
    ]
    ox, oy = 11, 11
    if lit:
        # halo
        for y in range(-3, 12):
            for x in range(-3, 12):
                d = abs(x - 4) + abs(y - 4)
                if 6 <= d <= 8:
                    c.px(ox + x, oy + y, mix(c.get(ox + x, oy + y), inner, 0.35))
    for j, row in enumerate(RUNE):
        for i, ch in enumerate(row):
            if ch == "#":
                if lit:
                    c.px(ox + i, oy + j, tone(inner, 2 if (i + j) % 3 == 0 else 1))
                else:
                    c.px(ox + i, oy + j, tone(st, -3))
                    c.px(ox + i + 1, oy + j + 1, mix(c.get(ox + i + 1, oy + j + 1), tone(st, 1), 0.5))


@floor("floor_kr_dance")
def _(c, rng):
    _dance(c, None, False)


for _did, _dcol in (("r", "#e0453a"), ("y", "#f0b83a"), ("g", "#4ac46a"), ("b", "#3a8ae0"), ("p", "#b45ae0"), ("c", "#3ac8c8")):

    @floor(f"floor_kr_dance_{_did}")
    def _(c, rng, _dcol=_dcol):
        _dance(c, _dcol, True)


# ════════════════════ todo junto ════════════════════


def build(save):
    for name, (f, wide) in WALLS.items():
        rng = np.random.default_rng(abs(hash(name)) % (2**31) if False else sum(map(ord, name)))
        c = Cv(64 if wide else 32, WH)
        f(c, rng)
        save_wall(save, name, c, wide)
    for name, f in TRIMS.items():
        rng = np.random.default_rng(sum(map(ord, name)) + 7)
        c = Cv(32, WH)
        f(c, rng)
        save_wall(save, f"trim_{name}", c, False)
    for name, (f, quad) in FLOORS.items():
        rng = np.random.default_rng(sum(map(ord, name)) + 3)
        c = Cv(64 if quad else 32, 64 if quad else 32, wrapy=True)
        f(c, rng)
        save_floor(save, name, c, quad)
    print(f"paredes: {len(WALLS)}, molduras: {len(TRIMS)}, pisos: {len(FLOORS)}")


if __name__ == "__main__":
    out = os.environ.get("HOTEL_ART_OUT") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "hotel", "art")
    os.makedirs(out, exist_ok=True)
    build(lambda im, n: im.save(os.path.join(out, n + ".png")))
