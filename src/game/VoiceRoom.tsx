/**
 * Chat de voz del club: el mismo en todas las salas que lo tienen (karaoke y la
 * mina). Cada sala es su propio canal: oyes a quien está en tu misma sala. Al
 * cambiar de sala (bajar de piso en la mina) te vuelves a conectar solo.
 * Si el equipo te silencia el micrófono, es en todo el club.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { Room } from "@/hotel/model";
import { voiceChannel } from "@/hotel/voice-rooms";
import { KARA } from "./kara-fx";
import { MIC_DEFAULT, MIC_MAX_GAIN, VoiceChat, gateThreshold, type MicSettings, type VoicePeer } from "./voice";
import { Shell } from "./Casino";
import { play } from "./sounds";

type Msg = Record<string, unknown>;

const listeners = new Set<(m: Msg) => void>();
/** Los mensajes «vc-…» llegan aquí */
export function voiceEmit(m: Msg): void {
  for (const f of listeners) f(m);
}
export const isVoiceMsg = (t: string): boolean => t.startsWith("vc-");

export interface VoiceRoomArgs {
  room: Room | null;
  me: string;
  send: (m: Msg) => void;
  toast: (ok: boolean, text: string) => void;
}

export type VoiceRoomApi = ReturnType<typeof useVoiceRoom>;

export function useVoiceRoom(a: VoiceRoomArgs) {
  const owner = a.room?.owner ?? null;
  /** El canal de voz (cada sala con voz es el suyo) */
  const channel = voiceChannel(owner);
  const prevChannel = useRef<string | null>(null);
  const allowed = !!channel;
  const [, setTick] = useState(0);
  const [panel, setPanel] = useState<null | "voces" | "mic">(null);
  const L = useRef(a);
  L.current = a;
  const voice = useMemo(() => new VoiceChat((m) => L.current.send(m), () => setTick((n) => n + 1)), []);
  /** Quería estar en el chat de voz (y con micrófono o no): al cambiar de sala se reconecta solo */
  const want = useRef<null | { mic: boolean }>(null);
  const meter = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const f = (m: Msg) => {
      voice.handle(m);
      if (m.t === "vc-out") {
        want.current = null;
        L.current.toast(false, String(m.why ?? "No cupiste en el chat de voz de aquí"));
      }
    };
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, [voice]);

  // Cambio de sala. De una sala con voz a otra (otro piso de la mina) el servidor
  // te cambia de canal solo y te manda la lista nueva: aquí no se toca nada.
  // Si no, se cierran las conexiones viejas y, si querías voz, se entra de nuevo.
  useEffect(() => {
    const prev = prevChannel.current;
    prevChannel.current = channel;
    if (prev && channel && prev !== channel && voice.joined) return;
    voice.reset(true);
    if (!allowed) {
      want.current = null;
      voice.closeMic();
      setPanel(null);
      return;
    }
    const w = want.current;
    if (w) {
      const t = window.setTimeout(() => void voice.join(w.mic), 400);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel]);

  // Revisión de cada rato: si el servidor ya no nos tiene en el canal o falta
  // alguien (se cortó el internet, se reinició el servidor, falló una conexión),
  // él mismo rearma la voz. Así no hay que salir y volver a entrar.
  useEffect(() => {
    if (!allowed) return;
    let t = 0;
    const tick = () => {
      t = window.setTimeout(tick, 7000 + Math.random() * 3000);
      if (voice.joined) L.current.send({ t: "vc-check", ids: voice.checkIds(), mute: voice.muted || !voice.withMic });
    };
    t = window.setTimeout(tick, 4000 + Math.random() * 2000);
    return () => window.clearTimeout(t);
  }, [allowed, voice]);

  // Quién habla (barritas junto al nombre) y el medidor del botón del micrófono
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      KARA.speaking = voice.joined || voice.micOn ? voice.measure(L.current.me) : new Set();
      if (meter.current) meter.current.style.transform = `scaleY(${voice.muted ? 0 : Math.min(1, voice.myLevel * 2)})`;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [voice]);

  const join = async (mic: boolean) => {
    const why = await voice.join(mic);
    if (why) return L.current.toast(false, why);
    want.current = { mic };
    L.current.toast(true, mic ? "🎙️ Estás en el chat de voz. Usa audífonos para que no se regrese el sonido" : "🎧 Estás escuchando el chat de voz");
  };
  const leave = () => {
    want.current = null;
    voice.leave();
  };
  const peers = voice.list();

  /** Botones de la voz para una barra (cls = clase de los botones) */
  const buttons = (cls: string) =>
    !allowed ? null : voice.joined ? (
      <>
        {voice.withMic && (
          <button type="button" className={`${cls} ${voice.muted ? "" : "is-on"}`} disabled={!!voice.locked} onClick={() => voice.setMute(!voice.muted)} title={voice.locked ?? (voice.muted ? "Prender el micrófono" : "Apagar el micrófono")}>
            {voice.locked ? "🔒 Mic" : voice.muted ? "🔇 Mic" : "🎙️ Mic"}
            {!voice.muted && <i ref={meter} className="ky-meter" />}
          </button>
        )}
        <button type="button" className={cls} onClick={() => (play("open"), setPanel("voces"))} title="Volumen de cada persona y de tu micrófono">
          🎚️ {peers.length + 1}
        </button>
        <button type="button" className={cls} onClick={leave} title="Salir del chat de voz">
          📴 Voz
        </button>
      </>
    ) : (
      <button type="button" className={cls} onClick={() => void join(true)} title="Entrar al chat de voz de esta sala">
        🎙️ Voz
      </button>
    );

  return {
    voice,
    allowed,
    peers,
    join,
    leave,
    buttons,
    panel,
    open: (t: "voces" | "mic") => setPanel(t),
    close: () => setPanel(null),
    panelEl: (onBack?: () => void) =>
      allowed && panel ? <VoicePanel key={panel} tab0={panel} peers={peers} voice={voice} joinVoice={join} onClose={() => setPanel(null)} onBack={onBack ? () => (setPanel(null), onBack()) : undefined} /> : null,
  };
}

