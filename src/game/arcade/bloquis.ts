/**
 * Bloquis: piezas de 4 bloques que caen; se acomodan para llenar filas
 * completas, que desaparecen. Con pieza guardada, las 3 siguientes a la vista,
 * sombra de dónde cae y caída rápida.
 *
 * Lienzo de 168 × 190 (como Gatomán): guardada y marcador a la izquierda, el
 * tablero de 10 × 20 al centro y las siguientes a la derecha.
 */
import { pixelText, textWidth, type ArcadeGame, type ArcadeHooks, type Dir } from "./types";

export const BLOQUIS_W = 168;
export const BLOQUIS_H = 190;
const C = 8; // bloque de 8 × 8
const BW = 10;
const BH = 20;
const BX = 44; // tablero
const BY = 22;

type Kind = "I" | "O" | "T" | "S" | "Z" | "J" | "L";
const KINDS: Kind[] = ["I", "O", "T", "S", "Z", "J", "L"];
/** Las 4 vueltas de cada pieza: [x, y] de sus bloques */
const SHAPES = {} as Record<Kind, Array<Array<[number, number]>>>;
const BASE: Record<Kind, Array<[number, number]>> = {
  I: [[0, 1], [1, 1], [2, 1], [3, 1]],
  O: [[1, 0], [2, 0], [1, 1], [2, 1]],
  T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]],
  Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
  J: [[0, 0], [0, 1], [1, 1], [2, 1]],
  L: [[2, 0], [0, 1], [1, 1], [2, 1]],
};
for (const k of KINDS) {
  const n = k === "I" || k === "O" ? 4 : 3;
  const rots: Array<Array<[number, number]>> = [BASE[k]];
  for (let r = 1; r < 4; r++) rots.push(rots[r - 1].map(([x, y]) => [n - 1 - y, x] as [number, number]));
  SHAPES[k] = k === "O" ? [BASE.O, BASE.O, BASE.O, BASE.O] : rots;
}
/** Color de cada pieza: [luz, base, sombra, contorno] */
const COLORS: Record<Kind | "X", [string, string, string, string]> = {
  I: ["#a8f0ff", "#4ac8e8", "#2a88b0", "#163c5a"],
  O: ["#fff2a0", "#f6c93c", "#c8902a", "#5a3a14"],
  T: ["#e8b8ff", "#a86ae0", "#7040a8", "#2e184a"],
  S: ["#b8f0a0", "#5ac84a", "#3a8a3a", "#1a3a1a"],
  Z: ["#ffb0b0", "#e04848", "#a02a3a", "#4a1018"],
  J: ["#b0c8ff", "#4a7ae0", "#2e4aa8", "#141e4a"],
  L: ["#ffd0a0", "#f0883a", "#b85a2a", "#4a2410"],
  X: ["#c8c4d4", "#8a8698", "#5a5668", "#26242e"],
};
const KICKS: Array<[number, number]> = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [0, -2]];
/** Segundos por fila según el nivel */
const gravity = (lv: number) => Math.max(0.05, 0.8 * Math.pow(0.85, lv - 1));

/** Un bloque de 8 × 8 en pixel art (bisel con brillo) */
function block(g: CanvasRenderingContext2D, x: number, y: number, k: Kind | "X", alpha = 1): void {
  const [hi, base, sh, ink] = COLORS[k];
  g.globalAlpha = alpha;
  g.fillStyle = ink;
  g.fillRect(x, y, C, C);
  g.fillStyle = base;
  g.fillRect(x + 1, y + 1, C - 2, C - 2);
  g.fillStyle = hi;
  g.fillRect(x + 1, y + 1, C - 2, 1);
  g.fillRect(x + 1, y + 1, 1, C - 2);
  g.fillStyle = sh;
  g.fillRect(x + 2, y + C - 2, C - 3, 1);
  g.fillRect(x + C - 2, y + 2, 1, C - 3);
  g.fillStyle = "#ffffff";
  g.fillRect(x + 2, y + 2, 1, 1);
  g.globalAlpha = 1;
}
/** Sombra de dónde va a caer: solo el contorno */
function ghost(g: CanvasRenderingContext2D, x: number, y: number, k: Kind): void {
  g.fillStyle = COLORS[k][2];
  g.globalAlpha = 0.6;
  g.fillRect(x + 1, y + 1, C - 2, 1);
  g.fillRect(x + 1, y + C - 2, C - 2, 1);
  g.fillRect(x + 1, y + 1, 1, C - 2);
  g.fillRect(x + C - 2, y + 1, 1, C - 2);
  g.globalAlpha = 1;
}

