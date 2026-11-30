// Gaspar, el mercader errante: aparece en la mina cada 10 pisos (7, 17, 27…)
// con mercancía que cambia cada «día» de la mina. Vende comida para aguantar
// lo hondo, geodas, y algo de equipo que todavía no se consigue a esa altura
// (más caro: es mercado negro).
import { ARMORS, canWear, canWield, type ArmorDef, type ClassId } from "./classes";
import { GEAR, GUILD_FOOD, ITEM_BY_ID, WEAPONS, tierOf, type GearDef, type WeaponDef } from "./mining";

export const MERCHANT = {
  name: "Gaspar",
  title: "el mercader errante",
  hello: [
    "¡Psst! Por aquí, viajero. Lo que no encuentres en el gremio, Gaspar lo tiene.",
    "Hasta aquí abajo cargué esta mochila… ¿no me vas a comprar nada?",
    "Precios justos para gente valiente. Bueno… casi justos.",
    "¿Vienes de pelear? Se nota. Tengo pociones frescas.",
    "Esta espada la encontré más abajo. No preguntes cómo.",
  ],
};

export { isMerchantFloor } from "./mining";

export type MerchKind = "food" | "weapon" | "armor" | "gear" | "geode";
export interface MerchOffer {
  slot: number;
  kind: MerchKind;
  id: string;
  /** Cuántos da (comida, geodas) */
  n: number;
  price: number;
  /** Todavía no se puede comprar en el gremio a esta altura */
  early?: boolean;
}

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    s ^= s >>> 13;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

/** Lo que trae Gaspar en el piso n ese día (lo de clase, según la clase de quien ve) */
export function merchantStock(n: number, day: number, cls: ClassId | null | undefined): MerchOffer[] {
  const r = rng(n * 7919 + day * 104729 + 17);
  const out: MerchOffer[] = [];
  let slot = 0;
  // Comida: la poción siempre (lo más valioso tan abajo) y otra al azar
  out.push({ slot: slot++, kind: "food", id: "pocion", n: 1, price: Math.round((GUILD_FOOD.find((f) => f.id === "pocion")?.price ?? 900) * 1.2) });
  const other = GUILD_FOOD.filter((f) => f.id !== "pocion" && f.id !== "pan");
  const f2 = other[Math.floor(r() * other.length)] ?? GUILD_FOOD[0];
  out.push({ slot: slot++, kind: "food", id: f2.id, n: 2, price: Math.round(f2.price * 2 * 1.15) });
  // Geodas del bioma (y a veces una omnigeoda)
  const t = tierOf(n);
  if (n >= 30 && r() < 0.25) out.push({ slot: slot++, kind: "geode", id: "omnigeoda", n: 1, price: 3200 });
  else {
    const gid = t === "tierra" ? "geoda" : t === "hielo" ? "geoda_helada" : "geoda_magma";
    out.push({ slot: slot++, kind: "geode", id: gid, n: 3, price: Math.round((ITEM_BY_ID[gid]?.price ?? 50) * 3 * 3.2) });
  }
  // Equipo: de lo que se desbloquea más abajo (mercado negro: +45%)
  const pick = <T extends { unlock: number; price: number }>(list: T[]): { it: T; early: boolean } | null => {
    const ahead = list.filter((x) => x.price > 0 && x.unlock > n && x.unlock <= n + 25);
    const near = list.filter((x) => x.price > 0 && x.unlock <= n).sort((a, b) => b.unlock - a.unlock).slice(0, 3);
    const pool = ahead.length ? ahead : near;
    if (!pool.length) return null;
    const it = pool[Math.floor(r() * pool.length)];
    return { it, early: it.unlock > n };
  };
  const w = pick<WeaponDef>(WEAPONS.filter((x) => canWield(cls, x.type)));
  if (w) out.push({ slot: slot++, kind: "weapon", id: w.it.id, n: 1, price: Math.round(w.it.price * (w.early ? 1.45 : 1.1)), early: w.early });
  const a = pick<ArmorDef>(cls ? ARMORS.filter((x) => canWear(cls, x)) : []);
  if (a) out.push({ slot: slot++, kind: "armor", id: a.it.id, n: 1, price: Math.round(a.it.price * (a.early ? 1.45 : 1.1)), early: a.early });
  const g = pick<GearDef>(GEAR);
  if (g) out.push({ slot: slot++, kind: "gear", id: g.it.id, n: 1, price: Math.round(g.it.price * (g.early ? 1.45 : 1.1)), early: g.early });
  return out;
}
