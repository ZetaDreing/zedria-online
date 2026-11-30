import { FX_PACK } from "./fx-pack";
// ════════════════════ partículas y efectos (pixel art) ════════════════════
// Un motor de partículas ligero: los dibujos (llamas, humo, destellos, resplandores,
// runas…) se generan UNA vez en lienzos pequeños y luego solo se estampan. Las
// partículas viven en arreglos fijos (sin crear objetos en cada cuadro) y se dibujan
// en dos pasadas: las normales (humo, polvo, niebla) y las que suman luz (fuego, magia).
// Las coordenadas son las del cuarto (pixeles del mundo, como drawRoom).

type RGB = [number, number, number];
const hex = (h: string): RGB => {
  let s = h.replace("#", "");
  if (s.length === 3) s = s.split("").map((c) => c + c).join("");
  const n = parseInt(s.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Número «al azar» fijo (para que las formas no tiemblen) */
const r01 = (a: number, b: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
const rnd = Math.random;

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D, ImageData] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  return [c, g, g.createImageData(w, h)];
}

// ── los dibujos (se hacen una vez y se guardan) ──
interface Sprite {
  frames: HTMLCanvasElement[];
  w: number;
  h: number;
  /** de dónde se agarra (0…1): las llamas por abajo, lo demás por el centro */
  ay: number;
}
const sprites: Sprite[] = [];
const spriteKey = new Map<string, number>();
function sprite(key: string, make: () => Sprite): number {
  const k = spriteKey.get(key);
  if (k !== undefined) return k;
  const id = sprites.length;
  sprites.push(make());
  spriteKey.set(key, id);
  return id;
}

/** Fuego de verdad: simulación clásica (cada pixel enfría y sube con un poco de viento) */
const FIRE_PAL: Record<string, string[]> = {
  fire: ["#1f0707", "#470f07", "#771f07", "#9f2f07", "#c74707", "#df5707", "#df6f0f", "#cf7f0f", "#c78f17", "#bf9f1f", "#b7af2f", "#cfcf6f", "#efefc7", "#ffffff"],
  blue: ["#070f1f", "#0a1f47", "#0f2f77", "#17479f", "#1f5fc7", "#2f77df", "#4a97ef", "#6ab7f7", "#8acfff", "#aae0ff", "#cfefff", "#ffffff"],
  green: ["#071f07", "#0f3f0a", "#175f0f", "#1f7f17", "#2f9f1f", "#47bf2f", "#6fd74a", "#9fe77a", "#cff7aa", "#ffffff"],
  purple: ["#12071f", "#2a0f47", "#3f1777", "#57209f", "#7030c7", "#8f47df", "#af6fef", "#cf9ff7", "#efd7ff", "#ffffff"],
  gold: ["#1f1407", "#47300a", "#77500f", "#9f7017", "#c7901f", "#dfb02f", "#efcf4f", "#f7e78f", "#ffffff"],
};
function flameSprite(pal: string): number {
  return sprite(`flame:${pal}`, () => {
    const W = 14;
    const H = 26;
    const P = FIRE_PAL[pal] ?? FIRE_PAL.fire;
    const n = P.length;
    const cols = P.map(hex);
    const f = new Uint8Array(W * H);
    const frames: HTMLCanvasElement[] = [];
    let seed = 7;
    const rr = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    // Lengüeta: la base es más caliente en medio
    const base = (x: number) => Math.max(0, n - 1 - Math.round(Math.abs(x - (W - 1) / 2) * 1.3));
    for (let step = 0; step < 60 + 12 * 3; step++) {
      for (let x = 0; x < W; x++) f[(H - 1) * W + x] = base(x);
      for (let y = 1; y < H; y++)
        for (let x = 0; x < W; x++) {
          const src = y * W + x;
          const v = f[src];
          const rd = Math.floor(rr() * 3.2);
          const dx = Math.min(W - 1, Math.max(0, x - rd + 1));
          const cool = (rd & 1) + (rr() < 0.35 ? 1 : 0);
          f[(y - 1) * W + dx] = Math.max(0, v - cool);
        }
      if (step >= 60 && (step - 60) % 3 === 0) {
        const [c, g, im] = canvas(W, H);
        for (let i = 0; i < W * H; i++) {
          const v = f[i];
          if (v <= 1) continue;
          const y = Math.floor(i / W);
          const x = i % W;
          // forma de llama: más angosta arriba
          const half = ((W - 1) / 2) * (0.25 + 0.75 * Math.pow(y / H, 0.7));
          if (Math.abs(x - (W - 1) / 2) > half + 0.5) continue;
          const col = cols[Math.min(n - 1, v)];
          im.data[i * 4] = col[0];
          im.data[i * 4 + 1] = col[1];
          im.data[i * 4 + 2] = col[2];
          im.data[i * 4 + 3] = v < 3 ? 150 : 255;
        }
        g.putImageData(im, 0, 0);
        frames.push(c);
      }
    }
    return { frames, w: W, h: H, ay: 1 };
  });
}

/** Resplandor de pixeles (anillos con pocos tonos): va sumando luz */
function glowSprite(col: string, r = 16): number {
  return sprite(`glow:${col}:${r}`, () => {
    const S = r * 2;
    const [c, g, im] = canvas(S, S);
    const rgb = hex(col);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
        if (d >= 1) continue;
        const a = Math.round(Math.pow(1 - d, 2.4) * 6) / 6;
        if (a <= 0) continue;
        // pixeles sueltos en la orilla (tramado): se ve pixel art, no degradado
        if (a <= 0.17 && (x + y) % 2) continue;
        const i = (y * S + x) * 4;
        const wh = Math.pow(1 - d, 4) * 0.7;
        im.data[i] = rgb[0] + (255 - rgb[0]) * wh;
        im.data[i + 1] = rgb[1] + (255 - rgb[1]) * wh;
        im.data[i + 2] = rgb[2] + (255 - rgb[2]) * wh;
        im.data[i + 3] = a * 255;
      }
    g.putImageData(im, 0, 0);
    return { frames: [c], w: S, h: S, ay: 0.5 };
  });
}

/** Destello de estrella (4 puntas, centro blanco). size: 0 chico, 1 medio, 2 grande */
function sparkSprite(col: string, size = 1): number {
  return sprite(`spark:${col}:${size}`, () => {
    const R = [2, 4, 6][size];
    const S = R * 2 + 1;
    const [c, g, im] = canvas(S, S);
    const rgb = hex(col);
    const put = (x: number, y: number, k: number) => {
      const i = (y * S + x) * 4;
      const cc = mixc(rgb, [255, 255, 255], k);
      im.data[i] = cc[0];
      im.data[i + 1] = cc[1];
      im.data[i + 2] = cc[2];
      im.data[i + 3] = 255;
    };
    for (let d = -R; d <= R; d++) {
      const k = 1 - Math.abs(d) / (R + 1);
      put(R + d, R, k * k);
      put(R, R + d, k * k);
    }
    if (size > 0)
      for (let d = 1; d <= Math.floor(R / 2); d++) {
        put(R + d, R + d, 0.2);
        put(R - d, R - d, 0.2);
        put(R + d, R - d, 0.2);
        put(R - d, R + d, 0.2);
      }
    put(R, R, 1);
    g.putImageData(im, 0, 0);
    return { frames: [c], w: S, h: S, ay: 0.5 };
  });
}

