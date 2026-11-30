# Monstruos de los biomas nuevos, pixel art "a mano" (mapas de letras, ver
# tools/pxmap.py). Miran a la izquierda; el cuadro 2 respira 1 px.
# Inspirados en los clásicos de los RPG japoneses, diseños propios.


def _put(rows, x, y, s):
    r = list(rows[y].ljust(x + len(s), "."))
    for k, ch in enumerate(s):
        if ch != " ":
            r[x + k] = ch
    rows[y] = "".join(r)


def _pat(rows, src, dst, pred):
    return ["".join(dst if (c == src and pred(x, y)) else c for x, c in enumerate(r)) for y, r in enumerate(rows)]


def _canvas(W, H):
    return ["." * W for _ in range(H)]


def _ell(rows, cx, cy, rx, ry, ch):
    for y in range(len(rows)):
        for x in range(len(rows[0])):
            if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0:
                _put(rows, x, y, ch)


def _line(rows, pts, ch):
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        for k in range(n + 1):
            x = round(x0 + (x1 - x0) * k / n)
            y = round(y0 + (y1 - y0) * k / n)
            if 0 <= y < len(rows) and 0 <= x < len(rows[0]):
                _put(rows, x, y, ch)


def _rect(rows, x0, y0, x1, y1, ch):
    for y in range(y0, y1 + 1):
        _put(rows, x0, y, ch * (x1 - x0 + 1))


def _blk(rows, x0, y0, x1, y1, ch, round_=True):
    """Bloque con borde interno oscuro (como piedras/placas encajadas)"""
    old = {(x, y): rows[y][x] for x in (x0, x1) for y in (y0, y1)}
    _rect(rows, x0, y0, x1, y1, ch)
    for x in range(x0, x1 + 1):
        _put(rows, x, y0, "#")
        _put(rows, x, y1, "#")
    for y in range(y0, y1 + 1):
        _put(rows, x0, y, "#")
        _put(rows, x1, y, "#")
    if round_:
        for x, y in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
            r = list(rows[y])
            r[x] = old[(x, y)]
            rows[y] = "".join(r)


# ════════════════════ slimes de cada bioma ════════════════════
SLIME = [
    "...........sssss........",
    ".........sssssssss......",
    "........sssssssssss.....",
    ".......sssssssssssss....",
    "......sssssssssssssss...",
    ".....sssssssssssssssss..",
    ".....ssYYYsssYYssssssss.",
    "....ssYYEYsssEYsssssssss",
    "....ssYYEYsssEYsssssssss",
    "....sssYYsssssssssssssss",
    "...sssssssssssssssssssss",
    "...ssmmmmmmssssssssssss.",
    "..sssmFmmFmmsssssssssss.",
    "..sssssmmmssssssssssssss",
    ".sssssssssssssssssssssss",
    "sssssssssssssssssssssss.",
    ".ss.sss.sssssssss.ss.ss.",
    "..s..s...s.....s...s....",
]
SLIME_PAL = {"Y": ("=", "#f0d050"), "E": ("=", "#1a1020"), "m": ("=", "#2a1020"), "F": ("=", "#f4eee0")}


def slime(name, col, top, extra, mod=None):
    rows = top + [r for r in SLIME]
    if mod:
        rows = mod(rows, len(top))
    pal = dict(SLIME_PAL)
    pal["s"] = col
    pal.update(extra)
    px_mon(name, rows, pal, pivot=len(top) + 7)


slime("slime_jungla", "#72c048", [
    "...........ll..ll.......",
    "..........llll.llll.....",
    ".........lllLlllLlll....",
    "...........ll.ll........",
    "............tt..........",
], {"l": "#3e9a3a", "L": ("l", -1), "t": "#7a5a2a", "v": "#3e8a32"},
    lambda r, o: _pat(r, "s", "v", lambda x, y: y > o + 4 and x in (20, 21) and y % 3 != 0))

slime("slime_arena", "#e0b874", [
    "..........qqq...........",
    ".........qqqqq..........",
], {"q": "#8a7a68", "d": ("s", -1), "D": ("s", 1)},
    lambda r, o: _pat(_pat(r, "s", "d", lambda x, y: (x * 7 + y * 13) % 11 == 0 and y > o + 2),
                      "s", "D", lambda x, y: (x * 5 + y * 3) % 13 == 0 and y > o + 1))

slime("slime_toxico", "#9a58d0", [
    "...................o....",
    "..............o...o.o...",
    ".............o.o...o....",
    "..............o.........",
], {"o": ("=", "#c8f070"), "g": ("=", "#b8e858")},
    lambda r, o: _pat(r, "s", "g", lambda x, y: y >= o + 13 and x in (3, 4, 10, 11, 12, 17)))

