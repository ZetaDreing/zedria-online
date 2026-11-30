/**
 * Chat de voz del karaoke: cada quien se conecta directo con los demás (WebRTC).
 * El servidor solo pasa los mensajes para conectarse («vc-…»).
 *
 * Quien llega le manda la oferta a los que ya estaban; ellos responden. Así nunca
 * se cruzan dos ofertas.
 */

type Send = (m: Record<string, unknown>) => void;

export interface VoicePeer {
  id: string;
  login: string;
  name: string;
  mute: boolean;
  /** Se está conectando, ya se oye o no se pudo */
  state: "connecting" | "ok" | "failed";
  /** Qué tan fuerte habla ahora (0…1) */
  level: number;
}

interface Peer extends VoicePeer {
  pc: RTCPeerConnection;
  audio?: HTMLAudioElement;
  analyser?: AnalyserNode;
  /** Candidatos que llegan antes de la oferta/respuesta */
  pending: RTCIceCandidateInit[];
  ready: boolean;
  /** Cuándo se empezó a armar (si tarda demasiado, cuenta como fallida) */
  since: number;
}

const load = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};
const keep = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* sin guardar */
  }
};

/** Ajustes del micrófono (se recuerdan en este navegador) */
export interface MicSettings {
  /** Cuál micrófono ("" = el de siempre) */
  device: string;
  /** Volumen / amplificar (0…3) */
  gain: number;
  /** Limitador: que no se sature al amplificar */
  limiter: boolean;
  /** Reducción de ruido del navegador */
  ns: boolean;
  /** Cancelación de eco */
  ec: boolean;
  /** Ajuste automático de volumen */
  agc: boolean;
  /** Quitar zumbido (corta los graves de abajo: ventilador, aire, golpes a la mesa) */
  hp: boolean;
  /** Puerta de ruido: 0 apagada … 1 fuerte (lo que suene más bajito que esto no sale) */
  gate: number;
  /** Escucharte (prueba, con audífonos) */
  monitor: boolean;
}
export const MIC_DEFAULT: MicSettings = { device: "", gain: 1, limiter: true, ns: true, ec: true, agc: true, hp: true, gate: 0, monitor: false };
export const MIC_MAX_GAIN = 3;
/** Nivel (rms) a partir del cual abre la puerta de ruido, según la perilla */
export const gateThreshold = (g: number) => g * 0.22;

const ICE: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }, { urls: "stun:stun.cloudflare.com:3478" }];

export class VoiceChat {
  me = "";
  joined = false;
  /** Tengo micrófono (o solo escucho) */
  withMic = false;
  muted = false;
  /** El equipo no te deja hablar (por qué); null = puedes */
  locked: string | null = null;
  /** Volumen de las voces de los demás (0…1) */
  volume = 1;
  /** Volumen de cada quien (login → 0…1), se recuerda en este navegador */
  private peerVol: Record<string, number> = load("ky-pvol", {});
  /** Ajustes del micrófono */
  mic: MicSettings = { ...MIC_DEFAULT, gain: load("ky-mic", 1), ...load<Partial<MicSettings>>("ky-micset", {}), monitor: false };
  /** El micrófono está abierto (en el chat o probándolo) */
  micOn = false;
  /** Nivel del micrófono antes de la puerta de ruido (para la rayita del ajuste) */
  rawLevel = 0;
  /** La puerta de ruido está dejando pasar la voz */
  gateOpen = true;
  private gateUntil = 0;
  private raw: MediaStream | null = null;
  private src: MediaStreamAudioSourceNode | null = null;
  private hp: BiquadFilterNode | null = null;
  private pre: AnalyserNode | null = null;
  private gateG: GainNode | null = null;
  private gain: GainNode | null = null;
  private lim: DynamicsCompressorNode | null = null;
  private mon: GainNode | null = null;
  private peers = new Map<string, Peer>();
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private mine: AnalyserNode | null = null;
  /** Todas las voces juntas (para las luces) */
  mix: AnalyserNode | null = null;
  myLevel = 0;
  private buf = new Uint8Array(1024);