/** Bocanada de humo (o polvo, vapor…): bola de pixeles con luz arriba y sombra abajo */
function smokeSprite(col: string, v = 0): number {
  return sprite(`smoke:${col}:${v}`, () => {
    const S = 18 + (v % 3) * 3;
    const [c, g, im] = canvas(S, S);
    const rgb = hex(col);
    const lo = rgb.map((x) => x * 0.62) as RGB;
    const hi = mixc(rgb, [255, 255, 255], 0.35);
    const R = S / 2 - 0.5;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        // tres bolitas encimadas (forma de nube) + ruido en la orilla
        const b1 = Math.hypot(x - R, y - R * 1.05) / R;
        const b2 = Math.hypot(x - R * 0.6, y - R * 1.2) / (R * 0.7);
        const b3 = Math.hypot(x - R * 1.4, y - R * 1.15) / (R * 0.65);
        const d = Math.min(b1, b2, b3);
        const n = r01(x + v * 31, y + v * 17) * 0.22;
        if (d + n > 1) continue;
        const i = (y * S + x) * 4;
        const lit = (x - y) / S; // luz desde arriba a la izquierda
        const cc = d > 0.85 ? lo : lit < -0.18 ? lo : lit > 0.1 && d < 0.6 ? hi : rgb;
        im.data[i] = cc[0];
        im.data[i + 1] = cc[1];
        im.data[i + 2] = cc[2];
        im.data[i + 3] = d > 0.9 ? 150 : 235;
      }
    g.putImageData(im, 0, 0);
    return { frames: [c], w: S, h: S, ay: 0.5 };
  });
}

/** Niebla: manto largo y suave, tramado en la orilla */
function mistSprite(v = 0): number {
  return sprite(`mist:${v}`, () => {
    const W = 96;
    const H = 28;
    const [c, g, im] = canvas(W, H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = (x - W / 2) / (W / 2);
        const dy = (y - H / 2) / (H / 2);
        const wob = 0.15 * Math.sin(x * 0.21 + v * 2) + 0.1 * Math.sin(x * 0.07 + v);
        const d = dx * dx + (dy + wob) * (dy + wob) * 1.2;
        if (d >= 1) continue;
        const a = (1 - d) * (1 - d);
        if (a < 0.25 && (x + y + v) % 2) continue;
        const i = (y * W + x) * 4;
        im.data[i] = 220;
        im.data[i + 1] = 228;
        im.data[i + 2] = 240;
        im.data[i + 3] = Math.round(a * 4) * 40 + 20;
      }
    g.putImageData(im, 0, 0);
    return { frames: [c], w: W, h: H, ay: 0.5 };
  });
}

/** Pedacitos (piedra, madera, hielo…) */
function chunkSprite(col: string, v = 0): number {
  return sprite(`chunk:${col}:${v}`, () => {
    const shapes = [
      [".kk.", "kLMk", "kMDk", ".kk."],
      ["kk..", "kLMk", ".kMk", "..k."],
      [".kkk", "kLMk", "kDk."],
    ];
    const sh = shapes[v % shapes.length];
    const W = sh[0].length;
    const H = sh.length;
    const [c, g, im] = canvas(W, H);
    const rgb = hex(col);
    const pal: Record<string, RGB> = { k: [34, 24, 32], L: mixc(rgb, [255, 255, 255], 0.35), M: rgb, D: rgb.map((x) => x * 0.6) as RGB };
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const ch = sh[y][x];
        if (ch === ".") continue;
        const i = (y * W + x) * 4;
        const cc = pal[ch];
        im.data[i] = cc[0];
        im.data[i + 1] = cc[1];
        im.data[i + 2] = cc[2];
        im.data[i + 3] = 255;
      }
    g.putImageData(im, 0, 0);
    return { frames: [c], w: W, h: H, ay: 0.5 };
  });
}

/** Esquirla de hielo (rombo alargado con brillo) */
function shardSprite(): number {
  return sprite("shard", () => {
    const rows = ["..k..", ".kLk.", ".kLk.", "kLWMk", "kLMMk", ".kMk.", ".kMk.", "..k.."];
    const W = 5;
    const H = rows.length;
    const [c, g, im] = canvas(W, H);
    const pal: Record<string, RGB> = { k: [40, 60, 100], L: [190, 235, 255], W: [255, 255, 255], M: [120, 190, 240] };
    rows.forEach((r, y) =>
      [...r].forEach((ch, x) => {
        if (ch === ".") return;
        const i = (y * W + x) * 4;
        const cc = pal[ch];
        im.data[i] = cc[0];
        im.data[i + 1] = cc[1];
        im.data[i + 2] = cc[2];
        im.data[i + 3] = 255;
      }),
    );
    g.putImageData(im, 0, 0);
    return { frames: [c], w: W, h: H, ay: 0.5 };
  });
}

/** Burbuja (veneno, agua) */
function bubbleSprite(col: string): number {
  return sprite(`bubble:${col}`, () => {
    const S = 7;
    const [c, g, im] = canvas(S, S);
    const rgb = hex(col);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const d = Math.hypot(x - 3, y - 3);
        if (d > 3.3) continue;
        const i = (y * S + x) * 4;
        const rim = d > 2.3;
        const cc = x === 2 && y === 2 ? ([255, 255, 255] as RGB) : rim ? rgb.map((v) => v * 0.7) : mixc(rgb, [255, 255, 255], 0.15);
        im.data[i] = cc[0];
        im.data[i + 1] = cc[1];
        im.data[i + 2] = cc[2];
        im.data[i + 3] = rim ? 255 : 150;
      }
    g.putImageData(im, 0, 0);
    return { frames: [c], w: S, h: S, ay: 0.5 };
  });
}

/** Círculo mágico (anillos, estrella y runas) en 16 giros, ya aplastado al piso */
function runeSprite(col: string): number {
  return sprite(`rune:${col}`, () => {
    const R = 30;
    const S = R * 2 + 2;
    const frames: HTMLCanvasElement[] = [];
    const rgb = hex(col);
    const L = `rgb(${mixc(rgb, [255, 255, 255], 0.55).map((v) => v | 0).join(",")})`;
    const M = `rgb(${rgb.join(",")})`;
    // runitas de 3×4 pixeles
    const glyphs = ["111101111", "010111010", "110011110", "101010101", "111010010", "100111001"];
    for (let k = 0; k < 16; k++) {
      const [flat, fg] = canvas(S, S);
      const a0 = (k / 16) * Math.PI * 2;
      const px = (x: number, y: number, c: string) => {
        fg.fillStyle = c;
        fg.fillRect(Math.round(x), Math.round(y), 1, 1);
      };
      const cx = S / 2;
      const ring = (r: number, c: string, gap = 0) => {
        const n = Math.round(r * 6.4);
        for (let i = 0; i < n; i++) {
          if (gap && i % gap === 0) continue;
          const a = (i / n) * Math.PI * 2;
          px(cx + Math.cos(a) * r, cx + Math.sin(a) * r, c);
        }
      };
      ring(R - 1, L);
      ring(R - 3, M, 9);
      ring(R * 0.55, L);
      // estrella de 6 picos (dos triángulos) que gira
      for (const off of [0, Math.PI / 3]) {
        const pts = [0, 1, 2].map((i) => {
          const a = a0 + off + (i / 3) * Math.PI * 2;
          return [cx + Math.cos(a) * R * 0.55, cx + Math.sin(a) * R * 0.55];
        });
        for (let i = 0; i < 3; i++) {
          const [x0, y0] = pts[i];
          const [x1, y1] = pts[(i + 1) % 3];
          const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
          for (let s = 0; s <= steps; s++) px(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps, M);
        }
      }
      // runas entre los anillos (giran al revés)
      for (let i = 0; i < 8; i++) {
        const a = -a0 * 0.5 + (i / 8) * Math.PI * 2;
        const gx = cx + Math.cos(a) * (R * 0.78) - 1;
        const gy = cx + Math.sin(a) * (R * 0.78) - 1;
        const gl = glyphs[i % glyphs.length];
        for (let j = 0; j < 9; j++) if (gl[j] === "1") px(gx + (j % 3), gy + Math.floor(j / 3), L);
      }
      // aplastado (se ve acostado en el piso)
      const [c, g] = canvas(S, Math.ceil(S / 2));
      g.imageSmoothingEnabled = false;
      g.drawImage(flat, 0, 0, S, S, 0, 0, S, Math.ceil(S / 2));
      frames.push(c);
    }
    return { frames, w: S, h: Math.ceil(S / 2), ay: 0.5 };
  });
}

