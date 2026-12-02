/**
 * Hệ thống âm thanh Web Audio API tổng hợp nhẹ (zero asset bloat):
 * - Chỉ khởi tạo sau tương tác đầu tiên của người dùng
 * - Tiếng động cơ xe số biến thiên theo tốc độ
 * - Hiệu ứng: đổi làn, nhảy, nhặt tiền ("ting" tăng cao độ theo chuỗi), còi CSGT,
 *   nổ bom, súng phóng lựu, vỡ khiên, va chạm, thắng trận
 * - Nhạc nền public/music/bg.mp3: CHỈ bắt đầu khi người chơi vào chạy (sau cảnh mở đầu)
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private muted = false;
  private coinStreak = 0;
  private lastCoinTime = 0;
  // Nhạc nền public/music/bg.mp3 (phát qua Web Audio để dùng chung nút tắt tiếng)
  private music: HTMLAudioElement | null = null;
  private musicGain: GainNode | null = null;
  private musicPlaying = false;
  private musicVolume = 0.55;
  private noiseBuffer: AudioBuffer | null = null;
  private skidGain: GainNode | null = null;
  private skidSource: AudioBufferSourceNode | null = null;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.35, this.ctx.currentTime, 0.05);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.35;
    this.masterGain.connect(this.ctx.destination);

    // Tiếng động cơ xe số chạy nền
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 65;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();
  }

  updateEngine(speed: number, active: boolean, dt: number, intensePhase: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const freq = 58 + speed * 2.3;
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.08, now, 0.08);
    void dt;
    void intensePhase;
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    duration: number,
    volume: number,
    endFreq?: number,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  playSwipe(): void {
    this.playTone(280, 'sine', 0.09, 0.12, 460);
  }

  playJump(): void {
    this.playTone(220, 'sine', 0.16, 0.16, 540);
  }

  playSlide(): void {
    this.playTone(300, 'triangle', 0.12, 0.12, 120);
  }

  playMoney(): void {
    const now = performance.now();
    if (now - this.lastCoinTime < 450) {
      this.coinStreak = Math.min(8, this.coinStreak + 1);
    } else {
      this.coinStreak = 0;
    }
    this.lastCoinTime = now;
    const base = 780 + this.coinStreak * 70;
    this.playTone(base, 'sine', 0.1, 0.16, base * 1.25);
  }

  playBuffCsgt(): void {
    // Còi CSGT 2 nhịp cao
    this.playTone(1350, 'square', 0.16, 0.12, 1650);
    setTimeout(() => this.playTone(1650, 'square', 0.22, 0.12, 1450), 170);
  }

  playBuffGeneric(): void {
    this.playTone(520, 'triangle', 0.12, 0.16, 880);
  }

  playShieldBreak(): void {
    this.playTone(620, 'sawtooth', 0.24, 0.22, 140);
  }

  playExplosion(): void {
    this.playTone(130, 'sawtooth', 0.35, 0.28, 34);
    this.playNoise(0.6, 0.45, 'lowpass', 2200, 90);
  }

  /** Tiếng phóng lựu: "pụp" trầm + xì khói */
  playRocket(): void {
    this.playTone(180, 'square', 0.12, 0.2, 90);
    this.playNoise(0.5, 0.22, 'bandpass', 1800, 600, 2);
  }

  playCrash(): void {
    this.playTone(160, 'sawtooth', 0.38, 0.32, 42);
    this.playNoise(0.7, 0.45, 'lowpass', 3000, 150);
    setTimeout(() => this.playNoise(0.4, 0.25, 'highpass', 2500, 6000), 80);
  }

  playRamTap(): void {
    this.playTone(320, 'square', 0.07, 0.14, 580);
  }

  playWin(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 'triangle', 0.28, 0.18), idx * 95);
    });
  }

  // ===== Tiếng ồn trắng dùng chung cho rít lốp, whoosh, va đập =====
  private getNoise(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (!this.noiseBuffer) {
      const len = this.ctx.sampleRate * 1.5;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  private playNoise(
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freq: number,
    endFreq?: number,
    q = 1,
  ): void {
    const buf = this.getNoise();
    if (!this.ctx || !this.masterGain || !buf || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) filter.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.5);
    src.stop(now + duration);
  }

  /** Tiếng rít lốp liên tục khi drift (0 = tắt) */
  setSkid(amount: number): void {
    if (!this.ctx || !this.masterGain) return;
    const buf = this.getNoise();
    if (!buf) return;
    if (!this.skidSource) {
      this.skidSource = this.ctx.createBufferSource();
      this.skidSource.buffer = buf;
      this.skidSource.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2400;
      bp.Q.value = 6;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSource.connect(bp);
      bp.connect(this.skidGain);
      this.skidGain.connect(this.masterGain);
      this.skidSource.start();
    }
    this.skidGain?.gain.setTargetAtTime(this.muted ? 0 : amount * 0.09, this.ctx.currentTime, 0.04);
  }

  // ===== NHẠC NỀN =====
  private ensureMusic(): boolean {
    if (!this.ctx || !this.masterGain) return false;
    if (this.music) return true;
    const el = new Audio(`${import.meta.env.BASE_URL}music/bg.mp3`);
    el.loop = true;
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    this.music = el;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0;
    this.ctx.createMediaElementSource(el).connect(this.musicGain);
    this.musicGain.connect(this.masterGain);
    return true;
  }

  private fadeMusic(target: number, seconds: number): void {
    if (!this.ctx || !this.musicGain) return;
    const g = this.musicGain.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(target, now + seconds);
  }

  /** Tải trước file nhạc (gọi lúc bấm Chơi, trong khi chiếu cảnh mở đầu) — chưa phát */
  preloadMusic(): void {
    if (this.ensureMusic()) this.music?.load();
  }

  /** Bắt đầu nhạc từ đầu bài (khi người chơi bắt đầu chạy) */
  startMusic(): void {
    if (!this.ensureMusic() || !this.music) return;
    this.music.currentTime = 0;
    void this.music.play().catch(() => undefined);
    this.musicPlaying = true;
    this.fadeMusic(this.musicVolume, 1.2);
  }

  /** Tiếp tục sau khi tạm dừng / hết cutscene (về âm lượng đầy đủ) */
  resumeMusic(): void {
    if (!this.music || !this.musicPlaying) return;
    if (this.music.paused) void this.music.play().catch(() => undefined);
    this.fadeMusic(this.musicVolume, 0.5);
  }

  /** Vặn nhỏ nhạc (cutscene / thoại) */
  duckMusic(): void {
    if (!this.musicPlaying) return;
    this.fadeMusic(this.musicVolume * 0.35, 0.4);
  }

  pauseMusic(): void {
    if (!this.music || !this.musicPlaying) return;
    this.fadeMusic(0, 0.15);
    const el = this.music;
    setTimeout(() => {
      if (this.musicPlaying) el.pause();
    }, 160);
  }

  /** Tắt hẳn nhạc (về menu / hết ván) */
  stopMusic(fadeSec = 1.0): void {
    if (!this.music || !this.musicPlaying) return;
    this.musicPlaying = false;
    this.fadeMusic(0, fadeSec);
    const el = this.music;
    setTimeout(() => {
      if (!this.musicPlaying) el.pause();
    }, fadeSec * 1000 + 50);
  }

  playWhoosh(): void {
    this.playNoise(0.35, 0.35, 'bandpass', 600, 3200, 2);
  }

  playRev(): void {
    this.playTone(70, 'sawtooth', 0.7, 0.22, 240);
    setTimeout(() => this.playTone(120, 'sawtooth', 0.5, 0.16, 300), 180);
  }

  playImpact(): void {
    this.playTone(90, 'sine', 0.45, 0.4, 30);
    this.playNoise(0.25, 0.3, 'lowpass', 1800, 200);
  }

  playSiren(): void {
    this.playTone(700, 'square', 0.35, 0.07, 1100);
    setTimeout(() => this.playTone(1100, 'square', 0.35, 0.07, 700), 350);
  }

  playLaugh(): void {
    // "Ha-ha-ha" giả lập bằng 3 nhịp formant
    [0, 140, 280].forEach((d, i) => {
      setTimeout(() => this.playTone(230 - i * 15, 'sawtooth', 0.11, 0.1, 180 - i * 10), d);
    });
  }

  playLand(impact: number): void {
    const v = Math.min(0.35, 0.08 + impact * 0.02);
    this.playTone(110, 'sine', 0.16, v, 45);
    this.playNoise(0.12, v * 0.6, 'lowpass', 900, 200);
  }

  playPoleCrash(): void {
    this.playNoise(0.5, 0.4, 'lowpass', 900, 120);
    this.playTone(60, 'sine', 0.6, 0.45, 28);
    // Tia điện xẹt xẹt
    for (let i = 0; i < 5; i++) {
      setTimeout(() => this.playNoise(0.05, 0.22, 'highpass', 4000), 60 + i * 70);
    }
  }

  /** Xe ngã tư lao ra: bóp còi + phanh rít */
  playHornBrake(): void {
    this.playTone(392, 'square', 0.35, 0.09, 380);
    this.playTone(494, 'square', 0.35, 0.07, 480);
    setTimeout(() => this.playNoise(0.6, 0.3, 'bandpass', 2600, 1800, 7), 120);
  }

  playThrow(): void {
    this.playNoise(0.22, 0.2, 'bandpass', 900, 2400, 3);
  }

  dispose(): void {
    try {
      this.music?.pause();
      this.engineOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
  }
}
