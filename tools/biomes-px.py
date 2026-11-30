# Biomas nuevos de la mina (jungla, desierto, pantano, hongos, cristal, abismo y
# ruinas): pisos, paredes de la cueva, rocas, adornos y la sala del acertijo.
# Los monstruos de cada bioma están en tools/biome-mons-px.py.
# Se ejecuta DENTRO de tools/hotel-art.py (al final), con sus funciones a la mano.
import math as _bm
import random as _br

# ════════════════════ pisos ════════════════════
# Jungla
cave_floor("floor_jungle", "#3e5232", "#324428", "#4c6438", 31, 12, None, ("#5f7a3a", "#7a9a48"))
cave_floor("floor_jungle2", "#3a4e2e", "#2e4024", "#4a6236", 33, 18, "#2a3a20", ("#7a9a48", "#9cbc5a"))
moss_floor("floor_jungle_leaves", ("#1e3a1c", "#2e5226", "#3f6e30", "#58903e", "#8ac05a"), 35, blades=True, specks=("#c8e070", "#e07a5a"))
# Desierto
cave_floor("floor_sand", "#c09a62", "#ad8752", "#d4b07a", 41, 10)
cave_floor("floor_sand2", "#ba945c", "#a3804c", "#cfab74", 43, 16, "#94723f")
moss_floor("floor_sand_dune", ("#a8844e", "#bc9860", "#cca870", "#dcbc84", "#f0d8a8"), 45, specks=("#8a6a3e",))
cave_floor("floor_sand_rock", "#8a7660", "#76644f", "#9c876e", 47, 20, "#5e4e3c")
# Pantano
cave_floor("floor_swamp", "#3a4232", "#2e3628", "#46503c", 51, 12, None, ("#4e6a30", "#5f7a3a"))
cave_floor("floor_swamp2", "#363e2e", "#2a3224", "#424c38", 53, 18, "#262c1e", ("#6a8a3a",))
moss_floor("floor_swamp_mud", ("#241c14", "#32281c", "#403424", "#52442e", "#6a5a3e"), 55, specks=("#5a7a2a",))
# Hongos
cave_floor("floor_myco", "#3e3046", "#32263a", "#4c3c56", 61, 10, None, ("#7a5a8a",))
cave_floor("floor_myco2", "#3a2c42", "#2e2236", "#483a52", 63, 14, "#2a1e30", ("#c87ae0", "#7ae0e0"))
moss_floor("floor_myco_spores", ("#2a1e34", "#3c2a48", "#4e3a5c", "#6a4e7a", "#a07ac0"), 65, specks=("#e0a0ff", "#7af0f0", "#ffffff"))
# Cristal
cave_floor("floor_crys", "#33304a", "#2a273e", "#403c5a", 71, 10)
cave_floor("floor_crys2", "#302d46", "#26233a", "#3e3a56", 73, 14, "#8a7ae0")
moss_floor("floor_crys_shards", ("#3a3660", "#4e4a7a", "#6a66a0", "#9a94d0", "#e8e4ff"), 75, specks=("#ffffff", "#c8f0ff"))
# Abismo
cave_floor("floor_abyss", "#1e1828", "#16121e", "#282034", 81, 8)
cave_floor("floor_abyss2", "#1c1626", "#14101c", "#262032", 83, 12, "#4a2a70")
# Ruinas: piso de losas (de 2×2 en cada casilla) con juntas y musgo


def ruins_floor(name, seed, broken=False, moss=False):
    rnd = _br.Random(seed)
    base = hexc("#7a7468")
    tex = Image.new("RGBA", (TW, TH), base)
    p = tex.load()
    # cuatro losas: cada una con su tono y su textura
    tones = [rnd.uniform(0.86, 1.08) for _ in range(4)]
    for y in range(TH):
        for x in range(TW):
            u = x / TW + y / TH  # 0..2 a lo largo de una diagonal
            v = x / TW - y / TH + 0.5
            k = (1 if u > 1 else 0) + (2 if v > 0.5 else 0)
            f = tones[k] * (0.94 + 0.08 * _bm.sin(x * 0.9 + y * 1.7 + seed))
            if (x * 7 + y * 13 + seed) % 23 == 0:
                f *= 0.82
            p[x, y] = shade(base, f)
            # Juntas
            if abs(u - 1) < 0.035 or abs(v - 0.5) < 0.035:
                p[x, y] = hexc("#3e3a32")
            elif abs(u - 1) < 0.07 or abs(v - 0.5) < 0.07:
                p[x, y] = shade(base, 0.78)
    d = ImageDraw.Draw(tex)
    if broken:
        for _ in range(2):
            x, y = rnd.randrange(14, TW - 14), rnd.randrange(8, TH - 8)
            pts = [(x, y)]
            for _ in range(4):
                x += rnd.choice((-3, -2, 2, 3))
                y += rnd.choice((-1, 0, 1))
                pts.append((x, y))
            d.line(pts, fill=hexc("#34302a"))
        # una losa hundida (más oscura)
        for y in range(TH):
            for x in range(TW):
                u = x / TW + y / TH
                v = x / TW - y / TH + 0.5
                if u > 1.08 and v < 0.42 and (x + y) % 3:
                    p[x, y] = shade(p[x, y], 0.8)
    if moss:
        for _ in range(26):
            x, y = rnd.randrange(4, TW - 4), rnd.randrange(3, TH - 3)
            c = hexc(rnd.choice(("#4e6a30", "#5f7a3a", "#7a9a48")))
            d.point((x, y), fill=c)
            d.point((x + 1, y), fill=c)
    out = Image.new("RGBA", (TW, TH), (0, 0, 0, 0))
    out.paste(tex, (0, 0), diamond_mask())
    save(out, name)


