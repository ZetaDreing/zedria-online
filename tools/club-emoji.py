"""Emojis en pixel art para el Dreingerz Club.

Toma cada emoji que usa la interfaz del club, lo dibuja con Noto Color Emoji,
lo reduce a una cuadrícula de 16×16, junta colores (paleta corta), le pone
contorno de tinta y arma con todo una fuente de color (COLR/CPAL) donde cada
pixel es un cuadrito. La fuente va dentro de src/game/club-emoji.css y
se pone primero en las letras del club: el navegador usa nuestro dibujo para
esos emojis y la letra normal para todo lo demás (no hay que tocar el código
de los paneles, y sirve también en listas, botones y avisos).

Para cambiar un emoji a mano: dibuja un PNG de 16×16 en tools/club-emoji/
llamado con su código (por ejemplo 26cf.png para ⛏) y vuelve a correr esto.

Necesita: Pillow, numpy, fonttools y la fuente Noto Color Emoji
(/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf, o NOTO_EMOJI=ruta).
Uso: python3 tools/club-emoji.py
"""

import base64
import glob
import io
import os
import re

import numpy as np
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import newTable
from fontTools.ttLib.tables._c_m_a_p import cmap_format_14
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "src", "game", "club-emoji.css")
HAND = os.path.join(ROOT, "tools", "club-emoji")
NOTO = os.environ.get("NOTO_EMOJI", "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf")
N = 16  # cuadrícula
U = 80  # unidades por pixel (el dibujo mide 1.25 em: cada pixel se ve casi 1:1)
INK = (42, 26, 16)

# Símbolos que son letra (se pintan con el color del texto): no se tocan
TEXTY = set("✓✕★☆♠♥♦♣♡↶↷↔✥·•→←↑↓×↖↗↘↙⬆⬇⬅➡")

SOURCES = (
    glob.glob(os.path.join(ROOT, "src", "game", "**", "*.tsx"), recursive=True)
    + glob.glob(os.path.join(ROOT, "src", "game", "**", "*.ts"), recursive=True)
    + glob.glob(os.path.join(ROOT, "src", "hotel", "*.ts"))
)
EMOJI = re.compile(
    "[\U0001F000-\U0001FAFF☀-➿⬀-⯿←-⇿⌀-⏿⤴⤵〰〽㊗㊙©®‼⁉™ℹ]"
)


def collect():
    cps = set()
    # Todo lo que está dibujado a mano entra (incluye los caracteres propios
    # de los cultivos, U+E100…, que en el código van escritos como \u{E100})
    if os.path.isdir(HAND):
        for f in os.listdir(HAND):
            if f.endswith(".png"):
                try:
                    cps.add(int(f[:-4], 16))
                except ValueError:
                    pass
    for f in SOURCES:
        for ch in EMOJI.findall(open(f, encoding="utf-8").read()):
            if ch not in TEXTY:
                cps.add(ord(ch))
    return sorted(cps)


FONT = ImageFont.truetype(NOTO, 109)


def raw(cp):
    im = Image.new("RGBA", (170, 170), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((20, 20), chr(cp) + "️", font=FONT, embedded_color=True)
    bb = im.getbbox()
    if not bb:
        return None
    im = im.crop(bb)
    s = max(im.size)
    sq = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
    return sq


def pixel(cp):
    """16×16 RGBA en pixel art (o el dibujado a mano si existe)"""
    hand = os.path.join(HAND, f"{cp:x}.png")
    if os.path.exists(hand):
        return np.asarray(Image.open(hand).convert("RGBA").resize((N, N), Image.NEAREST))
    sq = raw(cp)
    if sq is None:
        return None
    a = np.asarray(sq).astype(float) / 255
    pm = Image.fromarray((np.dstack([a[..., :3] * a[..., 3:4], a[..., 3]]) * 255).astype(np.uint8))
    sm = np.asarray(pm.resize((N - 2, N - 2), Image.BOX)).astype(float) / 255
    al = sm[..., 3]
    col = np.where(al[..., None] > 0, sm[..., :3] / np.maximum(al[..., None], 1e-6), 0)
    op = al > 0.42
    img = Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8))
    img = ImageEnhance.Color(img).enhance(1.25)
    q = np.asarray(img.quantize(colors=7, method=Image.Quantize.MEDIANCUT).convert("RGB"))
    out = np.zeros((N, N, 4), np.uint8)
    out[1:-1, 1:-1, :3] = q
    out[1:-1, 1:-1, 3] = op * 255
    A = out[..., 3] > 0
    edge = np.zeros_like(A)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        edge |= (~A) & np.roll(np.roll(A, dy, 0), dx, 1)
    out[edge, :3] = INK
    out[edge, 3] = 255
    return out


def rects(mask):
    """Junta los pixeles de un color en rectángulos (filas y luego columnas)"""
    runs = []
    for y in range(N):
        x = 0
        while x < N:
            if mask[y, x]:
                x0 = x
                while x < N and mask[y, x]:
                    x += 1
                runs.append([x0, y, x - x0, 1])
            else:
                x += 1
    merged = []
    for r in runs:
        for m in merged:
            if m[0] == r[0] and m[2] == r[2] and m[1] + m[3] == r[1]:
                m[3] += 1
                break
        else:
            merged.append(r)
    return merged


