/**
 * Chat de voz del club en el servidor: solo pasa los mensajes para que las
 * páginas se conecten entre sí (la voz va directo de una a otra). Cada sala con
 * voz es su propio canal (voice-rooms.ts). Al cambiar de piso en la mina, el
 * servidor te pasa al canal del piso nuevo: a los de antes se les avisa que te
 * fuiste y tú recibes la lista de los que están en el nuevo.
 * La moderación (micrófono silenciado o apagado para todos) vale en todo el club.
 */

import type { HConn } from "./hotel-core";
import { VC_MAX } from "./karaoke";
import { voiceChannel } from "./voice-rooms";

export interface VoiceHost {
  send(connId: string, msg: unknown): void;
  toRoom(room: string, msg: unknown, except?: string): void;
  conns(): HConn[];
  setConn(c: HConn): void;
  /** ¿Puede hablar por el micrófono? null = sí; si no, por qué (lo decide la moderación) */
  voiceBlocked(login: string): string | null;
}

export class VoiceDesk {
  constructor(private h: VoiceHost) {}

  handle(c: HConn, t: string, msg: Record<string, unknown>, err: (text: string) => void): void {
    const ch = voiceChannel(c.room);
    if (!ch) {
      if (t === "vc-join") err("Aquí no hay chat de voz");
      return;
    }
    switch (t) {
      case "vc-join": {
        if (c.vc) return;
        const peers = this.voiceIn(ch).filter((x) => x.id !== c.id);
        if (peers.length >= VC_MAX) return err(`El chat de voz de esta sala está lleno (${VC_MAX} personas)`);
        const why = this.h.voiceBlocked(c.login);
        c.vc = { mute: !!msg.mute || !!why };
        this.h.setConn(c);
        if (why) this.h.send(c.id, { t: "vc-lock", why });
        this.h.send(c.id, { t: "vc-peers", me: c.id, list: peers.map((x) => ({ id: x.id, login: x.login, name: x.name, mute: !!x.vc?.mute })) });
        this.toChannel(ch, { t: "vc-new", id: c.id, login: c.login, name: c.name, mute: c.vc.mute }, c.id);
        return;
      }
      case "vc-leave":
        return this.left(c);
      case "vc-mute": {
        if (!c.vc) return;
        const why = this.h.voiceBlocked(c.login);
        if (why && !msg.mute) {
          this.h.send(c.id, { t: "vc-lock", why });
          return err(why);
        }
        c.vc = { mute: !!msg.mute };
        this.h.setConn(c);
        this.toChannel(ch, { t: "vc-mute", id: c.id, mute: c.vc.mute }, c.id);
        return;
      }
      case "vc-check": {
        // Revisión de cada rato: la página dice con quién está conectada. Si el
        // servidor ya no la tiene en el canal (se reconectó el internet, se reinició
        // el servidor…) o falta o sobra alguien, se rearma su voz con los de aquí.
        const ids = Array.isArray(msg.ids) ? [...new Set(msg.ids.map(String))].slice(0, 40).sort() : [];
        if (!c.vc) {
          const why = this.h.voiceBlocked(c.login);
          c.vc = { mute: !!msg.mute || !!why };
          this.h.setConn(c);
          if (why) this.h.send(c.id, { t: "vc-lock", why });
          return this.entered(c);
        }
        const want = this.voiceIn(ch)
          .filter((x) => x.id !== c.id)
          .map((x) => x.id)
          .sort();
        if (want.join(",") !== ids.join(",")) this.entered(c);
        return;
      }
      case "vc-sig": {
        // Ofertas, respuestas y candidatos de WebRTC: se pasan tal cual al otro (de la misma sala)
        if (!c.vc) return;
        const to = this.voiceIn(ch).find((x) => x.id === String(msg.to ?? ""));
        if (!to) return;
        const d = msg.d;
        if (!d || typeof d !== "object" || JSON.stringify(d).length > 11000) return;
        this.h.send(to.id, { t: "vc-sig", from: c.id, d });
        return;
      }
      default:
        return;
    }
  }

  /**
   * Se va del canal (salió de la sala, se desconectó o lo pidió). Llamar ANTES de
   * cambiarle la sala; `next` = a dónde va: si también tiene voz, sigue en el chat
   * de voz y al llegar (entered) entra al canal de allá.
   */
  left(c: HConn, next?: string | null): void {
    if (!c.vc) return;
    const ch = voiceChannel(c.room);
    if (ch) this.toChannel(ch, { t: "vc-gone", id: c.id }, c.id);
    if (next && voiceChannel(next)) return;
    c.vc = undefined;
    this.h.setConn(c);
  }

  /** Llegó a otra sala con voz y ya venía en el chat de voz: entra al canal de aquí */
  entered(c: HConn): void {
    if (!c.vc) return;
    const ch = voiceChannel(c.room);
    if (!ch) {
      c.vc = undefined;
      this.h.setConn(c);
      return;
    }
    const peers = this.voiceIn(ch).filter((x) => x.id !== c.id);
    if (peers.length >= VC_MAX) {
      c.vc = undefined;
      this.h.setConn(c);
      this.h.send(c.id, { t: "vc-out", why: `El chat de voz de aquí está lleno (${VC_MAX} personas)` });
      return;
    }
    this.h.send(c.id, { t: "vc-peers", me: c.id, moved: true, list: peers.map((x) => ({ id: x.id, login: x.login, name: x.name, mute: !!x.vc?.mute })) });
    this.toChannel(ch, { t: "vc-new", id: c.id, login: c.login, name: c.name, mute: c.vc.mute }, c.id);
  }

  /** La moderación cambió: a quien ya no puede hablar se le apaga el micrófono en todo el club */
  enforce(): void {
    for (const c of this.h.conns()) {
      if (c.role !== "player" || !c.vc || !c.room) continue;
      const why = this.h.voiceBlocked(c.login);
      if (why) {
        if (!c.vc.mute) {
          c.vc = { mute: true };
          this.h.setConn(c);
          const ch = voiceChannel(c.room);
          if (ch) this.toChannel(ch, { t: "vc-mute", id: c.id, mute: true }, c.id);
        }
        this.h.send(c.id, { t: "vc-lock", why });
      } else this.h.send(c.id, { t: "vc-unlock" });
    }
  }

  private voiceIn(ch: string): HConn[] {
    return this.h.conns().filter((x) => x.role === "player" && x.vc && voiceChannel(x.room) === ch);
  }

  /** A todos los que están en ese canal de voz */
  private toChannel(ch: string, msg: unknown, except?: string): void {
    for (const x of this.voiceIn(ch)) if (x.id !== except) this.h.send(x.id, msg);
  }
}
