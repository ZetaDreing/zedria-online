"""px-fix: convierte una imagen «tipo pixel art» (hecha con IA, una captura,
un reescalado borroso) en pixel art de verdad, con el acabado del club.

    python tools/px-fix.py entrada.png salida.png [opciones]

Pasos:
  1. Detecta la cuadrícula de «pixeles falsos» (cada bloque que el ojo lee
     como un pixel) y reconstruye a la resolución nativa: la estructura sale
     de colores cuantizados por celda y el color, de los pixeles originales.
     Es pixel-art-fixer de Retro Diffusion (MIT, tools/pixelfixer/LICENSE).
  2. Quita el fondo liso (lo que toca los bordes y es del mismo color).
  3. Acabado del club (tools/pxkit.py): alfa duro y sombra estándar, une
     colores casi iguales, limpia ruido; opcional: paleta maestra y contorno.
  4. Opcional: lo ajusta a un tamaño (sin pixeles falsos).

Opciones:
  --colors N     colores para decidir la forma de cada celda (16; 0 = automático)
  --pal          pegar a la paleta maestra (tools/palette.hex)
  --outline      contorno oscuro de 1 px por fuera (teñido)
  --fit WxH      que quepa en WxH (baja con el color que domina cada celda)
  --keep-bg      no quitar el fondo
  --step S       forzar el tamaño del pixel falso (si la detección falla)
  --preview      guarda además salida.preview.png (antes/después ampliado)
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pxkit  # noqa: E402
from pixelfixer.api import process  # noqa: E402


def drop_bg(a, de=14.0):
    """Fondo = lo conectado al borde con el color que más se repite en el borde"""
    H, W = a.shape[:2]
    if (a[..., 3] < 255).mean() > 0.05:
        return a  # ya trae transparencia
    edge = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])[:, :3]
    keys, cnt = np.unique(edge.astype(np.int64) @ [65536, 256, 1], return_counts=True)
    k = keys[cnt.argmax()]
    bg = np.array([(k >> 16) & 255, (k >> 8) & 255, k & 255])
    close = np.linalg.norm(pxkit._pk_lab(a[..., :3]) - pxkit._pk_lab(bg), axis=-1) < de
    seen = np.zeros((H, W), bool)
    st = [(y, x) for y in range(H) for x in (0, W - 1)] + [(y, x) for x in range(W) for y in (0, H - 1)]
    while st:
        y, x = st.pop()
        if 0 <= y < H and 0 <= x < W and not seen[y, x] and close[y, x]:
            seen[y, x] = True
            st += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    a = a.copy()
    a[seen] = 0
    return a


def main(argv):
    if len(argv) < 2 or "-h" in argv:
        print(__doc__)
        return 1
    src, dst = argv[0], argv[1]
    opt = argv[2:]

    def val(name, d=None):
        return opt[opt.index(name) + 1] if name in opt else d

    rgba = np.array(Image.open(src).convert("RGBA"))
    step = val("--step")
    r = process(rgba, k_colors=int(val("--colors", 16)), force_step=float(step) if step else None, return_png=False)
    low = r["array"]
    print(f"cuadrícula {r['step_x']}×{r['step_y']} px → {r['cols']}×{r['rows']} ({r['confidence']})")
    if "--keep-bg" not in opt:
        low = drop_bg(low)
    img = Image.fromarray(low, "RGBA")
    fit = val("--fit")
    if fit:
        w, h = map(int, fit.lower().split("x"))
        k = min(w / img.width, h / img.height, 1.0)
        if k < 1:
            img = pxkit.rescale(img, max(1, round(img.width * k)), max(1, round(img.height * k)))
    pal = pxkit.load_palette() if "--pal" in opt else None
    img = pxkit.finish(img, merge=6.0, pal=pal, ink=(20, 14, 26) if "--outline" in opt else None)
    bb = img.getbbox()
    if bb:
        img = img.crop(bb)
    img.save(dst)
    print("listo:", dst, img.size, pxkit.lint(img))
    if "--preview" in opt:
        a = Image.open(src).convert("RGBA")
        z = max(1, (a.height // max(1, img.height)))
        big = img.resize((img.width * z, img.height * z), Image.NEAREST)
        sheet = Image.new("RGBA", (a.width + big.width + 24, max(a.height, big.height) + 16), (58, 62, 74, 255))
        sheet.alpha_composite(a, (8, 8))
        sheet.alpha_composite(big, (a.width + 16, 8))
        sheet.save(os.path.splitext(dst)[0] + ".preview.png")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
