// Niebla del minimapa: en las tierras salvajes solo se ve lo que ya recorriste.
// Se guarda en este navegador (por jugador y por zona); los miradores la quitan toda.

const KEY = (login: string, zone: string) => `club-fog:${login}:${zone}`;
const mem = new Map<string, Uint8Array>();
const dirty = new Set<string>();
let saveT = 0;

function load(login: string, zone: string, n: number): Uint8Array {
  const k = KEY(login, zone);
  let a = mem.get(k);
  if (a && a.length === n) return a;
  a = new Uint8Array(n);
  try {
    const raw = localStorage.getItem(k);
    if (raw) {
      const bin = atob(raw);
      // 1 bit por casilla
      for (let i = 0; i < n; i++) if (bin.charCodeAt(i >> 3) & (1 << (i & 7))) a[i] = 1;
    }
  } catch {
    /* sin almacenamiento: la niebla vive solo en memoria */
  }
  mem.set(k, a);
  return a;
}

function flush(): void {
  saveT = 0;
  for (const k of dirty) {
    const a = mem.get(k);
    if (!a) continue;
    const bytes = new Uint8Array(Math.ceil(a.length / 8));
    for (let i = 0; i < a.length; i++) if (a[i]) bytes[i >> 3] |= 1 << (i & 7);
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    try {
      localStorage.setItem(k, btoa(bin));
    } catch {
      /* lleno o bloqueado: no pasa nada */
    }
  }
  dirty.clear();
}
function later(k: string): void {
  dirty.add(k);
  if (!saveT) saveT = window.setTimeout(flush, 1500);
}

/** Lo que ya se vio de la zona (1 = visto), casilla x + y·w */
export function fogSeen(login: string, zone: string, w: number, d: number): Uint8Array {
  return load(login, zone, w * d);
}

/** Destapa un círculo alrededor de (x, y); devuelve las casillas nuevas */
export function fogReveal(login: string, zone: string, w: number, d: number, x: number, y: number, r: number): number[] {
  const a = load(login, zone, w * d);
  const out: number[] = [];
  for (let dx = -r; dx <= r; dx++)
    for (let dy = -r; dy <= r; dy++) {
      const cx = Math.round(x) + dx;
      const cy = Math.round(y) + dy;
      if (cx < 0 || cy < 0 || cx >= w || cy >= d || dx * dx + dy * dy > r * r) continue;
      const i = cx + cy * w;
      if (a[i]) continue;
      a[i] = 1;
      out.push(i);
    }
  if (out.length) later(KEY(login, zone));
  return out;
}

/** Destapa toda la zona (al subir a un mirador) */
export function fogRevealAll(login: string, zone: string, w: number, d: number): void {
  const a = load(login, zone, w * d);
  if (a.every(Boolean)) return;
  a.fill(1);
  later(KEY(login, zone));
}

/** Qué tanto de la zona ya se vio (0 a 1) */
export function fogPct(login: string, zone: string, w: number, d: number): number {
  const a = load(login, zone, w * d);
  let n = 0;
  for (const v of a) n += v;
  return n / a.length;
}
