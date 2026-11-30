// Misiones diarias de Zedria: la Capitana Ilse (junto a la fuente) reparte tres
// al día a cada jugador, una de cada tipo (pelea, recolección y mundo). Se
// avanzan haciendo lo de siempre (mina, pesca, granja, explorar) y se cobran
// hablando con ella o en el tablón de misiones.

export type QuestEvent = "kill" | "ore" | "floor" | "chest" | "puzzle" | "boss" | "fish" | "harvest" | "plant" | "explore" | "visit" | "tavern" | "games" | "hunt";

export interface QuestDef {
  id: string;
  ev: QuestEvent;
  /** Cuántas veces (según la dificultad del día) */
  goals: number[];
  /** Recompensa por cada dificultad (en la moneda del club) */
  pay: number[];
  title: string;
  /** {n} = la meta */
  desc: string;
  icon: string;
  group: "pelea" | "recoleccion" | "mundo";
}

export const QUESTS: QuestDef[] = [
  { id: "cazador", ev: "kill", goals: [15, 25, 40], pay: [250, 400, 600], title: "Cazador de la mina", desc: "Derrota {n} monstruos en la mina", icon: "⚔️", group: "pelea" },
  { id: "profundo", ev: "floor", goals: [3, 5, 8], pay: [220, 350, 520], title: "Más hondo", desc: "Baja {n} pisos de la mina", icon: "🪜", group: "pelea" },
  { id: "tesoros", ev: "chest", goals: [2, 3, 4], pay: [250, 350, 450], title: "Buscatesoros", desc: "Abre {n} cofres en la mina", icon: "🧰", group: "pelea" },
  { id: "acertijo", ev: "puzzle", goals: [1, 1, 2], pay: [400, 400, 700], title: "Mente de las ruinas", desc: "Resuelve {n} acertijo(s) en la mina", icon: "🧩", group: "pelea" },
  { id: "caceria", ev: "hunt", goals: [10, 20, 30], pay: [280, 450, 650], title: "Cacería salvaje", desc: "Derrota {n} monstruos en las tierras salvajes (bosque, llanuras, pantano, desierto, picos o ruinas)", icon: "🐾", group: "pelea" },
  { id: "jefe", ev: "boss", goals: [1, 1, 1], pay: [900, 900, 900], title: "Matajefes", desc: "Ayuda a derrotar a un jefe de la mina", icon: "👑", group: "pelea" },
  { id: "picapedrero", ev: "ore", goals: [30, 50, 80], pay: [200, 320, 480], title: "Picapedrero", desc: "Rompe {n} rocas en la mina", icon: "⛏️", group: "recoleccion" },
  { id: "pescador", ev: "fish", goals: [5, 10, 15], pay: [220, 380, 520], title: "Pescador del puerto", desc: "Pesca {n} peces", icon: "🎣", group: "recoleccion" },
  { id: "cosecha", ev: "harvest", goals: [10, 20, 30], pay: [220, 380, 520], title: "Buena cosecha", desc: "Cosecha {n} veces en tu granja", icon: "🌾", group: "recoleccion" },
  { id: "sembrador", ev: "plant", goals: [15, 25, 40], pay: [180, 280, 400], title: "Sembrador", desc: "Siembra {n} semillas", icon: "🌱", group: "recoleccion" },
  { id: "trotamundos", ev: "explore", goals: [4, 5, 6], pay: [200, 260, 320], title: "Trotamundos", desc: "Visita {n} zonas distintas del mundo", icon: "🗺️", group: "mundo" },
  { id: "vecino", ev: "visit", goals: [1, 2, 3], pay: [150, 250, 350], title: "Buen vecino", desc: "Visita la casa de {n} jugador(es)", icon: "🏠", group: "mundo" },
  { id: "taberna", ev: "tavern", goals: [1, 1, 1], pay: [120, 120, 120], title: "Una ronda en la taberna", desc: "Pasa a la Taberna del Bardo", icon: "🍺", group: "mundo" },
  { id: "suerte", ev: "games", goals: [1, 1, 1], pay: [120, 120, 120], title: "Probar suerte", desc: "Entra a la Casa de Juegos", icon: "🎲", group: "mundo" },
];
export const QUEST_BY_ID: Record<string, QuestDef> = Object.fromEntries(QUESTS.map((q) => [q.id, q]));
/** Premio extra por cobrar las tres del día */
export const QUEST_BONUS = 500;

export interface QuestSlot {
  id: string;
  /** Dificultad 0…2 */
  lv: number;
  n: number;
  claimed?: boolean;
}
export interface QuestState {
  day: number;
  list: QuestSlot[];
  /** Zonas visitadas hoy (para «Trotamundos») */
  seen?: string[];
  /** Casas visitadas hoy (para «Buen vecino») */
  homes?: string[];
  bonus?: boolean;
}

