// Títulos: se ganan con logros (jefes, profundidad, pesca, granja, rachas…) y
// uno de ellos se luce debajo del nombre del avatar.

import type { FarmProfile } from "./farming";
import { levelOf as farmLevel } from "./farming";
import type { FishProfile } from "./fishing";
import type { MineProfile } from "./mining";

export interface TitleDef {
  id: string;
  name: string;
  /** Cómo se gana */
  how: string;
}

/** Lo que hace falta saber del jugador para darle sus títulos */
export interface TitleSource {
  mine?: MineProfile;
  fish?: FishProfile;
  farm?: FarmProfile;
  /** Racha más larga de misiones diarias */
  streakBest?: number;
  /** Títulos especiales que ya ganó (temporadas, gremio, eventos) */
  extra?: string[];
}

interface Rule extends TitleDef {
  ok: (s: TitleSource) => boolean;
}
const bk = (s: TitleSource, id: string) => (s.mine?.bk?.[id] ?? 0) > 0;
const kills = (s: TitleSource) => Object.values(s.mine?.kills ?? {}).reduce((a, b) => a + (b ?? 0), 0);

const RULES: Rule[] = [
  { id: "novato", name: "Aventurero", how: "Empieza tu aventura", ok: () => true },
  { id: "minero", name: "Minero", how: "Llega al piso 10 de la mina", ok: (s) => (s.mine?.deepest ?? 0) >= 10 },
  { id: "explorador", name: "Explorador de las profundidades", how: "Llega al piso 40", ok: (s) => (s.mine?.deepest ?? 0) >= 40 },
  { id: "abismal", name: "Señor del abismo", how: "Llega al piso 100", ok: (s) => (s.mine?.deepest ?? 0) >= 100 },
  { id: "buscatesoros", name: "Buscatesoros", how: "Desentierra 5 tesoros con mapas", ok: (s) => (s.mine?.tdug ?? 0) >= 5 },
  { id: "cazador", name: "Cazador", how: "Derrota 500 monstruos", ok: (s) => kills(s) >= 500 },
  { id: "exterminador", name: "Exterminador", how: "Derrota 5,000 monstruos", ok: (s) => kills(s) >= 5000 },
  { id: "matagolems", name: "Rompególems", how: "Vence al Gólem de Piedra", ok: (s) => bk(s, "boss_golem") },
  { id: "escarcha", name: "Rompehielos", how: "Vence al Coloso de Hielo", ok: (s) => bk(s, "boss_coloso") },
  { id: "volcan", name: "Domavolcanes", how: "Vence al Titán de Magma", ok: (s) => bk(s, "boss_titan") },
  { id: "dragon", name: "Matadragones", how: "Vence al Dragón de Cristal", ok: (s) => bk(s, "boss_dragon") },
  { id: "ojo", name: "El que no parpadea", how: "Vence al Ojo del Abismo", ok: (s) => bk(s, "boss_ojo") },
  { id: "caballero", name: "Heredero caído", how: "Vence al Rey Penitente", ok: (s) => bk(s, "boss_caballero") },
  { id: "jefes", name: "Leyenda de la mina", how: "Vence a 6 jefes distintos", ok: (s) => Object.keys(s.mine?.bk ?? {}).length >= 6 },
  { id: "pescador", name: "Pescador", how: "Pesca 100 peces", ok: (s) => (s.fish?.caught ?? 0) >= 100 },
  { id: "lobo_mar", name: "Lobo de mar", how: "Pesca 1,000 peces", ok: (s) => (s.fish?.caught ?? 0) >= 1000 },
  { id: "coleccion_peces", name: "Ictiólogo", how: "Registra 30 especies de peces", ok: (s) => Object.keys(s.fish?.dex ?? {}).length >= 30 },
  { id: "granjero", name: "Granjero", how: "Llega a nivel 5 de granja", ok: (s) => !!s.farm && farmLevel(s.farm.xp ?? 0) >= 5 },
  { id: "terrateniente", name: "Terrateniente", how: "Llega a nivel 10 de granja", ok: (s) => !!s.farm && farmLevel(s.farm.xp ?? 0) >= 10 },
  { id: "constante", name: "Constante", how: "Racha de 7 días de misiones", ok: (s) => (s.streakBest ?? 0) >= 7 },
  { id: "inquebrantable", name: "Inquebrantable", how: "Racha de 30 días de misiones", ok: (s) => (s.streakBest ?? 0) >= 30 },
  { id: "legendario", name: "Portador de leyendas", how: "Consigue una pieza legendaria", ok: (s) => Object.values(s.mine?.q ?? {}).some((q) => q >= 4) },
];

/** Títulos especiales (no se calculan: se dan) */
export const SPECIAL_TITLES: Record<string, TitleDef> = {
  fundador: { id: "fundador", name: "Fundador de gremio", how: "Funda un gremio" },
  campeon: { id: "campeon", name: "Campeón de temporada", how: "Queda primero en una temporada" },
  podio: { id: "podio", name: "Héroe de temporada", how: "Queda entre los 3 primeros de una temporada" },
  mundial: { id: "mundial", name: "Azote de titanes", how: "Ayuda a vencer a un jefe de mundo" },
  festivo: { id: "festivo", name: "Alma de la fiesta", how: "Participa en un evento de temporada" },
  padrino: { id: "padrino", name: "Padrino", how: "Invita a 3 amigos que se queden" },
  trotamundos: { id: "trotamundos", name: "Trotamundos", how: "Descubre 15 lugares del mundo" },
  cartografo: { id: "cartografo", name: "Cartógrafo del reino", how: "Descubre todos los lugares del mundo" },
};

export const ALL_TITLES: TitleDef[] = [...RULES.map(({ id, name, how }) => ({ id, name, how })), ...Object.values(SPECIAL_TITLES)];
export const TITLE_BY_ID: Record<string, TitleDef> = Object.fromEntries(ALL_TITLES.map((t) => [t.id, t]));

/** Los ids de los títulos que ya tiene */
export function titlesOf(s: TitleSource): string[] {
  const out = RULES.filter((r) => {
    try {
      return r.ok(s);
    } catch {
      return false;
    }
  }).map((r) => r.id);
  for (const x of s.extra ?? []) if (SPECIAL_TITLES[x] && !out.includes(x)) out.push(x);
  return out;
}