slime("slime_espora", "#d0a0e8", [
    ".........cccccc.........",
    ".......cccWccccWc.......",
    "......cWcccccccccc......",
    ".....cccccccWcccccc.....",
    "......n.n.n.n.n.n.......",
], {"c": "#b8484a", "n": ("=", "#e8dcc8"), "W": ("=", "#f0e8d8")})

slime("slime_cristal", "#74c8f0", [
    ".........k.....k........",
    "........kK....kKk.......",
    "....k...kKk..kKkk.......",
    "...kKk.kkKk..kKkk..k....",
    "...kKk.kkKkkkKkkk.kKk...",
], {"k": "#c0f0ff", "K": ("k", 2), "f": ("s", 1)},
    lambda r, o: _pat(r, "s", "f", lambda x, y: y > o + 3 and (x - y) % 7 == 0))


# ════════════════════ jungla ════════════════════
px_mon("mandragora", [
    ".......g.....g........",
    "......gg....ggg.......",
    "..g..ggg...gggg...g...",
    "..gg.gggg.ggggg..gg...",
    "...gggggggggggg.ggg...",
    "....gggggggggggggg....",
    "......ggggggggggg.....",
    "........##ggg##.......",
    ".......rrrr#g#rrr.....",
    ".a...rrrrrrrrrrrrr..b.",
    ".aa.rrrrrrrrrrrrrrr.b.",
    "..a.r##rr##rrrrrrrrbb.",
    "..aa#11#r#11#rrrrrrb..",
    "...a#1e#r#1e#rrrRrrb..",
    "...ar##rrr##rrrrRrr...",
    "....rrrrrrrrrrrrrRrr..",
    "....rr#######rrrrRrr..",
    "....r#mWmmmWm#rrrrrr..",
    "....r#mmmmmmm#rrrRrr..",
    "....rr#mmmmm#rrrRrr...",
    ".....rr#####rrrrrrr...",
    "......rrrrrrrrrrrr....",
    ".......rrrrrrrrrr.....",
    ".....l..lll..lll..l...",
    "....ll..ll....ll..ll..",
    "....l..ll......ll..l..",
    ".......l........l.....",
], {"g": "#5cb04a", "r": "#d8a868", "R": ("r", -1), "a": "#c89858", "b": "#b88848", "l": "#b88848",
    "1": ("=", "#f8e060"), "e": ("=", "#2a1020"), "m": ("=", "#6a1a2a"), "W": ("=", "#fff4e0")}, pivot=8)

px_mon("flor_carnivora", [
    "..........k...k...k...........",
    "........jjjjjjjjjjjjj.........",
    "......jjjjjJjjjJjjjjjjk.......",
    "....jjjjjjjjjjjjjjjjjjjj......",
    "...jjjJjjjjjjjJjjjjjjjjjjk....",
    "..jjjjjjjjjjjjjjjjjjjJjjjj....",
    ".jiiiiiiiiiiiiiiiijjjjjjjjj...",
    ".iWmmWmmWmmWmmWmmiijjjjjjjjk..",
    "..Wmm.Wm.Wm.Wm.Wmmiijjjjjjj...",
    "..mmmmmmmmmmmmmmmmmiijjjjjj...",
    "..mmmmmmmmmmmmmmmmmiijjjjjj...",
    "..Wmm.Wm.Wm.Wm.Wmmiijjjjjjj...",
    ".iWmmWmmWmmWmmWmmiijjjjjjjj...",
    ".jiiiiiiiiiiiiiiiijjjjjjjjj...",
    "..jjjjjjjjjjjjjjjjjjjjjjjj....",
    "....jjjjjJjjjjjjjJjjjjjj......",
    "......jjjjjjjjjjjjjjjj........",
    "..........jjjjjjjjj...........",
    "..............ss..............",
    "..............ss.....ll.......",
    "..lll.........ss....llll......",
    ".lllll........ss...lllll......",
    "..lllll.......sss.llll........",
    "....llll......ssslll..........",
    "......lll.....ss..............",
    "..............ss..............",
    "............ssssss............",
    "..........rrrrrrrrrr..........",
    ".........rrrRrrrrRrrr.........",
    "........rrr..r..r..rrr........",
], {"j": "#d8404a", "J": ("=", "#f8d870"), "i": "#f08a9a", "m": ("=", "#4a0a1a"), "W": ("=", "#fff8e8"),
    "k": "#6aa040", "s": "#4a9a3a", "l": "#5ab040", "r": "#6a5a3a", "R": ("r", -1)},
    pivot=18)

