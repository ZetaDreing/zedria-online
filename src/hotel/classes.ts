/**
 * Clases de aventurero de la mina: cada una con sus armas, su armadura, tres
 * ramas de habilidades (pasivas y de las que se usan con 1-4) y, al llegar al
 * nivel de clase 15, una especialidad que sale según los atributos que le
 * repartiste (cada especialidad trae una pasiva grande y un ataque definitivo).
 *
 * Aquí solo hay datos y cuentas: el servidor de la mina aplica los efectos.
 */

import type { StatId, WeaponType } from "./mining";
import { KEY_REQ, MASTERY_REQ, TREE_EXT, TR_REQ } from "./class-tree";
import { CHAOS_RIDERS, SECRETS, type SecretReq } from "./class-secret";
export { CHAOS_RIDERS };
export { KEY_REQ as KEY_REQ_PTS, MASTERY_REQ as MASTERY_REQ_PTS, TR_REQ as TR_REQ_PTS };

// ════════════════════ lo que modifica una pasiva ════════════════════

export interface Mods {
  /** % de daño de armas físicas */
  atk?: number;
  /** % de daño mágico (bastones, orbes, guadañas, laúdes y habilidades mágicas) */
  mag?: number;
  /** % de vida máxima */
  hp?: number;
  /** Defensa (puntos) */
  def?: number;
  /** Probabilidad de crítico (0-1) */
  crit?: number;
  /** % más rápido al atacar */
  spd?: number;
  /** % menos espera de habilidades */
  cdr?: number;
  /** Vida que recuperas cada 3 s (en cualquier lado) */
  regen?: number;
  /** Probabilidad de esquivar (0-1) */
  dodge?: number;
  /** % del daño que haces que se vuelve vida */
  leech?: number;
  /** Más botín */
  luck?: number;
  /** % de daño de quemaduras, venenos y zonas */
  dot?: number;
  /** % de vida y daño de tus invocaciones */
  sum?: number;
  /** % de curación que das */
  heal?: number;
  /** % de daño que te quitas de encima (0-1) */
  dr?: number;
  /** % de daño mientras tienes menos de la mitad de la vida */
  low?: number;
  /** % de daño mientras tienes la vida casi llena (90% o más) */
  full?: number;
  /** % del daño que recibes que le regresas al monstruo */
  thorns?: number;
  /** % más de daño de los críticos */
  crd?: number;
  /** Caos: las habilidades pegan al azar (de muy poco a muchísimo) y traen un elemento al azar */
  chaos?: number;
}
export type StatReq = Partial<Record<StatId, number>>;
export const MOD_KEYS: Array<keyof Mods> = ["atk", "mag", "hp", "def", "crit", "crd", "spd", "cdr", "regen", "dodge", "leech", "luck", "dot", "sum", "heal", "dr", "low", "full", "thorns", "chaos"];
const pc = (v: number) => Math.round(Math.abs(v) * 100);
const sg = (v: number) => (v < 0 ? "−" : "+");
export const MOD_NAME: Record<keyof Mods, (v: number) => string> = {
  atk: (v) => `${sg(v)}${pc(v)}% de daño`,
  mag: (v) => `${sg(v)}${pc(v)}% de daño mágico`,
  hp: (v) => `${sg(v)}${pc(v)}% de vida`,
  def: (v) => `${sg(v)}${Math.abs(v)} de defensa`,
  crit: (v) => `${sg(v)}${pc(v)}% de críticos`,
  crd: (v) => `${sg(v)}${pc(v)}% de daño de los críticos`,
  spd: (v) => (v < 0 ? `${pc(v)}% más lento al atacar` : `${pc(v)}% más rápido`),
  cdr: (v) => (v < 0 ? `${pc(v)}% más espera de habilidades` : `${pc(v)}% menos espera de habilidades`),
  regen: (v) => `${sg(v)}${Math.abs(v)} de vida cada 3 s`,
  dodge: (v) => `${sg(v)}${pc(v)}% de esquivar`,
  leech: (v) => (v < 0 ? `${pc(v)}% menos robo de vida` : `${pc(v)}% del daño se vuelve vida`),
  luck: (v) => `${sg(v)}${pc(v)}% de botín`,
  dot: (v) => `${sg(v)}${pc(v)}% de daño de quemaduras, venenos y zonas`,
  sum: (v) => `${sg(v)}${pc(v)}% de fuerza de tus invocaciones`,
  heal: (v) => `${sg(v)}${pc(v)}% de curación`,
  dr: (v) => (v < 0 ? `${pc(v)}% más daño recibido` : `${pc(v)}% menos daño recibido`),
  low: (v) => `${sg(v)}${pc(v)}% de daño con menos de la mitad de vida`,
  full: (v) => `${sg(v)}${pc(v)}% de daño con la vida casi llena`,
  thorns: (v) => `le regresas ${pc(v)}% del daño que recibes`,
  chaos: (v) => `caos: tus habilidades pegan de ${Math.round((1 - 0.6 * v) * 100)}% a ${Math.round((1 + 1.6 * v) * 100)}% y traen un elemento al azar`,
};

// ════════════════════ habilidades que se usan ════════════════════

/** Forma del área (desde quien la usa, hacia donde mira) */
export type Shape = "ring1" | "ring2" | "ring3" | "cone" | "front" | "line" | "target" | "cross" | "self";

export interface SkillFx {
  t: "area" | "proj" | "buff" | "heal" | "summon" | "field";
  shape?: Shape;
  /** Alcance (línea, proyectil, distancia del blanco) */
  range?: number;
  /** El proyectil atraviesa a todos */
  pierce?: boolean;
  /** Al chocar explota en este radio */
  boom?: number;
  /** Daño: veces el golpe del arma (+ por cada nivel de la habilidad) */
  mult?: number;
  perRank?: number;
  /** Usa la inteligencia (mágico) en vez de la fuerza */
  magic?: boolean;
  /** Cada monstruo recibe un elemento distinto al azar */
  chaos?: boolean;
  /** Efectos en los monstruos */
  stun?: number;
  slow?: number;
  /** Quemadura o veneno: % del golpe por segundo, durante ms */
  dot?: { pct: number; ms: number };
  kb?: number;
  /** % del daño que se vuelve vida */
  leech?: number;
  /** Mejora temporal (a ti, o a todos los de cerca si party) */
  buff?: Buff;
  ms?: number;
  party?: number;
  /** Curación: % de la vida máxima (+ por nivel) */
  heal?: number;
  /** Invocación */
  summon?: { k: string; n: number; ms: number; hp: number; dmg: number; /** +1 por cada nivel de la habilidad */ grow?: boolean };
  /** Zona que hace daño cada 0.6 s */
  field?: { ms: number; slow?: boolean };
  /** Espera (ms) */
  cd: number;
  /** Cómo se ve */
  fx: "slash" | "slam" | "bolt" | "arrow" | "fire" | "ice" | "storm" | "dark" | "holy" | "poison" | "song" | "aura" | "summon" | "chi" | "trap" | "shadow";
  col: string;
}

/** Mejoras temporales en un jugador */
export interface Buff {
  atk?: number;
  mag?: number;
  def?: number;
  spd?: number;
  crit?: number;
  dodge?: number;
  dr?: number;
  leech?: number;
  regen?: number;
  /** Los monstruos no te ven (y tu siguiente golpe es crítico ×3) */
  stealth?: boolean;
  /** Tu siguiente golpe es crítico */
  nextCrit?: boolean;
}