/** Una pieza chiquita centrada en una cajita (guardada / siguientes) */
function mini(g: CanvasRenderingContext2D, k: Kind, cx: number, cy: number, dim = false): void {
  const cells = SHAPES[k][0];
  const xs = cells.map((c) => c[0]);
  const ys = cells.map((c) => c[1]);
  const w = (Math.max(...xs) - Math.min(...xs) + 1) * 6;
  const h = (Math.max(...ys) - Math.min(...ys) + 1) * 6;
  g.save();
  g.translate(Math.round(cx - w / 2 - Math.min(...xs) * 6), Math.round(cy - h / 2 - Math.min(...ys) * 6));
  g.scale(0.75, 0.75);
  for (const [x, y] of cells) block(g, x * C, y * C, dim ? "X" : k);
  g.restore();
}

export function createBloquis(canvas: HTMLCanvasElement, hooks: ArcadeHooks, best: number): ArcadeGame {
  canvas.width = BLOQUIS_W;
  canvas.height = BLOQUIS_H;
  const g = canvas.getContext("2d")!;
  g.imageSmoothingEnabled = false;

  const board: Array<Array<Kind | "X" | null>> = Array.from({ length: BH }, () => Array(BW).fill(null));
  let bag: Kind[] = [];
  const nextKind = (): Kind => {
    if (!bag.length) {
      bag = [...KINDS];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop()!;
  };
  const queue: Kind[] = [nextKind(), nextKind(), nextKind()];
  let cur = { k: nextKind(), r: 0, x: 3, y: -1 };
  let hold: Kind | null = null;
  let held = false;
  let score = 0;
  let lines = 0;
  let level = 1;
  let fall = 0;
  let lock = 0;
  let phase: "ready" | "play" | "clear" | "over" = "ready";
  let phaseT = 0;
  let clearing: number[] = [];
  let paused = false;
  let played = 0;
  let tick = 0;
  let dir: Dir | null = null;
  let das = 0;
  let popups: Array<{ txt: string; t: number }> = [];

  const cells = (p = cur) => SHAPES[p.k][p.r].map(([x, y]) => [p.x + x, p.y + y] as [number, number]);
  const fits = (p: typeof cur) => cells(p).every(([x, y]) => x >= 0 && x < BW && y < BH && (y < 0 || !board[y][x]));
  const spawn = () => {
    cur = { k: queue.shift()!, r: 0, x: 3, y: -1 };
    queue.push(nextKind());
    held = false;
    lock = 0;
    fall = 0;
    if (!fits(cur)) {
      phase = "over";
      phaseT = 0;
      hooks.sound?.("over");
      hooks.onOver(score, Math.round(played));
    }
  };
  const move = (dx: number, dy: number) => {
    const p = { ...cur, x: cur.x + dx, y: cur.y + dy };
    if (!fits(p)) return false;
    cur = p;
    if (dx) lock = Math.min(lock, 0.3);
    return true;
  };
  const rotate = (d: 1 | -1) => {
    for (const [kx, ky] of KICKS) {
      const p = { ...cur, r: (cur.r + d + 4) % 4, x: cur.x + kx, y: cur.y + ky };
      if (fits(p)) {
        cur = p;
        lock = 0;
        hooks.sound?.("eat");
        return;
      }
    }
  };
  const addScore = (n: number) => {
    score += n;
    hooks.onScore?.(score);
  };
  const place = () => {
    for (const [x, y] of cells()) {
      if (y < 0) {
        phase = "over";
        phaseT = 0;
        hooks.sound?.("over");
        hooks.onOver(score, Math.round(played));
        return;
      }
      board[y][x] = cur.k;
    }
    const full = board.map((row, y) => (row.every(Boolean) ? y : -1)).filter((y) => y >= 0);
    if (full.length) {
      clearing = full;
      phase = "clear";
      phaseT = 0;
      const pts = [0, 100, 300, 500, 800][full.length] * level;
      addScore(pts);
      popups.push({ txt: ["", "UNA LINEA", "DOS LINEAS", "TRES LINEAS", "CUATRO!"][full.length] + ` +${pts}`, t: 1.4 });
      hooks.sound?.(full.length === 4 ? "level" : "bonus");
    } else {
      hooks.sound?.("ghost");
      spawn();
    }
  };
  const hardDrop = () => {
    let n = 0;
    while (move(0, 1)) n++;
    addScore(n * 2);
    place();
  };
  const swapHold = () => {
    if (held) return;
    const k = cur.k;
    if (hold) cur = { k: hold, r: 0, x: 3, y: -1 };
    else spawn();
    hold = k;
    held = true;
    hooks.sound?.("power");
  };

  const step = (dt: number) => {
    tick += dt;
    for (const p of popups) p.t -= dt;
    popups = popups.filter((p) => p.t > 0);
    phaseT += dt;
    if (phase === "ready") {
      if (phaseT > 1.4) {
        phase = "play";
        hooks.sound?.("start");
      }
      return;
    }
    if (phase === "over") return;
    if (phase === "clear") {
      if (phaseT > 0.3) {
        for (const y of clearing) {
          board.splice(y, 1);
          board.unshift(Array(BW).fill(null));
        }
        lines += clearing.length;
        clearing = [];
        const lv = Math.floor(lines / 10) + 1;
        if (lv > level) {
          level = lv;
          hooks.sound?.("life");
        }
        phase = "play";
        spawn();
      }
      return;
    }
    played += dt;
    // izquierda / derecha dejando la tecla: se repite
    if (dir === "left" || dir === "right") {
      das -= dt;
      if (das <= 0) {
        move(dir === "left" ? -1 : 1, 0);
        das = 0.05;
      }
    }
    const soft = dir === "down";
    fall += dt;
    const every = soft ? Math.min(0.04, gravity(level)) : gravity(level);
    while (fall >= every) {
      fall -= every;
      if (move(0, 1)) {
        if (soft) addScore(1);
        lock = 0;
      } else break;
    }
    // tocando el piso: un ratito para acomodarla y se queda
    if (!fits({ ...cur, y: cur.y + 1 })) {
      lock += dt;
      if (lock > 0.5) place();
    }
  };

  const draw = () => {
    g.fillStyle = "#0e0c1a";
    g.fillRect(0, 0, BLOQUIS_W, BLOQUIS_H);
    // marco del tablero
    g.fillStyle = "#3a3458";
    g.fillRect(BX - 2, BY - 2, BW * C + 4, BH * C + 4);
    g.fillStyle = "#08060f";
    g.fillRect(BX, BY, BW * C, BH * C);
    g.fillStyle = "#141024";
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) if ((x + y) % 2) g.fillRect(BX + x * C, BY + y * C, C, C);
    // bloques puestos
    const over = phase === "over";
    for (let y = 0; y < BH; y++)
      for (let x = 0; x < BW; x++) {
        const k = board[y][x];
        if (!k) continue;
        const flash = clearing.includes(y) && Math.floor(phaseT * 20) % 2 === 0;
        if (flash) {
          g.fillStyle = "#ffffff";
          g.fillRect(BX + x * C, BY + y * C, C, C);
        } else block(g, BX + x * C, BY + y * C, over && BH - 1 - y < phaseT * 14 ? "X" : k);
      }
    // la pieza que cae y su sombra
    if (phase === "play" || phase === "ready") {
      let gy = cur.y;
      while (fits({ ...cur, y: gy + 1 })) gy++;
      for (const [x, y] of SHAPES[cur.k][cur.r]) if (gy + y >= 0) ghost(g, BX + (cur.x + x) * C, BY + (gy + y) * C, cur.k);
      for (const [x, y] of cells()) if (y >= 0) block(g, BX + x * C, BY + y * C, cur.k);
    }
    // izquierda: guardada y marcador
    const box = (x: number, y: number, w: number, h: number, title: string) => {
      g.fillStyle = "#3a3458";
      g.fillRect(x, y, w, h);
      g.fillStyle = "#08060f";
      g.fillRect(x + 1, y + 1, w - 2, h - 2);
      pixelText(g, title, x + Math.round((w - textWidth(title)) / 2), y - 7, "#d8d0f0");
    };
    box(4, BY + 6, 36, 26, "GUARDA");
    if (hold) mini(g, hold, 22, BY + 19, held);
    const stat = (label: string, v: string | number, y: number, c: string) => {
      pixelText(g, label, 4, y, "#9a90c0");
      pixelText(g, String(v), 4, y + 7, c);
    };
    stat("PUNTOS", score, BY + 44, "#ffffff");
    stat("RECORD", Math.max(best, score), BY + 62, "#f6c93c");
    stat("NIVEL", level, BY + 80, "#4ac8e8");
    stat("LINEAS", lines, BY + 98, "#5ac84a");
    // derecha: las 3 siguientes
    box(128, BY + 6, 36, 72, "SIGUE");
    queue.slice(0, 3).forEach((k, i) => mini(g, k, 146, BY + 19 + i * 22));
    // título arriba
    pixelText(g, "BLOQUIS", Math.round((BLOQUIS_W - textWidth("BLOQUIS")) / 2), 4, "#f6c93c");
    // carteles
    const banner = (t: string, c: string) => {
      g.fillStyle = "rgba(8, 6, 15, 0.78)";
      g.fillRect(BX, BY + 70, BW * C, 18);
      pixelText(g, t, Math.round(BX + (BW * C - textWidth(t)) / 2), BY + 76, c);
    };
    if (phase === "ready") banner("¡LISTO!", "#f6c93c");
    if (phase === "over" && phaseT > 1.2) banner("FIN DEL JUEGO", "#ff6a8a");
    if (paused && phase !== "over") banner("PAUSA", "#ffffff");
    const pop = popups[popups.length - 1];
    if (pop) pixelText(g, pop.txt, Math.round(BX + (BW * C - textWidth(pop.txt)) / 2), BY + 40 - Math.round((1.4 - pop.t) * 8), "#9af0ff");
  };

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

  const playing = () => phase === "play" && !paused;
  return {
    setDir(d) {
      if (d === dir) return; // la tecla repetida del teclado no cuenta
      dir = d;
      if (!playing() || !d) return;
      if (d === "left" || d === "right") {
        move(d === "left" ? -1 : 1, 0);
        das = 0.17;
      } else if (d === "up") rotate(1);
    },
    action() {
      if (phase !== "over") paused = !paused;
    },
    press(k) {
      if (!playing()) return;
      if (k === 2) rotate(1);
      else if (k === 3) hardDrop();
      else if (k === 4) swapHold();
      else if (k === 5) rotate(-1);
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

// ── para la pantalla de inicio y el letrero ──
const PARADE: Kind[] = ["T", "I", "S", "O", "L", "Z", "J"];
/** Piezas que pasan de lado a lado */
export function bloquisParade(g: CanvasRenderingContext2D, t: number, y: number, w: number): void {
  const off = (t * 30) % 40;
  for (let i = -1; i < Math.ceil(w / 40) + 1; i++) {
    const k = PARADE[(((i - Math.floor((t * 30) / 40)) % 7) + 7) % 7];
    g.save();
    g.translate(Math.round(i * 40 + off), y);
    g.scale(0.75, 0.75);
    for (const [x, yy] of SHAPES[k][0]) block(g, x * C, yy * C, k);
    g.restore();
  }
}

/** Letrero de arriba (168 × 30) */
export function bloquisMarquee(g: CanvasRenderingContext2D, t: number): void {
  g.fillStyle = "#0e0c1a";
  g.fillRect(0, 0, 168, 30);
  const word = "BLOQUIS";
  const cols: Kind[] = ["Z", "L", "O", "S", "I", "J", "T"];
  // cada letra de un color, saltando por turnos
  for (let i = 0; i < word.length; i++) {
    const bob = Math.floor(t * 4) % word.length === i ? -2 : 0;
    g.save();
    g.translate(30 + i * 16, 8 + bob);
    g.scale(3, 3);
    pixelText(g, word[i], 0, 0, COLORS[cols[i]][1], COLORS[cols[i]][3]);
    g.restore();
  }
  // bloquecitos en las esquinas
  for (const [x, y, k] of [[4, 4, "T"], [12, 4, "T"], [20, 4, "T"], [12, 12, "T"], [140, 12, "L"], [148, 12, "L"], [156, 12, "L"], [156, 4, "L"]] as Array<[number, number, Kind]>) block(g, x, y, k);
}

/** Costado de la pantalla: una torre de bloques que crece y se limpia */
export function bloquisSide(g: CanvasRenderingContext2D, t: number, w: number, h: number): void {
  const n = Math.floor((t * 4) % 40);
  const cols = Math.floor(w / C) - 1;
  for (let i = 0; i < n; i++) {
    const x = i % cols;
    const y = Math.floor(i / cols);
    block(g, 4 + x * C, h - 8 - (y + 1) * C, KINDS[(i * 3 + y) % 7]);
  }
}
