# pxkit: el «acabado» común de todo el pixel art del club.
#
# Los generadores (tools/*-px.py, hotel-art.py) dibujan cada uno a su manera;
# esto es lo que los deja a todos con el mismo estilo y nítidos:
#
#   finish(img, ...)   limpia un sprite ya dibujado:
#       · alfa duro (0 o 255): nada de bordes medio transparentes; las sombras
#         horneadas (pixeles oscuros semitransparentes) quedan con UN solo
#         color y UNA sola opacidad (SHADOW), igual en todo el juego
#       · une colores casi iguales (el ojo no los distingue y ensucian)
#       · quita «ruido»: pixeles sueltos de un tono apenas distinto al de sus
#         vecinos (los detalles de alto contraste, como ojos y brillos, se
#         quedan)
#       · opcional: pega cada color a la paleta maestra (palette.hex)
#   rescale(img, w, h) cambia de tamaño sin «pixeles falsos»: cada pixel nuevo
#       toma el color que DOMINA en su celda (no el de una muestra al azar,
#       que es lo que hace NEAREST con factores no enteros y deja líneas
#       dobles o cortadas). Es la idea de reconstrucción de pixel-art-fixer.
#   lint(img)          números para revisar un sprite (ver px-audit.py)
#
# Se puede importar (import pxkit) o hacer exec() dentro de hotel-art.py.
import os as _pkos

import numpy as _pknp
from PIL import Image as _PKImage

SHADOW = (12, 8, 20)  # color de toda sombra semitransparente
SHADOW_A = 72  # su opacidad (una sola en todo el juego)
_PKDIR = _pkos.path.dirname(_pkos.path.abspath(__file__))


# ───────────── color ─────────────
def _pk_lab(rgb):
    """RGB (…,3) 0-255 → CIELAB, para medir qué tan distintos se VEN dos colores"""
    c = _pknp.asarray(rgb, float) / 255.0
    c = _pknp.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    M = _pknp.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / _pknp.array([0.95047, 1.0, 1.08883])
    f = _pknp.where(xyz > 0.008856, _pknp.cbrt(xyz), 7.787 * xyz + 16 / 116)
    L = 116 * f[..., 1] - 16
    a = 500 * (f[..., 0] - f[..., 1])
    b = 200 * (f[..., 1] - f[..., 2])
    return _pknp.stack([L, a, b], -1)


def load_palette(path=None):
    """Paleta maestra: un color #rrggbb por línea (se ignoran # comentarios)"""
    path = path or _pkos.path.join(_PKDIR, "palette.hex")
    out = []
    for ln in open(path, encoding="utf-8"):
        ln = ln.split(";")[0].strip()
        if ln.startswith("#") and len(ln) >= 7:
            try:
                out.append(tuple(int(ln[i : i + 2], 16) for i in (1, 3, 5)))
            except ValueError:
                pass
    return out


def _pk_arr(img):
    return _pknp.array(img.convert("RGBA"))


def _pk_img(a):
    return _PKImage.fromarray(a.astype(_pknp.uint8), "RGBA")


# ───────────── alfa ─────────────
def hard_alpha(a, thr=128, shadows=True, glows=True):
    """Alfa sin medias tintas. Lo semitransparente OSCURO y gris es una sombra
    horneada → la sombra estándar (SHADOW, SHADOW_A), igual en todo el juego.
    Lo semitransparente de COLOR es un brillo/resplandor a propósito: con
    `glows` se respeta; si no, se redondea a 0 o 255"""
    al = a[..., 3]
    semi = (al > 0) & (al < 255)
    if not semi.any():
        return a
    rgb = a[..., :3].astype(float)
    lum = rgb @ [0.299, 0.587, 0.114]
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = (mx - mn) / _pknp.maximum(mx, 1)
    if shadows:
        sh = semi & (lum < 70) & ((sat < 0.45) | (mx < 40)) & (al < 200)
        a[sh, :3] = SHADOW
        a[sh, 3] = SHADOW_A
        semi &= ~sh
    if glows:
        semi &= ~((sat >= 0.3) | (lum >= 70))
    a[semi & (al >= thr), 3] = 255
    a[semi & (al < thr)] = 0
    return a


