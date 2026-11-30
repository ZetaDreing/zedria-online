/**
 * Gatomán: un gatito en un laberinto que se come hamburguesas mientras lo
 * persiguen cuatro ratones. El pescado dorado los asusta y entonces el gato
 * se los puede comer (vuelven a su casita como ojitos).
 *
 * Todo en casillas de 8 × 8 pixeles; el lienzo es de 168 × 190 y la página
 * lo agranda sin suavizar.
 */
import { pixelText, sprite, textWidth, type ArcadeGame, type ArcadeHooks, type Dir } from "./types";

const T = 8;
const TOP = 12; // marcador de arriba
// # pared · . hamburguesa · o pescado dorado · - puerta de la casita
// M casita de los ratones · P salida del gato · (espacio) camino vacío
const MAZE = [
  "#####################",
  "#.........#.........#",
  "#o##.####.#.####.##o#",
  "#...................#",
  "#.##.#.#######.#.##.#",
  "#....#....#....#....#",
  "####.###.###.###.####",
  "####.#.........#.####",
  "####.#.##---##.#.####",
  "    ..##MMMMM##..    ",
  "####.#.#######.#.####",
  "####.#.........#.####",
  "####.#.#######.#.####",
  "#.........#.........#",
  "#.##.####.#.####.##.#",
  "#o.#......P......#.o#",
  "##.#.#.#######.#.#.##",
  "#....#....#....#....#",
  "#.#######.#.#######.#",
  "#...................#",
  "#####################",
];
const COLS = MAZE[0].length;
const ROWS = MAZE.length;
export const GATOMAN_W = COLS * T;
export const GATOMAN_H = TOP + ROWS * T + 10;

const DIRS: Record<Dir, [number, number]> = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] };
const OPP: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };
const ORDER: Dir[] = ["up", "left", "down", "right"];

const DOOR = { x: 10, y: 8 };
const HOUSE = { x: 10, y: 9 };
const EXIT = { x: 10, y: 7 };
const START = { x: 10, y: 15 };
const BONUS_AT = { x: 10, y: 11 };

// ── pixel art ──
const CAT_PAL: Record<string, string> = { K: "#3a1e14", O: "#f39a3c", o: "#d6702a", W: "#fff4e2", P: "#f27a9a", E: "#2a1410", R: "#b8283c", Y: "#ffd34a" };
const CAT = [
  [
    ".K.......K.",
    "KOK.....KOK",
    "KOOKKKKKOOK",
    "KOOoOoOoOOK",
    "KOEEOOOEEOK",
    "KOEEOOOEEOK",
    "KWWOOPOOWWK",
    "KWWWKWKWWWK",
    ".KWWWWWWWK.",
    "..KKKKKKK..",
  ],
  [
    ".K.......K.",
    "KOK.....KOK",
    "KOOKKKKKOOK",
    "KOOoOoOoOOK",
    "KOEEOOOEEOK",
    "KOEEOOOEEOK",
    "KWWOOPOOWWK",
    "KWWKRRRKWWK",
    ".KWKRRRKWK.",
    "..KKKKKKK..",
  ],
];
const MOUSE = [
  [
    ".KKK...KKK.",
    "KGPGK.KGPGK",
    "KGPGKKKGPGK",
    ".KKGGGGGKK.",
    "..KGEGEGK..",
    "..KGGNGGK..",
    "..KBBBBBK..",
    ".KGGGGGGGKT",
    ".KGGGGGGGK.",
    "..KK...KK..",
  ],
  [
    ".KKK...KKK.",
    "KGPGK.KGPGK",
    "KGPGKKKGPGK",
    ".KKGGGGGKK.",
    "..KGEGEGK..",
    "..KGGNGGK..",
    "..KBBBBBK.T",
    ".KGGGGGGGK.",
    ".KGGGGGGGK.",
    "...KK.KK...",
  ],
];
const EYES = ["...........", "...........", "...........", "...........", "..WEW.WEW..", "..WWW.WWW..", "...........", "...........", "...........", "..........."];
const MICE = [
  { name: "Rufo", band: "#e04848" },
  { name: "Rosi", band: "#f07ab8" },
  { name: "Celi", band: "#4ad8e0" },
  { name: "Nacho", band: "#f0a040" },
];
const BURGER = [".BBB.", "BBsBB", "LLLLL", "PPPPP", ".BBB."];
const BURGER_PAL = { B: "#e8a33c", s: "#fff2c0", L: "#5ac84a", P: "#7a3a22" };
const FISH = ["...YYY.Y", ".YYEYYYY", "YYYYYYY.", ".yyyyyyy", "...yyy.y"];
const FISH_PAL = { Y: "#ffd34a", y: "#e09a24", E: "#2a1410" };
const BONUS: Array<{ name: string; pts: number; rows: string[]; pal: Record<string, string> }> = [
  { name: "LECHE", pts: 100, rows: [".WWWW.", "WBBBBW", "WWWWWW", "WBWWBW", "WWBBWW", "WWWWWW"], pal: { W: "#f4f4f4", B: "#4a8ae0" } },
  { name: "QUESO", pts: 300, rows: ["......YY", "....YYYY", "..YYYoYY", "YYYYYYYY", "YoYYYYoY", "YYYYYYYY"], pal: { Y: "#ffd34a", o: "#d89a20" } },
  { name: "PASTELITO", pts: 500, rows: ["...RR...", "..WWWW..", ".WWPWWW.", "WWWWWPWW", ".BBBBBB.", ".BbBbBB.", "..BBBB.."], pal: { R: "#e04848", W: "#fff4f6", P: "#f27a9a", B: "#c8843c", b: "#8a5226" } },
];

