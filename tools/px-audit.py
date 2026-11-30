"""px-audit: revisa el arte del club contra las reglas de ARTE.md.

    python tools/px-audit.py [carpeta] [--sheet hoja.png]

Por grupo (prefijo del nombre) muestra cuántos sprites tienen problemas:
  doble     pixeles de 2×2 (se dibujó a la mitad y se amplió con NEAREST: no
            cuadra con la densidad del resto; usar pxkit.scale2x o dibujar a 1x)
  alfa      más de un nivel de semitransparencia (sombras/bordes a medias;
            pxkit.finish los deja en la sombra estándar)
  ruido     más del 12% de pixeles sueltos (textura de «sal y pimienta»)
  gemelos   colores casi iguales (ΔE < 3.5) que solo ensucian
"""
import collections
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pxkit  # noqa: E402


def main(argv):
    d = argv[0] if argv and not argv[0].startswith("--") else os.path.join(os.path.dirname(__file__), "..", "src", "hotel", "art")
    by = collections.defaultdict(lambda: collections.Counter())
    bad = []
    for f in sorted(os.listdir(d)):
        if not f.endswith(".png"):
            continue
        r = pxkit.lint(Image.open(os.path.join(d, f)))
        if not r.get("n"):
            continue
        g = by[f.split("_")[0]]
        g["total"] += 1
        flags = []
        if r["fat2x"]:
            flags.append("doble")
        if r["alpha_levels"] > 1:
            flags.append("alfa")
        if r["lonely_pct"] > 12:
            flags.append("ruido")
        if r["near_dupes"]:
            flags.append("gemelos")
        for fl in flags:
            g[fl] += 1
        if flags:
            bad.append((f, flags))
    print(f"{'grupo':12} total doble alfa ruido gemelos")
    for k, g in sorted(by.items(), key=lambda t: -sum(v for kk, v in t[1].items() if kk != "total")):
        if sum(v for kk, v in g.items() if kk != "total"):
            print(f"{k:12} {g['total']:5} {g['doble']:5} {g['alfa']:4} {g['ruido']:5} {g['gemelos']:7}")
    print(f"\n{len(bad)} sprites con algo que revisar")
    if "--sheet" in argv:
        out = argv[argv.index("--sheet") + 1]
        ims = [Image.open(os.path.join(d, f)).convert("RGBA") for f, _ in bad[:120]]
        cw = max([i.width for i in ims] + [1])
        ch = max([i.height for i in ims] + [1])
        S = Image.new("RGBA", (cw * 12, ch * ((len(ims) + 11) // 12)), (58, 62, 74, 255))
        for k, im in enumerate(ims):
            S.alpha_composite(im, ((k % 12) * cw, (k // 12) * ch))
        S.save(out)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