// ════════════════════ nodos del árbol ════════════════════

export interface SkillNode {
  id: string;
  name: string;
  icon: string;
  desc: string;
  /** Pasiva (mods por nivel) o habilidad (se pone en la barra) */
  p?: Mods;
  a?: SkillFx;
  max: number;
  /** Qué tipo de nodo es: base (las tres de siempre), maestría, transformación o juramento */
  kind?: "base" | "mastery" | "tr" | "key";
  /** Puntos que necesitas en la rama antes de poder aprenderlo */
  req?: number;
  /** Lo que tienes que haber aprendido antes */
  after?: string;
  /** Transformación: de qué habilidad, y qué le cambia */
  of?: string;
  tr?: Partial<SkillFx>;
  /** Juramento: la frase corta */
  motto?: string;
}
export interface Branch {
  id: string;
  name: string;
  desc: string;
  nodes: SkillNode[];
}
export interface Spec {
  id: string;
  name: string;
  icon: string;
  desc: string;
  /** Los atributos que la definen (gana la que sume más) */
  stats: StatId[];
  p: Mods;
  ult: SkillNode;
  /** Especialidad secreta: lo que hay que cumplir para descubrirla */
  req?: SecretReq;
}
export type ClassId = "guerrero" | "mago" | "paladin" | "asesino" | "nigromante" | "cazador" | "elementalista" | "bardo" | "monje";
export type ArmorKind = "pesada" | "ligera" | "tunica";
export interface ClassDef {
  id: ClassId;
  name: string;
  icon: string;
  col: string;
  desc: string;
  weapons: WeaponType[];
  armor: ArmorKind;
  /** Pasiva de la clase (desde el nivel 1) */
  base: Mods;
  baseDesc: string;
  /** Atributos que le convienen (se recomiendan) */
  stats: StatId[];
  branches: [Branch, Branch, Branch];
  specs: [Spec, Spec];
  /** La especialidad secreta (se descubre, no sale por atributos) */
  secret?: Spec;
}

const P = (id: string, name: string, icon: string, desc: string, p: Mods, max = 3): SkillNode => ({ id, name, icon, desc, p, max });
const A = (id: string, name: string, icon: string, desc: string, a: SkillFx, max = 3): SkillNode => ({ id, name, icon, desc, a, max });
const B = (id: string, name: string, desc: string, nodes: SkillNode[]): Branch => ({ id, name, desc, nodes });

