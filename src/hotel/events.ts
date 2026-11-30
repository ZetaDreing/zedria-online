// Eventos de temporada: según la fecha (hora de la Ciudad de México) el club
// tiene un festival con bonos. Los fines de semana, si no hay otro, hay
// «fin de semana de experiencia».

export interface ClubEvent {
  id: string;
  name: string;
  desc: string;
  /** Multiplicador de experiencia de combate y minería */
  xp: number;
  /** Multiplicador de Rupias de jefes y cofres */
  coins: number;
  /** ¿Es un festival (da el título «Alma de la fiesta» al participar)? */
  festival: boolean;
  /** Cuándo termina (ms) */
  ends: number;
}

/** Festivales: mes y día de inicio y de fin (el fin incluye todo ese día) */
const FESTIVALS: Array<{ id: string; name: string; desc: string; from: [number, number]; to: [number, number]; xp: number; coins: number }> = [
  { id: "reyes", name: "Rosca de Reyes", desc: "+25% de experiencia y +50% de Rupias en jefes y cofres", from: [1, 1], to: [1, 6], xp: 1.25, coins: 1.5 },
  { id: "primavera", name: "Festival de la primavera", desc: "+50% de experiencia", from: [3, 20], to: [3, 26], xp: 1.5, coins: 1 },
  { id: "verano", name: "Festival de verano", desc: "+25% de experiencia y +25% de Rupias en jefes y cofres", from: [7, 15], to: [7, 28], xp: 1.25, coins: 1.25 },
  { id: "patrias", name: "Fiestas patrias", desc: "+50% de Rupias en jefes y cofres", from: [9, 13], to: [9, 16], xp: 1, coins: 1.5 },
  { id: "muertos", name: "Día de Muertos", desc: "+50% de experiencia: los espíritus andan sueltos en la mina", from: [10, 28], to: [11, 3], xp: 1.5, coins: 1.25 },
  { id: "navidad", name: "Posadas y Navidad", desc: "+50% de experiencia y +50% de Rupias en jefes y cofres", from: [12, 12], to: [12, 31], xp: 1.5, coins: 1.5 },
];

const MX = 6 * 3600_000;

export function currentEvent(now: number): ClubEvent | null {
  const d = new Date(now - MX);
  const y = d.getUTCFullYear();
  const md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  for (const f of FESTIVALS) {
    const a = f.from[0] * 100 + f.from[1];
    const b = f.to[0] * 100 + f.to[1];
    if (md >= a && md <= b) {
      const ends = Date.UTC(y, f.to[0] - 1, f.to[1] + 1) + MX;
      return { id: f.id, name: f.name, desc: f.desc, xp: f.xp, coins: f.coins, festival: true, ends };
    }
  }
  const wd = d.getUTCDay();
  if (wd === 6 || wd === 0) {
    const ends = Date.UTC(y, d.getUTCMonth(), d.getUTCDate() + (wd === 6 ? 2 : 1)) + MX;
    return { id: "finde", name: "Fin de semana de experiencia", desc: "+25% de experiencia en la mina", xp: 1.25, coins: 1, festival: false, ends };
  }
  return null;
}