/** Barrita flotante de la voz (para las salas que no tienen la del karaoke: la mina) */
export function VoiceDock({ vr }: { vr: VoiceRoomApi }) {
  if (!vr.allowed) return null;
  return (
    <div className="vc-dock" aria-label="Chat de voz">
      {vr.buttons("ky-btn")}
    </div>
  );
}

// ════════════════════ ventana de voces (volumen de cada quien) ════════════════════

export function VoicePanel({ peers, voice, joinVoice, onClose, onBack, tab0 = "voces" }: { peers: VoicePeer[]; voice: VoiceChat; joinVoice: (mic: boolean) => Promise<void>; onClose: () => void; onBack?: () => void; tab0?: "voces" | "mic" }) {
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const [tab, setTab] = useState<"voces" | "mic">(tab0);
  // Las barritas de quién habla se mueven solas
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 120);
    return () => window.clearInterval(id);
  }, []);
  return (
    <Shell title="🎚️ Voces" sub={tab === "mic" ? "Cómo te oyen los demás" : "El volumen de cada quien solo cambia para ti"} onClose={onClose}>
      <div className="fs-tabs" role="tablist">
        {(
          [
            ["voces", "🔊 Voces"],
            ["mic", "🎙️ Mi micrófono"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => (play("click"), setTab(id))}>
            {label}
          </button>
        ))}
      </div>
      {tab === "mic" ? (
        <MicSettingsBody voice={voice} />
      ) : !voice.joined ? (
        <div className="cas-actions">
          <button type="button" className="cas-btn is-main" onClick={() => void joinVoice(true)}>
            🎙️ Entrar con micrófono
          </button>
          <button type="button" className="cas-btn" onClick={() => void joinVoice(false)}>
            🎧 Solo escuchar
          </button>
        </div>
      ) : (
        <>
          <h4 className="mn-h">Tu micrófono</h4>
          {voice.locked && <p className="ky-warn">🔒 {voice.locked}</p>}
          {voice.withMic ? (
            <div className={`ky-vrow is-me ${voice.myLevel > 0.12 && !voice.muted ? "is-talking" : ""}`}>
              <button type="button" className={`ky-vrow__mute ${voice.muted ? "is-off" : ""}`} disabled={!!voice.locked} onClick={() => voice.setMute(!voice.muted)} title={voice.locked ?? (voice.muted ? "Prender tu micrófono" : "Apagar tu micrófono")}>
                {voice.muted ? "🔇" : "🎙️"}
              </button>
              <div className="ky-vrow__main">
                <b>Qué tan fuerte te oyen</b>
                <input type="range" min={0} max={MIC_MAX_GAIN * 100} step={5} value={Math.round(voice.mic.gain * 100)} onChange={(e) => void voice.setMic({ gain: Number(e.target.value) / 100 })} aria-label="Volumen de tu micrófono" />
              </div>
              <span className="ky-vrow__pct">{voice.muted ? "Apagado" : pct(voice.mic.gain)}</span>
              <i className="ky-vrow__lvl" style={{ transform: `scaleX(${voice.muted ? 0 : Math.min(1, voice.myLevel * 2)})` }} />
            </div>
          ) : (
            <p className="cas-help">Entraste solo a escuchar. Para que te oigan, sal del chat de voz y entra con micrófono.</p>
          )}
          <h4 className="mn-h">Los demás ({peers.length})</h4>
          {peers.length === 0 && <p className="cas-help">Todavía no hay nadie más en el chat de voz.</p>}
          {peers.map((p) => {
            const v = voice.peerVolume(p.login);
            return (
              <div key={p.id} className={`ky-vrow ${p.level > 0.12 ? "is-talking" : ""}`}>
                <button type="button" className={`ky-vrow__mute ${v === 0 ? "is-off" : ""}`} onClick={() => voice.setPeerVolume(p.login, v === 0 ? 1 : 0)} title={v === 0 ? `Volver a oír a ${p.name}` : `Silenciar a ${p.name} (solo para ti)`}>
                  {v === 0 ? "🔇" : "🔊"}
                </button>
                <div className="ky-vrow__main">
                  <b>
                    {p.name}
                    {p.mute ? <small> · solo escucha</small> : null}
                    {p.state === "connecting" ? <small> · conectando…</small> : p.state === "failed" ? <small> · no se pudo conectar</small> : null}
                  </b>
                  <input type="range" min={0} max={100} step={5} value={Math.round(v * 100)} onChange={(e) => voice.setPeerVolume(p.login, Number(e.target.value) / 100)} aria-label={`Volumen de ${p.name}`} />
                </div>
                <span className="ky-vrow__pct">{v === 0 ? "Silencio" : pct(v)}</span>
                <i className="ky-vrow__lvl" style={{ transform: `scaleX(${Math.min(1, p.level * 2)})` }} />
              </div>
            );
          })}
          <h4 className="mn-h">Todas las voces</h4>
          <label className="ky-vol is-wide">
            Volumen general
            <input type="range" min={0} max={100} defaultValue={Math.round(voice.volume * 100)} onChange={(e) => voice.setVolume(Number(e.target.value) / 100)} />
          </label>
        </>
      )}
      <div className="cas-actions">
        {tab === "voces" && voice.withMic && (
          <button type="button" className="cas-btn" onClick={() => setTab("mic")}>
            ⚙️ Ajustes del micrófono
          </button>
        )}
        {onBack && (
          <button type="button" className="cas-btn" onClick={onBack}>
            🎵 Ver canciones
          </button>
        )}
      </div>
    </Shell>
  );
}