export const CLASSES: ClassDef[] = [
  {
    id: "guerrero",
    name: "Guerrero",
    icon: "⚔️",
    col: "#d0563a",
    desc: "Pelea cuerpo a cuerpo con espadas, hachas y mazos. Aguanta mucho y pega fuerte.",
    weapons: ["espada", "hacha", "mazo"],
    armor: "pesada",
    base: { hp: 0.1, atk: 0.05 },
    baseDesc: "+10% de vida y +5% de daño",
    stats: ["fue", "vit", "def"],
    branches: [
      B("armas", "Maestro de armas", "Más daño y golpes en área", [
        P("g_filo", "Filo afilado", "🗡️", "+6% de daño por nivel", { atk: 0.06 }),
        A("g_torbellino", "Torbellino", "🌀", "Giras y le pegas a todo lo que está a tu alrededor", { t: "area", shape: "ring1", mult: 1.4, perRank: 0.35, kb: 1, cd: 7000, fx: "slash", col: "#ffffff" }),
        A("g_tajo", "Tajo sísmico", "💥", "Una onda en línea que derriba (aturde 1 s)", { t: "area", shape: "line", range: 4, mult: 1.8, perRank: 0.45, stun: 1000, cd: 10000, fx: "slam", col: "#d8b070" }),
      ]),
      B("aguante", "Aguante", "Vida, defensa y curarte", [
        P("g_piel", "Piel de hierro", "🛡️", "+2 de defensa por nivel", { def: 2 }),
        P("g_vigor", "Vigor", "❤️", "+6% de vida por nivel", { hp: 0.06 }),
        A("g_segundo", "Segundo aliento", "💨", "Te curas un 20% de tu vida (+8% por nivel)", { t: "heal", heal: 0.2, perRank: 0.08, cd: 25000, fx: "aura", col: "#7ae07a" }),
      ]),
      B("furia", "Furia", "Velocidad y golpes críticos", [
        P("g_rapidez", "Brazo veloz", "⚡", "Atacas 5% más rápido por nivel", { spd: 0.05 }),
        A("g_grito", "Grito de guerra", "📣", "Tú y los de cerca hacen 25% más daño por 8 s (+5% por nivel)", { t: "buff", buff: { atk: 0.25 }, perRank: 0.05, ms: 8000, party: 4, cd: 22000, fx: "aura", col: "#ff8a3a" }),
        P("g_sangre", "Sed de sangre", "🩸", "2% del daño que haces se vuelve vida por nivel", { leech: 0.02 }),
      ]),
    ],
    specs: [
      {
        id: "berserker",
        name: "Berserker",
        icon: "🪓",
        desc: "Ataque desenfrenado: más daño y velocidad mientras más pelea.",
        stats: ["fue", "agi"],
        p: { atk: 0.2, spd: 0.1, leech: 0.03 },
        ult: A("u_berserker", "Furia sangrienta", "🔥", "Por 10 s: +60% de daño, +30% de velocidad y 8% de robo de vida", { t: "buff", buff: { atk: 0.6, spd: 0.3, leech: 0.08 }, ms: 10000, cd: 60000, fx: "aura", col: "#ff3a2a" }, 1),
      },
      {
        id: "guardian",
        name: "Guardián",
        icon: "🏰",
        desc: "Una muralla: aguanta golpes por todo el grupo.",
        stats: ["def", "vit"],
        p: { def: 6, hp: 0.2, dr: 0.08 },
        ult: A("u_guardian", "Muro de acero", "🧱", "Tú y los de cerca reciben 50% menos daño por 8 s y los monstruos de alrededor quedan aturdidos", { t: "area", shape: "ring2", mult: 1, stun: 2500, buff: { dr: 0.5 }, ms: 8000, party: 4, cd: 60000, fx: "slam", col: "#c8d0dc" }, 1),
      },
    ],
  },
  {
    id: "mago",
    name: "Mago",
    icon: "🪄",
    col: "#6a7aff",
    desc: "Lanza magia desde lejos con bastones. Frágil pero devastador.",
    weapons: ["baston", "orbe"],
    armor: "tunica",
    base: { mag: 0.12, cdr: 0.05 },
    baseDesc: "+12% de daño mágico y 5% menos espera de habilidades",
    stats: ["int", "sue"],
    branches: [
      B("arcano", "Arcano", "Proyectiles mágicos", [
        A("m_misil", "Misil arcano", "✨", "Un proyectil que atraviesa a todos en línea", { t: "proj", range: 7, pierce: true, magic: true, mult: 1.6, perRank: 0.4, cd: 5000, fx: "bolt", col: "#a08aff" }),
        P("m_poder", "Poder arcano", "🔮", "+7% de daño mágico por nivel", { mag: 0.07 }),
        A("m_nova", "Nova arcana", "💫", "Explosión de magia a tu alrededor que empuja", { t: "area", shape: "ring2", magic: true, mult: 1.5, perRank: 0.4, kb: 2, cd: 12000, fx: "bolt", col: "#c8b4ff" }),
      ]),
      B("tiempo", "Tiempo", "Esperas más cortas y control", [
        P("m_prisa", "Prisa mental", "⏳", "6% menos espera de habilidades por nivel", { cdr: 0.06 }),
        A("m_lento", "Ralentizar", "🐌", "Los monstruos de enfrente se mueven lento 5 s", { t: "area", shape: "cone", magic: true, mult: 0.6, perRank: 0.2, slow: 5000, cd: 14000, fx: "ice", col: "#8adcff" }),
        P("m_concentra", "Concentración", "🧠", "+3% de críticos por nivel", { crit: 0.03 }),
      ]),
      B("escudo", "Barrera", "Sobrevivir", [
        A("m_barrera", "Barrera mágica", "🔰", "Recibes 35% menos daño por 6 s (+5% por nivel)", { t: "buff", buff: { dr: 0.35 }, perRank: 0.05, ms: 6000, cd: 20000, fx: "aura", col: "#8ab4ff" }),
        P("m_mana", "Escudo de maná", "💙", "+5% de vida y +1 de vida cada 3 s por nivel", { hp: 0.05, regen: 1 }),
        A("m_salto", "Destello", "⚡", "Un rayo que aturde a todo lo de enfrente", { t: "area", shape: "front", magic: true, mult: 1.2, perRank: 0.3, stun: 1500, cd: 15000, fx: "storm", col: "#fff4a0" }),
      ]),
    ],
    specs: [
      {
        id: "archimago",
        name: "Archimago",
        icon: "📜",
        desc: "Dominio total de la magia: hechizos más fuertes y más seguido.",
        stats: ["int", "sue"],
        p: { mag: 0.3, cdr: 0.12 },
        ult: A("u_archimago", "Meteoro arcano", "☄️", "Un meteoro gigante cae donde apuntas", { t: "area", shape: "target", range: 4, magic: true, mult: 6, cd: 50000, fx: "fire", col: "#c87aff" }, 1),
      },
      {
        id: "mago_batalla",
        name: "Mago de batalla",
        icon: "🛡️",
        desc: "Magia de cerca, con armadura de hechizos.",
        stats: ["vit", "fue"],
        p: { mag: 0.15, hp: 0.2, def: 3, dr: 0.05 },
        ult: A("u_mbatalla", "Armadura arcana", "💠", "Explotas en magia alrededor y por 10 s recibes 40% menos daño", { t: "area", shape: "ring2", magic: true, mult: 3, buff: { dr: 0.4, mag: 0.3 }, ms: 10000, cd: 55000, fx: "bolt", col: "#8ab4ff" }, 1),
      },
    ],
  },
  {
    id: "paladin",
    name: "Paladín",
    icon: "✝️",
    col: "#f0c850",
    desc: "Guerrero sagrado con martillo: pega, protege y cura al grupo.",
    weapons: ["martillo", "espada"],
    armor: "pesada",
    base: { def: 2, heal: 0.1 },
    baseDesc: "+2 de defensa y +10% de curación",
    stats: ["fue", "def", "vit", "int"],
    branches: [
      B("luz", "Luz", "Curar al grupo", [
        A("p_cura", "Luz sanadora", "✨", "Curas a todos los de cerca un 15% de su vida (+5% por nivel)", { t: "heal", heal: 0.15, perRank: 0.05, party: 4, cd: 18000, fx: "holy", col: "#fff4a0" }),
        P("p_fe", "Fe", "🙏", "+8% de curación y +1 de vida cada 3 s por nivel", { heal: 0.08, regen: 1 }),
        A("p_bendicion", "Bendición", "😇", "Tú y los de cerca tienen +4 de defensa y +15% de daño por 10 s", { t: "buff", buff: { def: 4, atk: 0.15 }, perRank: 0.05, ms: 10000, party: 4, cd: 25000, fx: "holy", col: "#fff0b0" }),
      ]),
      B("castigo", "Castigo", "Golpes sagrados", [
        P("p_juicio", "Juicio", "⚖️", "+6% de daño por nivel", { atk: 0.06 }),
        A("p_martillo", "Martillo del cielo", "🔨", "Golpe sagrado enfrente que aturde 1.5 s", { t: "area", shape: "front", mult: 2, perRank: 0.5, stun: 1500, cd: 9000, fx: "holy", col: "#ffe07a" }),
        A("p_consagrar", "Consagrar", "🌟", "El piso a tu alrededor quema a los monstruos 6 s", { t: "field", shape: "ring2", magic: true, mult: 0.45, perRank: 0.12, field: { ms: 6000 }, cd: 18000, fx: "holy", col: "#ffe07a" }),
      ]),
      B("escudo", "Escudo", "Proteger", [
        P("p_baluarte", "Baluarte", "🛡️", "+2 de defensa y 3% menos daño por nivel", { def: 2, dr: 0.03 }),
        P("p_vida", "Corazón noble", "❤️", "+7% de vida por nivel", { hp: 0.07 }),
        A("p_escudo", "Escudo divino", "🔆", "No recibes daño por 3 s (+0.5 s por nivel)", { t: "buff", buff: { dr: 1 }, perRank: 0.0, ms: 3000, cd: 40000, fx: "holy", col: "#ffffff" }),
      ]),
    ],
    specs: [
      {
        id: "cruzado",
        name: "Cruzado",
        icon: "⚜️",
        desc: "La espada de la luz: castiga con fuerza sagrada.",
        stats: ["fue", "def"],
        p: { atk: 0.2, def: 3, crit: 0.05 },
        ult: A("u_cruzado", "Juicio final", "⚡", "Columnas de luz caen alrededor y aturden", { t: "area", shape: "ring3", mult: 4, stun: 2000, cd: 55000, fx: "holy", col: "#fff4a0" }, 1),
      },
      {
        id: "clerigo",
        name: "Clérigo",
        icon: "🕊️",
        desc: "El sanador del grupo: nadie muere a su lado.",
        stats: ["vit", "int"],
        p: { heal: 0.4, regen: 3, hp: 0.1 },
        ult: A("u_clerigo", "Resurgir", "🌅", "Curas por completo a todos los de cerca y por 8 s recuperan vida", { t: "heal", heal: 1, party: 6, buff: { regen: 8 }, ms: 8000, cd: 70000, fx: "holy", col: "#ffffff" }, 1),
      },
    ],
  },
  {
    id: "asesino",
    name: "Asesino",
    icon: "🗡️",
    col: "#8a4ad0",
    desc: "Dagas rapidísimas, críticos enormes, venenos y sombras.",
    weapons: ["daga", "punos"],
    armor: "ligera",
    base: { crit: 0.06, spd: 0.05 },
    baseDesc: "+6% de críticos y atacas 5% más rápido",
    stats: ["agi", "sue", "fue"],
    branches: [
      B("sombras", "Sombras", "Esconderse y matar", [
        A("a_sombra", "Paso de sombra", "🌑", "Los monstruos dejan de verte 4 s y tu siguiente golpe es crítico ×3", { t: "buff", buff: { stealth: true, nextCrit: true }, perRank: 0, ms: 4000, cd: 16000, fx: "shadow", col: "#4a3a6a" }),
        P("a_letal", "Letalidad", "💀", "+5% de críticos por nivel", { crit: 0.05 }),
        P("a_evasion", "Evasión", "💨", "4% de esquivar por nivel", { dodge: 0.04 }),
      ]),
      B("venenos", "Venenos", "Daño con el tiempo", [
        A("a_veneno", "Hoja envenenada", "🧪", "Estocada que envenena (daño cada segundo por 6 s)", { t: "area", shape: "front", mult: 1, perRank: 0.25, dot: { pct: 0.35, ms: 6000 }, cd: 8000, fx: "poison", col: "#7ae05a" }),
        P("a_toxina", "Toxinas", "☠️", "+15% de daño de venenos por nivel", { dot: 0.15 }),
        A("a_nube", "Nube tóxica", "🌫️", "Dejas una nube de veneno a tu alrededor 6 s", { t: "field", shape: "ring2", mult: 0.4, perRank: 0.12, field: { ms: 6000, slow: true }, cd: 18000, fx: "poison", col: "#8ae06a" }),
      ]),
      B("filos", "Filos", "Golpes rápidos", [
        P("a_rapido", "Manos rápidas", "⚡", "Atacas 5% más rápido por nivel", { spd: 0.05 }),
        A("a_abanico", "Abanico de dagas", "🌀", "Lanzas dagas a todo lo de enfrente", { t: "area", shape: "cone", mult: 1.3, perRank: 0.35, cd: 9000, fx: "slash", col: "#dcd0ff" }),
        P("a_punto", "Punto débil", "🎯", "+5% de daño por nivel", { atk: 0.05 }),
      ]),
    ],
    specs: [
      {
        id: "sombra",
        name: "Sombra",
        icon: "🦇",
        desc: "Nadie lo ve venir: críticos imposibles.",
        stats: ["agi", "sue"],
        p: { crit: 0.12, dodge: 0.08, spd: 0.08 },
        ult: A("u_sombra", "Mil cortes", "🌙", "Desapareces y cortas a todo lo de alrededor tres veces", { t: "area", shape: "ring2", mult: 5, buff: { stealth: true }, ms: 2000, cd: 45000, fx: "shadow", col: "#c87aff" }, 1),
      },
      {
        id: "verdugo",
        name: "Verdugo",
        icon: "🪓",
        desc: "Remata: golpes brutales y venenos mortales.",
        stats: ["fue", "int"],
        p: { atk: 0.2, dot: 0.3, leech: 0.03 },
        ult: A("u_verdugo", "Ejecución", "⚰️", "Un golpe enorme enfrente que envenena", { t: "area", shape: "front", mult: 7, dot: { pct: 0.5, ms: 6000 }, cd: 45000, fx: "poison", col: "#5ad04a" }, 1),
      },
    ],
  },
  {
    id: "nigromante",
    name: "Nigromante",
    icon: "💀",
    col: "#5ad08a",
    desc: "Levanta esqueletos que pelean por él y drena la vida con su guadaña.",
    weapons: ["guadana", "baston"],
    armor: "tunica",
    base: { sum: 0.1, leech: 0.02 },
    baseDesc: "+10% de fuerza de invocaciones y 2% de robo de vida",
    stats: ["int", "vit"],
    branches: [
      B("muertos", "Muertos", "Invocar esqueletos", [
        A("n_esqueleto", "Alzar esqueletos", "💀", "Levantas 1 esqueleto (2 al nivel 2, 3 al nivel 3) por 20 s", { t: "summon", summon: { k: "esqueleto", n: 1, ms: 20000, hp: 0.6, dmg: 0.5, grow: true }, cd: 24000, fx: "summon", col: "#7ae0a0" }),
        P("n_legion", "Legión", "☠️", "+15% de fuerza de tus invocaciones por nivel", { sum: 0.15 }),
        A("n_explota", "Cadáver explosivo", "💣", "Una explosión de muerte donde apuntas", { t: "area", shape: "target", range: 3, magic: true, mult: 1.8, perRank: 0.45, cd: 11000, fx: "dark", col: "#7ae0a0" }),
      ]),
      B("sangre", "Sangre", "Robar vida", [
        P("n_drenar", "Drenar", "🩸", "3% del daño se vuelve vida por nivel", { leech: 0.03 }),
        A("n_sifon", "Sifón de vida", "🫀", "Un rayo que roba vida (50% del daño te cura)", { t: "proj", range: 6, magic: true, mult: 1.5, perRank: 0.4, leech: 0.5, cd: 9000, fx: "dark", col: "#d04a6a" }),
        P("n_pacto", "Pacto oscuro", "📕", "+6% de daño mágico y +5% de vida por nivel", { mag: 0.06, hp: 0.05 }),
      ]),
      B("plaga", "Plaga", "Maldiciones", [
        A("n_plaga", "Plaga", "🦠", "Una zona maldita que hace daño y frena 6 s", { t: "field", shape: "target", range: 3, magic: true, mult: 0.5, perRank: 0.12, field: { ms: 6000, slow: true }, cd: 16000, fx: "dark", col: "#6ad07a" }),
        P("n_putrido", "Pútrido", "🧟", "+15% de daño de zonas y venenos por nivel", { dot: 0.15 }),
        A("n_terror", "Terror", "😱", "Los monstruos de alrededor quedan paralizados 2 s", { t: "area", shape: "ring2", magic: true, mult: 0.5, perRank: 0.2, stun: 2000, cd: 18000, fx: "dark", col: "#4a3a5a" }),
      ]),
    ],
    specs: [
      {
        id: "senor_muertos",
        name: "Señor de los muertos",
        icon: "👑",
        desc: "Un ejército de esqueletos a sus órdenes.",
        stats: ["int", "vit"],
        p: { sum: 0.5, mag: 0.1, hp: 0.1 },
        ult: A("u_muertos", "Ejército de huesos", "⚰️", "Levantas 5 esqueletos fuertes por 25 s", { t: "summon", summon: { k: "esqueleto", n: 5, ms: 25000, hp: 1.2, dmg: 1 }, cd: 70000, fx: "summon", col: "#7ae0a0" }, 1),
      },
      {
        id: "segador",
        name: "Segador",
        icon: "🌘",
        desc: "La guadaña de la muerte: siega y se alimenta de vidas.",
        stats: ["fue", "agi"],
        p: { atk: 0.15, mag: 0.15, leech: 0.06 },
        ult: A("u_segador", "Cosecha de almas", "🌑", "Siegas todo a tu alrededor y te curas con el daño", { t: "area", shape: "ring2", magic: true, mult: 4.5, leech: 0.4, cd: 45000, fx: "dark", col: "#a04ad0" }, 1),
      },
    ],
  },
  {
    id: "cazador",
    name: "Cazador",
    icon: "🏹",
    col: "#6ab04a",
    desc: "Arquero: dispara desde lejos, pone trampas y caza con su lobo.",
    weapons: ["arco", "daga"],
    armor: "ligera",
    base: { crit: 0.04, luck: 0.1 },
    baseDesc: "+4% de críticos y +10% de botín",
    stats: ["agi", "sue", "fue"],
    branches: [
      B("punteria", "Puntería", "Tiros certeros", [
        A("c_perforante", "Flecha perforante", "➶", "Atraviesa a todos los de la línea", { t: "proj", range: 8, pierce: true, mult: 1.7, perRank: 0.4, cd: 6000, fx: "arrow", col: "#e0d0a0" }),
        P("c_ojo", "Ojo de halcón", "🦅", "+5% de críticos por nivel", { crit: 0.05 }),
        A("c_lluvia", "Lluvia de flechas", "🌧️", "Llueven flechas donde apuntas", { t: "area", shape: "target", range: 4, mult: 1.4, perRank: 0.35, cd: 11000, fx: "arrow", col: "#e0d0a0" }),
      ]),
      B("trampas", "Trampas", "Control del terreno", [
        A("c_trampa", "Trampa de cepo", "🪤", "Pones una trampa enfrente: el que la pisa queda atrapado y herido", { t: "field", shape: "target", range: 1, mult: 1.2, perRank: 0.3, stun: 3000, field: { ms: 20000 }, cd: 12000, fx: "trap", col: "#b08a5a" }),
        P("c_explorador", "Explorador", "🧭", "+6% de botín y 3% de esquivar por nivel", { luck: 0.06, dodge: 0.03 }),
        A("c_explosiva", "Flecha explosiva", "💥", "Explota al chocar", { t: "proj", range: 7, boom: 1, mult: 1.6, perRank: 0.4, cd: 10000, fx: "fire", col: "#ffa84a" }),
      ]),
      B("bestias", "Bestias", "Tu compañero", [
        A("c_lobo", "Llamar al lobo", "🐺", "Un lobo pelea contigo 25 s", { t: "summon", summon: { k: "lobo", n: 1, ms: 25000, hp: 0.8, dmg: 0.8 }, cd: 30000, fx: "summon", col: "#c8c0b0" }),
        P("c_vinculo", "Vínculo salvaje", "🐾", "+15% de fuerza del lobo y +4% de vida por nivel", { sum: 0.15, hp: 0.04 }),
        P("c_rapido", "Pies ligeros", "💨", "Atacas 5% más rápido por nivel", { spd: 0.05 }),
      ]),
    ],
    specs: [
      {
        id: "francotirador",
        name: "Francotirador",
        icon: "🎯",
        desc: "Un tiro, un monstruo menos.",
        stats: ["sue", "agi"],
        p: { crit: 0.12, atk: 0.15 },
        ult: A("u_franco", "Disparo mortal", "🎯", "Un tiro enorme que atraviesa todo", { t: "proj", range: 10, pierce: true, mult: 8, cd: 40000, fx: "arrow", col: "#ffe07a" }, 1),
      },
      {
        id: "maestro_bestias",
        name: "Maestro de bestias",
        icon: "🐻",
        desc: "Su manada pelea por él.",
        stats: ["vit", "fue"],
        p: { sum: 0.6, hp: 0.15, def: 2 },
        ult: A("u_bestias", "Manada salvaje", "🐺", "Tres lobos grandes pelean contigo 25 s", { t: "summon", summon: { k: "lobo", n: 3, ms: 25000, hp: 1.4, dmg: 1.2 }, cd: 65000, fx: "summon", col: "#c8c0b0" }, 1),
      },
    ],
  },
  {
    id: "elementalista",
    name: "Elementalista",
    icon: "🔥",
    col: "#ff8a3a",
    desc: "Domina fuego, hielo y rayo con sus orbes.",
    weapons: ["orbe", "baston"],
    armor: "tunica",
    base: { mag: 0.1, dot: 0.1 },
    baseDesc: "+10% de daño mágico y +10% de quemaduras",
    stats: ["int", "fue"],
    branches: [
      B("fuego", "Fuego", "Quemar", [
        A("e_bola", "Bola de fuego", "🔥", "Explota al chocar y quema", { t: "proj", range: 7, boom: 1, magic: true, mult: 1.6, perRank: 0.4, dot: { pct: 0.25, ms: 4000 }, cd: 7000, fx: "fire", col: "#ff7a2a" }),
        P("e_brasas", "Brasas", "🌋", "+15% de quemaduras por nivel", { dot: 0.15 }),
        A("e_muro", "Muro de fuego", "🧱", "Una línea de fuego que quema 6 s", { t: "field", shape: "line", range: 4, magic: true, mult: 0.5, perRank: 0.14, field: { ms: 6000 }, cd: 16000, fx: "fire", col: "#ff8a3a" }),
      ]),
      B("hielo", "Hielo", "Frenar y congelar", [
        A("e_cono", "Cono de frío", "❄️", "Hiela lo de enfrente: daño y lentitud", { t: "area", shape: "cone", magic: true, mult: 1.2, perRank: 0.3, slow: 4000, cd: 9000, fx: "ice", col: "#8adcff" }),
        P("e_escarcha", "Escarcha", "🧊", "+2 de defensa y +4% de vida por nivel", { def: 2, hp: 0.04 }),
        A("e_congelar", "Congelar", "🥶", "Congelas a todos los de alrededor 2 s", { t: "area", shape: "ring2", magic: true, mult: 0.8, perRank: 0.25, stun: 2000, cd: 18000, fx: "ice", col: "#bff0ff" }),
      ]),
      B("rayo", "Rayo", "Velocidad y cadenas", [
        P("e_estatica", "Estática", "⚡", "6% menos espera de habilidades por nivel", { cdr: 0.06 }),
        A("e_rayo", "Rayo en cadena", "🌩️", "Un rayo en cruz alrededor de ti que aturde", { t: "area", shape: "cross", range: 4, magic: true, mult: 1.4, perRank: 0.35, stun: 600, cd: 10000, fx: "storm", col: "#fff4a0" }),
        P("e_poder", "Poder elemental", "🌀", "+7% de daño mágico por nivel", { mag: 0.07 }),
      ]),
    ],
    specs: [
      {
        id: "piromante",
        name: "Piromante",
        icon: "🔥",
        desc: "Todo lo que toca arde.",
        stats: ["int", "fue"],
        p: { mag: 0.2, dot: 0.4 },
        ult: A("u_piro", "Infierno", "🌋", "El piso a tu alrededor arde 8 s", { t: "field", shape: "ring3", magic: true, mult: 1.2, field: { ms: 8000 }, cd: 55000, fx: "fire", col: "#ff5a1a" }, 1),
      },
      {
        id: "criomante",
        name: "Criomante",
        icon: "❄️",
        desc: "Congela el campo de batalla.",
        stats: ["int", "def"],
        p: { mag: 0.15, def: 4, dr: 0.06, cdr: 0.06 },
        ult: A("u_crio", "Ventisca", "🌨️", "Una tormenta de hielo congela todo lo de alrededor", { t: "area", shape: "ring3", magic: true, mult: 3.5, stun: 3000, cd: 55000, fx: "ice", col: "#d4faff" }, 1),
      },
    ],
  },
  {
    id: "bardo",
    name: "Bardo",
    icon: "🎵",
    col: "#e05aa8",
    desc: "Toca su laúd: anima al grupo, cura con canciones y aturde con notas.",
    weapons: ["laud", "daga"],
    armor: "ligera",
    base: { heal: 0.1, luck: 0.08 },
    baseDesc: "+10% de curación y +8% de botín",
    stats: ["vit", "sue", "int", "agi"],
    branches: [
      B("canto", "Canto", "Animar al grupo", [
        A("b_himno", "Himno de valor", "🎺", "Tú y los de cerca hacen 20% más daño y atacan 10% más rápido por 12 s", { t: "buff", buff: { atk: 0.2, mag: 0.2, spd: 0.1 }, perRank: 0.05, ms: 12000, party: 5, cd: 26000, fx: "song", col: "#ff8ac8" }),
        P("b_eco", "Eco", "🎶", "6% menos espera de habilidades por nivel", { cdr: 0.06 }),
        A("b_balada", "Balada de calma", "🎼", "Tú y los de cerca se curan 12% (+4% por nivel)", { t: "heal", heal: 0.12, perRank: 0.04, party: 5, cd: 16000, fx: "song", col: "#8affb4" }),
      ]),
      B("ruido", "Estruendo", "Notas que pegan", [
        A("b_acorde", "Acorde estruendoso", "🎸", "Una onda de sonido alrededor que aturde 1.5 s", { t: "area", shape: "ring2", magic: true, mult: 1.1, perRank: 0.3, stun: 1500, cd: 11000, fx: "song", col: "#ff8ac8" }),
        P("b_ritmo", "Ritmo", "🥁", "Atacas 5% más rápido por nivel", { spd: 0.05 }),
        A("b_nota", "Nota cortante", "♪", "Una nota que atraviesa todo en línea", { t: "proj", range: 7, pierce: true, magic: true, mult: 1.4, perRank: 0.35, cd: 6000, fx: "song", col: "#ffb4e0" }),
      ]),
      B("suerte", "Fortuna", "Suerte y esquivar", [
        P("b_fortuna", "Fortuna", "🍀", "+8% de botín y +3% de críticos por nivel", { luck: 0.08, crit: 0.03 }),
        P("b_baile", "Paso de baile", "💃", "5% de esquivar por nivel", { dodge: 0.05 }),
        A("b_tonada", "Tonada protectora", "🛡️", "Tú y los de cerca reciben 25% menos daño por 10 s", { t: "buff", buff: { dr: 0.25, def: 2 }, perRank: 0.05, ms: 10000, party: 5, cd: 28000, fx: "song", col: "#b4c8ff" }),
      ]),
    ],
    specs: [
      {
        id: "trovador",
        name: "Trovador",
        icon: "🎻",
        desc: "Su música hace al grupo invencible.",
        stats: ["vit", "sue"],
        p: { heal: 0.3, cdr: 0.1, regen: 2 },
        ult: A("u_trovador", "Gran concierto", "🎤", "Por 15 s, todos los de cerca: +40% de daño, +20% de velocidad, 30% menos daño y se curan", { t: "buff", buff: { atk: 0.4, mag: 0.4, spd: 0.2, dr: 0.3, regen: 6 }, ms: 15000, party: 6, cd: 75000, fx: "song", col: "#ff8ac8" }, 1),
      },
      {
        id: "danzarin",
        name: "Danzarín de espadas",
        icon: "🗡️",
        desc: "Baila entre los monstruos repartiendo cortes.",
        stats: ["agi", "fue"],
        p: { atk: 0.15, spd: 0.12, dodge: 0.08 },
        ult: A("u_danza", "Danza de filos", "🌀", "Giras cortando todo alrededor dos veces", { t: "area", shape: "ring2", mult: 5, buff: { dodge: 0.5 }, ms: 4000, cd: 45000, fx: "slash", col: "#ffb4e0" }, 1),
      },
    ],
  },
  {
    id: "monje",
    name: "Monje",
    icon: "👊",
    col: "#e0a040",
    desc: "Pelea con los puños: golpes rapidísimos, chi y meditación.",
    weapons: ["punos", "martillo"],
    armor: "ligera",
    base: { spd: 0.1, regen: 1 },
    baseDesc: "Atacas 10% más rápido y +1 de vida cada 3 s",
    stats: ["agi", "fue", "vit"],
    branches: [
      B("puno", "Puño", "Combos", [
        A("k_rafaga", "Ráfaga de puños", "👊", "Muchos golpes rápidos enfrente", { t: "area", shape: "front", mult: 2, perRank: 0.5, cd: 7000, fx: "chi", col: "#ffd07a" }),
        P("k_fuerza", "Fuerza interior", "💪", "+6% de daño por nivel", { atk: 0.06 }),
        A("k_patada", "Patada huracán", "🌪️", "Patada giratoria que empuja todo lejos", { t: "area", shape: "ring1", mult: 1.6, perRank: 0.4, kb: 3, cd: 10000, fx: "chi", col: "#ffe0a0" }),
      ]),
      B("chi", "Chi", "Energía", [
        A("k_onda", "Onda de chi", "🌊", "Una bola de energía que atraviesa", { t: "proj", range: 6, pierce: true, magic: true, mult: 1.5, perRank: 0.4, cd: 8000, fx: "chi", col: "#a0e0ff" }),
        P("k_flujo", "Flujo", "☯️", "6% menos espera de habilidades por nivel", { cdr: 0.06 }),
        A("k_palma", "Palma aturdidora", "✋", "Un golpe enfrente que aturde 2 s", { t: "area", shape: "front", mult: 1.4, perRank: 0.35, stun: 2000, cd: 12000, fx: "chi", col: "#ffffff" }),
      ]),
      B("mente", "Mente", "Meditación", [
        P("k_cuerpo", "Cuerpo de hierro", "🧘", "+2 de defensa y +5% de vida por nivel", { def: 2, hp: 0.05 }),
        A("k_meditar", "Meditar", "🕯️", "Te curas 25% y esquivas 40% por 5 s", { t: "heal", heal: 0.25, perRank: 0.06, buff: { dodge: 0.4 }, ms: 5000, cd: 28000, fx: "aura", col: "#ffe0a0" }),
        P("k_reflejos", "Reflejos", "🍃", "4% de esquivar por nivel", { dodge: 0.04 }),
      ]),
    ],
    specs: [
      {
        id: "maestro_puno",
        name: "Maestro del puño",
        icon: "🥋",
        desc: "Sus puños son armas mortales.",
        stats: ["fue", "agi"],
        p: { atk: 0.2, spd: 0.15, crit: 0.05 },
        ult: A("u_puno", "Puño del dragón", "🐉", "Un golpe de chi enorme en línea", { t: "area", shape: "line", range: 5, mult: 7, kb: 3, cd: 45000, fx: "chi", col: "#ffb43a" }, 1),
      },
      {
        id: "asceta",
        name: "Asceta",
        icon: "🧘",
        desc: "Cuerpo y mente en paz: casi imposible de tumbar.",
        stats: ["vit", "def"],
        p: { hp: 0.25, regen: 4, dodge: 0.1, dr: 0.05 },
        ult: A("u_asceta", "Iluminación", "☀️", "Te curas todo y por 10 s esquivas 60% y recuperas vida", { t: "heal", heal: 1, buff: { dodge: 0.6, regen: 10 }, ms: 10000, cd: 65000, fx: "aura", col: "#fff4c0" }, 1),
      },
    ],
  },
];
// ════════════════════ árboles completos ════════════════════

