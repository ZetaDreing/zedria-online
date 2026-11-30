"""Peinados dibujados a mano (pixel por pixel) en coordenadas finales del png:
la cara mira a la DERECHA en la fila 0; la fila 1 es de espaldas.
Cabeza: contorno x 10–22, y 5–15 · ojos x 14–15 y 19–20 (y 10–11) · oreja x 13.

Máscara a mano:  # pelo · x línea de mechón oscura · s sombra · h brillo · m medio
                 o contorno forzado · r listón/liga (segundo color, hoja _2)
El sombreado se completa solo: contorno alrededor, sombra en la orilla de abajo
y a la derecha, y un poco más oscuro hacia las puntas."""
from PIL import Image

O_, D_, S_, M_, B_, H_ = 106, 138, 180, 205, 226, 255
CW = CH = 32
FRAMES = ["stand", "walk1", "walk2", "sit"]


def parse(rows, y0=0):
    m = {}
    for j, line in enumerate(rows):
        for x, ch in enumerate(line):
            if ch not in ". ":
                m[(x, y0 + j)] = ch
    return m


def shade(mask, second=False):
    """{(x,y): gris} de la hoja base (second=False) o del listón (True)"""
    want = (lambda c: c == "r") if second else (lambda c: c != "r")
    cells = {k for k, c in mask.items() if want(c)}
    every = set(mask)
    out = {}
    for (x, y) in cells:
        c = mask[(x, y)]
        edge = any((x + dx, y + dy) not in every for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        if c == "o" or (edge and c not in "xhsm"):
            g = O_
        elif c == "x":
            g = D_
        elif c == "s":
            g = S_
        elif c == "h":
            g = H_
        elif c == "m":
            g = M_
        else:
            g = B_
            below = (x, y + 1) not in every or mask.get((x, y + 1)) == "o"
            right = (x + 1, y) not in every
            if (x, y + 2) not in every and (x, y + 1) in every:
                g = S_  # justo arriba de la orilla de abajo
            elif y >= 18:
                g = M_  # las puntas largas, un poco más oscuras
        if second and c == "r":
            # el listón con su propio sombreado
            up = (x, y - 1) in cells
            g = O_ if edge else (H_ if not up else (S_ if (x, y + 1) not in cells else B_))
        out[(x, y)] = g
    return out


def sheet(maps, second=False, sway_from=99, patches=None, layer=None):
    """maps = {0: máscara de frente, 1: de espaldas} → png 128×64 (4 cuadros × 2 filas)
    patches = {fila: {(x, y): 2 o 3}}: manchas de otro color con el mismo sombreado
    del pelo (layer = 1 base sin manchas, 2 o 3 solo esas manchas)"""
    img = Image.new("RGBA", (CW * 4, CH * 2), (0, 0, 0, 0))
    for row in (0, 1):
        px = shade(maps[row], second)
        if patches is not None:
            pr = patches.get(row, {})
            want = layer or 1
            px = {k: g for k, g in px.items() if pr.get(k, 1) == want}
        for c, fr in enumerate(FRAMES):
            dy = 3 if fr == "sit" else 0
            sw = {"walk1": 1, "walk2": -1}.get(fr, 0) * (1 if row == 0 else 0)
            for (x, y), g in px.items():
                xx = x + (sw if y >= sway_from else 0)
                yy = y + dy
                if fr == "sit" and y >= 22:
                    continue  # sentado, lo muy largo descansa (no atraviesa el suelo)
                if 0 <= xx < CW and 0 <= yy < CH:
                    img.putpixel((c * CW + xx, row * CH + yy), (g, g, g, 255))
    return img
