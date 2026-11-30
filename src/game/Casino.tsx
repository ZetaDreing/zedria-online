// Paneles del casino (zona común): ruleta española, blackjack y tragamonedas.
// La página solo muestra y manda lo que el jugador elige; todo se decide en el
// servidor del club. El dinero es el de la app del streamer.
//
// Son minijuegos: cada cosa que pasa tiene su sonido y su animación (fichas,
// cartas que se reparten, la bola que va pasando casillas, rodillos que paran,
// cartel de premio con confeti…).

import { FloatWin } from "./Hud";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { BJ_SEATS, RL_BET_MS, RL_SPIN_MS, SL_SYMBOLS, SL_THREE, WHEEL_ORDER, handTotal, rlPayout, type BjSeat, type CasinoConfig, type RlBet, type SlSymbol, type Winner } from "@/hotel/casino";
import { play } from "./sounds";
import { preloadCasino, sfx } from "./casino-sfx";

export interface CasView {
  now: number;
  cfg: CasinoConfig;
  online: boolean;
  rl: { phase: "idle" | "bet" | "spin" | "result"; endsAt: number; round: number; bets: RlBet[]; result: number | null; history: number[]; winners: Winner[] };
  bj: { phase: "idle" | "bet" | "play" | "dealer" | "result"; endsAt: number; round: number; turn: number; seats: Array<BjSeat | null>; dealer: string[]; shoeLeft: number };
  pending: Array<{ login: string; game: "rl" | "bj" | "sl"; k: string; amount: number; seat?: number }>;
  /** Diferencia entre el reloj de aquí y el del servidor (se calcula al llegar) */
  skew: number;
}

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const colorOf = (n: number) => (n === 0 ? "green" : RED.has(n) ? "red" : "black");
const fmt = (n: number) => n.toLocaleString("es-MX");

// ════════════════════ comunes ════════════════════

/** ¿Hay una mesa abierta? (entonces el sonido del premio lo pone la mesa) */
let openPanels = 0;
export const casinoPanelOpen = (): boolean => openPanels > 0;
function usePanel(): void {
  useEffect(() => {
    openPanels++;
    preloadCasino();
    return () => {
      openPanels--;
    };
  }, []);
}

/** Vuelve a dibujar seguido (para los relojes y animaciones) */
export function useTick(ms = 250): number {
  const [t, setT] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setT(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return t;
}

/** Segundos que faltan (en el reloj del servidor) */
const left = (v: CasView, endsAt: number, now: number) => Math.max(0, Math.ceil((endsAt - (now - v.skew)) / 1000));

/** «Tic» en los últimos segundos de un reloj (más agudo en los últimos 3) */
function useCountdown(active: boolean, secs: number): void {
  const last = useRef(secs);
  useEffect(() => {
    if (active && secs !== last.current && secs > 0 && secs <= 5) sfx.countdown(secs <= 3);
    last.current = secs;
  }, [active, secs]);
}

function chipValues(cfg: CasinoConfig): number[] {
  const out = new Set<number>();
  for (const m of [1, 5, 10, 25, 50, 100, 500]) {
    const v = cfg.min * m;
    if (v <= cfg.max) out.add(v);
  }
  out.add(cfg.max);
  return [...out].slice(0, 6);
}

function Chips({ cfg, value, onPick }: { cfg: CasinoConfig; value: number; onPick: (v: number) => void }) {
  return (
    <div className="cas-chips" role="radiogroup" aria-label="Valor de la ficha">
      {chipValues(cfg).map((v, i) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={`cas-chip cas-chip--${i} ${value === v ? "is-on" : ""}`} onClick={() => (sfx.pick(), onPick(v))}>
          {v >= 1000 ? `${fmt(v / 1000)}k` : fmt(v)}
        </button>
      ))}
    </div>
  );
}

type BannerKind = "win" | "big" | "lose" | "push";
interface BannerData {
  kind: BannerKind;
  text: string;
  sub?: string;
  at: number;
}

/** Cartel grande de resultado (con confeti si ganaste); se va solo */
export function useBanner(): [BannerData | null, (b: Omit<BannerData, "at">) => void] {
  const [b, setB] = useState<BannerData | null>(null);
  useEffect(() => {
    if (!b) return;
    const t = window.setTimeout(() => setB(null), b.kind === "big" ? 3600 : 2600);
    return () => window.clearTimeout(t);
  }, [b]);
  return [b, (x) => setB({ ...x, at: Date.now() })];
}

const CONFETTI = ["#e98f9c", "#f6d365", "#8fb7e8", "#7cc29a", "#b39ce8", "#ffffff"];
/**
 * El cartel no tapa los botones de la ventana: flota justo ENCIMA de ella (sobre
 * el cuarto). Si arriba no hay lugar (pantalla muy baja), se pone sobre la barra
 * del título, que no tiene nada que tocar salvo la ✕ (y el cartel deja pasar los toques).
 */
function useDock(anchor: RefObject<HTMLElement>, on: boolean): { style: React.CSSProperties; inline: boolean } | null {
  const [pos, setPos] = useState<{ style: React.CSSProperties; inline: boolean } | null>(null);
  useLayoutEffect(() => {
    if (!on) return;
    const place = () => {
      const el = anchor.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      // ¿Cabe arriba sin taparle la barra de arriba (saldo, nombre del cuarto)?
      const top = (el.parentElement?.querySelector(".ht-room") ?? el.parentElement)?.getBoundingClientRect().top ?? 0;
      if (r.top - top >= 72) {
        setPos({ style: { left: r.left, width: r.width, bottom: window.innerHeight - r.top + 8 }, inline: false });
        return;
      }
      // Si no, en la barra del título de la ventana (sin tapar la ✕)
      const h = el.querySelector(".cas-panel__top")?.getBoundingClientRect() ?? r;
      setPos({ style: { left: h.left + 6, width: h.width - 58, top: h.top + 4, height: h.height - 8 }, inline: true });
    };
    place();
    window.addEventListener("resize", place);
    const id = window.setInterval(place, 250);
    return () => {
      window.removeEventListener("resize", place);
      window.clearInterval(id);
    };
  }, [on, anchor]);
  return on ? pos : null;
}