px_mon("lagarto", [
    "...........k.k.k..................",
    ".......ggggkkkkkkk................",
    ".....gggggggggggkkk...............",
    "...ggggggggggggggkk...............",
    "..gg#Wgggggggggggg................",
    ".ggg##ggggggggggggg...............",
    "gggggggggggggggggggk.k.k..........",
    "#mmmmmmmgggggggggggkkkkkkk.k......",
    ".WmWmmmgggggGggggGgggggggkkk......",
    "..bbbbbbggggGggggGggggGggggggk....",
    "...bbbbbbbggggggggggggGgggggggg...",
    "....bbbbbbbbbbbggggggggggggggggg..",
    ".....bbbbbbbbbbbbbbbbgggggggggggg.",
    "......gggbbbbbbbbbbbgggggg...gggg.",
    ".....gggg......ggggggggg.....ggg..",
    "....ggg........gggg..ggg......gg..",
    "...gggg.......gggg....ggg......g..",
    "..g.g.g......g.g.g...g.g.g........",
], {"g": "#4aa860", "G": ("g", -1), "b": "#e8d070", "k": "#f08a30", "m": ("=", "#7a1a2a"), "W": ("=", "#fff4d8")},
    pivot=13)


# ════════════════════ desierto ════════════════════
px_mon("escorpion", [
    "....................tttt..........",
    "..................ttttttt.........",
    ".................ttTttTttt........",
    "................WS......ttt.......",
    "...............SS........tt.......",
    "..............SS.........ttt......",
    "..........................tt......",
    "..........................Ttt.....",
    "...........................tt.....",
    "...........................tt.....",
    "..cc.......................tt.....",
    ".cccc..cc...........bbbbbbtt......",
    "cccc.ccccc...bbbbbbbbbbbbbbb......",
    "ccc..cc.cc.bbbbbbbbbbbbbbbbbb.....",
    ".cccccc...bbbbBbbbbBbbbbBbbbbb....",
    "..ccccc.cbb1bbBbbbbBbbbbBbbbbb....",
    "...ccccc.bbbbbBbbbbBbbbbBbbbb.....",
    "...........bbbbbbbbbbbbbbbbb......",
    "..........l.l..l...l..l..l........",
    ".........l..l..l...l...l..l.......",
    "........ll..l..ll..ll..ll..ll.....",
], {"t": "#d8903a", "T": ("t", -1), "S": ("=", "#5a2a6a"), "W": ("=", "#f0e0ff"), "c": "#e0a040", "b": "#d8903a",
    "B": ("b", -1), "l": "#b06a2a", "1": ("=", "#ff4a3a")}, pivot=11)

