// App de admin de Zedria Online: conexión, ajustes, actividades, Rupias,
// precios, moderación y respaldos.
import { useEffect, useState, useSyncExternalStore } from "react";
import { host, type HostState } from "./host";
import Connection from "./sections/Connection";
import Settings from "./sections/Settings";
import Activities from "./sections/Activities";
import Rupias from "./sections/Rupias";
import Prices from "./sections/Prices";
import Moderation from "./sections/Moderation";
import Backup from "./sections/Backup";
import ClubStudio from "./studio/ClubStudio";
import { clubStudio } from "./studio";

export function useHost(): HostState {
  return useSyncExternalStore(
    (f) => host.subscribe(f),
    () => host.state,
  );
}

const SECTIONS = [
  ["conexion", "Conexión"],
  ["ajustes", "Ajustes"],
  ["actividades", "Actividades"],
  ["rupias", "Rupias"],
  ["precios", "Precios"],
  ["estudio", "Estudio de arte"],
  ["moderacion", "Moderación"],
  ["respaldo", "Respaldo"],
] as const;
type Section = (typeof SECTIONS)[number][0];

/** Escudo con la Z, dibujado pixel por pixel */
function Logo() {
  const map = ["..kkkkkkk..", ".kGGGGGGGk.", "kGYYYYYYYGk", "kGYkkkkkYGk", "kGYYYYkkYGk", "kGYYYkkYYGk", "kGYYkkYYYGk", "kGYkkkkkYGk", ".kGYYYYYGk.", "..kGGGGGk..", "...kkkkk..."];
  const col: Record<string, string> = { k: "#1a1218", G: "#b07434", Y: "#e8d2a0" };
  return (
    <svg className="zo-logo" width={44} height={44} viewBox="0 0 11 11" aria-hidden>
      {map.flatMap((row, y) => [...row].map((c, x) => (c === "." ? null : <rect key={`${x},${y}`} x={x} y={y} width={1} height={1} fill={col[c]} />)))}
    </svg>
  );
}

/** Estudio de arte: precios incluidos (los mismos de la pestaña Precios) */
function Studio({ s }: { s: HostState }) {
  const o = s.cfg?.overrides ?? {};
  if (!s.cfg) return <p className="text-sm text-text-muted">Conéctate al servidor para abrir el estudio (el arte vive allá).</p>;
  return (
    <section className="zo-card">
      <h2 className="text-base font-bold mb-1">Estudio de arte</h2>
      <p className="text-xs text-text-muted mb-3">
        Cambia el arte de lo que ya existe o crea cosas nuevas. Se guarda en el servidor y el juego lo usa al momento.
        {clubStudio.loading > 0 && ` Bajando ${clubStudio.loading} imágenes…`}
      </p>
      <ClubStudio
        pricesJson={JSON.stringify(o.prices ?? {})}
        disabledJson={JSON.stringify(o.disabled ?? [])}
        onChange={(prices, disabled) => host.hello({ overrides: { prices: JSON.parse(prices), disabled: JSON.parse(disabled) } })}
      />
    </section>
  );
}

export default function App() {
  const s = useHost();
  const [sec, setSec] = useState<Section>("conexion");
  useEffect(() => {
    host.connect();
    return () => host.disconnect();
  }, []);
  const dot = s.status === "online" ? "bg-success" : s.status === "connecting" ? "bg-warning" : "bg-danger";
  return (
    <div className="flex h-screen">
      <aside className="w-52 shrink-0 border-r-2 border-border bg-surface flex flex-col">
        <div className="flex items-center gap-2 p-3 border-b-2 border-border">
          <Logo />
          <div>
            <div className="font-bold leading-tight">Zedria Online</div>
            <div className="text-xs text-text-muted">Admin</div>
          </div>
        </div>
        <nav className="flex-1 p-2 space-y-1">
          {SECTIONS.map(([id, label]) => (
            <button key={id} type="button" onClick={() => setSec(id)} className={`w-full text-left px-3 py-2 text-sm font-semibold ${sec === id ? "bg-primary text-white" : "text-text-muted hover:text-text hover:bg-bg"}`}>
              {label}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t-2 border-border text-xs text-text-muted flex items-center gap-2">
          <span className={`inline-block w-2.5 h-2.5 ${dot}`} />
          {s.status === "online" ? `En línea · ${s.cfg?.players ?? 0} jugando` : s.status === "connecting" ? "Conectando…" : "Sin conexión"}
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto p-6">
        {s.error && s.status !== "online" && <p className="mb-4 text-sm text-warning">{s.error}</p>}
        {sec === "conexion" && <Connection s={s} />}
        {sec === "ajustes" && <Settings s={s} />}
        {sec === "actividades" && <Activities s={s} />}
        {sec === "rupias" && <Rupias s={s} />}
        {sec === "precios" && <Prices s={s} />}
        {sec === "moderacion" && (
          <section className="zo-card">
            <h2 className="text-base font-bold mb-3">Moderación</h2>
            <Moderation s={s} />
          </section>
        )}
        {sec === "respaldo" && <Backup />}
        {sec === "estudio" && <Studio s={s} />}
      </main>
    </div>
  );
}