function Banner({ b, anchor }: { b: BannerData | null; anchor: RefObject<HTMLElement> }) {
  const dock = useDock(anchor, !!b);
  const bits = useMemo(
    () =>
      Array.from({ length: b?.kind === "big" ? 40 : 22 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        dur: 1.3 + Math.random() * 1.1,
        rot: Math.random() * 360,
        color: CONFETTI[i % CONFETTI.length],
        w: 5 + Math.random() * 5,
      })),
    // Un confeti nuevo por cada cartel
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [b?.at],
  );
  if (!b || !dock) return null;
  const party = b.kind === "win" || b.kind === "big";
  return createPortal(
    <div className={`cas-banner is-docked ${dock.inline ? "is-inline" : ""} is-${b.kind}`} key={b.at} style={dock.style} aria-live="assertive">
      {party && (
        <div className="cas-confetti" aria-hidden>
          {bits.map((c, i) => (
            <i key={i} style={{ left: `${c.left}%`, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s`, background: c.color, width: c.w, height: c.w * 0.6, transform: `rotate(${c.rot}deg)` }} />
          ))}
        </div>
      )}
      <div className="cas-banner__box">
        <b>{b.text}</b>
        {b.sub && <small>{b.sub}</small>}
      </div>
    </div>,
    document.body,
  );
}

export function Shell({ title, sub, onClose, children, wide, fixed, banner }: { title: string; sub: string; onClose: () => void; children: React.ReactNode; wide?: boolean; fixed?: boolean; banner?: BannerData | null }) {
  const ref = useRef<HTMLElement>(null);
  // Ventana flotante: se mueve del título, se estira de la esquina y se dobla
  return (
    <FloatWin
      id={`shell:${title}`}
      title={title}
      sub={sub}
      label={title}
      boxRef={ref}
      className={`cas-panel ${wide ? "is-wide" : ""} ${fixed ? "is-fixed" : ""}`}
      min={{ w: 300, h: 180 }}
      def={(vw, vh) => {
        const w = Math.min(wide ? 860 : 560, vw - 16);
        const h = fixed ? Math.min(530, vh - 150) : null;
        return { x: Math.round((vw - w) / 2), y: fixed ? Math.max(8, vh - (h ?? 0) - 90) : Math.round(Math.min(90, vh * 0.12)), w, h };
      }}
      onClose={() => (play("click"), onClose())}
    >
      <div className="cas-panel__body">{children}</div>
      <Banner b={banner ?? null} anchor={ref} />
    </FloatWin>
  );
}

function Closed({ v }: { v: CasView }) {
  if (!v.cfg.on) return <p className="cas-closed">El casino está cerrado por ahora.</p>;
  if (!v.online) return <p className="cas-closed">El casino abre cuando el streamer tiene la app abierta. Puedes ver, pero no apostar.</p>;
  return null;
}

const short = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n));

// ════════════════════ ruleta ════════════════════

const N = WHEEL_ORDER.length;
const SEG = 360 / N;
const R_TRACK = 44;
const R_POCKET = 37.5;

/** Dónde van la rueda y la bola en este momento */
function wheelPose(v: CasView, now: number) {
  const { rl } = v;
  const target = rl.result === null ? 0 : -WHEEL_ORDER.indexOf(rl.result) * SEG;
  if (rl.phase === "spin") {
    const start = rl.endsAt - RL_SPIN_MS;
    const t = Math.min(1, Math.max(0, (now - v.skew - start) / RL_SPIN_MS));
    const ease = 1 - (1 - t) ** 3;
    // La rueda gira a la derecha y la bola a la izquierda; al final la bola queda arriba
    const wheel = target + (1 - ease) * 360 * 3;
    const ball = -(1 - ease) * 360 * 6;
    // La bola baja de la pista a los bolsillos con unos rebotes
    let rad = R_TRACK;
    if (t > 0.55) {
      const k = Math.min(1, (t - 0.55) / 0.38);
      rad = R_TRACK - (R_TRACK - R_POCKET) * k + Math.abs(Math.sin(k * Math.PI * 3)) * (1 - k) * 4.5;
    }
    return { wheel, ball, rad, t, ballIn: true };
  }
  if (rl.phase === "result") return { wheel: target, ball: 0, rad: R_POCKET, t: 1, ballIn: rl.result !== null };
  return { wheel: (now / 70) % 360, ball: 0, rad: R_TRACK, t: 0, ballIn: false };
}

function Wheel({ v, now }: { v: CasView; now: number }) {
  const { rl } = v;
  const pose = wheelPose(v, now);
  // «Tic» cada vez que la bola pasa a otro bolsillo (como en la ruleta del overlay)
  const lastPocket = useRef(-1);
  const [led, setLed] = useState<string>("gold");
  useEffect(() => {
    if (rl.phase !== "spin") {
      lastPocket.current = -1;
      return;
    }
    const rel = (((pose.ball - pose.wheel + SEG / 2) % 360) + 360) % 360;
    const pocket = Math.floor(rel / SEG) % N;
    if (pocket !== lastPocket.current) {
      if (lastPocket.current >= 0) sfx.wheelTick(pose.t);
      lastPocket.current = pocket;
      setLed(colorOf(WHEEL_ORDER[pocket]));
    }
  });
  useEffect(() => {
    if (rl.phase === "result" && rl.result !== null) setLed(colorOf(rl.result));
    if (rl.phase === "bet" || rl.phase === "idle") setLed("gold");
  }, [rl.phase, rl.result]);
  const r0 = 46;
  const r1 = 34;
  const segs = useMemo(
    () =>
      WHEEL_ORDER.map((n, i) => {
        const a0 = ((i - 0.5) * SEG - 90) * (Math.PI / 180);
        const a1 = ((i + 0.5) * SEG - 90) * (Math.PI / 180);
        const p = (r: number, a: number) => `${50 + r * Math.cos(a)},${50 + r * Math.sin(a)}`;
        const am = (i * SEG - 90) * (Math.PI / 180);
        return { n, d: `M${p(r1, a0)} L${p(r0, a0)} A${r0},${r0} 0 0 1 ${p(r0, a1)} L${p(r1, a1)} A${r1},${r1} 0 0 0 ${p(r1, a0)} Z`, tx: 50 + 40 * Math.cos(am), ty: 50 + 40 * Math.sin(am), rot: i * SEG };
      }),
    [],
  );
  const ba = ((pose.ball - 90) * Math.PI) / 180;
  return (
    <div className={`cas-wheel led-${led} ${rl.phase === "result" ? "is-done" : ""}`}>
      <svg viewBox="-2 -2 104 104" aria-hidden>
        <circle cx="50" cy="50" r="51" className="cas-wheel__led" />
        <circle cx="50" cy="50" r="49" className="cas-wheel__rim" />
        <g transform={`rotate(${pose.wheel} 50 50)`}>
          {segs.map((s) => (
            <g key={s.n}>
              <path d={s.d} className={`cas-seg cas-seg--${colorOf(s.n)} ${rl.phase === "result" && rl.result === s.n ? "is-hit" : ""}`} />
              <text x={s.tx} y={s.ty} transform={`rotate(${s.rot} ${s.tx} ${s.ty})`} className="cas-seg__n">
                {s.n}
              </text>
            </g>
          ))}
          <circle cx="50" cy="50" r={r1} className="cas-wheel__in" />
          <circle cx="50" cy="50" r="10" className="cas-wheel__hub" />
          <path d="M50 42 L50 58 M42 50 L58 50" className="cas-wheel__cross" />
        </g>
        {pose.ballIn && <circle cx={50 + pose.rad * Math.cos(ba)} cy={50 + pose.rad * Math.sin(ba)} r="2.6" className="cas-ball" />}
        <path d="M45.5 -2 L54.5 -2 L50 6 Z" className="cas-pointer" />
      </svg>
      {rl.phase === "result" && rl.result !== null && <div className={`cas-wheel__result cas-num--${colorOf(rl.result)}`}>{rl.result}</div>}
    </div>
  );
}

const OUTSIDE: Array<{ k: string; label: string; cls?: string }> = [
  { k: "low", label: "1-18" },
  { k: "even", label: "Par" },
  { k: "red", label: "Rojo", cls: "is-red" },
  { k: "black", label: "Negro", cls: "is-black" },
  { k: "odd", label: "Impar" },
  { k: "high", label: "19-36" },
];

export function RoulettePanel({ v, me, balance, cur, send, onClose }: { v: CasView; me: string; balance: number | null; cur: string; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  usePanel();
  const now = useTick(v.rl.phase === "spin" ? 30 : 250);
  const [chip, setChip] = useState(() => chipValues(v.cfg)[0]);
  const [banner, showBanner] = useBanner();
  const [placed, setPlaced] = useState<{ k: string; at: number } | null>(null);
  useEffect(() => {
    if (!chipValues(v.cfg).includes(chip)) setChip(chipValues(v.cfg)[0]);
  }, [v.cfg, chip]);
  const { rl } = v;
  const open = (rl.phase === "idle" || rl.phase === "bet") && v.online && v.cfg.on;
  const mineBy = new Map<string, number>();
  const allBy = new Map<string, number>();
  for (const b of rl.phase === "idle" ? [] : rl.bets) {
    allBy.set(b.k, (allBy.get(b.k) ?? 0) + b.amount);
    if (b.login === me) mineBy.set(b.k, (mineBy.get(b.k) ?? 0) + b.amount);
  }
  const pend = v.pending.filter((p) => p.login === me && p.game === "rl");
  for (const p of pend) mineBy.set(p.k, (mineBy.get(p.k) ?? 0) + p.amount);
  const myTotal = [...mineBy.values()].reduce((s, x) => s + x, 0);
  const players = new Set(rl.bets.map((b) => b.login)).size;
  const secs = rl.phase === "bet" ? left(v, rl.endsAt, now) : 0;
  useCountdown(rl.phase === "bet", secs);

  // Fases: arranque del giro, la bola cae, y el premio (si apostaste)
  const lastPhase = useRef(rl.phase);
  useEffect(() => {
    const was = lastPhase.current;
    lastPhase.current = rl.phase;
    if (was === rl.phase) return;
    if (rl.phase === "spin") sfx.spinStart();
    if (rl.phase === "result" && was === "spin" && rl.result !== null) {
      sfx.reveal();
      const mine = rl.bets.filter((b) => b.login === me);
      if (!mine.length) return;
      const won = mine.reduce((s, b) => s + b.amount * rlPayout(b.k, rl.result!), 0);
      const bet = mine.reduce((s, b) => s + b.amount, 0);
      const pleno = mine.some((b) => b.k === `n${rl.result}`);
      window.setTimeout(() => {
        if (won > 0) {
          (pleno ? sfx.jackpot : sfx.rouletteWin)();
          showBanner({ kind: pleno ? "big" : "win", text: pleno ? `¡PLENO AL ${rl.result}!` : "¡Ganaste!", sub: `+${fmt(won)} ${cur}${won < bet ? ` (apostaste ${fmt(bet)})` : ""}` });
        } else {
          sfx.lose();
          showBanner({ kind: "lose", text: `Salió el ${rl.result}`, sub: "Esta vez ganó la casa" });
        }
      }, 450);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rl.phase]);

  const bet = (k: string) => {
    if (!open) return;
    sfx.chip();
    setPlaced({ k, at: Date.now() });
    send({ t: "rl-bet", k, amount: chip });
  };
  const cell = (k: string, label: React.ReactNode, cls: string, row: number, col: number, span = 1) => {
    const mine = mineBy.get(k) ?? 0;
    const all = allBy.get(k) ?? 0;
    const win = rl.phase === "result" && rl.result !== null && rlPayout(k, rl.result) > 0;
    const pop = placed?.k === k && Date.now() - placed.at < 400;
    return (
      <button key={k} type="button" style={{ gridRow: k === "n0" ? "1 / span 3" : row, gridColumn: `${col} / span ${span}` }} className={`cas-cell ${cls} ${win ? "is-win" : ""}`} disabled={!open} onClick={() => bet(k)} aria-label={typeof label === "string" ? label : k}>
        <span>{label}</span>
        {mine > 0 ? (
          <i className={`cas-stack ${pop ? "is-pop" : ""}`} key={pop ? placed!.at : "s"}>
            {short(mine)}
          </i>
        ) : all > 0 ? (
          <i className="cas-stack is-other" />
        ) : null}
      </button>
    );
  };

  const phaseText =
    rl.phase === "idle"
      ? "Pon una ficha para empezar la ronda"
      : rl.phase === "bet"
        ? `Hagan sus apuestas · ${secs} s`
        : rl.phase === "spin"
          ? "No va más: ¡gira la ruleta!"
          : `Salió el ${rl.result}`;

  return (
    <Shell title="🎡 Ruleta española" sub={phaseText} onClose={onClose} wide banner={banner}>
      <Closed v={v} />
      <div className="cas-rl">
        <div className="cas-rl__side">
          <Wheel v={v} now={now} />
          <div className="cas-history" aria-label="Últimos números">
            {rl.history.map((n, i) => (
              <span key={`${rl.round}-${i}`} className={`cas-num cas-num--${colorOf(n)}`}>
                {n}
              </span>
            ))}
          </div>
          <div className={`cas-timer ${secs > 0 && secs <= 5 ? "is-urgent" : ""}`} style={{ visibility: rl.phase === "bet" ? "visible" : "hidden" }}>
            <span style={{ width: `${rl.phase === "bet" ? Math.min(100, (secs / (RL_BET_MS / 1000)) * 100) : 0}%` }} />
          </div>
          <p className="cas-meta">
            {players > 0 ? `${players} ${players === 1 ? "jugador" : "jugadores"} en la mesa` : "Mesa libre"} · Tu apuesta: <b>{fmt(myTotal)}</b>
          </p>
          {rl.phase === "result" && (
            <div className="cas-winners">
              {rl.winners.length ? (
                rl.winners.map((w) => (
                  <span key={w.login} className={w.login === me ? "is-me" : ""}>
                    🏆 {w.name} +{fmt(w.win)}
                  </span>
                ))
              ) : (
                <span>Esta vez ganó la casa</span>
              )}
            </div>
          )}
        </div>
        <div className="cas-rl__board">
          <div className={`cas-board ${open ? "" : "is-closed"}`}>
            {cell("n0", "0", "is-zero", 1, 1)}
            {[0, 1, 2].map((row) =>
              Array.from({ length: 12 }, (_, col) => {
                const n = col * 3 + (3 - row);
                return cell(`n${n}`, String(n), `is-${colorOf(n)}`, row + 1, col + 2);
              }),
            )}
            {["c3", "c2", "c1"].map((k, i) => cell(k, "2:1", "is-col", i + 1, 14))}
            {["d1", "d2", "d3"].map((k, i) => cell(k, `${i * 12 + 1}-${i * 12 + 12}`, "is-dozen", 4, 2 + i * 4, 4))}
            {OUTSIDE.map((o, i) => cell(o.k, o.label, `is-out ${o.cls ?? ""}`, 5, 2 + i * 2, 2))}
          </div>
          <Chips cfg={v.cfg} value={chip} onPick={setChip} />
          <div className="cas-actions">
            <span className="cas-bal">
              Saldo: <b>{balance === null ? "—" : fmt(balance)}</b> {cur}
            </span>
            <button type="button" className="cas-btn" disabled={rl.phase !== "bet" || myTotal === 0} onClick={() => (sfx.clearChips(), send({ t: "rl-clear" }))}>
              Quitar mis fichas
            </button>
          </div>
          <p className="cas-help">Pleno paga 36×, docena y columna 3×, rojo/negro, par/impar y 1-18/19-36 pagan 2×. Con el 0 pierden las de afuera.</p>
        </div>
      </div>
    </Shell>
  );
}

// ════════════════════ blackjack ════════════════════

const SUITS: Record<string, { ch: string; red: boolean; name: string }> = {
  S: { ch: "♠", red: false, name: "picas" },
  H: { ch: "♥", red: true, name: "corazones" },
  D: { ch: "♦", red: true, name: "diamantes" },
  C: { ch: "♣", red: false, name: "tréboles" },
};
/** Dónde va cada figura del palo en las cartas del 2 al 10 (x, y en una carta de 50×70) */
const PIPS: Record<string, Array<[number, number]>> = {
  "2": [[25, 18], [25, 52]],
  "3": [[25, 18], [25, 35], [25, 52]],
  "4": [[17, 18], [33, 18], [17, 52], [33, 52]],
  "5": [[17, 18], [33, 18], [25, 35], [17, 52], [33, 52]],
  "6": [[17, 18], [33, 18], [17, 35], [33, 35], [17, 52], [33, 52]],
  "7": [[17, 18], [33, 18], [25, 26], [17, 35], [33, 35], [17, 52], [33, 52]],
  "8": [[17, 18], [33, 18], [25, 26], [17, 35], [33, 35], [25, 44], [17, 52], [33, 52]],
  "9": [[17, 17], [33, 17], [17, 29], [33, 29], [25, 35], [17, 41], [33, 41], [17, 53], [33, 53]],
  "10": [[17, 16], [33, 16], [25, 22], [17, 29], [33, 29], [17, 41], [33, 41], [25, 48], [17, 54], [33, 54]],
};
const FACE: Record<string, true> = { J: true, Q: true, K: true };

/** Carta dibujada (SVG): esquinas con número y palo, figuras al centro y figuras de corte */
export function PlayingCard({ code, delay = 0, reveal }: { code: string; delay?: number; reveal?: boolean }) {
  const id = useId().replace(/:/g, "");
  const style = { ["--d" as string]: `${delay}ms` };
  if (code === "??")
    return (
      <span className="cas-card is-back" style={style} aria-label="Carta boca abajo">
        <svg viewBox="0 0 50 70" aria-hidden>
          <defs>
            <pattern id={`b${id}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="#c9485b" />
              <rect width="3" height="3" fill="#d96a7b" />
            </pattern>
          </defs>
          <rect x="0.5" y="0.5" width="49" height="69" rx="5" fill="#fffdf8" stroke="#d9d2c5" />
          <rect x="4" y="4" width="42" height="62" rx="3" fill={`url(#b${id})`} />
          <rect x="4" y="4" width="42" height="62" rx="3" fill="none" stroke="#f6d365" strokeWidth="1.2" />
          <circle cx="25" cy="35" r="7" fill="#fffdf8" />
          <text x="25" y="38.5" className="cas-card__logo">★</text>
        </svg>
      </span>
    );
  const rank = code.slice(0, -1);
  const suit = SUITS[code.slice(-1)] ?? SUITS.S;
  const ink = suit.red ? "#c9485b" : "#2f2f38";
  const corner = (
    <>
      <text x="5" y="12" className="cas-card__rank" fill={ink}>
        {rank}
      </text>
      <text x="5.5" y="20.5" className="cas-card__suit" fill={ink}>
        {suit.ch}
      </text>
    </>
  );
  return (
    <span className={`cas-card ${reveal ? "is-reveal" : ""}`} style={style} aria-label={`${rank} de ${suit.name}`}>
      <svg viewBox="0 0 50 70" aria-hidden>
        <rect x="0.5" y="0.5" width="49" height="69" rx="5" fill="#fffdf8" stroke="#d9d2c5" />
        {corner}
        <g transform="rotate(180 25 35)">{corner}</g>
        {rank === "A" ? (
          <text x="25" y="44" className="cas-card__ace" fill={ink}>
            {suit.ch}
          </text>
        ) : FACE[rank] ? (
          // Figuras: la letra grande con su palo, limpias (sin recuadros)
          <>
            <text x="25" y="39" className="cas-card__face" fill={ink}>
              {rank}
            </text>
            <text x="25" y="53" className="cas-card__facesuit" fill={ink}>
              {suit.ch}
            </text>
          </>
        ) : (
          (PIPS[rank] ?? []).map(([x, y], i) => (
            <text key={i} x={x} y={y + 3.5} className="cas-card__pip" fill={ink} transform={y > 36 ? `rotate(180 ${x} ${y})` : undefined}>
              {suit.ch}
            </text>
          ))
        )}
      </svg>
    </span>
  );
}

const RESULT: Record<string, string> = { bj: "¡Blackjack!", win: "Ganó", push: "Empate", lose: "Perdió", bust: "Se pasó" };

export function BlackjackPanel({ v, me, balance, cur, send, onClose }: { v: CasView; me: string; balance: number | null; cur: string; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  usePanel();
  const now = useTick();
  const { bj } = v;
  const [amount, setAmount] = useState(() => chipValues(v.cfg)[0]);
  const [banner, showBanner] = useBanner();
  const mySeat = bj.seats.findIndex((s) => s?.login === me);
  const mine = mySeat >= 0 ? bj.seats[mySeat]! : null;
  const myTurn = bj.phase === "play" && bj.turn === mySeat && mySeat >= 0;
  const open = v.online && v.cfg.on;
  const secs = bj.phase === "bet" || bj.phase === "play" ? left(v, bj.endsAt, now) : 0;
  // Tic-tac: en tu turno, o en las apuestas si ya estás sentado
  useCountdown(myTurn || (bj.phase === "bet" && mySeat >= 0), secs);

  // Reparto: cada carta nueva suena (y se anima) en orden, como si las fuera
  // dando el crupier: primera vuelta a todos, luego la segunda
  const seatsPlaying = bj.seats.map((s, i) => (s && s.cards.length ? i : -1)).filter((i) => i >= 0);
  const dealDelay = (who: number, k: number): number => {
    if (k >= 2) return 0;
    const pos = who < 0 ? seatsPlaying.length : seatsPlaying.indexOf(who);
    return (k * (seatsPlaying.length + 1) + Math.max(0, pos)) * 120;
  };
  const cards = bj.dealer.length + bj.seats.reduce((s, x) => s + (x?.cards.length ?? 0), 0);
  const lastCards = useRef(cards);
  useEffect(() => {
    const n = cards - lastCards.current;
    lastCards.current = cards;
    if (n <= 0) return;
    const ts = Array.from({ length: Math.min(n, 12) }, (_, i) => window.setTimeout(() => sfx.deal(), i * 120));
    return () => ts.forEach((t) => window.clearTimeout(t));
  }, [cards]);
  // La carta tapada del crupier se voltea
  const hidden = bj.dealer.includes("??");
  const wasHidden = useRef(hidden);
  useEffect(() => {
    if (wasHidden.current && !hidden && bj.dealer.length) sfx.deal();
    wasHidden.current = hidden;
  }, [hidden, bj.dealer.length]);
  // Mazo nuevo: se baraja
  const lastShoe = useRef(bj.shoeLeft);
  useEffect(() => {
    if (bj.shoeLeft > lastShoe.current + 20) sfx.shuffle();
    lastShoe.current = bj.shoeLeft;
  }, [bj.shoeLeft]);
  // Tu turno
  useEffect(() => {
    if (myTurn) sfx.turn();
  }, [myTurn]);
  // Tu resultado: sonido y cartel
  const myResult = mine?.result;
  const lastResult = useRef(myResult);
  useEffect(() => {
    const was = lastResult.current;
    lastResult.current = myResult;
    if (!myResult || was === myResult || !mine) return;
    const win = mine.win ?? 0;
    if (myResult === "bj") {
      sfx.blackjack();
      showBanner({ kind: "big", text: "¡BLACKJACK!", sub: win ? `+${fmt(win)} ${cur}` : "Paga 3 a 2" });
    } else if (myResult === "win") {
      sfx.bjWin();
      showBanner({ kind: "win", text: "¡Le ganaste al crupier!", sub: `+${fmt(win)} ${cur}` });
    } else if (myResult === "push") {
      sfx.push();
      showBanner({ kind: "push", text: "Empate", sub: `Se te devuelven ${fmt(win)}` });
    } else if (myResult === "bust") {
      sfx.lose();
      showBanner({ kind: "lose", text: "¡Te pasaste!", sub: `Más de 21 (${handTotal(mine.cards).total})` });
    } else {
      sfx.lose();
      showBanner({ kind: "lose", text: "Ganó el crupier", sub: "Suerte en la próxima" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myResult]);

  const dealerShown = bj.dealer.filter((c) => c !== "??");
  const dealerTotal = dealerShown.length ? handTotal(dealerShown).total : 0;
  const phaseText =
    bj.phase === "idle"
      ? "Siéntate y apuesta para empezar"
      : bj.phase === "bet"
        ? `Apuestas abiertas · ${secs} s`
        : bj.phase === "play"
          ? `Turno de ${bj.seats[bj.turn]?.name ?? "…"} · ${secs} s`
          : bj.phase === "dealer"
            ? "Juega el crupier"
            : "Resultados";
  const pendingMine = v.pending.some((p) => p.login === me && p.game === "bj");
  const act = (a: string) => {
    play("click");
    send({ t: "bj-act", a });
  };

  return (
    <Shell title="🃏 Blackjack" sub={phaseText} onClose={onClose} wide fixed banner={banner}>
      <Closed v={v} />
      <div className={`cas-felt ${myTurn ? "is-myturn" : ""}`}>
        <div className="cas-shoe" aria-hidden>
          <span />
        </div>
        <div className="cas-dealer">
          <small className={bj.phase === "dealer" || bj.phase === "result" ? "is-strong" : ""}>Crupier {dealerShown.length ? `· ${dealerTotal}${hidden ? "+" : ""}` : ""}</small>
          <div className="cas-hand">
            {bj.dealer.length ? (
              bj.dealer.map((c, i) => <PlayingCard key={`${bj.round}-d${i}-${c === "??" ? "b" : "f"}`} code={c} delay={c === "??" ? dealDelay(-1, i) : i === 1 && !hidden ? 0 : dealDelay(-1, i)} reveal={i === 1 && c !== "??"} />)
            ) : (
              <span className="cas-hand__empty">Paga 3 a 2 · el crupier se planta en 17</span>
            )}
          </div>
        </div>
        <div className="cas-seats">
          {Array.from({ length: BJ_SEATS }, (_, i) => {
            const s = bj.seats[i];
            const total = s && s.cards.length ? handTotal(s.cards).total : 0;
            return (
              <div key={i} className={`cas-seat ${s?.login === me ? "is-me" : ""} ${bj.phase === "play" && bj.turn === i ? "is-turn" : ""} ${s?.result ? `is-${s.result}` : ""}`}>
                {s ? (
                  <>
                    <div className="cas-hand cas-hand--sm">
                      {s.cards.map((c, k) => (
                        <PlayingCard key={`${bj.round}-${i}-${k}`} code={c} delay={dealDelay(i, k)} />
                      ))}
                    </div>
                    {s.cards.length > 0 && <span className={`cas-total ${total > 21 ? "is-bust" : total === 21 ? "is-21" : ""}`}>{total}</span>}
                    <b className="cas-seat__name">{s.name}</b>
                    {s.bet > 0 || s.pending ? (
                      <span className={`cas-betchip ${s.pending ? "is-pending" : ""}`} key={`${bj.round}-${s.bet}`}>
                        {s.pending ? "…" : short(s.bet)}
                        {s.doubled ? " ×2" : ""}
                      </span>
                    ) : (
                      <small>sin apuesta</small>
                    )}
                    {s.result && (
                      <em className="cas-seat__res">
                        {RESULT[s.result]}
                        {s.win ? ` +${short(s.win)}` : ""}
                      </em>
                    )}
                  </>
                ) : (
                  <button type="button" className="cas-sit" disabled={mySeat >= 0 && !!mine && (mine.bet > 0 || !!mine.pending)} onClick={() => (play("click"), send({ t: "bj-sit", seat: i }))}>
                    Sentarse
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {/* El reloj siempre ocupa su lugar (si aparece y desaparece, la ventana brinca) */}
      <div className={`cas-timer ${secs > 0 && secs <= 5 && (myTurn || bj.phase === "bet") ? "is-urgent" : ""}`} style={{ visibility: bj.phase === "bet" || bj.phase === "play" ? "visible" : "hidden" }}>
        <span style={{ width: `${bj.phase === "bet" || bj.phase === "play" ? Math.min(100, (secs / (bj.phase === "play" ? 20 : 15)) * 100) : 0}%` }} />
      </div>
      <div className="cas-controls">
        {mySeat < 0 ? (
          <p className="cas-help">Toca «Sentarse» en un lugar libre (o el banquito en la mesa) para jugar.</p>
        ) : myTurn ? (
          <div className="cas-row is-turn">
            <button type="button" className="cas-btn is-main" disabled={pendingMine} onClick={() => act("hit")}>
              Pedir
            </button>
            <button type="button" className="cas-btn" disabled={pendingMine} onClick={() => act("stand")}>
              Plantarse
            </button>
            <button type="button" className="cas-btn" disabled={pendingMine || mine!.cards.length !== 2 || !!mine!.doubled} onClick={() => (sfx.chip(), act("double"))}>
              Doblar ({fmt(mine!.bet)})
            </button>
          </div>
        ) : (bj.phase === "idle" || bj.phase === "bet") && mine && !mine.bet && !mine.pending ? (
          <>
            <Chips cfg={v.cfg} value={amount} onPick={setAmount} />
            <div className="cas-row">
              <button type="button" className="cas-btn is-main" disabled={!open} onClick={() => (sfx.chip(), send({ t: "bj-bet", amount }))}>
                Apostar {fmt(amount)}
              </button>
            </div>
          </>
        ) : (
          <p className="cas-help">{mine?.pending ? "Apartando tu apuesta…" : bj.phase === "play" ? "Espera tu turno" : bj.phase === "bet" ? "Ya apostaste: espera a que repartan" : bj.phase === "dealer" ? "Juega el crupier…" : "La siguiente mano empieza en un momento"}</p>
        )}
        <div className="cas-actions">
          <span className="cas-bal">
            Saldo: <b>{balance === null ? "—" : fmt(balance)}</b> {cur}
          </span>
          {mySeat >= 0 && (
            <button type="button" className="cas-btn" onClick={() => (play("click"), send({ t: "bj-leave" }))}>
              Levantarse
            </button>
          )}
        </div>
      </div>
    </Shell>
  );
}

// ════════════════════ tragamonedas ════════════════════

export interface SlotResult {
  uid: number;
  reels?: SlSymbol[];
  bet?: number;
  win?: number;
  mult?: number;
  fail?: boolean;
  /** Cuándo llegó (para saber que es nuevo) */
  at: number;
}

const SYM: Record<SlSymbol, { label: string; cls: string }> = {
  cherry: { label: "🍒", cls: "" },
  lemon: { label: "🍋", cls: "" },
  grape: { label: "🍇", cls: "" },
  bell: { label: "🔔", cls: "" },
  bar: { label: "BAR", cls: "is-bar" },
  seven: { label: "7", cls: "is-seven" },
};

function Sym({ s }: { s: SlSymbol }) {
  return <span className={`cas-sym ${SYM[s].cls}`}>{SYM[s].label}</span>;
}

export function SlotPanel({
  v,
  uid,
  result,
  errAt,
  balance,
  cur,
  send,
  onClose,
}: {
  v: CasView;
  uid: number;
  result: SlotResult | null;
  /** Último error (si llega mientras gira, se detiene) */
  errAt: number;
  balance: number | null;
  cur: string;
  send: (m: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  usePanel();
  const [bet, setBet] = useState(() => chipValues(v.cfg)[0]);
  const [spin, setSpin] = useState<{ start: number; stops: number[] | null; res: SlotResult | null } | null>(null);
  const [shown, setShown] = useState<SlSymbol[]>(["seven", "seven", "seven"]);
  const [last, setLast] = useState<{ win: number; mult: number; bet: number } | null>(null);
  const [lever, setLever] = useState(0);
  const [banner, showBanner] = useBanner();
  const now = useTick(spin ? 50 : 300);
  const sentAt = useRef(0);
  const open = v.online && v.cfg.on;

  // Llegó el resultado de esta máquina: los rodillos se paran uno por uno
  useEffect(() => {
    if (!result || result.uid !== uid || result.at < sentAt.current) return;
    setSpin((sp) => {
      if (!sp) return sp;
      if (result.fail || !result.reels) return null;
      const base = Math.max(Date.now(), sp.start + 900);
      return { ...sp, stops: [base, base + 450, base + 900], res: result };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.at]);
  // Un error mientras gira (no le alcanzó, la app está cerrada…): se detiene
  useEffect(() => {
    if (spin && !spin.stops && errAt > spin.start) setSpin(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errAt]);
  // Por si nunca llega respuesta
  useEffect(() => {
    if (spin && !spin.stops && now - spin.start > 12_000) setSpin(null);
  }, [now, spin]);
  const stopsDone = spin?.stops ? spin.stops.filter((t) => now >= t).length : 0;
  // Ruido de los rodillos mientras giran (un «tic» cada 2 cuadros)
  const frame = Math.floor(now / 100);
  useEffect(() => {
    if (spin && stopsDone < 3) sfx.reelTick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame]);
  // Cada rodillo que para suena «clonc»
  const lastStops = useRef(0);
  useEffect(() => {
    if (stopsDone > lastStops.current) sfx.reelStop(stopsDone - 1);
    lastStops.current = stopsDone;
  }, [stopsDone]);
  // Cuando para el último rodillo
  useEffect(() => {
    if (!spin?.stops || !spin.res?.reels) return;
    const stopped = spin.stops.filter((t) => now >= t).length;
    if (stopped > 0 && stopped <= 3) {
      const r = spin.res.reels;
      setShown((sh) => sh.map((x, i) => (i < stopped ? r[i] : x)));
    }
    if (stopped === 3) {
      const res = spin.res;
      const mult = res.mult ?? 0;
      const win = res.win ?? 0;
      setSpin(null);
      setLast({ win, mult, bet: res.bet ?? 0 });
      if (mult >= 15) {
        sfx.slotBig();
        showBanner({ kind: "big", text: `¡PREMIO ×${mult}!`, sub: `+${fmt(win)} ${cur}` });
      } else if (mult > 1) {
        sfx.slotWin();
        showBanner({ kind: "win", text: `¡Ganaste ×${mult}!`, sub: `+${fmt(win)} ${cur}` });
      } else if (mult === 1) sfx.push();
      else sfx.slotLose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);
  const pull = () => {
    if (spin || !open) return;
    sfx.lever();
    setLever(Date.now());
    sentAt.current = Date.now();
    setLast(null);
    setSpin({ start: Date.now(), stops: null, res: null });
    send({ t: "sl-spin", uid, amount: bet });
  };
  const winning = !spin && last && last.win > 0;

  return (
    <Shell title="🎰 Tragamonedas" sub={spin ? "Girando…" : winning ? `¡Ganaste ${fmt(last!.win)}!` : "Tira de la palanca"} onClose={onClose} fixed banner={banner}>
      <Closed v={v} />
      <div className={`cas-slot ${winning ? "is-win" : ""} ${last && last.mult >= 15 && !spin ? "is-big" : ""} ${spin ? "is-spinning" : ""}`}>
        <div className="cas-slot__lights" aria-hidden>
          {Array.from({ length: 9 }, (_, i) => (
            <i key={i} className={(Math.floor(now / (spin || winning ? 120 : 300)) + i) % 2 ? "is-on" : ""} />
          ))}
        </div>
        <div className="cas-slot__body">
          <div className="cas-reels">
            {[0, 1, 2].map((i) => {
              const rolling = !!spin && i >= stopsDone;
              const s = rolling ? SL_SYMBOLS[(Math.floor(now / 70) + i * 2) % SL_SYMBOLS.length] : shown[i];
              const justStopped = !!spin && i === stopsDone - 1;
              return (
                <div key={i} className={`cas-reel ${rolling ? "is-rolling" : ""} ${justStopped ? "is-stop" : ""}`}>
                  <Sym s={s} />
                </div>
              );
            })}
          </div>
          <button type="button" className={`cas-lever ${Date.now() - lever < 450 ? "is-pulled" : ""}`} onClick={pull} disabled={!!spin || !open} aria-label="Palanca">
            <i />
          </button>
        </div>
        <div className="cas-slot__msg" aria-live="polite">
          {spin ? "…" : last ? (last.win > 0 ? (last.mult === 1 ? `Recuperas tu apuesta (${fmt(last.win)})` : `×${last.mult} · +${fmt(last.win)} ${cur}`) : "Nada esta vez") : "¡Suerte!"}
        </div>
      </div>
      <Chips cfg={v.cfg} value={bet} onPick={setBet} />
      <div className="cas-row">
        <button type="button" className="cas-btn is-main cas-pull" disabled={!!spin || !open} onClick={pull}>
          {spin ? "Girando…" : `Girar · ${fmt(bet)}`}
        </button>
      </div>
      <div className="cas-actions">
        <span className="cas-bal">
          Saldo: <b>{balance === null ? "—" : fmt(balance)}</b> {cur}
        </span>
      </div>
      <div className="cas-paytable" aria-label="Premios">
        {(Object.keys(SL_THREE) as SlSymbol[]).map((k) => (
          <span key={k}>
            <Sym s={k} />
            <Sym s={k} />
            <Sym s={k} />
            <b>×{SL_THREE[k]}</b>
          </span>
        ))}
        <span>
          <Sym s="cherry" />
          <Sym s="cherry" /> <small>(dos)</small>
          <b>×2</b>
        </span>
        <span>
          <Sym s="cherry" /> <small>en el 1.º</small>
          <b>×1</b>
        </span>
      </div>
    </Shell>
  );
}
