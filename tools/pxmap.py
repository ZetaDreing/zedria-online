# Motor de pixel art "a mano": cada monstruo es un mapa de letras.
#   .  transparente
#   #  línea interna (casi negra)
#   letras minúsculas  -> material con sombreado automático (luz arriba-izq.)
#   letras MAYÚSCULAS  -> el mismo material pero forzado a un tono:
#                         se definen en la paleta como ("a", tono)
#   dígitos / otros    -> color fijo (ojos, dientes, brillos)
# Contorno exterior negro de 1 px. Rampas con cambio de matiz (sombras hacia
# morado/azul, luces hacia amarillo) como en el pixel art de los RPG de 16 bits.
import colorsys as _cs
from PIL import Image

PX_LINE = (18, 10, 24, 255)
PX_INNER = (30, 18, 38, 255)


def px_ramp(col):
    r, g, b = [v / 255 for v in hexc(col)[:3]]
    h, s, v = _cs.rgb_to_hsv(r, g, b)
    # Cuerpos apagados (los colores vivos se reservan para ojos y detalles)
    s *= 0.8
    if s > 0.18:
        v = min(v, 0.84)

    def tone(k):
        # k = -2..2
        hh = h
        if k < 0:
            tgt = 0.72  # morado
            d = ((tgt - hh + 0.5) % 1) - 0.5
            hh = (hh + d * 0.09 * -k) % 1
            ss = min(1, s * (1 + 0.12 * -k) + 0.04 * -k)
            vv = v * (1 - 0.27 * -k)
        elif k > 0:
            tgt = 0.14  # amarillo
            d = ((tgt - hh + 0.5) % 1) - 0.5
            hh = (hh + d * 0.08 * k) % 1
            ss = s * (1 - 0.16 * k)
            vv = min(1, v + (1 - v) * 0.3 * k + 0.05 * k)
        else:
            ss, vv = s, v
        rr, gg, bb = _cs.hsv_to_rgb(hh, max(0, ss), max(0, min(1, vv)))
        return (int(rr * 255), int(gg * 255), int(bb * 255), 255)

    return {k: tone(k) for k in (-2, -1, 0, 1, 2)}


def _blur_mask(m, W, H, r=2):
    # caja separable, dos pasadas ~ gauss
    def box(src):
        tmp = [[0.0] * W for _ in range(H)]
        for y in range(H):
            for x in range(W):
                s = n = 0
                for k in range(-r, r + 1):
                    X = x + k
                    s += src[y][X] if 0 <= X < W else 0
                    n += 1
                tmp[y][x] = s / n
        out = [[0.0] * W for _ in range(H)]
        for y in range(H):
            for x in range(W):
                s = n = 0
                for k in range(-r, r + 1):
                    Y = y + k
                    s += tmp[Y][x] if 0 <= Y < H else 0
                    n += 1
                out[y][x] = s / n
        return out

    return box(box(m))