// ── hojas de animación dibujadas (tools/fx-px.py): proyectil, impacto y columna ──
let loadImg: (name: string) => HTMLImageElement | null = () => null;
/** render.ts le pasa cómo cargar el arte */
export function setFxLoader(f: (name: string) => HTMLImageElement | null): void {
  loadImg = f;
  // Las hojas del pack se cargan desde ya (si no, el primer efecto no se vería)
  for (const n of Object.keys(FX_PACK)) packFlip(n);
}
interface Flip {
  name: string;
  fw: number;
  fh: number;
  ay: number;
}
const flips: Flip[] = [];
const flipKey = new Map<string, number>();
const FLIP_SIZE: Record<string, [number, number, number]> = { burst: [64, 64, 0.5], orb: [32, 16, 0.5] };
function flip(el: string, kind: "burst" | "orb" | "pillar"): number {
  const name = `fxs_${el}_${kind}`;
  const k = flipKey.get(name);
  if (k !== undefined) return k;
  const big = el === "fire" || el === "dark";
  const [fw, fh, ay] = FLIP_SIZE[kind] ?? (big ? [56, 100, 0.96] : [48, 96, 0.96]);
  flips.push({ name, fw, fh, ay });
  flipKey.set(name, flips.length - 1);
  loadImg(name);
  return flips.length - 1;
}
// ── efectos del «Free Pixel Effects Pack» (CC0), recoloreados con tools/fx-pack.py ──
function packFlip(name: string): number {
  const id = `fxp_${name}`;
  const k = flipKey.get(id);
  if (k !== undefined) return k;
  const sz = FX_PACK[name];
  flips.push({ name: id, fw: sz?.[0] ?? 64, fh: sz?.[1] ?? 64, ay: 0.5 });
  flipKey.set(id, flips.length - 1);
  loadImg(id);
  return flips.length - 1;
}
/** Pone un efecto del pack centrado en (x, y): dura «life» ms y se ve a escala «s» */
export function fxPack(name: string, x: number, y: number, life = 600, delay = 0, s = 1): void {
  if (!FX_PACK[name] || P.n >= budget) return;
  const i = P.n++;
  P.x[i] = x;
  P.y[i] = y;
  P.z[i] = 0;
  P.vx[i] = P.vy[i] = P.vz[i] = P.grav[i] = P.drag[i] = 0;
  P.age[i] = -delay;
  P.life[i] = life;
  P.s0[i] = s;
  P.s1[i] = s;
  P.a0[i] = 1;
  P.spr[i] = packFlip(name);
  P.add[i] = 0;
  P.kind[i] = 3;
  P.anim[i] = 0;
  P.wob[i] = 0;
}
/** Qué efecto de curación va con un color (verde: vida · dorado: estamina · rojo: poción) */
function healPack(col: string): string {
  const [r, g, b] = hex(col);
  if (r > 180 && g > 140 && b < 120) return "sta";
  if (r > 180 && g < 130) return "potion";
  return "heal";
}

/** A qué elemento (paleta dibujada) se parece un color */
export function elOfColor(col: string): string {
  const [r, g, b] = hex(col);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  if (mx - mn < 40) return mx > 160 ? "light" : "dark";
  let h = 0;
  if (mx === r) h = ((g - b) / (mx - mn)) * 60;
  else if (mx === g) h = (2 + (b - r) / (mx - mn)) * 60;
  else h = (4 + (r - g) / (mx - mn)) * 60;
  if (h < 0) h += 360;
  if (h < 35 || h >= 345) return "fire";
  if (h < 70) return "light";
  if (h < 165) return "nature";
  if (h < 250) return "ice";
  if (h < 290) return mx < 150 ? "dark" : "arcane";
  return "arcane";
}
/** Animación dibujada (impacto, columna): se reproduce una vez en su vida */
function playFlip(el: string, kind: "burst" | "pillar", x: number, y: number, life: number, delay = 0, s = 1): void {
  if (P.n >= budget) return;
  const i = P.n++;
  P.x[i] = x;
  P.y[i] = y;
  P.z[i] = 0;
  P.vx[i] = P.vy[i] = P.vz[i] = P.grav[i] = P.drag[i] = 0;
  P.age[i] = -delay;
  P.life[i] = life;
  P.s0[i] = s;
  P.s1[i] = s;
  P.a0[i] = 1;
  P.spr[i] = flip(el, kind);
  P.add[i] = 0;
  P.kind[i] = 3;
  P.anim[i] = 0;
  P.wob[i] = 0;
}

// ── partículas (arreglos fijos) ──
const CAP = 2600;
const P = {
  n: 0,
  x: new Float32Array(CAP),
  y: new Float32Array(CAP),
  z: new Float32Array(CAP),
  vx: new Float32Array(CAP),
  vy: new Float32Array(CAP),
  vz: new Float32Array(CAP),
  grav: new Float32Array(CAP),
  drag: new Float32Array(CAP),
  age: new Float32Array(CAP),
  life: new Float32Array(CAP),
  s0: new Float32Array(CAP),
  s1: new Float32Array(CAP),
  a0: new Float32Array(CAP),
  spr: new Int16Array(CAP),
  /** 0 normal · 1 suma luz */
  add: new Uint8Array(CAP),
  /** cómo se ve: 0 dibujo · 1 onda (anillo) · 2 rayo */
  kind: new Uint8Array(CAP),
  /** cuadros: 0 fijo · 1 avanza con la vida · 2 se repite rápido */
  anim: new Uint8Array(CAP),
  /** extra: fin del rayo / color de la onda */
  ex: new Float32Array(CAP),
  ey: new Float32Array(CAP),
  col: new Array<string>(CAP),
  /** se mece de lado (humo, niebla, magia) */
  wob: new Float32Array(CAP),
  seed: new Float32Array(CAP),
};

/** Cuántas partículas caben según los gráficos */
let budget = CAP;
let quality = 1;
export function setFxQuality(q: "alto" | "medio" | "bajo"): void {
  quality = q === "alto" ? 1 : q === "medio" ? 0.7 : 0.45;
  budget = Math.floor(CAP * quality);
}
const many = (n: number) => Math.max(1, Math.round(n * quality));

