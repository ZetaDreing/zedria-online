// Lo social del club: amigos, mensajes privados y gremios.
//
// Los gremios se guardan cada uno en su propia llave («gd:<id>») y hay un índice
// («gdi») para buscarlos por nombre o etiqueta y armar el ranking.

export interface SocialConn {
  id: string;
  login: string;
  name: string;
  room?: string | null;
}
export interface SocialProfile {
  login: string;
  name: string;
  createdAt: number;
  friends?: string[];
  /** Solicitudes de amistad que le llegaron (quién) */
  freq?: string[];
  guild?: string | null;
}
export interface SocialHost {
  now(): number;
  conns(): SocialConn[];
  profile(login: string, name: string): Promise<SocialProfile>;
  /** El perfil si existe (sin crearlo) */
  existing(login: string): Promise<SocialProfile | null>;
  saveProfile(login: string): void;
  send(connId: string, msg: unknown): void;
  toLogin(login: string, msg: unknown): void;
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, v: unknown): void;
  /** Cobrar Rupias del banco del club (null: el banco aún no está listo) */
  debit(login: string, amount: number): Promise<{ ok: boolean; reason?: string } | null>;
  /** Nombre de un cuarto para decir dónde anda alguien */
  roomName(owner: string): string;
  grantTitle(login: string, id: string): Promise<void>;
  /** La etiqueta del gremio se ve junto a su nombre */
  setGuildTag(login: string, tag: string | null): Promise<void>;
  /** Texto limpio (sin groserías ni cosas raras) */
  clean(text: unknown): string;
  /** Hasta cuándo está silenciado (0 = no) */
  muted(login: string): number;
}

export type GuildRank = "lider" | "oficial" | "miembro";
export interface Guild {
  id: string;
  name: string;
  tag: string;
  lead: string;
  members: Record<string, { r: GuildRank; name: string; at: number }>;
  created: number;
  motd: string;
  /** Puntos del gremio (suben con lo que hacen sus miembros) */
  xp: number;
}
interface GuildIndex {
  [id: string]: { name: string; tag: string; n: number; xp: number };
}

export const GUILD_PRICE = 5000;
export const GUILD_MAX = 30;
export const FRIENDS_MAX = 100;
const LOGIN = /^[a-z0-9_]{2,25}$/;

/** Nivel del gremio según sus puntos */
export const guildLevel = (xp: number): number => Math.floor(Math.sqrt(Math.max(0, xp) / 500)) + 1;

export class SocialDesk {
  private guilds = new Map<string, Guild>();
  private index: GuildIndex | null = null;
  /** Invitaciones a gremios (quién → de qué gremio) */
  private ginv = new Map<string, { id: string; from: string; at: number }>();
  private lastAt = new Map<string, number>();
  /** A quién le habló por privado por última vez (para «/r») */
  private lastPm = new Map<string, string>();

  constructor(private host: SocialHost) {}

  private online(login: string): SocialConn | undefined {
    return this.host.conns().find((c) => c.login === login);
  }
  /** El índice de gremios (para la página de rankings) */
  async guildIndex(): Promise<GuildIndex> {
    return this.idx();
  }
  private async idx(): Promise<GuildIndex> {
    if (!this.index) this.index = (await this.host.get<GuildIndex>("gdi")) ?? {};
    return this.index;
  }
  private saveIdx(): void {
    if (this.index) this.host.put("gdi", this.index);
  }
  async guild(id: string | null | undefined): Promise<Guild | null> {
    if (!id) return null;
    let g = this.guilds.get(id);
    if (!g) {
      g = await this.host.get<Guild>(`gd:${id}`);
      if (g) this.guilds.set(id, g);
    }
    return g ?? null;
  }
  private saveGuild(g: Guild): void {
    this.guilds.set(g.id, g);
    this.host.put(`gd:${g.id}`, g);
    if (this.index) {
      this.index[g.id] = { name: g.name, tag: g.tag, n: Object.keys(g.members).length, xp: g.xp };
      this.saveIdx();
    }
  }

