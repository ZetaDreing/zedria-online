// Inicio de sesión de Zedria Online con Twitch o Kick.
//
// Twitch: mismo flujo que la app (implicit grant, sin secreto), todo en el
//   navegador. Solo se pide quién eres (sin permisos).
// Kick: exige client_secret para cambiar el código por un token, así que
//   ese paso lo hace un Worker de Cloudflare (gratis) que guarda el secreto.
//   La página nunca ve el secreto.
//
// La sesión se guarda en este navegador. Si hay Worker, además devuelve una
// sesión firmada que servirá para las batallas (el servidor puede comprobarla).

import type { GameAuth as AlbumAuth } from "./config";

export type AuthPlatform = "twitch" | "kick";

/** Lo lanza la página cuando el servidor dice que la sesión ya no vale */
export const SESSION_CLOSED_EVENT = "zedria-session-closed";

export interface AlbumSession {
  platform: AuthPlatform;
  /** Usuario del chat (minúsculas): es la llave de la colección */
  login: string;
  name: string;
  avatar: string | null;
  /** Sesión firmada por el Worker (para acciones futuras) */
  token: string | null;
  at: number;
}

const KEY = "zedria-session";
const PENDING = "zedria-login-pending";

/** URL a la que vuelven Twitch y Kick (la página sin parámetros) */
export function redirectUri(): string {
  return `${location.origin}${location.pathname.replace(/index\.html$/, "")}`;
}

export function loadSession(): AlbumSession | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as AlbumSession;
    return s?.login ? s : null;
  } catch {
    return null;
  }
}

function saveSession(s: AlbumSession | null): void {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* modo privado: la sesión dura lo que la pestaña */
  }
}

export function logout(): void {
  saveSession(null);
}

function randomString(bytes = 32): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

interface Pending {
  platform: AuthPlatform;
  state: string;
  verifier?: string;
  /** A qué carpeta volver después */
  back: string | null;
}

function setPending(p: Pending): void {
  try {
    sessionStorage.setItem(PENDING, JSON.stringify(p));
  } catch {
    /* sin almacenamiento no se puede verificar el state */
  }
}

function takePending(): Pending | null {
  try {
    const raw = sessionStorage.getItem(PENDING);
    sessionStorage.removeItem(PENDING);
    return raw ? (JSON.parse(raw) as Pending) : null;
  } catch {
    return null;
  }
}

// ── Twitch ──

export function startTwitch(auth: AlbumAuth, back: string | null): void {
  const state = randomString(16);
  setPending({ platform: "twitch", state, back });
  const url = new URL("https://id.twitch.tv/oauth2/authorize");
  url.searchParams.set("client_id", auth.twitchClientId);
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("response_type", "token");
  url.searchParams.set("scope", "");
  url.searchParams.set("state", state);
  location.assign(url.toString());
}

