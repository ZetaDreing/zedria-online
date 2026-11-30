// Pesca en el muelle: el minijuego (inspirado en Stardew Valley), la
// pescadería (vender) y la tienda de pesca (equipo, carnada, colección).
// Todo lo que vale dinero lo decide el servidor; aquí solo se dibuja y se
// manda lo que hace el jugador.

import { useEffect, useRef, useState } from "react";
import {
  BAIT,
  QUALITY,
  RARITY_INFO,
  RARITY_ORDER,
  SPECIES,
  SPECIES_BY_ID,
  START_PROGRESS,
  dayPart,
  gameClock,
  isNight,
  type BaitId,
  type Caught,
  type FightParams,
  type GearId,
  type Rarity,
} from "@/hotel/fishing";
import { Shell, useBanner, useTick } from "./Casino";
import { artUrl } from "./render";
import { play } from "./sounds";

const fmt = (n: number) => n.toLocaleString("es-MX");
/** ¿Está escribiendo (en el chat, por ejemplo)? Entonces la barra espaciadora es un espacio */
const typing = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
};

export interface FishStateMsg {
  now: number;
  cfg: { on: boolean; mult: number };
  online: boolean;
  /** Lo que la app todavía le debe pagar (ventas con la app cerrada) */
  owed?: number;
  gear: Record<GearId, number>;
  bait: Record<BaitId, number>;
  bag: Caught[];
  bagMax: number;
  energy: number;
  energyMax: number;
  energyAt: number;
  dex: Record<string, { n: number; best: number }>;
  caught: number;
  earned: number;
  dayFish: string;
  night: boolean;
  top: Array<{ login: string; name: string; sp: string; cm: number; price: number }>;
  shop: {
    gear: Array<{ id: GearId; name: string; levels: string[]; prices: number[]; effects: string[] }>;
    supplies: Array<{ id: string; name: string; emoji: string; desc: string; price: number; qty: number }>;
  };
  got?: Caught & { isNew: boolean; record: boolean; treasure?: Treasure };
  sold?: { n: number; total: number; text: string; later?: boolean };
  bought?: { item: string; text: string };
  /** Cuándo llegó (para saber que es nuevo) */
  at: number;
  /** Diferencia de relojes con el servidor */
  skew: number;
}

/** Lo que traía el cofre del tesoro */
export interface Treasure {
  tier: string;
  coins: number;
  bait: Partial<Record<BaitId, number>>;
  energy: boolean;
  /** ¿La app del streamer estaba abierta? (si no, se paga cuando la abra) */
  online: boolean;
}

/** Último aviso de la pesca («fs»): esperando, peleando, se escapó… */
export interface FishEvt {
  /** reset: la página lo pone (al reconectar o cerrar la ventana) para empezar de cero */
  st: "wait" | "fight" | "early" | "late" | "lost" | "reset";
  biteAt?: number;
  now?: number;
  fight?: FightParams;
  rarity?: Rarity;
  text?: string;
  at: number;
}

export function FishIcon({ sp, size = 2, unknown }: { sp: string; size?: number; unknown?: boolean }) {
  return <img className={`fs-icon ${unknown ? "is-unknown" : ""}`} src={artUrl(`fish_${sp}`)} width={32 * size} height={20 * size} alt="" draggable={false} />;
}

const priceWithMult = (p: number, s: FishStateMsg) => Math.max(1, Math.round((p * s.cfg.mult) / 100));

function Energy({ s, now }: { s: FishStateMsg; now: number }) {
  // La energía se recupera 1 por minuto (se calcula aquí para que suba sola)
  // (s.energy ya incluye lo recuperado hasta s.now; aquí se suma lo que va después)
  const tick = (t: number) => Math.floor((t - s.energyAt) / 60_000);
  const regen = s.energy < s.energyMax ? tick(now - s.skew) - tick(s.now) : 0;
  const e = Math.min(s.energyMax, s.energy + Math.max(0, regen));
  return (
    <div className="fs-energy" title="Cada lanzamiento gasta 1. Se recupera 1 por minuto.">
      <span>⚡ {e}/{s.energyMax}</span>
      <i>
        <b style={{ width: `${(e / s.energyMax) * 100}%` }} />
      </i>
    </div>
  );
}

// ════════════════════ minijuego ════════════════════

