/**
 * Moderación del club: roles del equipo, sanciones y reglas para todos.
 * Lo usan el servidor, la página (botones del equipo) y la app (configuración).
 *
 * Quién puede qué:
 *  - La app del streamer: todo, y es la única que reparte los roles.
 *  - Administrador: todo lo del moderador + banear/desbanear, apagar los
 *    micrófonos de todos, modo lento y avisos para todo el club.
 *  - Moderador: silenciar el chat o el micrófono, poner enfriamiento, sacar de
 *    una sala y saltar canciones del karaoke.
 * Nadie del equipo puede sancionar a alguien de su mismo rol o más alto.
 */

export type StaffRole = "admin" | "mod";

export const ROLE_NAME: Record<StaffRole, string> = { admin: "Administrador", mod: "Moderador" };
const RANK: Record<StaffRole, number> = { mod: 1, admin: 2 };
/** Rango de alguien (0 = nadie del equipo; 3 = la app del streamer) */
export const rankOf = (r: StaffRole | null | undefined): number => (r ? RANK[r] : 0);

export type ModAct =
  | "mute" // silenciar el chat
  | "unmute"
  | "vmute" // silenciar el micrófono
  | "vunmute"
  | "cool" // enfriamiento: solo puede escribir cada N segundos
  | "uncool"
  | "kick" // sacar de la sala (lo manda a su cuarto)
  | "ban"
  | "unban"
  | "voiceoff" // micrófonos de todos (on = apagados)
  | "slow" // modo lento del chat para todos (sec = 0 lo quita)
  | "announce" // aviso para todo el club
  | "skipsong"; // saltar la canción del karaoke

/** Qué rango hace falta para cada cosa */
export const ACT_RANK: Record<ModAct, number> = {
  mute: 1,
  unmute: 1,
  vmute: 1,
  vunmute: 1,
  cool: 1,
  uncool: 1,
  kick: 1,
  skipsong: 1,
  ban: 2,
  unban: 2,
  voiceoff: 2,
  slow: 2,
  announce: 2,
};
/** Acciones sobre una persona (las demás son para todo el club) */
export const ACT_TARGET: Partial<Record<ModAct, true>> = { mute: true, unmute: true, vmute: true, vunmute: true, cool: true, uncool: true, kick: true, ban: true, unban: true };

export interface Ban {
  /** Hasta cuándo (0 = para siempre) */
  until: number;
  by: string;
  reason?: string;
  name?: string;
}

export interface ModLogRow {
  at: number;
  by: string;
  act: ModAct;
  login?: string;
  text: string;
}

/** Lo que guarda el servidor */
export interface ModState {
  /** login → rol (lo pone la app) */
  staff: Record<string, StaffRole>;
  /** Micrófono silenciado: login → hasta cuándo */
  vmutes: Record<string, number>;
  /** Enfriamiento del chat: login → cada cuántos segundos y hasta cuándo */
  cools: Record<string, { sec: number; until: number }>;
  bans: Record<string, Ban>;
  /** Micrófonos de todos apagados (menos el equipo) */
  voiceOff: boolean;
  /** Modo lento del chat (segundos entre mensajes, 0 = normal; el equipo no) */
  slowSec: number;
  log: ModLogRow[];
}

export const emptyMod = (): ModState => ({ staff: {}, vmutes: {}, cools: {}, bans: {}, voiceOff: false, slowSec: 0, log: [] });

/** Reglas que ve todo mundo */
export interface ClubRules {
  voiceOff: boolean;
  slowSec: number;
}

/** Lo que ve el equipo (y la app) */
export interface ModView extends ClubRules {
  staff: Array<{ login: string; name: string; role: StaffRole }>;
  mutes: Array<{ login: string; name: string; until: number }>;
  vmutes: Array<{ login: string; name: string; until: number }>;
  cools: Array<{ login: string; name: string; sec: number; until: number }>;
  bans: Array<{ login: string; name: string; until: number; by: string; reason?: string }>;
  log: ModLogRow[];
}

export const MOD_LOG_MAX = 80;
/** Opciones rápidas de tiempo (minutos; 0 = para siempre, solo para banear) */
export const MOD_TIMES = [5, 10, 30, 60, 60 * 24];
export const fmtMins = (m: number): string => (m <= 0 ? "para siempre" : m >= 60 * 24 ? `${Math.round(m / (60 * 24))} día${m >= 2 * 60 * 24 ? "s" : ""}` : m >= 60 ? `${Math.round(m / 60)} h` : `${m} min`);