interface Spawn {
  x: number;
  y: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  grav?: number;
  drag?: number;
  life: number;
  delay?: number;
  s0?: number;
  s1?: number;
  a?: number;
  spr: number;
  add?: boolean;
  anim?: number;
  wob?: number;
}
function spawn(o: Spawn): void {
  if (P.n >= budget) return;
  const i = P.n++;
  P.x[i] = o.x;
  P.y[i] = o.y;
  P.z[i] = o.z ?? 0;
  P.vx[i] = o.vx ?? 0;
  P.vy[i] = o.vy ?? 0;
  P.vz[i] = o.vz ?? 0;
  P.grav[i] = o.grav ?? 0;
  P.drag[i] = o.drag ?? 0;
  P.age[i] = -(o.delay ?? 0);
  P.life[i] = o.life;
  P.s0[i] = o.s0 ?? 1;
  P.s1[i] = o.s1 ?? o.s0 ?? 1;
  P.a0[i] = o.a ?? 1;
  P.spr[i] = o.spr;
  P.add[i] = o.add ? 1 : 0;
  P.kind[i] = 0;
  P.anim[i] = o.anim ?? 0;
  P.wob[i] = o.wob ?? 0;
  P.seed[i] = rnd() * 1000;
}
/** Onda que se abre en el piso (anillo) */
function ring(x: number, y: number, col: string, r1: number, life: number, delay = 0, w = 3): void {
  if (P.n >= budget) return;
  const i = P.n++;
  P.x[i] = x;
  P.y[i] = y;
  P.z[i] = 0;
  P.vx[i] = P.vy[i] = P.vz[i] = P.grav[i] = P.drag[i] = 0;
  P.age[i] = -delay;
  P.life[i] = life;
  P.s0[i] = 4;
  P.s1[i] = r1;
  P.a0[i] = 1;
  P.spr[i] = w;
  P.add[i] = 1;
  P.kind[i] = 1;
  P.col[i] = col;
  P.wob[i] = 0;
}
/** Rayo de (x,y) a (ex,ey) que cambia de forma muy rápido */
function bolt(x: number, y: number, ex: number, ey: number, col: string, life: number, delay = 0): void {
  if (P.n >= budget) return;
  const i = P.n++;
  P.x[i] = x;
  P.y[i] = y;
  P.z[i] = 0;
  P.vx[i] = P.vy[i] = P.vz[i] = P.grav[i] = P.drag[i] = 0;
  P.age[i] = -delay;
  P.life[i] = life;
  P.a0[i] = 1;
  P.add[i] = 1;
  P.kind[i] = 2;
  P.ex[i] = ex;
  P.ey[i] = ey;
  P.col[i] = col;
  P.seed[i] = rnd() * 1000;
}
function kill(i: number): void {
  const j = --P.n;
  if (i === j) return;
  for (const k of ["x", "y", "z", "vx", "vy", "vz", "grav", "drag", "age", "life", "s0", "s1", "a0", "spr", "add", "kind", "anim", "ex", "ey", "wob", "seed"] as const) (P[k] as Float32Array)[i] = (P[k] as Float32Array)[j];
  P.col[i] = P.col[j];
}

// ── emisores (proyectiles con estela, fuegos que duran) ──
interface Emitter {
  age: number;
  life: number;
  tick: (e: Emitter, dt: number) => void;
  [k: string]: unknown;
}
const emitters: Emitter[] = [];

export function clearFx(): void {
  P.n = 0;
  emitters.length = 0;
}
export function fxCount(): number {
  return P.n;
}

// ════════════════ los efectos ════════════════
const A = (a: number, v: number): [number, number] => [Math.cos(a) * v, Math.sin(a) * v * 0.5];

/** Destello de luz (al principio de una explosión, un golpe…) */
export function fxFlash(x: number, y: number, col: string, r = 24, life = 220, delay = 0): void {
  spawn({ x, y, life, delay, spr: glowSprite(col, 32), s0: r / 32 + 0.3, s1: r / 32, add: true });
}

/** Explosión: destello, bola de fuego, humo negro, brasas, escombros y onda */
export function fxExplosion(x: number, y: number, size = 1, delay = 0): void {
  playFlip("fire", "burst", x, y - 18, 520, delay, 1.2 * size);
  playFlip("fire", "pillar", x, y + 4, 760, delay + 60, 1.1 * size);
  fxFlash(x, y - 10, "#ffcf6a", 56 * size, 320, delay);
  ring(x, y, "#ffd36a", 56 * size, 460, delay, 3);
  // la bola de fuego: nubes encendidas que crecen y se apagan, con lenguas de fuego encima
  for (let k = 0; k < many(9 * size); k++) {
    const a = rnd() * Math.PI * 2;
    const [vx, vy] = A(a, 20 + rnd() * 30 * size);
    spawn({ x, y, z: 8 + rnd() * 14, vx, vy, vz: 30 + rnd() * 40, drag: 2.6, life: 320 + rnd() * 200, delay, spr: smokeSprite(k % 3 ? "#ff8a2a" : "#ffd06a", k), s0: 0.8 * size, s1: 2.3 * size, add: true });
  }
  for (let k = 0; k < many(6 * size); k++) spawn({ x: x + (rnd() - 0.5) * 20 * size, y: y + (rnd() - 0.5) * 8, vz: 50 + rnd() * 40, life: 420 + rnd() * 200, delay: delay + 40, spr: flameSprite("fire"), s0: 2.4 * size, s1: 0.8, anim: 1, add: true });
  for (let k = 0; k < many(18 * size); k++) {
    const a = rnd() * Math.PI * 2;
    const v = 30 + rnd() * 60 * size;
    const [vx, vy] = A(a, v);
    spawn({ x, y, z: 6, vx, vy, vz: 30 + rnd() * 70, drag: 2.4, life: 380 + rnd() * 260, delay, spr: flameSprite("fire"), s0: 1.3 * size, s1: 0.4, anim: 1, add: true });
  }
  for (let k = 0; k < many(14 * size); k++) {
    const a = rnd() * Math.PI * 2;
    const [vx, vy] = A(a, 20 + rnd() * 30 * size);
    spawn({ x, y, z: 10 + rnd() * 14, vx, vy, vz: 18 + rnd() * 26, drag: 1.4, life: 1300 + rnd() * 900, delay: delay + 180, spr: smokeSprite(k % 2 ? "#4a4248" : "#2e282e", k), s0: 0.9 * size, s1: 2.2 * size, a: 0.8, wob: 6 });
  }
  for (let k = 0; k < many(24 * size); k++) {
    const a = rnd() * Math.PI * 2;
    const [vx, vy] = A(a, 60 + rnd() * 120 * size);
    spawn({ x, y, z: 6, vx, vy, vz: 60 + rnd() * 140, grav: 320, drag: 0.6, life: 500 + rnd() * 600, delay, spr: sparkSprite(k % 3 ? "#ff9a3a" : "#ffe08a", 0), add: true });
  }
  for (let k = 0; k < many(8 * size); k++) {
    const a = rnd() * Math.PI * 2;
    const [vx, vy] = A(a, 50 + rnd() * 70);
    spawn({ x, y, z: 4, vx, vy, vz: 90 + rnd() * 90, grav: 420, drag: 0.4, life: 700 + rnd() * 300, delay, spr: chunkSprite("#5a4a40", k) });
  }
}

/** Fuego que arde un rato en un lugar (llamas + brasas + humo) */
export function fxBurn(x: number, y: number, ms = 900, size = 1, pal = "fire", delay = 0): void {
  emitters.push({
    age: -delay,
    life: ms,
    tick: (_e, dt) => {
      const rate = 0.05 * dt * size * quality;
      for (let k = 0; k < Math.floor(rate + rnd()); k++) {
        spawn({ x: x + (rnd() - 0.5) * 18 * size, y: y + (rnd() - 0.5) * 6, vz: 20 + rnd() * 30, life: 420 + rnd() * 260, spr: flameSprite(pal), s0: (0.9 + rnd() * 0.5) * size, s1: 0.5 * size, anim: 1, add: true, wob: 3 });
      }
      if (rnd() < 0.012 * dt * quality) spawn({ x: x + (rnd() - 0.5) * 12, y, z: 22 * size, vz: 22, life: 1200, spr: smokeSprite("#3e3840", Math.floor(rnd() * 6)), s0: 0.5, s1: 1.4, a: 0.7, wob: 8 });
      if (rnd() < 0.02 * dt * quality) spawn({ x: x + (rnd() - 0.5) * 16, y, z: 10, vx: (rnd() - 0.5) * 20, vz: 40 + rnd() * 40, life: 900, spr: sparkSprite(pal === "fire" ? "#ffb04a" : "#cfefff", 0), add: true, wob: 10 });
    },
  });
  fxFlash(x, y - 8, pal === "fire" ? "#ff9a3a" : pal === "blue" ? "#6ab7f7" : pal === "green" ? "#6fd74a" : "#af6fef", 22 * size, ms, delay);
}

