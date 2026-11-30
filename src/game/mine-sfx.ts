// Sonidos de la mina: golpes, picos, críticos, avisos de los monstruos…
// Sintetizados al momento (ruido filtrado y tonos), sin archivos. Respetan el
// botón de sonido del club.

import { soundOn } from "./sounds";

export type MineSfx = "swing" | "hit" | "crit" | "kill" | "pick" | "break" | "hurt" | "tell" | "dodge" | "level" | "forge" | "stat" | "loot" | "heavy" | "roar" | "boom" | "warn" | "stun" | "victory" | "phase" | "crumble";

let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;
const lastAt: Partial<Record<MineSfx, number>> = {};

function ac(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return ctx;
  } catch {
    return null;
  }
}

/** Eco de cueva para los hechizos (reverberación hecha con ruido que se apaga) */
let revIn: GainNode | null = null;
function verb(c: AudioContext): GainNode {
  if (!revIn) {
    const len = Math.floor(c.sampleRate * 1.9);
    const b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8);
    }
    const cv = c.createConvolver();
    cv.buffer = b;
    revIn = c.createGain();
    revIn.gain.value = 0.32;
    revIn.connect(cv).connect(c.destination);
  }
  return revIn;
}
let wet = false;

/** Ráfaga de ruido filtrado (golpes, silbidos, piedras) */
function noise(c: AudioContext, t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, vol: number, q = 1): void {
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(c.destination);
  if (wet) g.connect(verb(c));
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.02);
}

/** Tono con barrido (de f0 a f1) */
function tone(c: AudioContext, t: number, dur: number, type: OscillatorType, f0: number, f1: number, vol: number): void {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  if (wet) g.connect(verb(c));
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** Suena algo de la mina. `vol` < 1 para lo que hacen los demás (se oye más bajito) */
export function sfx(kind: MineSfx, vol = 1): void {
  if (!soundOn()) return;
  const nowMs = performance.now();
  // Sin metralleta: el mismo sonido no se repite más rápido que esto
  const gap = kind === "pick" || kind === "hit" || kind === "swing" ? 45 : 70;
  if (nowMs - (lastAt[kind] ?? 0) < gap) return;
  lastAt[kind] = nowMs;
  const c = ac();
  if (!c) return;
  const t = c.currentTime + 0.005;
  const v = (x: number) => Math.max(0.0002, x * vol);
  switch (kind) {
    case "swing":
      noise(c, t, 0.14, "bandpass", 900, 3200, v(0.09), 1.4);
      break;
    case "heavy":
      noise(c, t, 0.22, "bandpass", 400, 1500, v(0.11), 1.2);
      break;
    case "hit":
      noise(c, t, 0.08, "lowpass", 2400, 400, v(0.16));
      tone(c, t, 0.09, "triangle", 220, 90, v(0.12));
      break;
    case "crit":
      noise(c, t, 0.1, "lowpass", 3200, 500, v(0.18));
      tone(c, t, 0.1, "triangle", 260, 90, v(0.14));
      tone(c, t + 0.03, 0.16, "square", 1568, 2093, v(0.04));
      tone(c, t + 0.08, 0.2, "square", 2093, 2637, v(0.03));
      break;
    case "kill":
      tone(c, t, 0.22, "square", 520, 90, v(0.05));
      noise(c, t + 0.04, 0.2, "bandpass", 1800, 300, v(0.1), 0.8);
      tone(c, t + 0.16, 0.08, "sine", 880, 1320, v(0.06));
      break;
    case "pick":
      noise(c, t, 0.05, "highpass", 3000, 1800, v(0.12));
      tone(c, t, 0.07, "square", 1760 + Math.random() * 300, 1400, v(0.035));
      tone(c, t, 0.05, "triangle", 160, 90, v(0.08));
      break;
    case "break":
      noise(c, t, 0.28, "lowpass", 1800, 150, v(0.22));
      noise(c, t + 0.05, 0.18, "bandpass", 2600, 900, v(0.07), 2);
      tone(c, t, 0.16, "triangle", 130, 55, v(0.12));
      break;
    case "hurt":
      tone(c, t, 0.18, "square", 330, 110, v(0.06));
      noise(c, t, 0.12, "lowpass", 900, 200, v(0.15));
      break;
    case "tell":
      tone(c, t, 0.06, "square", 1175, 1175, v(0.035));
      tone(c, t + 0.09, 0.08, "square", 1568, 1568, v(0.035));
      break;
    case "dodge":
      noise(c, t, 0.16, "bandpass", 1200, 4200, v(0.07), 2);
      tone(c, t + 0.06, 0.14, "sine", 1319, 1976, v(0.06));
      break;
    case "level":
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(c, t + i * 0.08, 0.22, "square", f, f, v(0.035)));
      tone(c, t + 0.42, 0.5, "triangle", 1568, 1568, v(0.06));
      break;
    case "forge":
      for (const [f, a] of [
        [880, 0.06],
        [1390, 0.04],
        [2210, 0.03],
        [3150, 0.02],
      ] as const)
        tone(c, t, 0.7, "sine", f, f * 0.995, v(a));
      noise(c, t, 0.05, "highpass", 4000, 2500, v(0.12));
      break;
    case "stat":
      tone(c, t, 0.08, "square", 660, 990, v(0.04));
      tone(c, t + 0.07, 0.12, "square", 990, 1320, v(0.04));
      break;
    case "loot":
      tone(c, t, 0.06, "square", 1319, 1319, v(0.03));
      tone(c, t + 0.05, 0.1, "square", 1976, 1976, v(0.03));
      break;
    case "roar":
      // Rugido: ruido grave que sube y baja con un tono rasposo
      noise(c, t, 1.3, "lowpass", 300, 900, v(0.22), 2);
      noise(c, t + 0.15, 1.0, "bandpass", 500, 180, v(0.18), 3);
      tone(c, t, 1.2, "sawtooth", 70, 48, v(0.08));
      tone(c, t + 0.1, 1.0, "sawtooth", 104, 66, v(0.05));
      break;
    case "boom":
      // Impacto pesado (azote, piedra que cae)
      tone(c, t, 0.5, "sine", 110, 32, v(0.32));
      noise(c, t, 0.45, "lowpass", 1400, 90, v(0.3));
      noise(c, t + 0.06, 0.3, "bandpass", 2200, 600, v(0.06), 1.5);
      break;
    case "warn":
      // Aviso del jefe: dos golpes graves
      tone(c, t, 0.14, "square", 196, 180, v(0.05));
      tone(c, t + 0.16, 0.18, "square", 147, 130, v(0.05));
      noise(c, t, 0.2, "lowpass", 500, 120, v(0.08));
      break;
    case "stun":
      noise(c, t, 0.6, "lowpass", 2200, 100, v(0.34));
      tone(c, t, 0.6, "sine", 90, 30, v(0.3));
      [1568, 1760, 1568, 1760].forEach((f, i) => tone(c, t + 0.35 + i * 0.09, 0.08, "square", f, f, v(0.025)));
      break;
    case "phase":
      tone(c, t, 0.9, "sawtooth", 55, 82, v(0.08));
      [392, 466, 587].forEach((f, i) => tone(c, t + i * 0.14, 0.4, "square", f, f, v(0.04)));
      break;
    case "crumble":
      for (let k = 0; k < 6; k++) noise(c, t + k * 0.12, 0.35, "lowpass", 1600, 90, v(0.2 - k * 0.025));
      tone(c, t, 1.2, "sine", 80, 25, v(0.25));
      break;
    case "victory":
      [523, 659, 784, 1047].forEach((f, i) => tone(c, t + i * 0.12, 0.3, "square", f, f, v(0.045)));
      [784, 988, 1175, 1568].forEach((f, i) => tone(c, t + 0.55 + i * 0.1, 0.5, "triangle", f, f, v(0.05)));
      tone(c, t + 1.0, 1.0, "square", 1047, 1047, v(0.035));
      break;
  }
}

