// Banco del club: los saldos de la divisa del canal (Rupias) viven aquí, en el
// servidor del club (Cloudflare), y no en la app del streamer. Así todo el club
// cobra y paga aunque la app esté cerrada.
//
// La app es solo una «sucursal»: los juegos del stream cambian saldos al
// momento en su copia y mandan cada cambio aquí como una operación con número
// único (si llega dos veces, se aplica una sola). El banco contesta con el
// saldo bueno. La primera vez, la app sube todos los saldos que tenía.
//
// Se guarda un registro por persona (`b:<login>` → saldo). Que exista quiere
// decir que ya recibió el saldo inicial (aunque ahora tenga 0).

export interface BankMeta {
  /** Ya se subieron los saldos de la app: desde aquí el banco manda */
  ready: boolean;
  /** Se están subiendo (por partes) */
  seeding?: boolean;
  /** Saldo inicial para quien llega por primera vez */
  start: number;
  /** Operaciones de la app ya aplicadas (las últimas): para no aplicarlas dos veces */
  seen: string[];
  /** Cuándo se subieron los saldos */
  at: number;
}

/** Cambio de saldo que manda la app */
export type BankOp =
  /** Sumar (o restar, si es negativo) */
  | { id: string; k: "d"; u: string; n: number }
  /** Poner un saldo exacto (panel del streamer) */
  | { id: string; k: "s"; u: string; v: number }
  /** Saldo inicial: solo si nunca lo recibió */
  | { id: string; k: "g"; u: string; v: number }
  /** Cambió el saldo inicial */
  | { id: string; k: "start"; v: number }
  /** Borrar todos los saldos (botón «Resetear» del panel) */
  | { id: string; k: "reset" }
  /** Poner todos los saldos de una copia de seguridad */
  | { id: string; k: "load"; points: Record<string, number> };

export interface BankStore {
  get<T>(key: string): Promise<T | undefined>;
  list?<T>(prefix: string): Promise<Map<string, T>>;
}

const LOGIN = /^[a-z0-9_]{2,25}$/;
const MAX_SEEN = 6000;
export const BANK_KEY = "bank";
export const bankKey = (login: string): string => `b:${login}`;
const clean = (n: unknown): number => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

export function emptyBankMeta(): BankMeta {
  return { ready: false, start: 1000, seen: [], at: 0 };
}

export class Bank {
  meta: BankMeta = emptyBankMeta();
  /** Saldos cargados (null = nunca ha tenido cuenta) */
  private cache = new Map<string, number | null>();
  private seenSet = new Set<string>();
  /** Para guardar: login → saldo (null = borrar) */
  readonly dirty = new Map<string, number | null>();
  metaDirty = false;
  /** Saldos que cambiaron y hay que avisarle a la app */
  readonly changed = new Set<string>();
  /** Después de un «reset» se borra todo lo guardado */
  wipe = false;

  constructor(private store: BankStore) {}

  restore(m: Partial<BankMeta> | undefined | null): void {
    this.meta = { ...emptyBankMeta(), ...(m ?? {}) };
    if (!Array.isArray(this.meta.seen)) this.meta.seen = [];
    this.seenSet = new Set(this.meta.seen);
  }

  get ready(): boolean {
    return this.meta.ready;
  }

  /** Saldo guardado (null = no tiene cuenta todavía) */
  async peek(login: string): Promise<number | null> {
    if (this.cache.has(login)) return this.cache.get(login)!;
    const v = this.wipe ? undefined : await this.store.get<number>(bankKey(login));
    const out = typeof v === "number" ? v : null;
    this.cache.set(login, out);
    return out;
  }

  private put(login: string, v: number | null): void {
    this.cache.set(login, v);
    this.dirty.set(login, v);
    this.changed.add(login);
  }

  /** Saldo de alguien (si es su primera vez, recibe el saldo inicial) */
  async balance(login: string): Promise<number> {
    const v = await this.peek(login);
    if (v !== null) return v;
    if (!LOGIN.test(login)) return 0;
    this.put(login, this.meta.start);
    return this.meta.start;
  }

  /** Cobrar: solo si le alcanza */
  async debit(login: string, amount: number): Promise<{ ok: boolean; balance: number; reason?: string }> {
    const n = clean(amount);
    const have = await this.balance(login);
    if (have < n) return { ok: false, balance: have, reason: `no te alcanzó (tienes ${have.toLocaleString("es-MX")})` };
    if (n > 0) this.put(login, have - n);
    return { ok: true, balance: have - n };
  }

  /** Pagar */
  async credit(login: string, amount: number): Promise<number> {
    const n = clean(amount);
    const have = await this.balance(login);
    if (n > 0) this.put(login, have + n);
    return have + n;
  }

