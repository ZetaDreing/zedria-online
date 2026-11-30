// Servidor de Zedria Online (Cloudflare Workers, plan gratuito).
//
// 1) Inicio de sesión: Kick exige client_secret para cambiar el código por un
//    token, y ese secreto no puede ir en una página pública. Aquí se guarda y
//    se firma una sesión (también para Twitch).
// 2) El mundo: todos los cuartos, la mina, el banco de Rupias… viven en un
//    Durable Object (hotel.ts, lógica en src/hotel/hotel-core.ts).
//
// Variables (Settings → Variables and Secrets, o `npx wrangler secret put`):
//   ALLOWED_ORIGIN      dirección de la página del juego          (en wrangler.jsonc)
//   KICK_CLIENT_ID      Client ID de tu app de Kick               (texto)
//   KICK_CLIENT_SECRET  Client Secret de tu app de Kick           (secreto)
//   SESSION_SECRET      texto largo y aleatorio                    (secreto)
//   HOST_KEY            la clave de la app de admin de Zedria      (secreto)
//
// Rutas:
//   GET  /config                     → { kickClientId }
//   POST /kick/exchange   { code, code_verifier, redirect_uri } → { login, name, avatar, session }
//   POST /twitch/verify   { access_token } → { login, name, session }
//   POST /session/check   { session } → { valid, login, platform }
//   POST /check           { key }  ¿la clave de la app de admin coincide con HOST_KEY?
//   GET  /hotel?session=…            WebSocket del juego (jugador)
//   GET  /hotel?role=host&key=…      WebSocket de la app de admin (ajustes y administración)
//   GET  /hotel/backup?key=…         respaldo completo de los datos (JSON)
//   GET  /hotel/art/<nombre>.png     arte subido desde la app de admin
//   GET  /club/…                     perfil público de un jugador y rankings

import { verifySession, signSession } from "./session";
export { Hotel } from "./hotel";

export interface Env {
  ALLOWED_ORIGIN: string;
  KICK_CLIENT_ID?: string;
  KICK_CLIENT_SECRET?: string;
  SESSION_SECRET: string;
  HOST_KEY?: string;
  TWITCH_CLIENT_ID?: string;
  HOTEL: DurableObjectNamespace;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const world = () => env.HOTEL.get(env.HOTEL.idFromName("main"));