/** Tono con entrada suave (coros, campanas largas) */
function pad(c: AudioContext, t: number, dur: number, type: OscillatorType, f: number, vol: number, attack = 0.12): void {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  if (wet) g.connect(verb(c));
  o.start(t);
  o.stop(t + dur + 0.02);
}

const spellAt: Record<string, number> = {};
/**
 * Sonido de un hechizo según su elemento: «cast» al lanzarlo y «hit» cuando
 * pega. Las definitivas (big) suenan más fuerte y con un retumbo extra.
 */
export function spellSfx(el: string, phase: "cast" | "hit", vol = 1, big = false): void {
  if (!soundOn()) return;
  const key = el + phase;
  const nowMs = performance.now();
  if (nowMs - (spellAt[key] ?? 0) < 60) return;
  spellAt[key] = nowMs;
  const c = ac();
  if (!c) return;
  const t = c.currentTime + 0.005;
  const v = (x: number) => Math.max(0.0002, x * vol * (big ? 1.3 : 1));
  const R = Math.random;
  wet = true;
  try {
    if (phase === "cast") {
      switch (el) {
        case "fire":
          noise(c, t, 0.5, "bandpass", 220, 2200, v(0.18), 0.8);
          tone(c, t, 0.45, "sawtooth", 80, 170, v(0.04));
          break;
        case "ice":
          [2093, 2637, 3136, 4186, 3520].forEach((f, i) => tone(c, t + i * 0.045, 0.5, "sine", f, f, v(0.035)));
          noise(c, t, 0.45, "highpass", 5000, 8000, v(0.05));
          break;
        case "storm":
          tone(c, t, 0.32, "sawtooth", 60, 420, v(0.05));
          noise(c, t, 0.32, "bandpass", 1500, 5000, v(0.07), 3);
          break;
        case "dark":
          tone(c, t, 0.6, "sawtooth", 110, 52, v(0.05));
          tone(c, t, 0.6, "sawtooth", 116, 55, v(0.04));
          noise(c, t, 0.6, "lowpass", 700, 150, v(0.09));
          break;
        case "holy":
          [523, 659, 784, 1047].forEach((f) => pad(c, t, 1.1, "triangle", f, v(0.028), 0.18));
          pad(c, t + 0.1, 1.0, "sine", 2093, v(0.02), 0.05);
          break;
        case "poison":
          for (let k = 0; k < 7; k++) {
            const f = 300 + R() * 500;
            tone(c, t + k * 0.05, 0.07, "sine", f, f * 1.7, v(0.05));
          }
          break;
        case "song":
          [784, 988, 1175, 1568].forEach((f, i) => tone(c, t + i * 0.06, 0.16, "square", f, f, v(0.032)));
          pad(c, t + 0.22, 0.6, "triangle", 784, v(0.035), 0.05);
          break;
        case "chi":
          noise(c, t, 0.26, "bandpass", 400, 2600, v(0.13), 1.5);
          tone(c, t, 0.2, "sine", 180, 60, v(0.16));
          break;
        case "slash":
          noise(c, t, 0.18, "bandpass", 1200, 5000, v(0.14), 1.2);
          noise(c, t + 0.07, 0.18, "bandpass", 1500, 6000, v(0.1), 1.2);
          break;
        case "slam":
          noise(c, t, 0.22, "bandpass", 300, 900, v(0.1));
          break;
        case "arrow":
          tone(c, t, 0.25, "triangle", 196, 180, v(0.12));
          noise(c, t + 0.02, 0.22, "highpass", 3000, 6500, v(0.05));
          break;
        case "shadow":
          noise(c, t, 0.32, "bandpass", 3000, 500, v(0.09), 2);
          break;
        case "summon":
          tone(c, t, 0.8, "triangle", 110, 440, v(0.05));
          tone(c, t + 0.05, 0.8, "triangle", 165, 660, v(0.03));
          for (let k = 0; k < 4; k++) noise(c, t + 0.2 + k * 0.08, 0.04, "bandpass", 1800, 1200, v(0.08), 4);
          break;
        case "aura":
          [659, 880, 1319].forEach((f, i) => pad(c, t + i * 0.04, 0.7, "sine", f, v(0.035), 0.06));
          break;
        case "trap":
          tone(c, t, 0.08, "square", 320, 200, v(0.04));
          noise(c, t, 0.06, "highpass", 3000, 2000, v(0.1));
          break;
        default:
          // Arcano
          tone(c, t, 0.28, "sine", 380, 1700, v(0.06));
          [1319, 1976].forEach((f, i) => tone(c, t + 0.12 + i * 0.05, 0.2, "square", f, f, v(0.025)));
      }
      if (big) {
        // Las definitivas: un coro grave que crece
        [65, 98, 131].forEach((f) => pad(c, t, 1.2, "sawtooth", f, v(0.035), 0.4));
        noise(c, t, 1.0, "bandpass", 200, 1400, v(0.08), 0.7);
      }
    } else {
      switch (el) {
        case "fire":
          tone(c, t, 0.55, "sine", 140, 34, v(0.3));
          noise(c, t, 0.65, "lowpass", 2600, 90, v(0.3));
          for (let k = 0; k < 7; k++) noise(c, t + 0.05 + R() * 0.45, 0.03, "highpass", 4000, 3000, v(0.07));
          break;
        case "ice":
          for (let k = 0; k < 9; k++) {
            const f = 2000 + R() * 3000;
            tone(c, t + R() * 0.16, 0.09, k % 2 ? "square" : "triangle", f, f * 0.92, v(0.03));
          }
          noise(c, t, 0.28, "highpass", 4500, 2000, v(0.13));
          break;
        case "storm":
          noise(c, t, 0.08, "highpass", 6000, 2000, v(0.35));
          noise(c, t + 0.03, 1.3, "lowpass", 1400, 60, v(0.26));
          tone(c, t, 0.6, "sine", 95, 30, v(0.22));
          break;
        case "dark":
          tone(c, t, 0.7, "sine", 80, 25, v(0.3));
          noise(c, t, 0.7, "bandpass", 900, 100, v(0.13), 2);
          tone(c, t, 0.5, "sawtooth", 220, 55, v(0.04));
          break;
        case "holy":
          [1047, 1568, 2093, 2637].forEach((f, i) => pad(c, t + i * 0.01, 1.3, "sine", f, v(0.04 - i * 0.006), 0.005));
          tone(c, t, 0.45, "sine", 120, 50, v(0.18));
          break;
        case "poison":
          noise(c, t, 0.32, "lowpass", 1500, 200, v(0.16));
          for (let k = 0; k < 4; k++) tone(c, t + 0.05 + k * 0.07, 0.05, "sine", 500 + R() * 400, 900, v(0.04));
          break;
        case "song":
          [523, 659, 784, 1047].forEach((f) => tone(c, t, 0.35, "square", f, f, v(0.03)));
          noise(c, t, 0.1, "bandpass", 1000, 700, v(0.08));
          break;
        case "chi":
          tone(c, t, 0.36, "sine", 120, 40, v(0.32));
          noise(c, t, 0.3, "lowpass", 3000, 150, v(0.22));
          break;
        case "slash":
          noise(c, t, 0.12, "highpass", 4000, 1500, v(0.15));
          tone(c, t, 0.2, "square", 1800, 1250, v(0.022));
          break;
        case "slam":
          tone(c, t, 0.6, "sine", 110, 28, v(0.36));
          noise(c, t, 0.7, "lowpass", 1800, 60, v(0.32));
          for (let k = 0; k < 3; k++) noise(c, t + 0.15 + k * 0.1, 0.2, "lowpass", 1200, 100, v(0.1));
          break;
        case "arrow":
          noise(c, t, 0.08, "lowpass", 1200, 200, v(0.18));
          tone(c, t, 0.08, "triangle", 200, 90, v(0.12));
          break;
        case "shadow":
          noise(c, t, 0.3, "lowpass", 800, 100, v(0.16));
          break;
        case "summon":
          tone(c, t, 0.6, "sine", 70, 40, v(0.2));
          for (let k = 0; k < 5; k++) noise(c, t + k * 0.06, 0.05, "bandpass", 2200, 1500, v(0.07), 5);
          break;
        case "trap":
          tone(c, t, 0.1, "square", 900, 700, v(0.04));
          noise(c, t, 0.08, "highpass", 5000, 3000, v(0.12));
          break;
        default:
          tone(c, t, 0.3, "sine", 1600, 200, v(0.09));
          noise(c, t, 0.22, "bandpass", 2500, 900, v(0.11), 1.5);
      }
      if (big) {
        tone(c, t, 1.3, "sine", 70, 26, v(0.3));
        noise(c, t, 1.5, "lowpass", 900, 50, v(0.25));
      }
    }
  } finally {
    wet = false;
  }
}

