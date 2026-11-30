/** Lo que comparten todos los juegos de las maquinitas */

export type Dir = "up" | "down" | "left" | "right";

export type ArcadeSound = "start" | "eat" | "power" | "ghost" | "die" | "level" | "bonus" | "life" | "over";

export interface ArcadeHooks {
  /** Se acabó la partida: puntos y segundos jugados */
  onOver(score: number, secs: number): void;
  /** Cambió el puntaje (para mostrarlo fuera del juego si hace falta) */
  onScore?(score: number): void;
  sound?(s: ArcadeSound): void;
}

/** Un juego ya corriendo en su lienzo */
export interface ArcadeGame {
  /** Dirección de las flechas / el control en pantalla (null = soltó) */
  setDir(d: Dir | null): void;
  /** Botón de acción (pausa) */
  action(): void;
  /** Los otros botones del tablero (2 a 5) y sus teclas, si el juego los usa */
  press?(k: number): void;
  pause(p: boolean): void;
  destroy(): void;
}

export type ArcadeFactory = (canvas: HTMLCanvasElement, hooks: ArcadeHooks, best: number) => ArcadeGame;

// ── letras de pixeles (3 × 5) para los marcadores dentro de los juegos ──
const FONT: Record<string, string> = {
  A: ".#.#.#####.##.#",
  B: "##.#.###.#.###.",
  C: ".###..#..#...##",
  D: "##.#.##.##.###.",
  E: "####..##.#..###",
  F: "####..##.#..#..",
  G: ".###..#.##.#.##",
  H: "#.##.#####.##.#",
  I: "###.#..#..#.###",
  J: "..#..#..##.#.#.",
  K: "#.##.###.#.##.#",
  L: "#..#..#..#..###",
  M: "#.########.##.#",
  N: "##.#.##.##.##.#",
  O: ".#.#.##.##.#.#.",
  P: "##.#.###.#..#..",
  Q: ".#.#.##.###..##",
  R: "##.#.###.#.##.#",
  S: ".###...#...###.",
  T: "###.#..#..#..#.",
  U: "#.##.##.##.####",
  V: "#.##.##.##.#.#.",
  W: "#.##.########.#",
  X: "#.##.#.#.#.##.#",
  Y: "#.##.#.#..#..#.",
  Z: "###..#.#.#..###",
  "0": "####.##.##.####",
  "1": ".#.##..#..#.###",
  "2": "##...#.#.#..###",
  "3": "##...#.#...###.",
  "4": "#.##.####..#..#",
  "5": "####..##...###.",
  "6": ".###..####.####",
  "7": "###..#.#..#..#.",
  "8": "####.#####.####",
  "9": "####.####..###.",
  "!": ".#..#..#.....#.",
  "¡": ".#.....#..#..#.",
  ":": "....#.....#....",
  ".": ".............#.",
  "-": "......###......",
  "×": "...#.#.#.#.#...",
  " ": "...............",
  _: "............###",
  "#": "#.####.####.#.#",
  "/": "..#..#.#.#..#..",
  "?": "##...#.#.....#.",
};

const strip = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

/** Ancho en pixeles de un texto */
export function textWidth(t: string): number {
  return strip(t).length * 4 - 1;
}

/** Escribe con las letras de pixeles (con sombrita) */
export function pixelText(g: CanvasRenderingContext2D, t: string, x: number, y: number, color: string, shadow: string | null = "#000000"): void {
  const s = strip(t);
  const draw = (ox: number, oy: number, c: string) => {
    g.fillStyle = c;
    for (let k = 0; k < s.length; k++) {
      const bits = FONT[s[k]] ?? FONT[" "];
      for (let i = 0; i < 15; i++) if (bits[i] === "#") g.fillRect(ox + k * 4 + (i % 3), oy + Math.floor(i / 3), 1, 1);
    }
  };
  if (shadow) draw(x + 1, y + 1, shadow);
  draw(x, y, color);
}

/** Dibuja un sprite de texto («.» = vacío) con su paleta */
export function sprite(g: CanvasRenderingContext2D, rows: readonly string[], x: number, y: number, pal: Record<string, string>, flip = false): void {
  const w = rows[0].length;
  for (let j = 0; j < rows.length; j++) {
    const r = rows[j];
    for (let i = 0; i < r.length; i++) {
      const c = pal[r[i]];
      if (!c) continue;
      g.fillStyle = c;
      g.fillRect(x + (flip ? w - 1 - i : i), y + j, 1, 1);
    }
  }
}