ruins_floor("floor_ruins", 91)
ruins_floor("floor_ruins2", 93, broken=True)
ruins_floor("floor_ruins_moss", 95, moss=True)


def glyph_floor(name, seed):
    """Piso del abismo con un círculo de runas que brilla"""
    rnd = _br.Random(seed)
    R = [hexc(c) for c in ("#120e18", "#1a1424", "#221a2e", "#2c2238", "#3a2e4a")]

    def f(x, y):
        n = _periodic(x, y, seed)
        return R[2] if n > 0.3 else R[1] if n > -0.4 else R[0]

    img = _tile(f, name)
    d = ImageDraw.Draw(img)
    cx, cy = TW // 2, TH // 2
    glow, hot = hexc("#7a3ac0"), hexc("#c890ff")
    d.ellipse([cx - 20, cy - 10, cx + 20, cy + 10], outline=glow)
    d.ellipse([cx - 14, cy - 7, cx + 14, cy + 7], outline=hexc("#4a2a70"))
    for k in range(6):
        a = k / 6 * _bm.pi * 2 + 0.3
        x, y = cx + _bm.cos(a) * 17, cy + _bm.sin(a) * 8.5
        d.line([(x - 1, y - 1), (x + 1, y + 1)], fill=hot)
        d.point((round(x) + 1, round(y) - 1), fill=hot)
    d.line([(cx - 6, cy), (cx + 6, cy)], fill=glow)
    d.line([(cx, cy - 3), (cx, cy + 3)], fill=glow)
    save(img, name)


glyph_floor("floor_abyss_glyph", 85)
for _ph in (0, 1):
    pond_tile("floor_pondj" + ("2" if _ph else ""), ("#0e3226", "#164634", "#22644a", "#4ec48a", "#d0ffe0"), _ph, 47)
    pond_tile("floor_ponds" + ("2" if _ph else ""), ("#1a2414", "#26341c", "#3a4a26", "#7a9a3a", "#c8e080"), _ph, 49)
    pond_tile("floor_pit" + ("2" if _ph else ""), ("#06040a", "#0e0a16", "#1a1228", "#3a2a5a", "#8a6ac8"), _ph, 53)

# ════════════════════ paredes de la cueva ════════════════════
CAVE_PAL.update(
    {
        "j": dict(bands=["#4a5a3a", "#3e4e32", "#56683e", "#38462c", "#465638"], mortar="#1a2214", cap="#2e3a24", capd="#24301c", rim="#7a9a48", deco="moss", void="#0c140a"),
        "d": dict(bands=["#b8925a", "#a8824e", "#c49e66", "#9a7646", "#b08a56"], mortar="#5a4228", cap="#8a6a42", capd="#7a5c38", rim="#e0c08a", deco="sand", void="#1e160c"),
        "p": dict(bands=["#4a4a38", "#3e3e30", "#545440", "#383828", "#46463a"], mortar="#18180e", cap="#2e3220", capd="#262a1a", rim="#6a8a3a", deco="moss", void="#0c0e08"),
        "m": dict(bands=["#5a4a62", "#4e3e56", "#665670", "#44364c", "#54465c"], mortar="#1e1424", cap="#3a2e44", capd="#30263a", rim="#a070c0", deco="spore", void="#120c18"),
        "c": dict(bands=["#4a4870", "#3e3c62", "#56547e", "#383656", "#46446a"], mortar="#1a1830", cap="#3a3860", capd="#302e52", rim="#c8c0ff", deco="crystal", void="#0c0a1a"),
        "a": dict(bands=["#2e2638", "#28202f", "#362c42", "#221a28", "#2c2434"], mortar="#0c0810", cap="#1e1826", capd="#18121e", rim="#5a3a80", deco="void", void="#050308"),
        "r": dict(bands=["#8a8478", "#7c766a", "#968e80", "#706a60", "#847e72"], mortar="#3a362e", cap="#5a564c", capd="#4e4a42", rim="#b8b0a0", deco="moss", void="#14120e"),
    }
)
_cave_cap_old = cave_cap


def cave_cap(img, H, pal, seed, low=False):
    """La tapa de la pared, con lo propio de cada bioma nuevo en la orilla"""
    deco = pal["deco"]
    if deco in ("moss", "snow", "ember"):
        return _cave_cap_old(img, H, pal, seed, low)
    _cave_cap_old(img, H, dict(pal, deco="__none__"), seed, low)
    dr = ImageDraw.Draw(img)
    rnd = _br.Random(seed * 17 + 3)
    for k in range(9 if not low else 6):
        t = rnd.random()
        if rnd.random() < 0.5:
            x, y = int(t * HALF_W), int(HALF_H + t * HALF_H) - 1
        else:
            x, y = int(HALF_W + t * HALF_W), int(TH - t * HALF_H) - 1
        if deco == "sand":
            dr.ellipse([x - 4, y - 2, x + 4, y + 2], fill=hexc("#e8cc94"))
            dr.point((x - 1, y - 2), fill=hexc("#fff0c8"))
        elif deco == "spore":
            c = hexc(rnd.choice(["#e07ab8", "#7ad8e0", "#c890ff"]))
            dr.rectangle([x, y - 3, x, y], fill=hexc("#e0d8d0"))
            dr.ellipse([x - 2, y - 5, x + 2, y - 2], fill=c)
        elif deco == "crystal":
            c = hexc(rnd.choice(["#c8b4ff", "#7ae8ff", "#ffffff"]))
            dr.polygon([(x - 1, y), (x + 1, y), (x, y - 5)], fill=c)
            dr.point((x, y - 4), fill=hexc("#ffffff"))
        elif deco == "void":
            c = hexc(rnd.choice(["#7a3ac0", "#a05aff", "#4a2a70"]))
            dr.rectangle([x, y, x + 1, y], fill=c)