interface GameState {
  barY: number;
  barV: number;
  fishY: number;
  fishV: number;
  target: number;
  nextChange: number;
  progress: number;
  perfect: boolean;
  t: number;
  holding: boolean;
  done: boolean;
  lastReel: number;
}

/**
 * La pelea: mantén el pez dentro de la barra verde (presiona para subir, suelta
 * para bajar). Dentro se llena el progreso; fuera se vacía.
 */
function FightGame({ p, rarity, onEnd }: { p: FightParams; rarity: Rarity; onEnd: (ok: boolean, perfect: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const st = useRef<GameState>({ barY: 1 - p.bar, barV: 0, fishY: 0.75, fishV: 0, target: 0.5, nextChange: 0, progress: START_PROGRESS, perfect: true, t: 0, holding: false, done: false, lastReel: 0 });
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  const [hint, setHint] = useState(true);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.code === "Space" || e.key === " ") && !typing(e)) {
        e.preventDefault();
        st.current.holding = true;
        setHint(false);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.key === " ") st.current.holding = false;
    };
    const release = () => {
      st.current.holding = false;
    };
    const hidden = () => {
      if (document.hidden) st.current.holding = false;
    };
    // En fase de captura: la ventana (FloatWin) se traga el pointerup para que no
    // le llegue al juego de abajo, y sin esto la barra se quedaba subiendo sola
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const color = RARITY_INFO[rarity].color;
    const speed = 0.28 + (p.diff / 100) * 1.6;
    const pull = 3.4 + p.diff / 12;
    const pick = (g: GameState) => {
      const beh = p.beh === "mixed" ? (["smooth", "dart", "sinker", "floater"] as const)[Math.floor(Math.random() * 4)] : p.beh;
      const r = Math.random();
      // (los del fondo no se quedan quietos abajo: si no, se sacaban sin hacer nada)
      g.target = beh === "sinker" ? 0.3 + r * 0.62 : beh === "floater" ? 0.04 + r * 0.6 : beh === "dart" ? (r < 0.5 ? r * 0.36 : 0.62 + r * 0.3) : 0.05 + r * 0.88;
      const calm = 1.35 - p.diff / 100;
      g.nextChange = g.t + (beh === "dart" ? 0.25 + Math.random() * 0.6 : 0.5 + Math.random() * 1.2) * calm;
    };
    const step = (dt: number) => {
      const g = st.current;
      if (g.done) return;
      g.t += dt;
      // Barra: subes mientras presionas; si no, cae (y rebota en el fondo)
      g.barV += (g.holding ? -3.4 : 2.7) * dt;
      g.barV = Math.max(-1.7, Math.min(1.7, g.barV));
      g.barY += g.barV * dt;
      if (g.barY < 0) {
        g.barY = 0;
        g.barV = 0;
      }
      if (g.barY > 1 - p.bar) {
        g.barY = 1 - p.bar;
        g.barV = -g.barV * 0.35;
      }
      // Pez: va hacia su objetivo con su forma de nadar
      if (g.t >= g.nextChange) pick(g);
      g.fishV += (g.target - g.fishY) * pull * dt * (p.beh === "dart" ? 1.6 : 1);
      g.fishV *= Math.pow(0.9, dt * 60);
      g.fishV = Math.max(-speed, Math.min(speed, g.fishV));
      g.fishY = Math.max(0.03, Math.min(0.97, g.fishY + g.fishV * dt));
      // Progreso
      const inBar = g.fishY >= g.barY && g.fishY <= g.barY + p.bar;
      g.progress += (inBar ? p.gain : -p.drain) * dt;
      if (!inBar && g.t > 0.6) g.perfect = false;
      if (inBar && g.t - g.lastReel > 0.11) {
        g.lastReel = g.t;
        play("reel");
      }
      if (g.progress >= 1 || g.progress <= 0) {
        g.done = true;
        endRef.current(g.progress >= 1, g.perfect);
      }
    };
    const draw = () => {
      const c = canvas.current;
      if (!c) return;
      const g = c.getContext("2d")!;
      const g2 = st.current;
      const W = c.width;
      const H = c.height;
      const tubeX = 12;
      const tubeW = 52;
      const pad = 10;
      const th = H - pad * 2;
      g.clearRect(0, 0, W, H);
      // marco de madera
      g.fillStyle = "#a0663a";
      roundRectPath(g, 2, 2, W - 4, H - 4, 12);
      g.fill();
      // tubo de agua
      g.fillStyle = "#4f8fb0";
      roundRectPath(g, tubeX, pad, tubeW, th, 8);
      g.fill();
      // burbujas
      g.fillStyle = "rgba(255,255,255,0.25)";
      for (let k = 0; k < 6; k++) {
        const by = pad + th - (((g2.t * 30 + k * 47) % th) | 0);
        g.fillRect(tubeX + 8 + ((k * 13) % (tubeW - 16)), by, 3, 3);
      }
      // barra verde
      const inBar = g2.fishY >= g2.barY && g2.fishY <= g2.barY + p.bar;
      g.fillStyle = inBar ? "#8fd6a5" : "#7cc29a";
      g.globalAlpha = 0.9;
      roundRectPath(g, tubeX + 3, pad + g2.barY * th, tubeW - 6, p.bar * th, 6);
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = "#3f8a5f";
      g.lineWidth = 2;
      g.stroke();
      // el pez
      const fy = pad + g2.fishY * th;
      const fx = tubeX + tubeW / 2;
      const wig = Math.sin(g2.t * 14) * 2;
      g.fillStyle = color;
      g.strokeStyle = "#2f2f38";
      g.lineWidth = 1.5;
      g.beginPath();
      g.ellipse(fx + wig * 0.3, fy, 11, 7, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(fx + 9, fy);
      g.lineTo(fx + 18, fy - 6 + wig);
      g.lineTo(fx + 18, fy + 6 + wig);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = "#2f2f38";
      g.fillRect(fx - 6, fy - 2, 2, 2);
      // progreso (a la derecha)
      const px = tubeX + tubeW + 8;
      const pw = 12;
      g.fillStyle = "#5a3522";
      roundRectPath(g, px, pad, pw, th, 5);
      g.fill();
      const prog = Math.max(0, Math.min(1, g2.progress));
      g.fillStyle = prog < 0.3 ? "#e0525f" : prog < 0.7 ? "#f6d365" : "#7cc29a";
      roundRectPath(g, px + 2, pad + th * (1 - prog), pw - 4, th * prog, 4);
      g.fill();
    };
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      step(dt);
      draw();
      if (!st.current.done) raf = requestAnimationFrame(loop);
    };
    pick(st.current);
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [p, rarity]);

  return (
    <div
      className="fs-fight"
      onPointerDown={(e) => {
        e.preventDefault();
        // Solo con el botón principal (o el dedo): el derecho no se suelta igual
        if (e.button !== 0) return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* algunos navegadores no dejan capturar */
        }
        st.current.holding = true;
        setHint(false);
      }}
      onPointerUp={() => {
        st.current.holding = false;
      }}
      onLostPointerCapture={() => {
        st.current.holding = false;
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas ref={canvas} width={92} height={300} />
      <div className="fs-fight__side">
        <b style={{ color: RARITY_INFO[rarity].color }}>{rarity === "tesoro" ? "¡¿Algo pesado y brillante?!" : RARITY_INFO[rarity].name}</b>
        <p>{hint ? "Mantén presionado (o la barra espaciadora) para subir la barra verde. Suelta para bajar." : "¡Mantén al pez dentro de la barra verde!"}</p>
      </div>
    </div>
  );
}

