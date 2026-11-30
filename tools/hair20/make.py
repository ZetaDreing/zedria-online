"""Genera los peinados dibujados a mano en la carpeta de arte del juego.
Uso: python tools/hair20/make.py [carpeta_de_salida]   (por defecto src/hotel/art)"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from hairpx import parse, sheet

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "..", "src", "hotel", "art")


def prepare(st):
    maps = {r: parse(st[r]) for r in (0, 1)}
    # textura de rulitos: anillos de 2×2 que se alternan por filas
    if st.get("tex") == "curl":
        for r in (0, 1):
            for (x, y), c in list(maps[r].items()):
                if c not in "#hx":
                    continue
                u = (x + (2 if (y // 2) % 2 else 0)) % 4
                v = y % 2
                maps[r][(x, y)] = "h" if (u, v) == (0, 0) else ("x" if (u, v) in ((1, 1), (2, 1)) else ("s" if (u, v) == (3, 0) else "#"))
    # mechones lacios: las líneas escalonadas (zigzag) se ven como rizos, así que
    # cada línea sigue en la misma columna que la de arriba (baja derecha)
    if not st.get("wavy") and st.get("tex") != "curl":
        for r in (0, 1):
            m = maps[r]
            ys = sorted({y for _, y in m})
            for y in ys:
                for x in sorted(x for (x, yy) in m if yy == y):
                    if m.get((x, y)) != "x" or m.get((x, y - 1)) == "x":
                        continue
                    for dx in (-1, 1, -2, 2):
                        if m.get((x + dx, y - 1)) == "x" and m.get((x + dx, y)) in ("#", "x"):
                            m[(x, y)] = "#"
                            m[(x + dx, y)] = "x"
                            break
    # de frente: nada se sale por delante de la cara
    maps[0] = {k: c for k, c in maps[0].items() if k[0] <= 23}
    # de espaldas: la nuca siempre tapada (si no, se ve una franja de piel)
    for y in range(5, 15):
        for x in range(10, 23):
            if (x, y) not in maps[1] and not (y in (5, 14) and x in (10, 22)):
                if st.get("nape") == "shaved":
                    maps[1][(x, y)] = "x" if (x + y) % 2 else "s"
                else:
                    maps[1][(x, y)] = "x" if (y >= 9 and x % 3 == 1) else "#"
    return maps


def build_all(out=OUT):
    done = []
    for mod in ("styles_w", "styles_m", "styles_old", "styles_calico", "styles_ref3", "styles_rpg"):
        ns = {}
        exec(open(os.path.join(HERE, mod + ".py"), encoding="utf-8").read(), ns)
        for name, st in ns["STYLES"].items():
            maps = prepare(st)
            sw = st.get("sway", 99)
            if "patch" in st:
                # manchas de otros colores (2 y 3) con el mismo sombreado del pelo
                pat = {r: {k: int(c) for k, c in parse(st["patch"][r]).items() if c in "23"} for r in (0, 1)}
                for lay, suf in ((1, ""), (2, "_2"), (3, "_3")):
                    sheet(maps, sway_from=sw, patches=pat, layer=lay).save(os.path.join(out, name + suf + ".png"))
                done.append(name)
                continue
            sheet(maps, sway_from=sw).save(os.path.join(out, name + ".png"))
            if any(c == "r" for r in (0, 1) for c in maps[r].values()):
                sheet(maps, second=True, sway_from=sw).save(os.path.join(out, name + "_2.png"))
            done.append(name)
    return done


if __name__ == "__main__":
    print(len(build_all()), "peinados")