for _l in "jdpmcar":
    for _v in range(4):
        cave_block(f"mn_cliff_{_l}_{_v}", _l, (CLIFF_H, CLIFF_H + 6, CLIFF_H - 4, CLIFF_H + 2)[_v], 11 + _v * 17 + ord(_l))
    for _v in range(2):
        cave_block(f"mn_lip_{_l}_{_v}", _l, LIP_H, 5 + _v * 23 + ord(_l), low=True)
    cave_void(f"mn_void_{_l}", _l)
wall_block("mn_wall_j", "#4a5a3a", "#5f7a3a", seed=21)
wall_block("mn_wall_d", "#a8824e", "#d4b07a", seed=23)
wall_block("mn_wall_p", "#3e3e30", "#5a6a3a", seed=25)
wall_block("mn_wall_m", "#4e3e56", "#8a5aa0", "#e07ab8", seed=27)
wall_block("mn_wall_c", "#3e3c62", "#8a84c8", "#c8b4ff", seed=29)
wall_block("mn_wall_a", "#28202f", "#3a2e4a", "#7a3ac0", seed=31)
wall_block("mn_wall_r", "#7c766a", "#9a9284", seed=33)

# ════════════════════ rocas ════════════════════
rock("mn_rock_j1", "#6a7a58", 41, 20, ("#4e6a30", "#7a9a48"), 5)
rock("mn_rock_j2", "#5e6a4e", 42, 26, ("#5f7a3a", "#9cbc5a"), 6)
rock("mn_rock_d1", "#c4a06a", 43, 19)
rock("mn_rock_d2", "#b08c5a", 44, 25, ("#8a6a3e",), 3)
rock("mn_rock_p1", "#5a5a46", 45, 20, ("#3e4a2a", "#6a8a3a"), 4)
rock("mn_rock_p2", "#4e5240", 46, 25, ("#2e3a22",), 4)
rock("mn_rock_m1", "#6a5a72", 47, 20, ("#e07ab8", "#7ad8e0"), 4)
rock("mn_rock_m2", "#5e5068", 48, 26, ("#c890ff", "#7ad8e0"), 4)
rock("mn_rock_c1", "#6a66a0", 49, 20, None, 0, ("#c8b4ff", "#7ae8ff"))
rock("mn_rock_c2", "#5c5890", 50, 25, None, 0, None, "ice")
rock("mn_rock_a1", "#3a3044", 51, 20, ("#9a5ae0",), 3)
rock("mn_rock_a2", "#342a3c", 52, 26, ("#7a3ac0", "#c890ff"), 3)
rock("mn_rock_r1", "#8a8478", 53, 18)
rock("mn_rock_r2", "#9a9284", 54, 24)


# ════════════════════ adornos ════════════════════
def _outl(img, lay, col):
    img.alpha_composite(_outline_layer(lay, col))


def fern(W, H, s):
    rnd = _br.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 16, 5)
    R = _ramp("#4e8a3a")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    # Hojas que salen del centro y se arquean (las de atrás primero)
    leaves = sorted([(a, rnd.uniform(18, 30)) for a in (-2.6, -2.1, -1.6, -1.1, -0.6, -2.9, -0.3, -1.85, -1.35)], key=lambda t: -abs(t[0] + 1.57))
    for k, (a, L) in enumerate(leaves):
        pts = []
        for i in range(12):
            t = i / 11
            x = gx + _bm.cos(a) * L * t
            y = gy - 2 + _bm.sin(a) * L * t * 0.9 + (t * t) * L * 0.55
            pts.append((x, y))
        col = R[2] if k % 2 else R[3]
        for i in range(1, len(pts)):
            d.line([pts[i - 1], pts[i]], fill=col, width=2)
            # foliolos
            if i % 2 == 0 and i < 11:
                x, y = pts[i]
                w = 4 * (1 - i / 12) + 1
                d.line([(x, y), (x - w * 0.8, y + w * 0.6)], fill=R[2])
                d.line([(x, y), (x + w * 0.8, y + w * 0.6)], fill=R[1])
        d.point(pts[-1], fill=R[4])
    _outl(img, lay, R[0])
    _rock_base(img, gx, gy + 2, 8, s, "#3e4a32")
    return img