// ── ajustes del micrófono ──

function Toggle({ on, set, label, hint }: { on: boolean; set: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={`ky-tog ${on ? "is-on" : ""}`} onClick={() => (play("click"), set(!on))}>
      <span className="ky-tog__sw" aria-hidden />
      <span className="ky-tog__txt">
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
    </button>
  );
}

function MicSettingsBody({ voice }: { voice: VoiceChat }) {
  const m = voice.mic;
  const [devs, setDevs] = useState<Array<{ id: string; label: string }>>([]);
  const [err, setErr] = useState<string | null>(null);
  // El medidor se mueve solo
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      tick((n) => n + 1);
    }, 60);
    return () => window.clearInterval(id);
  }, [voice]);
  useEffect(() => {
    void voice.devices().then(setDevs);
  }, [voice, voice.micOn]);
  // Si solo lo estabas probando, se apaga al cerrar
  useEffect(
    () => () => {
      if (!voice.joined && voice.micOn) voice.closeMic();
    },
    [voice],
  );
  const set = async (p: Partial<MicSettings>) => {
    const why = await voice.setMic(p);
    setErr(why);
  };
  const thr = gateThreshold(m.gate);
  const lvl = Math.min(1, voice.rawLevel / 0.3);
  const canTest = !voice.joined || voice.withMic;
  return (
    <div className="ky-mic">
      {!voice.withMic && voice.joined && <p className="cas-help">Entraste solo a escuchar: estos ajustes se usan cuando entres con micrófono.</p>}
      {canTest && (
        <div className="ky-mic__meter">
          <div className="ky-mic__bar">
            <i className={voice.gateOpen ? "is-open" : ""} style={{ width: `${lvl * 100}%` }} />
            {m.gate > 0 && <span className="ky-mic__thr" style={{ left: `${Math.min(1, thr / 0.3) * 100}%` }} title="Puerta de ruido" />}
          </div>
          {!voice.micOn ? (
            <button type="button" className="cas-btn is-main" onClick={() => void voice.openMic().then(setErr)}>
              🎙️ Probar micrófono
            </button>
          ) : !voice.joined ? (
            <button type="button" className="cas-btn" onClick={() => voice.closeMic()}>
              Dejar de probar
            </button>
          ) : (
            <small>{voice.muted ? "Micrófono apagado" : voice.gateOpen ? "Se te oye" : "En silencio (puerta de ruido)"}</small>
          )}
        </div>
      )}
      {err && <p className="ky-warn">{err}</p>}

      <label className="ky-field">
        <b>Micrófono</b>
        <select value={m.device} onChange={(e) => void set({ device: e.target.value })}>
          <option value="">El de siempre</option>
          {devs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </label>

      <label className="ky-field">
        <b>
          Volumen {m.gain > 1 ? <em className="ky-amp">amplificado</em> : null}
          <span className="ky-field__v">{Math.round(m.gain * 100)}%</span>
        </b>
        <input type="range" min={0} max={MIC_MAX_GAIN * 100} step={5} value={Math.round(m.gain * 100)} onChange={(e) => void set({ gain: Number(e.target.value) / 100 })} />
        <small>Sube de 100% para amplificar un micrófono bajito.</small>
      </label>
      <Toggle on={m.limiter} set={(v) => void set({ limiter: v })} label="Limitador" hint="Evita que tu voz se rompa o sature cuando gritas o amplificas" />

      <h4 className="mn-h">Ruido</h4>
      <label className="ky-field">
        <b>
          Puerta de ruido <span className="ky-field__v">{m.gate ? `${Math.round(m.gate * 100)}%` : "Apagada"}</span>
        </b>
        <input type="range" min={0} max={100} step={5} value={Math.round(m.gate * 100)} onChange={(e) => void set({ gate: Number(e.target.value) / 100 })} />
        <small>Lo que suene más bajito que la rayita del medidor no se manda (teclado, ventilador, la tele). Habla normal y súbela hasta que solo pase tu voz.</small>
      </label>
      <Toggle on={m.ns} set={(v) => void set({ ns: v })} label="Reducción de ruido" hint="La del navegador: quita el ruido de fondo constante" />
      <Toggle on={m.hp} set={(v) => void set({ hp: v })} label="Quitar zumbido" hint="Corta los graves de abajo: aire, ventilador, golpes a la mesa" />
      <Toggle on={m.ec} set={(v) => void set({ ec: v })} label="Cancelación de eco" hint="Déjala prendida si usas bocinas. Con audífonos puedes apagarla y tu voz suena más natural" />
      <Toggle on={m.agc} set={(v) => void set({ agc: v })} label="Volumen automático" hint="El navegador iguala tu volumen solo. Apágalo si lo quieres controlar tú" />

      <h4 className="mn-h">Prueba</h4>
      <Toggle on={m.monitor} set={(v) => void (voice.micOn ? set({ monitor: v }) : voice.openMic().then((w) => (setErr(w), w ? null : set({ monitor: v }))))} label="Escucharme" hint="Te oyes tal como te oyen los demás. Úsalo con audífonos (con bocinas se acopla)" />
      <div className="cas-actions">
        <button type="button" className="cas-btn" onClick={() => void set({ ...MIC_DEFAULT, device: m.device })}>
          Restablecer ajustes
        </button>
      </div>
    </div>
  );
}
