/**
 * Lo que hace que dos personas de la misma clase jueguen distinto (como en Grim
 * Dawn o Skyrim). Cada rama, además de sus tres habilidades de siempre, trae:
 *
 *  - Maestría (5 niveles): se abre con 5 puntos en la rama.
 *  - Transformaciones: dos por cada habilidad que se usa, y solo puedes tener UNA
 *    (o ninguna). Cambian de verdad cómo funciona la habilidad: el Torbellino
 *    puede volverse un remolino que se queda cortando o uno que te cura.
 *    Se abren con 3 puntos en la rama.
 *  - Juramento: dos por rama, eliges UNO. Una ventaja grande con su contra
 *    (más daño pero menos vida, más velocidad pero menos defensa…). Se abre con
 *    10 puntos en la rama.
 *
 * Con 30 puntos en total no alcanza para todo (cada rama completa pide ~16), así
 * que cada quien tiene que decidir a qué le apuesta.
 */

import type { Mods, SkillFx } from "./classes";

type Patch = Partial<SkillFx>;
/** [id de la habilidad, id, nombre, icono, descripción, cambios] */
type Tr = [string, string, string, string, string, Patch];
/** [id, nombre, icono, frase, mods] */
type Key = [string, string, string, string, Mods];
export interface BranchExt {
  /** Maestría: [id, nombre, icono, mods por nivel] */
  m: [string, string, string, Mods];
  tr: Tr[];
  k: [Key, Key];
}

export const MASTERY_REQ = 5;
export const TR_REQ = 3;
export const KEY_REQ = 10;

