# Zombies mineros hechos con el mismo molde que los jugadores (tools/avatar-base):
# cuerpo, cabeza y ropa del club, con piel podrida, ropa rota, cara de zombie,
# casco de minero y las manos estiradas hacia enfrente. Se guardan al doble
# (como se ven los avatares) en mo_<id>_0/_1 (dos pasos de caminar).
# Se ejecuta DENTRO de tools/hotel-art.py (al final), con OUT y save a la mano.
import random as _zr

_ZB = os.path.dirname(os.path.abspath(__file__))


def _zsheet(name):
    """Hoja del avatar: las bases vienen de avatar-base; la ropa, de lo que ya se generó"""
    p = os.path.join(_ZB, "avatar-base", name + ".png")
    if not os.path.exists(p):
        p = os.path.join(OUT, name + ".png")
    return Image.open(p).convert("RGBA")


def _ztint(img, col):
    """Como en el juego: los grises se multiplican por el color"""
    c = hexc(col)[:3]
    out = img.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a and max(r, g, b) - min(r, g, b) <= 3:
                px[x, y] = (r * c[0] // 255, g * c[1] // 255, b * c[2] // 255, a)
    return out


def _zcell(sheet, col, row=0):
    return sheet.crop((col * 32, row * 32, col * 32 + 32, row * 32 + 32))


def _zrip(img, seed, holes=6, dark=(40, 26, 30, 255)):
    """Ropa rota: hoyos (se ve la piel de abajo) con orilla oscura"""
    rnd = _zr.Random(seed)
    px = img.load()
    pts = [(x, y) for y in range(img.height) for x in range(img.width) if px[x, y][3] and px[x, y][:3] != (0, 0, 0)]
    for _ in range(holes):
        if not pts:
            break
        x, y = rnd.choice(pts)
        for dx, dy in ((0, 0), (1, 0), (0, 1)):
            if 0 <= x + dx < img.width and 0 <= y + dy < img.height and px[x + dx, y + dy][3] and px[x + dx, y + dy][:3] != (0, 0, 0):
                px[x + dx, y + dy] = (0, 0, 0, 0)
        if 0 <= y - 1 and px[x, y - 1][3] and px[x, y - 1][:3] != (0, 0, 0):
            px[x, y - 1] = dark
    return img


def zombie_sprite(name, skin, shirt, shirt2, pants, hair, helmet, eye, style=None):
    body = _ztint(_zsheet("body"), skin)
    head = _ztint(_zsheet("head"), skin)
    # Sin chapitas rosas: ojeras moradas
    hp = head.load()
    for y in range(head.height):
        for x in range(head.width):
            r, g, b, a = hp[x, y]
            if a and (r, g, b) == (255, 232, 232):
                hp[x, y] = _mix(hexc(skin)[:3], (60, 20, 50), 0.45)
    top = _ztint(_zsheet("top_flannel"), shirt)
    top2 = _ztint(_zsheet("top_flannel_2"), shirt2)
    bot = _ztint(_zsheet("bottom_ripped"), pants)
    shoes = _ztint(_zsheet("shoes_boots"), "#4a3a32")
    hairs = _ztint(_zsheet("hair_short"), hair)
    skin_d = _mix(hexc(skin)[:3], (20, 10, 20), 0.35)
    for f, col in ((0, 1), (1, 2)):
        dy = _fdy(col)  # cuánto sube/baja la cara en ese paso
        cell = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        for sh in (body, shoes, bot, top, top2):
            part = _zcell(sh, col)
            if sh in (top, top2):
                part = _zrip(part, len(name) * 7 + f + (3 if sh is top2 else 0), 5 if sh is top else 2)
            if sh is bot:
                part = _zrip(part, len(name) * 3 + f, 3)
            cell.alpha_composite(part)
        cell.alpha_composite(_zcell(head, col))
        p = cell.load()
        Y = lambda y: y + dy
        # Cara de zombie (coordenadas de la cara parada; sigue al paso)
        # Ojeras hundidas y ojos: uno blanco hueco, otro que brilla
        for x in (14, 15, 16, 20, 21, 22):
            p[x, Y(9)] = skin_d
        for (x0, glow) in ((14, False), (20, True)):
            p[x0, Y(10)] = INK
            p[x0 + 2, Y(10)] = INK
            p[x0 + 1, Y(10)] = (40, 20, 30, 255)
            if glow:
                p[x0, Y(11)] = hexc(eye)
                p[x0 + 1, Y(11)] = (255, 255, 255, 255)
                p[x0 + 2, Y(11)] = hexc(eye)
            else:
                p[x0, Y(11)] = (244, 240, 216, 255)
                p[x0 + 1, Y(11)] = (244, 240, 216, 255)
                p[x0 + 2, Y(11)] = (60, 40, 40, 255)
            p[x0 + 1, Y(12)] = skin_d
        # Boca chueca con dientes
        for x, yy in ((15, 14), (16, 14), (17, 13), (18, 14), (19, 14)):
            p[x, Y(yy)] = INK
        p[16, Y(15)] = (244, 240, 216, 255)
        p[18, Y(15)] = (244, 240, 216, 255)
        # Manchas podridas y una cicatriz
        p[13, Y(7)] = skin_d
        p[22, Y(13)] = skin_d
        p[12, Y(12)] = (120, 30, 40, 255)
        p[12, Y(13)] = (90, 20, 30, 255)
        # Pelo despeinado y casco de minero encima
        cell.alpha_composite(_zcell(hairs, col))
        d = ImageDraw.Draw(cell)
        hy = Y(2)
        # domo del casco (sobre la cabeza) y la visera
        d.chord([11, hy, 23, hy + 10], 180, 360, fill=hexc(helmet), outline=INK)
        d.line([(10, hy + 5), (24, hy + 5)], fill=INK)
        d.line([(11, hy + 4), (23, hy + 4)], fill=_mix(hexc(helmet)[:3], (0, 0, 0), 0.3))
        d.point((14, hy + 2), fill=_mix(hexc(helmet)[:3], (255, 255, 255), 0.55))
        d.point((15, hy + 1), fill=_mix(hexc(helmet)[:3], (255, 255, 255), 0.55))
        lamp = hexc("#fff4b0") if style != "lava" else hexc("#ff8a3a")
        d.rectangle([16, hy, 18, hy + 2], fill=INK)
        d.point((17, hy + 1), fill=lamp)
        # Manos estiradas hacia enfrente (a la altura del pecho)
        hy2 = Y(17) + (1 if f else 0)
        for hx in (10, 22):
            d.rectangle([hx - 1, hy2 - 1, hx + 2, hy2 + 2], fill=INK)
            d.rectangle([hx, hy2, hx + 1, hy2 + 1], fill=hexc(skin))
            d.point((hx, hy2 - 1), fill=hexc(skin))
        if style == "hielo":
            for x, yy in ((12, 20), (21, 22), (15, 6)):
                p[x, Y(yy)] = (228, 248, 255, 255)
            p[18, Y(16)] = (160, 220, 255, 255)
        if style == "lava":
            for x, yy in ((13, 19), (14, 20), (20, 21), (19, 22), (17, 8)):
                if p[x, Y(yy)][3]:
                    p[x, Y(yy)] = (255, 138, 42, 255)
        # Recorte a lo dibujado y al doble (como se ven los jugadores)
        bb = cell.getbbox()
        cell = cell.crop((bb[0] - 1, bb[1], bb[2] + 1, bb[3]))
        cell = cell.resize((cell.width * 2, cell.height * 2), Image.NEAREST)
        # Los monstruos miran a la izquierda (el juego los voltea al caminar)
        cell = cell.transpose(Image.FLIP_LEFT_RIGHT)
        save(cell, f"mo_{name}_{f}")


zombie_sprite("zombie", "#9ab884", "#7a3a2a", "#3a2a22", "#4a5a7a", "#3a3026", "#e0b43a", "#ff5a3a")
zombie_sprite("zombie_hielo", "#a8c4d4", "#3a5a8a", "#22324a", "#3a4a5a", "#d8e8f0", "#9ab0c0", "#7ae8ff", "hielo")
zombie_sprite("zombie_lava", "#8a6e62", "#3a2a26", "#1a1418", "#2a2226", "#1a1414", "#5a3a2a", "#ff8a2a", "lava")
print("zombies listos")
