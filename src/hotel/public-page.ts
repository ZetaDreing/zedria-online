// Páginas públicas del club (se pueden compartir con un link): el perfil de un
// jugador y los rankings. HTML sencillo, con el mismo estilo de pergamino del juego.

const esc = (s: unknown): string =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fmt = (n: number) => Math.round(n).toLocaleString("es-MX");

export interface PublicProfile {
  login: string;
  name: string;
  title: string | null;
  guild: { name: string; tag: string } | null;
  since: number;
  cls: string | null;
  clv: number;
  combat: number;
  mining: number;
  deepest: number;
  kills: number;
  bosses: string[];
  fish: number;
  farmLv: number;
  titles: number;
  season: { name: string; rank: number | null; n: number };
  pet: string | null;
  online: boolean;
}
export interface PublicRanking {
  season: { name: string; top: Array<{ login: string; name: string; n: number }> };
  guilds: Array<{ name: string; tag: string; lv: number; n: number }>;
  hall: Array<{ name: string; top: Array<{ login: string; name: string; n: number }> }>;
}

const CSS = `
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#2a1a10 radial-gradient(circle at 50% 0,#5a3a22,#2a1a10 70%);font-family:system-ui,sans-serif;color:#2a1a10;display:flex;justify-content:center;padding:24px 12px}
.card{width:min(680px,100%);background:#f2e3c0;border:4px solid #1a1008;box-shadow:inset 0 0 0 3px #c9a874,0 8px 0 rgba(0,0,0,.4);padding:20px 22px}
h1{margin:0;font-size:28px;letter-spacing:.5px}h2{margin:18px 0 6px;font-size:16px;color:#7a2a1e;text-transform:uppercase;letter-spacing:1px}
.tag{display:inline-block;padding:2px 6px;margin-right:6px;background:#f6d36a;border:2px solid #1a1008;font-size:15px}
.title{color:#8a5a12;font-style:italic;margin:2px 0 0}.muted{opacity:.7;font-size:13px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px}
.stat{background:#fff6dc;border:2px solid rgba(58,36,20,.4);padding:8px}.stat b{display:block;font-size:20px}.stat small{opacity:.75}
ol{margin:0;padding-left:28px}li{padding:3px 0;border-bottom:1px dashed rgba(58,36,20,.3)}li span{float:right;font-weight:700}
a{color:#7a2a1e}.on{color:#3f7a2a;font-weight:700}.foot{margin-top:18px;text-align:center;font-size:12px;opacity:.7}
`;

function page(title: string, body: string, desc: string): string {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta name="description" content="${esc(desc)}"><style>${CSS}</style></head><body><main class="card">${body}<p class="foot">Zedria Online · el MMO pixelado de zetadreing · <a href="/club/ranking">Rankings</a></p></main></body></html>`;
}

export function profileHtml(p: PublicProfile): string {
  const since = new Date(p.since).toLocaleDateString("es-MX", { year: "numeric", month: "long", day: "numeric" });
  const body = `
  <h1>${p.guild ? `<span class="tag">${esc(p.guild.tag)}</span>` : ""}${esc(p.name)}</h1>
  ${p.title ? `<p class="title">«${esc(p.title)}»</p>` : ""}
  <p class="muted">@${esc(p.login)} · en el club desde ${esc(since)} · ${p.online ? '<span class="on">conectado ahora</span>' : "desconectado"}${p.guild ? ` · gremio ${esc(p.guild.name)}` : ""}</p>
  <h2>Aventurero</h2>
  <div class="grid">
    <div class="stat"><b>${esc(p.cls ?? "Sin clase")}</b><small>clase · nivel ${p.clv}</small></div>
    <div class="stat"><b>${p.combat}</b><small>nivel de combate</small></div>
    <div class="stat"><b>${p.mining}</b><small>nivel de minería</small></div>
    <div class="stat"><b>${p.deepest}</b><small>piso más hondo</small></div>
    <div class="stat"><b>${fmt(p.kills)}</b><small>monstruos derrotados</small></div>
    <div class="stat"><b>${p.bosses.length}</b><small>jefes distintos vencidos</small></div>
    <div class="stat"><b>${fmt(p.fish)}</b><small>peces pescados</small></div>
    <div class="stat"><b>${p.farmLv}</b><small>nivel de granja</small></div>
    <div class="stat"><b>${p.titles}</b><small>títulos ganados</small></div>
  </div>
  ${p.bosses.length ? `<h2>Jefes vencidos</h2><p>${p.bosses.map(esc).join(" · ")}</p>` : ""}
  <h2>Temporada de ${esc(p.season.name)}</h2>
  <p>${p.season.rank ? `Lugar <b>#${p.season.rank}</b> con ${fmt(p.season.n)} puntos` : "Todavía sin puntos esta temporada"}</p>`;
  return page(`${p.name} · Zedria Online`, body, `${p.name}${p.title ? ` «${p.title}»` : ""}: nivel ${p.combat}, piso ${p.deepest}, ${p.bosses.length} jefes vencidos en el Zedria Online.`);
}

export function rankingHtml(r: PublicRanking): string {
  const li = (l: Array<{ login: string; name: string; n: number }>) => l.map((x) => `<li><a href="/club/perfil/${esc(x.login)}">${esc(x.name)}</a><span>${fmt(x.n)}</span></li>`).join("");
  const body = `
  <h1>Rankings de Zedria Online</h1>
  <h2>Temporada de ${esc(r.season.name)}</h2>
  ${r.season.top.length ? `<ol>${li(r.season.top)}</ol>` : '<p class="muted">Todavía nadie tiene puntos este mes.</p>'}
  <h2>Gremios</h2>
  ${r.guilds.length ? `<ol>${r.guilds.map((g) => `<li><span class="tag">${esc(g.tag)}</span>${esc(g.name)}<span>nivel ${g.lv} · ${g.n} miembros</span></li>`).join("")}</ol>` : '<p class="muted">Todavía no hay gremios.</p>'}
  ${r.hall.length ? `<h2>Salón de la fama</h2>${r.hall.map((h) => `<p><b>${esc(h.name)}:</b> ${h.top.map((x, i) => `${i + 1}. <a href="/club/perfil/${esc(x.login)}">${esc(x.name)}</a>`).join(" · ")}</p>`).join("")}` : ""}`;
  return page("Rankings · Zedria Online", body, "Los mejores aventureros y gremios de Zedria Online.");
}

export function notFoundHtml(): string {
  return page("No encontrado · Zedria Online", `<h1>No encontramos ese perfil</h1><p>Puede que el usuario no exista o que haya escondido su perfil.</p>`, "Perfil no encontrado");
}