export const TREE_EXT: Record<string, Record<string, BranchExt>> = {
  // ════════════════════ guerrero ════════════════════
  guerrero: {
    armas: {
      m: ["g_m_armas", "Maestría de armas", "🗡️", { atk: 0.03, crit: 0.01 }],
      tr: [
        ["g_torbellino", "g_t_sangre", "Torbellino sangriento", "🩸", "Pega un poco menos, pero 25% del daño que hace te cura", { leech: 0.25, mult: 1.15 }],
        ["g_torbellino", "g_t_ciclon", "Ciclón de acero", "🌪️", "Dejas un remolino a tu alrededor que sigue cortando 3 s", { t: "field", shape: "ring1", field: { ms: 3000 }, mult: 0.6, perRank: 0.15, kb: undefined }],
        ["g_tajo", "g_t_fisura", "Fisura", "🌋", "La onda abre el piso y la grieta quema 4 s (ya no aturde)", { t: "field", field: { ms: 4000 }, mult: 0.55, perRank: 0.14, stun: undefined, fx: "fire", col: "#ff8a3a" }],
        ["g_tajo", "g_t_monte", "Golpe de montaña", "⛰️", "Un solo golpe enorme enfrente que aturde 2.5 s (espera más)", { shape: "front", mult: 2.8, perRank: 0.6, stun: 2500, cd: 14000 }],
      ],
      k: [
        ["g_k_gigantes", "Matagigantes", "🪓", "Todo al ataque", { atk: 0.25, crit: 0.1, hp: -0.15 }],
        ["g_k_duelista", "Duelista", "⚔️", "Rápido y preciso", { spd: 0.2, crd: 0.5, def: -3 }],
      ],
    },
    aguante: {
      m: ["g_m_temple", "Temple", "❤️", { hp: 0.03, def: 1 }],
      tr: [
        ["g_segundo", "g_t_hierro", "Aliento de hierro", "🛡️", "Te curas la mitad, pero 5 s recibes 40% menos daño", { heal: 0.1, perRank: 0.04, buff: { dr: 0.4 }, ms: 5000 }],
        ["g_segundo", "g_t_comparte", "Aliento compartido", "🤝", "También cura a los que están cerca de ti", { party: 3, heal: 0.15, perRank: 0.05 }],
      ],
      k: [
        ["g_k_roca", "Inquebrantable", "🏔️", "Nadie te tumba", { dr: 0.15, def: 4, spd: -0.15 }],
        ["g_k_espinas", "Espinas", "🌵", "El que te pega, lo paga", { thorns: 0.4, regen: 2, atk: -0.1 }],
      ],
    },
    furia: {
      m: ["g_m_frenesi", "Frenesí", "⚡", { spd: 0.02, atk: 0.02 }],
      tr: [
        ["g_grito", "g_t_rugido", "Rugido intimidante", "😱", "Aturdes 1.5 s a los de alrededor, pero la mejora es solo para ti", { t: "area", shape: "ring2", mult: 0.5, perRank: 0.1, stun: 1500, party: undefined }],
        ["g_grito", "g_t_sangre2", "Grito de sangre", "🩸", "El grupo pega 15% más y roba 6% de vida", { buff: { atk: 0.15, leech: 0.06 } }],
      ],
      k: [
        ["g_k_batalla", "Sed de batalla", "🔥", "Más peligroso mientras más herido", { low: 0.4, leech: 0.03, def: -3 }],
        ["g_k_disciplina", "Disciplina", "🎯", "Pelea sin que te toquen", { full: 0.25, cdr: 0.1, leech: -0.05 }],
      ],
    },
  },
  // ════════════════════ mago ════════════════════
  mago: {
    arcano: {
      m: ["m_m_canal", "Canalización", "🔮", { mag: 0.04 }],
      tr: [
        ["m_misil", "m_t_inestable", "Orbe inestable", "💥", "Ya no atraviesa: explota al chocar y pega más", { pierce: false, boom: 1, mult: 1.9, perRank: 0.45 }],
        ["m_misil", "m_t_lanza", "Lanza arcana", "🔱", "Llega mucho más lejos y pega más (espera más)", { range: 10, mult: 2.4, perRank: 0.55, cd: 8000 }],
        ["m_nova", "m_t_helada", "Nova helada", "❄️", "No empuja: deja a todos lentos 3 s", { kb: undefined, slow: 3000, fx: "ice", col: "#bff0ff" }],
        ["m_nova", "m_t_implosion", "Implosión", "🌀", "Más pequeña, pero aturde 1.5 s y pega más", { shape: "ring1", kb: undefined, stun: 1500, mult: 2.1, perRank: 0.5 }],
      ],
      k: [
        ["m_k_cristal", "Cañón de cristal", "💎", "Devastador y frágil", { mag: 0.4, hp: -0.25 }],
        ["m_k_mente", "Mente arcana", "🧠", "Críticos mágicos brutales", { mag: 0.15, crit: 0.05, crd: 0.4, spd: -0.1 }],
      ],
    },
    tiempo: {
      m: ["m_m_crono", "Cronomancia", "⏳", { cdr: 0.02, crit: 0.01 }],
      tr: [
        ["m_lento", "m_t_detener", "Detener el tiempo", "⌛", "En vez de frenarlos, los congela 2 s (espera más)", { slow: undefined, stun: 2000, cd: 18000 }],
        ["m_lento", "m_t_arenas", "Arenas del tiempo", "⏳", "Deja una zona que frena y lastima 6 s", { t: "field", field: { ms: 6000, slow: true }, mult: 0.35, perRank: 0.1, slow: undefined }],
      ],
      k: [
        ["m_k_acelera", "Aceleración", "🌀", "Siempre hay un hechizo listo", { cdr: 0.2, spd: 0.15, mag: -0.1 }],
        ["m_k_paciencia", "Paciencia", "🕰️", "Cada hechizo cuenta", { full: 0.35, cdr: -0.15 }],
      ],
    },
    escudo: {
      m: ["m_m_guarda", "Guarda arcana", "💙", { hp: 0.03, def: 1 }],
      tr: [
        ["m_barrera", "m_t_grupo", "Barrera de grupo", "👥", "Protege a todos los de cerca (25% menos daño)", { party: 3, buff: { dr: 0.25 } }],
        ["m_barrera", "m_t_sobrecarga", "Sobrecarga", "⚡", "No protege: 6 s con 40% más de daño mágico", { buff: { mag: 0.4 } }],
        ["m_salto", "m_t_tormenta", "Salto de tormenta", "⛈️", "El rayo sale en cruz hacia los cuatro lados (aturde menos)", { shape: "cross", range: 3, stun: 800, mult: 1.4 }],
        ["m_salto", "m_t_prision", "Prisión de rayos", "⛓️", "Deja una trampa enfrente: el primero que pasa queda aturdido 2.5 s", { t: "field", shape: "front", field: { ms: 8000 }, stun: 2500, mult: 0.8, perRank: 0.2 }],
      ],
      k: [
        ["m_k_eterno", "Escudo eterno", "🔰", "Sobrevivir primero", { hp: 0.2, dr: 0.1, mag: -0.15 }],
        ["m_k_sangre", "Sangre de maná", "🩸", "Tus hechizos te curan", { leech: 0.06, mag: 0.1, def: -3 }],
      ],
    },
  },
  // ════════════════════ paladín ════════════════════
  paladin: {
    luz: {
      m: ["p_m_gracia", "Gracia", "🙏", { heal: 0.05, hp: 0.02 }],
      tr: [
        ["p_cura", "p_t_abrasa", "Luz abrasadora", "☀️", "Quema a los monstruos de alrededor y el grupo recupera vida 6 s (no cura de golpe)", { t: "area", shape: "ring2", magic: true, mult: 1.2, perRank: 0.3, heal: undefined, buff: { regen: 4 }, ms: 6000 }],
        ["p_cura", "p_t_oracion", "Oración", "📿", "Cura mucho más, pero espera más", { heal: 0.25, perRank: 0.08, cd: 26000 }],
        ["p_bendicion", "p_t_guerra", "Bendición de guerra", "⚔️", "+30% de daño para el grupo (sin defensa)", { buff: { atk: 0.3, mag: 0.3 } }],
        ["p_bendicion", "p_t_sagrada", "Bendición sagrada", "🛡️", "+8 de defensa y vida que se recupera (sin daño extra)", { buff: { def: 8, regen: 3 } }],
      ],
      k: [
        ["p_k_martir", "Mártir", "✝️", "Todo por el grupo", { heal: 0.4, regen: 4, atk: -0.15 }],
        ["p_k_venganza", "Luz vengadora", "⚡", "La mejor defensa", { atk: 0.2, mag: 0.2, heal: -0.2 }],
      ],
    },
    castigo: {
      m: ["p_m_fervor", "Fervor", "⚖️", { atk: 0.03, mag: 0.03 }],
      tr: [
        ["p_martillo", "p_t_arroja", "Martillo arrojadizo", "🔨", "Lo lanzas: atraviesa a todos en línea y aturde 1 s", { t: "proj", range: 6, pierce: true, stun: 1000 }],
        ["p_martillo", "p_t_temblor", "Temblor sagrado", "🌍", "Golpeas el piso: pega a todo alrededor", { shape: "ring1", mult: 1.6, perRank: 0.4 }],
        ["p_consagrar", "p_t_amplia", "Consagración amplia", "✨", "Mucho más grande pero quema menos", { shape: "ring3", mult: 0.3, perRank: 0.08 }],
        ["p_consagrar", "p_t_ardiente", "Juicio ardiente", "🔥", "Dura 3 s pero quema el triple", { field: { ms: 3000 }, mult: 1.2, perRank: 0.3 }],
      ],
      k: [
        ["p_k_cruzada", "Cruzada", "🗡️", "Al frente de la batalla", { atk: 0.25, crit: 0.1, def: -3 }],
        ["p_k_juramento", "Juramento de luz", "🌟", "Tierra sagrada", { dot: 0.4, mag: 0.15, spd: -0.1 }],
      ],
    },
    escudo: {
      m: ["p_m_bastion", "Bastión", "🏰", { def: 1, dr: 0.01 }],
      tr: [
        ["p_escudo", "p_t_grupo", "Escudo de grupo", "👥", "Todos los de cerca reciben 60% menos daño", { party: 3, buff: { dr: 0.6 } }],
        ["p_escudo", "p_t_furia", "Escudo de ira", "😤", "Recibes la mitad de daño y pegas 40% más", { buff: { dr: 0.5, atk: 0.4 } }],
      ],
      k: [
        ["p_k_muralla", "Muralla", "🧱", "Que te peguen a ti", { def: 6, thorns: 0.25, atk: -0.15 }],
        ["p_k_ultimo", "Último en pie", "💪", "No se rinde", { low: 0.3, regen: 3, hp: -0.1 }],
      ],
    },
  },
  // ════════════════════ asesino ════════════════════
  asesino: {
    sombras: {
      m: ["a_m_acecho", "Acecho", "💀", { crit: 0.015, crd: 0.06 }],
      tr: [
        ["a_sombra", "a_t_danza", "Danza de sombras", "💨", "No te escondes: 6 s con 30% de esquivar y tu siguiente golpe es crítico", { buff: { dodge: 0.3, nextCrit: true }, ms: 6000 }],
        ["a_sombra", "a_t_emboscada", "Emboscada", "🗡️", "Al desaparecer apuñalas a todo lo de alrededor", { t: "area", shape: "ring1", mult: 1.2, perRank: 0.3 }],
      ],
      k: [
        ["a_k_perfecto", "Asesino perfecto", "🎯", "Un golpe, un muerto", { crd: 1, hp: -0.2 }],
        ["a_k_fantasma", "Fantasma", "👻", "Nunca te alcanzan", { dodge: 0.15, spd: 0.1, atk: -0.15 }],
      ],
    },
    venenos: {
      m: ["a_m_alquimia", "Alquimia", "⚗️", { dot: 0.06 }],
      tr: [
        ["a_veneno", "a_t_paraliza", "Veneno paralizante", "🕸️", "Aturde 1 s y frena, pero el veneno dura menos", { stun: 1000, slow: 4000, dot: { pct: 0.25, ms: 4000 } }],
        ["a_veneno", "a_t_letal", "Toxina letal", "☠️", "El golpe pega menos, pero el veneno pega el doble", { dot: { pct: 0.8, ms: 4000 }, mult: 0.6 }],
        ["a_nube", "a_t_corrosiva", "Nube corrosiva", "🌫️", "Dura 10 s pero pega menos", { field: { ms: 10000, slow: true }, mult: 0.3 }],
        ["a_nube", "a_t_bomba", "Bomba de humo", "💣", "La lanzas: explota donde choca y envenena", { t: "proj", range: 5, boom: 1, mult: 0.8, dot: { pct: 0.4, ms: 5000 }, field: undefined }],
      ],
      k: [
        ["a_k_plaga", "Plaga andante", "🧪", "Todo lo que tocas se pudre", { dot: 0.5, atk: -0.15 }],
        ["a_k_toxica", "Sangre tóxica", "🩸", "El veneno te alimenta", { leech: 0.05, dot: 0.15, hp: -0.1 }],
      ],
    },
    filos: {
      m: ["a_m_precision", "Precisión", "🎯", { atk: 0.03, spd: 0.01 }],
      tr: [
        ["a_abanico", "a_t_lluvia", "Lluvia de cuchillas", "🗡️", "Las dagas salen hacia todos lados (pegan un poco menos)", { shape: "ring2", mult: 1.0, perRank: 0.25 }],
        ["a_abanico", "a_t_certera", "Daga certera", "📍", "Una sola daga que atraviesa todo y pega mucho", { t: "proj", range: 7, pierce: true, mult: 2.2, perRank: 0.5 }],
      ],
      k: [
        ["a_k_cortes", "Mil cortes", "⚡", "Más golpes, menos fuerza cada uno", { spd: 0.25, crd: -0.3 }],
        ["a_k_frio", "Sangre fría", "🧊", "Mata antes de que te toquen", { full: 0.4, crit: 0.05, hp: -0.1 }],
      ],
    },
  },
  // ════════════════════ nigromante ════════════════════
  nigromante: {
    muertos: {
      m: ["n_m_huesos", "Señor de huesos", "☠️", { sum: 0.06 }],
      tr: [
        ["n_esqueleto", "n_t_golem", "Gólem de hueso", "🦴", "Un solo gigante de huesos: mucha vida y mucho daño, dura 30 s", { summon: { k: "esqueleto", n: 1, ms: 30000, hp: 2, dmg: 1.2 } }],
        ["n_esqueleto", "n_t_horda", "Horda frágil", "💀", "Tres esqueletos débiles (+1 por nivel) que duran 12 s", { summon: { k: "esqueleto", n: 3, ms: 12000, hp: 0.35, dmg: 0.35, grow: true } }],
        ["n_explota", "n_t_venenoso", "Cadáver venenoso", "🧪", "No explota: deja una zona de veneno que frena 5 s", { t: "field", field: { ms: 5000, slow: true }, mult: 0.5, perRank: 0.12 }],
        ["n_explota", "n_t_detona", "Detonación", "💥", "Explosión mucho más fuerte (espera más)", { mult: 2.6, perRank: 0.6, cd: 16000 }],
      ],
      k: [
        ["n_k_rey", "Rey de la muerte", "👑", "Que peleen ellos", { sum: 0.4, atk: -0.2, mag: -0.2 }],
        ["n_k_solo", "Hechicero solitario", "🌑", "Sin ayuda de nadie", { mag: 0.25, sum: -0.3 }],
      ],
    },
    sangre: {
      m: ["n_m_hemo", "Hemomancia", "🩸", { leech: 0.01, hp: 0.03 }],
      tr: [
        ["n_sifon", "n_t_area", "Sifón en abanico", "🫀", "Roba vida a todo lo de enfrente (30% del daño)", { t: "area", shape: "cone", leech: 0.3 }],
        ["n_sifon", "n_t_lanza", "Lanza de sangre", "🗡️", "Atraviesa a todos y pega más, pero roba menos", { pierce: true, mult: 2, perRank: 0.5, leech: 0.15 }],
      ],
      k: [
        ["n_k_vampiro", "Vampiro", "🧛", "Vives de los demás", { leech: 0.08, hp: -0.15 }],
        ["n_k_pacto", "Pacto de sangre", "📕", "Al borde de la muerte", { low: 0.4, mag: 0.1, def: -3 }],
      ],
    },
    plaga: {
      m: ["n_m_peste", "Pestilencia", "🦠", { dot: 0.06 }],
      tr: [
        ["n_plaga", "n_t_voraz", "Plaga voraz", "🦠", "La zona sale a tu alrededor y es más grande", { shape: "ring2", mult: 0.4 }],
        ["n_plaga", "n_t_miasma", "Miasma", "💚", "Dura 12 s (pega menos)", { field: { ms: 12000, slow: true }, mult: 0.35 }],
        ["n_terror", "n_t_panico", "Pánico", "😨", "No paraliza: los deja lentos 5 s y pega más", { stun: undefined, slow: 5000, mult: 1.2 }],
        ["n_terror", "n_t_ultratumba", "Grito de ultratumba", "💀", "Solo enfrente, pero paraliza 3 s (espera más)", { shape: "cone", stun: 3000, cd: 24000 }],
      ],
      k: [
        ["n_k_apocalipsis", "Apocalipsis", "☣️", "Que todo se pudra", { dot: 0.5, hp: -0.15 }],
        ["n_k_maldicion", "Maldición", "🕯️", "Hechizos sin parar", { cdr: 0.15, mag: 0.1, spd: -0.1 }],
      ],
    },
  },
  // ════════════════════ cazador ════════════════════
  cazador: {
    punteria: {
      m: ["c_m_tirador", "Tirador", "🦅", { atk: 0.03, crit: 0.01 }],
      tr: [
        ["c_perforante", "c_t_pesada", "Flecha pesada", "🪨", "No atraviesa: aturde 1.5 s, empuja y pega más", { pierce: false, stun: 1500, kb: 2, mult: 2.2 }],
        ["c_perforante", "c_t_larga", "Tiro lejano", "🎯", "Llega muchísimo más lejos y pega más (espera más)", { range: 12, mult: 2.4, perRank: 0.55, cd: 9000 }],
        ["c_lluvia", "c_t_fuego", "Lluvia incendiaria", "🔥", "Las flechas dejan fuego 4 s", { t: "field", field: { ms: 4000 }, mult: 0.5, perRank: 0.12, fx: "fire", col: "#ffa84a" }],
        ["c_lluvia", "c_t_andanada", "Andanada", "🏹", "Disparas en abanico enfrente, más seguido", { shape: "cone", cd: 7000, mult: 1.2 }],
      ],
      k: [
        ["c_k_franco", "Francotirador", "🎯", "Cada flecha cuenta", { crd: 0.6, crit: 0.1, hp: -0.15 }],
        ["c_k_rafaga", "Ráfaga", "🏹", "Muchas flechas", { spd: 0.25, atk: -0.1 }],
      ],
    },
    trampas: {
      m: ["c_m_trampero", "Trampero", "🧭", { luck: 0.04, dot: 0.04 }],
      tr: [
        ["c_trampa", "c_t_puas", "Campo de púas", "🌵", "No atrapa: un campo de púas enfrente que frena y lastima 10 s", { shape: "front", field: { ms: 10000, slow: true }, stun: undefined, mult: 0.5 }],
        ["c_trampa", "c_t_red", "Red", "🕸️", "La lanzas: el primero que toca queda atrapado 2.5 s", { t: "proj", range: 6, stun: 2500, mult: 0.8, field: undefined }],
        ["c_explosiva", "c_t_racimo", "Flecha de racimo", "🎆", "Explosión mucho más grande (pega un poco menos)", { boom: 2, mult: 1.3 }],
        ["c_explosiva", "c_t_hielo", "Flecha congelante", "❄️", "La explosión deja lentos 4 s", { slow: 4000, fx: "ice", col: "#bff0ff" }],
      ],
      k: [
        ["c_k_maestro", "Maestro de trampas", "🪤", "Que caminen hacia ti", { dot: 0.4, luck: 0.1, atk: -0.1 }],
        ["c_k_nato", "Explorador nato", "🗺️", "Nadie te atrapa", { dodge: 0.12, luck: 0.15, def: -3 }],
      ],
    },
    bestias: {
      m: ["c_m_alfa", "Alfa", "🐾", { sum: 0.06, hp: 0.02 }],
      tr: [
        ["c_lobo", "c_t_guerra", "Lobo de guerra", "🐺", "Un lobo enorme con mucha vida y daño (dura 30 s)", { summon: { k: "lobo", n: 1, ms: 30000, hp: 1.5, dmg: 1.3 } }],
        ["c_lobo", "c_t_par", "Par de lobos", "🐕", "Dos lobos más chicos", { summon: { k: "lobo", n: 2, ms: 20000, hp: 0.5, dmg: 0.55 } }],
      ],
      k: [
        ["c_k_manada", "Uno con la manada", "🐺", "La manada primero", { sum: 0.4, dodge: 0.05, atk: -0.15 }],
        ["c_k_solitario", "Cazador solitario", "🏹", "Mejor solo", { atk: 0.2, spd: 0.1, sum: -0.4 }],
      ],
    },
  },
  // ════════════════════ elementalista ════════════════════
  elementalista: {
    fuego: {
      m: ["e_m_piro", "Piromancia", "🔥", { mag: 0.02, dot: 0.04 }],
      tr: [
        ["e_bola", "e_t_cometa", "Cometa", "☄️", "No explota: atraviesa y quema a todos en línea", { pierce: true, boom: undefined }],
        ["e_bola", "e_t_gran", "Gran bola de fuego", "🌞", "Explosión enorme (espera más)", { boom: 2, mult: 2.2, perRank: 0.5, cd: 12000 }],
        ["e_muro", "e_t_anillo", "Anillo de fuego", "⭕", "El fuego te rodea", { shape: "ring2" }],
        ["e_muro", "e_t_eterno", "Fuego eterno", "🕯️", "Dura 12 s (quema menos)", { field: { ms: 12000 }, mult: 0.4 }],
      ],
      k: [
        ["e_k_combustion", "Combustión", "🌋", "Todo arde", { dot: 0.5, hp: -0.2 }],
        ["e_k_controlada", "Llama controlada", "🔥", "Fuego directo", { mag: 0.2, cdr: 0.05, dot: -0.2 }],
      ],
    },
    hielo: {
      m: ["e_m_crio", "Criomancia", "❄️", { def: 1, mag: 0.02 }],
      tr: [
        ["e_cono", "e_t_carambano", "Carámbano", "🧊", "Un pico de hielo que atraviesa en línea y frena", { t: "proj", range: 7, pierce: true, slow: 3000 }],
        ["e_cono", "e_t_aliento", "Aliento glacial", "🌬️", "El frío sale a tu alrededor y frena 6 s", { shape: "ring1", slow: 6000 }],
        ["e_congelar", "e_t_prision", "Prisión de hielo", "🧊", "Solo enfrente, pero congela 4 s (casi sin daño)", { shape: "front", stun: 4000, mult: 0.3 }],
        ["e_congelar", "e_t_nova", "Nova de escarcha", "❄️", "No congela: pega mucho y deja lentos", { stun: undefined, slow: 4000, mult: 1.8, perRank: 0.45 }],
      ],
      k: [
        ["e_k_corazon", "Corazón de hielo", "🧊", "Frío y firme", { def: 6, dr: 0.1, spd: -0.1 }],
        ["e_k_absoluto", "Frío absoluto", "❄️", "Rompe el hielo", { crd: 0.3, crit: 0.08, hp: -0.1 }],
      ],
    },
    rayo: {
      m: ["e_m_electro", "Electromancia", "⚡", { cdr: 0.015, mag: 0.02 }],
      tr: [
        ["e_rayo", "e_t_bola", "Bola de rayos", "🔵", "La lanzas: explota donde choca y aturde", { t: "proj", range: 6, boom: 1, stun: 800 }],
        ["e_rayo", "e_t_tormenta", "Tormenta", "⛈️", "Rayos caen a tu alrededor 5 s", { t: "field", shape: "ring2", field: { ms: 5000 }, mult: 0.5, perRank: 0.12, stun: undefined }],
      ],
      k: [
        ["e_k_sobrecarga", "Sobrecarga", "⚡", "Más rápido que el rayo", { cdr: 0.2, spd: 0.1, hp: -0.15 }],
        ["e_k_avatar", "Avatar elemental", "🌀", "Poder puro", { mag: 0.3, cdr: -0.15 }],
      ],
    },
  },
  // ════════════════════ bardo ════════════════════
  bardo: {
    canto: {
      m: ["b_m_virtuoso", "Virtuoso", "🎶", { heal: 0.04, cdr: 0.01 }],
      tr: [
        ["b_himno", "b_t_guerra", "Himno de guerra", "⚔️", "+35% de daño para el grupo (sin velocidad, dura 8 s)", { buff: { atk: 0.35, mag: 0.35 }, ms: 8000 }],
        ["b_himno", "b_t_ligero", "Himno ligero", "💨", "El grupo ataca 20% más rápido y esquiva 15%", { buff: { spd: 0.2, dodge: 0.15 } }],
        ["b_balada", "b_t_cuna", "Canción de cuna", "😴", "No cura: duerme 2 s a los monstruos de alrededor", { t: "area", shape: "ring2", magic: true, mult: 0.3, stun: 2000, heal: undefined, party: undefined }],
        ["b_balada", "b_t_eterna", "Balada eterna", "🎵", "Cura menos de golpe, pero el grupo recupera vida 10 s", { heal: 0.06, buff: { regen: 4 }, ms: 10000 }],
      ],
      k: [
        ["b_k_director", "Director", "🎼", "La banda primero", { heal: 0.3, cdr: 0.1, atk: -0.15, mag: -0.15 }],
        ["b_k_solista", "Solista", "🎤", "El show es tuyo", { atk: 0.25, mag: 0.25, heal: -0.3 }],
      ],
    },
    ruido: {
      m: ["b_m_estruendo", "Estruendo", "🥁", { mag: 0.03, spd: 0.01 }],
      tr: [
        ["b_acorde", "b_t_choque", "Acorde de choque", "💥", "No aturde: lanza lejos a todos y pega más", { stun: undefined, kb: 3, mult: 1.5 }],
        ["b_acorde", "b_t_disonancia", "Disonancia", "🎸", "Deja una zona de ruido que frena y lastima 6 s", { t: "field", field: { ms: 6000, slow: true }, mult: 0.35, stun: undefined }],
        ["b_nota", "b_t_grave", "Nota grave", "🎵", "No atraviesa: explota al chocar", { pierce: false, boom: 1, mult: 1.7 }],
        ["b_nota", "b_t_arpegio", "Arpegio", "🎶", "Casi sin espera, pero pega menos", { cd: 3000, mult: 0.9, perRank: 0.22 }],
      ],
      k: [
        ["b_k_rockero", "Rockero", "🤘", "A todo volumen", { mag: 0.25, spd: 0.1, def: -3 }],
        ["b_k_eco", "Eco infinito", "🔁", "La canción nunca para", { cdr: 0.2, mag: -0.1 }],
      ],
    },
    suerte: {
      m: ["b_m_suerte", "Afortunado", "🍀", { luck: 0.04, crit: 0.01 }],
      tr: [
        ["b_tonada", "b_t_veloz", "Tonada veloz", "💃", "El grupo esquiva 25% en vez de aguantar", { buff: { dodge: 0.25 } }],
        ["b_tonada", "b_t_hierro", "Tonada de hierro", "🛡️", "Solo para ti, pero recibes 45% menos daño", { party: undefined, buff: { dr: 0.45, def: 4 } }],
      ],
      k: [
        ["b_k_tahur", "Tahúr", "🎲", "Todo a la suerte", { luck: 0.3, crd: 0.5, hp: -0.1 }],
        ["b_k_bailarin", "Bailarín", "🩰", "Nadie te pisa", { dodge: 0.15, spd: 0.1, atk: -0.1, mag: -0.1 }],
      ],
    },
  },
  // ════════════════════ monje ════════════════════
  monje: {
    puno: {
      m: ["k_m_piedra", "Puño de piedra", "💪", { atk: 0.03, spd: 0.01 }],
      tr: [
        ["k_rafaga", "k_t_cien", "Cien puños", "👊", "Casi sin espera, pero pega menos", { cd: 4000, mult: 1.4, perRank: 0.35 }],
        ["k_rafaga", "k_t_vampiro", "Puño vampírico", "🩸", "30% del daño que hace te cura", { leech: 0.3 }],
        ["k_patada", "k_t_grulla", "Patada de grulla", "🦩", "En línea hacia enfrente y aturde 1 s (no empuja)", { shape: "line", range: 3, kb: undefined, stun: 1000 }],
        ["k_patada", "k_t_huracan", "Huracán de patadas", "🌪️", "Más grande, empuja menos", { shape: "ring2", kb: 1, mult: 1.3 }],
      ],
      k: [
        ["k_k_hierro", "Puño de hierro", "🥊", "Lento pero demoledor", { atk: 0.25, def: 4, spd: -0.15 }],
        ["k_k_mil", "Mil golpes", "⚡", "Nunca paras", { spd: 0.25, atk: -0.1 }],
      ],
    },
    chi: {
      m: ["k_m_chi", "Chi interior", "☯️", { mag: 0.03, cdr: 0.01 }],
      tr: [
        ["k_onda", "k_t_esfera", "Esfera de chi", "🔵", "No atraviesa: explota al chocar", { pierce: false, boom: 1, mult: 1.8 }],
        ["k_onda", "k_t_cura", "Onda curativa", "💚", "Pega menos, pero 30% del daño te cura", { leech: 0.3, mult: 1.2 }],
        ["k_palma", "k_t_explota", "Palma explosiva", "💥", "La energía sale a tu alrededor (aturde menos)", { shape: "ring1", stun: 1200 }],
        ["k_palma", "k_t_muerte", "Toque de la muerte", "☠️", "No aturde: el golpe envenena 6 s", { stun: undefined, dot: { pct: 0.5, ms: 6000 } }],
      ],
      k: [
        ["k_k_equilibrio", "Equilibrio", "☯️", "Cuerpo y espíritu", { atk: 0.15, mag: 0.15, hp: -0.1 }],
        ["k_k_desborde", "Chi desbordado", "🌊", "Energía sin fin", { cdr: 0.2, mag: 0.1, hp: -0.15 }],
      ],
    },
    mente: {
      m: ["k_m_serenidad", "Serenidad", "🧘", { hp: 0.03, regen: 1 }],
      tr: [
        ["k_meditar", "k_t_combate", "Meditación de combate", "⚔️", "En vez de esquivar, pegas 30% más 5 s", { buff: { atk: 0.3 } }],
        ["k_meditar", "k_t_paz", "Paz interior", "🕊️", "También cura a los de cerca (sin esquivar)", { party: 3, heal: 0.15, buff: undefined }],
      ],
      k: [
        ["k_k_diamante", "Cuerpo de diamante", "💎", "Inamovible", { dr: 0.15, regen: 3, atk: -0.15 }],
        ["k_k_agua", "Fluir como el agua", "🌊", "Devuelve cada golpe", { dodge: 0.15, thorns: 0.2, def: -3 }],
      ],
    },
  },
};