def _momia(f):
    R = _canvas(30, 47)
    # venda suelta que ondea detrás de la cabeza
    _line(R, [(16, 6), (21, 4 + f), (25, 6 - f), (28, 3)], "q")
    _line(R, [(16, 7), (21, 5 + f), (25, 7 - f)], "q")
    # brazo lejano
    _rect(R, 1, 22, 11, 24, "U")
    _put(R, 0, 23, "U")
    # piernas
    _rect(R, 11, 34, 15, 44, "w")
    _rect(R, 18, 34, 22, 44, "w")
    _rect(R, 9, 44, 15, 45, "w")
    _rect(R, 17, 44, 23, 45, "w")
    # torso jorobado
    _ell(R, 17, 25, 8, 11, "w")
    _rect(R, 11, 27, 23, 35, "w")
    # cuello y cabeza
    _rect(R, 11, 12, 15, 16, "w")
    _ell(R, 11, 8, 6, 6.5, "w")
    # cuencas y ojo que brilla
    _put(R, 7, 6, "###")
    _put(R, 6, 7, "##1##")
    _put(R, 7, 8, "###")
    _put(R, 12, 7, "##")
    _put(R, 12, 8, "#2")
    _put(R, 8, 11, "#####")
    # brazo cercano estirado
    _rect(R, 2, 18, 13, 20, "u")
    _put(R, 0, 18, "uu")
    _put(R, 0, 20, "u.u")
    # huecos rotos en las vendas
    _put(R, 19, 21, "DD")
    _put(R, 20, 22, "D")
    _put(R, 14, 30, "D")
    # venda colgando de la cintura
    _line(R, [(23, 33), (25, 37 + f), (24, 41)], "q")
    R = _pat(R, "w", "v", lambda x, y: (y + x // 5) % 3 == 0 and y > 4)
    R = _pat(R, "u", "V", lambda x, y: x % 3 == 0)
    R = _pat(R, "U", "Q", lambda x, y: x % 3 == 1)
    return R


MOMIA_PAL = {"w": "#e2d6b2", "v": ("w", -1), "u": "#e2d6b2", "V": ("u", -1), "U": "#b8aa88", "Q": ("U", -1),
             "q": "#cfc29c", "D": ("=", "#3a2a24"), "1": ("=", "#50f8c0"), "2": ("=", "#2a8a70")}
px_mon("momia", _momia(0), MOMIA_PAL, rows2=px_bob(_momia(1), 30))

px_mon("gusano", [
    "......WWWWWW..................",
    "....WWmmmmmmWW................",
    "...WmmmmmmmmmmW...............",
    "..WmmmmMMMMmmmmWuu............",
    "..WmmmMMMMMMmmmWuuuu..........",
    "..WmmmMMMMMMmmmWuuuuu.........",
    "..WmmmmMMMMmmmmWuuuuuu........",
    "...WmmmmmmmmmmWuuuuuuu........",
    "...uWWmmmmmmWWuUuuuuuu........",
    "....uuuWWWWWuuuUuuuuuu........",
    ".....uuuuuuuuuuUuuuuuu........",
    "......UUUUUUUUUUuuuuuu........",
    ".......uuuuuuuuuuuuuuu........",
    "........uuuuuuuuuuuuuuu.......",
    "........UUUUUUUUUUUUUUU.......",
    ".........uuuuuuuuuuuuuuu......",
    ".........uuuuuuuuuuuuuuu......",
    ".........UUUUUUUUUUUUUUU......",
    "..........uuuuuuuuuuuuuuu.....",
    "..........uuuuuuuuuuuuuuu.....",
    "..........UUUUUUUUUUUUUUU.....",
    "..........uuuuuuuuuuuuuuu.....",
    ".........aaauuuuuuuuuuuaaa....",
    "......aaaaaaaauuuuuuuaaaaaaa..",
    "...aaaaaaAaaaaaaaaaaaaaaAaaaa.",
    ".aaaaAaaaaaaaaaAaaaaaaaaaaaaaa",
    "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
], {"W": ("=", "#fff0d0"), "m": ("=", "#7a1a3a"), "M": ("=", "#3a0818"), "u": "#c88a70", "U": ("u", -1),
    "a": "#e8c27a", "A": ("a", -1)}, pivot=22)


# ════════════════════ pantano ════════════════════
px_mon("sapo", [
    ".....gggg.....gggg............",
    "....gW##gg...gW##gg...........",
    "....g#1e#g...g#1e#g...........",
    "....gg##gggggg##ggggg.........",
    "...gggggggggggggggggggg.......",
    "..ggggggggggggggggggggggg.....",
    ".gggggggggggggggggggGgggggg...",
    ".g###########ggggggGGggGgggg..",
    "..bbbbbbbbbbb#gggggggggGGgggg.",
    "..bbbbbbbbbbbbggGggggggggggggg",
    "...bbbbbbbbbbbgGGggggGggggggg.",
    "...bbbbbbbbbbbggggggGGgggggggg",
    "....bbbbbbbbbbggggggggggggggg.",
    "....ggbbbbbbbggggggggggggggg..",
    "...gggg..bbbgggg....gggggggg..",
    "..gg.gg.........ggggggggggg...",
    ".g.g.g.........g.g.g.g.g......",
], {"g": "#5a9a4a", "G": ("=", "#c8a040"), "b": "#d8d090", "W": ("=", "#ffffff"), "1": ("=", "#f0c020"), "e": ("=", "#1a1020")}, pivot=8)

px_mon("lodoso", [
    "...........u.....u...........",
    "..........uuu...uuu..........",
    "........uuuuuuuuuuuuu........",
    "......uuuuuuuuuuuuuuuuu......",
    ".....uuuUuuuuuuuuuuuuuuu.....",
    "....uuu##uuu##uuuuuuuuuuu....",
    "....uu#11#u#11#uuuuuUuuuuu...",
    "...uuu#11#u#11#uuuuuuuuuuu...",
    "...uuuu##uuu##uuuuuuuuuuuuu..",
    "...uuuuuuuuuuuuuuuuUuuuuuuu..",
    "..uuuuu#######uuuuuuuuuuuuu..",
    "..uuuu#mmmmmmm#uuuuuuuuuuuuu.",
    "..uuuuu#mmmmm#uuuuuuuUuuuuuu.",
    "..uuuuuu#####uuuuuuuuuuuuuuu.",
    "aauuuuuuuuuuuuuuuuuuuuuuuuuu.",
    "aaauuuuuuuuuUuuuuuuuuuuuuuuuu",
    ".aa.uuuuuuuuuuuuuuuuuuuuuuuuu",
    "....uuuuuuuuuuuuuuuuuuuuuuuuu",
    "...uuuuuuuuuuuuuuuuuuuuuuuuu.",
    "..UUuuuuuuuuuuuuuuuuuuuuuUUU.",
    ".UUUUUuuuuuuuuuuuuuuuuuUUUUU.",
    "UUUUUUUUUUUUUUUUUUUUUUUUUUUUU",
], {"u": "#7a6a4a", "U": ("u", -1), "1": ("=", "#e8f060"), "m": ("=", "#2a1a10"), "a": "#5a8a3a"}, pivot=13)

px_mon("libelula", [
    "........wwwwww.....wwwwww.......",
    "......wwwWwwwwww.wwwwwwwWww.....",
    ".......wwwwwwwwwwwwwwwwwww......",
    ".........wwwwwwwwwwwwww.........",
    "..hhh........ttttt..............",
    ".h#Wh.hhhhhtttttttttttttttttttT.",
    ".h##hhhhhhhttttttttTttTttTttttTT",
    "..hhh.hhhhhtttttttttttttttttttT.",
    "....mm.......ttttt..............",
    ".........wwwwwwwwwwwwww.........",
    ".......wwwwwwwwwwwwwwwwwww......",
    "......wwwWwwwwww.wwwwwwwWww.....",
    "........wwwwww.....wwwwww.......",
], {"w": "#a8e0f0", "W": ("w", 2), "h": "#3aa8a0", "t": "#3a8ac8", "T": ("t", -1), "m": ("=", "#2a1a30")},
    rows2=[
    "................................",
    "................................",
    "................................",
    "...........wwwwwwwwwwwww........",
    "..hhh....wwwwtwwwwwwwwwwww......",
    ".h#Wh.hhhhhtttttttttttttttttttT.",
    ".h##hhhhhhhttttttttTttTttTttttTT",
    "..hhh.hhhhhtttttttttttttttttttT.",
    "....mm...wwwwtwwwwwwwwwwww......",
    "...........wwwwwwwwwwwww........",
    "................................",
    "................................",
    "................................",
])


# ════════════════════ hongos ════════════════════
px_mon("hongo", [
    "........cccccccc........",
    ".....cccccNNcccccccc....",
    "...cccNNNccccccNNccccc..",
    "..ccccNNNcccccccNNNcccc.",
    ".cccccccccccNNcccccccccc",
    ".ccNNcccccccNNccccccNNcc",
    "ccNNNccccccccccccccNNNcc",
    "cccccccccccccccccccccccc",
    ".rrrrrrrrrrrrrrrrrrrrrr.",
    "...rrrrrrrrrrrrrrrrrr...",
    "......ffffffffffff......",
    ".....ff##ff##ffffff.....",
    ".....f#1#f#1#ffffff.....",
    ".....ff##ff##ffffFf.....",
    "....ffffffffffffffFf....",
    "....fff#mmm#ffffffFf....",
    "....ffff###fffffffFf....",
    "....ffffffffffffffFf....",
    "....fffffffffffffFFf....",
    ".....ffffffffffffFf.....",
    "......ff..fff..ff.......",
    ".....fff..fff..fff......",
], {"c": "#d83a4a", "N": ("=", "#fff2e6"), "r": "#e8cfc0", "f": "#f0e0c8", "F": ("f", -1),
    "1": ("=", "#2a1020"), "m": ("=", "#6a1a2a")}, pivot=10)

px_mon("polilla", [
    ".........w..............w.......",
    "..........w............w........",
    "....wwww...w....aaa...w..wwww...",
    "..wwwwwwww..w..aaaaa.w.wwwwwwww.",
    ".wwwOOwwwwwwwwaaaaaaawwwwwwOOwww",
    ".wwOooOwwwwwwwa#1a#1awwwwwOooOww",
    ".wwOooOwwwwwwwaaaaaaawwwwwOooOww",
    ".wwwOOwwwwwwwwwbbbbbwwwwwwwOOwww",
    "..wwwwwwwwwwwwwbBbBbwwwwwwwwwww.",
    "...wwwwwwwwwwwwbbbbbwwwwwwwwww..",
    ".....wwwwwwww..bBbBb..wwwwwww...",
    ".......wwww....bbbbb....wwww....",
    "................bbb.............",
], {"w": "#b89ad8", "O": ("=", "#3a2a5a"), "o": ("=", "#f8e070"), "a": "#e8e0d0", "b": "#c0a8e0",
    "B": ("b", -1), "1": ("=", "#2a1020")},
    rows2=[
    "................................",
    ".........w..............w.......",
    "..........w............w........",
    "...........w....aaa...w.........",
    "..........wwwwwaaaaawwwww.......",
    ".......wwwwOOwwaaaaawwOOwwww....",
    ".....wwwwwOooOwa#1a#1aOooOwwww..",
    "....wwwwwwOooOwaaaaaaaOooOwwwww.",
    "...wwwwwwwwOOwwwbbbbbwwOOwwwww..",
    ".....wwwwwwwwwwwbBbBbwwwwwwww...",
    "........wwwwwwwwbbbbbwwwwww.....",
    "................bBbBb...........",
    "................bbbbb...........",
    ".................bbb............",
])

CARACOL = [
    "..t...t.........................",
    "..t...t.........ssssss..........",
    "..tW..tW......sssSSSSsss........",
    "...t...t....ssSSssssssSSss......",
    "...t...t...sSSssSSSSSssSss......",
    "...vvvvvv.ssSssSssssSssSsss.....",
    "..vvvvvvvvsSsSssSSSssSssSss.....",
    "..v#1vvvvvsSsSsSsssSsSssSss.....",
    "..vvvvvvvvsSsSssSSSssSssSss.....",
    "..vvvvvvvvssSssSssssSssSsss.....",
    "...mvvvvvvvsSSssSSSSssSSss......",
    "....vvvvvvvvsSSssssssSSss.......",
    ".....vvvvvvvvvsSSSSSSss.........",
    "......vvvvvvvvvvvvvvvvvvvvvvv...",
    ".....vvvvvvvvvvvvvvvvvvvvvvvvvv.",
    "....VVVVVVVVVVVVVVVVVVVVVVVVVVVV",
]
for x, y in ((15, 0), (20, 0), (11, 3), (25, 3), (27, 7), (26, 10), (9, 9)):
    _put(CARACOL, x, y, "k")
_put(CARACOL, 2, 10, "mFmF")
_put(CARACOL, 2, 11, "mmm")
px_mon("caracol", CARACOL, {"s": "#a8643a", "S": ("s", -2), "v": "#4a6a8a", "V": ("v", -1), "t": "#4a6a8a", "W": ("=", "#f8f070"),
    "1": ("=", "#e8d050"), "m": ("=", "#1a1020"), "F": ("=", "#f0ead8"), "k": "#e8dcc0"}, pivot=13)


# ════════════════════ cristal ════════════════════
def _golem():
    R = _canvas(40, 44)
    # cristales de la espalda (detrás de todo)
    for x, y, h in ((27, 1, 8), (31, 3, 7), (23, 3, 5), (35, 6, 5)):
        for k in range(h):
            w = 1 if k < 2 else 2 if k < h - 1 else 3
            _put(R, x - w // 2, y + k, ("C" if k < h // 2 else "c") * w + "k")
    _blk(R, 28, 13, 37, 29, "S")        # brazo lejano
    _blk(R, 28, 28, 38, 34, "S")        # puño lejano
    _blk(R, 10, 32, 17, 42, "s")        # pierna cercana
    _blk(R, 21, 32, 28, 42, "S")        # pierna lejana
    _blk(R, 8, 40, 18, 43, "s")
    _blk(R, 20, 40, 30, 43, "S")
    _blk(R, 9, 11, 31, 33, "t")         # torso
    _blk(R, 26, 9, 37, 17, "s")         # hombro lejano
    _blk(R, 2, 10, 15, 20, "s")         # hombro cercano
    _blk(R, 2, 19, 10, 30, "s")         # brazo cercano
    _blk(R, 0, 29, 11, 36, "s")         # puño cercano
    _blk(R, 13, 3, 24, 13, "s")         # cabeza (delante, mirando a la izq.)
    _put(R, 13, 6, "#########")
    _put(R, 14, 7, "11")
    _put(R, 18, 7, "11")
    _put(R, 13, 8, "#########")
    _put(R, 14, 11, "#s#s#s#")
    # núcleo de cuarzo en el pecho
    _put(R, 18, 18, "kCk")
    _put(R, 17, 19, "kCCck")
    _put(R, 17, 20, "kCcck")
    _put(R, 18, 21, "kck")
    _put(R, 19, 22, "k")
    # grietas y cristalitos en hombros
    _put(R, 4, 9, "c")
    _put(R, 5, 8, "Cc")
    _put(R, 6, 7, "C")
    _put(R, 9, 9, "cC")
    _put(R, 10, 8, "C")
    _put(R, 29, 7, "cC")
    _put(R, 30, 6, "C")
    _line(R, [(24, 24), (26, 27), (25, 30)], "#")
    _line(R, [(5, 23), (7, 25)], "#")
    _put(R, 12, 36, "#")
    _put(R, 13, 37, "#")
    # manchas de luz en las piedras
    for x, y in ((4, 12), (5, 12), (16, 6), (17, 6), (11, 13), (12, 13), (4, 31), (5, 31), (12, 34)):
        _put(R, x, y, "H")
    return R


px_mon("golem_cuarzo", _golem(), {"s": "#a09490", "S": "#7a6e70", "t": "#8a7e7c", "H": ("s", 2),
                                  "c": "#f0a0d8", "C": ("c", 2), "k": ("c", -1), "1": ("=", "#ffb870")},
       pivot=30)

px_mon("espiritu_cristal", [
    ".........k..........",
    "........kKk.........",
    "...k....kKk....k....",
    "...kk..kkKkk..kk....",
    "....kkkkkKkkkkk.....",
    "....kkKkkkkkkKkk....",
    "...kkkkkkkkkkkkkk...",
    "...kk#1kk#1kkkkkk...",
    "...kk##kk##kkkkkk...",
    "....kkkkkkkkkkkkk...",
    ".....kkkkkkkkkkk....",
    "......aaaaaaaaa.....",
    ".......aaaaaaa......",
    "........aaaaa.......",
    ".........aaa........",
    "..........a.........",
    "........a...a.......",
    ".......a.....a......",
], {"k": "#8ad8f8", "K": ("k", 2), "a": "#c0a0f8", "1": ("=", "#ffffff")}, pivot=11)


# ════════════════════ abismo ════════════════════
px_mon("sombra", [
    "........aaaaaaa.........",
    "......aaaaaaaaaaa.......",
    ".....aaaaaaaaaaaaa......",
    "....aaaaaaaaaaaaaaa.....",
    "...aa#aaaaaaaaaaaaaa....",
    "...a#11#a#11aaaaaaaa....",
    "...aa#aaaaaaaaaaaaaa....",
    "...aaaa#11#aaaaaaaaaa...",
    "...aaaaaaaaaaaaaaaaaa...",
    "...aaWmWmWmaaaaaaaaaa...",
    "..aaammmmmmaaaaaaaaaa...",
    "hhaaaaaaaaaaaaaaaaaaaaa.",
    "hhhaaaaaaaaaaaaaaaaaaaa.",
    ".hh.aaaaaaaaaaaaaaaaaaaa",
    "....aaaaaaaaaaaaaaaaaaaa",
    "....aaaaaaaaaaaaaaaaaaaa",
    "...aaaaaaaaaaaaaaaaaaaaa",
    "...aaaaaaaaaaaaaaaaaaaa.",
    "...aaaaaaaaaaaaaaaaaaaa.",
    "....aaa.aaaaaaa.aaaaaa..",
    "....aa...aaaaa...aaaa...",
    ".....a....aaa.....aa....",
    "...........a............",
], {"a": "#4a3a6a", "h": "#4a3a6a", "1": ("=", "#80f070"), "m": ("=", "#100818"), "W": ("=", "#e8e0f0")}, pivot=11)

px_mon("ojo", [
    "..........######..........",
    "........##wwwwww##........",
    ".......#wwwwwwwwwww#......",
    "......#wwwwwwwwwwwwww#....",
    ".....#wwwwvwwwwwwwwwww#...",
    "....#wwwiiiiiwwwvwwwwww#..",
    "....#wwiiiiiiiwwwwwvwwww#.",
    "...#wwiiip#piiiwwwwwwwww#.",
    "...#wwiip###piiwwwwwvwww#.",
    "...#wwiip#W#piiwwwwwwwww#.",
    "...#wwiip###piiwwwvwwwww#.",
    "...#wwwiip#piiwwwwwwwwww#.",
    "....#wwiiiiiiiwwwwwwvww#..",
    "....#wwwiiiiiwwwwwwwwww#..",
    ".....#wwwwwwwwwwwvwwww#...",
    "......#wwwwwvwwwwwwww#....",
    ".......##wwwwwwwwww##.....",
    ".......t.##########.t.....",
    "......tt..t..tt..t..tt....",
    ".....t...tt..t...tt...t...",
    "....t....t...t....t....t..",
    "........t....t.....t......",
], {"w": "#efe6dc", "v": ("=", "#c8445a"), "i": "#7a3ab8", "p": ("i", -2), "W": ("=", "#ffffff"), "t": "#c8445a"}, pivot=17)

def _arana(lift):
    R = _canvas(34, 22)
    # patas de atrás (lejanas, más oscuras)
    _line(R, [(13, 11), (17, 3 + lift), (22, 20)], "L")
    _line(R, [(15, 12), (25, 3 + lift), (31, 20)], "L")
    _ell(R, 23, 10, 9, 6.5, "a")
    _ell(R, 12, 13, 5.5, 4, "h")
    _ell(R, 7, 13, 4, 3.5, "h")
    # marca de calavera en el abdomen
    _put(R, 22, 7, "AAA")
    _put(R, 21, 8, "AAAAA")
    _put(R, 21, 9, "A#A#A")
    _put(R, 22, 10, "AAA")
    _put(R, 22, 11, "A A")
    _put(R, 26, 6, "q")
    _put(R, 27, 7, "q")
    # patas de adelante
    _line(R, [(10, 13), (7, 5 - lift), (2, 20)], "l")
    _line(R, [(12, 15), (14, 8 - lift), (11, 20)], "l")
    _line(R, [(14, 15), (19, 9 - lift), (24, 21)], "l")
    # ojos y colmillos
    _put(R, 4, 11, "1 1")
    _put(R, 3, 12, "1")
    _put(R, 4, 16, "W W")
    return R


px_mon("arana", _arana(0), {"a": "#3a2a50", "A": ("=", "#d83a6a"), "q": ("a", 2), "h": "#4a3a60",
                           "1": ("=", "#ff4a5a"), "W": ("=", "#f0e8f0"), "L": "#2e2240", "l": "#5a4a70"},
       rows2=_arana(1))


# ════════════════════ ruinas ════════════════════
def _armadura(f):
    R = _canvas(30, 47)
    # penacho
    _line(R, [(14, 3), (17, 1), (21, 1), (24, 3 + f), (26, 6)], "r")
    _line(R, [(14, 4), (17, 2), (21, 2), (24, 4 + f)], "r")
    _line(R, [(15, 5), (20, 3), (23, 5 + f)], "R")
    # brazo lejano y escudo
    _blk(R, 21, 20, 25, 31, "n", False)
    _ell(R, 25, 27, 4, 6, "e")
    _put(R, 25, 24, "G")
    _put(R, 24, 25, "GGG")
    _put(R, 25, 26, "G")
    # piernas
    _blk(R, 9, 34, 14, 44, "m", False)
    _blk(R, 16, 34, 21, 44, "n", False)
    _rect(R, 7, 44, 14, 45, "m")
    _rect(R, 15, 44, 22, 45, "n")
    _put(R, 9, 38, "pppppp")
    _put(R, 16, 38, "PPPPPP")
    # tronco
    _blk(R, 8, 17, 21, 30, "m", True)
    _rect(R, 8, 30, 21, 31, "b")
    _put(R, 13, 30, "GG")
    _put(R, 13, 31, "GG")
    _blk(R, 7, 32, 22, 35, "m", False)
    _put(R, 11, 32, "#")
    _put(R, 11, 33, "#")
    _put(R, 15, 32, "#")
    _put(R, 15, 33, "#")
    _put(R, 19, 32, "#")
    _put(R, 19, 33, "#")
    # escudo de armas en el peto
    _put(R, 13, 20, "GG")
    _put(R, 11, 21, "GGGGGG")
    _put(R, 13, 22, "GG")
    _put(R, 13, 23, "GG")
    _put(R, 13, 24, "GG")
    _put(R, 10, 26, "HH")
    # yelmo
    _ell(R, 13, 10, 6, 6.5, "m")
    _rect(R, 8, 12, 18, 16, "m")
    _put(R, 7, 11, "###########")
    _put(R, 8, 11, "1")
    _put(R, 11, 11, "1")
    _put(R, 8, 13, "#")
    _put(R, 8, 14, "#.#.#".replace(".", "m"))
    _put(R, 10, 6, "HH")
    _put(R, 9, 7, "H")
    # hombreras
    _ell(R, 18, 18, 4.5, 3, "P")
    _ell(R, 7, 18, 4.5, 3.5, "p")
    _put(R, 5, 16, "HH")
    # brazo cercano con la espada
    _blk(R, 3, 20, 8, 30, "m", False)
    _rect(R, 2, 30, 8, 32, "n")
    _rect(R, 4, 28, 5, 33, "b")
    _rect(R, 1, 33, 8, 33, "G")
    _rect(R, 4, 34, 5, 46, "x")
    _put(R, 4, 34, "X")
    _put(R, 4, 35, "X")
    _put(R, 4, 36, "X")
    return R


ARM_PAL = {"m": "#8a96ac", "n": "#646e86", "p": "#9aa6bc", "P": "#737e96", "H": ("m", 2), "G": ("=", "#e0b850"),
           "b": "#6a3a24", "r": "#d83a3a", "R": ("r", -1), "e": "#3a4a8a", "x": "#c8d0e0", "X": ("x", 2),
           "1": ("=", "#68e0ff")}
px_mon("armadura", _armadura(0), ARM_PAL, rows2=px_bob(_armadura(1), 33))

px_mon("gargola", [
    "...............w.........w....",
    "..............ww........ww....",
    ".............www.......www....",
    "............wwww......wwww....",
    "...h...h...wwwww.....wwwww....",
    "...hh.hh..wwWwww....wwWwww....",
    "....ssss..wwWwwwwwwwwwWwww....",
    "...ssssss.wwWwwwwwwwwwWwww....",
    "..s#1ss#1swwWwwwwwwwwwWww.....",
    "..ssssssssswwwwwwwwwwwwww.....",
    "..sWmWmWsssswwwwwwwwwwww......",
    "...mmmmmssssssswwwwwwww.......",
    "....sssssssssssssswww.........",
    "...ssssssssssssssss...........",
    "..ss.ssssssSssssssss..........",
    ".ss..sssssSssssssssss.........",
    ".cc..sssssSsssssssssss..t.....",
    "......ssssssssssssssssttt.....",
    ".....ssss...sssssssss.........",
    "....sssss...ssssssss..........",
    "....c.c.c...c.c.c.............",
], {"s": "#8a9494", "S": ("s", -1), "w": "#6a7680", "W": ("w", -2), "h": "#c8c0a8", "c": "#5a6464",
    "t": "#6a7880", "1": ("=", "#ff9a3a"), "m": ("=", "#1a1020")}, pivot=12)