# ───────────── colores ─────────────
def _pk_keys(rgb):
    rgb = rgb.astype(_pknp.int64)
    return (rgb[..., 0] << 16) | (rgb[..., 1] << 8) | rgb[..., 2]


def merge_colors(a, de=3.5):
    """Une los colores opacos que se ven iguales (ΔE < de): el menos usado
    toma el color del más usado"""
    op = a[..., 3] == 255
    if not op.any():
        return a
    keys = _pk_keys(a[..., :3])
    u, cnt = _pknp.unique(keys[op], return_counts=True)
    if len(u) < 2 or len(u) > 1500:
        return a
    order = _pknp.argsort(-cnt)
    u = u[order]
    rgb = _pknp.stack([(u >> 16) & 255, (u >> 8) & 255, u & 255], 1)
    lab = _pk_lab(rgb)
    to = _pknp.arange(len(u))
    for i in range(len(u)):
        if to[i] != i:
            continue
        d = _pknp.linalg.norm(lab[i + 1 :] - lab[i], axis=1)
        for j in _pknp.where(d < de)[0] + i + 1:
            if to[j] == j:
                to[j] = i
    if (to == _pknp.arange(len(u))).all():
        return a
    lut = dict(zip(u.tolist(), to.tolist()))
    idx = _pknp.vectorize(lut.get)(keys[op])
    a[op, :3] = rgb[idx]
    return a


def denoise(a, de=9.0, passes=2):
    """Pixel suelto (ningún vecino de su color) cuyo tono casi no se distingue
    del que domina alrededor → toma ese color. El contraste alto se respeta"""
    H, W = a.shape[:2]
    for _ in range(passes):
        op = a[..., 3] == 255
        keys = _pk_keys(a[..., :3])
        keys = _pknp.where(op, keys, -1)
        pad = _pknp.pad(keys, 1, constant_values=-2)
        nb = _pknp.stack([pad[:-2, 1:-1], pad[2:, 1:-1], pad[1:-1, :-2], pad[1:-1, 2:]], -1)
        lonely = op & ~(nb == keys[..., None]).any(-1)
        ys, xs = _pknp.where(lonely)
        if not len(ys):
            break
        changed = 0
        for y, x in zip(ys, xs):
            n = [k for k in nb[y, x] if k >= 0]
            if len(n) < 3:
                continue  # borde de la figura: se queda
            vals, c = _pknp.unique(n, return_counts=True)
            k = int(vals[_pknp.argmax(c)])
            if c.max() < 2:
                continue
            nc = _pknp.array([(k >> 16) & 255, (k >> 8) & 255, k & 255])
            if _pknp.linalg.norm(_pk_lab(nc) - _pk_lab(a[y, x, :3])) < de:
                a[y, x, :3] = nc
                changed += 1
        if not changed:
            break
    return a