interface Mob {
  x: number; // casilla actual
  y: number;
  dir: Dir;
  prog: number; // 0..1 hacia la siguiente casilla
}
type MouseState = "house" | "exit" | "normal" | "eaten";
interface Mouse extends Mob {
  k: number;
  st: MouseState;
  release: number;
  fright: boolean;
}

/** Crea el juego en el lienzo */
export function createGatoman(canvas: HTMLCanvasElement, hooks: ArcadeHooks, best: number): ArcadeGame {
  canvas.width = GATOMAN_W;
  canvas.height = GATOMAN_H;
  const g = canvas.getContext("2d")!;
  g.imageSmoothingEnabled = false;

  // El laberinto dibujado una vez (paredes con orilla brillante y esquinas redondas)
  const wallsImg = document.createElement("canvas");
  const flashImg = document.createElement("canvas");
  const drawWalls = (c: HTMLCanvasElement, edge: string, mid: string, fill: string) => {
    c.width = GATOMAN_W;
    c.height = ROWS * T;
    const w = c.getContext("2d")!;
    const wall = (px: number, py: number) => {
      const tx = Math.floor(px / T);
      const ty = Math.floor(py / T);
      if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return MAZE[Math.max(0, Math.min(ROWS - 1, ty))][Math.max(0, Math.min(COLS - 1, tx))] === "#";
      return MAZE[ty][tx] === "#";
    };
    for (let py = 0; py < ROWS * T; py++)
      for (let px = 0; px < GATOMAN_W; px++) {
        if (!wall(px, py)) continue;
        let d = 9;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) if (!wall(px + dx, py + dy)) d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy)));
        w.fillStyle = d === 1 ? edge : d === 2 ? mid : fill;
        w.fillRect(px, py, 1, 1);
      }
    // puerta de la casita
    w.fillStyle = "#f7b6d2";
    for (let x = 9; x <= 11; x++) w.fillRect(x * T, DOOR.y * T + 3, T, 2);
  };
  drawWalls(wallsImg, "#8e78c8", "#5a4496", "#34245e");
  drawWalls(flashImg, "#ffffff", "#c8b8ff", "#5a4a8a");

  // ── estado ──
  let burgers = new Set<string>();
  let powers = new Set<string>();
  let total = 0;
  let score = 0;
  let lives = 3;
  let level = 1;
  let extraGiven = false;
  let eaten = 0;
  let mode: "scatter" | "chase" = "scatter";
  let modeT = 0;
  let modeIx = 0;
  let frightT = 0;
  let chain = 0;
  let phase: "ready" | "play" | "dying" | "clear" | "over" = "ready";
  let phaseT = 0;
  let paused = false;
  let want: Dir | null = null;
  let bonus: { k: number; t: number } | null = null;
  let bonusDone = 0;
  let popups: Array<{ x: number; y: number; t: number; txt: string }> = [];
  let tick = 0;
  let played = 0;
  let cat: Mob & { moving: boolean } = { ...START, dir: "left", prog: 0, moving: false };
  let mice: Mouse[] = [];
  const SCHEDULE = [7, 20, 7, 20, 5, 20, 5, Infinity];

  const isWall = (x: number, y: number, door: boolean) => {
    if (y === 9 && (x < 0 || x >= COLS)) return false; // túnel
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;
    const c = MAZE[y][x];
    return c === "#" || (c === "-" && !door);
  };
  const wrap = (m: Mob) => {
    if (m.x < -1) m.x = COLS;
    if (m.x > COLS) m.x = -1;
  };
  const posOf = (m: Mob): [number, number] => {
    const [dx, dy] = DIRS[m.dir];
    return [m.x + dx * m.prog, m.y + dy * m.prog];
  };

  const fillMaze = () => {
    burgers = new Set();
    powers = new Set();
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        if (MAZE[y][x] === ".") burgers.add(`${x},${y}`);
        if (MAZE[y][x] === "o") powers.add(`${x},${y}`);
      }
    total = burgers.size + powers.size;
    eaten = 0;
    bonusDone = 0;
  };
  const resetActors = () => {
    cat = { ...START, dir: "left", prog: 0, moving: false };
    want = null;
    mice = [
      { k: 0, x: EXIT.x, y: EXIT.y, dir: "left", prog: 0, st: "normal", release: 0, fright: false },
      { k: 1, x: 10, y: 9, dir: "up", prog: 0, st: "house", release: 1.5, fright: false },
      { k: 2, x: 9, y: 9, dir: "up", prog: 0, st: "house", release: 4.5, fright: false },
      { k: 3, x: 11, y: 9, dir: "up", prog: 0, st: "house", release: 7.5, fright: false },
    ];
    mode = "scatter";
    modeT = 0;
    modeIx = 0;
    frightT = 0;
    bonus = null;
    phase = "ready";
    phaseT = 0;
  };
  fillMaze();
  resetActors();
  hooks.sound?.("start");

  const speed = {
    cat: () => Math.min(9, 7.2 + (level - 1) * 0.3),
    mouse: () => Math.min(8.8, 6.6 + (level - 1) * 0.35),
    fright: () => 4.4,
    tunnel: () => 3.8,
    eaten: () => 15,
  };
  const frightDur = () => Math.max(2, 7.5 - (level - 1));

  const addScore = (n: number, at?: [number, number], txt?: string) => {
    score += n;
    if (!extraGiven && score >= 10000) {
      extraGiven = true;
      lives++;
      hooks.sound?.("life");
    }
    if (at && txt) popups.push({ x: at[0], y: at[1], t: 1, txt });
    hooks.onScore?.(score);
  };

  // ── el gato ──
  const moveCat = (dist: number) => {
    // dar la vuelta se puede en cualquier momento
    if (want && want === OPP[cat.dir] && cat.prog > 0) {
      const [dx, dy] = DIRS[cat.dir];
      cat.x += dx;
      cat.y += dy;
      wrap(cat);
      cat.prog = 1 - cat.prog;
      cat.dir = want;
    }
    let guard = 0;
    while (dist > 0 && guard++ < 6) {
      if (cat.prog === 0) {
        // en el centro de la casilla: ¿puede dar la vuelta hacia donde quiere?
        if (want) {
          const [wx, wy] = DIRS[want];
          if (!isWall(cat.x + wx, cat.y + wy, false)) cat.dir = want;
        }
        const [dx, dy] = DIRS[cat.dir];
        if (isWall(cat.x + dx, cat.y + dy, false)) {
          cat.moving = false;
          return;
        }
      }
      cat.moving = true;
      const step = Math.min(dist, 1 - cat.prog);
      cat.prog += step;
      dist -= step;
      if (cat.prog >= 1 - 1e-9) {
        const [dx, dy] = DIRS[cat.dir];
        cat.x += dx;
        cat.y += dy;
        cat.prog = 0;
        wrap(cat);
        eatAt(cat.x, cat.y);
      }
    }
  };
  const eatAt = (x: number, y: number) => {
    const k = `${x},${y}`;
    if (burgers.delete(k)) {
      addScore(10);
      eaten++;
      hooks.sound?.("eat");
    } else if (powers.delete(k)) {
      addScore(50);
      eaten++;
      frightT = frightDur();
      chain = 0;
      hooks.sound?.("power");
      for (const m of mice) {
        if (m.st === "normal" || m.st === "house" || m.st === "exit") m.fright = true;
        if (m.st === "normal" && m.prog > 0) reverse(m);
      }
    } else return;
    // fruta de premio a las 60 y 140 comidas
    if ((eaten === 60 && bonusDone === 0) || (eaten === 140 && bonusDone === 1)) {
      bonusDone++;
      bonus = { k: Math.min(BONUS.length - 1, level - 1), t: 9 };
    }
    if (eaten >= total) {
      phase = "clear";
      phaseT = 0;
      hooks.sound?.("level");
    }
  };

  // ── los ratones ──
  const reverse = (m: Mouse) => {
    const [dx, dy] = DIRS[m.dir];
    m.x += dx;
    m.y += dy;
    wrap(m);
    m.prog = 1 - m.prog;
    m.dir = OPP[m.dir];
  };
  const targetOf = (m: Mouse): [number, number] => {
    if (m.st === "eaten") return [HOUSE.x, HOUSE.y];
    if (m.st === "exit") return [EXIT.x, EXIT.y];
    const corners: Array<[number, number]> = [
      [COLS - 2, -2],
      [1, -2],
      [COLS - 1, ROWS + 1],
      [0, ROWS + 1],
    ];
    if (mode === "scatter") return corners[m.k];
    const [cd0, cd1] = DIRS[cat.dir];
    if (m.k === 0) return [cat.x, cat.y];
    if (m.k === 1) return [cat.x + cd0 * 4, cat.y + cd1 * 4];
    if (m.k === 2) {
      const r = mice[0];
      const ax = cat.x + cd0 * 2;
      const ay = cat.y + cd1 * 2;
      return [ax * 2 - r.x, ay * 2 - r.y];
    }
    const d = Math.hypot(cat.x - m.x, cat.y - m.y);
    return d > 8 ? [cat.x, cat.y] : corners[3];
  };
  const chooseDir = (m: Mouse) => {
    const door = m.st === "exit" || m.st === "eaten";
    const opts = ORDER.filter((d) => d !== OPP[m.dir] && !isWall(m.x + DIRS[d][0], m.y + DIRS[d][1], door));
    if (!opts.length) {
      m.dir = OPP[m.dir];
      return;
    }
    if (m.fright && m.st === "normal") {
      m.dir = opts[Math.floor(Math.random() * opts.length)];
      return;
    }
    const [tx, ty] = targetOf(m);
    let best = opts[0];
    let bd = Infinity;
    for (const d of opts) {
      const nx = m.x + DIRS[d][0];
      const ny = m.y + DIRS[d][1];
      const dd = (nx - tx) ** 2 + (ny - ty) ** 2;
      if (dd < bd) {
        bd = dd;
        best = d;
      }
    }
    m.dir = best;
  };
  const moveMouse = (m: Mouse, dt: number) => {
    if (m.st === "house") {
      m.release -= dt;
      if (m.release <= 0) {
        m.st = "exit";
        m.prog = 0;
      }
      return;
    }
    const inTunnel = m.y === 9 && (m.x < 4 || m.x > COLS - 5);
    let sp = m.st === "eaten" ? speed.eaten() : m.fright ? speed.fright() : inTunnel ? speed.tunnel() : speed.mouse();
    if (m.st === "exit") sp = speed.fright();
    let dist = sp * dt;
    let guard = 0;
    while (dist > 0 && guard++ < 8) {
      if (m.prog === 0) {
        // llegó a donde iba
        if (m.st === "exit" && m.x === EXIT.x && m.y === EXIT.y) {
          m.st = "normal";
          m.dir = "left";
        } else if (m.st === "eaten" && m.x === HOUSE.x && m.y === HOUSE.y) {
          m.st = "exit";
          m.fright = false;
        }
        chooseDir(m);
        const [dx, dy] = DIRS[m.dir];
        if (isWall(m.x + dx, m.y + dy, m.st !== "normal")) return;
      }
      const step = Math.min(dist, 1 - m.prog);
      m.prog += step;
      dist -= step;
      if (m.prog >= 1 - 1e-9) {
        const [dx, dy] = DIRS[m.dir];
        m.x += dx;
        m.y += dy;
        m.prog = 0;
        wrap(m);
      }
    }
  };

  // ── un paso de juego ──
  const step = (dt: number) => {
    tick += dt;
    for (const p of popups) p.t -= dt;
    popups = popups.filter((p) => p.t > 0);
    phaseT += dt;
    if (phase === "ready") {
      if (phaseT > 2) {
        phase = "play";
        phaseT = 0;
      }
      return;
    }
    if (phase === "dying") {
      if (phaseT > 1.8) {
        if (lives <= 0) {
          phase = "over";
          phaseT = 0;
          hooks.sound?.("over");
          hooks.onOver(score, Math.round(played));
        } else resetActors();
      }
      return;
    }
    if (phase === "clear") {
      if (phaseT > 2) {
        level++;
        fillMaze();
        resetActors();
      }
      return;
    }
    if (phase !== "play") return;
    played += dt;
    // turnos de esconderse / perseguir (el susto los detiene)
    if (frightT > 0) {
      frightT -= dt;
      if (frightT <= 0) for (const m of mice) m.fright = false;
    } else {
      modeT += dt;
      if (modeT > SCHEDULE[modeIx]) {
        modeT = 0;
        modeIx = Math.min(SCHEDULE.length - 1, modeIx + 1);
        mode = mode === "scatter" ? "chase" : "scatter";
        for (const m of mice) if (m.st === "normal" && m.prog > 0) reverse(m);
      }
    }
    moveCat(speed.cat() * dt);
    for (const m of mice) moveMouse(m, dt);
    if (bonus) {
      bonus.t -= dt;
      if (bonus.t <= 0) bonus = null;
      else if (cat.x === BONUS_AT.x && cat.y === BONUS_AT.y) {
        const b = BONUS[bonus.k];
        const pts = b.pts + Math.max(0, level - 3) * 200;
        addScore(pts, [BONUS_AT.x, BONUS_AT.y], String(pts));
        hooks.sound?.("bonus");
        bonus = null;
      }
    }
    // choques
    const [cx, cy] = posOf(cat);
    for (const m of mice) {
      if (m.st === "house" || m.st === "eaten") continue;
      const [mx, my] = posOf(m);
      if (Math.abs(mx - cx) + Math.abs(my - cy) > 0.7) continue;
      if (m.fright) {
        chain++;
        const pts = 100 * 2 ** chain;
        addScore(pts, [mx, my], String(pts));
        m.st = "eaten";
        m.fright = false;
        hooks.sound?.("ghost");
      } else {
        lives--;
        phase = "dying";
        phaseT = 0;
        hooks.sound?.("die");
        return;
      }
    }
  };

  // ── dibujo ──
  const px = (v: number) => Math.round(v * T);
  const draw = () => {
    g.fillStyle = "#120a22";
    g.fillRect(0, 0, GATOMAN_W, GATOMAN_H);
    const flash = phase === "clear" && Math.floor(phaseT * 6) % 2 === 1;
    g.drawImage(flash ? flashImg : wallsImg, 0, TOP);
    // hamburguesas y pescados
    for (const k of burgers) {
      const [x, y] = k.split(",").map(Number);
      sprite(g, BURGER, x * T + 1, TOP + y * T + 1, BURGER_PAL);
    }
    if (Math.floor(tick * 4) % 2 === 0 || phase !== "play")
      for (const k of powers) {
        const [x, y] = k.split(",").map(Number);
        sprite(g, FISH, x * T, TOP + y * T + 1, FISH_PAL);
      }
    if (bonus) {
      const b = BONUS[bonus.k];
      sprite(g, b.rows, BONUS_AT.x * T + (T - b.rows[0].length) / 2, TOP + BONUS_AT.y * T + (T - b.rows.length) / 2, b.pal);
    }
    // ratones
    if (phase !== "dying" || phaseT < 0.6)
      for (const m of mice) {
        let [mx, my] = posOf(m);
        if (m.st === "house") my += Math.sin(tick * 6 + m.k) * 0.15;
        const sx = px(mx) - 1;
        const sy = TOP + px(my) - 1;
        if (m.st === "eaten") {
          sprite(g, EYES, sx, sy, { W: "#ffffff", E: "#2a3a8a" });
          continue;
        }
        const f = Math.floor(tick * 8) % 2;
        const ending = frightT < 2 && Math.floor(tick * 8) % 2 === 0;
        const pal = m.fright
          ? { K: "#101848", G: ending ? "#f4f4f4" : "#3a4ad8", P: ending ? "#f27a9a" : "#6a7aff", E: "#ffffff", N: "#ffffff", B: ending ? "#f4f4f4" : "#3a4ad8", T: "#6a7aff" }
          : { K: "#2a2430", G: "#a8a4b4", P: "#f4a6c0", E: "#1a1420", N: "#f27a9a", B: MICE[m.k].band, T: "#f4a6c0" };
        sprite(g, MOUSE[f], sx, sy, pal, m.dir === "left");
      }
    // el gato
    {
      const [x, y] = posOf(cat);
      const sx = px(x) - 1;
      const sy = TOP + px(y) - 1;
      if (phase === "dying") {
        // se marea: gira los ojos y se aplasta
        const t = Math.min(1, phaseT / 1.4);
        const h = Math.max(1, Math.round(10 * (1 - t)));
        g.save();
        g.translate(sx, sy + (10 - h));
        g.scale(1, h / 10);
        sprite(g, CAT[0], 0, 0, { ...CAT_PAL, E: "#ffffff" });
        g.restore();
        if (t < 1) for (let k = 0; k < 3; k++) {
          const a = phaseT * 6 + (k * Math.PI * 2) / 3;
          g.fillStyle = "#ffd34a";
          g.fillRect(Math.round(sx + 5 + Math.cos(a) * 6), Math.round(sy - 2 + Math.sin(a) * 2), 1, 1);
        }
      } else {
        const open = cat.moving && Math.floor(tick * 10) % 2 === 1;
        sprite(g, CAT[open ? 1 : 0], sx, sy, CAT_PAL);
        // pupilas: miran hacia donde va
        const [dx, dy] = DIRS[cat.dir];
        g.fillStyle = "#ffffff";
        for (const ex of [2, 7]) g.fillRect(sx + ex + (dx > 0 ? 1 : 0), sy + 4 + (dy > 0 ? 1 : 0), 1, 1);
      }
    }
    // puntos que salen al comer
    for (const p of popups) pixelText(g, p.txt, Math.round(p.x * T + 4 - textWidth(p.txt) / 2), Math.round(TOP + p.y * T - (1 - p.t) * 6), "#9af0ff");
    // marcador
    pixelText(g, `PUNTOS ${score}`, 2, 3, "#fbe3b8");
    const rec = `RECORD ${Math.max(best, score)}`;
    pixelText(g, rec, GATOMAN_W - textWidth(rec) - 2, 3, "#f08a3c");
    // vidas y nivel abajo
    for (let k = 0; k < Math.min(lives, 5); k++) {
      g.save();
      g.translate(2 + k * 9, TOP + ROWS * T + 1);
      g.scale(0.7, 0.7);
      sprite(g, CAT[0], 0, 0, CAT_PAL);
      g.restore();
    }
    const lv = `NIVEL ${level}`;
    pixelText(g, lv, GATOMAN_W - textWidth(lv) - 2, TOP + ROWS * T + 3, "#d88cff");
    // carteles
    const banner = (t: string, c: string) => pixelText(g, t, Math.round((GATOMAN_W - textWidth(t)) / 2), TOP + 11 * T + 2, c);
    if (phase === "ready") banner("¡LISTO!", "#ffd34a");
    if (phase === "over") {
      g.fillStyle = "rgba(10, 4, 20, 0.6)";
      g.fillRect(0, TOP + 9 * T, GATOMAN_W, 4 * T);
      pixelText(g, "FIN DEL JUEGO", Math.round((GATOMAN_W - textWidth("FIN DEL JUEGO")) / 2), TOP + 10 * T, "#ff6a8a");
    }
    if (paused && phase !== "over") {
      g.fillStyle = "rgba(10, 4, 20, 0.6)";
      g.fillRect(0, TOP + 9 * T, GATOMAN_W, 4 * T);
      banner("PAUSA", "#ffffff");
    }
  };

  // ── ciclo ──
  let last = performance.now();
  let acc = 0;
  let raf = 0;
  let alive = true;
  const loop = (now: number) => {
    if (!alive) return;
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    const h = 1 / 120;
    while (acc >= h) {
      if (!paused) step(h);
      acc -= h;
    }
    draw();
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    setDir(d) {
      if (d) want = d;
    },
    action() {
      if (phase !== "over") paused = !paused;
    },
    pause(p) {
      if (phase !== "over") paused = p;
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
    },
  };
}