/** Descripción automática de unas pasivas */
export const modsText = (m: Mods): string => MOD_KEYS.filter((k) => m[k]).map((k) => MOD_NAME[k](m[k] as number)).join(" · ");
for (const c of CLASSES) {
  for (const b of c.branches) {
    const base = b.nodes;
    base.forEach((n, i) => {
      n.kind = "base";
      if (i > 0) n.after = base[i - 1].id;
    });
    const ext = TREE_EXT[c.id]?.[b.id];
    if (!ext) continue;
    const [mid, mname, micon, mmods] = ext.m;
    const extra: SkillNode[] = [{ id: mid, name: mname, icon: micon, desc: `Por nivel: ${modsText(mmods)}`, p: mmods, max: 5, kind: "mastery", req: MASTERY_REQ, after: base[base.length - 1].id }];
    for (const [of, id, name, icon, desc, tr] of ext.tr) extra.push({ id, name, icon, desc, max: 1, kind: "tr", req: TR_REQ, after: of, of, tr });
    for (const [id, name, icon, motto, p] of ext.k) extra.push({ id, name, icon, desc: modsText(p), p, max: 1, kind: "key", req: KEY_REQ, motto });
    b.nodes = [...base, ...extra];
  }
}

for (const c of CLASSES) {
  const x = SECRETS[c.id];
  if (x) c.secret = { id: x.id, name: x.name, icon: x.icon, desc: x.desc, stats: [], p: x.p, req: x.req, ult: { id: x.ult.id, name: x.ult.name, icon: x.ult.icon, desc: x.ult.desc, a: x.ult.a, max: 1 } };
}
/** Las tres especialidades de una clase (las dos normales y la secreta) */
export const allSpecs = (c: ClassDef): Spec[] => (c.secret ? [...c.specs, c.secret] : [...c.specs]);

