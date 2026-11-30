# Efectos de hechizos en hojas de animación (pixel art, estilo RPG clásico):
# por elemento, un proyectil (cometa), un impacto (estrella que revienta en anillo de
# destellos y se disipa) y una columna (fuego, hielo en espiral, tornado, rayo, luz,
# sombra). Cada hoja: cuadros en fila. El juego las reproduce como partículas.
# Se ejecuta DENTRO de tools/hotel-art.py (usa save y hexc). Prefijo _fx.
import math as _fxm
import numpy as _fxnp

_FX_PAL = {
    "fire": ["#5a1a08", "#b83a10", "#f07a1a", "#ffc04a", "#fff4c0"],
    "ice": ["#0a2a6a", "#1f5fc7", "#4aa0f0", "#a8e0ff", "#ffffff"],
    "light": ["#6a4a08", "#c89010", "#f0d030", "#fff07a", "#ffffff"],
    "arcane": ["#4a0a4a", "#a0208a", "#e050c0", "#ff9ae8", "#ffffff"],
    "nature": ["#0a3a0a", "#1f7f1f", "#4ac04a", "#a8f07a", "#ffffff"],
    "dark": ["#0a0414", "#2a0a4a", "#5a2a9a", "#a06ae0", "#e8d0ff"],
}


def _fx_noise(w, h, seed, scale):
    """Ruido suave (valores 0…1) sumando senos con fases al azar"""
    rng = _fxnp.random.default_rng(seed)
    yy, xx = _fxnp.mgrid[0:h, 0:w].astype(float)
    out = _fxnp.zeros((h, w))
    amp = 1.0
    tot = 0
    for o in range(4):
        f = scale * (2**o)
        a1, a2, p1, p2 = rng.uniform(0, 6.28, 4)
        out += amp * (_fxnp.sin(xx * f * _fxm.cos(a1) + yy * f * _fxm.sin(a1) + p1) + _fxnp.sin(xx * f * _fxm.cos(a2) + yy * f * _fxm.sin(a2) + p2)) / 2
        tot += amp
        amp *= 0.55
    return (out / tot + 1) / 2


def _fx_paint(val, pal, cut=0.08):
    """Valores 0…1 → pixeles con la paleta (5 tonos, sin degradado)"""
    val = _fxnp.nan_to_num(val)
    h, w = val.shape
    cols = [hexc(c) for c in pal]
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()
    for y in range(h):
        for x in range(w):
            v = val[y, x]
            if v <= cut:
                continue
            k = min(4, int((v - cut) / (1 - cut) * 5))
            c = cols[k]
            px[x, y] = (c[0], c[1], c[2], 255 if k > 0 else 170)
    return img


def _fx_star(w, h, cx, cy, n, ro, ri, rot, sharp=1.6):
    """Estrella de puntas: brillo según qué tan adentro está (1 en el centro)"""
    yy, xx = _fxnp.mgrid[0:h, 0:w].astype(float)
    dx, dy = xx + 0.5 - cx, yy + 0.5 - cy
    r = _fxnp.hypot(dx, dy)
    a = _fxnp.arctan2(dy, dx) + rot
    spike = _fxnp.abs(_fxnp.cos(a * n / 2)) ** sharp
    R = ri + (ro - ri) * spike
    return _fxnp.clip(1 - r / _fxnp.maximum(R, 0.01), 0, 1)