def flower_glow(W, H, s):
    rnd = _br.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 14, 4)
    leaf = _ramp("#3e7a3a")
    pet = _ramp("#f07ab8" if ON else "#8a5a78")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    for side in (-1, 1):
        d.polygon([(gx, gy - 2), (gx + side * 13, gy - 8), (gx + side * 6, gy - 3)], fill=leaf[2])
        d.line([(gx, gy - 2), (gx + side * 12, gy - 7)], fill=leaf[3])
    d.line([(gx, gy - 2), (gx - 1, gy - 22)], fill=leaf[1], width=2)
    fx, fy = gx - 1, gy - 26
    for k in range(6):
        a = k / 6 * _bm.pi * 2
        x, y = fx + _bm.cos(a) * 6, fy + _bm.sin(a) * 4
        d.ellipse([x - 4, y - 3, x + 4, y + 3], fill=pet[2] if k % 2 else pet[3])
    d.ellipse([fx - 3, fy - 2, fx + 3, fy + 2], fill=hexc("#ffe07a") if ON else hexc("#8a7a50"))
    d.point((fx - 1, fy - 1), fill=(255, 255, 255, 255))
    _outl(img, lay, pet[0])
    if ON:
        p = img.load()
        for k in range(4):
            x, y = fx + rnd.randrange(-12, 13), fy + rnd.randrange(-12, 6)
            if 0 <= x < W and 0 <= y < H and not p[x, y][3]:
                p[x, y] = hexc("#ffd0f0")
    return img


def cactus(W, H, s):
    rnd = _br.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 12, 4)
    R = _ramp("#5a9a4a")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    # Brazos
    d.rounded_rectangle([gx - 15, gy - 30, gx - 9, gy - 17], 3, fill=R[2])
    d.rectangle([gx - 13, gy - 20, gx - 4, gy - 15], fill=R[2])
    d.rounded_rectangle([gx + 9, gy - 36, gx + 15, gy - 21], 3, fill=R[2])
    d.rectangle([gx + 4, gy - 25, gx + 13, gy - 20], fill=R[2])
    # Tronco
    d.rounded_rectangle([gx - 6, gy - 42, gx + 6, gy], 5, fill=R[2])
    for x in (gx - 3, gx + 1, gx + 4):
        d.line([(x, gy - 39), (x, gy - 2)], fill=R[1] if x != gx - 3 else R[3])
    d.line([(gx - 13, gy - 28), (gx - 13, gy - 19)], fill=R[3])
    d.line([(gx + 11, gy - 34), (gx + 11, gy - 23)], fill=R[3])
    # Espinas
    for k in range(14):
        x, y = gx + rnd.randrange(-6, 7), gy - rnd.randrange(4, 40)
        d.point((x, y), fill=hexc("#f0ecd0"))
    # Flor
    fc = hexc("#ff8ac8") if ON else hexc("#c86a9a")
    d.ellipse([gx - 3, gy - 46, gx + 3, gy - 41], fill=fc)
    d.point((gx, gy - 44), fill=hexc("#ffe07a"))
    _outl(img, lay, R[0])
    return img