export const CLASS_BY_ID: Record<string, ClassDef> = Object.fromEntries(CLASSES.map((c) => [c.id, c]));

/** Todas las habilidades (nodos y definitivas), por id */
export const NODE_BY_ID: Record<string, SkillNode> = {};
export const NODE_CLASS: Record<string, ClassId> = {};
for (const c of CLASSES) {
  for (const b of c.branches)
    for (const n of b.nodes) {
      NODE_BY_ID[n.id] = n;
      NODE_CLASS[n.id] = c.id;
    }
  for (const s of allSpecs(c)) {
    NODE_BY_ID[s.ult.id] = s.ult;
    NODE_CLASS[s.ult.id] = c.id;
  }
}
export const TR_BY_SKILL: Record<string, SkillNode[]> = {};
for (const n of Object.values(NODE_BY_ID)) if (n.of) (TR_BY_SKILL[n.of] ??= []).push(n);
export const SPEC_BY_ID: Record<string, Spec & { cls: ClassId }> = {};
for (const c of CLASSES) for (const s of allSpecs(c)) SPEC_BY_ID[s.id] = { ...s, cls: c.id };

/** Lo que se revisa para descubrir una especialidad secreta */
export interface SecretInfo {
  st: Partial<Record<StatId, number>>;
  kills: Record<string, number>;
  deaths: number;
  deepest: number;
  sk: Record<string, number>;
}
/** Cada condición de la secreta: ¿ya se cumple? (sin decir cuál es) */
export function secretChecks(s: Spec, i: SecretInfo): boolean[] {
  const r = s.req;
  if (!r) return [];
  const out: boolean[] = [];
  for (const [k, v] of Object.entries(r.stats ?? {})) out.push((i.st[k as StatId] ?? 0) >= (v ?? 0));
  for (const id of r.nodes ?? []) out.push((i.sk[id] ?? 0) > 0);
  for (const [g, n] of Object.entries(r.kills ?? {})) out.push((i.kills[g] ?? 0) >= n);
  if (r.deaths) out.push(i.deaths >= r.deaths);
  if (r.deepest) out.push(i.deepest >= r.deepest);
  return out;
}
export const secretMet = (s: Spec, i: SecretInfo): boolean => {
  const c = secretChecks(s, i);
  return c.length > 0 && c.every(Boolean);
};

