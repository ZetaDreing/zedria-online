class SynthSounds {
  private ctx: AudioContext | null = null;

  init(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
  }

  private get t(): number {
    return this.ctx?.currentTime ?? 0;
  }

  private tone(opts: {
    freq: number;
    type?: OscillatorType;
    start?: number;
    duration?: number;
    volume?: number;
    freqEnd?: number;
  }): void {
    if (!this.ctx) return;
    const {
      freq,
      type = "sine",
      start = 0,
      duration = 0.2,
      volume = 0.25,
      freqEnd,
    } = opts;
    const t0 = this.t + start;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(1, freqEnd),
        t0 + duration,
      );
    }

    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        /* noop */
      }
    };
  }

  private noise(opts: {
    start?: number;
    duration?: number;
    volume?: number;
    filterType?: BiquadFilterType;
    filterFreq?: number;
    filterFreqEnd?: number;
  }): void {
    if (!this.ctx) return;
    const {
      start = 0,
      duration = 0.3,
      volume = 0.15,
      filterType = "lowpass",
      filterFreq = 800,
      filterFreqEnd,
    } = opts;
    const t0 = this.t + start;
    const len = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t0);
    if (filterFreqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(1, filterFreqEnd),
        t0 + duration,
      );
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t0);
    src.stop(t0 + duration + 0.05);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        /* noop */
      }
    };
  }

  /* ═══════════════════════════════════════
     MC Lobby sounds
     ═══════════════════════════════════════ */

  bubblePop(): void {
    this.tone({ freq: 500, freqEnd: 1300, type: "sine", duration: 0.08, volume: 0.18 });
    this.tone({ freq: 900, freqEnd: 1700, type: "triangle", start: 0.02, duration: 0.06, volume: 0.1 });
    this.noise({ duration: 0.03, volume: 0.05, filterType: "highpass", filterFreq: 2500 });
  }

  shuffle(): void {
    this.noise({
      duration: 0.45,
      volume: 0.12,
      filterType: "bandpass",
      filterFreq: 2500,
      filterFreqEnd: 500,
    });
    for (let i = 0; i < 5; i++) {
      this.tone({
        freq: 500 + Math.random() * 800,
        type: "square",
        start: 0.04 * i,
        duration: 0.035,
        volume: 0.06,
      });
    }
  }

  hint(): void {
    this.tone({ freq: 1318.65, type: "sine", start: 0, duration: 0.12, volume: 0.22 });
    this.tone({ freq: 1760, type: "sine", start: 0.09, duration: 0.28, volume: 0.22 });
    this.tone({ freq: 2637, type: "sine", start: 0.18, duration: 0.2, volume: 0.12 });
  }

  tick(pitch?: number): void {
    this.tone({
      freq: 1200 + (pitch ?? 0),
      type: "square",
      duration: 0.025,
      volume: 0.08,
    });
  }

  win(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone({
        freq: f,
        type: "triangle",
        start: i * 0.08,
        duration: 0.45,
        volume: 0.22,
      });
    });
    this.tone({ freq: 2093, type: "sine", start: 0.36, duration: 0.5, volume: 0.12 });
    this.noise({
      start: 0,
      duration: 0.1,
      volume: 0.08,
      filterType: "highpass",
      filterFreq: 3000,
    });
  }

  timeout(): void {
    const notes = [392, 329.63, 261.63];
    notes.forEach((f, i) => {
      this.tone({
        freq: f,
        type: "sawtooth",
        start: i * 0.16,
        duration: 0.38,
        volume: 0.16,
      });
    });
    this.tone({
      freq: 130.81,
      type: "sawtooth",
      start: 0.48,
      duration: 0.6,
      volume: 0.12,
    });
  }

  flip(): void {
    this.tone({
      freq: 500,
      freqEnd: 1400,
      type: "triangle",
      duration: 0.07,
      volume: 0.12,
    });
  }

  /* ═══════════════════════════════════════
     Horse Race sounds
     ═══════════════════════════════════════ */

  startHorn(): void {
    this.tone({ freq: 146.83, type: "sawtooth", duration: 0.7, volume: 0.22 });
    this.tone({ freq: 220, type: "sawtooth", duration: 0.7, volume: 0.14 });
    this.tone({ freq: 73.42, type: "sine", duration: 0.7, volume: 0.18 });
    this.noise({ duration: 0.7, volume: 0.06, filterType: "lowpass", filterFreq: 300 });
  }

  gallop(): void {
    const baseFreq = 80 + Math.random() * 20;
    for (let i = 0; i < 3; i++) {
      const s = i * 0.07;
      this.tone({
        freq: baseFreq,
        freqEnd: 38,
        type: "sine",
        start: s,
        duration: 0.05,
        volume: 0.2,
      });
      this.noise({
        start: s,
        duration: 0.035,
        volume: 0.07,
        filterType: "lowpass",
        filterFreq: 200,
      });
    }
  }

  crowdRoar(): void {
    this.noise({
      duration: 1.2,
      volume: 0.16,
      filterType: "bandpass",
      filterFreq: 500,
      filterFreqEnd: 1800,
    });
    for (let i = 0; i < 6; i++) {
      this.tone({
        freq: 300 + Math.random() * 500,
        type: "sawtooth",
        start: 0.1 + Math.random() * 0.8,
        duration: 0.15,
        volume: 0.035,
      });
    }
  }

  victory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone({
        freq: f,
        type: "sawtooth",
        start: i * 0.12,
        duration: 0.5,
        volume: 0.16,
      });
    });
    this.tone({ freq: 1046.5, type: "sine", start: 0.5, duration: 0.6, volume: 0.09 });
    this.tone({ freq: 1318.65, type: "sine", start: 0.5, duration: 0.6, volume: 0.07 });
    this.noise({
      start: 0.4,
      duration: 0.8,
      volume: 0.09,
      filterType: "bandpass",
      filterFreq: 800,
      filterFreqEnd: 2000,
    });
  }

  bet(): void {
    const p = 1 + (Math.random() * 0.24 - 0.12);
    this.tone({ freq: 1200 * p, type: "triangle", duration: 0.04, volume: 0.11 });
    this.tone({ freq: 1800 * p, type: "triangle", start: 0.025, duration: 0.06, volume: 0.09 });
  }

  coinWin(): void {
    this.tone({ freq: 1318.65, type: "triangle", duration: 0.06, volume: 0.14 });
    this.tone({ freq: 1760, type: "triangle", start: 0.05, duration: 0.08, volume: 0.11 });
    this.tone({ freq: 2637, type: "sine", start: 0.1, duration: 0.2, volume: 0.09 });
  }

  /* ═══════════════════════════════════════
     Potions sounds
     ═══════════════════════════════════════ */

  potionSpawn(): void {
    for (let i = 0; i < 5; i++) {
      const freq = 200 + i * 70 + Math.random() * 50;
      this.tone({
        freq,
        freqEnd: freq * 1.5,
        type: "sine",
        start: i * 0.06,
        duration: 0.15,
        volume: 0.13,
      });
    }
    this.noise({
      duration: 0.5,
      volume: 0.06,
      filterType: "bandpass",
      filterFreq: 800,
      filterFreqEnd: 2400,
    });
  }

  potionRevealDeath(): void {
    this.tone({ freq: 110, freqEnd: 40, type: "sawtooth", duration: 0.6, volume: 0.22 });
    this.tone({ freq: 55, freqEnd: 20, type: "sine", duration: 0.8, volume: 0.18 });
    this.noise({ duration: 0.5, volume: 0.2, filterType: "lowpass", filterFreq: 400 });
    this.noise({ start: 0.1, duration: 0.3, volume: 0.12, filterType: "lowpass", filterFreq: 200 });
  }

  potionRevealSave(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone({
        freq: f,
        type: "sine",
        start: i * 0.08,
        duration: 0.4,
        volume: 0.18,
      });
    });
    this.tone({ freq: 1568, type: "sine", start: 0.32, duration: 0.5, volume: 0.1 });
  }

  potionRevealWild(): void {
    for (let i = 0; i < 8; i++) {
      const freq = 800 + Math.random() * 2400;
      this.tone({
        freq,
        freqEnd: freq * 0.7,
        type: "triangle",
        start: i * 0.05,
        duration: 0.12,
        volume: 0.08,
      });
    }
    this.tone({ freq: 440, type: "sine", start: 0, duration: 0.6, volume: 0.1 });
    this.tone({ freq: 660, type: "sine", start: 0.1, duration: 0.5, volume: 0.08 });
  }

  potionEnd(): void {
    const notes = [392, 523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      this.tone({
        freq: f,
        type: "triangle",
        start: i * 0.1,
        duration: 0.4,
        volume: 0.18,
      });
    });
    this.tone({ freq: 1046.5, type: "sine", start: 0.4, duration: 0.6, volume: 0.12 });
    this.noise({ start: 0.3, duration: 0.4, volume: 0.06, filterType: "bandpass", filterFreq: 1200 });
  }

  potionVote(): void {
    const p = 1 + (Math.random() * 0.2 - 0.1);
    this.tone({ freq: 400 * p, freqEnd: 800 * p, type: "sine", duration: 0.06, volume: 0.1 });
  }

  /* ═══════════════════════════════════════
     Bomb sounds
     ═══════════════════════════════════════ */

  bombSpawn(): void {
    this.tone({ freq: 150, freqEnd: 50, type: "sine", duration: 0.3, volume: 0.3 });
    this.tone({ freq: 800, type: "triangle", duration: 0.4, volume: 0.1 });
    this.tone({ freq: 1200, type: "triangle", duration: 0.3, volume: 0.06 });
    this.noise({ duration: 0.1, volume: 0.15, filterType: "bandpass", filterFreq: 2000 });
  }

  bombTick(): void {
    this.tone({ freq: 1000, type: "square", duration: 0.03, volume: 0.12 });
    this.noise({ duration: 0.02, volume: 0.08, filterType: "highpass", filterFreq: 3000 });
  }

  bombTickUrgent(): void {
    this.tone({ freq: 1600, type: "square", duration: 0.04, volume: 0.2 });
    this.tone({ freq: 2000, type: "square", start: 0.02, duration: 0.03, volume: 0.15 });
    this.noise({ duration: 0.03, volume: 0.1, filterType: "highpass", filterFreq: 4000 });
  }

  bombCut(): void {
    this.tone({ freq: 3000, type: "square", duration: 0.02, volume: 0.15 });
    this.tone({ freq: 2500, type: "square", start: 0.03, duration: 0.02, volume: 0.12 });
    this.noise({ start: 0.05, duration: 0.15, volume: 0.1, filterType: "bandpass", filterFreq: 1500 });
  }

  bombTension(intensity: number = 0): void {
    const vol = 0.15 + intensity * 0.3;
    const baseFreq = 90 - intensity * 30;
    this.tone({ freq: baseFreq, freqEnd: baseFreq * 0.5, type: "sawtooth", duration: 0.4, volume: vol });
    this.tone({ freq: baseFreq * 1.5, freqEnd: baseFreq * 0.7, type: "square", duration: 0.3, volume: vol * 0.5 });
    this.noise({ duration: 0.3, volume: vol * 0.4, filterType: "lowpass", filterFreq: 200 + intensity * 200 });
  }

  bombDefuse(): void {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone({
        freq: f,
        type: "sine",
        start: i * 0.06,
        duration: 0.5,
        volume: 0.18,
      });
    });
    this.tone({ freq: 2093, type: "triangle", start: 0.3, duration: 0.4, volume: 0.08 });
  }

  bombExplode(): void {
    this.tone({ freq: 80, freqEnd: 20, type: "sawtooth", duration: 1.0, volume: 0.35 });
    this.tone({ freq: 120, freqEnd: 30, type: "square", duration: 0.8, volume: 0.2 });
    this.noise({ duration: 0.8, volume: 0.3, filterType: "lowpass", filterFreq: 800, filterFreqEnd: 100 });
    this.noise({ start: 0.1, duration: 0.5, volume: 0.2, filterType: "lowpass", filterFreq: 400 });
    for (let i = 0; i < 6; i++) {
      this.noise({
        start: 0.2 + i * 0.08,
        duration: 0.05,
        volume: 0.08,
        filterType: "bandpass",
        filterFreq: 2000 + Math.random() * 2000,
      });
    }
  }
}

export const synthSounds = new SynthSounds();
