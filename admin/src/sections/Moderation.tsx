// Moderación de Zedria: el equipo (roles), reglas para todos, sanciones y registro.
// Los administradores y moderadores también moderan desde dentro del juego.
import { useState } from "react";
import { MOD_TIMES, ROLE_NAME, fmtMins, type ModAct, type StaffRole } from "@/hotel/moderation";
import { host, type HostState } from "../host";

const input = "zo-field w-24 text-right";

export default function Moderation({ s }: { s: HostState }) {
  const online = s.status === "online";
  const v = s.mod;
  const mod = (act: ModAct, extra: Record<string, unknown> = {}) => host.mod(act, extra);
  const setStaff = (next: Record<string, StaffRole>) => host.setStaff(next);
  const staffMap: Record<string, StaffRole> = Object.fromEntries((v?.staff ?? []).map((x) => [x.login, x.role]));
  const [newLogin, setNewLogin] = useState("");
  const [newRole, setNewRole] = useState<StaffRole>("mod");
  const [who, setWho] = useState("");
  const [act, setAct] = useState<ModAct>("mute");
  const [mins, setMins] = useState(10);
  const [sec, setSec] = useState(30);
  const [reason, setReason] = useState("");
  const [slow, setSlow] = useState(10);
  const [text, setText] = useState("");
  const [tab, setTab] = useState<"team" | "club" | "act" | "list" | "log">("team");
  const until = (t: number) => (t ? new Date(t).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "para siempre");
  const btn = "px-3 py-2 rounded-xl text-xs font-semibold disabled:opacity-40";
  const small = "px-2 py-1 rounded-lg border border-border text-xs font-semibold text-text-muted hover:text-text";
  const field = input.replace("w-24", "w-44").replace("text-right", "") + " mt-1 block";
  const staffList = Object.entries(staffMap).sort((a, b) => (a[1] === b[1] ? a[0].localeCompare(b[0]) : a[1] === "admin" ? -1 : 1));
  const recentErr = s.modError;
  const sanctions = (v?.mutes.length ?? 0) + (v?.vmutes.length ?? 0) + (v?.cools.length ?? 0) + (v?.bans.length ?? 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["team", `Equipo (${staffList.length})`],
            ["club", "Todo el club"],
            ["act", "Sancionar"],
            ["list", `Sanciones (${sanctions})`],
            ["log", "Registro"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`scrap-input px-3 py-1.5 text-xs font-semibold border ${tab === id ? "bg-primary text-white border-primary" : "bg-surface text-text-muted border-border hover:text-text"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {!online && <p className="text-xs text-warning">Conéctate al servidor para moderar.</p>}
      {recentErr && <p className="text-xs text-warning">{recentErr}</p>}

      {tab === "team" && (
        <div className="space-y-3">
          <p className="text-[11px] text-text-muted">
            <b>Administrador:</b> silencia chat y micrófono, enfría, saca de salas, salta canciones, banea/desbanea, apaga los micrófonos de todos, pone modo lento y manda avisos. <b>Moderador:</b> silencia chat y micrófono, enfría, saca de salas y
            salta canciones. Dentro del juego les sale el botón «Moderar». Agrega tu propio usuario como Administrador para moderar desde el juego.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="text-xs text-text-muted">Usuario de Kick</span>
              <input value={newLogin} onChange={(e) => setNewLogin(e.target.value.replace(/^@/, ""))} placeholder="usuario" className={field} />
            </label>
            <label className="block">
              <span className="text-xs text-text-muted">Rol</span>
              <select value={newRole} onChange={(e) => setNewRole(e.target.value as StaffRole)} className={field.replace("w-44", "w-40")}>
                <option value="mod">{ROLE_NAME.mod}</option>
                <option value="admin">{ROLE_NAME.admin}</option>
              </select>
            </label>
            <button
              type="button"
              disabled={!/^[a-z0-9_]{2,25}$/.test(newLogin.trim().toLowerCase())}
              onClick={() => (setStaff({ ...staffMap, [newLogin.trim().toLowerCase()]: newRole }), setNewLogin(""))}
              className={`${btn} bg-primary text-white`}
            >
              Agregar
            </button>
          </div>
          {staffList.length === 0 ? (
            <p className="text-sm text-text-muted py-2 text-center">Todavía no hay nadie en el equipo.</p>
          ) : (
            <div className="divide-y divide-border">
              {staffList.map(([login, role]) => (
                <div key={login} className="flex items-center gap-3 py-1.5 text-sm">
                  <span className="flex-1 font-semibold text-text">@{login}</span>
                  <select value={role} onChange={(e) => setStaff({ ...staffMap, [login]: e.target.value as StaffRole })} className={input.replace("w-24", "w-36").replace("text-right", "")}>
                    <option value="mod">{ROLE_NAME.mod}</option>
                    <option value="admin">{ROLE_NAME.admin}</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...staffMap };
                      delete next[login];
                      setStaff(next);
                    }}
                    className={small}
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          )}
          <p className="text-[11px] text-text-muted">Los roles se guardan en el servidor.</p>
        </div>
      )}

      {tab === "club" && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="flex-1">
              <span className="block text-sm font-semibold text-text">Micrófonos de todos</span>
              <span className="block text-xs text-text-muted">{v?.voiceOff ? "Apagados en todo el club (karaoke y mina): solo el equipo puede hablar" : "Prendidos: cada quien usa el suyo (karaoke y mina)"}</span>
            </span>
            <button type="button" disabled={!online} onClick={() => mod("voiceoff", { on: !v?.voiceOff })} className={`${btn} ${v?.voiceOff ? "bg-success text-white" : "bg-danger text-white"}`}>
              {v?.voiceOff ? "Prender micrófonos" : "Apagar todos"}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex-1 min-w-[180px]">
              <span className="block text-sm font-semibold text-text">Modo lento del chat</span>
              <span className="block text-xs text-text-muted">{v?.slowSec ? `Un mensaje cada ${v.slowSec} s (el equipo no)` : "Apagado"}</span>
            </span>
            <select value={slow} onChange={(e) => setSlow(Number(e.target.value))} className={input.replace("text-right", "")}>
              {[5, 10, 30, 60, 120].map((x) => (
                <option key={x} value={x}>
                  {x} s
                </option>
              ))}
            </select>
            <button type="button" disabled={!online} onClick={() => mod("slow", { sec: slow })} className={`${btn} bg-primary text-white`}>
              Poner
            </button>
            {!!v?.slowSec && (
              <button type="button" disabled={!online} onClick={() => mod("slow", { sec: 0 })} className={small}>
                Quitar
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block flex-1 min-w-[200px]">
              <span className="text-xs text-text-muted">Aviso para todo el club</span>
              <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="¡Concurso de karaoke en 10 minutos!" className={field.replace("w-44", "w-full")} />
            </label>
            <button type="button" disabled={!online || !text.trim()} onClick={() => (mod("announce", { text }), setText(""))} className={`${btn} bg-primary text-white`}>
              Mandar aviso
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex-1 text-sm font-semibold text-text">Karaoke: saltar la canción que suena</span>
            <button type="button" disabled={!online} onClick={() => mod("skipsong")} className={small}>
              Saltar canción
            </button>
          </div>
        </div>
      )}

      {tab === "act" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="text-xs text-text-muted">Usuario</span>
              <input value={who} onChange={(e) => setWho(e.target.value.replace(/^@/, ""))} placeholder="usuario" className={field} />
            </label>
            <label className="block">
              <span className="text-xs text-text-muted">Qué hacer</span>
              <select value={act} onChange={(e) => setAct(e.target.value as ModAct)} className={field.replace("w-44", "w-48")}>
                <option value="mute">Silenciar el chat</option>
                <option value="vmute">Silenciar el micrófono (en todo el club)</option>
                <option value="cool">Enfriamiento (pocos mensajes)</option>
                <option value="kick">Sacar de la sala</option>
                <option value="ban">Banear del club</option>
              </select>
            </label>
            {act !== "kick" && (
              <label className="block">
                <span className="text-xs text-text-muted">Por cuánto</span>
                <select value={mins} onChange={(e) => setMins(Number(e.target.value))} className={field.replace("w-44", "w-36")}>
                  {MOD_TIMES.map((m) => (
                    <option key={m} value={m}>
                      {fmtMins(m)}
                    </option>
                  ))}
                  {act === "ban" && <option value={0}>Para siempre</option>}
                </select>
              </label>
            )}
            {act === "cool" && (
              <label className="block">
                <span className="text-xs text-text-muted">Un mensaje cada</span>
                <select value={sec} onChange={(e) => setSec(Number(e.target.value))} className={field.replace("w-44", "w-28")}>
                  {[10, 30, 60, 120, 300].map((x) => (
                    <option key={x} value={x}>
                      {x} s
                    </option>
                  ))}
                </select>
              </label>
            )}
            {act === "ban" && (
              <label className="block">
                <span className="text-xs text-text-muted">Motivo</span>
                <input value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} placeholder="(opcional)" className={field} />
              </label>
            )}
            <button
              type="button"
              disabled={!online || !who.trim()}
              onClick={() => (mod(act, { login: who.trim().toLowerCase(), minutes: act === "ban" ? mins : Math.max(1, mins), sec, reason }), setWho(""), setReason(""))}
              className={`${btn} ${act === "ban" ? "bg-danger" : "bg-primary"} text-white`}
            >
              Aplicar
            </button>
          </div>
          <p className="text-[11px] text-text-muted">El chat del juego ya tapa groserías solo.</p>
        </div>
      )}

      {tab === "list" && (
        <div className="space-y-3">
          {(
            [
              ["Chat silenciado", (v?.mutes ?? []).map((m) => ({ login: m.login, name: m.name, info: `hasta ${until(m.until)}` })), "unmute", "Quitar"],
              ["Micrófono silenciado", (v?.vmutes ?? []).map((m) => ({ login: m.login, name: m.name, info: `hasta ${until(m.until)}` })), "vunmute", "Quitar"],
              ["Enfriamiento", (v?.cools ?? []).map((m) => ({ login: m.login, name: m.name, info: `1 mensaje cada ${m.sec} s · hasta ${until(m.until)}` })), "uncool", "Quitar"],
              ["Baneados", (v?.bans ?? []).map((m) => ({ login: m.login, name: m.name, info: `${m.until ? `hasta ${until(m.until)}` : "para siempre"} · por ${m.by}${m.reason ? ` · «${m.reason}»` : ""}` })), "unban", "Desbanear"],
            ] as Array<[string, Array<{ login: string; name: string; info: string }>, ModAct, string]>
          ).map(([title, rows, undo, label]) => (
            <div key={title}>
              <p className="text-xs font-semibold text-text-muted mb-1">
                {title} ({rows.length})
              </p>
              {rows.length === 0 ? (
                <p className="text-xs text-text-muted">Nadie.</p>
              ) : (
                <div className="divide-y divide-border">
                  {rows.map((r) => (
                    <div key={r.login} className="flex items-center gap-3 py-1.5 text-sm">
                      <span className="w-40 shrink-0 truncate font-semibold text-text">{r.name}</span>
                      <span className="flex-1 min-w-0 truncate text-xs text-text-muted">{r.info}</span>
                      <button type="button" disabled={!online} onClick={() => mod(undo, { login: r.login })} className={small}>
                        {label}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "log" && (
        <div className="max-h-72 overflow-y-auto divide-y divide-border">
          {!v?.log.length && <p className="text-sm text-text-muted py-3 text-center">Todavía no hay nada.</p>}
          {v?.log.map((r, i) => (
            <div key={`${r.at}-${i}`} className="flex gap-3 py-1.5 text-sm">
              <span className="w-28 shrink-0 font-mono text-xs text-text-muted">{new Date(r.at).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
              <span className="flex-1 min-w-0 text-text">
                <b>{r.by}</b> {r.text}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