// ════════════════════ lo que guarda cada jugador ════════════════════

export interface ClassProgress {
  /** Experiencia de esta clase */
  xp: number;
  /** Nivel de cada habilidad */
  sk: Record<string, number>;
  spec: string | null;
  /** Barra de habilidades (teclas 1-4) */
  bar: Array<string | null>;
}
export const BAR_SLOTS = 4;
export const emptyProgress = (): ClassProgress => ({ xp: 0, sk: {}, spec: null, bar: [null, null, null, null] });

/** Niveles de clase (experiencia acumulada para llegar a cada uno) */
export const CLASS_MAX = 30;
const CLV: number[] = Array.from({ length: CLASS_MAX }, (_, i) => Math.round(25 * Math.pow(i + 1, 1.8)));
export const classLevel = (xp: number): number => Math.min(CLASS_MAX, 1 + CLV.filter((t) => xp >= t).length);
export const classNextXp = (xp: number): number | null => CLV.find((t) => xp < t) ?? null;
export const classPrevXp = (xp: number): number => [0, ...CLV].filter((t) => xp >= t).pop() ?? 0;
/** Puntos de habilidad: uno por nivel de clase */
export const skillPoints = (p: ClassProgress): number => classLevel(p.xp) - Object.values(p.sk).reduce((s, v) => s + v, 0);
/** Desde qué nivel de combate se elige clase, y desde qué nivel de clase la especialidad */
export const CLASS_UNLOCK_LV = 3;
export const SPEC_UNLOCK = 15;
export const CLASS_CHANGE_PRICE = 3000;
export const SKILL_RESET_PRICE = 2000;