/** Estallido mágico: destello, estrellitas que salen y se frenan, chispas que suben */
export function fxMagicBurst(x: number, y: number, col: string, size = 1, delay = 0, drawn = true): void {
  if (drawn) playFlip(elOfColor(col), "burst", x, y, 520, delay, size);
  fxFlash(x, y, col, 30 * size, 300, delay);
  ring(x, y + 8, col, 30 * size, 360, delay, 2);
  for (let k = 0; k < many(22 * size); k++) {
    const a = (k / 22) * Math.PI * 2 + rnd() * 0.3;
    const v = 60 + rnd() * 80 * size;
    spawn({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, drag: 3.2, life: 500 + rnd() * 400, delay, spr: sparkSprite(k % 3 ? col : "#ffffff", k % 4 === 0 ? 2 : 1), s0: 1, s1: 0.4, add: true });
  }
  for (let k = 0; k < many(10 * size); k++) {
    spawn({ x: x + (rnd() - 0.5) * 30, y: y + (rnd() - 0.5) * 12, vz: 30 + rnd() * 40, life: 800 + rnd() * 500, delay: delay + rnd() * 200, spr: sparkSprite(col, 0), add: true, wob: 8 });
  }
}

/** Círculo de runas que gira bajo quien lanza, con energía que sube */
export function fxCast(x: number, y: number, col: string, ms = 600, big = false): void {
  const s = big ? 1.35 : 0.9;
  spawn({ x, y, life: ms, spr: runeSprite(col), s0: s * 0.8, s1: s * 1.05, anim: 2, add: true });
  fxFlash(x, y - 24, col, 16, ms * 0.6);
  for (let k = 0; k < many(big ? 26 : 14); k++) {
    const a = rnd() * Math.PI * 2;
    const r = 26 * s;
    spawn({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.5, vz: 40 + rnd() * 50, vx: -Math.cos(a) * 18, vy: -Math.sin(a) * 9, life: 500 + rnd() * 300, delay: rnd() * ms * 0.5, spr: sparkSprite(k % 3 ? col : "#ffffff", 0), add: true });
  }
}

/** Curación / mejora: burbujas del color (vida, estamina o poción) y unos destellos que suben */
export function fxHeal(x: number, y: number, col = "#7ae07a", delay = 0): void {
  // (las burbujas del pack; sin columna de luz ni anillo: menos brillo)
  fxPack(healPack(col), x, y - 26, 900, delay, 1);
  for (let k = 0; k < many(8); k++) {
    const a = (k / 18) * Math.PI * 2;
    spawn({ x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 6, vz: 30 + rnd() * 40, vx: -Math.sin(a) * 12, vy: Math.cos(a) * 6, life: 700 + rnd() * 500, delay: delay + rnd() * 300, spr: sparkSprite(k % 3 ? col : "#ffffff", k % 2), add: true, wob: 4 });
  }
}

/** Subir de nivel: columna dorada, anillos y lluvia de destellos */
export function fxLevelUp(x: number, y: number, col = "#ffd23a"): void {
  // El anillo dorado del pack dos veces y una lluvia de destellos (sin la columna de luz: menos brillo)
  fxPack("lvl", x, y - 22, 950, 0, 1.2);
  fxPack("lvl", x, y - 22, 950, 450, 1.4);
  ring(x, y, col, 34, 700, 0, 2);
  for (let k = 0; k < many(22); k++) {
    const a = rnd() * Math.PI * 2;
    const [vx, vy] = A(a, 30 + rnd() * 50);
    spawn({ x, y, z: 10, vx, vy, vz: 90 + rnd() * 90, grav: 120, drag: 0.8, life: 1000 + rnd() * 700, delay: rnd() * 400, spr: sparkSprite(k % 4 ? col : "#ffffff", k % 3 === 0 ? 2 : 1), add: true });
  }
}

/** Golpe crítico: estrella grande que revienta */
export function fxCrit(x: number, y: number, col = "#ffd23a"): void {
  fxPack("crit", x, y - 22, 480, 0, 0.75);
  playFlip(elOfColor(col), "burst", x, y - 22, 420, 0, 0.9);
  spawn({ x, y, z: 20, life: 260, spr: sparkSprite("#ffffff", 2), s0: 4, s1: 1.5, add: true });
  fxFlash(x, y - 20, col, 26, 200);
  for (let k = 0; k < many(12); k++) {
    const a = (k / 12) * Math.PI * 2;
    spawn({ x, y, z: 20, vx: Math.cos(a) * 140, vy: Math.sin(a) * 90, drag: 4, life: 380, spr: sparkSprite(k % 2 ? col : "#ffffff", 1), add: true });
  }
}

/** Golpe a una roca (o a algo): pedacitos que caen, polvo y unas chispas */
export function fxDust(x: number, y: number, col = "#8a7a68", strong = false): void {
  if (strong) fxPack("rock", x, y - 14, 480, 0, 0.55);
  for (let k = 0; k < many(strong ? 12 : 7); k++) {
    const a = rnd() * Math.PI * 2;
    const [vx, vy] = A(a, 30 + rnd() * 60);
    spawn({ x, y, z: 10, vx, vy, vz: 60 + rnd() * 90, grav: 420, drag: 0.5, life: 500 + rnd() * 300, spr: chunkSprite(col, k) });
  }
  for (let k = 0; k < many(strong ? 6 : 3); k++) {
    const a = rnd() * Math.PI * 2;
    const [vx, vy] = A(a, 20 + rnd() * 20);
    spawn({ x, y, z: 6, vx, vy, vz: 12, drag: 1.5, life: 700 + rnd() * 400, spr: smokeSprite("#b8a890", k), s0: 0.45, s1: strong ? 1.3 : 0.9, a: 0.7, wob: 4 });
  }
  for (let k = 0; k < many(3); k++) spawn({ x, y, z: 12, vx: (rnd() - 0.5) * 120, vy: (rnd() - 0.5) * 50, vz: 50, grav: 300, life: 300, spr: sparkSprite("#fff0b0", 0), add: true });
}

/** Bocanada de humo (aparecer / desaparecer, humo de algo) */
export function fxPoof(x: number, y: number, col = "#d8d8e4", n = 8): void {
  for (let k = 0; k < many(n); k++) {
    const a = (k / n) * Math.PI * 2;
    const [vx, vy] = A(a, 30 + rnd() * 20);
    spawn({ x, y, z: 10, vx, vy, vz: 14, drag: 2, life: 600 + rnd() * 400, spr: smokeSprite(col, k), s0: 0.6, s1: 1.4, a: 0.85, wob: 4 });
  }
}

/** Onda en el piso */
export function fxRing(x: number, y: number, col = "#ffffff", r = 28): void {
  if (r <= 40) fxPack("hit", x, y - 20, 300, 0, 0.8);
  ring(x, y, col, r, 320, 0, 2);
}

