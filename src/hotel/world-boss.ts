// Jefe de mundo: un titán aparece en una de las zonas salvajes (nunca en el pueblo) a ciertas horas (o
// cuando un admin lo invoca). Se vence entre todos: cada quien pega desde
// cerca y el titán contesta. Al caer, los premios se reparten según el daño.

import { MON_BY_ID } from "./mining";

export interface WBConn {
  id: string;
  login: string;
  name: string;
  room?: string | null;
}
export interface WBHost {
  now(): number;
  conns(): WBConn[];
  send(connId: string, msg: unknown): void;
  toAll(msg: unknown): void;
  toRoom(room: string, msg: unknown): void;
  /** Dónde está parado alguien en el cuarto */
  where(login: string, room: string): Promise<[number, number] | null>;
  /** Un golpe suyo con su arma (y gasta estamina). null si está derrotado */
  hit(login: string, name: string): Promise<{ dmg: number; crit: boolean } | null>;
  /** El titán le pega: devuelve si quedó derrotado */
  hurt(login: string, name: string, dmg: number): Promise<{ hp: number; down: boolean }>;
  /** Premios al caer: Rupias, una pieza de equipo, título, temporada y gremio */
  reward(login: string, name: string, coins: number, piece: boolean): Promise<string>;
}

export interface WBState {
  /** Qué jefe es (su dibujo) y su nombre */
  k: string;
  name: string;
  room: string;
  /** Dónde (en palabras) */
  place: string;
  x: number;
  y: number;
  hp: number;
  max: number;
  from: number;
  until: number;
  /** Daño de cada quien */
  dmg: Record<string, { n: number; name: string }>;
  /** Derrotados por el titán: no pueden pegar hasta… */
  down: Record<string, number>;
  nextAtk: number;
  dead?: number;
}

/** A qué horas aparece (hora de la Ciudad de México) y cuánto dura */
export const WB_HOURS = [13, 17, 21];
export const WB_MS = 15 * 60_000;
export interface WBArena {
  zone: string;
  spot: [number, number];
  kinds: string[];
  place: string;
}
const WB_TITLE: Record<string, string> = {
  boss_golem: "Gólem Ancestral",
  boss_coloso: "Coloso del Invierno Eterno",
  boss_titan: "Titán del Volcán",
  boss_dragon: "Dragón de Cristal Antiguo",
  boss_ojo: "Ojo que Todo lo Ve",
  boss_caballero: "Rey Penitente",
};
const MX = 6 * 3600_000;
/** Qué tan cerca hay que estar para pegarle (casillas) y a qué distancia contesta */
const REACH = 4;
const AGGRO = 7;

export class WorldBoss {
  s: WBState | null = null;
  private lastHit = new Map<string, number>();
  private lastSpawnSlot = -1;

  constructor(
    private host: WBHost,
    private arenas: WBArena[],
  ) {}

  /** La siguiente hora de aparición (ms) */
  nextSpawn(now: number): number {
    const d = new Date(now - MX);
    const base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + MX;
    for (let k = 0; k < 2; k++)
      for (const h of WB_HOURS) {
        const t = base + k * 86400_000 + h * 3600_000;
        if (t > now) return t;
      }
    return now + 86400_000;
  }
  /** Para la alarma: cuándo hay que despertar */
  nextWake(now: number): number {
    if (this.s && !this.s.dead) return Math.min(this.s.until, now + 1000);
    return this.nextSpawn(now) - 1;
  }
  active(): boolean {
    return !!this.s && !this.s.dead;
  }