/** Puntos que llevas en una rama */
export const branchPoints = (b: Branch, p: ClassProgress): number => b.nodes.reduce((t, n) => t + (p.sk[n.id] ?? 0), 0);

/** Por qué todavía no se puede aprender (sin contar los puntos libres), o null */
export function lockReason(c: ClassDef, p: ClassProgress, id: string): string | null {
  for (const b of c.branches) {
    const n = b.nodes.find((x) => x.id === id);
    if (!n) continue;
    if ((p.sk[id] ?? 0) >= n.max) return "Ya está al máximo";
    const spent = branchPoints(b, p) - (p.sk[id] ?? 0);
    if (n.req && spent < n.req) return `Necesitas ${n.req} puntos en ${b.name} (llevas ${spent})`;
    if (n.after && !(p.sk[n.after] ?? 0)) return `Primero aprende ${NODE_BY_ID[n.after]?.name ?? n.after}`;
    if (n.of) {
      const other = b.nodes.find((x) => x.of === n.of && x.id !== id && p.sk[x.id]);
      if (other) return `Ya elegiste ${other.name} para ${NODE_BY_ID[n.of]?.name ?? ""}`;
    }
    if (n.kind === "key") {
      const other = b.nodes.find((x) => x.kind === "key" && x.id !== id && p.sk[x.id]);
      if (other) return `Ya hiciste el juramento ${other.name}`;
    }
    return null;
  }
  return "Esa habilidad no es de tu clase";
}

/** ¿Se puede subir esta habilidad? */
export function canLearn(c: ClassDef, p: ClassProgress, id: string): string | null {
  if (skillPoints(p) <= 0) return "No tienes puntos de habilidad";
  return lockReason(c, p, id);
}