  constructor(
    private send: Send,
    private onChange: () => void,
  ) {}

  private audioCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.mix = this.ctx.createAnalyser();
      this.mix.fftSize = 1024;
      this.mix.smoothingTimeConstant = 0.6;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  /**
   * Abre el micrófono con sus ajustes. Cadena:
   * micrófono → quitar zumbido → (medidor) → puerta de ruido → volumen → limitador → a los demás
   * Cambiar de micrófono o de ajustes del navegador no corta la llamada: la salida es la misma.
   */
  async openMic(): Promise<string | null> {
    const ctx = this.audioCtx();
    let raw: MediaStream;
    try {
      raw = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(this.mic.device ? { deviceId: { exact: this.mic.device } } : {}),
          echoCancellation: this.mic.ec,
          noiseSuppression: this.mic.ns,
          autoGainControl: this.mic.agc,
        },
      });
    } catch {
      if (this.mic.device) {
        // Ese micrófono ya no está: el de siempre
        this.mic.device = "";
        return this.openMic();
      }
      return "No se pudo usar el micrófono: dale permiso en el navegador (o entra solo a escuchar)";
    }
    if (!this.gain) {
      this.hp = ctx.createBiquadFilter();
      this.hp.type = "highpass";
      this.pre = ctx.createAnalyser();
      this.pre.fftSize = 1024;
      this.gateG = ctx.createGain();
      this.gain = ctx.createGain();
      this.lim = ctx.createDynamicsCompressor();
      this.mon = ctx.createGain();
      this.mon.gain.value = 0;
      const out = ctx.createMediaStreamDestination();
      this.mine = ctx.createAnalyser();
      this.mine.fftSize = 1024;
      this.hp.connect(this.pre);
      this.hp.connect(this.gateG);
      this.gateG.connect(this.gain);
      this.gain.connect(this.lim);
      this.lim.connect(out);
      this.lim.connect(this.mine);
      this.lim.connect(this.mix!);
      this.lim.connect(this.mon);
      this.mon.connect(ctx.destination);
      this.stream = out.stream;
    }
    this.src?.disconnect();
    this.raw?.getTracks().forEach((t) => t.stop());
    this.raw = raw;
    this.src = ctx.createMediaStreamSource(raw);
    this.src.connect(this.hp!);
    this.micOn = true;
    this.applyMic();
    this.onChange();
    return null;
  }

  /** Cierra el micrófono (al salir, o al dejar de probarlo) */
  closeMic(): void {
    this.src?.disconnect();
    this.raw?.getTracks().forEach((t) => t.stop());
    this.raw = null;
    this.src = null;
    this.micOn = false;
    this.mic.monitor = false;
    if (this.mon) this.mon.gain.value = 0;
    this.rawLevel = 0;
    this.myLevel = 0;
    this.onChange();
  }

  /** Pone los ajustes en la cadena (sin volver a abrir el micrófono) */
  private applyMic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.gain) return;
    const t = ctx.currentTime;
    this.hp!.frequency.setValueAtTime(this.mic.hp ? 110 : 10, t);
    this.gain.gain.setTargetAtTime(this.mic.gain, t, 0.02);
    // Limitador: aprieta solo lo que se pasa (si está apagado, no hace nada)
    const L = this.lim!;
    L.threshold.setValueAtTime(this.mic.limiter ? -12 : 0, t);
    L.knee.setValueAtTime(this.mic.limiter ? 6 : 0, t);
    L.ratio.setValueAtTime(this.mic.limiter ? 12 : 1, t);
    L.attack.setValueAtTime(0.003, t);
    L.release.setValueAtTime(0.2, t);
    this.mon!.gain.setTargetAtTime(this.mic.monitor ? 1 : 0, t, 0.02);
    if (!this.mic.gate) this.gateG!.gain.setTargetAtTime(1, t, 0.01);
  }

  /** Cambia ajustes del micrófono (los del navegador vuelven a abrirlo sin cortar la llamada) */
  async setMic(patch: Partial<MicSettings>): Promise<string | null> {
    const reopen = (["device", "ns", "ec", "agc"] as const).some((k) => k in patch && patch[k] !== this.mic[k]);
    this.mic = { ...this.mic, ...patch };
    if (patch.gain !== undefined) this.mic.gain = Math.max(0, Math.min(MIC_MAX_GAIN, patch.gain));
    const { monitor: _m, ...save } = this.mic;
    keep("ky-micset", save);
    let why: string | null = null;
    if (reopen && this.micOn) why = await this.openMic();
    else this.applyMic();
    this.onChange();
    return why;
  }

  /** Micrófonos que hay en la compu (los nombres salen después de dar permiso) */
  async devices(): Promise<Array<{ id: string; label: string }>> {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      return all.filter((d) => d.kind === "audioinput" && d.deviceId !== "default" && d.deviceId !== "communications").map((d, i) => ({ id: d.deviceId, label: d.label || `Micrófono ${i + 1}` }));
    } catch {
      return [];
    }
  }

  /** Entrar al chat de voz (con micrófono o solo para escuchar) */
  async join(mic: boolean): Promise<string | null> {
    if (this.joined) return null;
    this.audioCtx();
    if (mic && !this.micOn) {
      const why = await this.openMic();
      if (why) return why;
    }
    if (!mic && this.micOn) this.closeMic();
    this.withMic = mic;
    this.muted = false;
    this.joined = true;
    this.send({ t: "vc-join", mute: !mic });
    this.onChange();
    return null;
  }

  leave(): void {
    if (!this.joined) return;
    this.send({ t: "vc-leave" });
    this.reset();
  }

  /** Se acabó (salió del cuarto o se cayó la conexión): sin avisar al servidor */
  reset(keepMic = false): void {
    for (const p of this.peers.values()) this.closePeer(p);
    this.peers.clear();
    if (!keepMic) this.closeMic();
    if (this.stream) for (const t of this.stream.getAudioTracks()) t.enabled = true;
    this.joined = false;
    this.locked = null;
    this.withMic = false;
    this.myLevel = 0;
    this.onChange();
  }

  setMute(m: boolean): void {
    if (!this.stream) return;
    if (!m && this.locked) return;
    this.muted = m;
    for (const t of this.stream.getAudioTracks()) t.enabled = !m;
    this.send({ t: "vc-mute", mute: m });
    this.onChange();
  }

  setVolume(v: number): void {
    this.volume = v;
    for (const p of this.peers.values()) this.applyVol(p);
  }

  /** Volumen de una persona (0…1) */
  peerVolume(login: string): number {
    return this.peerVol[login] ?? 1;
  }

  setPeerVolume(login: string, v: number): void {
    this.peerVol[login] = Math.max(0, Math.min(1, v));
    if (this.peerVol[login] === 1) delete this.peerVol[login];
    keep("ky-pvol", this.peerVol);
    for (const p of this.peers.values()) if (p.login === login) this.applyVol(p);
    this.onChange();
  }


  private applyVol(p: Peer): void {
    if (p.audio) p.audio.volume = Math.max(0, Math.min(1, this.volume * this.peerVolume(p.login)));
  }

  list(): VoicePeer[] {
    return [...this.peers.values()].map(({ id, login, name, mute, state, level }) => ({ id, login, name, mute, state, level }));
  }

  /** Mensajes «vc-…» del servidor */
  /** Con quién hay conexión que sirve (o que se está armando): para la revisión de cada rato */
  checkIds(): string[] {
    const now = Date.now();
    return [...this.peers.values()]
      .filter((p) => p.state !== "failed" && p.pc.connectionState !== "closed" && p.pc.connectionState !== "failed" && !(p.state === "connecting" && now - p.since > 15_000))
      .map((p) => p.id);
  }

  handle(m: Record<string, unknown>): void {
    switch (m.t) {
      case "vc-peers": {
        // Cambió de sala (otro piso): el servidor ya lo pasó al canal de aquí;
        // las conexiones con los de la sala anterior se cierran
        if (m.moved) {
          if (!this.joined) return;
          for (const p of this.peers.values()) this.closePeer(p);
          this.peers.clear();
        }
        this.me = String(m.me ?? "");
        for (const x of (m.list as Array<{ id: string; login: string; name: string; mute: boolean }>) ?? []) void this.connect(x, true);
        this.onChange();
        return;
      }
      case "vc-new": {
        if (!this.joined) return;
        // Si quedó una conexión vieja con esa persona (volvió a entrar), se tira y se hace de nuevo
        const old = this.peers.get(String(m.id));
        if (old) {
          this.closePeer(old);
          this.peers.delete(old.id);
        }
        void this.connect({ id: String(m.id), login: String(m.login), name: String(m.name ?? m.login), mute: !!m.mute }, false);
        return;
      }
      case "vc-gone": {
        const p = this.peers.get(String(m.id));
        if (p) {
          this.closePeer(p);
          this.peers.delete(p.id);
          this.onChange();
        }
        return;
      }
      case "vc-mute": {
        const p = this.peers.get(String(m.id));
        if (p) {
          p.mute = !!m.mute;
          this.onChange();
        }
        return;
      }
      case "vc-lock":
        this.locked = String(m.why ?? "El equipo apagó tu micrófono");
        if (this.stream) for (const t of this.stream.getAudioTracks()) t.enabled = false;
        this.muted = true;
        this.onChange();
        return;
      case "vc-out":
        // No cupo en el chat de voz de la sala nueva
        this.reset(true);
        return;
      case "vc-unlock":
        if (this.locked) {
          this.locked = null;
          this.onChange();
        }
        return;
      case "vc-sig":
        void this.signal(String(m.from), m.d as { sdp?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit });
        return;
    }
  }

  private async connect(x: { id: string; login: string; name: string; mute: boolean }, offer: boolean): Promise<void> {
    if (!this.joined || this.peers.has(x.id)) return;
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const p: Peer = { ...x, pc, state: "connecting", level: 0, pending: [], ready: false, since: Date.now() };
    this.peers.set(x.id, p);
    pc.onicecandidate = (e) => {
      if (e.candidate) this.send({ t: "vc-sig", to: x.id, d: { c: e.candidate.toJSON() } });
    };
    pc.ontrack = (e) => this.gotTrack(p, e.streams[0] ?? new MediaStream([e.track]));
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      p.state = s === "connected" ? "ok" : s === "failed" ? "failed" : p.state;
      this.onChange();
      // Se cayó la conexión: uno de los dos (siempre el mismo) la vuelve a abrir
      if (s === "failed" && this.me && this.me < x.id) {
        window.setTimeout(() => {
          if (!this.joined || this.peers.get(x.id) !== p || pc.connectionState !== "failed") return;
          this.closePeer(p);
          this.peers.delete(x.id);
          void this.connect({ id: x.id, login: p.login, name: p.name, mute: p.mute }, true);
        }, 1200);
      }
    };
    if (offer) {
      if (this.stream) for (const t of this.stream.getTracks()) pc.addTrack(t, this.stream);
      else pc.addTransceiver("audio", { direction: "recvonly" });
      const o = await pc.createOffer();
      await pc.setLocalDescription(o);
      this.send({ t: "vc-sig", to: x.id, d: { sdp: pc.localDescription?.toJSON() } });
    }
    this.onChange();
  }

  private async signal(from: string, d: { sdp?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit }): Promise<void> {
    if (!d || !this.joined) return;
    let p = this.peers.get(from);
    // Una oferta nueva de alguien con quien ya había conexión (se reconecta): se empieza de cero
    if (d.sdp?.type === "offer" && p && (p.ready || p.pc.signalingState !== "stable")) {
      const info = { id: p.id, login: p.login, name: p.name, mute: p.mute };
      this.closePeer(p);
      this.peers.delete(from);
      await this.connect(info, false);
      p = this.peers.get(from);
    }
    if (!p) return;
    const pc = p.pc;
    try {
      if (d.sdp) {
        await pc.setRemoteDescription(d.sdp);
        p.ready = true;
        if (d.sdp.type === "offer") {
          // Mi voz va en la misma línea que abrió la oferta
          if (this.stream) for (const t of this.stream.getTracks()) pc.addTrack(t, this.stream);
          const a = await pc.createAnswer();
          await pc.setLocalDescription(a);
          this.send({ t: "vc-sig", to: from, d: { sdp: pc.localDescription?.toJSON() } });
        }
        for (const c of p.pending.splice(0)) await pc.addIceCandidate(c).catch(() => undefined);
      } else if (d.c) {
        if (p.ready) await pc.addIceCandidate(d.c).catch(() => undefined);
        else p.pending.push(d.c);
      }
    } catch {
      p.state = "failed";
      this.onChange();
    }
  }

  private gotTrack(p: Peer, stream: MediaStream): void {
    if (p.audio) return;
    const a = new Audio();
    a.autoplay = true;
    a.srcObject = stream;
    p.audio = a;
    this.applyVol(p);
    void a.play().catch(() => undefined);
    try {
      const ctx = this.audioCtx();
      const src = ctx.createMediaStreamSource(stream);
      p.analyser = ctx.createAnalyser();
      p.analyser.fftSize = 1024;
      src.connect(p.analyser);
      src.connect(this.mix!);
    } catch {
      /* sin medidor: se oye igual */
    }
    p.state = "ok";
    this.onChange();
  }

  private closePeer(p: Peer): void {
    try {
      p.pc.close();
    } catch {
      /* ya cerrada */
    }
    if (p.audio) {
      p.audio.pause();
      p.audio.srcObject = null;
    }
  }

  private rms(a: AnalyserNode | null | undefined): number {
    if (!a) return 0;
    const buf = this.buf.length === a.fftSize ? this.buf : (this.buf = new Uint8Array(a.fftSize));
    a.getByteTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = (buf[i] - 128) / 128;
      s += v * v;
    }
    return Math.min(1, Math.sqrt(s / buf.length) * 4);
  }

  /** Cada cuadro: qué tan fuerte habla cada quien. Devuelve los que hablan (login) */
  measure(myLogin: string): Set<string> {
    const out = new Set<string>();
    // Puerta de ruido: abre rápido cuando hablas y cierra despacito al callarte
    if (this.micOn && this.gateG && this.ctx) {
      this.rawLevel = this.rms(this.pre);
      const now = performance.now();
      if (!this.mic.gate || this.rawLevel > gateThreshold(this.mic.gate)) this.gateUntil = now + 280;
      const open = now < this.gateUntil;
      if (open !== this.gateOpen) {
        this.gateOpen = open;
        this.gateG.gain.setTargetAtTime(open ? 1 : 0, this.ctx.currentTime, open ? 0.008 : 0.06);
      }
    }
    this.myLevel = this.muted || !this.micOn ? 0 : this.rms(this.mine);
    if (this.myLevel > 0.12) out.add(myLogin);
    for (const p of this.peers.values()) {
      p.level = p.mute || this.peerVolume(p.login) === 0 ? 0 : this.rms(p.analyser);
      if (p.level > 0.12) out.add(p.login);
    }
    return out;
  }

  /** Graves de todas las voces juntas (0…1) */
  bass(): number {
    const a = this.mix;
    if (!a || !this.joined) return 0;
    const f = new Uint8Array(a.frequencyBinCount);
    a.getByteFrequencyData(f);
    // ~60-300 Hz (con 48 kHz y 1024 puntos, cada uno son ~47 Hz)
    let s = 0;
    for (let i = 1; i <= 6; i++) s += f[i];
    return s / (6 * 255);
  }
}
