"""Texturas de pergamino antiguo para la interfaz del Dreingerz Club.

Genera src/game/club-paper.css con variables CSS (imágenes WebP en
data URI, así no hay que copiar archivos aparte):

  --tx-sheet   marco grande (border-image, sin centro): orilla rasgada,
               contorno de tinta y quemado. Para paneles y hojas.
  --tx-slot    el mismo marco en chico, para casillas, botones y etiquetas.
  --tx-strip   marco para la barra de abajo.
  --tx-grain   papel de relleno: SOLO detalle fino (granito, fibras, puntitos).
  --tx-desk    fondo de la mesa (cuero oscuro).

Para que no se vean patrones repetidos: lo que se repite (el relleno y lo
largo de los bordes) solo lleva detalle fino; las manchas grandes las pinta
club-theme.css con degradados que se estiran con cada pieza.

Uso: python3 tools/club-paper.py
"""

import base64
import io
import os

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), "..", "src", "game", "club-paper.css")
rng = np.random.default_rng(7)


def pnoise(n, beta, seed):
    """Ruido periódico n×n (1/f^beta), normalizado a 0..1"""
    r = np.random.default_rng(seed)
    w = r.standard_normal((n, n))
    f = np.fft.fftfreq(n)
    fx, fy = np.meshgrid(f, f)
    rad = np.sqrt(fx * fx + fy * fy)
    rad[0, 0] = 1
    spec = np.fft.fft2(w) / rad**beta
    spec[0, 0] = 0
    out = np.real(np.fft.ifft2(spec))
    out -= out.min()
    return out / out.max()


def pnoise1(n, beta, seed):
    """Ruido periódico de 1 dimensión (para lo chueco de los bordes), -1..1"""
    r = np.random.default_rng(seed)
    w = r.standard_normal(n)
    f = np.fft.fftfreq(n)
    f[0] = 1
    spec = np.fft.fft(w) / np.abs(f) ** beta
    spec[0] = 0
    out = np.real(np.fft.ifft(spec))
    return out / np.abs(out).max()