  view() {
    const s = this.s;
    if (!s) return null;
    const top = Object.entries(s.dmg)
      .map(([login, d]) => ({ login, name: d.name, n: d.n }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 5);
    return { k: s.k, name: s.name, room: s.room, place: s.place, x: s.x, y: s.y, hp: Math.max(0, Math.round(s.hp)), max: s.max, until: s.until, dead: s.dead ?? null, top, fighters: Object.keys(s.dmg).length };
  }
  private push(): void {
    this.host.toAll({ t: "wb", wb: this.view() });
  }

  /** Aparece (a su hora o porque lo invocaron) */
  spawn(now: number): void {
    if (this.active()) return;
    const players = this.host.conns().length;
    // Una arena al azar (y un jefe de los que le quedan a ese lugar)
    const ar = this.arenas[Math.floor(Math.random() * this.arenas.length)];
    const k = ar.kinds[Math.floor(Math.random() * ar.kinds.length)];
    const max = 6000 + 3000 * Math.min(30, Math.max(1, players));
    this.s = { k, name: WB_TITLE[k] ?? MON_BY_ID[k]?.name ?? "Titán", room: ar.zone, place: ar.place, x: ar.spot[0], y: ar.spot[1], hp: max, max, from: now, until: now + WB_MS, dmg: {}, down: {}, nextAtk: now + 4000 };
    this.lastHit.clear();
    this.host.toAll({ t: "toast", ok: true, text: `⚔️ ¡${this.s.name} apareció en ${ar.place}! Junten fuerzas para vencerlo (${Math.round(WB_MS / 60_000)} min, viaja con una piedra de viaje)` });
    this.push();
  }

  /** Cada tic: ¿le toca aparecer, contestar o irse? */
  async tick(now: number): Promise<void> {
    const s = this.s;
    if (!s || s.dead) {
      // ¿Le toca? (una vez por horario, si hay alguien conectado)
      const slot = Math.floor((now - MX) / 3600_000);
      const h = new Date(now - MX).getUTCHours();
      const m = new Date(now - MX).getUTCMinutes();
      if (WB_HOURS.includes(h) && m < 5 && slot !== this.lastSpawnSlot && this.host.conns().length > 0) {
        this.lastSpawnSlot = slot;
        this.spawn(now);
      }
      // Ya se vio caer: se quita del todo al rato
      if (s?.dead && now - s.dead > 60_000) {
        this.s = null;
        this.push();
      }
      return;
    }
    if (now > s.until) {
      this.host.toAll({ t: "toast", ok: false, text: `${s.name} se cansó de esperar y se fue… ¡la próxima vez!` });
      this.s = null;
      this.push();
      return;
    }
    if (now < s.nextAtk) return;
    s.nextAtk = now + 2600 + Math.random() * 1200;
    // Contesta: a uno de los que están cerca (más seguido al que más le ha pegado)
    const near: Array<{ c: WBConn; w: number }> = [];
    for (const c of this.host.conns()) {
      if (c.room !== s.room || (s.down[c.login] ?? 0) > now) continue;
      const at = await this.host.where(c.login, s.room);
      if (!at || Math.hypot(at[0] - s.x, at[1] - s.y) > AGGRO) continue;
      near.push({ c, w: 1 + (s.dmg[c.login]?.n ?? 0) / Math.max(1, s.max / 20) });
    }
    if (!near.length) return;
    let t = Math.random() * near.reduce((a, b) => a + b.w, 0);
    let pick = near[0].c;
    for (const n of near) if ((t -= n.w) < 0) {
      pick = n.c;
      break;
    }
    const dmg = 18 + Math.floor(Math.random() * 22);
    const r = await this.host.hurt(pick.login, pick.name, dmg);
    this.host.toRoom(s.room, { t: "wb-atk", login: pick.login, dmg, down: r.down });
    if (r.down) {
      s.down[pick.login] = now + 15_000;
      this.host.send(pick.id, { t: "toast", ok: false, text: `💥 ${s.name} te derrotó: espera 15 s para volver a pelear (come algo para recuperarte)` });
    }
  }

  /** Alguien le pega */
  async hit(c: WBConn, err: (t: string) => void): Promise<void> {
    const s = this.s;
    if (!s || s.dead) return err("No hay ningún jefe de mundo ahora");
    if (c.room !== s.room) return err(`El jefe de mundo está en ${s.place}`);
    const now = this.host.now();
    if (now - (this.lastHit.get(c.login) ?? 0) < 450) return;
    if ((s.down[c.login] ?? 0) > now) return err("Estás derrotado: espera un momento");
    const at = await this.host.where(c.login, s.room);
    if (!at || Math.hypot(at[0] - s.x, at[1] - s.y) > REACH) return err("Acércate más al jefe");
    this.lastHit.set(c.login, now);
    const r = await this.host.hit(c.login, c.name);
    if (!r || !this.s || this.s !== s || s.dead) return;
    const d = (s.dmg[c.login] ??= { n: 0, name: c.name || c.login });
    const dmg = Math.min(s.hp, r.dmg);
    d.n += dmg;
    s.hp -= dmg;
    this.host.toRoom(s.room, { t: "wb-hit", login: c.login, dmg: r.dmg, crit: r.crit, hp: Math.max(0, Math.round(s.hp)) });
    if (s.hp <= 0) await this.defeat(now);
  }

  private async defeat(now: number): Promise<void> {
    const s = this.s!;
    s.dead = now;
    const all = Object.entries(s.dmg).filter(([, d]) => d.n > 0);
    const total = all.reduce((a, [, d]) => a + d.n, 0) || 1;
    const pool = 3000 + 600 * all.length;
    this.host.toAll({ t: "toast", ok: true, text: `🏆 ¡Vencieron a ${s.name}! ${all.length} aventureros pelearon` });
    this.push();
    for (const [login, d] of all) {
      const share = d.n / total;
      const coins = Math.max(300, Math.round(pool * share));
      const got = await this.host.reward(login, d.name, coins, share >= 0.03);
      const cn = this.host.conns().find((x) => x.login === login);
      if (cn) this.host.send(cn.id, { t: "toast", ok: true, text: `⚔️ Tu parte: ${Math.round(share * 100)}% del daño · +${coins.toLocaleString("es-MX")}${got ? ` y ${got}` : ""}` });
    }
  }
}