def reeds(W, H, s):
    rnd = _br.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 14, 4)
    R = _ramp("#6a8a3a")
    top = _ramp("#7a4a2a")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    for k in range(7):
        x = gx + rnd.randrange(-11, 12)
        h = rnd.randrange(22, 40)
        lean = rnd.choice((-2, -1, 0, 1, 2))
        d.line([(x, gy + rnd.randrange(-2, 3)), (x + lean, gy - h)], fill=R[2 if k % 2 else 3])
        if k % 2 == 0:
            d.rounded_rectangle([x + lean - 2, gy - h - 1, x + lean + 1, gy - h + 7], 1, fill=top[2])
            d.point((x + lean - 1, gy - h), fill=top[3])
        else:
            d.line([(x, gy - h // 2), (x - 5, gy - h // 2 - 6)], fill=R[3])
    _outl(img, lay, R[0])
    if ON:
        p = img.load()
        for k in range(3):
            x, y = gx + rnd.randrange(-16, 17), gy - rnd.randrange(14, 44)
            if 0 <= x < W and 0 <= y < H:
                p[x, y] = hexc("#e8ff8a")
    return img


def rotten_log(W, H, s):
    rnd = _br.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 20, 5)
    R = _ramp("#6a4a30")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.polygon([(gx - 20, gy - 4), (gx + 12, gy - 14), (gx + 16, gy - 4), (gx - 16, gy + 6)], fill=R[2])
    d.line([(gx - 20, gy - 4), (gx + 12, gy - 14)], fill=R[3])
    for k in range(4):
        x = gx - 14 + k * 8
        d.line([(x, gy + 2 - k * 2), (x + 6, gy - 2 - k * 2)], fill=R[1])
    # La punta cortada (anillos)
    d.ellipse([gx + 10, gy - 15, gx + 19, gy - 3], fill=_ramp("#a8805a")[2])
    d.ellipse([gx + 12, gy - 12, gx + 17, gy - 6], fill=_ramp("#a8805a")[1])
    # Musgo y honguitos
    for k in range(6):
        x = gx - 16 + rnd.randrange(0, 26)
        d.point((x, gy - 8 + rnd.randrange(-3, 3)), fill=hexc("#7a9a48"))
    for x in (gx - 8, gx - 4):
        d.rectangle([x, gy - 12, x, gy - 9], fill=hexc("#e8e0d0"))
        d.ellipse([x - 2, gy - 14, x + 2, gy - 11], fill=hexc("#e07a5a"))
    _outl(img, lay, R[0])
    return img


def giant_shroom(col):
    def paint(W, H, s):
        rnd = _br.Random(s)
        img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        gx, gy = W // 2, H - 16
        _shadow(img, gx, gy, 18, 5)
        R = _ramp(col if ON else "#6a6070")
        stem = _ramp("#e8e0d0")
        lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        d.polygon([(gx - 4, gy), (gx + 4, gy), (gx + 3, gy - 40), (gx - 3, gy - 40)], fill=stem[2])
        d.line([(gx + 3, gy), (gx + 3, gy - 40)], fill=stem[1])
        d.line([(gx - 3, gy - 2), (gx - 2, gy - 38)], fill=stem[4])
        # Faldita
        d.ellipse([gx - 6, gy - 26, gx + 6, gy - 22], fill=stem[3])
        # Sombrero
        d.pieslice([gx - 22, gy - 58, gx + 22, gy - 30], 180, 360, fill=R[2])
        d.rectangle([gx - 22, gy - 45, gx + 22, gy - 43], fill=R[1])
        d.pieslice([gx - 18, gy - 56, gx + 14, gy - 36], 200, 290, fill=R[3])
        for k in range(7):
            x, y = gx + rnd.randrange(-17, 17), gy - 44 - rnd.randrange(2, 11)
            d.ellipse([x - 1, y - 1, x + 1, y], fill=R[4])
        # Láminas por debajo
        for x in range(gx - 18, gx + 19, 3):
            d.point((x, gy - 42), fill=R[0])
        _outl(img, lay, R[0] if ON else (30, 26, 36, 255))
        _rock_base(img, gx, gy + 2, 8, s, "#4a3a52")
        if ON:
            p = img.load()
            for k in range(5):
                x, y = gx + rnd.randrange(-24, 25), gy - rnd.randrange(30, 64)
                if 0 <= x < W and 0 <= y < H and not p[x, y][3]:
                    p[x, y] = _ramp(col)[4]
        return img

    return paint


def obelisk(W, H, s):
    rnd = _br.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 14, 5)
    R = _ramp("#3a3048")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.polygon([(gx - 12, gy), (gx + 12, gy), (gx + 10, gy - 6), (gx - 10, gy - 6)], fill=R[1])
    d.polygon([(gx - 7, gy - 6), (gx + 7, gy - 6), (gx + 4, gy - 60), (gx, gy - 68), (gx - 4, gy - 60)], fill=R[2])
    d.polygon([(gx, gy - 6), (gx + 7, gy - 6), (gx + 4, gy - 60), (gx, gy - 68)], fill=R[1])
    d.line([(gx - 7, gy - 6), (gx - 4, gy - 60)], fill=R[3])
    g = hexc("#c890ff") if ON else hexc("#4a3a5e")
    for k, y in enumerate(range(gy - 54, gy - 12, 8)):
        x = gx - 2 + (k % 2)
        d.line([(x - 1, y), (x + 1, y)], fill=g)
        d.point((x, y + 2), fill=g)
        d.point((x - 1 + (k % 3), y + 4), fill=g)
    if ON:
        d.ellipse([gx - 2, gy - 66, gx + 2, gy - 62], fill=hexc("#e8c8ff"))
    _outl(img, lay, R[0])
    return img


def column(W, H, s):
    rnd = _br.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 16, 6)
    R = _ramp("#a8a090")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rectangle([gx - 13, gy - 6, gx + 13, gy + 1], fill=R[1])
    d.rectangle([gx - 13, gy - 6, gx + 13, gy - 4], fill=R[3])
    top = gy - 58 - (s % 3) * 4
    d.rectangle([gx - 9, top, gx + 9, gy - 6], fill=R[2])
    for x in (gx - 6, gx - 2, gx + 2, gx + 6):
        d.line([(x, top + 2), (x, gy - 8)], fill=R[1] if x > gx else R[3])
    # Roto arriba (dientes)
    for k, x in enumerate(range(gx - 9, gx + 10, 3)):
        d.rectangle([x, top - (k * 5) % 6, x + 2, top], fill=R[2])
    for k in range(4):
        x, y = gx + rnd.randrange(-8, 9), rnd.randrange(top + 4, gy - 8)
        d.point((x, y), fill=hexc("#6a8a3a"))
    _outl(img, lay, R[0])
    return img


def statue_deco(W, H, s):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 15, 5)
    R = _ramp("#9a9284")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rectangle([gx - 11, gy - 10, gx + 11, gy + 1], fill=R[1])
    d.rectangle([gx - 11, gy - 10, gx + 11, gy - 8], fill=R[3])
    # Figura con túnica y báculo
    d.polygon([(gx - 8, gy - 10), (gx + 8, gy - 10), (gx + 5, gy - 38), (gx - 5, gy - 38)], fill=R[2])
    d.line([(gx - 2, gy - 12), (gx - 3, gy - 36)], fill=R[1])
    d.line([(gx + 3, gy - 12), (gx + 2, gy - 36)], fill=R[1])
    d.ellipse([gx - 5, gy - 48, gx + 5, gy - 37], fill=R[2])
    d.pieslice([gx - 6, gy - 50, gx + 6, gy - 38], 180, 360, fill=R[1])
    d.line([(gx + 9, gy - 10), (gx + 9, gy - 50)], fill=R[1], width=2)
    d.ellipse([gx + 6, gy - 55, gx + 12, gy - 49], fill=R[3])
    d.line([(gx - 4, gy - 46), (gx - 2, gy - 46)], fill=R[0])
    _outl(img, lay, R[0])
    return img


