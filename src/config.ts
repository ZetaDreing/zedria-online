// Configuración pública de Zedria Online (nada de esto es secreto).
//
// workerUrl: el servidor de Cloudflare del juego (server/). Mientras se hace
//   el traspaso, puede seguir siendo el servidor viejo.
// platform: con qué cuenta se entra. Las Rupias y el progreso van por nombre de
//   usuario, así que solo se acepta UNA plataforma (si no, alguien con el mismo
//   nombre en la otra plataforma entraría como otra persona).

export interface GameAuth {
  /** Client id público de la app de Twitch (solo si se entra con Twitch) */
  twitchClientId: string;
  /** Servidor del juego (login de Kick, sesiones firmadas y el mundo) */
  workerUrl: string;
  platform: "twitch" | "kick";
}

export const GAME_NAME = "Zedria Online";

export const AUTH: GameAuth = {
  twitchClientId: import.meta.env.VITE_TWITCH_CLIENT_ID ?? "q7npvce231nsta9pcm0eeql9zh0oui",
  workerUrl: (import.meta.env.VITE_WORKER_URL ?? "https://zedria-online.zetadreing.workers.dev").replace(/\/+$/, ""),
  platform: (import.meta.env.VITE_PLATFORM as "twitch" | "kick" | undefined) ?? "kick",
};
