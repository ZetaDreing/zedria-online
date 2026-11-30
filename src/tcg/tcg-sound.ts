// Sonidos del TCG (arena web, overlay de duelos y apertura de sobres).
//
// Todo se sintetiza con Web Audio, sin archivos. El estilo es de juego de
// cartas de fantasía amable: campanitas (celesta), marimba de madera, papel
// de las cartas, golpes acolchados sobre la mesa y destellos. Todo pasa por
// una reverb corta para que suene a sala y no a pitido de computadora.

type Wave = OscillatorType;

/** Notas (Hz) que usamos: escala de Do mayor y pentatónica */
const N = {
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
  D6: 1174.66,
  E6: 1318.51,
  G6: 1567.98,
  A6: 1760.0,
  B6: 1975.53,
  C7: 2093.0,
  D7: 2349.32,
  E7: 2637.02,
  G7: 3135.96,
};

export class TcgSound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private dry: GainNode | null = null;
  private wet: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  muted = false;
  /** Hasta cuándo un sonido «de verdad» tapa el clic genérico de botón */
  private busyUntil = 0;

  constructor(private storageKey: string | null = null, private volume = 0.6) {
    if (!storageKey) return;
    try {
      this.muted = localStorage.getItem(storageKey) === "1";
    } catch {
      /* sin almacenamiento */
    }
  }

  /** Llamar en un toque o clic (los navegadores lo exigen; OBS no) */
  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        const ctx = new Ctor();
        this.ctx = ctx;
        // Cadena: dry + reverb → compresor suave → salida
        this.out = ctx.createGain();
        this.out.gain.value = this.volume;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 12;
        comp.ratio.value = 4;
        comp.attack.value = 0.004;
        comp.release.value = 0.2;
        this.out.connect(comp);
        comp.connect(ctx.destination);
        this.dry = ctx.createGain();
        this.dry.connect(this.out);
        this.wet = ctx.createGain();
        this.wet.gain.value = 0.22;
        const verb = ctx.createConvolver();
        verb.buffer = this.impulse(ctx, 1.6, 2.6);
        this.wet.connect(verb);
        verb.connect(this.out);
        const len = ctx.sampleRate;
        this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
    } catch {
      /* sin audio */
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (!this.storageKey) return;
    try {
      localStorage.setItem(this.storageKey, m ? "1" : "0");
    } catch {
      /* sin almacenamiento */
    }
  }

  /** Respuesta de sala (ruido que se apaga) para la reverb */
  private impulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  /** Marca que acaba de sonar algo (el clic genérico de botón no se encima) */
  private busy(ms = 120): void {
    this.busyUntil = Date.now() + ms;
  }

  private ok(): boolean {
    // "suspended" también vale: lo programado suena en cuanto el audio arranca
    return !!this.ctx && !!this.out && !this.muted && this.ctx.state !== "closed";
  }

  /** Conecta un nodo a la salida, con algo de reverb */
  private send(node: AudioNode, wet = 1): void {
    node.connect(this.dry!);
    if (wet > 0) {
      if (wet === 1) node.connect(this.wet!);
      else {
        const g = this.ctx!.createGain();
        g.gain.value = wet;
        node.connect(g);
        g.connect(this.wet!);
      }
    }
  }

  // ════════════════════ instrumentos ════════════════════

  /** Oscilador simple con envolvente */
  private tone(freq: number, o: { type?: Wave; at?: number; dur?: number; vol?: number; to?: number; attack?: number; wet?: number; detune?: number } = {}): void {
    if (!this.ok()) return;
    const ctx = this.ctx!;
    const { type = "sine", at = 0, dur = 0.2, vol = 0.2, to, attack = 0.006, wet = 1, detune = 0 } = o;
    const t0 = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    this.send(g, wet);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /** Campanita (celesta / glockenspiel): parciales que se apagan rápido */
  private bell(freq: number, at = 0, vol = 0.12, dur = 0.9): void {
    this.tone(freq, { at, dur, vol, attack: 0.002 });
    this.tone(freq * 2.01, { at, dur: dur * 0.45, vol: vol * 0.35, attack: 0.002 });
    this.tone(freq * 3.0, { at, dur: dur * 0.25, vol: vol * 0.18, attack: 0.002 });
    this.tone(freq * 4.17, { at, dur: dur * 0.12, vol: vol * 0.1, attack: 0.001, wet: 0.5 });
  }

  /** Marimba: madera cálida, ataque suave y cola corta */
  private marimba(freq: number, at = 0, vol = 0.18, dur = 0.45): void {
    this.tone(freq, { at, dur, vol, attack: 0.004, wet: 0.6 });
    this.tone(freq * 3.98, { at, dur: 0.06, vol: vol * 0.3, attack: 0.001, wet: 0.3 });
    this.tone(freq * 0.5, { at, dur: dur * 0.6, vol: vol * 0.25, attack: 0.004, wet: 0.2 });
  }

  /** Ruido filtrado: papel, aire, golpes */
  private noise(o: { at?: number; dur?: number; vol?: number; type?: BiquadFilterType; freq?: number; to?: number; q?: number; attack?: number; wet?: number } = {}): void {
    if (!this.ok() || !this.noiseBuf) return;
    const ctx = this.ctx!;
    const { at = 0, dur = 0.2, vol = 0.2, type = "lowpass", freq = 1200, to, q = 0.8, attack = 0.004, wet = 0.6 } = o;
    const t0 = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t0);
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    this.send(g, wet);
    src.start(t0, Math.random() * 0.6);
    src.stop(t0 + dur + 0.05);
  }

  /** Golpe acolchado sobre la mesa */
  private thump(at = 0, vol = 0.45, low = 120): void {
    this.tone(low, { at, dur: 0.18, vol, to: low * 0.42, attack: 0.002, wet: 0.25 });
    this.noise({ at, dur: 0.07, vol: vol * 0.35, freq: 700, to: 180, wet: 0.2 });
  }

  /** Papel: la carta que se desliza */
  private swish(at = 0, vol = 0.14, up = true, dur = 0.16): void {
    this.noise({ at, dur, vol, type: "bandpass", freq: up ? 1400 : 3600, to: up ? 3600 : 1400, q: 1.1, attack: dur * 0.4, wet: 0.35 });
  }

  /** Destellos: campanitas agudas al azar de la pentatónica */
  private sparkle(at = 0, n = 5, vol = 0.05, spread = 0.05): void {
    const notes = [N.C7, N.D7, N.E7, N.G7, N.A6, N.G6];
    for (let k = 0; k < n; k++) this.bell(notes[(k * 7 + n) % notes.length], at + k * spread, vol, 0.5);
    this.noise({ at, dur: 0.1 + n * spread, vol: vol * 0.6, type: "highpass", freq: 6500, attack: 0.03, wet: 1 });
  }

  /** Acorde suave tipo coro (para lo legendario) */
  private pad(freqs: number[], at = 0, dur = 1.6, vol = 0.05): void {
    if (!this.ok()) return;
    for (const f of freqs)
      for (const d of [-7, 7]) {
        const ctx = this.ctx!;
        const t0 = ctx.currentTime + at;
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = f;
        osc.detune.value = d;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(800, t0);
        lp.frequency.linearRampToValueAtTime(2400, t0 + dur * 0.4);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.25);
        g.gain.setValueAtTime(vol, t0 + dur * 0.55);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(lp);
        lp.connect(g);
        this.send(g, 1);
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
      }
  }

  // ════════════════════ interfaz ════════════════════

  tap(): void {
    this.marimba(N.E6, 0, 0.07, 0.12);
  }
  pick(): void {
    this.swish(0, 0.1, true, 0.1);
    this.marimba(N.G5, 0.01, 0.05, 0.12);
  }
  hover(): void {
    this.bell(N.C7, 0, 0.018, 0.12);
  }
  error(): void {
    this.busy();
    this.marimba(N.E4, 0, 0.16, 0.18);
    this.marimba(N.C4, 0.11, 0.16, 0.26);
  }
  /**
   * Clic genérico de cualquier botón de la página. Espera un instante: si el
   * botón ya hizo su propio sonido (abrir, navegar, poner carta…), no suena.
   */
  uiClick(): void {
    window.setTimeout(() => {
      if (Date.now() < this.busyUntil) return;
      this.tap();
    }, 25);
  }
  /** Cambiar de sección (pestañas) */
  nav(): void {
    this.busy();
    this.marimba(N.C6, 0, 0.07, 0.14);
    this.marimba(N.G6, 0.06, 0.06, 0.18);
  }
  /** Se abre una hoja o ventana */
  open(): void {
    this.busy();
    this.swish(0, 0.08, true, 0.12);
    this.bell(N.G6, 0.05, 0.03, 0.3);
  }
  /** Se cierra */
  close(): void {
    this.busy();
    this.swish(0, 0.07, false, 0.1);
    this.bell(N.D6, 0.03, 0.022, 0.25);
  }
  /** Abrir la ficha de una carta: se levanta de la mesa */
  cardOpen(): void {
    this.busy();
    this.swish(0, 0.12, true, 0.12);
    this.bell(N.E6, 0.06, 0.04, 0.5);
    this.bell(N.B6, 0.1, 0.025, 0.4);
  }
  /** Ver una carta en grande: brillo de holograma */
  zoom(): void {
    this.busy();
    this.swish(0, 0.1, true, 0.14);
    this.sparkle(0.06, 4, 0.025, 0.045);
  }
  /** Algo salió bien (copiar enlace, guardar mazo, entrar) */
  success(): void {
    this.busy();
    this.bell(N.E6, 0, 0.06, 0.5);
    this.bell(N.A6, 0.08, 0.06, 0.7);
  }
  /** Aviso: alguien te reta, empieza algo */
  notify(): void {
    this.busy();
    [N.G5, N.C6, N.E6].forEach((f, k) => this.bell(f, k * 0.09, 0.07, 0.7));
  }
  /** Interruptor: sube si se prende, baja si se apaga */
  toggle(on: boolean): void {
    this.busy();
    this.marimba(on ? N.E5 : N.A5, 0, 0.08, 0.12);
    this.marimba(on ? N.A5 : N.E5, 0.06, 0.08, 0.16);
  }
  /** Barajar (mazo automático) */
  shuffle(): void {
    this.busy(400);
    for (let k = 0; k < 7; k++) this.noise({ at: k * 0.045, dur: 0.05, vol: 0.09, type: "bandpass", freq: 2600 + (k % 3) * 500, q: 1.3, wet: 0.25 });
    this.thump(0.34, 0.3, 140);
    this.bell(N.C6, 0.36, 0.04, 0.4);
  }
  /** Quitar una carta del mazo */
  remove(): void {
    this.busy();
    this.swish(0, 0.12, false, 0.12);
    this.marimba(N.E5, 0.04, 0.06, 0.12);
  }

  // ════════════════════ cartas ════════════════════

  /** Robar una carta: papel que se desliza */
  draw(): void {
    this.busy();
    this.swish(0, 0.17, false, 0.15);
    this.bell(N.G6, 0.06, 0.03, 0.25);
  }
  /** Poner una carta en la mesa */
  place(big = false): void {
    this.busy();
    this.noise({ dur: 0.03, vol: 0.12, type: "highpass", freq: 3200, wet: 0.2 });
    this.thump(0.01, big ? 0.5 : 0.36, big ? 105 : 135);
    if (big) this.bell(N.C5, 0.02, 0.05, 0.5);
  }
  /** Voltear cartas */
  flip(): void {
    this.busy();
    this.swish(0, 0.12, true, 0.09);
    this.noise({ at: 0.08, dur: 0.035, vol: 0.12, type: "highpass", freq: 2800, wet: 0.2 });
    this.bell(N.E6, 0.1, 0.05, 0.4);
  }
  /** Moneda: gira con destellos y cae con un «ting» */
  coin(): void {
    this.busy();
    for (let k = 0; k < 6; k++) this.bell(k % 2 ? N.E7 : N.C7, k * 0.075, 0.03, 0.15);
    this.bell(N.G6, 0.5, 0.1, 1.2);
    this.bell(N.G6 * 1.5, 0.5, 0.04, 0.8);
  }
  /** Unir energía: arpegio de chispas que sube */
  energy(): void {
    this.busy();
    [N.C6, N.E6, N.G6, N.C7].forEach((f, k) => this.bell(f, k * 0.045, 0.05, 0.45));
    this.noise({ dur: 0.3, vol: 0.05, type: "highpass", freq: 5000, to: 9000, attack: 0.08, wet: 1 });
  }

  // ════════════════════ combate ════════════════════

  /** Embestida: aire que corta */
  attack(): void {
    this.noise({ dur: 0.24, vol: 0.26, type: "bandpass", freq: 500, to: 2600, q: 1.6, attack: 0.12, wet: 0.3 });
  }
  /** Impacto (más grave y fuerte cuanto más daño) */
  hit(amount = 1): void {
    const k = Math.min(1, amount / 8);
    this.thump(0, 0.48 + k * 0.2, 130 - k * 40);
    this.noise({ dur: 0.14 + k * 0.12, vol: 0.22 + k * 0.15, freq: 3200, to: 400, wet: 0.3 });
    if (k > 0.5) this.tone(55, { at: 0.02, dur: 0.4, vol: 0.3, to: 35, wet: 0.2 });
  }
  /** Falló: un «fiu» que pasa de largo */
  miss(): void {
    this.noise({ dur: 0.3, vol: 0.13, type: "bandpass", freq: 2600, to: 700, q: 2.2, attack: 0.1, wet: 0.5 });
    this.tone(N.A5, { type: "triangle", dur: 0.25, vol: 0.05, to: N.A4 });
  }
  /** Curar: acorde brillante que sube */
  heal(): void {
    [N.C6, N.E6, N.G6].forEach((f, k) => this.bell(f, k * 0.07, 0.07, 0.8));
    this.sparkle(0.2, 3, 0.03, 0.06);
  }
  /** Habilidad: brillo mágico */
  ability(): void {
    this.tone(N.G4, { type: "triangle", dur: 0.35, vol: 0.06, to: N.G5, attack: 0.08 });
    [N.D6, N.G6, N.B6].forEach((f, k) => this.bell(f, 0.08 + k * 0.05, 0.05, 0.6));
    this.noise({ dur: 0.4, vol: 0.05, type: "highpass", freq: 4500, attack: 0.12, wet: 1 });
  }
  /** Aturdida / paralizada: chispazo */
  stun(): void {
    for (let k = 0; k < 4; k++) this.tone(k % 2 ? 1900 : 1500, { type: "square", at: k * 0.045, dur: 0.035, vol: 0.045, wet: 0.2 });
    this.noise({ dur: 0.18, vol: 0.1, type: "bandpass", freq: 4000, q: 4, wet: 0.2 });
  }
  /** Carta derrotada: se rompe y cae */
  ko(mine: boolean): void {
    // Cristal que se quiebra
    for (let k = 0; k < 5; k++) this.noise({ at: k * 0.03, dur: 0.08, vol: 0.12, type: "highpass", freq: 3500 + k * 600, wet: 0.6 });
    // Notas que bajan (más tristes si es tuya)
    const notes = mine ? [N.E5, N.C5, N.A4, N.E4] : [N.G5, N.E5, N.C5, N.G4];
    notes.forEach((f, k) => this.marimba(f, 0.06 + k * 0.08, 0.13, 0.4));
    this.thump(0.42, 0.55, 85);
  }
  /** Ganar un punto (estrella) */
  prize(): void {
    this.busy();
    [N.G6, N.B6, N.D7, N.G7].forEach((f, k) => this.bell(f, k * 0.06, 0.06, 0.6));
    this.sparkle(0.25, 4, 0.03, 0.05);
  }
  /** Cambiar de carta activa */
  swap(): void {
    this.swish(0, 0.12, true, 0.14);
    this.swish(0.13, 0.12, false, 0.14);
  }
  /** Renacer */
  revive(): void {
    [N.C5, N.E5, N.G5, N.C6, N.E6].forEach((f, k) => this.bell(f, k * 0.07, 0.07, 0.9));
    this.pad([N.C4, N.G4], 0, 0.9, 0.025);
  }
  /** Carta de Apoyo (Objeto o Guardián) */
  support(): void {
    this.swish(0, 0.1, true, 0.12);
    [N.A5, N.D6, N.F5 * 2].forEach((f, k) => this.bell(f, 0.08 + k * 0.06, 0.05, 0.6));
  }

  // ════════════════════ turnos ════════════════════

  myTurn(): void {
    this.bell(N.G5, 0, 0.09, 0.7);
    this.bell(N.C6, 0.13, 0.1, 0.9);
  }
  foeTurn(): void {
    this.bell(N.E5, 0, 0.06, 0.6);
    this.bell(N.C5, 0.13, 0.06, 0.8);
  }
  tick(urgent = false): void {
    this.marimba(urgent ? N.C6 : N.G5, 0, urgent ? 0.07 : 0.045, 0.08);
  }
  /** Pantalla de VS */
  vs(): void {
    this.busy();
    this.noise({ dur: 0.45, vol: 0.14, type: "bandpass", freq: 300, to: 2500, attack: 0.35, wet: 0.5 });
    this.thump(0.42, 0.6, 90);
    [N.C5, N.G5, N.C6].forEach((f) => this.bell(f, 0.44, 0.05, 1.1));
  }
  /** Ganar la partida: fanfarria de campanas */
  victory(): void {
    this.busy();
    const mel = [N.C5, N.E5, N.G5, N.C6];
    mel.forEach((f, k) => this.marimba(f, k * 0.11, 0.14, 0.3));
    [N.C6, N.E6, N.G6, N.C7].forEach((f, k) => this.bell(f, 0.48 + k * 0.02, 0.07, 1.6));
    this.pad([N.C4, N.E4, N.G4], 0.44, 1.8, 0.03);
    this.sparkle(0.7, 6, 0.03, 0.07);
  }
  /** Perder: frase corta que baja, sin drama */
  defeat(): void {
    this.busy();
    [N.A4, N.F4, N.D4].forEach((f, k) => this.marimba(f, k * 0.2, 0.13, k === 2 ? 0.7 : 0.3));
  }

  // ════════════════════ stream ════════════════════

  /** Moneda que cae en la bolsa (apuestas) */
  coinDrop(): void {
    this.bell(N.E7, 0, 0.04, 0.25);
    this.bell(N.C7, 0.05, 0.035, 0.35);
    this.noise({ at: 0.04, dur: 0.05, vol: 0.05, type: "highpass", freq: 5000, wet: 0.4 });
  }
  /** Se abren las apuestas */
  betOpen(): void {
    this.notify();
    for (let k = 0; k < 3; k++) this.coinDrop2(0.3 + k * 0.08);
  }
  private coinDrop2(at: number): void {
    this.bell(N.D7, at, 0.03, 0.25);
  }
  /** Se cierran las apuestas */
  betClose(): void {
    this.marimba(N.G5, 0, 0.1, 0.16);
    this.marimba(N.C5, 0.1, 0.12, 0.3);
    this.thump(0.1, 0.25, 140);
  }
  /** Alguien se inscribe al torneo */
  join(): void {
    this.marimba(N.C6, 0, 0.06, 0.12);
    this.bell(N.G6, 0.05, 0.035, 0.3);
  }

  // ════════════════════ sobres ════════════════════

  /** El sobre cae y tiembla: papel que se arruga */
  packShake(): void {
    this.thump(0, 0.35, 110);
    for (let k = 0; k < 5; k++) this.noise({ at: 0.15 + k * 0.09, dur: 0.07, vol: 0.07, type: "bandpass", freq: 2200 + (k % 2) * 900, q: 1.5, wet: 0.3 });
  }
  /** Se rasga el sobre */
  packTear(): void {
    this.noise({ dur: 0.32, vol: 0.2, type: "bandpass", freq: 1200, to: 5200, q: 0.9, attack: 0.02, wet: 0.4 });
    this.sparkle(0.25, 3, 0.03, 0.05);
  }
  /** Suspenso antes de una carta rara: tic de madera que sube (f de 0 a 1) */
  suspense(f: number): void {
    this.marimba(N.C5 * Math.pow(2, f * 1.2), 0, 0.04 + f * 0.04, 0.09);
  }
  /** Carta rara */
  revealRare(): void {
    [N.E6, N.G6, N.C7].forEach((f, k) => this.bell(f, k * 0.05, 0.07, 0.9));
  }
  /** Carta épica */
  revealEpic(): void {
    [N.C6, N.E6, N.G6, N.C7, N.E7].forEach((f, k) => this.bell(f, k * 0.06, 0.07, 1.1));
    this.pad([N.C4, N.G4], 0.05, 1.2, 0.025);
    this.sparkle(0.35, 5, 0.03, 0.06);
  }
  /** Carta legendaria: golpe, coro y lluvia de destellos */
  revealLegend(): void {
    this.thump(0, 0.6, 80);
    this.tone(55, { dur: 0.9, vol: 0.25, to: 40, wet: 0.5 });
    [N.C5, N.G5, N.C6, N.E6, N.G6, N.C7].forEach((f, k) => this.bell(f, 0.1 + k * 0.07, 0.07, 1.6));
    this.pad([N.C4, N.E4, N.G4, N.C5], 0.1, 2.4, 0.03);
    this.sparkle(0.6, 10, 0.03, 0.08);
  }

  // ════════════════════ carta legendaria en el duelo ════════════════════

  /**
   * Entrada de una legendaria (≈2.2 s): redoble que se acelera, coro que
   * crece, brillo que sube y un arpegio de campanas justo antes del golpe.
   */
  legendIntro(at = 0, len = 2.2): void {
    this.busy(len * 1000 + 200);
    const k0 = len / 2.2;
    // Redoble: golpes de tambor cada vez más juntos y fuertes
    let t = 0;
    for (let k = 0; k < 18 && t < 1.75 * k0; k++) {
      const f = k / 18;
      this.noise({ at: at + t, dur: 0.09, vol: 0.06 + f * 0.16, freq: 380 + f * 260, to: 120, wet: 0.35 });
      this.tone(70 + f * 30, { at: at + t, dur: 0.12, vol: 0.06 + f * 0.14, to: 45, wet: 0.2 });
      t += (0.16 - f * 0.11) * k0;
    }
    // Aire y brillo que suben
    this.noise({ at, dur: 2.0 * k0, vol: 0.09, type: "highpass", freq: 1500, to: 9000, attack: 1.8 * k0, wet: 1 });
    this.pad([N.C4, N.G4, N.C5], at, len, 0.035);
    // Campanas que suben antes del golpe
    [N.C5, N.E5, N.G5, N.C6, N.E6, N.G6].forEach((f, k) => this.bell(f, at + 1.25 * k0 + k * 0.08 * k0, 0.05 + k * 0.006, 0.6));
    this.noise({ at: at + 1.75 * k0, dur: 0.35 * k0, vol: 0.18, type: "bandpass", freq: 600, to: 5000, q: 0.9, attack: 0.3 * k0, wet: 0.5 });
  }

  /** La legendaria cae en la mesa: impacto, platillo, acorde y destellos */
  legendLand(at = 0): void {
    this.busy(1500);
    this.thump(at, 0.75, 75);
    this.tone(48, { at, dur: 1.2, vol: 0.32, to: 32, wet: 0.5 });
    this.noise({ at, dur: 1.4, vol: 0.2, freq: 7000, to: 900, attack: 0.005, wet: 1 });
    [N.C6, N.E6, N.G6, N.C7].forEach((f) => this.bell(f, at + 0.02, 0.07, 1.8));
    [N.G5, N.C6].forEach((f) => this.bell(f, at + 0.02, 0.06, 2.2));
    this.pad([N.C4, N.E4, N.G4, N.C5], at, 2.4, 0.035);
    this.sparkle(at + 0.25, 12, 0.03, 0.07);
  }
}