def brazier(W, H, s):
    rnd = _br.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 12, 4)
    R = _ramp("#7a6a5a")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    for x in (gx - 7, gx + 7, gx):
        d.line([(x, gy + (2 if x == gx else 0)), (gx + (x - gx) // 2, gy - 14)], fill=R[1], width=2)
    d.pieslice([gx - 12, gy - 24, gx + 12, gy - 8], 0, 180, fill=R[2])
    d.rectangle([gx - 12, gy - 17, gx + 12, gy - 15], fill=R[3])
    if ON:
        for k, (ox, h) in enumerate(((-6, 12), (0, 18), (6, 11), (-2, 9), (3, 14))):
            c = ["#ff6a1f", "#ffb03a", "#ffe07a"]
            for yy in range(h):
                w = max(1, int(4 * (1 - yy / h)))
                col = hexc(c[0] if yy < h * 0.4 else c[1] if yy < h * 0.8 else c[2]) if k % 2 == 0 else hexc(c[1] if yy < h * 0.6 else c[2])
                d.line([(gx + ox - w // 2, gy - 17 - yy), (gx + ox + w // 2, gy - 17 - yy)], fill=col)
    else:
        d.ellipse([gx - 9, gy - 19, gx + 9, gy - 15], fill=hexc("#3a2a26"))
    _outl(img, lay, R[0])
    return img


def urn(W, H, s):
    rnd = _br.Random(s)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 10, 4)
    R = _ramp("#c07a4a")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.ellipse([gx - 10, gy - 22, gx + 10, gy], fill=R[2])
    d.rectangle([gx - 5, gy - 28, gx + 5, gy - 18], fill=R[2])
    d.ellipse([gx - 7, gy - 31, gx + 7, gy - 26], fill=R[1])
    d.ellipse([gx - 5, gy - 30, gx + 5, gy - 27], fill=hexc("#2a1a14"))
    d.line([(gx - 10, gy - 12), (gx + 10, gy - 12)], fill=hexc("#2a2a30"))
    for x in range(gx - 8, gx + 9, 4):
        d.polygon([(x, gy - 14), (x + 2, gy - 17), (x + 4, gy - 14)], fill=hexc("#2a2a30"))
    d.ellipse([gx - 7, gy - 20, gx - 3, gy - 14], fill=R[3])
    _outl(img, lay, R[0])
    return img


sprite_furni("mn_fern", 44, fern)
sprite_furni("mn_flower_glow", 40, flower_glow, toggle=True)
sprite_furni("mn_cactus", 52, cactus, toggle=True)
sprite_furni("mn_drygrass", 20, lambda W, H, s: grass_tuft(W, H, s, ("#6a5a2a", "#8a7a3a", "#a8944a", "#c8b05a", "#e8d48a")))
sprite_furni("mn_reeds", 48, reeds, toggle=True)
sprite_furni("mn_log", 26, rotten_log)
sprite_furni("mn_shroom_giant", 70, giant_shroom("#5ac8f0"), toggle=True)
sprite_furni("mn_shroom_giant2", 70, giant_shroom("#c87ae0"), toggle=True)
sprite_furni("mn_crystal_pink", 56, lambda W, H, s: glow_crystal(W, H, s, "#ff7ac8", "#5a4a62"), toggle=True)
sprite_furni("mn_glowcrystal_v", 56, lambda W, H, s: glow_crystal(W, H, s, "#a05aff", "#2e2638"), toggle=True)
sprite_furni("mn_obelisk", 74, obelisk, toggle=True)
sprite_furni("mn_column", 74, column)
sprite_furni("mn_statue", 60, statue_deco)
sprite_furni("mn_brazier", 44, brazier, toggle=True)
sprite_furni("mn_urn", 34, urn)


# ════════════════════ sala del acertijo ════════════════════
LEVER_RGB = {"rojo": "#e0453a", "azul": "#4a8af0", "verde": "#4ac85a", "amarillo": "#f0c83a"}


def mural(W, H, s):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 16, 5)
    R = _ramp("#8a8478")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rectangle([gx - 14, gy - 6, gx + 14, gy + 1], fill=R[1])
    d.rounded_rectangle([gx - 12, gy - 46, gx + 12, gy - 6], 3, fill=R[2])
    d.rectangle([gx - 12, gy - 46, gx + 12, gy - 43], fill=R[3])
    d.rectangle([gx - 9, gy - 40, gx + 9, gy - 10], fill=R[1])
    # Cuatro gemas (los colores de las palancas) y renglones tallados
    for k, c in enumerate(LEVER_RGB.values()):
        x = gx - 7 + k * 5
        d.ellipse([x - 2, gy - 36, x + 2, gy - 32], fill=hexc(c))
        d.point((x - 1, gy - 35), fill=(255, 255, 255, 255))
    for y in (gy - 27, gy - 22, gy - 17, gy - 13):
        d.line([(gx - 7, y), (gx + 7 - (y % 3) * 2, y)], fill=R[0])
    d.text((gx - 2, gy - 30), "?", fill=hexc("#ffe07a") if ON else R[3])
    _outl(img, lay, R[0])
    return img


def lever(col):
    def paint(W, H, s):
        img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        gx, gy = W // 2, H - 16
        _shadow(img, gx, gy, 12, 4)
        R = _ramp("#7a7468")
        C = _ramp(LEVER_RGB[col])
        lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        # Base de piedra con su ranura
        d.polygon([(gx - 11, gy - 2), (gx, gy + 3), (gx + 11, gy - 2), (gx + 11, gy - 10), (gx, gy - 5), (gx - 11, gy - 10)], fill=R[2])
        d.polygon([(gx - 11, gy - 10), (gx, gy - 15), (gx + 11, gy - 10), (gx, gy - 5)], fill=R[3])
        d.line([(gx - 4, gy - 9), (gx + 4, gy - 11)], fill=R[0], width=2)
        # Palanca: arriba (sin jalar) o abajo (jalada)
        tip = (gx + 9, gy - 16) if ON else (gx - 6, gy - 30)
        d.line([(gx, gy - 10), tip], fill=hexc("#5a4a3a"), width=3)
        d.line([(gx, gy - 10), tip], fill=hexc("#8a7a5a"), width=1)
        d.ellipse([tip[0] - 4, tip[1] - 4, tip[0] + 4, tip[1] + 4], fill=C[3] if ON else C[2])
        d.point((tip[0] - 2, tip[1] - 2), fill=(255, 255, 255, 255))
        # Gema de color en la base (para saber de qué color es aunque esté abajo)
        d.ellipse([gx - 9, gy - 7, gx - 5, gy - 3], fill=C[2])
        _outl(img, lay, R[0])
        return img

    return paint


def rune_plate(W, H, s):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    R = _ramp("#5a5a66")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    # Losa en rombo un poco más chica que la casilla
    d.polygon([(gx - 24, gy), (gx, gy - 12), (gx + 24, gy), (gx, gy + 12)], fill=R[2])
    d.polygon([(gx - 24, gy), (gx, gy + 12), (gx + 24, gy), (gx + 24, gy + 2), (gx, gy + 14), (gx - 24, gy + 2)], fill=R[1])
    g = hexc("#7af0ff") if ON else hexc("#3a3a48")
    h = hexc("#e8ffff") if ON else hexc("#4a4a58")
    d.ellipse([gx - 13, gy - 6, gx + 13, gy + 6], outline=g)
    d.line([(gx - 6, gy), (gx + 6, gy)], fill=g)
    d.line([(gx, gy - 4), (gx, gy + 4)], fill=g)
    d.line([(gx - 4, gy - 3), (gx + 4, gy + 3)], fill=h if ON else g)
    for k in range(4):
        a = k / 4 * _bm.pi * 2 + 0.78
        d.point((round(gx + _bm.cos(a) * 18), round(gy + _bm.sin(a) * 8)), fill=h)
    _outl(img, lay, R[0])
    return img


def altar(W, H, s):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 14, 5)
    R = _ramp("#9a9284")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.polygon([(gx - 13, gy - 2), (gx, gy + 4), (gx + 13, gy - 2), (gx + 13, gy - 8), (gx, gy - 2), (gx - 13, gy - 8)], fill=R[1])
    d.polygon([(gx - 13, gy - 8), (gx, gy - 14), (gx + 13, gy - 8), (gx, gy - 2)], fill=R[3])
    d.rectangle([gx - 5, gy - 24, gx + 5, gy - 8], fill=R[2])
    d.line([(gx + 3, gy - 24), (gx + 3, gy - 8)], fill=R[1])
    d.polygon([(gx - 9, gy - 26), (gx + 9, gy - 26), (gx + 6, gy - 22), (gx - 6, gy - 22)], fill=R[3])
    O = _ramp("#ffd04a" if ON else "#6a6a78")
    d.ellipse([gx - 5, gy - 35, gx + 5, gy - 25], fill=O[2])
    d.ellipse([gx - 3, gy - 33, gx, gy - 30], fill=O[4])
    _outl(img, lay, R[0])
    return img


sprite_furni("mn_mural", 52, mural, toggle=True)
for _c in LEVER_RGB:
    sprite_furni(f"mn_lever_{_c}", 40, lever(_c), toggle=True)
sprite_furni("mn_plate", 8, rune_plate, toggle=True)
sprite_furni("mn_altar", 40, altar, toggle=True)


def pz_fire(W, H, s):
    """Brasero del acertijo: columna de piedra con un cuenco; encendido lleva
    una llamarada grande, apagado solo brasas frías y una runa"""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 13, 5)
    R = _ramp("#8a8274")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    # Base en rombo
    d.polygon([(gx - 12, gy - 2), (gx, gy + 4), (gx + 12, gy - 2), (gx + 12, gy - 6), (gx, gy), (gx - 12, gy - 6)], fill=R[1])
    d.polygon([(gx - 12, gy - 6), (gx, gy - 12), (gx + 12, gy - 6), (gx, gy)], fill=R[3])
    # Columna
    d.rectangle([gx - 6, gy - 26, gx + 6, gy - 6], fill=R[2])
    d.rectangle([gx + 2, gy - 26, gx + 6, gy - 6], fill=R[1])
    d.line([(gx - 6, gy - 16), (gx + 6, gy - 16)], fill=R[1])
    # Runa de fuego en la columna
    rc = hexc("#ffb03a") if ON else hexc("#5a5262")
    d.line([(gx - 2, gy - 22), (gx - 2, gy - 18)], fill=rc)
    d.line([(gx - 3, gy - 21), (gx - 1, gy - 21)], fill=rc)
    # Cuenco
    d.pieslice([gx - 13, gy - 36, gx + 13, gy - 20], 0, 180, fill=R[2])
    d.rectangle([gx - 13, gy - 29, gx + 13, gy - 27], fill=R[3])
    d.line([(gx - 13, gy - 28), (gx + 13, gy - 28)], fill=R[4])
    if ON:
        for k, (ox, h) in enumerate(((-7, 13), (-2, 22), (3, 26), (8, 14), (0, 16), (5, 18))):
            for yy in range(h):
                w = max(1, int(5 * (1 - yy / h)))
                t = yy / h
                col = hexc("#e0401a" if t < 0.3 else "#ff8a2a" if t < 0.6 else "#ffc84a" if t < 0.85 else "#fff0b0")
                d.line([(gx + ox - w // 2, gy - 29 - yy), (gx + ox + w // 2, gy - 29 - yy)], fill=col)
        for x, y in ((gx - 9, gy - 50), (gx + 6, gy - 56), (gx + 1, gy - 60)):
            d.point((x, y), fill=hexc("#ffc84a"))
    else:
        d.ellipse([gx - 10, gy - 31, gx + 10, gy - 26], fill=hexc("#2a2226"))
        for x in (gx - 6, gx - 1, gx + 4):
            d.point((x, gy - 29), fill=hexc("#6a3a2a"))
    _outl(img, lay, R[0])
    return img


def pz_reset(W, H, s):
    """Piedra de reinicio: losa redonda con una flecha en círculo que brilla"""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 13, 5)
    R = _ramp("#7a7486")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.ellipse([gx - 13, gy - 12, gx + 13, gy + 4], fill=R[1])
    d.ellipse([gx - 13, gy - 16, gx + 13, gy], fill=R[2])
    d.ellipse([gx - 11, gy - 15, gx + 5, gy - 7], fill=R[3])
    g = hexc("#5a5a6a") if ON else hexc("#b8f0ff")
    d.arc([gx - 8, gy - 13, gx + 8, gy - 3], 200, 500, fill=g)
    d.polygon([(gx - 8, gy - 9), (gx - 11, gy - 12), (gx - 5, gy - 12)], fill=g)
    _outl(img, lay, R[0])
    return img


sprite_furni("mn_pz_fire", 64, pz_fire, toggle=True)
sprite_furni("mn_pz_reset", 22, pz_reset, toggle=True)


def guardian(W, H, front):
    """Estatua guardiana que señala con la lanza. front: se le ve la cara (mira
    hacia la cámara, abajo a la izquierda); si no, se le ve la espalda (mira
    arriba a la izquierda). Para la derecha se voltea el dibujo."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gx, gy = W // 2, H - 16
    _shadow(img, gx, gy, 15, 5)
    R = _ramp("#9a9284")
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    # Pedestal
    d.polygon([(gx - 12, gy - 2), (gx, gy + 4), (gx + 12, gy - 2), (gx + 12, gy - 8), (gx, gy - 2), (gx - 12, gy - 8)], fill=R[1])
    d.polygon([(gx - 12, gy - 8), (gx, gy - 14), (gx + 12, gy - 8), (gx, gy - 2)], fill=R[3])
    # Cuerpo con armadura
    d.polygon([(gx - 7, gy - 9), (gx + 7, gy - 9), (gx + 6, gy - 34), (gx - 6, gy - 34)], fill=R[2])
    d.line([(gx - 6, gy - 22), (gx + 6, gy - 22)], fill=R[1])
    # Cabeza con yelmo
    d.ellipse([gx - 6, gy - 45, gx + 6, gy - 33], fill=R[2])
    d.polygon([(gx - 2, gy - 47), (gx + 2, gy - 47), (gx, gy - 53)], fill=R[3])
    # Lanza: señala hacia donde mira (abajo-izq si mira al frente; arriba-izq si de espaldas)
    if front:
        d.line([(gx - 2, gy - 26), (gx - 26, gy - 10)], fill=hexc("#6a5a4a"), width=2)
        d.polygon([(gx - 26, gy - 10), (gx - 31, gy - 5), (gx - 23, gy - 7)], fill=R[4])
        d.rectangle([gx - 4, gy - 41, gx + 1, gy - 39], fill=hexc("#ffe07a"))
    else:
        d.line([(gx - 2, gy - 28), (gx - 24, gy - 46)], fill=hexc("#6a5a4a"), width=2)
        d.polygon([(gx - 24, gy - 46), (gx - 29, gy - 52), (gx - 21, gy - 49)], fill=R[4])
        d.line([(gx - 3, gy - 40), (gx + 3, gy - 40)], fill=R[1])
        d.pieslice([gx - 6, gy - 45, gx + 6, gy - 33], 0, 180, fill=R[1])
    _outl(img, lay, R[0])
    return img


# r: 0 → mira (0, 1): abajo-izq · 1 → (-1, 0): arriba-izq · 2 → (0, -1): arriba-der · 3 → (1, 0): abajo-der
for _r4, (_front, _flip) in enumerate(((True, False), (False, False), (False, True), (True, True))):
    _img = guardian(64, 32 + 60, _front)
    if _flip:
        _img = _img.transpose(Image.FLIP_LEFT_RIGHT)
    save(_img, f"mn_pstatue_{_r4}")

print("biomas listos")