def main():
    cps = collect()
    order = [".notdef", "space", "vs16"]
    glyphs = {".notdef": TTGlyphPen(None).glyph(), "space": TTGlyphPen(None).glyph(), "vs16": TTGlyphPen(None).glyph()}
    metrics = {".notdef": (1024, 0), "space": (0, 0), "vs16": (0, 0)}
    cmap = {0x20: "space", 0xFE0F: "vs16"}
    palette = []
    pidx = {}
    layers = {}
    base_y = -300  # el dibujo baja un poco del renglón, como un emoji
    done = []
    for cp in cps:
        px = pixel(cp)
        if px is None:
            continue
        name = f"u{cp:X}"
        order.append(name)
        glyphs[name] = TTGlyphPen(None).glyph()
        metrics[name] = (N * U + 60, 30)
        cmap[cp] = name
        lay = []
        # Silueta de tinta debajo de todo: si el navegador suaviza las orillas
        # entre colores, lo que asoma es tinta y no el fondo
        sil = px[..., 3] > 0
        pen = TTGlyphPen(None)
        for x, y, w, h in rects(sil):
            X0, X1 = 30 + x * U, 30 + (x + w) * U
            Y1 = (N - y) * U + base_y
            Y0 = (N - y - h) * U + base_y
            pen.moveTo((X0, Y0))
            pen.lineTo((X0, Y1))
            pen.lineTo((X1, Y1))
            pen.lineTo((X1, Y0))
            pen.closePath()
        sn = f"{name}.sil"
        order.append(sn)
        glyphs[sn] = pen.glyph()
        metrics[sn] = (N * U + 60, 30)
        if INK not in pidx:
            pidx[INK] = len(palette)
            palette.append(INK)
        lay.append((sn, pidx[INK]))
        cols = {}
        for y in range(N):
            for x in range(N):
                if px[y, x, 3]:
                    cols.setdefault(tuple(int(v) for v in px[y, x, :3]), np.zeros((N, N), bool))[y, x] = True
        for k, (c, mask) in enumerate(cols.items()):
            ln = f"{name}.l{k}"
            pen = TTGlyphPen(None)
            for x, y, w, h in rects(mask):
                X0, X1 = 30 + x * U, 30 + (x + w) * U
                Y1 = (N - y) * U + base_y
                Y0 = (N - y - h) * U + base_y
                pen.moveTo((X0, Y0))
                pen.lineTo((X0, Y1))
                pen.lineTo((X1, Y1))
                pen.lineTo((X1, Y0))
                pen.closePath()
            order.append(ln)
            glyphs[ln] = pen.glyph()
            metrics[ln] = (N * U, 0)
            if c not in pidx:
                pidx[c] = len(palette)
                palette.append(c)
            lay.append((ln, pidx[c]))
        layers[name] = lay
        done.append(cp)

    fb = FontBuilder(1024, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    # En TrueType el borde izquierdo del dibujo se alinea con el "lsb": cada
    # capa tiene que llevar su propio xMin, si no los colores se corren
    glyf = fb.font["glyf"]
    for gn in order:
        gl = glyf[gn]
        if gl.numberOfContours:
            gl.recalcBounds(glyf)
            metrics[gn] = (metrics[gn][0], gl.xMin)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=900, descent=-250)
    fb.setupNameTable({"familyName": "ClubPx", "styleName": "Regular"})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-250, usWinAscent=900, usWinDescent=250)
    fb.setupPost()
    fb.setupCOLR(layers)
    fb.setupCPAL([[(r / 255, g / 255, b / 255, 1.0) for r, g, b in palette]])
    # emoji + FE0F también es nuestro (secuencia de variación por defecto)
    sub = cmap_format_14(14)
    sub.platformID, sub.platEncID, sub.language = 0, 5, 0xFF
    sub.cmap = {}
    sub.uvsDict = {0xFE0F: [(cp, None) for cp in done]}
    fb.font["cmap"].tables.append(sub)
    fb.font.flavor = "woff"
    buf = io.BytesIO()
    fb.font.save(buf)
    data = base64.b64encode(buf.getvalue()).decode()
    ranges = ",".join(f"U+{cp:X}" for cp in done + [0xFE0F])
    css = (
        "/* Generado por tools/club-emoji.py: no editar a mano */\n"
        "@font-face {\n"
        '  font-family: "ClubPx";\n'
        f'  src: url("data:font/woff;base64,{data}") format("woff");\n'
        f"  unicode-range: {ranges};\n"
        "  font-display: block;\n"
        "  font-weight: 100 900;\n"
        "  font-style: normal;\n"
        "}\n"
        "body.club-mode {\n"
        '  --display: "ClubPx", "Lilita One", "Inter", system-ui, sans-serif;\n'
        '  font-family: "ClubPx", "Inter", system-ui, sans-serif;\n'
        "}\n"
        'body.club-mode .club-logo__name, body.club-mode .cas-banner__box b, body.club-mode .cas-banner b { font-family: "ClubPx", "Lilita One", system-ui, sans-serif; }\n'
        "body.club-mode input, body.club-mode select, body.club-mode textarea, body.club-mode button { font-family: inherit; }\n"
    )
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(css)
    if os.environ.get("PREVIEW"):
        S = 4
        W = N * S + 6
        cols_n = 16
        sheet = Image.new("RGBA", (W * cols_n, W * ((len(done) + cols_n - 1) // cols_n)), (233, 214, 174, 255))
        for k, cp in enumerate(done):
            sheet.alpha_composite(Image.fromarray(pixel(cp)).resize((N * S, N * S), Image.NEAREST), ((k % cols_n) * W + 3, (k // cols_n) * W + 3))
        sheet.save(os.environ["PREVIEW"])
    print(f"listo: {len(done)} emojis, {len(buf.getvalue()) // 1024} KB de fuente → {OUT}")


main()
