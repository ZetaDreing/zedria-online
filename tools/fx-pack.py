# Efectos del «Free Pixel Effects Pack» (CC0, de CodeManu / Davit Masia, hecho con
# Pixel FX Designer) adaptados al club: cada efecto se recolorea con una rampa de
# 5 colores de la paleta del juego (nada de neón), el borde suave se vuelve duro
# (pixel art), se recorta al tamaño que de verdad usa y se guarda como tira
# horizontal en src/hotel/art/fxp_<nombre>.png. También escribe
# src/game/fx-pack.ts con el tamaño de cada cuadro.
#
#   python3 tools/fx-pack.py
import json, os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "fx-pack-src")
ART = os.path.join(ROOT, "src", "hotel", "art")
TS = os.path.join(ROOT, "src", "game", "fx-pack.ts")

RAMPS = {
    # de lo más oscuro a lo más claro
    "cream": ["#5a3a22", "#a07a4a", "#d8b878", "#f2e0b0", "#fff6dc"],
    "gold": ["#5a2a12", "#a8581e", "#e0922a", "#f6c84a", "#fff2c8"],
    "fire": ["#4a1a10", "#9a3418", "#d8662a", "#f2a43a", "#fbe0a0"],
    "stone": ["#2e241c", "#5a4a3a", "#8a7a68", "#b4a48e", "#e0d4bc"],
    "green": ["#1e3a14", "#3f6a22", "#6a9a2a", "#a8c84a", "#e8f0b8"],
    "red": ["#4a1418", "#8e2a1e", "#c8402c", "#f07a62", "#ffd8c8"],
    "ice": ["#1e3048", "#3a6898", "#7aa8d0", "#bcdcec", "#f0f8fc"],
    "purple": ["#1e1428", "#46285e", "#7448a0", "#a888cc", "#e4d8f2"],
    "teal": ["#14302e", "#2a5e58", "#4a948a", "#8ac8bc", "#e0f4ec"],
}

# nombre → (archivo, rampa, cuántos cuadros como máximo, umbral de transparencia)
FX = {
    "hit": ("10_weaponhit", "cream", 12, 0.35, (0.0, 1.0)),
    "crit": ("16_sunburn", "gold", 16, 0.3),
    "lvl": ("7_firespin", "gold", 16, 0.3),
    "heal": ("20_magicbubbles", "green", 16, 0.3),
    "sta": ("20_magicbubbles", "gold", 16, 0.3),
    "potion": ("20_magicbubbles", "red", 16, 0.3),
    "rock": ("12_nebula", "stone", 12, 0.35, (0.35, 1.6)),
    "chest": ("13_vortex", "gold", 14, 0.3),
    "fire": ("6_flamelash", "fire", 14, 0.3),
    "ice": ("19_freezing", "ice", 16, 0.3),
    "dark": ("18_midnight", "purple", 14, 0.3),
    "holy": ("8_protectioncircle", "gold", 14, 0.3),
    "nature": ("17_felspell", "green", 16, 0.3),
    "arcane": ("1_magicspell", "purple", 16, 0.3),
    "warp": ("13_vortex", "teal", 14, 0.3),
}


def hexrgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def frames_of(name):
    im = Image.open(os.path.join(SRC, f"{name}_spritesheet.png")).convert("RGBA")
    n = im.width // 100
    out = []
    for k in range(n * n):
        x, y = (k % n) * 100, (k // n) * 100
        f = im.crop((x, y, x + 100, y + 100))
        out.append(f)
    while out and not out[-1].getbbox():
        out.pop()
    return out


def lum_range(frames, th):
    """Lo más oscuro y lo más claro del efecto (para usar toda la rampa)"""
    ls = []
    for f in frames:
        for r, g, b, a in (f.get_flattened_data() if hasattr(f, 'get_flattened_data') else f.getdata()):
            if a >= th * 255:
                ls.append((0.3 * r + 0.55 * g + 0.15 * b) / 255)
    ls.sort()
    if not ls:
        return 0.0, 1.0
    lo, hi = ls[int(len(ls) * 0.04)], ls[int(len(ls) * 0.97) - 1]
    return lo, max(hi, lo + 0.05)


def recolor(f, ramp, th, rng=(0.0, 1.0)):
    cols = [hexrgb(c) for c in RAMPS[ramp]]
    lo, hi = rng
    px = f.load()
    o = Image.new("RGBA", f.size, (0, 0, 0, 0))
    po = o.load()
    for y in range(f.height):
        for x in range(f.width):
            r, g, b, a = px[x, y]
            if a < th * 255:
                continue
            lum = max(0.0, min(1.0, ((0.3 * r + 0.55 * g + 0.15 * b) / 255 - lo) / (hi - lo)))
            # los más claros casi nunca llegan al color más claro (que no deslumbre)
            k = min(len(cols) - 1, int(lum * len(cols) * 0.98))
            po[x, y] = cols[k] + (255,)
    return o


def build():
    sizes = {}
    for name, (src, ramp, maxf, th, *fixed) in FX.items():
        fr = frames_of(src)
        step = max(1, -(-len(fr) // maxf))
        fr = fr[::step]
        rng = fixed[0] if fixed else lum_range(fr, th)
        fr = [recolor(f, ramp, th, rng) for f in fr]
        # recorte centrado (el efecto sigue en el centro del cuadro)
        dx = dy = 0
        for f in fr:
            bb = f.getbbox()
            if not bb:
                continue
            dx = max(dx, 50 - bb[0], bb[2] - 50)
            dy = max(dy, 50 - bb[1], bb[3] - 50)
        dx, dy = max(2, dx), max(2, dy)
        w, h = dx * 2, dy * 2
        strip = Image.new("RGBA", (w * len(fr), h), (0, 0, 0, 0))
        for i, f in enumerate(fr):
            strip.alpha_composite(f.crop((50 - dx, 50 - dy, 50 + dx, 50 + dy)), (i * w, 0))
        strip.save(os.path.join(ART, f"fxp_{name}.png"))
        sizes[name] = [w, h, len(fr)]
    with open(TS, "w", encoding="utf-8") as fh:
        fh.write("// Hecho por tools/fx-pack.py (no editar a mano): tamaño de cuadro y cuántos cuadros\n")
        fh.write("// de cada efecto del Free Pixel Effects Pack (CC0) ya recoloreado para el club.\n")
        fh.write(f"export const FX_PACK: Record<string, [number, number, number]> = {json.dumps(sizes)};\n")
    return sizes


if __name__ == "__main__":
    for k, v in build().items():
        print(k, v)