    // ¿La clave de la app de admin coincide con HOST_KEY? (solo dice sí o no)
    if (url.pathname === "/check") {
      const open = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: open });
      let key = "";
      try {
        key = String(((await request.json()) as { key?: unknown }).key ?? "");
      } catch {
        /* sin cuerpo */
      }
      const hostKey = !env.HOST_KEY ? "missing" : sameText(key, env.HOST_KEY) ? "ok" : "wrong";
      return new Response(JSON.stringify({ zedria: true, hostKey }), { headers: { ...open, "Content-Type": "application/json" } });
    }

    // Respaldo completo (solo la app de admin; la clave es la que protege)
    if (url.pathname === "/hotel/backup" && request.method === "GET") {
      const open = { "Access-Control-Allow-Origin": "*" };
      if (!env.HOST_KEY || !sameText(url.searchParams.get("key") ?? "", env.HOST_KEY)) return new Response("Clave incorrecta", { status: 403, headers: open });
      const r = await world().fetch(new Request(request.url, { method: "GET", headers: { "x-role": "host" } }));
      return new Response(r.body, { status: r.status, headers: { ...Object.fromEntries(r.headers), ...open } });
    }

    // Arte que subió el streamer y páginas públicas (perfil y rankings)
    if ((url.pathname.startsWith("/hotel/art/") || url.pathname.startsWith("/club/")) && (request.method === "GET" || request.method === "HEAD")) {
      return world().fetch(new Request(request.url, { method: "GET" }));
    }

    // WebSocket del juego
    if (url.pathname === "/hotel") {
      if (request.headers.get("Upgrade") !== "websocket") return new Response("Se esperaba un WebSocket", { status: 426 });
      const headers = new Headers(request.headers);
      const hr = url.searchParams.get("role");
      if (hr === "host") {
        if (!env.HOST_KEY || !sameText(url.searchParams.get("key") ?? "", env.HOST_KEY)) return new Response("Clave de la app incorrecta", { status: 403 });
        headers.set("x-role", "host");
        headers.set("x-login", "__host__");
        headers.set("x-name", "Streamer");
      } else {
        const s = await verifySession(env.SESSION_SECRET, url.searchParams.get("session"));
        if (!s) return new Response("Sesión no válida: vuelve a iniciar sesión", { status: 401 });
        headers.set("x-role", "player");
        headers.set("x-platform", s.p);
        headers.set("x-login", s.login.toLowerCase());
        headers.set("x-name", encodeURIComponent(s.name || s.login));
      }
      return world().fetch(new Request(request.url, { headers, method: "GET" }));
    }

    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);
    const okOrigin = allowed.includes(origin);
    const cors: Record<string, string> = {
      "Access-Control-Allow-Origin": okOrigin ? origin : allowed[0] || "null",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    };
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (!okOrigin) return json({ error: "origin" }, 403);

    try {
      if (request.method === "GET" && url.pathname === "/config") {
        return json({ kickClientId: env.KICK_CLIENT_ID || null });
      }

      if (request.method === "POST" && url.pathname === "/kick/exchange") {
        const { code, code_verifier, redirect_uri } = (await request.json()) as Record<string, string>;
        if (!code || !code_verifier || !redirect_uri) return json({ error: "faltan datos" }, 400);
        if (!allowed.some((o) => redirect_uri.startsWith(o + "/"))) return json({ error: "redirect" }, 400);
        const tokenRes = await fetch("https://id.kick.com/oauth/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            client_id: env.KICK_CLIENT_ID ?? "",
            client_secret: env.KICK_CLIENT_SECRET ?? "",
            redirect_uri,
            code_verifier,
            code,
          }),
        });
        if (!tokenRes.ok) return json({ error: "kick-token", detail: await tokenRes.text() }, 401);
        const { access_token } = (await tokenRes.json()) as { access_token: string };
        const userRes = await fetch("https://api.kick.com/public/v1/users", {
          headers: { Authorization: `Bearer ${access_token}`, Accept: "application/json" },
        });
        fetch("https://id.kick.com/oauth/revoke?" + new URLSearchParams({ token: access_token, token_hint_type: "access_token" }), { method: "POST" }).catch(() => {});
        if (!userRes.ok) return json({ error: "kick-user" }, 401);
        const user = ((await userRes.json()) as { data?: Array<{ name: string; user_id: number; profile_picture?: string }> }).data?.[0];
        if (!user?.name) return json({ error: "kick-user" }, 401);
        const login = String(user.name).toLowerCase();
        const session = await signSession(env.SESSION_SECRET, { p: "kick", login, name: user.name, uid: String(user.user_id ?? "") });
        return json({ login, name: user.name, avatar: user.profile_picture || null, session });
      }

      if (request.method === "POST" && url.pathname === "/twitch/verify") {
        const { access_token } = (await request.json()) as Record<string, string>;
        if (!access_token) return json({ error: "faltan datos" }, 400);
        const v = await fetch("https://id.twitch.tv/oauth2/validate", { headers: { Authorization: `OAuth ${access_token}` } });
        if (!v.ok) return json({ error: "twitch-token" }, 401);
        const info = (await v.json()) as { login: string; user_id: string; client_id: string };
        if (env.TWITCH_CLIENT_ID && info.client_id !== env.TWITCH_CLIENT_ID) return json({ error: "twitch-client" }, 401);
        const login = String(info.login).toLowerCase();
        const session = await signSession(env.SESSION_SECRET, { p: "twitch", login, name: info.login, uid: String(info.user_id ?? "") });
        return json({ login, name: info.login, session });
      }

      if (request.method === "POST" && url.pathname === "/session/check") {
        const { session } = (await request.json()) as Record<string, string>;
        const s = await verifySession(env.SESSION_SECRET, session);
        return json(s ? { valid: true, login: s.login, platform: s.p } : { valid: false });
      }

      return json({ error: "not-found" }, 404);
    } catch (e) {
      // El detalle se queda en los registros del Worker, no se manda al navegador
      console.error(e);
      return json({ error: "server" }, 500);
    }
  },
};

/** Compara sin delatar por el tiempo cuántos caracteres coinciden */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