/** Hielo: esquirlas que saltan, neblina fría y destellos blancos */
export function fxIce(x: number, y: number, size = 1, delay = 0): void {
  playFlip("ice", "pillar", x, y + 4, 820, delay, Math.min(1.3, 0.8 + size * 0.3));
  playFlip("ice", "burst", x, y - 16, 520, delay, size);
  fxFlash(x, y - 8, "#aee8ff", 24 * size, 240, delay);
  for (let k = 0; k < many(12 * size); k++) {
    const a = rnd() * Math.PI * 2;
    const [vx, vy] = A(a, 40 + rnd() * 80);
    spawn({ x, y, z: 8, vx, vy, vz: 70 + rnd() * 80, grav: 360, drag: 0.6, life: 600 + rnd() * 300, delay, spr: shardSprite(), s0: 1 + rnd() * 0.6 });
  }
  for (let k = 0; k < many(5 * size); k++) {
    const a = rnd() * Math.PI * 2;
    const [vx, vy] = A(a, 14);
    spawn({ x, y, z: 2, vx, vy, vz: 4, drag: 1, life: 1300, delay: delay + 60, spr: smokeSprite("#dff4ff", k), s0: 0.6, s1: 1.6 * size, a: 0.55, wob: 3 });
  }
  for (let k = 0; k < many(10); k++) spawn({ x: x + (rnd() - 0.5) * 30, y: y + (rnd() - 0.5) * 12, z: rnd() * 30, vz: 10, life: 700, delay: delay + rnd() * 400, spr: sparkSprite("#ffffff", 0), add: true });
}

/** Rayo desde arriba (o de un punto a otro) con destello y chispas */
export function fxLightning(x0: number, y0: number, x1: number, y1: number, life = 260, delay = 0): void {
  playFlip("storm", "pillar", x1, y1 + 4, 700, delay, 1);
  playFlip("light", "burst", x1, y1 - 14, 480, delay, 0.9);
  bolt(x0, y0, x1, y1, "#a8d8ff", life, delay);
  fxFlash(x1, y1, "#cfe8ff", 30, life, delay);
  for (let k = 0; k < many(10); k++) {
    const a = rnd() * Math.PI * 2;
    spawn({ x: x1, y: y1, vx: Math.cos(a) * 120, vy: Math.sin(a) * 60, vz: 40, grav: 300, drag: 1.5, life: 400, delay, spr: sparkSprite(k % 2 ? "#ffe066" : "#ffffff", 0), add: true });
  }
}

/** Oscuridad: humo negro-morado que se retuerce y orbes que giran */
export function fxDark(x: number, y: number, col = "#8a4ad8", size = 1, delay = 0): void {
  playFlip("dark", "pillar", x, y + 4, 820, delay, Math.min(1.3, 0.8 + size * 0.3));
  playFlip("dark", "burst", x, y - 16, 520, delay, size);
  fxFlash(x, y - 10, col, 24 * size, 500, delay);
  for (let k = 0; k < many(10 * size); k++) {
    const a = rnd() * Math.PI * 2;
    const [vx, vy] = A(a, 16 + rnd() * 20);
    spawn({ x, y, z: 4, vx, vy, vz: 20 + rnd() * 20, drag: 1, life: 900 + rnd() * 600, delay: delay + rnd() * 150, spr: smokeSprite(k % 2 ? "#2a1a3a" : "#4a2a6a", k), s0: 0.5, s1: 1.5 * size, a: 0.85, wob: 10 });
  }
  for (let k = 0; k < many(8 * size); k++) {
    const a = (k / 8) * Math.PI * 2;
    spawn({ x: x + Math.cos(a) * 16, y: y + Math.sin(a) * 7, vz: 26, vx: -Math.sin(a) * 30, vy: Math.cos(a) * 14, life: 800, delay, spr: glowSprite(col, 6), add: true, wob: 6 });
  }
}

/** Veneno: burbujas que suben y revientan, neblina verde */
export function fxPoison(x: number, y: number, size = 1, delay = 0): void {
  playFlip("nature", "burst", x, y - 14, 520, delay, size * 0.9);
  for (let k = 0; k < many(12 * size); k++) {
    spawn({ x: x + (rnd() - 0.5) * 26 * size, y: y + (rnd() - 0.5) * 10, vz: 16 + rnd() * 24, life: 600 + rnd() * 600, delay: delay + rnd() * 400, spr: bubbleSprite(k % 3 ? "#7ae07a" : "#b0f060"), s0: 0.8 + rnd() * 0.6, wob: 5 });
  }
  for (let k = 0; k < many(4 * size); k++) spawn({ x: x + (rnd() - 0.5) * 20, y, z: 2, vx: (rnd() - 0.5) * 16, vz: 4, life: 1400, delay, spr: smokeSprite("#6ac05a", k), s0: 0.7, s1: 1.6 * size, a: 0.5, wob: 4 });
}

/** Luz sagrada: columna de luz que baja, anillo dorado y destellos que caen como plumas */
export function fxHoly(x: number, y: number, size = 1, delay = 0): void {
  playFlip("light", "pillar", x, y + 4, 820, delay, Math.min(1.3, 0.8 + size * 0.3));
  playFlip("light", "burst", x, y - 16, 520, delay, size);
  ring(x, y, "#ffe08a", 26 * size, 600, delay, 2);
  fxFlash(x, y - 6, "#fff2a8", 26 * size, 400, delay);
  for (let k = 0; k < many(10 * size); k++) spawn({ x: x + (rnd() - 0.5) * 40, y: y + (rnd() - 0.5) * 14, z: 60 + rnd() * 50, vz: -30 - rnd() * 20, life: 1000, delay: delay + rnd() * 300, spr: sparkSprite(k % 2 ? "#fff2a8" : "#ffffff", k % 3 === 0 ? 1 : 0), add: true, wob: 10 });
}

/** Proyectil mágico de un punto a otro: cabeza brillante con estela según el elemento */
export function fxProjectile(x0: number, y0: number, x1: number, y1: number, ms: number, el: string, col: string, arc = 0): void {
  emitters.push({
    age: 0,
    life: ms,
    tick: (e, dt) => {
      const t = Math.min(1, e.age / ms);
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      const z = Math.sin(t * Math.PI) * arc;
      // la cabeza: el cometa dibujado, apuntando hacia donde va (y un brillo)
      spawn({ x, y, z, life: 60, spr: glowSprite(col, 12), s0: 1, add: true });
      if (P.n < budget) {
        const j = P.n++;
        P.x[j] = x;
        P.y[j] = y - z;
        P.z[j] = 0;
        P.vx[j] = P.vy[j] = P.vz[j] = P.grav[j] = P.drag[j] = 0;
        P.age[j] = 0;
        P.life[j] = Math.max(20, dt + 4);
        P.s0[j] = P.s1[j] = 1.2;
        P.a0[j] = 1;
        P.spr[j] = flip(el === "storm" ? "light" : EL_SHEET[el] ?? elOfColor(col), "orb");
        P.add[j] = 0;
        P.kind[j] = 4;
        P.anim[j] = 0;
        P.wob[j] = 0;
        // ángulo en pantalla (con el arco)
        const t2 = Math.min(1, t + 0.02);
        const z2 = Math.sin(t2 * Math.PI) * arc;
        P.ex[j] = Math.atan2((y1 - y0) * 0.02 - (z2 - z), (x1 - x0) * 0.02);
      }
      const n = Math.floor(dt * 0.12 * quality + rnd());
      for (let k = 0; k < n; k++) {
        if (el === "fire") spawn({ x: x + (rnd() - 0.5) * 6, y, z: z - 8, vz: 30, life: 260, spr: flameSprite("fire"), s0: 1, s1: 0.4, anim: 1, add: true });
        else if (el === "poison") spawn({ x, y, z, vz: 10, life: 400, spr: bubbleSprite("#7ae07a"), s0: 0.8, wob: 4 });
        else if (el === "dark" || el === "shadow") spawn({ x, y, z, vz: 8, life: 500, spr: smokeSprite("#3a2050", k), s0: 0.4, s1: 0.9, a: 0.8, wob: 6 });
        else spawn({ x: x + (rnd() - 0.5) * 6, y: y + (rnd() - 0.5) * 4, z, vz: (rnd() - 0.5) * 20, life: 320, spr: sparkSprite(k % 2 ? col : "#ffffff", 0), add: true });
      }
    },
  });
}