// ── para la pantalla de inicio y el letrero de la maquinita ──
/** Desfile: el gato persigue a los ratones de lado a lado (y luego al revés, asustados) */
export function gatomanParade(g: CanvasRenderingContext2D, t: number, y: number, w: number): void {
  const span = w + 90;
  const back = Math.floor(t / 6) % 2 === 1;
  const p = ((t % 6) / 6) * span - 45;
  const x = back ? w - p : p;
  const dir = back ? -1 : 1;
  const f = Math.floor(t * 8) % 2;
  // hamburguesas por comer delante del gato
  for (let k = 0; k < 12; k++) {
    const bx = k * 14 + 4;
    if (back ? bx < x : bx > x) sprite(g, BURGER, bx, y + 3, BURGER_PAL);
  }
  sprite(g, CAT[f], Math.round(x), y, CAT_PAL, back);
  for (let k = 0; k < 4; k++) {
    const mx = Math.round(x + dir * (16 + k * 13));
    const pal = back
      ? { K: "#101848", G: "#3a4ad8", P: "#6a7aff", E: "#ffffff", N: "#ffffff", B: "#3a4ad8", T: "#6a7aff" }
      : { K: "#2a2430", G: "#a8a4b4", P: "#f4a6c0", E: "#1a1420", N: "#f27a9a", B: MICE[k].band, T: "#f4a6c0" };
    sprite(g, MOUSE[f], mx, y, pal, !back);
  }
}

