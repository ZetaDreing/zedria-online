import type { EsBetTarget, EsColor } from "./types";

/** Orden fisico de la rueda europea (sentido horario, empezando en el 0) */
export const WHEEL_ORDER: readonly number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36,
  11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9,
  22, 18, 29, 7, 28, 12, 35, 3, 26,
];

/** Numeros rojos de la ruleta de casino europea */
const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export const ES_COLORS: Record<EsColor, string> = {
  rojo: "#dc2626",
  negro: "#1e293b",
  verde: "#22c55e",
};

export function numberColor(n: number): EsColor {
  if (n === 0) return "verde";
  return RED_NUMBERS.has(n) ? "rojo" : "negro";
}

export function wheelIndexOf(n: number): number {
  return WHEEL_ORDER.indexOf(n);
}

const RED_WORDS = new Set(["rojo", "roja", "red"]);
/** Alias historico: "blanco" apostaba al que hoy es el rojo */
const WHITE_ALIAS = new Set(["blanco", "blanca", "white"]);
const BLACK_WORDS = new Set(["negro", "negra", "black"]);
const GREEN_WORDS = new Set(["verde", "green", "zero", "cero"]);
const PLENO_WORDS = new Set(["pleno", "plena", "numero", "número", "num"]);

/**
 * Parsea el objetivo de una apuesta desde texto libre.
 * Acepta: "rojo", "negro!", "verde", "pleno 7", "7 pleno", "7" (y "blanco" como alias de rojo).
 * Ignora tokens de cheer (Cheer100, etc.) y puntuacion.
 */
export function parseBetTarget(raw: string): EsBetTarget | null {
  const cleaned = raw
    .toLowerCase()
    .replace(/cheer\d+/g, " ")
    .replace(/[^\w\sáéíóúñ]/g, " ")
    .trim();
  if (!cleaned) return null;
  const tokens = cleaned.split(/\s+/).filter(Boolean);

  const validNum = (t: string | undefined): number | null => {
    if (t === undefined) return null;
    const n = parseInt(t, 10);
    if (!Number.isFinite(n) || String(n) !== t || n < 0 || n > 36) return null;
    return n;
  };

  for (let i = 0; i < tokens.length; i++) {
    if (PLENO_WORDS.has(tokens[i])) {
      const next = validNum(tokens[i + 1]);
      if (next !== null) return { kind: "pleno", number: next };
      const prev = validNum(tokens[i - 1]);
      if (prev !== null) return { kind: "pleno", number: prev };
    }
  }

  for (const t of tokens) {
    if (RED_WORDS.has(t) || WHITE_ALIAS.has(t)) return { kind: "color", color: "rojo" };
    if (BLACK_WORDS.has(t)) return { kind: "color", color: "negro" };
    if (GREEN_WORDS.has(t)) return { kind: "color", color: "verde" };
  }

  const bare = validNum(tokens[tokens.length - 1]);
  if (bare !== null && tokens.length <= 3) {
    return { kind: "pleno", number: bare };
  }

  return null;
}

export function targetLabel(target: EsBetTarget): string {
  if (target.kind === "color") return target.color ?? "?";
  return `pleno ${target.number}`;
}