/** Qué hoja dibujada usa cada elemento */
const EL_SHEET: Record<string, string> = { fire: "fire", ice: "ice", storm: "light", holy: "light", dark: "dark", shadow: "dark", poison: "nature", song: "arcane", summon: "arcane", arcane: "arcane" };
/** El impacto según el elemento (en una casilla o donde llega el proyectil) */
export function fxElement(el: string, x: number, y: number, col: string, size = 1, delay = 0): void {
  switch (el) {
    case "fire":
      fxPack("fire", x, y - 18, 620, delay, size);
      playFlip("fire", "pillar", x, y + 4, 820, delay, Math.min(1.3, 0.8 + size * 0.3));
      playFlip("fire", "burst", x, y - 16, 520, delay, size);
      fxBurn(x, y, 500 * size, 0.9 * size, "fire", delay);
      break;
    case "ice":
      fxPack("ice", x, y - 16, 700, delay, 0.55 * size);
      fxIce(x, y, size, delay);
      break;
    case "storm":
      fxLightning(x + (rnd() - 0.5) * 30, y - 170, x, y, 220, delay);
      break;
    case "holy":
      fxPack("holy", x, y - 18, 650, delay, size);
      fxHoly(x, y, size, delay);
      break;
    case "dark":
    case "shadow":
      fxPack("dark", x, y - 22, 700, delay, size);
      fxDark(x, y, col, size, delay);
      break;
    case "poison":
      fxPack("nature", x, y - 14, 700, delay, 0.5 * size);
      fxPoison(x, y, size, delay);
      break;
    case "slam":
    case "trap":
      ring(x, y, col, 26 * size, 380, delay, 3);
      for (let k = 0; k < many(8); k++) {
        const a = rnd() * Math.PI * 2;
        const [vx, vy] = A(a, 40 + rnd() * 50);
        spawn({ x, y, z: 6, vx, vy, vz: 80 + rnd() * 60, grav: 420, drag: 0.5, life: 600, delay, spr: chunkSprite("#7a6a5a", k) });
      }
      for (let k = 0; k < many(4); k++) spawn({ x, y, z: 4, vx: (rnd() - 0.5) * 50, vy: (rnd() - 0.5) * 20, vz: 10, drag: 1.4, life: 800, delay, spr: smokeSprite("#b8a890", k), s0: 0.5, s1: 1.4, a: 0.7 });
      break;
    case "summon":
      fxCast(x, y, col, 700, false);
      playFlip("arcane", "burst", x, y - 16, 520, delay, size);
      break;
    default:
      if (el === "arcane") playFlip("arcane", "pillar", x, y + 4, 700, delay, 1);
      if (el === "arcane") fxPack("arcane", x, y - 18, 650, delay, size);
      fxMagicBurst(x, y - 16, col, size, delay);
  }
}

/** Mancha de luz sobre una casilla (marca el área de una habilidad) */
export function fxTile(x: number, y: number, col: string, delay = 0, life = 500): void {
  spawn({ x, y, life, delay, spr: glowSprite(col, 20), s0: 1.4, s1: 1.1, a: 0.55, add: true, anim: 3 });
}

// ── ambiente: brasas, humo de chimeneas, magia de los cristales, niebla ──
/** Llama un emisor «sigue saliendo»: rate partículas por segundo (con la calidad) */
function chance(rate: number, dt: number): boolean {
  return rnd() < rate * quality * dt * 0.001;
}
export function ambientFire(x: number, y: number, dt: number, big = 1): void {
  if (P.n > budget * 0.7) return;
  if (chance(4 * big, dt)) spawn({ x: x + (rnd() - 0.5) * 10 * big, y, z: 6, vx: (rnd() - 0.5) * 14, vz: 30 + rnd() * 40, life: 900 + rnd() * 700, spr: sparkSprite(rnd() < 0.5 ? "#ffb04a" : "#ff7a2a", 0), add: true, wob: 12 });
  if (chance(1.6 * big, dt)) spawn({ x: x + (rnd() - 0.5) * 6, y, z: 18 * big, vx: 6, vz: 16 + rnd() * 10, life: 2200 + rnd() * 1200, spr: smokeSprite("#6a6270", Math.floor(rnd() * 6)), s0: 0.35 * big, s1: 1.3 * big, a: 0.42, wob: 10 });
}
export function ambientSmoke(x: number, y: number, dt: number): void {
  if (P.n > budget * 0.7) return;
  if (chance(1.4, dt)) spawn({ x: x + (rnd() - 0.5) * 4, y, vx: 5 + rnd() * 5, vz: 14 + rnd() * 8, life: 2600 + rnd() * 1400, spr: smokeSprite("#c8c4cc", Math.floor(rnd() * 6)), s0: 0.35, s1: 1.5, a: 0.55, wob: 8 });
}
export function ambientMagic(x: number, y: number, col: string, dt: number, spread = 10, rate = 3): void {
  if (P.n > budget * 0.7) return;
  if (chance(rate, dt)) spawn({ x: x + (rnd() - 0.5) * spread * 2, y: y + (rnd() - 0.5) * spread * 0.6, vz: 16 + rnd() * 20, life: 1400 + rnd() * 900, spr: sparkSprite(rnd() < 0.3 ? "#ffffff" : col, rnd() < 0.25 ? 1 : 0), add: true, wob: 8 });
}
export function ambientBubbles(x: number, y: number, col: string, dt: number): void {
  if (P.n > budget * 0.7) return;
  if (chance(3, dt)) spawn({ x: x + (rnd() - 0.5) * 14, y, vz: 12 + rnd() * 10, life: 700 + rnd() * 500, spr: bubbleSprite(col), s0: 0.7 + rnd() * 0.5, wob: 3 });
  if (chance(0.8, dt)) spawn({ x, y, z: 6, vz: 12, vx: 4, life: 2200, spr: smokeSprite("#cfeecf", Math.floor(rnd() * 6)), s0: 0.4, s1: 1.2, a: 0.4, wob: 8 });
}
/** Niebla rasante dentro de un rectángulo (lo que se ve): mantiene unas cuantas */
let mistAlive = 0;
export function ambientMist(x0: number, y0: number, x1: number, y1: number, dt: number, amount: number): void {
  if (amount <= 0 || P.n > budget * 0.7) return;
  const want = Math.round(22 * amount * quality * Math.min(2, ((x1 - x0) * (y1 - y0)) / (1400 * 800)));
  if (mistAlive < want && chance(6, dt)) {
    const life = 9000 + rnd() * 5000;
    spawn({ x: x0 + rnd() * (x1 - x0), y: y0 + rnd() * (y1 - y0), z: 4, vx: 6 + rnd() * 6, vy: (rnd() - 0.5) * 3, life, spr: mistSprite(Math.floor(rnd() * 4)), s0: 1.4 + rnd() * 1.2, s1: 1.9 + rnd() * 1.2, a: 0.32 * amount, anim: 4 });
  }
}