function roundRectPath(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

// ════════════════════ panel de pesca ════════════════════

type Phase = "idle" | "casting" | "wait" | "bite" | "fight" | "landing" | "result";

export function FishingPanel({
  s,
  evt,
  target,
  atSpot,
  send,
  onBite,
  onClose,
  onMarket,
  onAuto,
  errAt = 0,
}: {
  s: FishStateMsg | null;
  evt: FishEvt | null;
  /** Casilla de agua elegida (null = aún no toca el agua) */
  target: { x: number; y: number } | null;
  /** ¿Ya llegó caminando a la orilla? */
  atSpot: boolean;
  send: (m: Record<string, unknown>) => void;
  /** Avisar a la vista del cuarto que picó (el «!» sobre el avatar) */
  onBite: (on: boolean) => void;
  onClose: () => void;
  onMarket: () => void;
  /** Elegir solo el agua más cercana (y caminar a la orilla) */
  onAuto: () => void;
  /** Hora del último error del servidor (para no quedarse esperando) */
  errAt?: number;
}) {
  const now = useTick(100);
  const [phase, setPhase] = useState<Phase>("idle");
  const [bait, setBait] = useState<BaitId | "">(() => {
    try {
      return (localStorage.getItem("club-bait") as BaitId) || "";
    } catch {
      return "";
    }
  });
  const [biteAt, setBiteAt] = useState(0);
  const [fight, setFight] = useState<{ p: FightParams; rarity: Rarity } | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string; got?: FishStateMsg["got"] } | null>(null);
  const [banner, showBanner] = useBanner();
  // Lo que llegó antes de abrir la ventana no cuenta (antes un aviso viejo de
  // «esperando» o «pelea» se repetía al volver a abrirla y se quedaba trabada)
  const lastEvt = useRef(evt?.at ?? 0);
  /** Los errores de antes de abrir la ventana no cuentan */
  const lastErrSeen = useRef(Date.now());
  /** Para no mandar «enganchar» dos veces en el mismo lanzamiento */
  const hooked = useRef(0);
  const lastGot = useRef(s?.at ?? 0);

  useEffect(() => {
    try {
      localStorage.setItem("club-bait", bait);
    } catch {
      /* sin almacenamiento */
    }
  }, [bait]);
  // Si se acabó esa carnada, «sin carnada»
  useEffect(() => {
    if (bait && s && (s.bait[bait] ?? 0) < 1) setBait("");
  }, [s, bait]);

  // Mensajes del servidor
  useEffect(() => {
    if (!evt || evt.at <= lastEvt.current) return;
    lastEvt.current = evt.at;
    if (evt.st === "reset") {
      // Se reconectó: lo que estaba pasando ya no existe en el servidor
      onBite(false);
      setPhase("idle");
      setFight(null);
      return;
    }
    if (evt.st === "wait") {
      // El momento en que pica, en el reloj de aquí
      setBiteAt(Date.now() + ((evt.biteAt ?? 0) - (evt.now ?? 0)));
      setPhase("wait");
      setResult(null);
      play("plop");
    } else if (evt.st === "fight" && evt.fight && evt.rarity) {
      setFight({ p: evt.fight, rarity: evt.rarity });
      setPhase("fight");
      onBite(false);
    } else {
      // early / late / lost
      onBite(false);
      setPhase("result");
      setResult({ ok: false, text: evt.text ?? "Se escapó…" });
      play("escape");
      if (evt.st === "lost" && evt.rarity === "tesoro") showBanner({ kind: "lose", text: "¡NOOO!", sub: "Se te escapó un cofre del tesoro…" });
      else if (evt.st === "lost" && evt.rarity && (evt.rarity === "epico" || evt.rarity === "legendario")) showBanner({ kind: "lose", text: "¡Se escapó!", sub: `Era ${RARITY_INFO[evt.rarity].name.toLowerCase()}…` });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evt?.at]);

  // Lo que sacaste (llega con el estado)
  useEffect(() => {
    if (!s?.got || s.at <= lastGot.current) return;
    lastGot.current = s.at;
    const got = s.got;
    const sp = SPECIES_BY_ID[got.sp];
    setPhase("result");
    setResult({ ok: true, text: "", got });
    if (got.treasure) {
      // ¡El cofre! Fanfarria, monedas y cartel grande
      // (primero tiembla cerrado; al abrirse, la fanfarria y el cartel)
      const t = got.treasure;
      play("catch");
      window.setTimeout(() => {
        play("win");
        showBanner({ kind: "big", text: "¡COFRE DEL TESORO!", sub: `${t.tier} · +${fmt(t.coins)}` });
      }, 900);
      window.setTimeout(() => play("coin"), 1300);
      window.setTimeout(() => play("coin"), 1600);
    } else if (sp.rarity === "legendario" || sp.rarity === "epico") {
      play("win");
      showBanner({ kind: "big", text: sp.rarity === "legendario" ? "¡LEGENDARIO!" : "¡ÉPICO!", sub: `${sp.name} · ${got.cm} cm` });
    } else if (got.isNew) {
      play("catch");
      showBanner({ kind: "win", text: "¡Nuevo en tu colección!", sub: sp.name });
    } else play(sp.rarity === "basura" ? "pop" : "catch");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.at]);

  // «Sacándolo…»: si el servidor no contesta (o contesta con un error), no se
  // queda colgado: se da por perdido y se puede volver a lanzar
  // Lo mismo al lanzar (si el servidor no contesta, se puede volver a intentar)
  useEffect(() => {
    if (phase !== "landing" && phase !== "casting") return;
    const t = window.setTimeout(
      () => {
        send({ t: "fs-cancel" });
        onBite(false);
        setPhase(phase === "casting" ? "idle" : "result");
        if (phase === "landing") {
          setResult({ ok: false, text: "Se escapó…" });
          play("escape");
        }
      },
      phase === "casting" ? 4000 : 5000,
    );
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  // Un error del servidor (no se pudo lanzar, etc.) destraba la ventana
  useEffect(() => {
    if (!errAt || errAt < lastErrSeen.current) return;
    lastErrSeen.current = errAt + 1;
    if (phase === "casting") setPhase("idle");
    else if (phase === "landing") {
      setPhase("result");
      setResult({ ok: false, text: "Algo falló: vuelve a lanzar" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errAt]);
  // Si de plano nunca contesta al enganchar, tampoco se queda en «¡PICÓ!»
  useEffect(() => {
    if (phase !== "bite") return;
    const t = window.setTimeout(() => {
      send({ t: "fs-cancel" });
      onBite(false);
      setPhase("result");
      setResult({ ok: false, text: "Tarde: el pez se llevó la carnada" });
    }, 6000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Si se fue caminando de la orilla mientras esperaba, se recoge la caña
  useEffect(() => {
    if (!target && (phase === "wait" || phase === "bite" || phase === "casting")) {
      send({ t: "fs-cancel" });
      onBite(false);
      setPhase("idle");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, phase]);

  // ¡Picó! (aviso con sonido; hay poco tiempo para engancharlo)
  useEffect(() => {
    if (phase === "wait" && biteAt && now >= biteAt) {
      setPhase("bite");
      onBite(true);
      play("bite");
    }
    if (phase === "bite" && now > biteAt + 2100 && hooked.current !== biteAt) {
      // No le dio a tiempo: el servidor contesta «tarde»
      hooked.current = biteAt;
      send({ t: "fs-hook" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, phase, biteAt]);

  const cast = () => {
    if (!target || !s || (phase !== "idle" && phase !== "result")) return;
    setPhase("casting");
    play("cast");
    send({ t: "fs-cast", tx: target.x, ty: target.y, bait: bait || undefined });
  };
  const hook = () => {
    if ((phase !== "wait" && phase !== "bite") || hooked.current === biteAt) return;
    hooked.current = biteAt;
    send({ t: "fs-hook" });
    if (phase === "wait") play("pop");
  };
  // Espacio / clic en el panel: enganchar
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (typing(e)) return;
      if ((e.code === "Space" || e.key === " ") && (phase === "wait" || phase === "bite")) {
        e.preventDefault();
        hook();
      } else if ((e.code === "Space" || e.key === " ") && (phase === "idle" || phase === "result") && atSpot && target) {
        e.preventDefault();
        cast();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  // Cerrar el panel recoge la caña
  useEffect(
    () => () => {
      onBite(false);
      send({ t: "fs-cancel" });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const bagFull = !!s && s.bag.length >= s.bagMax;
  const sub = !s
    ? "Cargando…"
    : phase === "casting"
      ? "Lanzando…"
      : phase === "wait"
      ? "Esperando a que piquen…"
      : phase === "bite"
        ? "¡PICÓ! ¡Engánchalo!"
        : phase === "fight"
          ? "¡Pelea!"
          : `${dayPart(now).icon} ${gameClock(now)} · ${isNight(now) ? "salen los nocturnos" : "de día"} · Cubeta ${s.bag.length}/${s.bagMax}`;

  return (
    <Shell title="🎣 Pesca" sub={sub} onClose={onClose} banner={banner}>
      {!s ? (
        <p className="cas-help">Cargando…</p>
      ) : !s.cfg.on ? (
        <p className="cas-closed">La pesca está cerrada por ahora.</p>
      ) : (
        <>
          <Energy s={s} now={now} />
          <div className="fs-stage">
          {phase === "fight" && fight ? (
            <FightGame
              p={fight.p}
              rarity={fight.rarity}
              onEnd={(ok, perfect) => {
                setPhase("landing");
                send({ t: "fs-done", ok, perfect });
              }}
            />
          ) : phase === "wait" || phase === "bite" ? (
            <button type="button" className={`fs-wait ${phase === "bite" ? "is-bite" : ""}`} onPointerDown={hook}>
              <span className="fs-bobber" aria-hidden />
              <b>{phase === "bite" ? "¡PICÓ! ¡Toca ya!" : "Esperando…"}</b>
              <small>{phase === "bite" ? "o presiona la barra espaciadora" : "Si tocas antes de que pique, se espanta"}</small>
            </button>
          ) : phase === "landing" || phase === "casting" ? (
            <div className="fs-wait">
              <b>{phase === "casting" ? "Lanzando…" : "Sacándolo…"}</b>
            </div>
          ) : (
            <>
              {result && (
                <div className={`fs-result ${result.ok ? "is-ok" : ""}`}>
                  {result.got ? (
                    result.got.treasure ? (
                      <TreasureCard t={result.got.treasure} />
                    ) : (
                      <CaughtCard c={result.got} s={s} isNew={result.got.isNew} record={result.got.record} />
                    )
                  ) : (
                    <p>{result.text}</p>
                  )}
                </div>
              )}
              <div className="fs-bait" role="radiogroup" aria-label="Carnada">
                <button type="button" role="radio" aria-checked={!bait} className={!bait ? "is-on" : ""} onClick={() => (play("click"), setBait(""))}>
                  Sin carnada
                </button>
                {BAIT.map((b) => (
                  <button key={b.id} type="button" role="radio" aria-checked={bait === b.id} className={bait === b.id ? "is-on" : ""} disabled={(s.bait[b.id] ?? 0) < 1} title={b.desc} onClick={() => (play("click"), setBait(b.id))}>
                    {b.emoji} {b.name} <i>{s.bait[b.id] ?? 0}</i>
                  </button>
                ))}
              </div>
              {bagFull ? (
                <div className="cas-row">
                  <p className="cas-help">Tu cubeta está llena.</p>
                  <button type="button" className="cas-btn is-main" onClick={onMarket}>
                    Ir a vender
                  </button>
                </div>
              ) : !target ? (
                <div className="cas-row">
                  <p className="fs-tip">👆 Toca el agua para elegir dónde lanzar, o</p>
                  <button type="button" className="cas-btn is-main" onClick={onAuto}>
                    Ir a la orilla más cercana
                  </button>
                </div>
              ) : !atSpot ? (
                <p className="fs-tip">Caminando a la orilla…</p>
              ) : (
                <div className="cas-row">
                  <button type="button" className="cas-btn is-main cas-pull" onClick={cast}>
                    🎣 Lanzar
                  </button>
                </div>
              )}
            </>
          )}
          </div>
          <p className="cas-help">
            Del día: <b>{SPECIES_BY_ID[s.dayFish]?.name}</b> vale el doble · Cubeta {s.bag.length}/{s.bagMax}
          </p>
        </>
      )}
    </Shell>
  );
}

/** El cofre abriéndose: primero cerrado y temblando, luego abre y salen monedas */
function TreasureCard({ t }: { t: Treasure }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setOpen(true), 900);
    return () => window.clearTimeout(id);
  }, []);
  const extras = [
    ...Object.entries(t.bait).map(([b, n]) => `${BAIT.find((x) => x.id === b)?.emoji ?? ""} ${n} ${BAIT.find((x) => x.id === b)?.name.toLowerCase() ?? b}`),
    ...(t.energy ? ["⚡ energía llena"] : []),
  ];
  return (
    <div className={`fs-chest ${open ? "is-open" : ""}`}>
      <div className="fs-chest__art">
        <FishIcon sp={open ? "cofre_open" : "cofre"} size={4} />
        {open && (
          <span className="fs-chest__coins" aria-hidden>
            {Array.from({ length: 10 }, (_, k) => (
              <i key={k} style={{ ["--k" as string]: k }} />
            ))}
          </span>
        )}
      </div>
      <div className="fs-chest__info">
        <b>{open ? t.tier : "¡Un cofre del tesoro!"}</b>
        {open ? (
          <>
            <span className="fs-chest__coinsTxt">+{fmt(t.coins)}</span>
            <small>{extras.join(" · ")}</small>
            {!t.online && <small>Las monedas te llegan en cuanto el streamer abra la app.</small>}
          </>
        ) : (
          <small>Abriéndolo…</small>
        )}
      </div>
    </div>
  );
}

function Stars({ q }: { q: number }) {
  return q > 1 ? <span className={`fs-stars q${q}`}>{QUALITY[q - 1].star}</span> : null;
}

function CaughtCard({ c, s, isNew, record }: { c: Caught; s: FishStateMsg; isNew?: boolean; record?: boolean }) {
  const sp = SPECIES_BY_ID[c.sp];
  const r = RARITY_INFO[sp.rarity];
  return (
    <div className="fs-card" style={{ ["--rar" as string]: r.color }}>
      <FishIcon sp={c.sp} size={3} />
      <div>
        <b>
          {sp.name} <Stars q={c.q} />
        </b>
        <small>
          <span className="fs-rar">{r.name}</span> · {c.cm} cm{c.day ? " · ⭐ del día" : ""}
        </small>
        <small>
          Vale <b>{fmt(priceWithMult(c.price, s))}</b>
          {isNew ? " · ¡nuevo!" : record ? " · ¡tu récord!" : ""}
        </small>
      </div>
    </div>
  );
}

// ════════════════════ pescadería (vender) ════════════════════

export function MarketPanel({ s, cur, send, onClose }: { s: FishStateMsg | null; cur: string; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  const [banner, showBanner] = useBanner();
  const lastSold = useRef(s?.at ?? 0);
  useEffect(() => {
    if (!s?.sold || s.at <= lastSold.current) return;
    lastSold.current = s.at;
    play("coin");
    showBanner({ kind: "win", text: `+${fmt(s.sold.total)} ${cur}`, sub: s.sold.later ? "Por cobrar: llega cuando el streamer abra la app" : s.sold.text.replace(/^🐟 /, "") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.at]);
  const total = s ? priceWithMult(s.bag.reduce((t, x) => t + x.price, 0), s) : 0;
  const bag = s ? [...s.bag].sort((a, b) => b.price - a.price) : [];
  return (
    <Shell title="🐟 Pescadería" sub={s ? `Tu cubeta: ${s.bag.length}/${s.bagMax}` : "Cargando…"} onClose={onClose} fixed banner={banner}>
      {s && (
        <>
          <p className="fs-day">
            ⭐ Pez del día: <FishIcon sp={s.dayFish} size={1} /> <b>{SPECIES_BY_ID[s.dayFish]?.name}</b> (vale el doble)
          </p>
          {bag.length ? (
            <div className="fs-bag">
              {bag.map((c) => {
                const sp = SPECIES_BY_ID[c.sp];
                return (
                  <div key={c.n} className="fs-bagrow" style={{ ["--rar" as string]: RARITY_INFO[sp.rarity].color }}>
                    <FishIcon sp={c.sp} size={1.5} />
                    <span>
                      <b>
                        {sp.name} <Stars q={c.q} />
                      </b>
                      <small>
                        {c.cm} cm · {RARITY_INFO[sp.rarity].name}
                        {c.day ? " · ⭐" : ""}
                      </small>
                    </span>
                    <button type="button" className="cas-btn" onClick={() => send({ t: "fs-sell", ids: [c.n] })}>
                      {fmt(priceWithMult(c.price, s))}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="cas-help">Tu cubeta está vacía. ¡Ve a pescar!</p>
          )}
          <div className="cas-actions">
            <span className="cas-bal">
              Ganado pescando: <b>{fmt(s.earned)}</b> {cur}
            </span>
            <button type="button" className="cas-btn is-main" disabled={!bag.length} onClick={() => send({ t: "fs-sell", all: true })}>
              Vender todo · {fmt(total)}
            </button>
          </div>
          {(s.owed ?? 0) > 0 && (
            <p className="fs-owed">
              ⏳ Por cobrar: <b>+{fmt(s.owed ?? 0)}</b> {cur} · se suma a tu saldo en cuanto el streamer abra la app
            </p>
          )}
          {!s.online && !(s.owed ?? 0) && <p className="cas-help">La app del streamer está cerrada: igual puedes vender, lo que ganes se suma a tu saldo cuando la abra.</p>}
        </>
      )}
    </Shell>
  );
}

// ════════════════════ tienda de pesca y colección ════════════════════

export function TacklePanel({
  s,
  cur,
  balance,
  buying,
  tab: tab0,
  send,
  onClose,
}: {
  s: FishStateMsg | null;
  cur: string;
  balance: number | null;
  buying: string | null;
  tab?: "gear" | "dex";
  send: (m: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"gear" | "bait" | "dex">(tab0 ?? "gear");
  const [banner, showBanner] = useBanner();
  const lastBought = useRef(s?.at ?? 0);
  useEffect(() => {
    if (!s?.bought || s.at <= lastBought.current) return;
    lastBought.current = s.at;
    play("gift");
    showBanner({ kind: "win", text: "¡Comprado!", sub: s.bought.text.replace(/^\S+ /, "") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.at]);
  const buy = (item: string) => {
    play("click");
    send({ t: "fs-buy", item });
  };
  const seen = s ? Object.keys(s.dex).length : 0;
  return (
    <Shell title="🛒 Tienda de pesca" sub={s ? `Saldo: ${balance === null ? "—" : fmt(balance)} ${cur}` : "Cargando…"} onClose={onClose} fixed banner={banner}>
      <div className="fs-tabs" role="tablist">
        {(
          [
            ["gear", "🎣 Equipo"],
            ["bait", "🪱 Carnada"],
            ["dex", `📖 Colección ${seen}/${SPECIES.length}`],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => (play("click"), setTab(id))}>
            {label}
          </button>
        ))}
      </div>
      {s && tab === "gear" && (
        <div className="fs-shop">
          {s.shop.gear.map((g) => {
            const lvl = s.gear[g.id] ?? 0;
            const max = lvl >= g.prices.length - 1;
            const price = max ? 0 : g.prices[lvl + 1];
            return (
              <div key={g.id} className="fs-item">
                <div>
                  <b>{g.levels[lvl]}</b>
                  <small>{g.effects[lvl]}</small>
                  {!max && <small className="fs-next">Siguiente: {g.effects[lvl + 1]}</small>}
                  <div className="fs-levels">
                    {g.levels.map((_, i) => (
                      <i key={i} className={i <= lvl ? "is-on" : ""} />
                    ))}
                  </div>
                </div>
                {max ? (
                  <span className="fs-max">Máximo</span>
                ) : (
                  <button type="button" className="cas-btn is-main" disabled={!s.online || buying !== null} onClick={() => buy(`gear:${g.id}`)} title={`Siguiente: ${g.levels[lvl + 1]} — ${g.effects[lvl + 1]}`}>
                    {buying === `gear:${g.id}` ? "Cobrando…" : `${g.levels[lvl + 1]} · ${fmt(price)}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {s && tab === "bait" && (
        <div className="fs-shop">
          {s.shop.supplies.map((x) => (
            <div key={x.id} className="fs-item">
              <div>
                <b>
                  {x.emoji} {x.name}
                </b>
                <small>{x.desc}</small>
              </div>
              <button type="button" className="cas-btn is-main" disabled={!s.online || buying !== null} onClick={() => buy(x.id)}>
                {buying === x.id ? "Cobrando…" : fmt(x.price)}
              </button>
            </div>
          ))}
          <p className="cas-help">
            Tienes: 🪱 {s.bait.lombriz ?? 0} · ✨ {s.bait.brillante ?? 0} · 🌟 {s.bait.dorada ?? 0}
          </p>
        </div>
      )}
      {s && tab === "dex" && (
        <>
          <div className="fs-dex">
            {RARITY_ORDER.flatMap((r) => SPECIES.filter((x) => x.rarity === r)).map((sp) => {
              const d = s.dex[sp.id];
              return (
                <div key={sp.id} className={`fs-dexcell ${d ? "" : "is-unknown"}`} style={{ ["--rar" as string]: RARITY_INFO[sp.rarity].color }} title={d ? sp.desc : "Aún no lo atrapas"}>
                  <FishIcon sp={sp.id} size={1.5} unknown={!d} />
                  <b>{d ? sp.name : "???"}</b>
                  <small>{d ? `×${d.n} · récord ${d.best} cm` : `${RARITY_INFO[sp.rarity].name}${sp.time ? ` · ${sp.time === "noche" ? "🌙" : "☀️"}` : ""}`}</small>
                </div>
              );
            })}
          </div>
          {s.top.length > 0 && (
            <div className="fs-top">
              <b>🏆 Mejores piezas de hoy</b>
              {s.top.map((x, i) => (
                <span key={i}>
                  {i + 1}. {x.name}: {SPECIES_BY_ID[x.sp]?.name} {x.cm} cm
                </span>
              ))}
            </div>
          )}
          <p className="cas-help">
            Has pescado {fmt(s.caught)} {s.caught === 1 ? "pieza" : "piezas"} y ganado {fmt(s.earned)} {cur}.
          </p>
        </>
      )}
      {s && !s.online && tab !== "dex" && <p className="cas-closed">La tienda abre cuando el streamer tiene la app abierta.</p>}
    </Shell>
  );
}
