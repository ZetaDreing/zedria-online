# Jefes de la mina por bioma (además del Gólem, el Coloso y el Titán):
# Rey Escorpión (desierto), Matriarca Mantis (jungla), Rey Sapo (pantano),
# Micelio Ancestral (hongos), Dragón de Cristal (cristal), Ojo del Abismo
# (abismo). El de las ruinas (Rey Penitente) está en boss-ruinas-px.py.
#
# Cada jefe se modela en 3D con decenas de piezas (elipsoides, cápsulas
# cónicas, cajas redondeadas) que se funden entre sí o se enciman con costura,
# y se «fotografía» a pixel: luz arriba a la izquierda, oclusión ambiental,
# sombra arrojada, rampas de 6 tonos con cambio de matiz (sombras frías, luces
# cálidas), tramado en los cambios de tono, texturas por material (grietas,
# escamas, venas, óxido, motas, facetas de cristal), bordes oscuros del mismo
# color por dentro y por fuera, ojos y runas que brillan, y partículas.
# Miran a la izquierda (el juego los voltea). Cuadros: 0 y 1 caminar,
# 2 preparando el golpe, 3 aturdido. Se ejecuta DENTRO de hotel-art.py
# (usa Image y save). Prefijo _b2.
import math as _b2m
import colorsys as _b2cs
import random as _b2rand
import numpy as _b2np

# ESTILO (ver ARTE.md, «Personajes grandes»): pixel de personaje (se dibuja a
# 1x y se guarda al doble, la misma densidad que los avatares); silueta
# primero; 3-4 tonos por material en manchas grandes que siguen los planos
# de la forma (normales facetadas, tonos con cortes duros, sin tramado ni
# texturas de ruido); colores apagados y UN acento que brilla (ojos, gemas,
# fuego); bordes deshilachados en telas, pelo y musgo; contorno oscuro
# teñido del color de al lado.
_B2S = 1
_B2W, _B2H = 176 * _B2S, 168 * _B2S
_B2CX, _B2GY = 88 * _B2S, 150 * _B2S  # dónde cae el origen del mundo (centro, piso)


# ───────────── color ─────────────
def _b2rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def _b2ramp(col, n=6, cool=0.06, warm=0.05, lo=0.2, hi=0.6):
    """Rampa de oscuro a claro con cambio de matiz: las sombras se van hacia
    el morado y saturan, las luces hacia el amarillo y se aclaran"""
    r, g, b = [v / 255 for v in _b2rgb(col)]
    h, s, v = _b2cs.rgb_to_hsv(r, g, b)
    out = []
    for k in range(n):
        t = k / (n - 1)
        if t < 0.5:
            u = (0.5 - t) * 2
            dh = ((0.72 - h + 0.5) % 1) - 0.5
            hh = h + dh * cool * u * 2
            ss = min(1, s * (1 + 0.2 * u) + 0.05 * u)
            vv = v * (1 - (1 - lo) * u)
        else:
            u = (t - 0.5) * 2
            dh = ((0.14 - h + 0.5) % 1) - 0.5
            hh = h + dh * warm * u * 2
            ss = s * (1 - 0.4 * u)
            vv = v + (1 - v) * hi * u
        rr, gg, bb = _b2cs.hsv_to_rgb(hh % 1, max(0, min(1, ss)), max(0, min(1, vv)))
        out.append((int(rr * 255), int(gg * 255), int(bb * 255)))
    return out


def _b2vramp(col):
    """Escalera de VALOR (como los pixel artistas): 6 tonos con pasos grandes y
    parejos de brillo; el color base es el tono 3 (el que más se ve). Las
    sombras se van apenas al frío y las luces apenas al cálido: el volumen lo
    da el valor, no la saturación"""
    r, g, b = [v / 255 for v in _b2rgb(col)]
    h, s, v = _b2cs.rgb_to_hsv(r, g, b)
    out = []
    for k, (mv, ms, dh) in enumerate(((0.3, 1.1, 0.03), (0.52, 1.05, 0.02), (0.74, 1.0, 0.01), (1.0, 1.0, 0.0), (1.22, 0.85, -0.012), (1.45, 0.65, -0.02))):
        hh = (h + dh * (1 if h > 0.5 or h < 0.12 else -1)) % 1
        vv = min(1.0, v * mv + (0.04 if mv > 1 else 0))
        rr, gg, bb = _b2cs.hsv_to_rgb(hh, min(1, s * ms), vv)
        out.append((int(rr * 255), int(gg * 255), int(bb * 255)))
    return out


def _b2mute(col, k=0.78):
    """Colores apagados: baja la saturación (el brillo lo da el acento)"""
    r, g, b = [v / 255 for v in _b2rgb(col)]
    h, s, v = _b2cs.rgb_to_hsv(r, g, b)
    rr, gg, bb = _b2cs.hsv_to_rgb(h, s * k, v * (0.92 + 0.08 * k))
    return "#%02x%02x%02x" % (int(rr * 255), int(gg * 255), int(bb * 255))


_B2BAYER = _b2np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0


# ───────────── ruido ─────────────
def _b2hash(ix, iy, iz, seed=0):
    h = (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791) ^ (seed * 2654435761 % 4294967296)
    h = h & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFF) / 65535.0


def _b2noise(p, f=0.2, seed=0):
    q = p * f
    i = _b2np.floor(q)
    t = q - i
    t = t * t * (3 - 2 * t)
    i = i.astype(_b2np.int64)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (t[:, 0] if dx else 1 - t[:, 0]) * (t[:, 1] if dy else 1 - t[:, 1]) * (t[:, 2] if dz else 1 - t[:, 2])
                out = out + w * _b2hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out * 2 - 1


def _b2fbm(p, f=0.2, seed=0, oct=3):
    a, s, tot = 1.0, 0, 0
    for k in range(oct):
        s = s + a * _b2noise(p, f * (2**k), seed + k * 17)
        tot += a
        a *= 0.5
    return s / tot


def _b2voro(p, size, seed=0):
    """Celdas: (distancia al borde de la celda, valor de la celda)"""
    q = p / size
    i = _b2np.floor(q).astype(_b2np.int64)
    f1 = _b2np.full(len(p), 9.0)
    f2 = _b2np.full(len(p), 9.0)
    cid = _b2np.zeros(len(p))
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                cx, cy, cz = i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz
                jx = _b2hash(cx, cy, cz, seed)
                jy = _b2hash(cx, cy, cz, seed + 1)
                jz = _b2hash(cx, cy, cz, seed + 2)
                d = _b2np.sqrt((cx + jx - q[:, 0]) ** 2 + (cy + jy - q[:, 1]) ** 2 + (cz + jz - q[:, 2]) ** 2)
                closer = d < f1
                f2 = _b2np.where(closer, f1, _b2np.minimum(f2, d))
                cid = _b2np.where(closer, jx, cid)
                f1 = _b2np.where(closer, d, f1)
    return (f2 - f1) * size, cid


def _b2rot(yaw=0.0, pitch=0.0, roll=0.0):
    cy, sy = _b2m.cos(yaw), _b2m.sin(yaw)
    cp, sp = _b2m.cos(pitch), _b2m.sin(pitch)
    cr, sr = _b2m.cos(roll), _b2m.sin(roll)
    Ry = _b2np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rx = _b2np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    Rz = _b2np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    return Rz @ Rx @ Ry


# ───────────── materiales ─────────────
class _B2Mat:
    def __init__(self, col, tex=None, spec=0.0, gloss=20, emit=False, facet=0, alt=None, rough=0.0, rfreq=0.3, ramp=None, amb=0.0, tatter=0.0, tdir=(0, 1, 0)):
        self.amb = amb
        if not emit and not ramp:
            col = _b2mute(col)
            if isinstance(alt, str):
                alt = _b2mute(alt)
        self.R = ramp or (_b2ramp(col, lo=0.12, hi=0.45) if emit else _b2vramp(col))
        # deshilachado: mechones/jirones que rompen la silueta (largo en tdir)
        self.tatter = tatter
        self.tdir = _b2np.array(tdir, float) / max(1e-6, _b2np.linalg.norm(tdir))
        self.tex = tex or {}
        self.spec = spec
        self.gloss = gloss
        self.emit = emit
        self.facet = facet
        self.A = (_b2ramp(alt) if isinstance(alt, str) else alt) if alt else None
        self.rough = rough  # bultos: desplaza la superficie
        self.rfreq = rfreq


