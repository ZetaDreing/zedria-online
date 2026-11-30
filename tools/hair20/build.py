import sys
sys.path.insert(0, ".")
from hairpx import parse, sheet
from prev import render
from make import prepare
mods = sys.argv[1].split(",")
items = []
cols = ["#6b4226", "#2b2b2b", "#f2d16b", "#d64545", "#e86fb0", "#7d4cdb", "#c68642", "#3a7bd5", "#e8e8e8", "#e8833a"]
i = 0
for mname in mods:
    ns = {}
    exec(open(mname + ".py").read(), ns)
    for name, st in ns["STYLES"].items():
        maps = prepare(st)
        sw = st.get("sway", 99)
        im = sheet(maps, sway_from=sw)
        im.save(f"out/{name}.png")
        im2 = None
        if any(c == "r" for r in (0, 1) for c in maps[r].values()):
            im2 = sheet(maps, second=True, sway_from=sw)
            im2.save(f"out/{name}_2.png")
        items.append((name, im, im2, cols[i % len(cols)]))
        i += 1
render(items, sys.argv[2])