/** Día de las misiones (cambian a medianoche de la Ciudad de México) */
export const questDay = (now: number): number => Math.floor((now - 6 * 3600_000) / 86400_000);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Las tres misiones de alguien para ese día (siempre las mismas) */
export function dailyQuests(login: string, day: number): QuestSlot[] {
  const out: QuestSlot[] = [];
  for (const g of ["pelea", "recoleccion", "mundo"] as const) {
    const pool = QUESTS.filter((q) => q.group === g);
    const h = hash(`${login}:${day}:${g}`);
    const q = pool[h % pool.length];
    out.push({ id: q.id, lv: (h >>> 8) % 3, n: 0 });
  }
  return out;
}

export const questGoal = (s: QuestSlot): number => QUEST_BY_ID[s.id]?.goals[s.lv] ?? 1;
export const questPay = (s: QuestSlot): number => QUEST_BY_ID[s.id]?.pay[s.lv] ?? 0;
export const questText = (s: QuestSlot): string => (QUEST_BY_ID[s.id]?.desc ?? "").replace("{n}", String(questGoal(s)));

// ════════════════════ semanales y racha ════════════════════

/** Semana de las misiones (empieza el lunes, hora de la Ciudad de México) */
export const questWeek = (now: number): number => Math.floor((questDay(now) + 3) / 7);

export interface WeekDef {
  id: string;
  ev: QuestEvent;
  goal: number;
  pay: number;
  title: string;
  desc: string;
  icon: string;
  group: "pelea" | "recoleccion";
}
export const WEEKLY: WeekDef[] = [
  { id: "w_cazador", ev: "kill", goal: 200, pay: 2500, title: "Plaga de la mina", desc: "Derrota 200 monstruos", icon: "⚔️", group: "pelea" },
  { id: "w_caceria", ev: "hunt", goal: 150, pay: 3000, title: "Gran cacería", desc: "Derrota 150 monstruos en las tierras salvajes", icon: "🐾", group: "pelea" },
  { id: "w_profundo", ev: "floor", goal: 30, pay: 2500, title: "Explorador de las profundidades", desc: "Baja 30 pisos de la mina", icon: "🪜", group: "pelea" },
  { id: "w_jefes", ev: "boss", goal: 3, pay: 3500, title: "Cazajefes", desc: "Derrota 3 jefes de la mina", icon: "👑", group: "pelea" },
  { id: "w_cofres", ev: "chest", goal: 15, pay: 2500, title: "Saqueador", desc: "Abre 15 cofres en la mina", icon: "🧰", group: "pelea" },
  { id: "w_pesca", ev: "fish", goal: 50, pay: 2500, title: "Temporada de pesca", desc: "Pesca 50 peces", icon: "🎣", group: "recoleccion" },
  { id: "w_cosecha", ev: "harvest", goal: 120, pay: 2500, title: "Granero lleno", desc: "Cosecha 120 veces", icon: "🌾", group: "recoleccion" },
  { id: "w_rocas", ev: "ore", goal: 300, pay: 2200, title: "Cantera", desc: "Rompe 300 rocas", icon: "⛏️", group: "recoleccion" },
];
export const WEEK_BY_ID: Record<string, WeekDef> = Object.fromEntries(WEEKLY.map((q) => [q.id, q]));
/** Premio extra por las tres de la semana: Rupias y una pieza de equipo (con buena rareza) */
export const WEEK_BONUS = 4000;

export interface WeekState {
  wk: number;
  list: Array<{ id: string; n: number; claimed?: boolean }>;
  bonus?: boolean;
}
/** Las tres de la semana: una de pelea, una de recolección y otra al azar */
export function weeklyQuests(login: string, wk: number): WeekState["list"] {
  const h = hash(`${login}:w${wk}`);
  const pel = WEEKLY.filter((q) => q.group === "pelea");
  const rec = WEEKLY.filter((q) => q.group === "recoleccion");
  const a = pel[h % pel.length];
  const b = rec[(h >>> 4) % rec.length];
  const rest = WEEKLY.filter((q) => q !== a && q !== b);
  const c = rest[(h >>> 9) % rest.length];
  return [a, b, c].map((q) => ({ id: q.id, n: 0 }));
}

/** Racha: días seguidos cobrando las tres diarias */
export interface StreakState {
  n: number;
  /** Último día en que cobró las tres */
  last: number;
  /** El mejor récord */
  best: number;
}
/** El premio extra de las diarias crece con la racha (hasta ×2.5 a los 7 días) */
export const streakBonus = (n: number): number => Math.round(QUEST_BONUS * (1 + Math.min(6, Math.max(0, n - 1)) * 0.25));
