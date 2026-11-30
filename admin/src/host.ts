// Conexión de la app de admin con el servidor de Zedria (WebSocket de anfitrión).
//
// Al conectarse, el servidor manda lo que tiene guardado (cfg) y la moderación
// (modview). La app solo manda lo que se cambia: nada se pisa sin querer.

import type { ModView, StaffRole } from "@/hotel/moderation";
import type { CatalogOverrides, CustomCatalog } from "@/hotel/catalog";

export type Status = "off" | "connecting" | "online" | "error";

export interface ActivityCfg {
  on: boolean;
  mult: number;
}
export interface ServerCfg {
  platform: string | null;
  currency: string;
  daily: number;
  casino: { on: boolean; min: number; max: number };
  fishing: ActivityCfg;
  farming: ActivityCfg;
  mining: ActivityCfg;
  overrides: CatalogOverrides;
  custom?: CustomCatalog;
  bank: { ready: boolean; start: number };
  players: number;
}

export interface Settings {
  url: string;
  key: string;
  pages: string;
}

const SETTINGS_KEY = "zedria-admin";

export function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<Settings>;
    return { url: s.url ?? "", key: s.key ?? "", pages: s.pages ?? "https://zetadreing.github.io/zedria-online/" };
  } catch {
    return { url: "", key: "", pages: "https://zetadreing.github.io/zedria-online/" };
  }
}

export function saveSettings(s: Settings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

export const cleanUrl = (u: string) => u.trim().replace(/\/+$/, "");

export interface HostState {
  status: Status;
  error: string;
  cfg: ServerCfg | null;
  mod: ModView | null;
  modError: string;
  /** Saldos consultados (login → Rupias) */
  bal: Record<string, number>;
  log: Array<{ at: number; text: string; ok: boolean }>;
}

class HostClient {
  state: HostState = { status: "off", error: "", cfg: null, mod: null, modError: "", bal: {}, log: [] };
  private ws: WebSocket | null = null;
  private subs = new Set<() => void>();
  private retry = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private ping: ReturnType<typeof setInterval> | null = null;
  private wanted = false;

  subscribe(fn: () => void): () => void {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }

  private set(p: Partial<HostState>): void {
    this.state = { ...this.state, ...p };
    for (const f of this.subs) f();
  }

  note(text: string, ok = true): void {
    this.set({ log: [{ at: Date.now(), text, ok }, ...this.state.log].slice(0, 80) });
  }

  connect(): void {
    this.wanted = true;
    this.close();
    const { url, key } = loadSettings();
    if (!url || !key) {
      this.set({ status: "error", error: "Falta la dirección del servidor o la clave (pestaña Conexión)." });
      return;
    }
    this.set({ status: "connecting", error: "" });
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${cleanUrl(url).replace(/^http/, "ws")}/hotel?role=host&key=${encodeURIComponent(key)}`);
    } catch (e) {
      this.set({ status: "error", error: String(e) });
      return this.later();
    }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.set({ status: "online", error: "" });
      this.note("Conectado al servidor");
      if (this.ping) clearInterval(this.ping);
      this.ping = setInterval(() => this.send({ t: "ping" }), 30_000);
    };
    ws.onmessage = (ev) => {
      let m: Record<string, unknown>;
      try {
        m = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (m.t === "cfg") this.set({ cfg: m as unknown as ServerCfg });
      else if (m.t === "modview") this.set({ mod: m as unknown as ModView });
      else if (m.t === "mod-error") this.set({ modError: String(m.text ?? "") });
      else if (m.t === "bank-bal" || m.t === "bank-ack") {
        if (m.error) this.note(String(m.error), false);
        this.set({ bal: { ...this.state.bal, ...((m.bal as Record<string, number>) ?? {}) } });
      } else if (m.t === "error") this.set({ error: String(m.text ?? "") });
    };
    ws.onerror = () => {
      if (!this.state.error) this.set({ error: "No se pudo conectar: revisa la dirección del servidor y la clave." });
    };
    ws.onclose = (ev) => {
      if (this.ping) clearInterval(this.ping);
      this.ping = null;
      this.ws = null;
      if (!this.wanted) return;
      this.set({ status: "error", error: ev.code === 1006 && !this.state.cfg ? "El servidor no aceptó la conexión (¿clave incorrecta o servidor sin publicar?)" : this.state.error });
      this.later();
    };
  }

  private later(): void {
    if (!this.wanted) return;
    const ms = Math.min(60_000, 2000 * 2 ** Math.min(this.retry++, 5));
    this.retryTimer = setTimeout(() => this.connect(), ms);
  }

  close(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.ping) clearInterval(this.ping);
    this.retryTimer = null;
    this.ping = null;
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onclose = null;
      try {
        ws.close();
      } catch {
        /* ya cerrado */
      }
    }
  }

  disconnect(): void {
    this.wanted = false;
    this.close();
    this.set({ status: "off" });
  }

  send(msg: Record<string, unknown>): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  // ── acciones ──

  /** Cambia ajustes del juego (solo lo que viene en `patch`) */
  hello(patch: Record<string, unknown>): void {
    if (this.send({ t: "hello", ...patch })) this.note("Ajustes guardados en el servidor");
  }

  mod(act: string, extra: Record<string, unknown> = {}): void {
    this.set({ modError: "" });
    this.send({ t: "mod", act, ...extra });
  }

  setStaff(staff: Record<string, StaffRole>): void {
    if (this.send({ t: "staff-set", staff })) this.note(`Equipo: ${Object.keys(staff).length} persona(s)`);
  }

  balance(login: string): void {
    this.send({ t: "bank-get", login });
  }

  bank(op: { k: "d"; u: string; n: number } | { k: "s"; u: string; v: number } | { k: "start"; v: number }): void {
    const id = `adm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    if (this.send({ t: "bank-ops", ops: [{ id, ...op }] })) this.note(op.k === "d" ? `${op.n >= 0 ? "+" : ""}${op.n} a @${op.u}` : op.k === "s" ? `Saldo de @${op.u} = ${op.v}` : `Saldo inicial = ${op.v}`);
  }
}

export const host = new HostClient();