/** Quita lo que no cuadre (de versiones viejas o datos raros): orden, requisitos y elecciones repetidas */
export function cleanProgress(c: ClassDef, p: ClassProgress): void {
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const b of c.branches) {
      for (const n of b.nodes) {
        const r = p.sk[n.id] ?? 0;
        if (!r) continue;
        const without = { ...p, sk: { ...p.sk, [n.id]: 0 } };
        const why = lockReason(c, without, n.id);
        if (why) {
          delete p.sk[n.id];
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
}

/** La transformación que tiene aprendida una habilidad (si tiene) */
export function trOf(id: string, p: ClassProgress | null | undefined): SkillNode | null {
  if (!p) return null;
  return (TR_BY_SKILL[id] ?? []).find((n) => p.sk[n.id]) ?? null;
}
/** Cómo funciona una habilidad con su transformación */
export function skillOf(id: string, p: ClassProgress | null | undefined): SkillFx | null {
  const a = NODE_BY_ID[id]?.a;
  if (!a) return null;
  const t = trOf(id, p);
  return t?.tr ? { ...a, ...t.tr } : a;
}

/** La especialidad que te toca por tus atributos (o las dos si empatan) */
export function specsFor(c: ClassDef, st: Partial<Record<StatId, number>>): Spec[] {
  const score = (s: Spec) => s.stats.reduce((t, k) => t + (st[k] ?? 0), 0) / s.stats.length;
  const [a, b] = c.specs;
  const sa = score(a);
  const sb = score(b);
  if (Math.abs(sa - sb) < 0.01) return [a, b];
  return [sa > sb ? a : b];
}

/** Suma de todas las pasivas (clase, habilidades, especialidad) */
export function progressMods(cls: ClassId | null | undefined, p: ClassProgress | null | undefined): Mods {
  const out: Mods = {};
  const add = (m: Mods, k = 1) => {
    for (const key of MOD_KEYS) if (m[key]) out[key] = (out[key] ?? 0) + (m[key] as number) * k;
  };
  const c = cls ? CLASS_BY_ID[cls] : null;
  if (!c || !p) return out;
  add(c.base);
  for (const b of c.branches) for (const n of b.nodes) if (n.p && p.sk[n.id]) add(n.p, p.sk[n.id]);
  const s = p.spec ? SPEC_BY_ID[p.spec] : null;
  if (s && s.cls === c.id) add(s.p);
  return out;
}

/** Las habilidades activas que tiene aprendidas (incluida la definitiva) */
export function knownActives(cls: ClassId | null | undefined, p: ClassProgress | null | undefined): string[] {
  const c = cls ? CLASS_BY_ID[cls] : null;
  if (!c || !p) return [];
  const out: string[] = [];
  for (const b of c.branches) for (const n of b.nodes) if (n.a && p.sk[n.id]) out.push(n.id);
  const s = p.spec ? SPEC_BY_ID[p.spec] : null;
  if (s && s.cls === c.id) out.push(s.ult.id);
  return out;
}

/** Espera de una habilidad con la inteligencia y las pasivas */
export const skillCd = (a: SkillFx, int: number, cdr: number): number => Math.round(a.cd * Math.max(0.45, 1 - int * 0.02 - cdr));

// ════════════════════ armaduras ════════════════════

export interface ArmorDef {
  id: string;
  name: string;
  emoji: string;
  kind: ArmorKind;
  price: number;
  unlock: number;
  def: number;
  hp: number;
  /** Más daño mágico / críticos / velocidad */
  mag?: number;
  crit?: number;
  spd?: number;
  dodge?: number;
  desc: string;
}
export const ARMOR_KIND: Record<ArmorKind, { name: string; desc: string }> = {
  pesada: { name: "Armadura pesada", desc: "Mucha defensa y vida (guerreros y paladines)" },
  ligera: { name: "Armadura ligera", desc: "Defensa, críticos y esquivar (asesinos, cazadores, bardos y monjes)" },
  tunica: { name: "Túnica", desc: "Poca defensa pero mucho daño mágico (magos, elementalistas y nigromantes)" },
};
const AR = (id: string, name: string, emoji: string, kind: ArmorKind, price: number, unlock: number, def: number, hp: number, extra: Partial<ArmorDef> = {}): ArmorDef => {
  const bits = [`+${def} de defensa`, hp ? `+${hp} de vida` : "", extra.mag ? `+${Math.round(extra.mag * 100)}% de daño mágico` : "", extra.crit ? `+${Math.round(extra.crit * 100)}% de críticos` : "", extra.spd ? `${Math.round(extra.spd * 100)}% más rápido` : "", extra.dodge ? `${Math.round(extra.dodge * 100)}% de esquivar` : ""].filter(Boolean);
  return { id, name, emoji, kind, price, unlock, def, hp, ...extra, desc: bits.join(" · ") };
};
export const ARMORS: ArmorDef[] = [
  AR("ar_cota", "Cota de malla", "🥋", "pesada", 1500, 5, 3, 20),
  AR("ar_placas", "Armadura de placas", "🛡️", "pesada", 7000, 35, 6, 50),
  AR("ar_glaciar", "Armadura glaciar", "🧊", "pesada", 18000, 65, 10, 90),
  AR("ar_draconica", "Armadura dracónica", "🐉", "pesada", 40000, 95, 15, 140),
  AR("ar_cuero", "Jubón de cuero", "🦺", "ligera", 1200, 5, 2, 10, { crit: 0.02 }),
  AR("ar_sombra", "Ropa de sombra", "🥷", "ligera", 6000, 35, 4, 25, { crit: 0.04, dodge: 0.03 }),
  AR("ar_viento", "Traje del viento", "🍃", "ligera", 16000, 65, 6, 45, { crit: 0.05, spd: 0.05, dodge: 0.05 }),
  AR("ar_fenix", "Plumaje de fénix", "🪶", "ligera", 38000, 95, 9, 70, { crit: 0.07, spd: 0.08, dodge: 0.07 }),
  AR("ar_tunica", "Túnica de aprendiz", "👘", "tunica", 1200, 5, 1, 5, { mag: 0.08 }),
  AR("ar_arcana", "Túnica arcana", "🔮", "tunica", 6000, 35, 2, 15, { mag: 0.16 }),
  AR("ar_astral", "Manto astral", "🌌", "tunica", 16000, 65, 4, 30, { mag: 0.25 }),
  AR("ar_archimago", "Vestiduras del archimago", "👑", "tunica", 38000, 95, 6, 50, { mag: 0.35 }),
];
export const ARMOR_BY_ID: Record<string, ArmorDef> = Object.fromEntries(ARMORS.map((a) => [a.id, a]));
/** ¿Esta clase puede usar esta armadura? */
export const canWear = (cls: ClassId | null | undefined, a: ArmorDef): boolean => !!cls && (CLASS_BY_ID[cls]?.armor === a.kind || (cls === "bardo" && a.kind === "tunica"));
/** ¿Esta clase puede usar este tipo de arma? (las de siempre: cualquiera; las nuevas: solo su clase) */
export const BASIC_TYPES: WeaponType[] = ["espada", "daga", "mazo"];
export const canWield = (cls: ClassId | null | undefined, t: WeaponType): boolean => BASIC_TYPES.includes(t) || (!!cls && CLASS_BY_ID[cls]?.weapons.includes(t));

/** Los esqueletos y lobos que se invocan */
export const SUMMONS: Record<string, { name: string; step: number; hit: number; sprite: string }> = {
  esqueleto: { name: "Esqueleto aliado", step: 420, hit: 900, sprite: "esqueleto" },
  lobo: { name: "Lobo", step: 300, hit: 700, sprite: "lobo" },
};