def cluster(a, de=14.0, need=5, passes=2):
    """Limpieza de «sal y pimienta»: si 5 o más de los 8 vecinos comparten un
    color parecido (ΔE < de) y el pixel no, toma ese color. Junta los tonos en
    manchas limpias, como las pinta un artista, sin tocar contornos ni
    detalles de alto contraste"""
    H, W = a.shape[:2]
    for _ in range(passes):
        op = a[..., 3] == 255
        keys = _pknp.where(op, _pk_keys(a[..., :3]), -1)
        pad = _pknp.pad(keys, 1, constant_values=-2)
        nb = _pknp.stack([pad[1 + dy : H + 1 + dy, 1 + dx : W + 1 + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx], -1)
        # el vecino más común y cuántas veces aparece
        srt = _pknp.sort(nb, -1)
        best = srt[..., 0].copy()
        bestc = _pknp.ones(keys.shape, int)
        run = _pknp.ones(keys.shape, int)
        for k in range(1, 8):
            same = srt[..., k] == srt[..., k - 1]
            run = _pknp.where(same, run + 1, 1)
            upd = run > bestc
            bestc = _pknp.where(upd, run, bestc)
            best = _pknp.where(upd, srt[..., k], best)
        cand = op & (best >= 0) & (bestc >= need) & (best != keys)
        if not cand.any():
            break
        bk = best[cand]
        nrgb = _pknp.stack([(bk >> 16) & 255, (bk >> 8) & 255, bk & 255], -1)
        d = _pknp.linalg.norm(_pk_lab(nrgb) - _pk_lab(a[cand][:, :3]), axis=1)
        ok = d < de
        ys, xs = _pknp.where(cand)
        a[ys[ok], xs[ok], :3] = nrgb[ok]
    return a


def snap(a, pal, keep=None):
    """Cada color opaco → el más parecido de la paleta (en LAB)"""
    op = a[..., 3] == 255
    if not op.any():
        return a
    P = _pknp.array(pal)
    PL = _pk_lab(P)
    keys = _pk_keys(a[..., :3])
    u, inv = _pknp.unique(keys[op], return_inverse=True)
    rgb = _pknp.stack([(u >> 16) & 255, (u >> 8) & 255, u & 255], 1)
    d = _pknp.linalg.norm(_pk_lab(rgb)[:, None, :] - PL[None], axis=2)
    a[op, :3] = P[d.argmin(1)][inv]
    return a


def outline(a, ink=(20, 14, 26), selective=True):
    """Contorno de 1 px por fuera. `selective`: teñido del color de al lado
    (oscuro), como hacen los artistas, en vez de negro parejo"""
    op = a[..., 3] == 255
    H, W = op.shape
    out = a.copy()
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        sh = _pknp.zeros_like(op)
        src = _pknp.zeros_like(a)
        ys = slice(max(dy, 0), H + min(dy, 0))
        yd = slice(max(-dy, 0), H + min(-dy, 0))
        xs = slice(max(dx, 0), W + min(dx, 0))
        xd = slice(max(-dx, 0), W + min(-dx, 0))
        sh[yd, xd] = op[ys, xs]
        src[yd, xd] = a[ys, xs]
        new = sh & ~op & (out[..., 3] != 255)
        col = _pknp.array(ink, float)
        if selective:
            col = src[new, :3] * 0.22 + col * 0.78
        out[new, :3] = col
        out[new, 3] = 255
    return out


def finish(img, shadows=True, merge=3.5, noise=9.0, clean=0.0, pal=None, ink=None):
    """El acabado estándar. Devuelve una imagen nueva. `clean` > 0 activa
    cluster() con ese ΔE (para renders con mucha textura)"""
    a = _pk_arr(img)
    a = hard_alpha(a, shadows=shadows)
    if merge:
        a = merge_colors(a, merge)
    if clean:
        a = cluster(a, clean)
    if noise:
        a = denoise(a, noise)
    if pal:
        a = snap(a, pal)
    if ink:
        a = outline(a, ink)
    return _pk_img(a)


# ───────────── tamaño ─────────────
def rescale(img, w, h):
    """Cambia a w×h sin pixeles falsos. Bajando: cada pixel nuevo es la celda
    de origen que le toca, con el color que más área ocupa (y transparente si
    la mayor parte de la celda lo es). Subiendo por factor entero: NEAREST
    (es exacto). Subiendo por factor no entero: no se puede sin deformar, así
    que se sube al entero de abajo y se centra"""
    img = img.convert("RGBA")
    W, H = img.size
    if (w, h) == (W, H):
        return img.copy()
    if w >= W and h >= H:
        kx, ky = w / W, h / H
        if kx == int(kx) and ky == int(ky):
            return img.resize((w, h), _PKImage.NEAREST)
        k = max(1, int(min(kx, ky)))
        big = img.resize((W * k, H * k), _PKImage.NEAREST)
        out = _PKImage.new("RGBA", (w, h), (0, 0, 0, 0))
        out.alpha_composite(big, ((w - big.width) // 2, h - big.height))
        return out
    a = _pk_arr(img)
    keys = _pk_keys(a[..., :3])
    op = a[..., 3] >= 128
    xe = _pknp.linspace(0, W, w + 1)
    ye = _pknp.linspace(0, H, h + 1)
    out = _pknp.zeros((h, w, 4), _pknp.uint8)
    for j in range(h):
        y0, y1 = int(round(ye[j])), max(int(round(ye[j])) + 1, int(round(ye[j + 1])))
        for i in range(w):
            x0, x1 = int(round(xe[i])), max(int(round(xe[i])) + 1, int(round(xe[i + 1])))
            cell_op = op[y0:y1, x0:x1]
            if cell_op.sum() * 2 < cell_op.size:
                continue
            ks = keys[y0:y1, x0:x1][cell_op]
            vals, c = _pknp.unique(ks, return_counts=True)
            # en empate gana el más oscuro (conserva contornos y detalles finos)
            best = vals[c == c.max()]
            if len(best) > 1:
                rgb = _pknp.stack([(best >> 16) & 255, (best >> 8) & 255, best & 255], 1)
                k = best[(rgb @ [0.299, 0.587, 0.114]).argmin()]
            else:
                k = best[0]
            out[j, i] = ((k >> 16) & 255, (k >> 8) & 255, k & 255, 255)
    return _pk_img(out)


# ───────────── revisión ─────────────
def lint(img):
    """Lo que se mide de un sprite (más bajo = más limpio, salvo ncol)"""
    a = _pk_arr(img)
    al = a[..., 3]
    op = al == 255
    n = int(op.sum())
    if not n:
        return dict(n=0)
    keys = _pk_keys(a[..., :3])
    u = _pknp.unique(keys[op])
    kk = _pknp.where(op, keys, -1)
    pad = _pknp.pad(kk, 1, constant_values=-2)
    nb = _pknp.stack([pad[:-2, 1:-1], pad[2:, 1:-1], pad[1:-1, :-2], pad[1:-1, 2:]], -1)
    lonely = op & ~(nb == kk[..., None]).any(-1)
    H, W = al.shape
    fat = False
    if H % 2 == 0 and W % 2 == 0 and H > 2:
        b = a.reshape(H // 2, 2, W // 2, 2, 4)
        fat = bool((b == b[:, :1, :, :1]).all())
    rgb = _pknp.stack([(u >> 16) & 255, (u >> 8) & 255, u & 255], 1)
    near = 0
    if 1 < len(u) < 500:
        L = _pk_lab(rgb)
        d = _pknp.linalg.norm(L[:, None] - L[None], axis=2)
        near = int(((d > 0) & (d < 3.5)).sum() // 2)
    semi = (al > 0) & (al < 255)
    alphas = len(_pknp.unique(al[semi])) if semi.any() else 0
    return dict(
        n=n,
        colors=len(u),
        lonely_pct=round(float(lonely.sum()) / n * 100, 1),
        near_dupes=near,
        semi=int(semi.sum()),
        alpha_levels=alphas,
        fat2x=fat,
    )


def scale2x(img):
    """Duplica el tamaño con Scale2x (EPX): las diagonales salen suaves y
    con pixeles de 1, sin inventar colores. Para arte dibujado a la mitad
    que tiene que verse con la misma densidad que el resto"""
    a = _pk_arr(img)
    H, W = a.shape[:2]
    k = _pknp.where(a[..., 3] > 0, _pk_keys(a[..., :3]) | (1 << 30), 0)
    pad = _pknp.pad(k, 1, mode="edge")
    P = k
    A = pad[:-2, 1:-1]
    B = pad[1:-1, 2:]
    C = pad[1:-1, :-2]
    D = pad[2:, 1:-1]
    e0 = _pknp.where((C == A) & (C != D) & (A != B), A, P)
    e1 = _pknp.where((A == B) & (A != C) & (B != D), B, P)
    e2 = _pknp.where((D == C) & (D != B) & (C != A), C, P)
    e3 = _pknp.where((B == D) & (B != A) & (D != C), D, P)
    out = _pknp.zeros((H * 2, W * 2), _pknp.int64)
    out[0::2, 0::2] = e0
    out[0::2, 1::2] = e1
    out[1::2, 0::2] = e2
    out[1::2, 1::2] = e3
    res = _pknp.zeros((H * 2, W * 2, 4), _pknp.uint8)
    on = out > 0
    res[..., 0] = (out >> 16) & 255
    res[..., 1] = (out >> 8) & 255
    res[..., 2] = out & 255
    res[..., 3] = _pknp.where(on, 255, 0)
    return _pk_img(res)
