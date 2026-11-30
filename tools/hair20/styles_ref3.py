# Tres peinados más (inspirados en formas que pidió el streamer, dibujo propio).
def L(x, s):
    return "." * x + s

STYLES = {}

# Bob con fleco recto, las puntas abiertas hacia afuera y dos pelitos parados
STYLES["hair_flip_bob"] = {0: [
    "",
    L(15, "#..#"),
    L(13, "#..##.#"),
    L(11, "#########"),
    L(10, "###hhh#####"),
    L(9,  "##hh####hh####"),
    L(8,  "##h############"),
    L(8,  "#s##x#x#x#x#x##"),
    L(8,  "#x##x#x#x#x#x##"),
    L(8,  "#x##x#s#s#s#s##"),
    L(8,  "##x##") + "." * 9 + "#x",
    L(8,  "#x##x") + "." * 9 + "x#",
    L(8,  "##x#x") + "." * 9 + "#x",
    L(8,  "##x##") + "." * 8 + "##x",
    L(7,  "##x##x") + "." * 8 + "#x#",
    L(7,  "#.#x#") + "." * 10 + "#.#",
    L(7,  "#..#") + "." * 12 + "#",
], 1: [
    "",
    L(15, "#..#"),
    L(13, "#..##.#"),
    L(11, "#########"),
    L(10, "###hhhh####"),
    L(9,  "##hh#####hh##"),
    L(8,  "##h#########h##"),
    L(8,  "#x##x##x##x##x#"),
    L(8,  "#x##x##x##x##x#"),
    L(8,  "##x##x##x##x##x"),
    L(8,  "#x##x##x##x##x#"),
    L(8,  "#x##x##x##x##x#"),
    L(8,  "##x##x##x##x##x"),
    L(8,  "##x##x##x##x##x"),
    L(7,  "##x##x##x##x##x##"),
    L(7,  "#.#x##x##x##x#.#"),
    L(7,  "#..#.#..#..#.#..#"),
]}