// ════════════════════ acertijos ════════════════════
export type PuzzleSfx = "note" | "flip" | "rotate" | "ignite" | "fizzle" | "wrong" | "reset" | "read";
/** Notas de las palancas (do, mi, sol, si: suenan bien juntas, como el Simón) */
const PZ_NOTES = [262, 330, 392, 494];
/** Sonidos del acertijo: cada palanca tiene su nota para memorizar el orden también de oído */
export function pzSfx(kind: PuzzleSfx, i = 0, vol = 1): void {
  if (!soundOn()) return;
  const c = ac();
  if (!c) return;
  const t = c.currentTime + 0.005;
  const v = (x: number) => Math.max(0.0002, x * vol);
  switch (kind) {
    case "note": {
      const f = PZ_NOTES[((i % 4) + 4) % 4];
      tone(c, t, 0.36, "square", f, f, v(0.05));
      tone(c, t, 0.42, "triangle", f * 2, f * 2, v(0.05));
      break;
    }
    case "flip":
      tone(c, t, 0.12, "triangle", 660 + i * 60, 990 + i * 60, v(0.07));
      noise(c, t, 0.08, "highpass", 3000, 5000, v(0.03));
      break;
    case "rotate":
      noise(c, t, 0.22, "bandpass", 300, 180, v(0.14), 2);
      tone(c, t + 0.05, 0.12, "square", 110, 90, v(0.04));
      break;
    case "ignite":
      noise(c, t, 0.35, "bandpass", 600, 2400, v(0.14), 0.8);
      tone(c, t, 0.25, "sawtooth", 90, 160, v(0.04));
      break;
    case "fizzle":
      noise(c, t, 0.45, "highpass", 4000, 1200, v(0.08));
      break;
    case "wrong":
      tone(c, t, 0.18, "square", 196, 185, v(0.06));
      tone(c, t + 0.18, 0.3, "square", 147, 139, v(0.06));
      break;
    case "reset":
      for (let k = 0; k < 4; k++) tone(c, t + k * 0.05, 0.12, "triangle", 880 - k * 120, 700 - k * 120, v(0.05));
      break;
    case "read":
      tone(c, t, 0.5, "sine", 523, 523, v(0.05));
      tone(c, t + 0.08, 0.5, "sine", 784, 784, v(0.04));
      break;
  }
}
