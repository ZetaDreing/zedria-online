/**
 * El karaoke en el servidor: la cola de canciones (videos de YouTube que todos
 * ven al mismo tiempo) y el chat de voz (aquí solo se pasan los mensajes para
 * que las páginas se conecten entre sí; la voz va directo de una a otra).
 */

import type { HConn } from "./hotel-core";
import {
  KARAOKE_ROOM,
  KY_MAX_SECS,
  KY_PER_USER,
  KY_QUEUE_MAX,
  emptyKaraoke,
  isVideoId,
  skipNeeded,
  youtubeId,
  type KaraokeState,
} from "./karaoke";

export interface KaraokeHost {
  now(): number;
  send(connId: string, msg: unknown): void;
  toRoom(room: string, msg: unknown, except?: string): void;
  conns(): HConn[];
  setConn(c: HConn): void;
  /** El estado guardado (se crea si no hay) */
  state(): KaraokeState;
  save(): void;
  /** Cuántas personas hay en el karaoke */
  present(): number;
}

/** Cuánto se espera antes de arrancar una canción (para que a todos les cargue) */
const LEAD_MS = 1500;
const RECENT_MAX = 12;

export class KaraokeDesk {
  private lastBpm = new Map<string, number>();
  private lastAdd = new Map<string, number>();

  constructor(private h: KaraokeHost) {}

  private view() {
    return { t: "ky", st: this.h.state(), sv: this.h.now() };
  }

  private broadcast(): void {
    this.h.toRoom(KARAOKE_ROOM, this.view());
  }

  /** ¿Ya se acabó la que suena? Pasa a la siguiente (aunque no haya nadie viendo) */
  private check(): boolean {
    const st = this.h.state();
    let changed = false;
    for (let guard = 0; guard < 40 && st.now; guard++) {
      const n = st.now;
      const len = Math.min(n.dur ?? KY_MAX_SECS, KY_MAX_SECS) * 1000;
      const end = n.startedAt + len + 4000;
      if (this.h.now() < end) break;
      this.advance(end);
      changed = true;
    }
    return changed;
  }

  /** Pasa a la siguiente canción de la cola */
  private advance(at = this.h.now()): void {
    const st = this.h.state();
    if (st.now) {
      st.recent = [{ vid: st.now.vid, title: st.now.title }, ...st.recent.filter((r) => r.vid !== st.now!.vid)].slice(0, RECENT_MAX);
    }
    const next = st.queue.shift();
    st.now = next ? { ...next, startedAt: Math.max(at, this.h.now()) + LEAD_MS, skip: [] } : null;
    this.h.save();
  }

  /** Alguien entró al karaoke */
  entered(c: HConn): void {
    if (this.check()) this.broadcast();
    else this.h.send(c.id, this.view());
  }

  /** Alguien se fue del karaoke (o se desconectó) */
  left(c: HConn): void {
    const st = this.h.state();
    if (st.now?.skip.includes(c.login)) {
      st.now.skip = st.now.skip.filter((l) => l !== c.login);
      this.h.save();
    }
  }

