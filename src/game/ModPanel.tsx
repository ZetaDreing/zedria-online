/**
 * Moderación dentro del club (solo el equipo: administradores y moderadores).
 * Los roles los reparte el streamer desde la app (Zedria Online → Moderación).
 */
import { useEffect, useState } from "react";
import { ACT_RANK, MOD_TIMES, ROLE_NAME, fmtMins, rankOf, type ModAct, type ModView, type StaffRole } from "@/hotel/moderation";
import { Shell } from "./Casino";
import { play } from "./sounds";

type Send = (m: Record<string, unknown>) => void;

const can = (role: StaffRole | null, act: ModAct) => rankOf(role) >= ACT_RANK[act];
const until = (t: number) => (t ? new Date(t).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "para siempre");

/** Botones del equipo en la tarjeta de alguien */
export function ModActions({ login, name, role, targetRole, view, send }: { login: string; name: string; role: StaffRole | null; targetRole: StaffRole | null; view: ModView | null; send: Send }) {
  const [mins, setMins] = useState(10);
  const [sec, setSec] = useState(30);
  const [reason, setReason] = useState("");
  const [sure, setSure] = useState(false);
  if (!role) return null;
  if (rankOf(targetRole) >= rankOf(role))
    return (
      <div className="md-card">
        <b className="md-card__t">🛡️ Equipo</b>
        <p className="cas-help">
          {name} es {ROLE_NAME[targetRole!]}: no puedes sancionarle.
        </p>
      </div>
    );
  const act = (a: ModAct, extra: Record<string, unknown> = {}) => (play("click"), send({ t: "mod", act: a, login, ...extra }));
  const muted = view?.mutes.some((m) => m.login === login);
  const vmuted = view?.vmutes.some((m) => m.login === login);
  const cooled = view?.cools.some((m) => m.login === login);
  return (
    <div className="md-card">
      <b className="md-card__t">🛡️ Moderar a {name}</b>
      <small className="md-card__hint">Silenciar el micro vale en todo el club: karaoke, mina y cualquier sala con voz.</small>
      <div className="md-times" role="radiogroup" aria-label="Por cuánto tiempo">
        {MOD_TIMES.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mins === m} className={mins === m ? "is-on" : ""} onClick={() => setMins(m)}>
            {fmtMins(m)}
          </button>
        ))}
      </div>
      <div className="md-grid">
        {muted ? (
          <button type="button" className="cas-btn" onClick={() => act("unmute")}>
            💬 Devolver chat
          </button>
        ) : (
          <button type="button" className="cas-btn" onClick={() => act("mute", { minutes: mins })}>
            🤐 Silenciar chat
          </button>
        )}
        {vmuted ? (
          <button type="button" className="cas-btn" onClick={() => act("vunmute")}>
            🎙️ Devolver micro
          </button>
        ) : (
          <button type="button" className="cas-btn" onClick={() => act("vmute", { minutes: mins })}>
            🔇 Silenciar micro
          </button>
        )}
        {cooled ? (
          <button type="button" className="cas-btn" onClick={() => act("uncool")}>
            ⏱️ Quitar enfriamiento
          </button>
        ) : (
          <span className="md-cool">
            <button type="button" className="cas-btn" onClick={() => act("cool", { minutes: mins, sec })}>
              ⏱️ Enfriar
            </button>
            <select value={sec} onChange={(e) => setSec(Number(e.target.value))} aria-label="Un mensaje cada">
              {[10, 30, 60, 120, 300].map((s) => (
                <option key={s} value={s}>
                  1 cada {s} s
                </option>
              ))}
            </select>
          </span>
        )}
        <button type="button" className="cas-btn" onClick={() => act("kick")}>
          🚪 Sacar de la sala
        </button>
      </div>
      {can(role, "ban") && (
        <div className="md-ban">
          <input className="ky-input" placeholder="Motivo (opcional)" value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} />
          {!sure ? (
            <button type="button" className="cas-btn is-danger" onClick={() => setSure(true)}>
              ⛔ Banear…
            </button>
          ) : (
            <span className="md-ban__sure">
              <button type="button" className="cas-btn is-danger" onClick={() => (act("ban", { minutes: mins, reason }), setSure(false))}>
                {fmtMins(mins)}
              </button>
              <button type="button" className="cas-btn is-danger" onClick={() => (act("ban", { minutes: 0, reason }), setSure(false))}>
                Para siempre
              </button>
              <button type="button" className="cas-btn" onClick={() => setSure(false)}>
                No
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** Ventana del equipo: reglas para todos, sanciones vigentes y registro */
export function ModPanel({ view, role, send, onClose }: { view: ModView | null; role: StaffRole; send: Send; onClose: () => void }) {
  const [tab, setTab] = useState<"club" | "people" | "list" | "log">("club");
  const [who, setWho] = useState("");
  const [text, setText] = useState("");
  const [slow, setSlow] = useState(view?.slowSec || 10);
  useEffect(() => {
    send({ t: "mod-view" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const act = (a: ModAct, extra: Record<string, unknown> = {}) => (play("click"), send({ t: "mod", act: a, ...extra }));
  const v = view;
  const isAdmin = can(role, "voiceoff");
  const target = who.trim().toLowerCase().replace(/^@/, "");
  const staffRole = (l: string) => v?.staff.find((x) => x.login === l)?.role ?? null;
  return (
    <Shell title="🛡️ Moderación" sub={`Eres ${ROLE_NAME[role]} del club`} onClose={onClose} wide>
      <div className="fs-tabs" role="tablist">
        {(
          [
            ["club", "🏠 Todo el club"],
            ["people", "👤 Una persona"],
            ["list", `📋 Sanciones (${(v?.mutes.length ?? 0) + (v?.vmutes.length ?? 0) + (v?.cools.length ?? 0) + (v?.bans.length ?? 0)})`],
            ["log", "📜 Registro"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => (play("click"), setTab(id))}>
            {label}
          </button>
        ))}
      </div>

      {tab === "club" && (
        <div className="md-sec">
          <div className="md-row">
            <div>
              <b>Micrófonos de todos</b>
              <small>{v?.voiceOff ? "Apagados en todo el club (karaoke y mina): solo el equipo puede hablar" : "Prendidos: cada quien usa el suyo"}</small>
            </div>
            <button type="button" className={`cas-btn ${v?.voiceOff ? "is-main" : "is-danger"}`} disabled={!isAdmin} onClick={() => act("voiceoff", { on: !v?.voiceOff })} title={isAdmin ? "" : "Solo administradores"}>
              {v?.voiceOff ? "🎙️ Prender" : "🔇 Apagar todos"}
            </button>
          </div>
          <div className="md-row">
            <div>
              <b>Modo lento del chat</b>
              <small>{v?.slowSec ? `Un mensaje cada ${v.slowSec} s (el equipo no)` : "Apagado"}</small>
            </div>
            <span className="md-inline">
              <select value={slow} onChange={(e) => setSlow(Number(e.target.value))} disabled={!isAdmin}>
                {[5, 10, 30, 60, 120].map((s) => (
                  <option key={s} value={s}>
                    {s} s
                  </option>
                ))}
              </select>
              <button type="button" className="cas-btn" disabled={!isAdmin} onClick={() => act("slow", { sec: slow })}>
                Poner
              </button>
              {!!v?.slowSec && (
                <button type="button" className="cas-btn" disabled={!isAdmin} onClick={() => act("slow", { sec: 0 })}>
                  Quitar
                </button>
              )}
            </span>
          </div>
          <div className="md-row is-col">
            <b>Aviso para todo el club</b>
            <form
              className="ky-add__row"
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim()) (act("announce", { text }), setText(""));
              }}
            >
              <input className="ky-input" placeholder="Ej. ¡Concurso de karaoke en 10 minutos!" maxLength={200} value={text} disabled={!isAdmin} onChange={(e) => setText(e.target.value)} />
              <button type="submit" className="cas-btn is-main" disabled={!isAdmin || !text.trim()}>
                📣 Mandar
              </button>
            </form>
          </div>
          <div className="md-row">
            <div>
              <b>Karaoke</b>
              <small>Saltar la canción que suena</small>
            </div>
            <button type="button" className="cas-btn" onClick={() => act("skipsong")}>
              ⏭️ Saltar canción
            </button>
          </div>
          {!isAdmin && <p className="cas-help">Lo de arriba (micrófonos, modo lento y avisos) solo lo pueden hacer los administradores.</p>}
        </div>
      )}

      {tab === "people" && (
        <div className="md-sec">
          <p className="cas-help">Escribe el usuario (o toca a alguien en el cuarto para moderarle desde su tarjeta).</p>
          <input className="ky-input" placeholder="usuario" value={who} onChange={(e) => setWho(e.target.value)} />
          {/^[a-z0-9_]{2,25}$/.test(target) && <ModActions login={target} name={target} role={role} targetRole={staffRole(target)} view={v} send={send} />}
        </div>
      )}

      {tab === "list" && (
        <div className="md-sec">
          <SanctionList title="🤐 Chat silenciado" rows={(v?.mutes ?? []).map((m) => ({ login: m.login, name: m.name, info: `hasta ${until(m.until)}` }))} undo={(l) => act("unmute", { login: l })} />
          <SanctionList title="🔇 Micrófono silenciado" rows={(v?.vmutes ?? []).map((m) => ({ login: m.login, name: m.name, info: `hasta ${until(m.until)}` }))} undo={(l) => act("vunmute", { login: l })} />
          <SanctionList title="⏱️ Enfriamiento" rows={(v?.cools ?? []).map((m) => ({ login: m.login, name: m.name, info: `1 cada ${m.sec} s · hasta ${until(m.until)}` }))} undo={(l) => act("uncool", { login: l })} />
          <SanctionList
            title="⛔ Baneados"
            rows={(v?.bans ?? []).map((m) => ({ login: m.login, name: m.name, info: `${m.until ? `hasta ${until(m.until)}` : "para siempre"} · por ${m.by}${m.reason ? ` · «${m.reason}»` : ""}` }))}
            undo={can(role, "unban") ? (l) => act("unban", { login: l }) : undefined}
            undoLabel="Desbanear"
          />
        </div>
      )}

      {tab === "log" && (
        <div className="md-sec">
          {!v?.log.length && <p className="cas-help">Todavía no hay nada.</p>}
          <ul className="md-log">
            {v?.log.map((r, i) => (
              <li key={`${r.at}-${i}`}>
                <small>{new Date(r.at).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small> <b>{r.by}</b> {r.text}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Shell>
  );
}

function SanctionList({ title, rows, undo, undoLabel = "Quitar" }: { title: string; rows: Array<{ login: string; name: string; info: string }>; undo?: (login: string) => void; undoLabel?: string }) {
  return (
    <>
      <h4 className="mn-h">
        {title} ({rows.length})
      </h4>
      {!rows.length ? (
        <p className="cas-help">Nadie.</p>
      ) : (
        <ul className="md-list">
          {rows.map((r) => (
            <li key={r.login}>
              <div>
                <b>{r.name}</b>
                <small>
                  @{r.login} · {r.info}
                </small>
              </div>
              {undo && (
                <button type="button" className="cas-btn" onClick={() => undo(r.login)}>
                  {undoLabel}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Aviso del equipo para todo el club (arriba, unos segundos) */
export function Announce({ a, onDone }: { a: { text: string; by: string; at: number } | null; onDone: () => void }) {
  useEffect(() => {
    if (!a) return;
    const t = window.setTimeout(onDone, 12_000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a?.at]);
  if (!a) return null;
  return (
    <div className="md-announce" role="status" onClick={onDone}>
      <b>📣 {a.text}</b>
      <small>— {a.by}</small>
    </div>
  );
}