/** Los dibujos más usados se preparan de a poco al principio (sin tirones al primer efecto) */
let warmed = false;
function prewarm(): void {
  if (warmed) return;
  warmed = true;
  const jobs: Array<() => unknown> = [
    () => flameSprite("fire"),
    () => smokeSprite("#4a4248", 0),
    () => smokeSprite("#2e282e", 1),
    () => runeSprite("#c07aff"),
    () => glowSprite("#ffcf6a", 32),
    () => flameSprite("blue"),
    () => sparkSprite("#ffffff", 0),
    () => sparkSprite("#ffffff", 1),
    () => sparkSprite("#ffffff", 2),
    () => mistSprite(0),
    () => mistSprite(1),
    () => shardSprite(),
  ];
  for (let v = 0; v < 6; v++) {
    jobs.push(() => smokeSprite("#6a6270", v), () => smokeSprite("#c8c4cc", v));
  }
  const next = () => {
    const j = jobs.shift();
    if (!j) return;
    j();
    window.setTimeout(next, 30);
  };
  window.setTimeout(next, 400);
}

// ════════════════ avanzar y dibujar ════════════════
let lastT = 0;
let ownerKey = "";
/** Avanza y dibuja todo (en coordenadas del cuarto). view: lo que se ve, para no dibujar lo de fuera */
export function drawParticles(g: CanvasRenderingContext2D, now: number, owner: string, [vx0, vy0, vx1, vy1]: number[]): void {
  prewarm();
  if (owner !== ownerKey) {
    ownerKey = owner;
    clearFx();
  }
  const dt = Math.min(50, Math.max(0, now - (lastT || now)));
  lastT = now;
  const ds = dt / 1000;
  // emisores
  for (let i = emitters.length - 1; i >= 0; i--) {
    const e = emitters[i];
    e.age += dt;
    if (e.age >= 0) e.tick(e, dt);
    if (e.age > e.life) emitters.splice(i, 1);
  }
  // mover
  mistAlive = 0;
  for (let i = P.n - 1; i >= 0; i--) {
    P.age[i] += dt;
    if (P.age[i] > P.life[i]) {
      kill(i);
      continue;
    }
    if (P.age[i] < 0) continue;
    const k = Math.exp(-P.drag[i] * ds);
    P.vx[i] *= k;
    P.vy[i] *= k;
    P.vz[i] = P.vz[i] * k - P.grav[i] * ds;
    P.x[i] += P.vx[i] * ds;
    P.y[i] += P.vy[i] * ds;
    P.z[i] += P.vz[i] * ds;
    // lo que cae no atraviesa el piso: se queda y se apaga
    if (P.z[i] < 0 && P.grav[i] > 0) {
      P.z[i] = 0;
      P.vz[i] = -P.vz[i] * 0.25;
      P.vx[i] *= 0.6;
      P.vy[i] *= 0.6;
    }
    if (P.anim[i] === 4) mistAlive++;
  }
  // dibujar: primero lo normal, luego lo que suma luz
  g.save();
  g.imageSmoothingEnabled = false;
  for (const pass of [0, 1]) {
    g.globalCompositeOperation = pass ? "lighter" : "source-over";
    for (let i = 0; i < P.n; i++) {
      if (P.add[i] !== pass || P.age[i] < 0) continue;
      const t = P.age[i] / P.life[i];
      let x = P.x[i];
      const y = P.y[i] - P.z[i];
      if (P.wob[i]) x += Math.sin(P.age[i] / 260 + P.seed[i]) * P.wob[i] * Math.min(1, t * 3);
      if (x < vx0 - 120 || x > vx1 + 120 || y < vy0 - 200 || y > vy1 + 80) continue;
      // se aparece rápido y se apaga al final (la niebla, despacito)
      const fin = P.kind[i] >= 3 ? 1 : P.anim[i] === 4 ? Math.min(1, t * 5, (1 - t) * 4) : Math.min(1, (1 - t) * 3.2);
      const alpha = P.a0[i] * fin;
      if (alpha <= 0.01) continue;
      g.globalAlpha = Math.min(1, alpha);
      const kd = P.kind[i];
      if (kd === 1) {
        // onda (anillo) en el piso
        const r = P.s0[i] + (P.s1[i] - P.s0[i]) * (1 - (1 - t) * (1 - t));
        g.strokeStyle = P.col[i];
        g.lineWidth = Math.max(1, P.spr[i] * (1 - t));
        g.beginPath();
        g.ellipse(x, y, r, r * 0.5, 0, 0, Math.PI * 2);
        g.stroke();
        continue;
      }
      if (kd === 2) {
        drawBolt(g, x, y, P.ex[i], P.ey[i], P.col[i], Math.floor(P.age[i] / 45) + P.seed[i]);
        continue;
      }
      if (kd === 3 || kd === 4) {
        const fl = flips[P.spr[i]];
        const im = fl ? loadImg(fl.name) : null;
        if (!im) continue;
        const nf = Math.max(1, Math.floor(im.naturalWidth / fl.fw));
        const fr = kd === 3 ? Math.min(nf - 1, Math.floor(t * nf)) : Math.floor(P.age[i] / 60) % nf;
        const w = fl.fw * P.s0[i];
        const h = fl.fh * P.s0[i];
        if (kd === 4) {
          g.save();
          g.translate(Math.round(x), Math.round(y));
          g.rotate(P.ex[i]);
          g.drawImage(im, fr * fl.fw, 0, fl.fw, fl.fh, Math.round(-w * 0.75), Math.round(-h / 2), Math.round(w), Math.round(h));
          g.restore();
        } else g.drawImage(im, fr * fl.fw, 0, fl.fw, fl.fh, Math.round(x - w / 2), Math.round(y - h * fl.ay), Math.round(w), Math.round(h));
        continue;
      }
      const sp = sprites[P.spr[i]];
      if (!sp) continue;
      const s = P.s0[i] + (P.s1[i] - P.s0[i]) * t;
      let fr = 0;
      const nf = sp.frames.length;
      if (nf > 1) fr = P.anim[i] === 1 ? Math.floor(t * nf * 1.6 + P.seed[i]) % nf : Math.floor(P.age[i] / 70 + P.seed[i]) % nf;
      const w = sp.w * s;
      const h = sp.h * s;
      g.drawImage(sp.frames[fr], Math.round(x - w / 2), Math.round(y - h * sp.ay), Math.round(w), Math.round(h));
    }
  }
  g.restore();
}

/** Rayo quebrado con ramitas y halo */
function drawBolt(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, col: string, seed: number): void {
  const pts: Array<[number, number]> = [[x0, y0]];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const n = Math.max(6, Math.round(len / 18));
  for (let i = 1; i < n; i++) {
    const o = (r01(seed, i) - 0.5) * 2 * Math.min(16, len / 8);
    pts.push([x0 + (dx * i) / n + nx * o, y0 + (dy * i) / n + ny * o]);
  }
  pts.push([x1, y1]);
  const line = (w: number, c: string, list: Array<[number, number]>) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.lineJoin = "miter";
    g.beginPath();
    list.forEach(([x, y], i) => (i ? g.lineTo(Math.round(x), Math.round(y)) : g.moveTo(Math.round(x), Math.round(y))));
    g.stroke();
  };
  const a = g.globalAlpha;
  g.globalAlpha = a * 0.35;
  line(9, col, pts);
  g.globalAlpha = a;
  line(3, col, pts);
  line(1, "#ffffff", pts);
  // ramitas
  for (let b = 0; b < 2; b++) {
    const k = 1 + Math.floor(r01(seed, 50 + b) * (n - 2));
    const [bx, by] = pts[k];
    const br: Array<[number, number]> = [[bx, by]];
    for (let j = 1; j <= 3; j++) br.push([bx + nx * j * 7 * (b ? 1 : -1) + (dx / n) * j * 0.6 + (r01(seed, j + b * 9) - 0.5) * 8, by + ny * j * 7 * (b ? 1 : -1) + (dy / n) * j * 0.6]);
    line(2, col, br);
  }
}
