/**
 * Salas con chat de voz: el karaoke y la mina. Cada sala es su propio canal
 * (cada piso de la mina se oye solo a sí mismo). Al pasar de una sala con voz a
 * otra, el servidor te cambia de canal solo, sin que la página tenga que volver
 * a entrar (ver voice-server.ts).
 */
import { KARAOKE_ROOM } from "./karaoke";
import { isMine } from "./mining";

export const voiceChannel = (owner: string | null | undefined): string | null => (!owner ? null : owner === KARAOKE_ROOM || isMine(owner) ? owner : null);
export const isVoiceRoom = (owner: string | null | undefined): boolean => voiceChannel(owner) !== null;