/** Letrero de arriba de la maquinita (lienzo de 168 × 30) */
export function gatomanMarquee(g: CanvasRenderingContext2D, t: number): void {
  g.fillStyle = "#1a0e2c";
  g.fillRect(0, 0, 168, 30);
  const f = Math.floor(t * 3) % 2;
  g.save();
  g.translate(6, 4);
  g.scale(2, 2);
  sprite(g, CAT[f], 0, 0, CAT_PAL);
  g.restore();
  g.save();
  g.translate(140, 4);
  g.scale(2, 2);
  sprite(g, MOUSE[f], 0, 0, { K: "#2a2430", G: "#a8a4b4", P: "#f4a6c0", E: "#1a1420", N: "#f27a9a", B: "#e04848", T: "#f4a6c0" }, true);
  g.restore();
  g.save();
  g.translate(84 - textWidth("GATOMAN"), 8);
  g.scale(2, 2);
  pixelText(g, "GATOMAN", 0, 0, "#f39a3c", "#5a1e0a");
  g.restore();
  for (let k = 0; k < 6; k++) sprite(g, BURGER, 44 + k * 14, 24, BURGER_PAL);
}

/** Arte del costado de la pantalla: el gato grande comiendo y los ratones mirando */
export function gatomanSide(g: CanvasRenderingContext2D, t: number, w: number, h: number): void {
  const f = Math.floor(t * 3) % 2;
  g.save();
  g.translate(Math.round((w - 33) / 2), 18);
  g.scale(3, 3);
  sprite(g, CAT[f], 0, 0, CAT_PAL);
  g.restore();
  for (let k = 0; k < 4; k++) {
    const y = 64 + k * 26 + Math.round(Math.sin(t * 3 + k) * 2);
    g.save();
    g.translate(Math.round((w - 22) / 2), y);
    g.scale(2, 2);
    sprite(g, MOUSE[(f + k) % 2], 0, 0, { K: "#2a2430", G: "#a8a4b4", P: "#f4a6c0", E: "#1a1420", N: "#f27a9a", B: MICE[k].band, T: "#f4a6c0" }, k % 2 === 1);
    g.restore();
  }
  for (let k = 0; k < 3; k++) sprite(g, BURGER, Math.round(w / 2 - 12 + k * 9), h - 14, BURGER_PAL);
}