def fine_tex(n, seed, base, dark=False):
    """Solo detalle fino (granito, fibras, puntitos): al repetirse no se nota.
    Las manchas grandes las pone el CSS con degradados que se estiran con
    cada pieza, así nunca hay un patrón que se repita."""
    grain = pnoise(n, 0.35, seed + 2)
    tiny = pnoise(n, 0.8, seed + 5)
    r = np.random.default_rng(seed + 3)
    fib = np.zeros((n, n))
    for _ in range(n // 2):
        y, x = r.integers(0, n, 2)
        ln = r.integers(5, 16)
        ang = r.uniform(-3.14, 3.14)
        for t in range(ln):
            fib[int(y + t * np.sin(ang)) % n, int(x + t * np.cos(ang)) % n] += r.uniform(0.3, 0.8)
    spots = (r.random((n, n)) > 0.997).astype(float)
    b = np.array(base, float)
    shade = 1 - 0.05 * (grain - 0.5) * 2 - 0.035 * (tiny - 0.5) * 2
    img = b[None, None, :] * shade[..., None]
    img -= fib[..., None] * np.array([16, 14, 11])
    img -= spots[..., None] * np.array([60, 52, 40])
    if dark:
        img *= 0.82
    return np.clip(img, 0, 255)


def edge(size, slice_, seed, base, emax, ink=(58, 36, 20), burn=24, wob=5.0):
    """Marco rasgado y quemado (border-image sin centro). Entre el rasgado y
    `emax+2` px el papel es opaco; más adentro solo queda la sombra de lo
    quemado (semitransparente), que cae sobre el fondo del CSS."""
    P = size - 2 * slice_
    tex = fine_tex(P, seed, base)
    yy, xx = np.mgrid[0:size, 0:size]
    img = tex[(yy - slice_) % P, (xx - slice_) % P]
    sides = [pnoise1(P, 1.25, seed + 10 + k) for k in range(4)]
    tears = [pnoise1(P, 0.95, seed + 20 + k) for k in range(4)]

    def eat(k, t):
        a = sides[k][(t - slice_) % P]
        c = tears[k][(t - slice_) % P]
        return np.minimum(emax, 2.0 + wob * (0.5 + 0.5 * a) + 1.4 * np.maximum(c, 0) ** 3 * wob)

    d_top = yy - eat(0, xx)
    d_bot = (size - 1 - yy) - eat(1, xx)
    d_lft = xx - eat(2, yy)
    d_rgt = (size - 1 - xx) - eat(3, yy)
    d = np.minimum(np.minimum(d_top, d_bot), np.minimum(d_lft, d_rgt))
    # Distancia al borde de la caja (para saber dónde empieza el fondo del CSS)
    box = np.minimum(np.minimum(yy, size - 1 - yy), np.minimum(xx, size - 1 - xx))
    bn = pnoise(P, 1.4, seed + 30)[(yy - slice_) % P, (xx - slice_) % P]
    rim = np.clip(1 - (d - 1) / (burn * (0.7 + 0.6 * bn)), 0, 1) ** 1.8 * 0.62
    burnt = np.array([118, 70, 30], float)
    solid = box < emax + 2  # aquí el CSS no pinta fondo: el papel va en la imagen
    rgb = img * (1 - rim[..., None]) + burnt * rim[..., None]
    alpha = np.where(solid, 1.0, rim)
    rgb = np.where(solid[..., None], rgb, burnt)
    line = (d >= 0) & (d < 2.2)
    rgb[line] = rgb[line] * 0.15 + np.array(ink, float) * 0.85
    alpha[line] = 1.0
    alpha = alpha * np.clip(d + 1, 0, 1)
    rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


def desk(n, seed):
    a = pnoise(n, 1.6, seed)
    g = pnoise(n, 0.5, seed + 1)
    base = np.array([44, 34, 28], float)
    shade = 1 + 0.22 * (a - 0.5) * 2 + 0.08 * (g - 0.5) * 2
    img = np.clip(base[None, None, :] * shade[..., None], 0, 255)
    return Image.fromarray(np.dstack([img, np.full((n, n), 255)]).astype(np.uint8), "RGBA")


def uri(im, q=82):
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=q, method=6)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


def tile(n, seed, base, dark=False):
    t = fine_tex(n, seed, base, dark)
    return Image.fromarray(np.dstack([t, np.full((n, n), 255)]).astype(np.uint8), "RGBA")


# (tamaño, corte, semilla, color base, rasgado máximo en px de la imagen)
sheet = edge(560, 48, 11, (233, 214, 174), 14, burn=44, wob=6.0)
slot = edge(240, 24, 23, (233, 214, 174), 7, burn=12, wob=1.8)
strip = edge(320, 40, 31, (233, 214, 174), 12, burn=22, wob=4.0)
grain = tile(256, 41, (233, 214, 174))
dk = desk(256, 51)

parts = {
    "--tx-sheet": uri(sheet, 80),
    "--tx-slot": uri(slot, 84),
    "--tx-strip": uri(strip, 82),
    "--tx-grain": uri(grain, 78),
    "--tx-desk": uri(dk, 70),
}
css = "/* Generado por tools/club-paper.py: no editar a mano */\nbody.club-mode {\n"
for k, v in parts.items():
    css += f'  {k}: url("{v}");\n'
css += "}\n"
with open(OUT, "w") as f:
    f.write(css)
if os.environ.get("PREVIEW"):
    pv = os.environ["PREVIEW"]
    sheet.save(f"{pv}/tx-sheet.png")
    slot.save(f"{pv}/tx-slot.png")
    strip.save(f"{pv}/tx-strip.png")
print("listo:", OUT, f"{len(css) // 1024} KB")