async function finishTwitch(auth: AlbumAuth, accessToken: string): Promise<AlbumSession> {
  const v = await fetch("https://id.twitch.tv/oauth2/validate", { headers: { Authorization: `OAuth ${accessToken}` } });
  if (!v.ok) throw new Error("Twitch no aceptó el inicio de sesión. Inténtalo otra vez.");
  const info = (await v.json()) as { login: string; user_id: string };
  let name = info.login;
  let avatar: string | null = null;
  try {
    const u = await fetch(`https://api.twitch.tv/helix/users?id=${encodeURIComponent(info.user_id)}`, {
      headers: { Authorization: `Bearer ${accessToken}`, "Client-Id": auth.twitchClientId },
    });
    if (u.ok) {
      const d = ((await u.json()) as { data?: Array<{ display_name: string; profile_image_url: string }> }).data?.[0];
      if (d) {
        name = d.display_name || name;
        avatar = d.profile_image_url || null;
      }
    }
  } catch {
    /* sin foto no pasa nada */
  }
  // Con Worker, la sesión queda firmada para el futuro
  let token: string | null = null;
  if (auth.workerUrl) {
    try {
      const r = await fetch(`${auth.workerUrl}/twitch/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access_token: accessToken }),
      });
      if (r.ok) token = ((await r.json()) as { session?: string }).session ?? null;
    } catch {
      /* opcional */
    }
  }
  // El token de Twitch ya no se necesita: se revoca
  void fetch("https://id.twitch.tv/oauth2/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `client_id=${encodeURIComponent(auth.twitchClientId)}&token=${encodeURIComponent(accessToken)}`,
  }).catch(() => {});
  return { platform: "twitch", login: info.login.toLowerCase(), name, avatar, token, at: Date.now() };
}

// ── Kick (PKCE; el intercambio lo hace el Worker) ──

async function challengeFor(verifier: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...d)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function startKick(auth: AlbumAuth, back: string | null): Promise<void> {
  if (!auth.workerUrl) throw new Error("El inicio de sesión con Kick aún no está configurado.");
  const cfg = await fetch(`${auth.workerUrl}/config`).then((r) => (r.ok ? (r.json() as Promise<{ kickClientId?: string }>) : null));
  if (!cfg?.kickClientId) throw new Error("El inicio de sesión con Kick aún no está configurado.");
  const state = randomString(16);
  const verifier = randomString(48);
  setPending({ platform: "kick", state, verifier, back });
  const url = new URL("https://id.kick.com/oauth/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", cfg.kickClientId);
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("scope", "user:read");
  url.searchParams.set("code_challenge", await challengeFor(verifier));
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", state);
  location.assign(url.toString());
}

async function finishKick(auth: AlbumAuth, code: string, verifier: string): Promise<AlbumSession> {
  const r = await fetch(`${auth.workerUrl}/kick/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, code_verifier: verifier, redirect_uri: redirectUri() }),
  });
  if (!r.ok) throw new Error("Kick no aceptó el inicio de sesión. Inténtalo otra vez.");
  const d = (await r.json()) as { login: string; name: string; avatar: string | null; session: string | null };
  return { platform: "kick", login: d.login.toLowerCase(), name: d.name || d.login, avatar: d.avatar, token: d.session, at: Date.now() };
}

// ── Vuelta del inicio de sesión ──

export interface RedirectResult {
  session: AlbumSession | null;
  error: string | null;
  back: string | null;
}

/** Si la página se abrió de vuelta de Twitch o Kick, termina el inicio de sesión */
export async function handleRedirect(auth: AlbumAuth | undefined): Promise<RedirectResult | null> {
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const query = new URLSearchParams(location.search);
  const isTwitch = hash.has("access_token") || (hash.has("error") && hash.has("state"));
  const isKick = query.has("code") && query.has("state");
  const isError = query.has("error") && query.has("state");
  if (!isTwitch && !isKick && !isError) return null;

  // Quitar los parámetros de la barra de direcciones
  const clean = new URL(location.href);
  clean.hash = "";
  for (const k of ["code", "state", "error", "error_description", "scope"]) clean.searchParams.delete(k);
  history.replaceState(null, "", clean);

  const pending = takePending();
  const state = isTwitch ? hash.get("state") : query.get("state");
  if (!pending || pending.state !== state) return { session: null, error: "El inicio de sesión expiró. Inténtalo otra vez.", back: null };
  if (!auth) return { session: null, error: "El inicio de sesión no está disponible.", back: pending.back };
  if (hash.has("error") || isError) return { session: null, error: "Cancelaste el inicio de sesión.", back: pending.back };

  try {
    const session =
      pending.platform === "twitch"
        ? await finishTwitch(auth, hash.get("access_token")!)
        : await finishKick(auth, query.get("code")!, pending.verifier ?? "");
    saveSession(session);
    return { session, error: null, back: pending.back };
  } catch (e) {
    return { session: null, error: e instanceof Error ? e.message : "No se pudo iniciar sesión.", back: pending.back };
  }
}