def _fx_sheet(frames):
    fw, fh = frames[0].size
    sh = Image.new("RGBA", (fw * len(frames), fh), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sh.alpha_composite(f, (i * fw, 0))
    return sh


# ── impacto: estrella que crece, revienta en anillo de destellos y se disipa ──
def _fx_burst(pal, seed):
    S = 64
    c = S / 2
    rng = _fxnp.random.default_rng(seed)
    frames = []
    plan = [
        [(c, c, 4, 7, 2, 0.0)],
        [(c, c, 8, 17, 5, 0.3)],
        [(c, c, 8, 27, 7, 0.1)],
        [(c, c, 6, 14, 3, 0.6)] + [(c + _fxm.cos(k * 1.05) * 16, c + _fxm.sin(k * 1.05) * 16, 4, 7, 2, k) for k in range(6)],
        [(c + _fxm.cos(k * 0.9 + 0.3) * 21, c + _fxm.sin(k * 0.9 + 0.3) * 21, 4, 8, 2, k) for k in range(7)],
        [(c + _fxm.cos(k * 0.8) * 25, c + _fxm.sin(k * 0.8) * 25, 4, 6, 1.5, k) for k in range(8)],
        [(c + _fxm.cos(k * 1.3 + 0.5) * 27 + rng.uniform(-3, 3), c + _fxm.sin(k * 1.3 + 0.5) * 27, 4, 4, 1, k) for k in range(6)],
        [(c + _fxm.cos(k * 1.7) * 29, c + _fxm.sin(k * 1.7) * 29, 4, 3, 1, k) for k in range(4)],
    ]
    for fi, stars in enumerate(plan):
        val = _fxnp.zeros((S, S))
        for (x, y, n, ro, ri, rot) in stars:
            val = _fxnp.maximum(val, _fx_star(S, S, x, y, n, ro, ri, rot))
        if fi in (3, 4):
            # anillo roto
            yy, xx = _fxnp.mgrid[0:S, 0:S].astype(float)
            r = _fxnp.hypot(xx + 0.5 - c, yy + 0.5 - c)
            ring_r = 14 if fi == 3 else 20
            a = _fxnp.arctan2(yy - c, xx - c)
            band = (_fxnp.abs(r - ring_r) < 1.2) & (_fxnp.sin(a * 5 + fi) > -0.2)
            val = _fxnp.maximum(val, band * 0.55)
        if fi >= 5:
            # se apaga: pixeles sueltos
            keep = rng.random((S, S)) > (0.25 + (fi - 5) * 0.2)
            val = val * keep
        frames.append(_fx_paint(val, pal))
    return _fx_sheet(frames)


# ── proyectil: cometa con cabeza brillante y cola que flamea ──
def _fx_orb(pal, seed):
    W, H = 32, 16
    frames = []
    for fi in range(4):
        yy, xx = _fxnp.mgrid[0:H, 0:W].astype(float)
        hx, hy = 24, H / 2
        head = _fxnp.clip(1 - _fxnp.hypot(xx + 0.5 - hx, (yy + 0.5 - hy) * 1.15) / 5.5, 0, 1)
        t = _fxnp.clip((hx - xx) / 22, 0, 1)
        n = _fx_noise(W, H, seed + fi, 0.6)
        width = 5.5 * (1 - t) ** 0.8 + 0.5
        tail = _fxnp.clip(1 - _fxnp.abs(yy + 0.5 - hy - _fxnp.sin(xx * 0.5 + fi * 1.6) * t * 1.6) / width, 0, 1) * (xx < hx) * (1 - t) * (0.6 + 0.6 * n)
        val = _fxnp.maximum(head * 1.1, tail * 0.85)
        # destello al frente (cruz)
        if fi % 2 == 0:
            val = _fxnp.maximum(val, _fx_star(W, H, hx + 1, hy, 4, 7, 1, 0.0, 6) * 0.9)
        frames.append(_fx_paint(_fxnp.clip(val, 0, 1), pal))
    return _fx_sheet(frames)


# ── columnas (lo que sale en la casilla del impacto) ──
def _fx_pillar_fire(pal, seed):
    """Columna de fuego: varias lenguas que se mecen, centro caliente y brasas en la base"""
    W, H = 56, 100
    frames = []
    rng = _fxnp.random.default_rng(seed)
    tongues = [(rng.uniform(-14, 14), rng.uniform(0.45, 1.0), rng.uniform(7, 12), rng.uniform(0, 6.28)) for _ in range(7)]
    tongues.append((0, 1.0, 14, 0.0))
    for fi in range(8):
        yy, xx = _fxnp.mgrid[0:H, 0:W].astype(float)
        u = (H - 4 - yy) / (H - 6)
        grow = min(1, (fi + 1) / 2.5)
        fade = 1 if fi < 5 else 1 - (fi - 4) * 0.2
        n = _fx_noise(W, H * 3, seed, 0.25)[fi * 9 : fi * 9 + H, :]
        val = _fxnp.zeros((H, W))
        for (ox, hk, wk, ph) in tongues:
            hk2 = hk * grow * (0.85 + 0.15 * _fxm.sin(fi * 1.3 + ph))
            t = _fxnp.clip(u / max(hk2, 0.05), 0, 1.2)
            sway = _fxnp.sin(u * 7 + ph + fi * 0.9) * 5 * t
            half = wk * _fxnp.clip(1 - t, 0, 1) ** 0.55 * (1 + 0.22 * _fxnp.sin(u * 16 + ph * 2 + fi))
            cx = W / 2 + ox * (1 - t * 0.5) + sway
            inside = _fxnp.clip(1 - _fxnp.abs(xx + 0.5 - cx) / _fxnp.maximum(half, 0.1), 0, 1) * (t < 1) * (u > -0.02)
            val = _fxnp.maximum(val, inside * (1.05 - t * 0.55))
        val = val * (0.62 + 0.55 * n)
        # centro blanco-amarillo abajo
        core = _fxnp.clip(1 - _fxnp.hypot((xx + 0.5 - W / 2) / 10, (yy + 0.5 - (H - 14)) / 16), 0, 1) * grow
        val = _fxnp.maximum(val, core * 1.1)
        base = _fxnp.clip(1 - _fxnp.hypot((xx + 0.5 - W / 2) / 24, (yy + 0.5 - (H - 5)) / 5), 0, 1)
        val = _fxnp.maximum(val, base * 0.75)
        if fi >= 5:
            holes = _fx_noise(W, H, seed + fi * 13, 0.45)
            val = val * (holes > (0.3 + (fi - 5) * 0.16))
        frames.append(_fx_paint(_fxnp.clip(val * fade, 0, 1), pal, 0.12))
    return _fx_sheet(frames)


def _fx_pillar_swirl(pal, seed, tornado=False):
    """Hielo (espiral de cristal) o viento (tornado de anillos)"""
    W, H = 48, 96
    frames = []
    rng = _fxnp.random.default_rng(seed)
    for fi in range(8):
        val = _fxnp.zeros((H, W))
        grow = min(1, (fi + 1) / 3)
        fade = 1 if fi < 5 else 1 - (fi - 4) * 0.22
        if tornado:
            # remolino: varias vetas en espiral, más ancho arriba, con cuerpo tenue
            for st in range(4):
                for i in range(420):
                    v = i / 420
                    if v > grow:
                        break
                    ph = v * 7 * _fxm.pi + fi * 1.1 + st * 1.57
                    R = 5 + v * 17 + _fxm.sin(v * 9 + st) * 1.5
                    x = W / 2 + _fxm.cos(ph) * R + _fxm.sin(v * 5 + fi * 0.7) * 3
                    y = H - 6 - v * (H - 14) + _fxm.sin(ph) * R * 0.28
                    front = _fxm.sin(ph)
                    b = (0.3 + 0.7 * (front + 1) / 2) * fade * (0.8 if st % 2 else 1)
                    for dx in (0, 1):
                        for dy in (0, 1):
                            xi, yi = int(x) + dx, int(y) + dy
                            if 0 <= xi < W and 0 <= yi < H:
                                val[yi, xi] = max(val[yi, xi], b * (1 if dx == dy == 0 else 0.75))
            # hojitas que vuelan alrededor
            for k in range(5):
                ang = fi * 0.9 + k * 1.26
                v = (k / 5 + fi * 0.06) % 1
                if v > grow:
                    continue
                x = W / 2 + _fxm.cos(ang) * (8 + v * 18)
                y = H - 10 - v * (H - 20)
                val = _fxnp.maximum(val, _fx_star(W, H, x, y, 2, 3, 1, ang, 2) * 0.9 * fade)
        else:
            for s in range(3):
                for i in range(220):
                    v = i / 220
                    if v > grow:
                        break
                    ph = v * 4 * _fxm.pi + fi * 0.8 + s * 2.09
                    R = 15 * (1 - v * 0.6)
                    x = W / 2 + _fxm.cos(ph) * R
                    y = H - 6 - v * (H - 12) + _fxm.sin(ph) * R * 0.3
                    front = _fxm.sin(ph)
                    b = (0.5 + 0.5 * (front + 1) / 2) * fade
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            xi, yi = int(x) + dx, int(y) + dy
                            if 0 <= xi < W and 0 <= yi < H:
                                val[yi, xi] = max(val[yi, xi], b * (1 if dx == dy == 0 else 0.6))
            # cristales sueltos
            for k in range(6):
                x, y = int(W / 2 + rng.uniform(-14, 14)), int(H - rng.uniform(8, 80 * grow))
                val = _fxnp.maximum(val, _fx_star(W, H, x, y, 4, 3 + (k % 2) * 2, 0.6, 0.0, 4) * fade)
        if fi >= 5:
            val = val * (rng.random((H, W)) > 0.15 * (fi - 4))
        frames.append(_fx_paint(_fxnp.clip(val, 0, 1), pal, 0.1))
    return _fx_sheet(frames)


def _fx_pillar_bolt(pal, seed):
    """Rayo que cae y queda chisporroteando, luego orbes que se dispersan"""
    W, H = 48, 96
    frames = []
    rng = _fxnp.random.default_rng(seed)
    for fi in range(10):
        val = _fxnp.zeros((H, W))
        if fi == 0:
            val[0:H - 4, W // 2] = 0.7
        elif fi <= 6:
            x = W / 2
            pts = []
            for y in range(0, H - 4, 6):
                x = W / 2 + rng.uniform(-5, 5) * (1 if fi < 5 else 0.6)
                pts.append((x, y))
            for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
                for t in _fxnp.linspace(0, 1, 12):
                    xx, yy = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
                    for d in range(-2, 3):
                        xi = int(xx) + d
                        if 0 <= xi < W:
                            val[int(yy), xi] = max(val[int(yy), xi], 1 - abs(d) * 0.3)
            # destello al pie y chispas
            val = _fxnp.maximum(val, _fx_star(W, H, W / 2, H - 8, 6, 10 + fi, 2, fi * 0.4) * 0.95)
            for k in range(3 + fi):
                val = _fxnp.maximum(val, _fx_star(W, H, W / 2 + rng.uniform(-18, 18), H - rng.uniform(6, 60), 4, 3, 0.5, 0, 4) * 0.8)
        else:
            for k in range(4):
                x, y = W / 2 + rng.uniform(-18, 18), H - rng.uniform(10, 70)
                yy, xx = _fxnp.mgrid[0:H, 0:W].astype(float)
                orb = _fxnp.clip(1 - _fxnp.hypot(xx - x, yy - y) / (3.5 - (fi - 7)), 0, 1)
                val = _fxnp.maximum(val, orb)
        frames.append(_fx_paint(_fxnp.clip(val, 0, 1), pal, 0.1))
    return _fx_sheet(frames)


def _fx_pillar_light(pal, seed):
    """Columna de luz sagrada con rayos y una cruz de luz al pie"""
    W, H = 48, 96
    frames = []
    for fi in range(8):
        yy, xx = _fxnp.mgrid[0:H, 0:W].astype(float)
        grow = min(1, (fi + 1) / 2.5)
        fade = 1 if fi < 5 else 1 - (fi - 4) * 0.25
        w = 7 * (1 + 0.15 * _fxm.sin(fi)) * fade
        col = _fxnp.clip(1 - _fxnp.abs(xx + 0.5 - W / 2) / w, 0, 1) * ((H - yy) < H * grow) * (0.7 + 0.3 * (yy / H))
        rays = _fxnp.clip(1 - _fxnp.abs(xx + 0.5 - W / 2 - _fxnp.sin(yy * 0.15 + fi) * 8) / 1.2, 0, 1) * 0.6
        val = _fxnp.maximum(col, rays * ((H - yy) < H * grow * 0.8))
        val = _fxnp.maximum(val, _fx_star(W, H, W / 2, H - 8, 4, 16 * fade, 2, 0.0, 5))
        frames.append(_fx_paint(_fxnp.clip(val * fade, 0, 1), pal, 0.1))
    return _fx_sheet(frames)


def _fx_pillar_dark(pal, seed):
    """Sombra: zarcillos de humo negro-morado que suben retorciéndose"""
    W, H = 48, 96
    frames = []
    for fi in range(8):
        yy, xx = _fxnp.mgrid[0:H, 0:W].astype(float)
        u = (H - yy) / H
        grow = min(1, (fi + 1) / 3)
        n = _fx_noise(W, H * 2, seed, 0.18)[fi * 5 : fi * 5 + H, :]
        val = _fxnp.zeros((H, W))
        for k in range(3):
            cx = W / 2 + _fxnp.sin(u * 9 + k * 2.1 + fi * 0.5) * (6 + u * 8)
            band = _fxnp.clip(1 - _fxnp.abs(xx + 0.5 - cx) / (4 * (1 - u * 0.6)), 0, 1)
            val = _fxnp.maximum(val, band * (u < grow) * (0.5 + 0.6 * n))
        base = _fxnp.clip(1 - _fxnp.hypot((xx + 0.5 - W / 2) / 18, (yy + 0.5 - (H - 6)) / 5), 0, 1)
        val = _fxnp.maximum(val, base * 0.7)
        if fi >= 5:
            val = val * (n > 0.25 + (fi - 5) * 0.15)
        frames.append(_fx_paint(_fxnp.clip(val, 0, 1), pal, 0.12))
    return _fx_sheet(frames)


for _fx_el, _fx_pal in _FX_PAL.items():
    _seed = sum(ord(ch) for ch in _fx_el)
    save(_fx_burst(_fx_pal, _seed), f"fxs_{_fx_el}_burst")
    save(_fx_orb(_fx_pal, _seed), f"fxs_{_fx_el}_orb")
    if _fx_el == "fire":
        _pil = _fx_pillar_fire(_fx_pal, _seed)
    elif _fx_el == "ice":
        _pil = _fx_pillar_swirl(_fx_pal, _seed)
    elif _fx_el == "nature":
        _pil = _fx_pillar_swirl(_fx_pal, _seed, tornado=True)
    elif _fx_el == "arcane":
        _pil = _fx_pillar_bolt(_fx_pal, _seed)
    elif _fx_el == "light":
        _pil = _fx_pillar_light(_fx_pal, _seed)
    else:
        _pil = _fx_pillar_fire(_fx_pal, _seed)  # llamas de sombra
    save(_pil, f"fxs_{_fx_el}_pillar")
# curación: columna de luz verde
save(_fx_pillar_light(_FX_PAL["nature"], 91), "fxs_heal_pillar")
# el rayo amarillo (tormenta) también como columna
save(_fx_pillar_bolt(_FX_PAL["light"], 77), "fxs_storm_pillar")
print("efectos listos")
