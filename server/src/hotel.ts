// Durable Object del mundo de Zedria Online: una sola instancia ("main") para todos los cuartos.
// Usa la API de hibernación de WebSockets (si nadie hace nada, duerme y no
// gasta). La lógica está en src/hotel/hotel-core.ts.

import { DurableObject } from "cloudflare:workers";
import { HotelCore, type HConn, type HotelMeta } from "../../src/hotel/hotel-core";
import { BANK_KEY, bankKey, type BankMeta } from "../../src/hotel/bank";
import type { Env } from "./index";

// 12 mil: las ofertas del chat de voz (WebRTC) pesan unos 3-6 mil
const MSG_LIMIT_PLAYER = 12_000;
const MSG_LIMIT_HOST = 400_000;
/** La app sube los saldos por partes (unas 2 mil personas por mensaje) */
const MSG_LIMIT_BANK = 900_000;
/** Arte del streamer: imágenes PNG guardadas aquí y servidas en /hotel/art/<nombre>.png */
const ART_NAME = /^[a-z0-9_]{1,64}$/;
const ART_MAX_B64 = 300_000;

interface ArtRow {
  h: string;
  b: string;
}

/** Un nombre mal codificado no debe tumbar la conexión */
function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s).slice(0, 40);
  } catch {
    return s.slice(0, 40);
  }
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export class Hotel extends DurableObject<Env> {
  private core: HotelCore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.core = new HotelCore({
      now: () => Date.now(),
      send: (connId, msg) => {
        const text = JSON.stringify(msg);
        for (const ws of this.ctx.getWebSockets(connId)) {
          try {
            ws.send(text);
          } catch {
            /* se cerró */
          }
        }
      },
      conns: () =>
        this.ctx
          .getWebSockets()
          .map((ws) => ws.deserializeAttachment() as HConn | null)
          .filter((c): c is HConn => !!c),
      setConn: (c) => {
        for (const ws of this.ctx.getWebSockets(c.id)) {
          try {
            ws.serializeAttachment(c);
          } catch {
            /* cerrado */
          }
        }
      },
      close: (connId, code, reason) => {
        for (const ws of this.ctx.getWebSockets(connId)) {
          try {
            ws.close(code, reason);
          } catch {
            /* ya cerrado */
          }
        }
      },
      store: {
        get: (key) => this.ctx.storage.get(key),
        list: async <T,>(prefix: string) => {
          // De a 200 (los perfiles pueden pesar): se junta todo
          const out = new Map<string, T>();
          let start: string | undefined;
          for (;;) {
            const page = await this.ctx.storage.list<T>({ prefix, limit: 200, ...(start ? { startAfter: start } : {}) });
            for (const [k, v] of page) out.set(k, v);
            if (page.size < 200) break;
            start = [...page.keys()].pop();
          }
          return out;
        },
      },
    });
    // Los «ping» de la página y de la app se contestan sin despertar al hotel
    // (antes cada ping lo despertaba y guardaba: más gasto sin necesidad)
    try {
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
    } catch {
      /* sin soporte: los pings se ignoran igual */
    }
    ctx.blockConcurrencyWhile(async () => {
      this.core.restoreMeta(await ctx.storage.get<HotelMeta>("meta"));
      this.core.restoreBank(await ctx.storage.get<BankMeta>(BANK_KEY));
    });
  }

  /** Guarda lo que cambió */
  private async save(): Promise<void> {
    // Primero se cobra y paga lo pendiente contra el banco (con o sin la app)
    try {
      await this.core.settle();
    } catch (e) {
      console.error("banco:", e);
    }
    const bank = this.core.bank;
    if (bank.wipe) {
      // «Resetear todo» o subir los saldos de nuevo: se borran los guardados antes de poner los nuevos
      const old = await this.ctx.storage.list({ prefix: "b:" });
      const keys = [...old.keys()];
      for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.delete(keys.slice(i, i + 128));
    }
    const puts: Record<string, unknown> = {};
    const dels: string[] = [];
    for (const [login, v] of bank.dirty) {
      if (v === null) dels.push(bankKey(login));
      else puts[bankKey(login)] = v;
    }
    if (bank.metaDirty) puts[BANK_KEY] = bank.meta;
    bank.saved();
    for (let i = 0; i < dels.length; i += 128) await this.ctx.storage.delete(dels.slice(i, i + 128));
    for (const login of this.core.dirtyProfiles) {
      const p = this.core.getProfileCached(login);
      if (p) puts[`p:${login}`] = p;
    }
    for (const owner of this.core.dirtyRooms) {
      const r = this.core.getRoomCached(owner);
      if (r) puts[`r:${owner}`] = r;
    }
    if (this.core.metaDirty) puts.meta = this.core.meta;
    // Otras cosas que se guardan aparte (gremios, mercado, grupos, temporadas…)
    for (const [k, v] of this.core.dirtyKeys) puts[k] = v;
    this.core.dirtyKeys.clear();
    this.core.dirtyProfiles.clear();
    this.core.dirtyRooms.clear();
    this.core.metaDirty = false;
    const entries = Object.entries(puts);
    for (let k = 0; k < entries.length; k += 100) await this.ctx.storage.put(Object.fromEntries(entries.slice(k, k + 100)));
    await this.syncAlarm();
    this.syncFast();
  }

  /**
   * La mina: mientras alguien está en un piso con monstruos, un tic cada 200 ms
   * los mueve (con un intervalo en memoria: no escribe nada ni usa alarmas).
   * Cuando ya no hay nadie, se apaga y el hotel puede volver a dormir.
   */
  private fast: ReturnType<typeof setInterval> | null = null;
  private lastFlush = 0;
  private syncFast(): void {
    if (this.core.fastActive()) {
      if (!this.fast) this.fast = setInterval(() => void this.fastTick(), 200);
    } else if (this.fast) {
      clearInterval(this.fast);
      this.fast = null;
      this.core.flushLazy();
    }
  }
  private async fastTick(): Promise<void> {
    try {
      this.core.fastTick();
      const now = Date.now();
      if (now - this.lastFlush > 15_000) {
        this.lastFlush = now;
        this.core.flushLazy();
      }
      if (this.core.dirtyProfiles.size || this.core.dirtyRooms.size || this.core.metaDirty || this.core.dirtyKeys.size) await this.save();
      else this.syncFast();
    } catch {
      /* el siguiente tic lo intenta de nuevo */
    }
  }

  /** El casino lleva tiempos (apuestas, giro, turnos): una alarma despierta al hotel cuando toca */
  private alarmAt: number | null = null;
  private async syncAlarm(): Promise<void> {
    const want = this.core.nextWake();
    if (want === this.alarmAt) return;
    this.alarmAt = want;
    if (want === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.max(Date.now() + 50, want));
  }

  async alarm(): Promise<void> {
    this.alarmAt = null;
    this.core.tick();
    await this.save();
  }

  /** Imagen del streamer (cualquiera puede verla: la página la pide como <img>) */
  private async serveArt(name: string): Promise<Response> {
    const cors = { "Access-Control-Allow-Origin": "*" };
    if (!ART_NAME.test(name)) return new Response("no", { status: 404, headers: cors });
    const row = await this.ctx.storage.get<ArtRow>(`a:${name}`);
    if (!row) return new Response("no", { status: 404, headers: { ...cors, "Cache-Control": "no-store" } });
    return new Response(b64ToBytes(row.b), {
      headers: { ...cors, "Content-Type": "image/png", "Cache-Control": "public, max-age=31536000, immutable", ETag: `"${row.h}"` },
    });
  }

  /** La app manda qué imágenes tiene: se responde cuáles faltan y se borran las que ya no usa */
  private async artSync(ws: WebSocket, art: Record<string, string>): Promise<void> {
    const want = Object.entries(art).filter(([k, h]) => ART_NAME.test(k) && typeof h === "string");
    const have = await this.ctx.storage.list<ArtRow>({ prefix: "a:" });
    const need: string[] = [];
    for (const [k, h] of want) if (have.get(`a:${k}`)?.h !== h) need.push(k);
    const keep = new Set(want.map(([k]) => `a:${k}`));
    const gone = [...have.keys()].filter((k) => !keep.has(k));
    for (let i = 0; i < gone.length; i += 100) await this.ctx.storage.delete(gone.slice(i, i + 100));
    ws.send(JSON.stringify({ t: "art-need", names: need }));
  }

  /**
   * Respaldo completo: todo lo guardado (perfiles, cuartos, saldos, arte…) en un
   * solo JSON. Solo con la clave de anfitrión (lo revisa el Worker).
   */
  private async backup(): Promise<Response> {
    if (this.core.dirtyProfiles.size || this.core.metaDirty || this.core.dirtyKeys.size) await this.save();
    const out: Record<string, unknown> = {};
    let start: string | undefined;
    for (;;) {
      const page = await this.ctx.storage.list({ limit: 500, ...(start ? { startAfter: start } : {}) });
      if (!page.size) break;
      for (const [k, v] of page) {
        out[k] = v;
        start = k;
      }
      if (page.size < 500) break;
    }
    return new Response(JSON.stringify({ v: 1, at: Date.now(), keys: Object.keys(out).length, data: out }), {
      headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="zedria-respaldo-${new Date().toISOString().slice(0, 10)}.json"` },
    });
  }

  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === "/hotel/backup" && request.headers.get("x-role") === "host") return this.backup();
    if (path.startsWith("/hotel/art/")) return this.serveArt(path.slice("/hotel/art/".length).replace(/\.png$/, ""));
    if (path.startsWith("/club/")) {
      const r = await this.core.publicPage(path);
      if (this.core.dirtyProfiles.size || this.core.metaDirty || this.core.dirtyKeys.size) await this.save();
      return new Response(r.html, { status: r.status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" } });
    }
    const xr = request.headers.get("x-role");
    // Las Rupias son de Zedria: ya nadie de fuera (la Super App) sube saldos
    if (xr === "bank") return new Response("Las Rupias ahora viven solo en Zedria Online", { status: 403 });
    const role = xr === "host" ? "host" : "player";
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    // Solo cuentas de la plataforma del canal (el nombre de usuario es la llave de las rupias)
    const p = request.headers.get("x-platform");
    if (role === "player" && this.core.meta.platform && p && p !== this.core.meta.platform) {
      const nice = this.core.meta.platform === "kick" ? "Kick" : "Twitch";
      server.accept();
      server.send(JSON.stringify({ t: "error", text: `El canal está en ${nice}: entra con tu cuenta de ${nice}.` }));
      server.close(4003, "plataforma");
      return new Response(null, { status: 101, webSocket: client });
    }
    const conn: HConn = {
      id: crypto.randomUUID(),
      role,
      login: (request.headers.get("x-login") ?? "").toLowerCase(),
      name: safeDecode(request.headers.get("x-name") ?? "") || "Jugador",
      room: null,
    };
    this.ctx.acceptWebSocket(server, [conn.id]);
    server.serializeAttachment(conn);
    try {
      await this.core.onOpen(conn);
      await this.save();
    } catch (e) {
      server.send(JSON.stringify({ t: "error", text: String(e instanceof Error ? e.message : e) }));
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const conn = ws.deserializeAttachment() as HConn | null;
    if (!conn || typeof message !== "string" || message.length > (conn.role === "bank" ? MSG_LIMIT_BANK : conn.role === "host" ? MSG_LIMIT_HOST : MSG_LIMIT_PLAYER)) return;
    try {
      const msg = JSON.parse(message);
      if (conn.role === "host" && msg?.t === "art-sync") return await this.artSync(ws, msg.art && typeof msg.art === "object" ? msg.art : {});
      if (conn.role === "host" && msg?.t === "art-put") {
        const name = String(msg.name ?? "");
        const b = String(msg.data ?? "");
        const h = String(msg.hash ?? "");
        if (ART_NAME.test(name) && b.length <= ART_MAX_B64 && /^[A-Za-z0-9+/=]+$/.test(b) && /^[a-f0-9]{6,40}$/.test(h)) {
          await this.ctx.storage.put(`a:${name}`, { h, b } satisfies ArtRow);
        }
        return;
      }
      if (msg && typeof msg === "object") await this.core.onMessage(conn, msg);
      await this.save();
    } catch (e) {
      ws.send(JSON.stringify({ t: "error", text: String(e instanceof Error ? e.message : e) }));
    }
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    const conn = ws.deserializeAttachment() as HConn | null;
    try {
      ws.close(code, "bye");
    } catch {
      /* ya cerrado */
    }
    if (conn) {
      this.core.onClose(conn);
      await this.save();
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1011);
  }
}
