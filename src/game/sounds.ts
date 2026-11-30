// Sonidos del club: suavecitos y hechos con el navegador (sin archivos).
// Se pueden apagar; la preferencia se recuerda en este navegador.

type Kind = "msg" | "enter" | "coin" | "gift" | "error" | "click" | "chip" | "spin" | "card" | "turn" | "win" | "place" | "rotate" | "pickup" | "toggle" | "like" | "pop" | "dress" | "door" | "open" | "send" | "cast" | "plop" | "bite" | "reel" | "catch" | "escape";

const KEY = "club-sound";
let on = true;
try {
  on = localStorage.getItem(KEY) !== "off";
} catch {
  /* sin almacenamiento */
}
let ctx: AudioContext | null = null;
let last = 0;

export function soundOn(): boolean {
  return on;
}

export function setSoundOn(v: boolean): void {
  on = v;
  try {
    localStorage.setItem(KEY, v ? "on" : "off");
  } catch {
    /* sin almacenamiento */
  }
}

const NOTES: Record<Kind, Array<[number, number]>> = {
  // [frecuencia, duración en s]
  msg: [[880, 0.06]],
  enter: [
    [660, 0.07],
    [990, 0.09],
  ],
  coin: [
    [988, 0.07],
    [1319, 0.14],
  ],
  gift: [
    [784, 0.08],
    [988, 0.08],
    [1175, 0.08],
    [1568, 0.18],
  ],
  error: [[220, 0.14]],
  click: [[1200, 0.03]],
  chip: [
    [1500, 0.025],
    [1900, 0.03],
  ],
  spin: [
    [520, 0.05],
    [560, 0.05],
    [600, 0.05],
    [640, 0.05],
    [680, 0.06],
  ],
  card: [[700, 0.03]],
  turn: [
    [880, 0.06],
    [1175, 0.08],
  ],
  // Muebles: al poner suena «toc», al girar un barrido, al guardar sube
  place: [
    [180, 0.05],
    [120, 0.08],
  ],
  rotate: [
    [520, 0.04],
    [700, 0.04],
  ],
  pickup: [
    [300, 0.04],
    [600, 0.06],
  ],
  toggle: [
    [1046, 0.04],
    [1568, 0.05],
  ],
  like: [
    [880, 0.05],
    [1320, 0.05],
    [1760, 0.12],
  ],
  pop: [[660, 0.05]],
  dress: [
    [740, 0.05],
    [880, 0.05],
    [1175, 0.1],
  ],
  door: [
    [392, 0.06],
    [523, 0.06],
    [659, 0.1],
  ],
  open: [[990, 0.035]],
  send: [[1320, 0.03]],
  // Pesca
  cast: [
    [740, 0.04],
    [560, 0.04],
    [420, 0.05],
  ],
  plop: [
    [240, 0.04],
    [170, 0.07],
  ],
  bite: [
    [1175, 0.06],
    [1568, 0.06],
    [1175, 0.06],
    [1568, 0.08],
  ],
  reel: [[1750, 0.012]],
  catch: [
    [659, 0.07],
    [784, 0.07],
    [988, 0.07],
    [1319, 0.16],
  ],
  escape: [
    [440, 0.08],
    [330, 0.08],
    [247, 0.14],
  ],
  win: [
    [784, 0.07],
    [988, 0.07],
    [1175, 0.07],
    [1568, 0.1],
    [1319, 0.07],
    [1568, 0.2],
  ],
};

export function play(kind: Kind): void {
  if (!on) return;
  const now = performance.now();
  // Sin metralleta de sonidos (p. ej. muchos mensajes juntos)
  if ((kind === "msg" || kind === "card" || kind === "chip" || kind === "reel") && now - last < 90) return;
  last = now;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    let t = ctx.currentTime;
    for (const [f, d] of NOTES[kind]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = kind === "error" || kind === "place" || kind === "pickup" || kind === "plop" || kind === "escape" ? "triangle" : kind === "like" || kind === "dress" || kind === "door" ? "sine" : "square";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + d + 0.02);
      t += d * 0.9;
    }
  } catch {
    /* sin audio */
  }
}
