/**
 * Maquinitas de arcade del club: la lista de juegos (la usan la página y el
 * servidor) y las reglas de los récords.
 *
 * Para agregar otro juego:
 *  1. Agrégalo aquí (id, nombre, mueble y el tope de puntos por segundo).
 *  2. Haz su juego en src/album/hotel/arcade/<id>.ts (createGame(canvas, hooks)).
 *  3. Regístralo en src/album/hotel/arcade/games.ts.
 *  4. Dibuja su mueble en tools/furni-px.py y ponlo en el catálogo con `arcade: "<id>"`.
 */

export interface ArcadeInfo {
  id: string;
  name: string;
  /** Una línea para la pantalla de inicio */
  blurb: string;
  /** Mueble de la tienda que abre el juego */
  furni: string;
  /** Puntos máximos posibles por segundo jugado (para rechazar trampas) */
  maxPerSec: number;
  /** Colores de la ventana del juego */
  theme: { bg: string; accent: string; ink: string };
}

export const ARCADE_GAMES: ArcadeInfo[] = [
  {
    id: "gatoman",
    name: "Gatomán",
    blurb: "Cómete todas las hamburguesas y escapa de los ratones. ¡El pescado dorado los asusta!",
    furni: "arcade_gatoman",
    maxPerSec: 450,
    theme: { bg: "#1a0e2c", accent: "#f08a3c", ink: "#fbe3b8" },
  },
  {
    id: "bloquis",
    name: "Bloquis",
    blurb: "Acomoda las piezas que caen y llena filas completas para borrarlas. ¡Cuatro de golpe valen más!",
    furni: "arcade_bloquis",
    maxPerSec: 2500,
    theme: { bg: "#0e0c1a", accent: "#4a7ae0", ink: "#e8e4ff" },
  },
];

export const ARCADE_BY_ID: Record<string, ArcadeInfo> = Object.fromEntries(ARCADE_GAMES.map((g) => [g.id, g]));

/** Un récord de la tabla general */
export interface ArcadeScore {
  login: string;
  name: string;
  score: number;
  at: number;
}

/** Cuántos lugares guarda la tabla de cada juego */
export const ARCADE_TOP = 20;

/** Mete un puntaje en la tabla (uno por jugador: su mejor). Devuelve la tabla y su lugar (0 = no entró) */
export function addScore(list: ArcadeScore[], s: ArcadeScore): { list: ArcadeScore[]; rank: number } {
  const prev = list.find((x) => x.login === s.login);
  if (prev && prev.score >= s.score) return { list, rank: 0 };
  const next = list.filter((x) => x.login !== s.login);
  next.push(s);
  next.sort((a, b) => b.score - a.score || a.at - b.at);
  const cut = next.slice(0, ARCADE_TOP);
  const rank = cut.findIndex((x) => x.login === s.login) + 1;
  return { list: cut, rank };
}