def px_render(rows, pal, bias=None):
    """rows: lista de strings. pal: dict char -> spec.
    spec: "#hex" (material sombreado), ("=", "#hex") color fijo,
          ("a", k) mismo material que 'a' con tono k fijo."""
    H = len(rows)
    W = max(len(r) for r in rows)
    rows = [r.ljust(W, ".") for r in rows]
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    p = img.load()
    bias = bias or {}
    ramps = {}
    for ch, sp in pal.items():
        if isinstance(sp, str):
            ramps[ch] = px_ramp(sp)
    # Material de cada píxel (las mayúsculas cuentan como su material)
    mat = [[None] * W for _ in range(H)]
    for y in range(H):
        for x in range(W):
            ch = rows[y][x]
            sp = pal.get(ch)
            if isinstance(sp, str):
                mat[y][x] = ch
            elif isinstance(sp, tuple) and sp[0] != "=":
                mat[y][x] = sp[0]
    solid = [[1.0 if rows[y][x] != "." else 0.0 for x in range(W)] for y in range(H)]
    for ch in ramps:
        m = [[1.0 if mat[y][x] == ch else 0.0 for x in range(W)] for y in range(H)]
        if not any(any(r) for r in m):
            continue
        ys = [y for y in range(H) if any(m[y])]
        y0, y1 = ys[0], ys[-1]
        bl = _blur_mask(m, W, H, 2)
        b0 = bias.get(ch, 0.0)
        for y in range(H):
            for x in range(W):
                if not m[y][x]:
                    continue
                gx = (bl[y][min(W - 1, x + 1)] - bl[y][max(0, x - 1)]) / 2
                gy = (bl[min(H - 1, y + 1)][x] - bl[max(0, y - 1)][x]) / 2
                # Sombreado "cel" como en el pixel art a mano: casi todo es el
                # color base; sombra en el lado de abajo/derecha y bajo lo que
                # tiene encima; un filo de luz arriba-izquierda. Nada de degradados.
                lit = (gx * 0.75 + gy * 0.95) * 4.2 + b0
                v = (y - y0) / max(1, y1 - y0)

                def out(X, Y):
                    return not (0 <= X < W and 0 <= Y < H) or mat[Y][X] != ch

                def other(X, Y):
                    # otra pieza (no vacío) justo encima: hace sombra
                    return 0 <= X < W and 0 <= Y < H and rows[Y][X] not in ".#" and mat[Y][X] != ch

                k = 0
                edge_br = out(x, y + 1) or out(x + 1, y) or out(x + 1, y + 1)
                if edge_br and lit < 0.35:
                    k = -1
                elif lit < -0.22 or (v > 0.7 and lit < 0.22):
                    k = -1
                elif other(x, y - 1) or (other(x, y - 2) and other(x - 1, y - 1)):
                    k = -1
                elif lit > 0.42 and v < 0.6 and (out(x, y - 1) or out(x - 1, y) or out(x - 1, y - 1)):
                    k = 1
                if lit < -0.95 and edge_br:
                    k = -2
                p[x, y] = ramps[ch][k]
    for y in range(H):
        for x in range(W):
            ch = rows[y][x]
            sp = pal.get(ch)
            if ch == "#":
                p[x, y] = PX_INNER
            elif isinstance(sp, tuple):
                if sp[0] == "=":
                    p[x, y] = hexc(sp[1])
                else:
                    p[x, y] = ramps[sp[0]][sp[1]]
            elif ch != "." and sp is None and ch not in ramps:
                raise ValueError(f"carácter sin paleta: {ch!r}")
    # contorno exterior
    out = Image.new("RGBA", (W + 2, H + 2), (0, 0, 0, 0))
    out.alpha_composite(img, (1, 1))
    a = out.getchannel("A").load()
    o = out.load()
    pts = []
    for y in range(H + 2):
        for x in range(W + 2):
            if a[x, y]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                X, Y = x + dx, y + dy
                if 0 <= X < W + 2 and 0 <= Y < H + 2 and a[X, Y] > 40:
                    pts.append((x, y))
                    break
    for x, y in pts:
        o[x, y] = PX_LINE
    return out


def px_bob(rows, pivot):
    """Cuadro 2: lo que está arriba de 'pivot' baja 1 px (respira)."""
    W = max(len(r) for r in rows)
    rr = [r.ljust(W, ".") for r in rows]
    top = ["." * W] + rr[:pivot]
    return top + rr[pivot + 1 :]


def px_mon(name, rows, pal, rows2=None, pivot=None, bias=None):
    if rows2 is None:
        rows2 = px_bob(rows, pivot if pivot is not None else int(len(rows) * 0.62))
    a = px_render(rows, pal, bias)
    b = px_render(rows2, pal, bias)
    save(a, f"mo_{name}_0")
    save(b, f"mo_{name}_1")
    return a.size
