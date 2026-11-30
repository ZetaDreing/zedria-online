/**
 * Especialidades secretas: una por clase. No salen por atributos como las
 * normales: hay que descubrirlas cumpliendo algo escondido (un juramento,
 * atributos raros, matar muchos de algo, morir mucho, bajar muy hondo…).
 * En el panel solo se ve una pista hasta que se cumplen todas las condiciones.
 */

import type { Mods, SkillFx, StatReq } from "./classes";

export interface SecretReq {
  /** Lo único que se ve antes de descubrirla */
  hint: string;
  stats?: StatReq;
  /** Nodos del árbol que hay que tener (juramentos, transformaciones) */
  nodes?: string[];
  /** Monstruos de cada grupo que hay que haber matado (grupo "jefe" = jefes de piso) */
  kills?: Record<string, number>;
  deaths?: number;
  deepest?: number;
}
export interface SecretDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  p: Mods;
  req: SecretReq;
  ult: { id: string; name: string; icon: string; desc: string; a: SkillFx };
}

export const SECRETS: Record<string, SecretDef> = {
  mago: {
    id: "caos",
    name: "Hechicero del caos",
    icon: "🌀",
    desc: "Magia que nadie controla: cada hechizo puede ser una chispa o una catástrofe, y nunca sabes de qué elemento va a salir.",
    p: { mag: 0.15, crit: 0.08, chaos: 1 },
    req: { hint: "Quien lo apuesta todo a la suerte y renuncia a protegerse encuentra una magia que no obedece a nadie.", stats: { sue: 10 }, nodes: ["m_k_cristal"] },
    ult: { id: "u_caos", name: "Grieta del caos", icon: "🕳️", desc: "Abres una grieta alrededor: cada monstruo recibe un elemento distinto al azar (fuego, hielo, rayo, sombra o arcano)", a: { t: "area", shape: "ring3", magic: true, mult: 4.5, chaos: true, cd: 50000, fx: "dark", col: "#d04aff" } },
  },
  guerrero: {
    id: "inmortal",
    name: "Inmortal",
    icon: "🩸",
    desc: "Ha muerto tantas veces que la muerte ya no lo quiere: mientras más herido, más fuerte y más rápido se cura.",
    p: { low: 0.5, leech: 0.05, regen: 3 },
    req: { hint: "Solo quien ha caído muchas veces y sigue peleando con sed de sangre aprende a no morir.", deaths: 20, nodes: ["g_k_batalla"] },
    ult: { id: "u_inmortal", name: "Hoy no", icon: "☠️", desc: "Te curas por completo y por 6 s recibes 70% menos daño y pegas 30% más", a: { t: "heal", heal: 1, buff: { dr: 0.7, atk: 0.3 }, ms: 6000, cd: 70000, fx: "aura", col: "#ff3a3a" } },
  },
  paladin: {
    id: "caido",
    name: "Paladín caído",
    icon: "🖤",
    desc: "La luz que se cansó de perdonar: pega y roba vida con fuerza oscura, pero ya casi no sabe curar.",
    p: { atk: 0.2, mag: 0.2, leech: 0.04, dot: 0.3, heal: -0.5 },
    req: { hint: "La luz que se cansa de perdonar, después de enfrentar a muchas almas en pena, se vuelve oscura.", kills: { fantasma: 100 }, nodes: ["p_k_venganza"] },
    ult: { id: "u_caido", name: "Eclipse", icon: "🌑", desc: "La oscuridad cubre todo a tu alrededor 7 s: lastima, frena y te hace robar 10% de vida", a: { t: "field", shape: "ring3", magic: true, mult: 1.1, field: { ms: 7000, slow: true }, buff: { leech: 0.1 }, ms: 7000, cd: 50000, fx: "dark", col: "#5a2a7a" } },
  },
  asesino: {
    id: "matarreyes",
    name: "Matarreyes",
    icon: "👑",
    desc: "Sabe dónde está el punto débil de cualquier cosa, por grande que sea. Sus críticos son devastadores.",
    p: { crd: 0.6, full: 0.2, crit: 0.05 },
    req: { hint: "El que ya derribó a varios reyes de la mina con golpes perfectos sabe dónde están todos los puntos débiles.", kills: { jefe: 3 }, nodes: ["a_k_perfecto"] },
    ult: { id: "u_matarreyes", name: "Regicidio", icon: "🗡️", desc: "Un solo golpe enorme enfrente", a: { t: "area", shape: "front", mult: 12, cd: 45000, fx: "shadow", col: "#ffd23a" } },
  },
  nigromante: {
    id: "liche",
    name: "Liche",
    icon: "💀",
    desc: "Ya no está del todo vivo: sus esqueletos son más fuertes, su magia más oscura y su cuerpo se recompone solo.",
    p: { sum: 0.35, mag: 0.15, regen: 2 },
    req: { hint: "Destruye suficientes esqueletos y te pedirán ser tu ejército para siempre.", kills: { esqueleto: 150 }, nodes: ["n_k_rey"] },
    ult: { id: "u_liche", name: "Filacteria", icon: "⚱️", desc: "Levantas 4 esqueletos de élite por 30 s", a: { t: "summon", summon: { k: "esqueleto", n: 4, ms: 30000, hp: 1.5, dmg: 1.3 }, cd: 55000, fx: "summon", col: "#7ae0a0" } },
  },
  cazador: {
    id: "rastreador",
    name: "Rastreador de las profundidades",
    icon: "🔦",
    desc: "Conoce la oscuridad mejor que nadie: encuentra más tesoros, esquiva todo y no falla en la penumbra.",
    p: { luck: 0.4, dodge: 0.1, crit: 0.05 },
    req: { hint: "Quien baja más hondo que nadie, sin dejarse atrapar, aprende los secretos de la oscuridad.", deepest: 60, nodes: ["c_k_nato"] },
    ult: { id: "u_rastreador", name: "Bengala", icon: "🎇", desc: "Una luz cegadora: daña y aturde 2.5 s a todo lo de alrededor", a: { t: "area", shape: "ring3", mult: 2.5, stun: 2500, cd: 45000, fx: "fire", col: "#ffe07a" } },
  },
  elementalista: {
    id: "tormenta",
    name: "Avatar de la tormenta",
    icon: "⛈️",
    desc: "Hielo, rayo y poder puro al mismo tiempo: hechizos más seguido y más fuertes.",
    p: { mag: 0.2, cdr: 0.15 },
    req: { hint: "Domina el hielo y el poder puro a la vez, con una mente brillante, y el cielo te responderá.", stats: { int: 15 }, nodes: ["e_k_avatar", "e_k_corazon"] },
    ult: { id: "u_tormenta", name: "Cataclismo", icon: "🌪️", desc: "Una tormenta alrededor que quema, congela un momento y deja lentos", a: { t: "area", shape: "ring3", magic: true, mult: 4, slow: 4000, stun: 800, dot: { pct: 0.4, ms: 5000 }, cd: 55000, fx: "storm", col: "#a0e0ff" } },
  },
  bardo: {
    id: "maldito",
    name: "Bardo maldito",
    icon: "🎻",
    desc: "Toca una canción que nunca se debió tocar: le trae suerte a él y desgracia a los monstruos.",
    p: { luck: 0.3, mag: 0.2, crd: 0.3 },
    req: { hint: "Los cofres que muerden guardan una canción prohibida… pero solo se la cantan a los afortunados.", kills: { mimico: 10 }, stats: { sue: 8 } },
    ult: { id: "u_maldito", name: "Réquiem", icon: "🎼", desc: "Una melodía maldita: daña y paraliza 2 s a todo lo de alrededor, y el grupo pega 25% más 8 s", a: { t: "area", shape: "ring3", magic: true, mult: 3, stun: 2000, buff: { atk: 0.25, mag: 0.25 }, party: 5, ms: 8000, cd: 50000, fx: "song", col: "#8a2a5a" } },
  },
  monje: {
    id: "borracho",
    name: "Puño borracho",
    icon: "🍶",
    desc: "Nadie sabe hacia dónde va a moverse, ni él mismo: esquiva todo y sus golpes especiales salen como salen.",
    p: { dodge: 0.2, spd: 0.1, chaos: 0.5 },
    req: { hint: "Un monje que confía más en sus pies y en la suerte que en la disciplina pelea de una forma… extraña.", stats: { agi: 15, sue: 10 }, nodes: ["k_k_mil"] },
    ult: { id: "u_borracho", name: "Danza del borracho", icon: "🌀", desc: "Por 8 s esquivas 60%, atacas 40% más rápido y tu siguiente golpe es crítico", a: { t: "buff", buff: { dodge: 0.6, spd: 0.4, nextCrit: true }, ms: 8000, cd: 45000, fx: "chi", col: "#ffb43a" } },
  },
};

/** Lo que puede salir al usar una habilidad con caos */
export const CHAOS_RIDERS: Array<[string, Partial<SkillFx>]> = [
  ["Fuego", { dot: { pct: 0.45, ms: 4000 }, fx: "fire", col: "#ff7a2a" }],
  ["Hielo", { slow: 4000, fx: "ice", col: "#9ae8ff" }],
  ["Rayo", { stun: 1200, fx: "storm", col: "#fff07a" }],
  ["Sombra", { leech: 0.3, fx: "dark", col: "#b04aff" }],
  ["Arcano", { kb: 2, fx: "bolt", col: "#ff6ad0" }],
];
