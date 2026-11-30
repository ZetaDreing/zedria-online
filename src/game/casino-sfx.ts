// Sonidos del casino. La ruleta usa los MISMOS sonidos que la ruleta del
// overlay de la app (arranque, «tic» de cada casilla, la bola que cae, premio);
// lo demás usa los sintetizados del overlay (fichas, cartas, premios…).
// Todo respeta el botón de sonido del club.

import { synthSounds } from "@/overlay/utils/synth-sounds";
import { soundOn } from "./sounds";

const URLS = {
  tick: new URL("./sfx/roulette-tick.mp3", import.meta.url).href,
  spinStart: new URL("./sfx/roulette-spin-start.mp3", import.meta.url).href,
  reveal: new URL("./sfx/roulette-reveal.mp3", import.meta.url).href,
  win: new URL("./sfx/roulette-win.mp3", import.meta.url).href,
  jackpot: new URL("./sfx/roulette-jackpot.mp3", import.meta.url).href,
};
type Sample = keyof typeof URLS;

let ctx: AudioContext | null = null;
const buffers = new Map<Sample, AudioBuffer | null>();
const loading = new Map<Sample, Promise<AudioBuffer | null>>();

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function load(name: Sample): Promise<AudioBuffer | null> {
  if (buffers.has(name)) return Promise.resolve(buffers.get(name) ?? null);
  const busy = loading.get(name);
  if (busy) return busy;
  const c = audio();
  if (!c) return Promise.resolve(null);
  const p = fetch(URLS[name])
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((b) => c.decodeAudioData(b))
    .catch(() => null)
    .then((buf) => {
      buffers.set(name, buf);
      loading.delete(name);
      return buf;
    });
  loading.set(name, p);
  return p;
}

/** Cargar de antemano (al abrir la mesa) para que el primer «tic» no llegue tarde */
export function preloadCasino(): void {
  for (const k of Object.keys(URLS) as Sample[]) void load(k);
}

function sample(name: Sample, volume: number, rate = 1, fallback?: () => void): void {
  if (!soundOn()) return;
  const c = audio();
  if (!c) return;
  const go = (buf: AudioBuffer | null) => {
    if (!buf) return fallback?.();
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.1, rate);
    const g = c.createGain();
    g.gain.value = volume;
    src.connect(g).connect(c.destination);
    src.start();
  };
  const buf = buffers.get(name);
  if (buf !== undefined) go(buf);
  else void load(name).then(go);
}

function synth(fn: () => void): void {
  if (!soundOn()) return;
  try {
    synthSounds.init();
    fn();
  } catch {
    /* sin audio */
  }
}

export const sfx = {
  // ── ruleta (sonidos del overlay) ──
  spinStart: () => sample("spinStart", 0.45, 1 + (Math.random() * 0.1 - 0.05)),
  /** Una casilla pasa bajo la bola. progress 0→1: al final suena más bajito y grave */
  wheelTick: (progress: number) =>
    sample("tick", 0.12 + (1 - progress) * 0.3, 1 + (0.12 - (1 - progress) * 0.3) + (Math.random() * 0.24 - 0.12), () => synthSounds.tick()),
  reveal: () => sample("reveal", 0.55),
  rouletteWin: () => sample("win", 0.7, 1, () => synth(() => synthSounds.win())),
  jackpot: () => sample("jackpot", 0.6, 1, () => synth(() => synthSounds.win())),

  // ── fichas y botones ──
  chip: () => synth(() => synthSounds.bet()),
  clearChips: () => synth(() => synthSounds.shuffle()),
  pick: () => synth(() => synthSounds.tick(400)),
  /** Últimos segundos de un reloj */
  countdown: (urgent: boolean) => synth(() => synthSounds.tick(urgent ? 600 : 0)),

  // ── cartas ──
  deal: () => synth(() => synthSounds.flip()),
  shuffle: () => synth(() => synthSounds.shuffle()),
  turn: () => synth(() => synthSounds.hint()),
  bjWin: () => synth(() => (synthSounds.coinWin(), window.setTimeout(() => synthSounds.win(), 220))),
  blackjack: () => sample("jackpot", 0.55, 1.05, () => synth(() => synthSounds.win())),
  push: () => synth(() => synthSounds.hint()),
  lose: () => synth(() => synthSounds.timeout()),

  // ── tragamonedas ──
  lever: () => sample("spinStart", 0.4, 1.25, () => synth(() => synthSounds.shuffle())),
  reelTick: () => sample("tick", 0.08, 1.4 + Math.random() * 0.2, () => synthSounds.tick(200)),
  reelStop: (i: number) => synth(() => synthSounds.tick(-500 + i * 250)),
  slotWin: () => synth(() => (synthSounds.coinWin(), window.setTimeout(() => synthSounds.coinWin(), 140))),
  slotBig: () => sample("jackpot", 0.65, 1, () => synth(() => synthSounds.win())),
  slotLose: () => synth(() => synthSounds.tick(-700)),
};