  /** La etiqueta del gremio de alguien (para su avatar) */
  async tagOf(p: SocialProfile): Promise<string | undefined> {
    const g = await this.guild(p.guild);
    if (!g || !g.members[p.login]) return undefined;
    return g.tag;
  }

  /** Puntos para el gremio de alguien (jefes, misiones…) */
  async addGuildXp(p: SocialProfile, n: number): Promise<void> {
    const g = await this.guild(p.guild);
    if (!g || !g.members[p.login]) return;
    const before = guildLevel(g.xp);
    g.xp += n;
    await this.idx();
    this.saveGuild(g);
    const lv = guildLevel(g.xp);
    if (lv > before) this.toGuild(g, { t: "toast", ok: true, text: `🏰 ¡El gremio ${g.name} subió a nivel ${lv}!` });
  }

  private toGuild(g: Guild, msg: unknown): void {
    for (const login of Object.keys(g.members)) this.host.toLogin(login, msg);
  }

  async handle(c: SocialConn, t: string, msg: Record<string, unknown>, err: (t: string) => void): Promise<void> {
    const now = this.host.now();
    const lk = `${c.id}:${t}`;
    if (now - (this.lastAt.get(lk) ?? 0) < (t === "pm" || t === "gd-chat" ? 700 : 250)) return;
    this.lastAt.set(lk, now);
    if (this.lastAt.size > 20_000) this.lastAt.clear();
    const to = String(msg.to ?? "").toLowerCase().replace(/^@/, "");
    switch (t) {
      // ── amigos ──
      case "fr-get":
        return this.sendFriends(c);
      case "fr-add": {
        if (!LOGIN.test(to) || to === c.login) return err("Escribe bien su usuario");
        const me = await this.host.profile(c.login, c.name);
        if ((me.friends ?? []).includes(to)) return err("Ya son amigos");
        if ((me.friends ?? []).length >= FRIENDS_MAX) return err(`Ya tienes ${FRIENDS_MAX} amigos`);
        const o = await this.host.existing(to);
        if (!o) return err("No encontramos a nadie con ese usuario en el club");
        // Si esa persona ya te había pedido amistad, se aceptan los dos
        if ((me.freq ?? []).includes(to)) return this.befriend(c, me, o);
        o.freq = [...(o.freq ?? []).filter((x) => x !== c.login), c.login].slice(-20);
        this.host.saveProfile(o.login);
        this.host.toLogin(to, { t: "fr-ask", from: c.login, name: c.name || c.login });
        this.host.send(c.id, { t: "toast", ok: true, text: `Le mandaste solicitud de amistad a ${o.name || to}` });
        return;
      }
      case "fr-answer": {
        const from = String(msg.from ?? "");
        const me = await this.host.profile(c.login, c.name);
        if (!(me.freq ?? []).includes(from)) return err("Esa solicitud ya no está");
        me.freq = (me.freq ?? []).filter((x) => x !== from);
        this.host.saveProfile(me.login);
        if (msg.ok !== true) return this.sendFriends(c);
        const o = await this.host.existing(from);
        if (!o) return this.sendFriends(c);
        return this.befriend(c, me, o);
      }
      case "fr-del": {
        const me = await this.host.profile(c.login, c.name);
        me.friends = (me.friends ?? []).filter((x) => x !== to);
        this.host.saveProfile(me.login);
        const o = await this.host.existing(to);
        if (o) {
          o.friends = (o.friends ?? []).filter((x) => x !== c.login);
          this.host.saveProfile(o.login);
        }
        return this.sendFriends(c);
      }
      // ── mensajes privados ──
      case "pm": {
        const target = to || this.lastPm.get(c.login) || "";
        const text = this.host.clean(msg.text);
        if (!text) return;
        const m = this.host.muted(c.login);
        if (m) return err(`Estás silenciado por ${Math.ceil((m - now) / 60_000)} min más`);
        const o = this.online(target);
        if (!o) return err("Esa persona no está conectada");
        const out = { t: "pm", from: c.login, fromName: c.name || c.login, to: target, toName: o.name || target, text, at: now };
        this.host.toLogin(target, out);
        this.host.toLogin(c.login, out);
        this.lastPm.set(target, c.login);
        this.lastPm.set(c.login, target);
        return;
      }
      // ── gremios ──
      case "gd-get":
        return this.sendGuild(c);
      case "gd-list": {
        const ix = await this.idx();
        const list = Object.entries(ix)
          .map(([id, g]) => ({ id, ...g, lv: guildLevel(g.xp) }))
          .sort((a, b) => b.xp - a.xp || b.n - a.n)
          .slice(0, 50);
        this.host.send(c.id, { t: "gd-list", list });
        return;
      }
      case "gd-create": {
        const name = this.host.clean(msg.name).slice(0, 24).trim();
        const tag = String(msg.tag ?? "")
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
          .slice(0, 4);
        if (name.length < 3) return err("El nombre del gremio necesita al menos 3 letras");
        if (tag.length < 2) return err("La etiqueta necesita de 2 a 4 letras o números");
        const me = await this.host.profile(c.login, c.name);
        if (await this.guild(me.guild)) return err("Ya estás en un gremio: sal primero");
        const ix = await this.idx();
        if (Object.values(ix).some((g) => g.name.toLowerCase() === name.toLowerCase())) return err("Ya existe un gremio con ese nombre");
        if (Object.values(ix).some((g) => g.tag === tag)) return err("Esa etiqueta ya la usa otro gremio");
        const paid = await this.host.debit(c.login, GUILD_PRICE);
        if (!paid) return err("Fundar gremios se abre cuando el banco del club esté listo");
        if (!paid.ok) return err(`Fundar un gremio cuesta ${GUILD_PRICE.toLocaleString("es-MX")}: ${paid.reason || "no te alcanza"}`);
        const id = `${now.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
        const g: Guild = { id, name, tag, lead: c.login, members: { [c.login]: { r: "lider", name: c.name || c.login, at: now } }, created: now, motd: "¡Bienvenidos al gremio!", xp: 0 };
        me.guild = id;
        this.host.saveProfile(me.login);
        this.saveGuild(g);
        await this.host.setGuildTag(c.login, tag);
        await this.host.grantTitle(c.login, "fundador");
        this.host.send(c.id, { t: "toast", ok: true, text: `🏰 Fundaste el gremio ${name} [${tag}]` });
        return this.sendGuild(c);
      }
      case "gd-invite": {
        const me = await this.host.profile(c.login, c.name);
        const g = await this.guild(me.guild);
        if (!g) return err("No estás en un gremio");
        const r = g.members[c.login]?.r;
        if (r !== "lider" && r !== "oficial") return err("Solo el líder y los oficiales invitan");
        if (Object.keys(g.members).length >= GUILD_MAX) return err(`El gremio ya está lleno (${GUILD_MAX})`);
        const o = this.online(to);
        if (!o) return err("Esa persona no está conectada");
        const op = await this.host.profile(o.login, o.name);
        if (await this.guild(op.guild)) return err(`${o.name || to} ya está en un gremio`);
        this.ginv.set(to, { id: g.id, from: c.login, at: now });
        this.host.toLogin(to, { t: "gd-ask", id: g.id, name: g.name, tag: g.tag, from: c.login, fromName: c.name || c.login });
        this.host.send(c.id, { t: "toast", ok: true, text: `Invitaste a ${o.name || to} al gremio` });
        return;
      }
      case "gd-answer": {
        const inv = this.ginv.get(c.login);
        if (!inv || inv.id !== String(msg.id ?? "") || now - inv.at > 5 * 60_000) return err("Esa invitación ya no sirve");
        this.ginv.delete(c.login);
        if (msg.ok !== true) return;
        const me = await this.host.profile(c.login, c.name);
        if (await this.guild(me.guild)) return err("Ya estás en un gremio");
        const g = await this.guild(inv.id);
        if (!g) return err("Ese gremio ya no existe");
        if (Object.keys(g.members).length >= GUILD_MAX) return err("El gremio ya se llenó");
        g.members[c.login] = { r: "miembro", name: c.name || c.login, at: now };
        me.guild = g.id;
        this.host.saveProfile(me.login);
        await this.idx();
        this.saveGuild(g);
        await this.host.setGuildTag(c.login, g.tag);
        this.toGuild(g, { t: "toast", ok: true, text: `🏰 ${c.name || c.login} se unió al gremio` });
        return this.pushGuild(g);
      }
      case "gd-leave": {
        const me = await this.host.profile(c.login, c.name);
        const g = await this.guild(me.guild);
        if (!g) return;
        return this.removeMember(g, c.login, "left");
      }
      case "gd-kick": {
        const me = await this.host.profile(c.login, c.name);
        const g = await this.guild(me.guild);
        if (!g || !g.members[to] || to === c.login) return;
        const r = g.members[c.login]?.r;
        const tr = g.members[to].r;
        if (!(r === "lider" || (r === "oficial" && tr === "miembro"))) return err("No puedes sacar a esa persona");
        return this.removeMember(g, to, "kick");
      }
      case "gd-rank": {
        const me = await this.host.profile(c.login, c.name);
        const g = await this.guild(me.guild);
        if (!g || !g.members[to] || to === c.login) return;
        if (g.lead !== c.login) return err("Solo el líder cambia los rangos");
        const r = String(msg.r ?? "");
        if (r === "lider") {
          g.members[c.login].r = "oficial";
          g.members[to].r = "lider";
          g.lead = to;
        } else if (r === "oficial" || r === "miembro") g.members[to].r = r;
        else return;
        await this.idx();
        this.saveGuild(g);
        return this.pushGuild(g);
      }
      case "gd-motd": {
        const me = await this.host.profile(c.login, c.name);
        const g = await this.guild(me.guild);
        if (!g) return;
        const r = g.members[c.login]?.r;
        if (r !== "lider" && r !== "oficial") return err("Solo el líder y los oficiales cambian el mensaje");
        g.motd = this.host.clean(msg.text).slice(0, 140);
        await this.idx();
        this.saveGuild(g);
        return this.pushGuild(g);
      }
      case "gd-chat": {
        const text = this.host.clean(msg.text);
        if (!text) return;
        const m = this.host.muted(c.login);
        if (m) return err(`Estás silenciado por ${Math.ceil((m - now) / 60_000)} min más`);
        const me = await this.host.profile(c.login, c.name);
        const g = await this.guild(me.guild);
        if (!g || !g.members[c.login]) return err("No estás en un gremio");
        this.toGuild(g, { t: "gd-msg", from: c.login, fromName: c.name || c.login, text, at: now, tag: g.tag });
        return;
      }
    }
  }

  private async befriend(c: SocialConn, me: SocialProfile, o: SocialProfile): Promise<void> {
    me.friends = [...new Set([...(me.friends ?? []), o.login])].slice(0, FRIENDS_MAX);
    o.friends = [...new Set([...(o.friends ?? []), me.login])].slice(0, FRIENDS_MAX);
    me.freq = (me.freq ?? []).filter((x) => x !== o.login);
    o.freq = (o.freq ?? []).filter((x) => x !== me.login);
    this.host.saveProfile(me.login);
    this.host.saveProfile(o.login);
    this.host.send(c.id, { t: "toast", ok: true, text: `🤝 Ahora eres amigo de ${o.name || o.login}` });
    this.host.toLogin(o.login, { t: "toast", ok: true, text: `🤝 ${me.name || me.login} y tú ahora son amigos` });
    await this.sendFriends(c);
    const oc = this.online(o.login);
    if (oc) await this.sendFriends(oc);
  }

  private async sendFriends(c: SocialConn): Promise<void> {
    const me = await this.host.profile(c.login, c.name);
    const conns = this.host.conns();
    const list = [];
    for (const login of me.friends ?? []) {
      const cn = conns.find((x) => x.login === login);
      const p = cn ? null : await this.host.existing(login);
      list.push({ login, name: cn?.name || p?.name || login, on: !!cn, where: cn?.room ? this.host.roomName(cn.room) : null });
    }
    list.sort((a, b) => Number(b.on) - Number(a.on) || a.name.localeCompare(b.name));
    const reqs = [];
    for (const login of me.freq ?? []) {
      const p = await this.host.existing(login);
      reqs.push({ login, name: p?.name || login });
    }
    this.host.send(c.id, { t: "fr", list, reqs });
  }

  private guildView(g: Guild) {
    const conns = this.host.conns();
    return {
      id: g.id,
      name: g.name,
      tag: g.tag,
      lead: g.lead,
      motd: g.motd,
      xp: g.xp,
      lv: guildLevel(g.xp),
      next: guildLevel(g.xp) ** 2 * 500,
      max: GUILD_MAX,
      members: Object.entries(g.members)
        .map(([login, m]) => {
          const cn = conns.find((x) => x.login === login);
          return { login, name: cn?.name || m.name, r: m.r, on: !!cn, where: cn?.room ? this.host.roomName(cn.room) : null };
        })
        .sort((a, b) => Number(b.on) - Number(a.on) || (a.r === "lider" ? -1 : b.r === "lider" ? 1 : 0) || a.name.localeCompare(b.name)),
    };
  }
  private async sendGuild(c: SocialConn): Promise<void> {
    const me = await this.host.profile(c.login, c.name);
    const g = await this.guild(me.guild);
    this.host.send(c.id, { t: "gd", guild: g && g.members[c.login] ? this.guildView(g) : null, price: GUILD_PRICE });
  }
  private pushGuild(g: Guild): void {
    const v = this.guildView(g);
    for (const login of Object.keys(g.members)) this.host.toLogin(login, { t: "gd", guild: v, price: GUILD_PRICE });
  }

  private async removeMember(g: Guild, login: string, why: "left" | "kick"): Promise<void> {
    const name = g.members[login]?.name ?? login;
    delete g.members[login];
    const p = await this.host.existing(login);
    if (p && p.guild === g.id) {
      p.guild = null;
      this.host.saveProfile(p.login);
    }
    await this.host.setGuildTag(login, null);
    this.host.toLogin(login, { t: "gd", guild: null, price: GUILD_PRICE });
    if (why === "kick") this.host.toLogin(login, { t: "toast", ok: false, text: `Te sacaron del gremio ${g.name}` });
    await this.idx();
    const left = Object.keys(g.members);
    if (!left.length) {
      // Se quedó vacío: se deshace
      this.guilds.delete(g.id);
      this.host.put(`gd:${g.id}`, null);
      if (this.index) {
        delete this.index[g.id];
        this.saveIdx();
      }
      return;
    }
    if (g.lead === login) {
      // El nuevo líder: un oficial, si hay; si no, el más antiguo
      const next = left.sort((a, b) => (g.members[a].r === "oficial" ? -1 : 0) - (g.members[b].r === "oficial" ? -1 : 0) || g.members[a].at - g.members[b].at)[0];
      g.lead = next;
      g.members[next].r = "lider";
    }
    this.saveGuild(g);
    this.toGuild(g, { t: "toast", ok: false, text: `🏰 ${name} ${why === "kick" ? "salió del" : "dejó el"} gremio` });
    this.pushGuild(g);
  }
}
