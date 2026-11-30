# El lobo del cazador (invocación). Las armas están en tools/weapons-px.py.
# Se ejecuta DENTRO de hotel-art.py.


def wolf_sprite():
    """Lobo gris de lado (mira a la izquierda), dos pasos"""
    R = [_c for _c in (hexc("#3a3a46"), hexc("#6a6a78"), hexc("#9a9aa8"), hexc("#c8c8d4"), hexc("#ececf4"))]
    INKW = hexc("#1a1420")
    for f in range(2):
        img = Image.new("RGBA", (26, 20), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        # cola
        d.polygon([(20, 7), (25, 4 + f), (24, 7), (21, 10)], fill=R[1])
        # cuerpo
        d.ellipse([6, 6, 22, 14], fill=R[2])
        d.ellipse([7, 6, 20, 10], fill=R[3])
        # patas (alternan)
        for x, up in ((8, f), (11, 1 - f), (17, f), (20, 1 - f)):
            d.rectangle([x, 12, x + 1, 17 - up], fill=R[1])
        # cabeza y hocico
        d.ellipse([1, 3, 10, 11], fill=R[2])
        d.polygon([(0, 8), (3, 6), (4, 10)], fill=R[3])
        d.point((0, 8), fill=INKW)
        # orejas
        d.polygon([(5, 4), (6, 0), (8, 4)], fill=R[1])
        d.polygon([(7, 4), (9, 1), (10, 5)], fill=R[1])
        # ojo
        d.point((4, 6), fill=(255, 224, 90, 255))
        # pecho claro
        d.ellipse([5, 9, 10, 13], fill=R[4])
        # contorno
        a = [[img.getpixel((x, y))[3] for y in range(20)] for x in range(26)]
        p = img.load()
        for y in range(20):
            for x in range(26):
                if a[x][y]:
                    continue
                if any(0 <= x + dx < 26 and 0 <= y + dy < 20 and a[x + dx][y + dy] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    p[x, y] = INKW
        img = img.resize((52, 40), Image.NEAREST)
        save(img, f"mo_lobo_{f}")


wolf_sprite()
print("lobo listo")