# ───────────── escena ─────────────
class _B2Scene:
    """Mundo: x a la derecha, y hacia ABAJO (el piso en y = 0, todo va en y
    negativa), z hacia quien mira. La cabeza mira a la izquierda (-x)."""

    def __init__(self, mats):
        self.mats = mats
        self.names = list(mats)
        self.P = []
        self.parts = []

    def _add(self, kind, prm, mat, blend, sub):
        self.P.append((kind, prm, self.names.index(mat), blend, sub))

    def ell(self, c, r, mat, blend=0.0, rot=None, sub=False):
        self._add("e", (_b2np.array(c, float), _b2np.array(r, float), None if rot is None else _b2rot(*rot)), mat, blend, sub)

    def cap(self, a, b, r0, r1, mat, blend=0.0, sub=False):
        self._add("c", (_b2np.array(a, float), _b2np.array(b, float), float(r0), float(r1)), mat, blend, sub)

    def box(self, c, h, rr, mat, blend=0.0, rot=None, sub=False):
        self._add("b", (_b2np.array(c, float), _b2np.array(h, float), float(rr), None if rot is None else _b2rot(*rot)), mat, blend, sub)

    def tri(self, a, b, c, th, mat, blend=0.0, sub=False):
        """Panel delgado (membranas de alas, telas)"""
        self._add("t", (_b2np.array(a, float), _b2np.array(b, float), _b2np.array(c, float), float(th)), mat, blend, sub)

    def chain(self, pts, r0, r1, mat, blend=1.2):
        n = len(pts) - 1
        for i in range(n):
            self.cap(pts[i], pts[i + 1], r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n, mat, blend)

    def spike(self, a, b, r, mat, blend=0.6):
        self.cap(a, b, r, 0.25, mat, blend)

    def dot(self, x, y, col):
        """Partícula 2D (en pixeles del lienzo, relativos al origen)"""
        self.parts.append((x, y, col))

    def _d1(self, pr, p):
        kind, prm = pr[0], pr[1]
        if kind == "e":
            c, r, R = prm
            q = p - c
            if R is not None:
                q = q @ R
            k0 = _b2np.linalg.norm(q / r, axis=1)
            k1 = _b2np.linalg.norm(q / (r * r), axis=1)
            return k0 * (k0 - 1) / _b2np.maximum(k1, 1e-6)
        if kind == "c":
            a, b, r0, r1 = prm
            ba = b - a
            pa = p - a
            t = _b2np.clip((pa @ ba) / max(1e-6, ba @ ba), 0, 1)
            return _b2np.linalg.norm(pa - t[:, None] * ba, axis=1) - (r0 + (r1 - r0) * t)
        if kind == "t":
            a, b, c, th = prm
            ba, cb, ac = b - a, c - b, a - c
            pa, pb, pc = p - a, p - b, p - c
            nor = _b2np.cross(ba, ac)
            sg = (
                _b2np.sign(pa @ _b2np.cross(ba, nor)) + _b2np.sign(pb @ _b2np.cross(cb, nor)) + _b2np.sign(pc @ _b2np.cross(ac, nor))
            )

            def _seg(pv, v):
                t = _b2np.clip((pv @ v) / (v @ v), 0, 1)
                return _b2np.sum((pv - t[:, None] * v) ** 2, axis=1)

            edge = _b2np.minimum(_b2np.minimum(_seg(pa, ba), _seg(pb, cb)), _seg(pc, ac))
            face = (pa @ nor) ** 2 / (nor @ nor)
            return _b2np.sqrt(_b2np.where(sg < 2, edge, face)) - th
        c, h, rr, R = prm
        q = p - c
        if R is not None:
            q = q @ R
        q = _b2np.abs(q) - h
        return _b2np.linalg.norm(_b2np.maximum(q, 0), axis=1) + _b2np.minimum(q.max(axis=1), 0) - rr

    def sdf(self, p, want_mat=False):
        d = _b2np.full(len(p), 1e3)
        best = _b2np.full(len(p), 1e3)
        mat = _b2np.zeros(len(p), dtype=int)
        prim = _b2np.zeros(len(p), dtype=int)
        for pi, pr in enumerate(self.P):
            di = self._d1(pr, p)
            m = self.mats[self.names[pr[2]]]
            if m.rough and not pr[4]:
                near = di < 3
                if near.any():
                    di = di.copy()
                    di[near] -= m.rough * 0.6 * _b2fbm(p[near], m.rfreq * 0.7, pr[2] * 31 + 5, 2)
            if m.tatter and not pr[4]:
                near = di < m.tatter * 1.6 + 1
                if near.any():
                    di = di.copy()
                    q = p[near]
                    along = q @ m.tdir
                    # ruido estirado a lo largo de tdir: mechones; el valor
                    # crece hacia la punta (los jirones cuelgan)
                    qs = q - along[:, None] * m.tdir[None, :] * 0.85
                    st = _b2np.abs(_b2fbm(qs, 0.42, pr[2] * 17 + 9, 2))
                    di[near] += m.tatter * 0.35 * (st * 2.2 - 0.35)
            k = pr[3]
            if pr[4]:
                if want_mat:
                    # lo que se recortó ya no cuenta para elegir el material
                    best = _b2np.maximum(best, -di)
                if k > 0:
                    h = _b2np.clip(0.5 - 0.5 * (d + di) / k, 0, 1)
                    d = d * (1 - h) + (-di) * h + k * h * (1 - h)
                else:
                    d = _b2np.maximum(d, -di)
                continue
            if want_mat:
                closer = di < best
                mat = _b2np.where(closer, pr[2], mat)
                prim = _b2np.where(closer, pi, prim)
                best = _b2np.minimum(best, di)
            if k > 0:
                h = _b2np.clip(0.5 + 0.5 * (di - d) / k, 0, 1)
                d = di * (1 - h) + d * h - k * h * (1 - h)
            else:
                d = _b2np.minimum(d, di)
        if want_mat == 2:
            return d, mat, prim
        return (d, mat) if want_mat else d

    def _strands(self, img, depth, mm):
        """Jirones en CUÑA (como en el pixel art hecho a mano): del borde de
        abajo de telas, pelo y musgo salen puntas largas y afiladas, separadas
        cada pocos pixeles, todas inclinadas hacia el mismo lado, con
        diagonales escalonadas limpias; entre punta y punta, una muesca. El
        lineart negro las rodea después"""
        H, W = mm.shape
        rnd = _b2rand.Random(len(self.P) * 7 + 3)
        for mi, name in enumerate(self.names):
            m = self.mats[name]
            if not m.tatter:
                continue
            Lmax = max(3, int(round(m.tatter * 3.2)))
            slant = 1 if (len(self.P) + mi) % 2 else -1
            # bordes de abajo: pixel de este material con aire debajo
            below = _b2np.zeros_like(mm, bool)
            below[:-1] = (mm[:-1] == mi) & (img[1:, :, 3] == 0)
            cols = {}
            for y, x in zip(*_b2np.where(below)):
                if x not in cols or y > cols[x]:
                    cols[x] = int(y)
            xs = sorted(cols)
            i = 0
            while i < len(xs):
                x = xs[i]
                y = cols[x]
                w = rnd.randint(2, 3)
                L = rnd.randint(max(2, Lmax // 2), Lmax)
                col = tuple(img[y, x, :3])
                # la cuña: ancho w arriba, 1 abajo; se corre 1 px cada 3 filas
                for k in range(1, L + 1):
                    ww = max(1, round(w * (1 - k / (L + 1))))
                    off = slant * (k // 3)
                    for j in range(ww):
                        X = x + off + j
                        Y = y + k
                        if 0 <= X < W and Y < H and not img[Y, X, 3]:
                            img[Y, X, :3] = col
                            img[Y, X, 3] = 255
                            depth[Y, X] = depth[y, x]
                            mm[Y, X] = mi
                # muesca entre esta cuña y la siguiente
                gap = rnd.randint(2, 4)
                nx = x + w + gap
                for X in range(x + w, min(nx, x + w + 2)):
                    if X in cols and rnd.random() < 0.6:
                        Y = cols[X]
                        img[Y, X] = 0
                        mm[Y, X] = -1
                while i < len(xs) and xs[i] < nx:
                    i += 1

    def shoot(self, yaw=0.55, pitch=0.42, zoom=0.8):
        W, H = _B2W, _B2H
        zoom = zoom * _B2S
        R = _b2rot(yaw, pitch, 0)
        us, vs = _b2np.meshgrid(_b2np.arange(W) + 0.5, _b2np.arange(H) + 0.5)
        u = (us - _B2CX).ravel() / zoom
        v = (vs - _B2GY).ravel() / zoom
        N = len(u)
        Z0 = 110.0
        O = _b2np.stack([u, v, _b2np.full(N, Z0)], 1) @ R.T
        Dw = _b2np.array([0, 0, -1.0]) @ R.T
        # el origen del mundo cae en (_B2CX, _B2GY): la cámara mira a (0,0,0)
        t = _b2np.zeros(N)
        hit = _b2np.zeros(N, bool)
        alive = _b2np.ones(N, bool)
        for it in range(120):
            idx = _b2np.where(alive)[0]
            if not len(idx):
                break
            p = O[idx] + Dw[None, :] * t[idx, None]
            d = self.sdf(p)
            h = d < 0.05
            hit[idx[h]] = True
            alive[idx[h]] = False
            t[idx] += _b2np.maximum(d * 0.8, 0.08 / zoom)
            alive &= t < Z0 * 2.2
        img = _b2np.zeros((N, 4), _b2np.uint8)
        depth = _b2np.full(N, 1e9)
        hi = _b2np.where(hit)[0]
        P = O[hi] + Dw[None, :] * t[hi, None]
        depth[hi] = t[hi]
        _, M, PRIM = self.sdf(P, 2)
        e = 0.3
        n = _b2np.stack(
            [self.sdf(P + [e, 0, 0]) - self.sdf(P - [e, 0, 0]), self.sdf(P + [0, e, 0]) - self.sdf(P - [0, e, 0]), self.sdf(P + [0, 0, e]) - self.sdf(P - [0, 0, e])], 1
        )
        n /= _b2np.maximum(_b2np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
        nc = n @ R
        ao = _b2np.ones(len(P))
        for k, hgt in enumerate((1.2, 2.6, 4.5, 7.5)):
            dd = self.sdf(P + n * hgt)
            ao -= _b2np.clip(hgt - dd, 0, None) / hgt * (0.34 / (k + 1))
        ao = _b2np.clip(ao, 0.2, 1)
        Lc = _b2np.array([-0.58, -0.66, 0.48])
        Lc /= _b2np.linalg.norm(Lc)
        Lw = R @ Lc
        sh = _b2np.ones(len(P))
        tt = _b2np.full(len(P), 1.2)
        for k in range(16):
            dd = self.sdf(P + n * 0.25 + Lw[None, :] * tt[:, None])
            sh = _b2np.minimum(sh, _b2np.clip(dd * 5 / tt + 0.15, 0, 1))
            tt += _b2np.clip(dd, 0.5, 5)
        sh = 0.5 + 0.5 * sh
        px = hi % W
        py = hi // W
        bay = _B2BAYER[py % 4, px % 4]
        out = _b2np.zeros((len(P), 3))
        kk = _b2np.zeros(len(P), int)
        Pl = P
        for mi, name in enumerate(self.names):
            sel = M == mi
            if not sel.any():
                continue
            m = self.mats[name]
            ncs = nc[sel]
            if not m.emit and not m.facet:
                ncs = _b2np.round(ncs * 2.2) / 2.2
                ncs /= _b2np.maximum(_b2np.linalg.norm(ncs, axis=1, keepdims=True), 1e-6)
            if m.facet:
                ncs = _b2np.round(ncs * m.facet) / m.facet
                ncs /= _b2np.maximum(_b2np.linalg.norm(ncs, axis=1, keepdims=True), 1e-6)
            lam = ncs @ Lc
            up = _b2np.clip(-ncs[:, 1] * 0.5 + 0.5, 0, 1)
            val = (0.08 + _b2np.clip(lam, 0, 1) * 0.86 + 0.1 * up) * (ao[sel] ** 0.6) * sh[sel]
            rim = _b2np.clip(1 - ncs[:, 2], 0, 1) ** 4 * _b2np.clip(-ncs[:, 0], 0, 1)
            val = val + rim * 0.18 + m.amb * 0.3
            pl = Pl[sel]
            alt = _b2np.zeros(sel.sum(), bool)
            T = m.tex
            # solo marcas GRANDES (manchas, segmentos): nada de ruido fino
            if "bands" in T:
                ax, per = T["bands"]
                s_ = (pl[:, ax] / per) % 1
                val = val - (s_ < 0.13) * 0.22
            if "spots" in T:
                alt = _b2fbm(pl, T.get("sf", 0.22) * 0.6, mi * 3 + 1) > T["spots"] + 0.08
            if m.emit:
                val = 0.62 + 0.5 * _b2np.clip(ncs[:, 2], 0, 1) + (lam > 0.3) * 0.15
                k = _b2np.clip((val * 5.3).astype(int), 0, 5)
            else:
                # 4 tonos con cortes duros; el más claro (5) solo en el brillo
                k = _b2np.digitize(val, [0.2, 0.42, 0.74]) + 1
                if m.spec:
                    refl = 2 * lam[:, None] * ncs - Lc[None, :]
                    hl = _b2np.clip(refl[:, 2], 0, 1) ** m.gloss * m.spec
                    k = _b2np.where(hl > 0.55, 5, k)
            kk[sel] = k
            col = _b2np.array(m.R)[k]
            if m.A is not None and alt.any():
                col[alt] = _b2np.array(m.A)[_b2np.clip(k[alt], 1, 4)]
            out[sel] = col
        img[hi, :3] = out.astype(_b2np.uint8)
        img[hi, 3] = 255
        img = img.reshape(H, W, 4)
        depth = depth.reshape(H, W)
        mm = _b2np.full(H * W, -1)
        mm[hi] = M
        mm = mm.reshape(H, W)
        ki = _b2np.full(H * W, -1)
        ki[hi] = kk
        ki = ki.reshape(H, W)
        pm = _b2np.full(H * W, -1)
        pm[hi] = PRIM
        pm = pm.reshape(H, W)
        # filo de luz: el borde de arriba/izquierda de cada pieza (que da a la
        # luz) sube un tono, como el bisel de una placa
        lit = _b2np.zeros((H, W), bool)
        for dy, dx in ((-1, 0), (0, -1)):
            nd = _b2np.roll(_b2np.roll(depth, -dy, 0), -dx, 1)
            na = _b2np.roll(_b2np.roll(mm, -dy, 0), -dx, 1)
            lit |= (mm >= 0) & ((na < 0) | (nd - depth > 2.6)) & (ki >= 2)
        ys, xs = _b2np.where(lit)
        for y, x in zip(ys.tolist(), xs.tolist()):
            m = self.mats[self.names[mm[y, x]]]
            if not m.emit:
                img[y, x, :3] = m.R[min(5, ki[y, x] + 1)]
        self._strands(img, depth, mm)
        a = img[:, :, 3] > 0
        res = img.copy()
        # costuras: donde una pieza de enfrente tapa a otra lejana, el pixel
        # lejano se oscurece (una línea del mismo color, no negra)
        # líneas de adentro: donde una pieza tapa a otra (aunque estén pegadas,
        # como los pliegues de una tela) va una línea negra del lado de atrás
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            npm = _b2np.roll(_b2np.roll(pm, dy, 0), dx, 1)
            nd = _b2np.roll(_b2np.roll(depth, dy, 0), dx, 1)
            nmm = _b2np.roll(_b2np.roll(mm, dy, 0), dx, 1)
            em = _b2np.array([self.mats[n].emit for n in self.names] + [False])
            seam = a & (npm >= 0) & (pm >= 0) & (npm != pm) & (depth - nd > 0.9) & ~em[mm] & ~em[nmm]
            res[seam, :3] = (img[seam, :3] * 0.12 + _b2np.array([8, 5, 10]) * 0.88).astype(_b2np.uint8)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            nd = _b2np.roll(_b2np.roll(depth, dy, 0), dx, 1)
            na = _b2np.roll(_b2np.roll(a, dy, 0), dx, 1)
            far = a & na & (depth - nd > 2.6)
            res[far, :3] = (img[far, :3] * 0.12 + _b2np.array([8, 5, 10]) * 0.88).astype(_b2np.uint8)
        # borde por fuera: muy oscuro, teñido del color de al lado
        edge = _b2np.zeros_like(a)
        src = _b2np.zeros((H, W, 3))
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            na = _b2np.roll(_b2np.roll(a, dy, 0), dx, 1)
            nc2 = _b2np.roll(_b2np.roll(img[:, :, :3], dy, 0), dx, 1)
            new = ~a & na & ~edge
            src[new] = nc2[new]
            edge |= new
        res[edge, :3] = (src[edge] * 0.06 + _b2np.array([8, 5, 10]) * 0.94).astype(_b2np.uint8)
        res[edge, 3] = 255
        # np.roll da la vuelta: lo del borde de abajo no debe salir arriba
        res[0, :] = 0
        res[:, 0] = 0
        res[:, -1] = 0
        pic = Image.fromarray(res, "RGBA").copy()
        pp = pic.load()
        for x, y, c in self.parts:
            x, y = int(round(x * zoom + _B2CX)), int(round(y * zoom + _B2GY))
            for dx in range(_B2S):
                for dy in range(_B2S):
                    if 0 <= x + dx < W and 0 <= y + dy < H:
                        pp[x + dx, y + dy] = tuple(c[:3]) + (255,)
        return pic


def _b2save(name, frames):
    """Los 4 cuadros con la MISMA caja (no brincan) y el piso abajo"""
    bb = None
    for im in frames:
        b = im.getbbox()
        if b:
            bb = b if bb is None else (min(bb[0], b[0]), min(bb[1], b[1]), max(bb[2], b[2]), max(bb[3], b[3]))
    x0, y0, x1, y1 = bb
    y1 = min(_B2H, max(y1, _B2GY + 1))
    for f, im in enumerate(frames):
        c = im.crop((x0, y0, x1, y1))
        # manchas limpias (sin pixeles sueltos) y al doble: pixel de personaje
        c = pxkit.finish(c, shadows=False, merge=4.0, noise=14.0, clean=22.0)
        save(c.resize((c.width * 2, c.height * 2), Image.NEAREST), f"mo_{name}_{f}")


def _b2pt(x, y, z):
    return (x, y, z)


# ═══════════════════ Rey Escorpión (desierto) ═══════════════════
def _b2_scorpion(f):
    M = {
        "shell": _B2Mat("#cf9a40", {"cracks": 6, "cw": 0.35, "cd": 0.25, "noise": 0.06, "nf": 0.12}, spec=0.6, gloss=12),
        "plate": _B2Mat("#a06a2a", {"noise": 0.06, "nf": 0.12}, spec=0.55, gloss=12),
        "leg": _B2Mat("#6e4320", {"noise": 0.1}, spec=0.4, gloss=10),
        "gold": _B2Mat("#e8b840", {"noise": 0.08}, spec=1.1, gloss=8),
        "gem": _B2Mat("#2ec8c0", spec=1.2, gloss=6, facet=1.4),
        "venom": _B2Mat("#78e84a", emit=True),
        "eye": _B2Mat("#ff3a28", emit=True),
        "dark": _B2Mat("#3a2414", spec=0.3),
    }
    s = _B2Scene(M)
    step = (1 if f == 1 else -1) if f < 2 else 0
    tell = f == 2
    stun = f == 3
    by = -15 + (3 if stun else 0)
    # cefalotórax y abdomen: placas que se enciman (con costura)
    s.ell((-12, by, 0), (13, 8, 12), "shell", rot=(0, 0, 0.12))
    for k in range(5):
        x = 2 + k * 8.2
        r = 12.5 - k * 0.9
        s.ell((x, by - 1 + k * 0.4, 0), (5.5, 7.5 - k * 0.35, r), "plate")
        s.ell((x + 1, by - 6.5 + k * 0.4, 0), (5, 2.6, r * 0.8), "shell")
        # púas del lomo
        s.spike((x + 1, by - 8 + k * 0.4, 0), (x + 3, by - 13 + k * 0.4, 0), 1.6, "shell")
    # 8 patas con 3 tramos (rodilla alta, punta afilada)
    for side in (-1, 1):
        for i in range(4):
            x = -8 + i * 9
            ph = (step if (i + (side > 0)) % 2 else -step) * 2.5
            z0 = side * 9
            knee = (x - 2 + ph, by - 8, side * 20)
            ankle = (x - 5 + ph * 1.4, by + 4, side * 26)
            foot = (x - 7 + ph * 1.6, 0, side * 27)
            s.chain([(x, by + 2, z0), knee, ankle], 2.3, 1.6, "leg", 0.8)
            s.spike(ankle, foot, 1.5, "dark")
    # cola: arco de 7 segmentos con anillos de oro y aguijón
    lift = 6 if tell else -9 if stun else 0
    pts = []
    for k in range(9):
        t = k / 8
        a = _b2m.pi * 1.08 * t
        x = 38 + _b2m.sin(a) * 12 - t * t * (24 + lift * 0.6)
        y = by - 4 - (1 - _b2m.cos(a)) * (25 + lift) + t * t * 4
        pts.append((x, y, -2 * t))
    for k in range(8):
        a, b = pts[k], pts[k + 1]
        r = 6.6 - k * 0.5
        s.cap(a, b, r, r * 0.86, "plate" if k % 2 else "shell")
        s.ell(b, (r * 0.95, r * 0.9, r * 0.95), "shell" if k % 2 else "plate")
        if k in (2, 5):
            s.ell(a, (r * 1.08, r * 0.6, r * 1.08), "gold", rot=(0, 0, 0.6))
    sx, sy, sz = pts[-1]
    s.ell((sx - 3, sy + 4, sz), (5.5, 4.6, 4.6), "gold", rot=(0, 0, 0.5))
    s.ell((sx - 5, sy + 6, sz), (3.4, 3, 3.4), "venom")
    tip = (sx - 15, sy + 12 + (5 if tell else 0), sz)
    s.spike((sx - 6, sy + 7, sz), tip, 2.6, "dark")
    # cabeza con corona de púas doradas y gema
    hx = -24
    s.ell((hx, by - 2, 0), (8, 6.5, 9), "shell")
    for k, (zz, hh) in enumerate(((-6, 7), (-3, 10), (0, 12), (3, 10), (6, 7))):
        s.spike((hx + 3, by - 7, zz), (hx + 6, by - 7 - hh, zz * 1.3), 1.5, "gold")
    s.ell((hx - 1, by - 8, 0), (2.3, 2.3, 2.3), "gem")
    for zz in (-4, -1.5, 1.5, 4):
        s.ell((hx - 7, by - 4, zz), (1.3, 1.3, 1.3), "eye")
    # quelíceros
    s.spike((hx - 6, by + 2, -3), (hx - 11, by + 4, -4), 1.5, "dark")
    s.spike((hx - 6, by + 2, 3), (hx - 11, by + 4, 4), 1.5, "dark")
    # tenazas enormes (abiertas y alzadas en el golpe)
    gap = 0.75 if tell else 0.32 if f < 2 else 0.12
    up = -10 if tell else 4 if stun else 0
    for side in (-1, 1):
        z = side * 13
        sh_ = (hx + 4, by, side * 8)
        el = (hx - 6, by - 6 + up * 0.5, z + side * 4)
        wr = (hx - 16, by - 2 + up, z + side * 2)
        s.chain([sh_, el, wr], 3.6, 3, "shell", 1)
        s.ell((wr[0] - 6, wr[1], wr[2]), (8.5, 6, 6), "shell", rot=(0, 0, 0.2))
        s.ell((wr[0] - 6, wr[1] + 3, wr[2]), (7.5, 3, 5.5), "plate")
        # dedos: gancho curvo de arriba (fijo) y de abajo (se abre)
        a0 = (wr[0] - 12, wr[1] - 2, wr[2])
        top = [a0, (a0[0] - 7, a0[1] - 4 - gap * 6, a0[2]), (a0[0] - 13, a0[1] - 1 - gap * 9, a0[2])]
        s.chain(top, 3.4, 1, "shell", 0.6)
        b0 = (wr[0] - 11, wr[1] + 3, wr[2])
        bot = [b0, (b0[0] - 7, b0[1] + 2 + gap * 5, b0[2]), (b0[0] - 12, b0[1] - 1 + gap * 7, b0[2])]
        s.chain(bot, 2.6, 0.8, "plate", 0.6)
        for k in range(3):
            s.spike((wr[0] - 2 - k * 3, wr[1] - 5, wr[2]), (wr[0] - 2 - k * 3, wr[1] - 8, wr[2]), 1, "dark")
    rnd = _b2rand.Random(11 + f)
    for k in range(14):
        s.dot(rnd.uniform(-45, 45), rnd.uniform(-5, 0) if k < 9 else rnd.uniform(-50, -30), _b2rgb("#e8c880") if k % 3 else _b2rgb("#b08850"))
    if stun:
        for k in range(5):
            a = k / 5 * 6.28
            s.dot(-30 + _b2m.cos(a) * 9, -38 + _b2m.sin(a) * 3, _b2rgb("#fff0a0"))
    return s.shoot(-0.75, 0.5, 0.74)




# ═══════════════════ Matriarca Mantis (jungla) ═══════════════════
def _b2_mantis(f):
    M = {
        "body": _B2Mat("#58b048", {"noise": 0.06, "nf": 0.15}, spec=0.6, gloss=12),
        "belly": _B2Mat("#8ccc58", {"bands": (0, 4.2), "noise": 0.05}, spec=0.4, gloss=10),
        "dark": _B2Mat("#2e6a38", {"noise": 0.06}, spec=0.4, gloss=10),
        "wing": _B2Mat("#7cc860", {"veins": 0.22, "vw": 0.07}, spec=0.3, alt="#d8f088"),
        "blade": _B2Mat("#c8ecb0", spec=1.0, gloss=8),
        "eye": _B2Mat("#f0c030", emit=True, facet=2.2),
        "petal": _B2Mat("#e0507a", {"noise": 0.08}, spec=0.3),
        "pollen": _B2Mat("#ffe060", emit=True),
        "leaf": _B2Mat("#3e8a34", {"veins": 0.3, "vw": 0.05}, alt="#6ab84a"),
    }
    s = _B2Scene(M)
    bob = (1.5 if f == 1 else 0) if f < 2 else 0
    tell = f == 2
    stun = f == 3
    sl = 7 if stun else 0
    # abdomen largo y curvo (atrás, en alto), con anillos
    for k in range(6):
        t = k / 5
        s.ell((10 + t * 26, -30 - t * 8 + sl * (1 - t), 0), (7.5 - t * 1.5, 7.5 - t * 1.6, 8.5 - t * 2), "belly" if k % 2 else "body", blend=1.2)
    # alas plegadas sobre el abdomen (se abren al golpe)
    for side in (-1, 1):
        fl = 0.9 if tell else 0.25
        s.ell((22, -44 + sl - (8 if tell else 0), side * (4 + fl * 6)), (24, 3, 9), "wing", rot=(side * fl * 0.6, 0, -0.35 - (0.5 if tell else 0)))
    # 4 patas de caminar, flacas y con rodillas altas
    for side in (-1, 1):
        for i, x in enumerate((2, 12)):
            ph = (bob * 2 if (i + (side > 0)) % 2 else -bob * 2)
            s.chain([(x, -30 + sl, side * 4), (x - 6 + ph, -38 + sl, side * 16), (x - 10 + ph, 0, side * 20)], 1.9, 1.0, "dark", 0.6)
    # tórax alzado, como cuello largo
    tx, ty = -8, -62 + sl + bob
    s.chain([(4, -32 + sl, 0), (-2, -48 + sl, 0), (tx, ty, 0)], 6, 4, "body", 1.5)
    s.ell((-2, -48 + sl, 0), (5.5, 9, 6.5), "belly", blend=1)
    # cabeza triangular: ancha arriba, se afila hacia la boca
    hx, hy = tx - 6, ty - 8
    s.ell((hx, hy, 0), (6, 6, 11), "body", blend=1)
    s.cap((hx - 2, hy + 1, 0), (hx - 7, hy + 9, 0), 4.5, 1.6, "body", 1.2)
    s.spike((hx - 6, hy + 8, -2), (hx - 9, hy + 12, -1), 1.4, "dark")
    s.spike((hx - 6, hy + 8, 2), (hx - 9, hy + 12, 1), 1.4, "dark")
    for side in (-1, 1):
        s.ell((hx - 2, hy - 2, side * 10), (4.4, 5.5, 4), "eye")
        # antenas largas hacia atrás
        s.chain([(hx - 1, hy - 6, side * 4), (hx + 4, hy - 20, side * 7), (hx + 14, hy - 28, side * 10), (hx + 26, hy - 26, side * 12)], 0.9, 0.5, "dark", 0.3)
    # corona de flor de la jungla
    for k in range(5):
        a = k / 5 * 6.283
        s.ell((hx + 2 + _b2m.cos(a) * 3.5, hy - 8, _b2m.sin(a) * 3.5), (3.6, 1.6, 2.4), "petal", rot=(a, 0, 0.4))
    s.ell((hx + 2, hy - 9, 0), (1.8, 1.6, 1.8), "pollen")
    # guadañas: fémur con espinas y tibia en gancho
    for side in (-1, 1):
        z = side * 8
        sh = (tx + 2, ty + 10, side * 5)
        if tell:
            el, wr, tip = (tx - 6, ty - 14, z * 1.4), (tx - 16, ty - 26, z * 1.6), (tx - 30, ty - 16, z * 1.6)
        elif stun:
            el, wr, tip = (tx - 6, ty + 18, z), (tx - 14, ty + 28, z), (tx - 20, ty + 40, z)
        else:
            el, wr, tip = (tx - 10, ty + 2 + bob, z), (tx - 18, ty - 10 + bob, z), (tx - 14, ty + 12 + bob, z)
        s.chain([sh, el], 3, 2.8, "body", 0.8)
        s.chain([el, wr], 3.2, 2.4, "belly", 0.8)
        for k in range(4):
            t = (k + 1) / 5
            px = (el[0] + (wr[0] - el[0]) * t, el[1] + (wr[1] - el[1]) * t, el[2] + (wr[2] - el[2]) * t)
            s.spike(px, (px[0] + 3, px[1] + 3.5, px[2]), 0.9, "blade")
        s.cap(wr, tip, 2.2, 0.4, "blade", 0.6)
        mid = ((wr[0] + tip[0]) / 2, (wr[1] + tip[1]) / 2, (wr[2] + tip[2]) / 2)
        for k in range(3):
            s.spike((mid[0] + k, mid[1] - k, mid[2]), (mid[0] + 3 + k, mid[1] - 2 - k, mid[2]), 0.7, "blade")
    # hojas y lianas colgando del tórax (de la jungla)
    for k, (x, y, z) in enumerate(((0, -46, 8), (6, -40, -7), (14, -38, 9))):
        s.chain([(x, y + sl, z), (x + 2, y + 6 + sl, z + 1), (x + 1, y + 12 + sl, z)], 0.7, 0.5, "dark", 0.3)
        s.ell((x + 1, y + 14 + sl, z), (2.2, 3.6, 1), "leaf", rot=(0.4 * k, 0, 0.3))
    rnd = _b2rand.Random(21 + f)
    for k in range(6):
        s.dot(rnd.uniform(-40, 40), rnd.uniform(-100, -10), _b2rgb("#7ad050") if k % 2 else _b2rgb("#ffe070"))
    if stun:
        for k in range(5):
            a = k / 5 * 6.28
            s.dot(hx + _b2m.cos(a) * 10, hy - 20 + _b2m.sin(a) * 3, _b2rgb("#fff0a0"))
    return s.shoot(-0.75, 0.42, 0.72)


# ═══════════════════ Rey Sapo (pantano) ═══════════════════
def _b2_toad(f):
    M = {
        "skin": _B2Mat("#6c9a3c", {"spots": 0.18, "sf": 0.16, "noise": 0.08}, spec=0.45, gloss=10, alt="#4e7430", rough=1.4, rfreq=0.32),
        "belly": _B2Mat("#d8c878", {"bands": (1, 3.4), "noise": 0.06}, spec=0.3, rough=0.4),
        "dark": _B2Mat("#3e5a24", {"noise": 0.08}, spec=0.3, rough=0.6),
        "eye": _B2Mat("#f0b020", emit=True),
        "pupil": _B2Mat("#1a1210"),
        "gold": _B2Mat("#e8b838", {"noise": 0.06}, spec=1.2, gloss=8),
        "gem": _B2Mat("#e0345a", spec=1.2, gloss=6, facet=1.5),
        "mouth": _B2Mat("#7a2a3a"),
        "tongue": _B2Mat("#e86a8a", spec=0.8, gloss=10),
        "algae": _B2Mat("#3a6a30", {"noise": 0.1}, alt="#5a8a3a", tatter=1.2),
        "lily": _B2Mat("#4a9a40", {"veins": 0.35, "vw": 0.05}, alt="#8ac860", spec=0.4),
    }
    s = _B2Scene(M)
    tell = f == 2
    stun = f == 3
    sq = {0: 0, 1: 1.6, 2: -3, 3: 3}[f]
    # cuerpo enorme y panzón
    s.ell((4, -26 + sq, 0), (30, 24 - sq * 0.7, 28), "skin")
    s.ell((-12, -36 + sq, 0), (20, 15, 24), "skin", blend=6)
    s.ell((-14, -18 + sq, 0), (18, 16, 22), "belly", blend=3)
    # boca de oreja a oreja
    if tell:
        s.ell((-31, -30 + sq, 0), (10, 4.5, 21), "mouth", sub=True)
        s.ell((-24, -30 + sq, 0), (6, 3, 14), "mouth")
        s.chain([(-26, -29 + sq, 0), (-38, -31 + sq, -2), (-48, -28 + sq, -3)], 2.6, 3.4, "tongue", 0.8)
    else:
        s.ell((-32, -30 + sq, 0), (8, 1.1, 22), "mouth", sub=True)
    # ojos saltones con párpado pesado
    for side in (-1, 1):
        z = side * 12
        s.ell((-18, -50 + sq, z), (8, 8, 8), "skin", blend=3)
        if stun:
            s.ell((-24, -52 + sq, z * 1.05), (3.5, 1.2, 4), "pupil")
        else:
            s.ell((-22, -51 + sq, z * 1.05), (5.4, 5.4, 5.4), "eye")
            s.box((-27, -51 + sq, z * 1.1), (0.6, 3.2, 0.9), 0.3, "pupil")
            s.ell((-19, -56 + sq, z), (7.5, 3.4, 7.8), "dark")  # párpado
    # corona con picos y gemas
    for k in range(7):
        a = k / 7 * 6.283
        cx, cz = -8 + _b2m.cos(a) * 7, _b2m.sin(a) * 7
        s.spike((cx, -52 + sq, cz), (cx, -62 + sq - (k % 2) * 3, cz), 1.8, "gold")
    s.cap((-8, -54 + sq, 0), (-8, -51 + sq, 0), 8, 8, "gold")
    s.ell((-15, -55 + sq, 2), (1.8, 1.8, 1.8), "gem")
    # patas de adelante con dedos palmeados
    for side in (-1, 1):
        z = side * 20
        s.chain([(-10, -22 + sq, side * 14), (-18, -10, z), (-20, -2, z * 1.1)], 5, 4, "skin", 2)
        for k in range(3):
            a = (k - 1) * 0.5
            s.ell((-24 - _b2m.cos(a) * 3, -1.2, z * 1.1 + _b2m.sin(a) * 4), (4, 1.4, 2), "dark", rot=(a, 0, 0))
        # patas de atrás plegadas (muslo enorme)
        s.ell((22, -14, side * 22), (14, 11, 9), "skin", blend=3)
        s.ell((14, -2, side * 26), (10, 2.5, 6), "dark", blend=1)
    # algas y lodo que le cuelgan
    for k, (x, y, z) in enumerate(((10, -46, 14), (22, -40, -16), (28, -30, 10), (0, -48, -12), (32, -22, -4))):
        s.chain([(x, y + sq, z), (x + 1.5, y + 6 + sq, z * 1.08), (x + 0.5, y + 13 + sq, z * 1.12)], 1.6, 0.8, "algae", 0.8)
    # nenúfar en la espalda con florecita
    s.ell((16, -50 + sq, 2), (10, 1.2, 9), "lily", rot=(0.3, 0, 0.25))
    s.ell((18, -53 + sq, 3), (2, 2, 2), "gem")
    rnd = _b2rand.Random(31 + f)
    for k in range(6):
        x, y = rnd.uniform(-40, 40), rnd.uniform(-90, -10)
        if k % 3 == 0:  # burbujas
            s.dot(x, y, _b2rgb("#a8e0c0"))
            s.dot(x + 1, y - 1, _b2rgb("#e8fff0"))
        else:  # moscas
            s.dot(x, y, _b2rgb("#20201a"))
    if stun:
        for k in range(5):
            a = k / 5 * 6.28
            s.dot(-18 + _b2m.cos(a) * 10, -74 + _b2m.sin(a) * 3, _b2rgb("#fff0a0"))
    return s.shoot(-0.7, 0.38, 0.8)


# ═══════════════════ Micelio Ancestral (hongos) ═══════════════════
def _b2_myco(f):
    M = {
        "stem": _B2Mat("#d8c6a4", {"stripes": (0, 2.6), "noise": 0.08}, rough=0.5, rfreq=0.4),
        "root": _B2Mat("#7a5a46", {"stripes": (0, 1.8), "noise": 0.1}, rough=0.5),
        "cap": _B2Mat("#8a3cc4", {"spots": 0.22, "sf": 0.11, "noise": 0.06}, spec=0.5, gloss=10, alt="#efd8ff", rough=0.5, rfreq=0.25),
        "cap2": _B2Mat("#c05030", {"spots": 0.32, "sf": 0.3}, spec=0.5, gloss=10, alt="#f4e0c0"),
        "gill": _B2Mat("#a87888", {"stripes": (0, 1.5)}),
        "glow": _B2Mat("#78f0e0", emit=True),
        "eye": _B2Mat("#d8ff70", emit=True),
        "hole": _B2Mat("#20102a"),
        "moss": _B2Mat("#5a8a3a", {"noise": 0.12}, rough=0.8, tatter=1.0),
    }
    s = _B2Scene(M)
    tell = f == 2
    stun = f == 3
    sw = (1.5 if f == 1 else -1.5) if f < 2 else 0
    sl = 6 if stun else 0
    # raíces que se clavan en el piso
    for k in range(6):
        a = k / 6 * 6.283 + 0.3
        s.chain([(0, -14, 0), (_b2m.cos(a) * 12, -6, _b2m.sin(a) * 12), (_b2m.cos(a) * 20, 0, _b2m.sin(a) * 20)], 4, 1.4, "root", 1.6)
    # tronco fibroso, ancho abajo
    s.cap((0, -10, 0), (sw * 0.5, -54 + sl, 0), 14, 10, "stem", 2)
    s.ell((0, -14, 0), (15, 8, 15), "stem", blend=4)
    # cara: cuencas huecas con luz y boca agrietada
    for side in (-1, 1):
        s.ell((-11, -40 + sl, side * 4.5), (4, 3.4, 3), "hole", sub=True, blend=0.8)
        if not stun:
            s.ell((-9.5, -40 + sl, side * 4.5), (1.8, 1.8, 1.8), "eye")
    s.box((-12, -29 + sl, 0), (3, 1, 6), 0.5, "hole", sub=True)
    # musgo y hongos chiquitos en el tronco
    s.ell((6, -24, 10), (6, 8, 4), "moss", blend=1.5)
    for (x, y, z, r) in ((8, -32, 11, 4), (10, -20, -10, 3), (-2, -48, 11, 3)):
        s.cap((x - 1, y + 2, z), (x, y - 2, z * 1.1), 1, 1, "stem", 0.4)
        s.ell((x, y - 2.5, z * 1.15), (r, r * 0.55, r), "cap2")
    for (x, y, z) in ((4, -14, 14), (-6, -20, 12), (8, -44, -10), (-4, -12, -14)):
        s.ell((x, y, z), (1.6, 1.6, 1.6), "glow")
    # brazos de raíz con dedos (arriba en el golpe)
    for side in (-1, 1):
        z = side * 13
        sh = (0, -44 + sl, side * 9)
        if tell:
            el, wr = (-14, -50, z * 1.6), (-26, -58, z * 1.9)
        else:
            el, wr = (-6, -30 + sl, z * 1.6), (-12, -14 + sl + sw * side, z * 1.7)
        s.chain([sh, el, wr], 4.2, 2.8, "root", 1.4)
        for k in range(4):
            a = (k - 1.5) * 0.45
            d = (-_b2m.cos(a) * 8, (-1 if tell else 1) * 7, _b2m.sin(a) * 8 * side)
            s.chain([wr, (wr[0] + d[0] * 0.6, wr[1] + d[1] * 0.5, wr[2] + d[2] * 0.6), (wr[0] + d[0], wr[1] + d[1] * 1.2, wr[2] + d[2])], 1.6, 0.5, "root", 0.5)
        # hongo creciendo en el hombro
        s.cap((sh[0] + 3, sh[1] - 2, sh[2] * 1.4), (sh[0] + 4, sh[1] - 8, sh[2] * 1.6), 1.5, 1.4, "stem", 0.6)
        s.ell((sh[0] + 4, sh[1] - 9, sh[2] * 1.6), (6, 3.2, 6), "cap2")
    # sombrero enorme con láminas abajo y bolitas que brillan en la orilla
    cy = -60 + sl
    puff = 2 if tell else 0
    s.ell((sw, cy - 8, 0), (34 + puff, 15 + puff, 34 + puff), "cap")
    s.ell((sw, cy - 1, 0), (31, 6, 31), "gill", blend=1)
    s.ell((sw, cy + 4, 0), (40, 6, 40), "gill", sub=True)
    for k in range(10):
        a = k / 10 * 6.283
        s.ell((sw + _b2m.cos(a) * 32, cy - 3, _b2m.sin(a) * 32), (1.7, 1.7, 1.7), "glow")
    rnd = _b2rand.Random(41 + f)
    for k in range(11):
        x, y = rnd.uniform(-33, 33), rnd.uniform(-120, -40) if tell else rnd.uniform(-110, -10)
        s.dot(x, y, _b2rgb("#e8ff9a") if k % 2 else _b2rgb("#b890ff"))
    if stun:
        for k in range(5):
            a = k / 5 * 6.28
            s.dot(_b2m.cos(a) * 12, -100 + _b2m.sin(a) * 3, _b2rgb("#fff0a0"))
    return s.shoot(-0.6, 0.35, 0.72)


# ═══════════════════ Dragón de Cristal (cristal) ═══════════════════
def _b2_dragon(f):
    M = {
        "scale": _B2Mat("#7060d8", {"cracks": 3.4, "cw": 0.32, "cd": 0.3, "cv": 0.16}, spec=0.7, gloss=12, amb=0.06),
        "belly": _B2Mat("#a898e8", {"bands": (1, 3.2)}, spec=0.4),
        "dark": _B2Mat("#3a2e78", {"noise": 0.06}, spec=0.5),
        "mem": _B2Mat("#8a74e0", {"veins": 0.14, "vw": 0.045, "noise": 0.05}, alt="#d0c4ff", spec=0.5, gloss=8, amb=0.22),
        "xtal": _B2Mat("#b8a6ff", spec=1.4, gloss=5, facet=1.2),
        "xtal2": _B2Mat("#78e0ff", spec=1.4, gloss=5, facet=1.2),
        "eye": _B2Mat("#ff58e8", emit=True),
        "breath": _B2Mat("#e8f0ff", emit=True),
    }
    s = _B2Scene(M)
    bob = (1.2 if f == 1 else 0) if f < 2 else 0
    tell = f == 2
    stun = f == 3
    sl = 6 if stun else 0
    # cuerpo y pecho
    s.ell((6, -30 + sl, 0), (21, 13, 13), "scale")
    s.ell((-6, -26 + sl, 0), (12, 12, 10), "belly", blend=3)
    # cola larga que termina en un racimo de cristal
    pts = [(24, -30 + sl, 0), (36, -24, -4), (46, -14, -8), (56, -10, -6), (64, -12, 0)]
    s.chain(pts, 8, 2.6, "scale", 2)
    for k, (x, y, z) in enumerate(pts[1:]):
        s.spike((x, y - 4, z), (x + 2, y - 10 + k, z), 1.8 - k * 0.2, "xtal")
    for a in (-0.6, 0, 0.7):
        s.spike((64, -12, 0), (72 + _b2m.cos(a) * 3, -18 + _b2m.sin(a) * 8, a * 4), 2.2, "xtal2")
    # patas gruesas con garras
    for side in (-1, 1):
        for i, x in enumerate((-6, 18)):
            ph = (bob * 3 if (i + (side > 0)) % 2 else -bob * 3)
            z = side * 10
            knee = (x + 4 + ph, -16 + sl * 0.5, z * 1.2)
            s.chain([(x, -28 + sl, z * 0.8), knee, (x - 2 + ph, -3, z * 1.25)], 5.5, 3.6, "scale", 1.6)
            for k in range(3):
                s.spike((x - 2 + ph, -2, z * 1.25 + (k - 1) * 2), (x - 7 + ph, -0.5, z * 1.25 + (k - 1) * 3), 1.1, "xtal")
    # cresta de cristales por el lomo
    for k in range(6):
        x = -6 + k * 6
        h = 12 - abs(k - 2) * 2
        s.spike((x, -40 + sl, 0), (x + 2, -40 - h + sl, (k % 2) * 3 - 1.5), 3, "xtal" if k % 2 else "xtal2")
    # alas: huesos y membrana festoneada
    for side in (-1, 1):
        z0 = side * 9
        op = 1.0 if tell else 0.75
        root = (8, -40 + sl, z0)
        elbow = (16, -66 - 6 * op + sl, z0 + side * 12 * op)
        tips = [(4, -92 - 6 * op + sl, z0 + side * 20 * op), (26, -88 + sl, z0 + side * 24 * op), (42, -70 + sl, z0 + side * 24 * op), (48, -50 + sl, z0 + side * 18 * op)]
        s.chain([root, elbow], 3, 2.4, "dark", 1)
        for t in tips:
            s.cap(elbow, t, 1.6, 0.6, "dark", 0.5)
        # membrana: paneles entre dedo y dedo, festoneados en la orilla
        chainpts = tips + [root]
        for i in range(len(chainpts) - 1):
            p0, p1 = chainpts[i], chainpts[i + 1]
            s.tri(elbow, p0, p1, 0.7, "mem", 0.4)
            m = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2)
            dd = _b2m.dist(p0, p1)
            # mordida curva hacia el codo
            toward = (elbow[0] - m[0], elbow[1] - m[1], elbow[2] - m[2])
            tl = _b2m.sqrt(sum(v * v for v in toward)) or 1
            cut = (m[0] - toward[0] / tl * dd * 0.25, m[1] - toward[1] / tl * dd * 0.25, m[2] - toward[2] / tl * dd * 0.25)
            if i < len(chainpts) - 2:
                s.ell(cut, (dd * 0.42, dd * 0.42, dd * 0.42), "mem", sub=True)
        s.spike(tips[0], (tips[0][0] - 3, tips[0][1] - 8, tips[0][2]), 1.6, "xtal")
    # cuello y cabeza
    hx, hy = (-30, -60 + bob) if not stun else (-26, -30)
    s.chain([(-8, -36 + sl, 0), (-20, -48 + sl * 0.5, 0), (hx + 6, hy + 4, 0)], 7, 5, "scale", 2)
    s.ell((hx, hy, 0), (8, 6.5, 7), "scale", blend=1.5)
    s.cap((hx - 4, hy + 1, 0), (hx - 15, hy + 3, 0), 4.6, 3, "scale", 1.5)  # hocico
    s.cap((hx - 2, hy + 5 + (4 if tell else 0), 0), (hx - 13, hy + 7 + (6 if tell else 1), 0), 3, 2, "belly", 0.8)  # quijada
    for side in (-1, 1):
        s.chain([(hx + 2, hy - 4, side * 4), (hx + 9, hy - 12, side * 6), (hx + 18, hy - 15, side * 7)], 2.4, 0.4, "xtal", 0.6)
        if stun:
            s.box((hx - 5, hy - 2, side * 5.5), (2, 0.4, 0.6), 0.2, "dark")
        else:
            s.ell((hx - 5, hy - 2, side * 5.5), (1.8, 1.4, 1.4), "eye")
    if tell:
        s.ell((hx - 20, hy + 6, 0), (5, 5, 5), "breath")
        for k in range(8):
            a = k / 8 * 6.283
            s.dot((hx - 20) + _b2m.cos(a) * 9, hy + 6 + _b2m.sin(a) * 9, _b2rgb("#c8f0ff"))
    rnd = _b2rand.Random(51 + f)
    for k in range(5):
        x, y = rnd.uniform(-40, 46), rnd.uniform(-110, -8)
        s.dot(x, y, _b2rgb("#e8e0ff") if k % 2 else _b2rgb("#a0e8ff"))
    if stun:
        for k in range(5):
            a = k / 5 * 6.28
            s.dot(hx + _b2m.cos(a) * 10, hy - 18 + _b2m.sin(a) * 3, _b2rgb("#fff0a0"))
    return s.shoot(-0.65, 0.35, 0.68)


# ═══════════════════ Ojo del Abismo (abismo) ═══════════════════
def _b2_eye(f):
    M = {
        "flesh": _B2Mat("#5a2a78", {"veins": 0.16, "vw": 0.06, "noise": 0.08}, spec=0.6, gloss=12, alt="#a03a6a", rough=0.8, rfreq=0.3),
        "lid": _B2Mat("#3e1c58", {"bands": (1, 2.4)}, spec=0.5, rough=0.4),
        "white": _B2Mat("#ecdcd0", {"veins": 0.3, "vw": 0.025}, spec=1.0, gloss=16, alt="#d05060"),
        "iris": _B2Mat("#f0a020", emit=True),
        "irisr": _B2Mat("#ff3040", emit=True),
        "pupil": _B2Mat("#100810"),
        "tent": _B2Mat("#4a2266", {"bands": (1, 3), "noise": 0.06}, spec=0.5, gloss=10),
        "sucker": _B2Mat("#c070b0", spec=0.6),
        "bone": _B2Mat("#d8c8b4", {"noise": 0.08}, spec=0.4),
        "small": _B2Mat("#ff6a3a", emit=True),
        "breath": _B2Mat("#ffffff", emit=True),
    }
    s = _B2Scene(M)
    tell = f == 2
    stun = f == 3
    fy = -58 + ((1.5 if f == 1 else 0) if f < 2 else 0) + (8 if stun else 0)
    # cuerpo de carne con venas
    s.ell((4, fy, 0), (22, 21, 22), "flesh")
    # ojo gigante que sale del frente (mira hacia quien juega, un poco a la izquierda)
    op = 0.25 if stun else 1.15 if tell else 1.0
    dx, dz = -0.72, 0.69
    cx, cz = 4 + dx * 13, dz * 13

    def at(r, up=0.0):
        return (cx + dx * r, fy + up, cz + dz * r)

    s.ell(at(0), (13, 14, 13), "white", blend=0.5)
    if not stun:
        s.ell(at(9.5), (6 * op, 6.8 * op, 6 * op), "irisr" if tell else "iris")
        s.ell(at(14.6), (1.9, 5 * op, 1.9), "pupil")
        s.ell(at(14.4, -3.5), (0.9, 0.9, 0.9), "breath")
    yaw = _b2m.atan2(dz, -dx)
    s.ell(at(1, -13 * op - 3), (14, 7, 15), "lid", blend=1.2, rot=(yaw, 0, 0))
    s.ell(at(1, 13 * op + 3), (14, 6, 15), "lid", blend=1.2, rot=(yaw, 0, 0))
    # corona de púas de hueso
    for k in range(9):
        a = -2.8 + k * 0.32
        bx, by = 6 + _b2m.cos(a) * 20, fy + _b2m.sin(a) * 20
        s.spike((bx, by, (k - 4) * 1.5), (bx + _b2m.cos(a) * 11, by + _b2m.sin(a) * 11, (k - 4) * 3), 2.4, "bone")
    # ojos chiquitos en tallos
    for k, (x, y, z) in enumerate(((10, fy - 26, 14), (20, fy - 18, -14), (-2, fy - 24, -12))):
        s.chain([(x - 4, y + 10, z * 0.6), (x - 2, y + 4, z * 0.9), (x, y, z)], 2, 1.4, "tent", 0.6)
        s.ell((x, y - 1, z), (3, 3, 3), "white")
        s.ell((x - 2.4, y - 1, z), (1, 1.5, 1.5), "small")
    # tentáculos que cuelgan y se mecen, con ventosas
    for k in range(7):
        a = k / 7 * 6.283
        x0, z0 = 6 + _b2m.cos(a) * 12, _b2m.sin(a) * 12
        pts = []
        for j in range(6):
            t = j / 5
            wave = _b2m.sin(t * 3.5 + k * 1.3 + f * 1.4) * 4 * t
            pts.append((x0 + _b2m.cos(a) * 6 * t + wave, fy + 14 + t * (36 + (k % 3) * 6), z0 * (1 + t * 0.6) + wave * 0.5))
        s.chain(pts, 3.6, 1.0, "tent", 1)
        for j in (1, 2, 3):
            p0 = pts[j]
            s.ell((p0[0] - 2.2, p0[1], p0[2]), (0.9, 0.9, 0.9), "sucker")
    rnd = _b2rand.Random(61 + f)
    for k in range(7):
        x, y = rnd.uniform(-36, 36), rnd.uniform(-110, -10)
        s.dot(x, y, _b2rgb("#b050ff") if k % 2 else _b2rgb("#ff5070"))
    return s.shoot(-0.55, 0.25, 0.8)


# ═══════════════════ Caballero Caído (ruinas) ═══════════════════
_B2BOSSES = [
    ("boss_escorpion", _b2_scorpion),
    ("boss_mantis", _b2_mantis),
    ("boss_sapo", _b2_toad),
    ("boss_micelio", _b2_myco),
    ("boss_dragon", _b2_dragon),
    ("boss_ojo", _b2_eye),
]
_B2ONLY = globals().get("_B2ONLY")
for _b2name, _b2fn in _B2BOSSES:
    if _B2ONLY and _b2name not in _B2ONLY:
        continue
    _b2save(_b2name, [_b2fn(_f) for _f in range(4)])
print("jefes nuevos listos")
