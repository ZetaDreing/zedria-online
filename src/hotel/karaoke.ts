/**
 * Karaoke: zona común con una pantalla gigante (videos de YouTube que todos ven
 * al mismo tiempo), cola de canciones y chat de voz.
 * Lo usan la página y el servidor.
 */

export const KARAOKE_ROOM = "@karaoke";

/** Una canción en la cola (o sonando) */
export interface KaraokeSong {
  /** Id del video de YouTube (11 letras) */
  vid: string;
  /** Título (lo manda quien lo ve cargar; al principio puede venir vacío) */
  title: string;
  login: string;
  name: string;
  /** Cuándo se pidió */
  at: number;
}

export interface KaraokeNow extends KaraokeSong {
  /** Cuándo empezó (hora del servidor): todos lo ponen en el mismo segundo */
  startedAt: number;
  /** Duración en segundos (la avisa la página cuando el video carga) */
  dur?: number;
  /** Golpes por minuto que alguien marcó (para las luces) y en qué ms cae el primero */
  bpm?: number;
  bph?: number;
  /** Quién votó para saltarla */
  skip: string[];
}

export interface KaraokeState {
  now: KaraokeNow | null;
  queue: KaraokeSong[];
  /** Las últimas que sonaron (para volver a pedirlas fácil) */
  recent: Array<{ vid: string; title: string }>;
}

export const emptyKaraoke = (): KaraokeState => ({ now: null, queue: [], recent: [] });

/** Cuántas canciones caben en la cola y cuántas puede tener cada quien */
export const KY_QUEUE_MAX = 30;
export const KY_PER_USER = 2;
/** Un video muy largo no deja cantar a los demás */
export const KY_MAX_SECS = 15 * 60;
/** Cuántas personas pueden estar en el chat de voz (cada quien se conecta con todos) */
export const VC_MAX = 12;

/**
 * Hueco de la pantalla gigante (kr_screen, 6 × 1, sin girar) donde la página pone
 * el video: de a0 a a1 casillas a lo largo, en la cara y, de z0 a z1 pixeles de
 * alto. Igual que en tools/karaoke-px.py.
 */
export const KR_SCREEN = { a0: 0.35, a1: 5.65, y: 0.62, z0: 72, z1: 168 };

const ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** Saca el id del video de un enlace de YouTube (o del id solito) */
export function youtubeId(text: string): string | null {
  const s = text.trim();
  if (ID_RE.test(s)) return s;
  let u: URL;
  try {
    u = new URL(s.startsWith("http") ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(embed|shorts|live|v)\/([^/?#]+)/);
      if (m) id = m[2];
    }
  }
  return id && ID_RE.test(id) ? id : null;
}

export const isVideoId = (s: unknown): s is string => typeof s === "string" && ID_RE.test(s);

/** Cuántos votos hacen falta para saltar (la mitad de los que están, mínimo 1) */
export const skipNeeded = (present: number): number => Math.max(1, Math.ceil(present / 2));