  private markSeen(id: string): void {
    this.seenSet.add(id);
    this.meta.seen.push(id);
    if (this.meta.seen.length > MAX_SEEN) {
      const drop = this.meta.seen.splice(0, this.meta.seen.length - MAX_SEEN);
      for (const d of drop) this.seenSet.delete(d);
    }
    this.metaDirty = true;
  }

  /**
   * Operaciones de la app. Devuelve las que quedaron hechas (también las que ya
   * se habían hecho antes) y el saldo bueno de cada persona que tocaron.
   */
  async apply(ops: unknown[]): Promise<{ ids: string[]; bal: Record<string, number> }> {
    const ids: string[] = [];
    const touched = new Set<string>();
    for (const raw of ops.slice(0, 2000)) {
      if (!raw || typeof raw !== "object") continue;
      const op = raw as BankOp;
      const id = typeof op.id === "string" ? op.id.slice(0, 64) : "";
      if (!id) continue;
      ids.push(id);
      // Aunque ya se haya hecho, se contesta el saldo bueno de esa persona
      if ("u" in op && typeof op.u === "string" && LOGIN.test(op.u.toLowerCase())) touched.add(op.u.toLowerCase());
      if (this.seenSet.has(id)) continue;
      this.markSeen(id);
      if (op.k === "start") {
        this.meta.start = clean(op.v);
        continue;
      }
      if (op.k === "reset") {
        this.cache.clear();
        this.dirty.clear();
        this.wipe = true;
        continue;
      }
      if (op.k === "load") {
        this.cache.clear();
        this.dirty.clear();
        this.wipe = true;
        for (const [u, v] of Object.entries(op.points ?? {})) if (LOGIN.test(u)) this.put(u, clean(v));
        continue;
      }
      const u = typeof op.u === "string" ? op.u.toLowerCase() : "";
      if (!LOGIN.test(u)) continue;
      touched.add(u);
      if (op.k === "d") {
        const n = Math.trunc(Number(op.n) || 0);
        if (!n) continue;
        const have = await this.peek(u);
        // Una cuenta que la app crea al sumarle algo ya recibió su saldo inicial allá
        this.put(u, Math.max(0, (have ?? 0) + n));
      } else if (op.k === "s") {
        this.put(u, clean(op.v));
      } else if (op.k === "g") {
        if ((await this.peek(u)) === null) this.put(u, clean(op.v));
      }
    }
    const bal: Record<string, number> = {};
    for (const u of touched) bal[u] = (await this.peek(u)) ?? 0;
    return { ids, bal };
  }

  /** Primera vez: la app sube todos sus saldos (por partes) */
  seed(points: Record<string, unknown>, granted: unknown[], start: unknown, last: boolean): number {
    if (!this.meta.seeding) {
      // Empieza de cero: se borra lo que hubiera (una subida anterior a medias)
      this.meta.seeding = true;
      this.cache.clear();
      this.dirty.clear();
      this.wipe = true;
    }
    let n = 0;
    for (const u of granted) if (typeof u === "string" && LOGIN.test(u) && !this.cache.has(u)) this.put(u, 0);
    for (const [u, v] of Object.entries(points)) {
      if (!LOGIN.test(u)) continue;
      this.put(u, clean(v));
      n++;
    }
    if (typeof start === "number") this.meta.start = clean(start);
    if (last) {
      this.meta.seeding = false;
      this.meta.ready = true;
      this.meta.at = Date.now();
    }
    this.metaDirty = true;
    return n;
  }

  /** Todos los saldos (para que la app se ponga al día) */
  async all(): Promise<Record<string, number>> {
    const out: Record<string, number> = {};
    if (!this.wipe && this.store.list) for (const [k, v] of await this.store.list<number>("b:")) if (typeof v === "number") out[k.slice(2)] = v;
    for (const [u, v] of this.cache) {
      if (v === null) delete out[u];
      else out[u] = v;
    }
    return out;
  }

  /** Saldos que cambiaron desde la última vez que se le avisó a la app */
  takeChanged(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const u of this.changed) out[u] = this.cache.get(u) ?? 0;
    this.changed.clear();
    return out;
  }

  /** Ya se guardó: olvida lo pendiente */
  saved(): void {
    this.dirty.clear();
    this.metaDirty = false;
    this.wipe = false;
  }

  /** Para que la memoria no crezca sin fin */
  trim(keep: Set<string>): void {
    if (this.cache.size < 5000) return;
    for (const u of [...this.cache.keys()]) if (!keep.has(u) && !this.dirty.has(u)) this.cache.delete(u);
  }
}