  handle(c: HConn, t: string, msg: Record<string, unknown>, err: (text: string) => void): void {
    if (c.room !== KARAOKE_ROOM) return;
    const st = this.h.state();
    const now = this.h.now();
    switch (t) {
      case "ky-state":
        this.check();
        this.h.send(c.id, this.view());
        return;
      case "ky-add": {
        const vid = youtubeId(String(msg.q ?? "").slice(0, 300));
        if (!vid) return err("Pega el enlace de un video de YouTube (o su código)");
        if (now - (this.lastAdd.get(c.login) ?? 0) < 3000) return err("Espera tantito antes de pedir otra");
        this.check();
        if (st.queue.length >= KY_QUEUE_MAX) return err(`La cola está llena (${KY_QUEUE_MAX} canciones)`);
        const mine = st.queue.filter((s) => s.login === c.login).length;
        if (mine >= KY_PER_USER) return err(`Ya tienes ${KY_PER_USER} canciones en la cola: espera a que suene una`);
        if (st.queue.some((s) => s.vid === vid) || st.now?.vid === vid) return err("Esa canción ya está en la cola");
        this.lastAdd.set(c.login, now);
        const known = st.recent.find((r) => r.vid === vid)?.title ?? "";
        const title = known || String(msg.title ?? "").trim().slice(0, 90);
        st.queue.push({ vid, title, login: c.login, name: c.name || c.login, at: now });
        if (!st.now) this.advance();
        this.h.save();
        this.broadcast();
        this.h.send(c.id, { t: "toast", ok: true, text: st.now?.vid === vid ? "🎤 ¡Ya está sonando tu canción!" : `🎤 Agregada a la cola (lugar ${st.queue.length})` });
        return;
      }
      case "ky-remove": {
        const vid = String(msg.vid ?? "");
        const k = st.queue.findIndex((s) => s.vid === vid && s.login === c.login);
        if (k < 0) return;
        st.queue.splice(k, 1);
        this.h.save();
        this.broadcast();
        return;
      }
      case "ky-skip": {
        this.check();
        const n = st.now;
        if (!n) return;
        if (n.login === c.login) {
          this.advance();
          this.broadcast();
          this.h.toRoom(KARAOKE_ROOM, { t: "toast", ok: true, text: `⏭️ ${c.name || c.login} saltó su canción` });
          return;
        }
        if (!n.skip.includes(c.login)) n.skip.push(c.login);
        const need = skipNeeded(this.h.present());
        if (n.skip.length >= need) {
          this.advance();
          this.h.toRoom(KARAOKE_ROOM, { t: "toast", ok: true, text: "⏭️ La sala votó para saltar la canción" });
        }
        this.h.save();
        this.broadcast();
        return;
      }
      case "ky-info": {
        // Quien ve cargar el video avisa su título y cuánto dura
        const vid = String(msg.vid ?? "");
        if (!isVideoId(vid)) return;
        const title = String(msg.title ?? "").trim().slice(0, 90);
        const dur = Math.round(Number(msg.dur) || 0);
        let changed = false;
        if (st.now?.vid === vid) {
          if (title && !st.now.title) (st.now.title = title), (changed = true);
          if (dur > 0 && !st.now.dur) (st.now.dur = Math.min(dur, KY_MAX_SECS + 60)), (changed = true);
        }
        for (const s of st.queue) if (s.vid === vid && title && !s.title) (s.title = title), (changed = true);
        if (changed) {
          this.h.save();
          this.broadcast();
        }
        return;
      }
      case "ky-ended": {
        // Se le acabó el video a alguien: si de verdad ya pasó el tiempo, la siguiente
        const n = st.now;
        if (!n || n.vid !== String(msg.vid ?? "")) return;
        const played = (now - n.startedAt) / 1000;
        if (played < (n.dur ? n.dur - 6 : 25)) return;
        this.advance();
        this.broadcast();
        return;
      }
      case "ky-bpm": {
        // Alguien marcó el ritmo con el botón: las luces de todos siguen ese ritmo
        if (!st.now) return;
        if (now - (this.lastBpm.get(c.id) ?? 0) < 800) return;
        this.lastBpm.set(c.id, now);
        const bpm = Math.round(Number(msg.bpm) || 0);
        if (bpm < 50 || bpm > 220) return;
        const period = 60000 / bpm;
        const phase = ((Math.round(Number(msg.phase) || 0) % period) + period) % period;
        st.now.bpm = bpm;
        st.now.bph = Math.round(phase);
        this.h.save();
        this.h.toRoom(KARAOKE_ROOM, { t: "ky-bpm", bpm, bph: st.now.bph, by: c.name || c.login });
        return;
      }
      default:
        return;
    }
  }

  /** El equipo salta la canción */
  forceSkip(by: string): boolean {
    const st = this.h.state();
    if (!st.now) return false;
    this.advance();
    this.broadcast();
    this.h.toRoom(KARAOKE_ROOM, { t: "toast", ok: true, text: `⏭️ ${by} saltó la canción` });
    return true;
  }
}

export { emptyKaraoke };
