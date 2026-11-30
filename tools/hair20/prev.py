import sys, importlib.util
from PIL import Image, ImageDraw
A = "/home/claude/full/src/hotel/art/"
def tint(im, c):
    im = im.convert("RGBA").copy(); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a: px[x, y] = (r * c[0] // 255, g * c[1] // 255, b * c[2] // 255, a)
    return im
H = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
SK = H("#f0c8a0")
base = Image.new("RGBA", (128, 64))
for n, t in (("body.png", SK), ("top_tee.png", H("#3a7bd5")), ("head.png", SK)):
    base.alpha_composite(tint(Image.open(A + n), t))
for n in ("face.png", "eyes.png"):
    base.alpha_composite(Image.open(A + n).convert("RGBA"))
def render(items, out, S=9):
    """items = [(nombre, img base, img _2 o None, color)]"""
    cw = 3
    rows = (len(items) + cw - 1) // cw
    W = 4 * 32 * S // 2 * cw
    cellw = 4 * 32 * S // 2
    big = Image.new("RGBA", (cellw * cw, rows * (32 * S + 18)), (196, 180, 150, 255))
    d = ImageDraw.Draw(big)
    for i, (n, im, im2, col) in enumerate(items):
        sh = base.copy()
        sh.alpha_composite(tint(im, H(col)))
        if im2 is not None:
            sh.alpha_composite(tint(im2, H("#d64545" if col != "#d64545" else "#f0f0f0")))
        # de frente parado, de espaldas parado, caminando, sentado (a la mitad de tamaño los dos últimos no: todos iguales)
        cells = [sh.crop((0, 0, 32, 32)), sh.crop((0, 32, 32, 64))]
        strip = Image.new("RGBA", (64, 32), (196, 180, 150, 255))
        strip.alpha_composite(cells[0], (0, 0)); strip.alpha_composite(cells[1], (32, 0))
        x = (i % cw) * cellw; y = (i // cw) * (32 * S + 18)
        big.alpha_composite(strip.resize((64 * S, 32 * S), Image.NEAREST), (x, y))
        d.text((x + 6, y + 32 * S + 2), n, fill=(30, 20, 10, 255))
    big.save(out)
