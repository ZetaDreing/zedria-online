// Comunidad (amigos y gremio) y el mercado entre jugadores.

import { useEffect, useMemo, useState } from "react";
import { ITEM_BY_ID } from "@/hotel/mining";
import type { Rpg } from "./Rpg";
import { play } from "./sounds";

const fmt = (n: number) => Math.round(n).toLocaleString("es-MX");
type Send = (m: Record<string, unknown>) => void;

const RANK_NAME = { lider: "Líder", oficial: "Oficial", miembro: "Miembro" } as const;

// ════════════════════ comunidad: amigos y gremio ════════════════════

export function CommunityPanel({ rpg, send, me, onWhisper, onParty }: { rpg: Rpg; send: Send; me: string; onWhisper: (login: string) => void; onParty: (login: string) => void }) {
  const [tab, setTab] = useState<"friends" | "guild">("friends");
  useEffect(() => {
    send({ t: tab === "friends" ? "fr-get" : "gd-get" });
    if (tab === "guild") send({ t: "gd-list" });
    // Mientras está abierta, se actualiza quién está conectado
    const id = window.setInterval(() => send({ t: tab === "friends" ? "fr-get" : "gd-get" }), 20_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  return (
    <div className="sc">
      <div className="fs-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "friends"} className={tab === "friends" ? "is-on" : ""} onClick={() => (play("click"), setTab("friends"))}>
          Amigos {rpg.friends?.reqs.length ? <em className="mn-pts">{rpg.friends.reqs.length}</em> : null}
        </button>
        <button type="button" role="tab" aria-selected={tab === "guild"} className={tab === "guild" ? "is-on" : ""} onClick={() => (play("click"), setTab("guild"))}>
          Gremio
        </button>
      </div>
      {tab === "friends" ? <Friends rpg={rpg} send={send} onWhisper={onWhisper} onParty={onParty} /> : <GuildTab rpg={rpg} send={send} me={me} onWhisper={onWhisper} />}
    </div>
  );
}

function Friends({ rpg, send, onWhisper, onParty }: { rpg: Rpg; send: Send; onWhisper: (login: string) => void; onParty: (login: string) => void }) {
  const [add, setAdd] = useState("");
  const f = rpg.friends;
  return (
    <div className="sc-body">
      <form
        className="sc-add"
        onSubmit={(e) => {
          e.preventDefault();
          const v = add.trim().replace(/^@/, "").toLowerCase();
          if (!v) return;
          play("click");
          send({ t: "fr-add", to: v });
          setAdd("");
        }}
      >
        <input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Usuario de tu amigo (ej. zetadreing)" aria-label="Agregar amigo" />
        <button type="submit" className="cas-btn is-main">
          Agregar
        </button>
      </form>
      <Referral rpg={rpg} send={send} />
      {f?.reqs.length ? (
        <div className="sc-reqs">
          <h4 className="mn-h">Te quieren agregar</h4>
          {f.reqs.map((r) => (
            <div key={r.login} className="sc-row">
              <span className="sc-row__t">
                <b>{r.name}</b>
                <small>@{r.login}</small>
              </span>
              <button type="button" className="cas-btn is-main" onClick={() => send({ t: "fr-answer", from: r.login, ok: true })}>
                Aceptar
              </button>
              <button type="button" className="cas-btn" onClick={() => send({ t: "fr-answer", from: r.login, ok: false })}>
                No
              </button>
            </div>
          ))}
        </div>
      ) : null}
      <h4 className="mn-h">
        Tus amigos {f ? `· ${f.list.filter((x) => x.on).length} conectados de ${f.list.length}` : ""}
      </h4>
      {!f && <small>Cargando…</small>}
      {f && !f.list.length && <p className="rp-desc">Todavía no tienes amigos agregados. Agrégalos por su usuario o desde su tarjeta (toca su avatar).</p>}
      {f?.list.map((x) => (
        <div key={x.login} className={`sc-row ${x.on ? "" : "is-off"}`}>
          <i className={`sc-dot ${x.on ? "is-on" : ""}`} />
          <span className="sc-row__t">
            <b>{x.name}</b>
            <small>{x.on ? x.where ?? "Conectado" : "Desconectado"}</small>
          </span>
          {x.on && (
            <>
              <button type="button" className="cas-btn" onClick={() => onWhisper(x.login)} title="Mensaje privado">
                Susurrar
              </button>
              <button type="button" className="cas-btn" onClick={() => onParty(x.login)} title="Invitar a tu grupo">
                Grupo
              </button>
            </>
          )}
          <button type="button" className="cas-btn sc-del" onClick={() => window.confirm(`¿Quitar a ${x.name} de tus amigos?`) && send({ t: "fr-del", to: x.login })} title="Quitar de tus amigos">
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

function GuildTab({ rpg, send, me, onWhisper }: { rpg: Rpg; send: Send; me: string; onWhisper: (login: string) => void }) {
  const g = rpg.guild?.g ?? null;
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [inv, setInv] = useState("");
  const [motd, setMotd] = useState<string | null>(null);
  const [say, setSay] = useState("");
  if (!rpg.guild) return <small>Cargando…</small>;
  if (!g)
    return (
      <div className="sc-body">
        <p className="rp-desc" style={{ textAlign: "left" }}>
          Un gremio es tu grupo permanente: chat propio, etiqueta junto a tu nombre y puntos que suben con lo que hacen sus miembros (jefes, cofres, acertijos…). Hasta 30 miembros.
        </p>
        <form
          className="sc-create"
          onSubmit={(e) => {
            e.preventDefault();
            play("click");
            send({ t: "gd-create", name: name.trim(), tag: tag.trim() });
          }}
        >
          <h4 className="mn-h">Fundar un gremio · {fmt(rpg.guild.price)} Rupias</h4>
          <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Nombre del gremio" />
          <input value={tag} maxLength={4} onChange={(e) => setTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="Etiqueta (2 a 4 letras)" />
          <button type="submit" className="cas-btn is-main" disabled={name.trim().length < 3 || tag.length < 2}>
            Fundar
          </button>
        </form>
        <h4 className="mn-h">Gremios del club</h4>
        {!rpg.glist?.length && <small>Todavía no hay gremios: ¡funda el primero!</small>}
        {rpg.glist?.map((x, i) => (
          <div key={x.id} className="sc-row">
            <b className="sc-rank">{i + 1}</b>
            <span className="sc-row__t">
              <b>
                [{x.tag}] {x.name}
              </b>
              <small>
                Nivel {x.lv} · {x.n} miembros
              </small>
            </span>
          </div>
        ))}
        <small className="rp-desc">Para entrar a uno, pídele a su líder u oficiales que te inviten.</small>
      </div>
    );
  const my = g.members.find((x) => x.login === me)?.r ?? "miembro";
  const boss = my === "lider" || my === "oficial";
  const prev = (g.lv - 1) ** 2 * 500;
  return (
    <div className="sc-body">
      <div className="sc-ghead">
        <span className="sc-gtag">{g.tag}</span>
        <span className="sc-row__t">
          <b>{g.name}</b>
          <small>
            Nivel {g.lv} · {g.members.length}/{g.max} miembros · tú: {RANK_NAME[my]}
          </small>
          <span className="mn-prog">
            <i style={{ width: `${Math.min(100, ((g.xp - prev) / Math.max(1, g.next - prev)) * 100)}%` }} />
          </span>
        </span>
      </div>
      <div className="sc-motd">
        {motd === null ? (
          <>
            <p>«{g.motd}»</p>
            {boss && (
              <button type="button" className="ht-link" onClick={() => setMotd(g.motd)}>
                Cambiar mensaje
              </button>
            )}
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send({ t: "gd-motd", text: motd });
              setMotd(null);
            }}
          >
            <input value={motd} maxLength={140} onChange={(e) => setMotd(e.target.value)} autoFocus />
            <button type="submit" className="cas-btn is-main">
              Guardar
            </button>
          </form>
        )}
      </div>
      <h4 className="mn-h">Chat del gremio · también puedes escribir «/g mensaje» en el chat</h4>
      <div className="sc-chat">
        {rpg.gchat.length === 0 && <small>Nadie ha escrito todavía.</small>}
        {rpg.gchat.slice(-30).map((m, i) => (
          <p key={`${m.at}-${i}`}>
            <b>{m.fromName}:</b> {m.text}
          </p>
        ))}
      </div>
      <form
        className="sc-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!say.trim()) return;
          send({ t: "gd-chat", text: say.trim() });
          setSay("");
        }}
      >
        <input value={say} onChange={(e) => setSay(e.target.value)} placeholder="Escribe al gremio…" maxLength={200} />
        <button type="submit" className="cas-btn is-main">
          Enviar
        </button>
      </form>
      <h4 className="mn-h">Miembros</h4>
      {g.members.map((x) => (
        <div key={x.login} className={`sc-row ${x.on ? "" : "is-off"}`}>
          <i className={`sc-dot ${x.on ? "is-on" : ""}`} />
          <span className="sc-row__t">
            <b>
              {x.r === "lider" ? "👑 " : ""}
              {x.name}
            </b>
            <small>
              {RANK_NAME[x.r]} · {x.on ? x.where ?? "Conectado" : "Desconectado"}
            </small>
          </span>
          {x.on && x.login !== me && (
            <button type="button" className="cas-btn" onClick={() => onWhisper(x.login)}>
              Susurrar
            </button>
          )}
          {my === "lider" && x.login !== me && (
            <select
              className="sc-sel"
              value=""
              onChange={(e) => {
                const v = e.target.value;
                if (v === "kick") window.confirm(`¿Sacar a ${x.name} del gremio?`) && send({ t: "gd-kick", to: x.login });
                else if (v === "lider") window.confirm(`¿Darle el liderazgo a ${x.name}? Tú quedas como oficial.`) && send({ t: "gd-rank", to: x.login, r: "lider" });
                else if (v) send({ t: "gd-rank", to: x.login, r: v });
              }}
            >
              <option value="">Rango…</option>
              {x.r !== "oficial" && <option value="oficial">Hacer oficial</option>}
              {x.r !== "miembro" && <option value="miembro">Hacer miembro</option>}
              <option value="lider">Darle el liderazgo</option>
              <option value="kick">Sacar del gremio</option>
            </select>
          )}
          {my === "oficial" && x.r === "miembro" && (
            <button type="button" className="cas-btn sc-del" onClick={() => window.confirm(`¿Sacar a ${x.name} del gremio?`) && send({ t: "gd-kick", to: x.login })}>
              ✕
            </button>
          )}
        </div>
      ))}
      {boss && (
        <form
          className="sc-add"
          onSubmit={(e) => {
            e.preventDefault();
            const v = inv.trim().replace(/^@/, "").toLowerCase();
            if (!v) return;
            send({ t: "gd-invite", to: v });
            setInv("");
          }}
        >
          <input value={inv} onChange={(e) => setInv(e.target.value)} placeholder="Invitar por usuario (tiene que estar conectado)" />
          <button type="submit" className="cas-btn is-main">
            Invitar
          </button>
        </form>
      )}
      <button type="button" className="cas-btn sc-leave" onClick={() => window.confirm(my === "lider" ? "¿Salir del gremio? El liderazgo pasa a otro miembro." : "¿Salir del gremio?") && send({ t: "gd-leave" })}>
        Salir del gremio
      </button>
    </div>
  );
}

// ════════════════════ mercado ════════════════════

export function MarketPanel({ rpg, send, cur, balance, me: myLogin }: { rpg: Rpg; send: Send; cur: string; balance: number | null; me: string }) {
  const [tab, setTab] = useState<"buy" | "sell" | "mine">("buy");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [n, setN] = useState(1);
  const [price, setPrice] = useState("");
  useEffect(() => {
    send({ t: "mk-get" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  const mk = rpg.market;
  const me = rpg.me;
  const needle = q.trim().toLowerCase();
  const list = useMemo(() => (mk?.list ?? []).filter((x) => !needle || (ITEM_BY_ID[x.item]?.name.toLowerCase() ?? "").includes(needle)), [mk, needle]);
  const bag = Object.entries(me?.bag ?? {}).filter(([id, k]) => ITEM_BY_ID[id] && k > 0);
  const it = sel ? ITEM_BY_ID[sel] : null;
  const have = sel ? me?.bag[sel] ?? 0 : 0;
  return (
    <div className="sc mk">
      <div className="fs-tabs" role="tablist">
        {(
          [
            ["buy", "Comprar"],
            ["sell", "Vender"],
            ["mine", `Mis ventas${mk?.mine.length ? ` (${mk.mine.length})` : ""}`],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => (play("click"), setTab(id))}>
            {label}
          </button>
        ))}
      </div>
      {!mk && <small>Cargando el mercado…</small>}
      {mk && tab === "buy" && (
        <div className="sc-body">
          <input className="iv-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar (ej. rubí, poción, barra de oro…)" />
          {list.length === 0 && <p className="rp-desc">{needle ? "Nadie vende eso ahora." : "Todavía nadie vende nada. ¡Sé el primero!"}</p>}
          {list.map((x) => {
            const d = ITEM_BY_ID[x.item];
            const mine = x.s === myLogin;
            return (
              <div key={x.id} className="mk-row">
                <span className="rp-emo">{d?.emoji}</span>
                <span className="sc-row__t">
                  <b>
                    {x.n}× {d?.name}
                  </b>
                  <small>
                    {fmt(x.price / x.n)} c/u · vende {x.sn} · la herrería paga {fmt(d?.price ?? 0)} c/u
                  </small>
                </span>
                <button type="button" className="cas-btn is-main" disabled={mine || (balance !== null && balance < x.price)} onClick={() => window.confirm(`¿Comprar ${x.n}× ${d?.name} por ${fmt(x.price)} ${cur}?`) && send({ t: "mk-buy", id: x.id })}>
                  {mine ? "Tuyo" : `${fmt(x.price)} ${cur}`}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {mk && tab === "sell" && (
        <div className="sc-body">
          <p className="rp-desc" style={{ textAlign: "left" }}>
            Lo que pones a la venta sale de tu mochila mientras está en el mercado ({mk.days} días como máximo; si nadie lo compra, regresa). Al venderse te llega el precio menos {mk.fee}% de comisión. Máximo {mk.max} ventas a la vez.
          </p>
          <div className="iv-grid mk-bag">
            {bag.map(([id, k]) => (
              <button key={id} type="button" className={`iv-slot ${sel === id ? "is-sel" : ""}`} onClick={() => (setSel(id), setN(Math.min(k, n || 1)), setPrice(String(Math.max(1, (ITEM_BY_ID[id]?.price ?? 1) * 2 * Math.min(k, n || 1)))))} title={ITEM_BY_ID[id]?.name}>
                <span className="rp-emo">{ITEM_BY_ID[id]?.emoji}</span>
                {k > 1 && <b className="iv-slot__n">{k}</b>}
              </button>
            ))}
            {bag.length === 0 && <small>Tu mochila está vacía.</small>}
          </div>
          {it && (
            <form
              className="mk-sell"
              onSubmit={(e) => {
                e.preventDefault();
                play("coin");
                send({ t: "mk-sell", item: sel, n, price: Number(price) });
                setSel(null);
              }}
            >
              <b>
                {it.emoji} {it.name}
              </b>
              <label>
                Cantidad
                <input type="number" min={1} max={have} value={n} onChange={(e) => setN(Math.max(1, Math.min(have, Math.floor(Number(e.target.value) || 1))))} />
              </label>
              <label>
                Precio total
                <input type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))} />
              </label>
              <small>
                {Number(price) > 0 ? `${fmt(Number(price) / n)} c/u · recibes ${fmt(Number(price) - Math.ceil((Number(price) * mk.fee) / 100))}` : ""}
              </small>
              <button type="submit" className="cas-btn is-main" disabled={!(Number(price) > 0)}>
                Poner a la venta
              </button>
            </form>
          )}
        </div>
      )}
      {mk && tab === "mine" && (
        <div className="sc-body">
          {mk.mine.length === 0 && <p className="rp-desc">No tienes nada a la venta.</p>}
          {mk.mine.map((x) => (
            <div key={x.id} className="mk-row">
              <span className="rp-emo">{ITEM_BY_ID[x.item]?.emoji}</span>
              <span className="sc-row__t">
                <b>
                  {x.n}× {ITEM_BY_ID[x.item]?.name}
                </b>
                <small>
                  {fmt(x.price)} {cur}
                  {x.old ? " · venció (regresa a tu mochila cuando tengas lugar)" : ` · quedan ${Math.max(1, Math.ceil((mk.days * 86400_000 - (Date.now() - x.at)) / 86400_000))} días`}
                </small>
              </span>
              <button type="button" className="cas-btn" onClick={() => send({ t: "mk-cancel", id: x.id })}>
                Quitar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ════════════════════ temporada (ranking del mes) ════════════════════

const PTS_NAME: Record<string, string> = { kill: "monstruo", floor: "piso nuevo", chest: "cofre", puzzle: "acertijo", boss: "jefe", fish: "pez", harvest: "cosecha", explore: "lugar nuevo" };

export function SeasonPanel({ rpg, send, me, cur, publicBase }: { rpg: Rpg; send: Send; me: string; cur: string; publicBase: string }) {
  useEffect(() => {
    send({ t: "ss-get" });
    const id = window.setInterval(() => send({ t: "ss-get" }), 30_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const s = rpg.season;
  if (!s) return <small>Cargando la temporada…</small>;
  const days = Math.max(0, Math.ceil(s.endsIn / 86400_000));
  return (
    <div className="sc">
      <div className="sc-ghead">
        <span className="sc-gtag">🏆</span>
        <span className="sc-row__t">
          <b>Temporada de {s.name}</b>
          <small>
            Termina en {days} día{days === 1 ? "" : "s"} · {s.players} jugadores con puntos
          </small>
        </span>
        <span className="sc-row__t" style={{ textAlign: "right", flex: "none" }}>
          <b>{s.me.rank ? `#${s.me.rank}` : "—"}</b>
          <small>{fmt(s.me.n)} pts</small>
        </span>
      </div>
      <p className="rp-desc" style={{ textAlign: "left" }}>
        Premios al cerrar el mes: 1.º {fmt(s.prizes[0])} {cur} y el título «Campeón de temporada», 2.º y 3.º {fmt(s.prizes[1])} y «Héroe de temporada», del 4.º al 10.º {fmt(s.prizes[3])}. Puntos:{" "}
        {Object.entries(s.pts)
          .map(([k, v]) => `${PTS_NAME[k] ?? k} ${v}`)
          .join(" · ")}
        , misión diaria 15, semanal 60.
      </p>
      <div className="sc-body">
        {s.top.length === 0 && <small>Todavía nadie tiene puntos este mes.</small>}
        {s.top.map((x, i) => (
          <div key={x.login} className={`sc-row ${x.login === me ? "is-me" : ""}`}>
            <b className="sc-rank">{i + 1}</b>
            <span className="sc-row__t">
              <b>{x.name}</b>
            </span>
            <b>{fmt(x.n)}</b>
          </div>
        ))}
        {s.hall.length > 0 && (
          <>
            <h4 className="mn-h">Salón de la fama</h4>
            {s.hall.map((h) => (
              <p key={h.name} className="rp-desc" style={{ textAlign: "left" }}>
                <b>{h.name}:</b> {h.top.map((x, i) => `${i + 1}. ${x.name}`).join(" · ")}
              </p>
            ))}
          </>
        )}
      </div>
      <a className="ht-link" href={`${publicBase}/club/ranking`} target="_blank" rel="noreferrer">
        Ver los rankings en la web (para compartir)
      </a>
    </div>
  );
}

/** Invitar amigos al club (y decir quién te invitó a ti) */
function Referral({ rpg, send }: { rpg: Rpg; send: Send }) {
  const [code, setCode] = useState("");
  const r = rpg.ref;
  if (!r) return null;
  return (
    <div className="sc-ref">
      <b>🎁 Invita a tus amigos al club</b>
      <small>
        Diles que pongan tu usuario como «quién me invitó». Cuando terminen el tutorial, los dos ganan {fmt(r.pay)} Rupias. Has invitado a {r.n}
        {r.n >= 3 ? " (¡ya tienes el título «Padrino»!)" : " (con 3 ganas el título «Padrino»)"}.
      </small>
      {r.by && <small>Te invitó: @{r.by}</small>}
      {r.can && (
        <form
          className="sc-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) send({ t: "ref-set", code: code.trim() });
          }}
        >
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder={`¿Quién te invitó? (sus primeros ${r.days} días)`} />
          <button type="submit" className="cas-btn is-main">
            Listo
          </button>
        </form>
      )}
    </div>
  );
}
