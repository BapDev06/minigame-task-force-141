import { AudioLibrary } from './AudioLibrary';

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
  /** Kênh hiệu ứng (sfx, thoại, động cơ, mưa) và kênh nhạc — chỉnh âm lượng riêng trong Cài đặt */
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxLevel = 0.8;
  private musicLevel = 0.7;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private muted = false;
  private coinStreak = 0;
  private lastCoinTime = 0;
  // Nhạc nền (phát qua Web Audio để dùng chung nút tắt tiếng)
  private musicPlaying = false;
  private musicVolume = 0.55;
  /** Bài được yêu cầu trước khi trình duyệt cho phát âm thanh (vd nhạc menu lúc mới mở game) */
  private pendingTrack: { key: string; loop: boolean; fadeSec: number } | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private skidGain: GainNode | null = null;
  private skidSource: AudioBufferSourceNode | null = null;

  // Âm thanh thay thế từ thư mục src/assets/audio (đã giải mã, dùng lại nhiều lần)
  private readonly fileBuffers = new Map<string, AudioBuffer>();
  private readonly fileLoading = new Set<string>();
  private voiceSource: AudioBufferSourceNode | null = null;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.35, this.ctx.currentTime, 0.05);
    }
  }

  /** Âm lượng 0..1 cho hiệu ứng và nhạc (áp dụng ngay, kể cả trước khi mở khoá âm thanh) */
  setVolumes(sfx: number, music: number): void {
    this.sfxLevel = Math.max(0, Math.min(1, sfx));
    this.musicLevel = Math.max(0, Math.min(1, music));
    if (!this.ctx) return;
    this.sfxBus?.gain.setTargetAtTime(this.sfxLevel, this.ctx.currentTime, 0.05);
    this.musicBus?.gain.setTargetAtTime(this.musicLevel, this.ctx.currentTime, 0.05);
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
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.sfxLevel;
    this.sfxBus.connect(this.masterGain);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.musicLevel;
    this.musicBus.connect(this.masterGain);

    // Tiếng động cơ xe số chạy nền
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 65;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    // Tải trước toàn bộ file âm thanh thay thế (nếu có)
    for (const f of AudioLibrary.allPreloadUrls()) this.loadFile(`${f.kind}:${f.key}`, f.url);

    this.engineOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.sfxBus ?? this.masterGain);
    this.engineOsc.start();

    // Lần chạm đầu tiên: phát bài đã được yêu cầu từ trước (nhạc menu)
    const pending = this.pendingTrack;
    this.pendingTrack = null;
    if (pending) this.playTrack(pending.key, pending.loop, pending.fadeSec);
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
    gain.connect(this.sfxBus ?? this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }


  // ===== File âm thanh thay thế =====
  private loadFile(id: string, url: string): void {
    if (!this.ctx || this.fileBuffers.has(id) || this.fileLoading.has(id)) return;
    this.fileLoading.add(id);
    const ctx = this.ctx;
    fetch(url)
      .then((r) => r.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((buf) => this.fileBuffers.set(id, buf))
      .catch((err) => console.warn(`[AudioSystem] Không đọc được ${url}:`, err))
      .finally(() => this.fileLoading.delete(id));
  }

  /**
   * Phát file thay thế cho khoá `key` nếu có (src/assets/audio/sfx/<key>.*).
   * Trả về false khi không có file (hoặc chưa tải xong) để dùng tiếng tổng hợp.
   */
  private playFile(key: string, volume = 0.9, rate = 1): boolean {
    const url = AudioLibrary.sfxUrl(key);
    if (!url || !this.ctx || !this.masterGain) return false;
    if (this.muted) return true;
    const buf = this.fileBuffers.get(`sfx:${key}`);
    if (!buf) {
      this.loadFile(`sfx:${key}`, url);
      return false;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.sfxBus ?? this.masterGain);
    src.start();
    return true;
  }

  /** Lồng tiếng thoại `id` (src/assets/audio/voice/<id>.*), nhạc nền tự vặn nhỏ khi đang nói */
  playVoice(id: string): boolean {
    const url = AudioLibrary.voiceUrl(id);
    if (!url || !this.ctx || !this.masterGain || this.muted) return false;
    const buf = this.fileBuffers.get(`voice:${id}`);
    if (!buf) {
      this.loadFile(`voice:${id}`, url);
      return false;
    }
    this.stopVoice();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = 1.4;
    src.connect(gain);
    gain.connect(this.sfxBus ?? this.masterGain);
    src.start();
    this.voiceSource = src;
    this.duckMusic();
    src.onended = () => {
      if (this.voiceSource === src) {
        this.voiceSource = null;
        this.resumeMusic();
      }
    };
    return true;
  }

  stopVoice(): void {
    try {
      this.voiceSource?.stop();
    } catch {
      // đã dừng
    }
    this.voiceSource = null;
  }

  playSwipe(): void {
    if (this.playFile('swipe')) return;
    this.playTone(280, 'sine', 0.09, 0.12, 460);
  }

  playJump(): void {
    if (this.playFile('jump')) return;
    this.playTone(220, 'sine', 0.16, 0.16, 540);
  }

  playSlide(): void {
    if (this.playFile('slide')) return;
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
    if (this.playFile('money', 0.8, 1 + this.coinStreak * 0.06)) return;
    const base = 780 + this.coinStreak * 70;
    this.playTone(base, 'sine', 0.1, 0.16, base * 1.25);
  }

  playBuffCsgt(): void {
    if (this.playFile('buff_csgt')) return;
    // Còi CSGT 2 nhịp cao
    this.playTone(1350, 'square', 0.16, 0.12, 1650);
    setTimeout(() => this.playTone(1650, 'square', 0.22, 0.12, 1450), 170);
  }

  playBuffGeneric(): void {
    if (this.playFile('buff')) return;
    this.playTone(520, 'triangle', 0.12, 0.16, 880);
  }

  playShieldBreak(): void {
    if (this.playFile('shield_break')) return;
    this.playTone(620, 'sawtooth', 0.24, 0.22, 140);
  }

  playExplosion(): void {
    if (this.playFile('explosion')) return;
    this.playTone(130, 'sawtooth', 0.35, 0.28, 34);
    this.playNoise(0.6, 0.45, 'lowpass', 2200, 90);
  }

  /** Tiếng phóng lựu: "pụp" trầm + xì khói */
  playRocket(): void {
    if (this.playFile('rocket')) return;
    this.playTone(180, 'square', 0.12, 0.2, 90);
    this.playNoise(0.5, 0.22, 'bandpass', 1800, 600, 2);
  }

  /** Chó sủa (cảnh cướp chó): ưu tiên file sfx/dog_bark, thiếu thì tổng hợp 2 tiếng "gâu" */
  playBark(): void {
    if (this.playFile('dog_bark')) return;
    for (let i = 0; i < 2; i++) {
      setTimeout(() => {
        this.playTone(520, 'sawtooth', 0.12, 0.22, 210);
        this.playNoise(0.1, 0.18, 'bandpass', 1100, 500, 3);
      }, i * 230);
    }
  }

  /** Tên cướp bắn 1 loạt 3 phát */
  playGunshot(): void {
    if (this.playFile('gunshot')) return;
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        this.playNoise(0.09, 0.42, 'bandpass', 2600, 700, 1.1);
        this.playTone(140, 'square', 0.05, 0.16, 60);
      }, i * 95);
    }
  }

  playCrash(): void {
    if (this.playFile('crash')) return;
    this.playTone(160, 'sawtooth', 0.38, 0.32, 42);
    this.playNoise(0.7, 0.45, 'lowpass', 3000, 150);
    setTimeout(() => this.playNoise(0.4, 0.25, 'highpass', 2500, 6000), 80);
  }

  /** Gậy baton đánh trúng (bốp) */
  playBatonHit(): void {
    if (this.playFile('baton_hit')) return;
    this.playNoise(0.09, 0.42, 'bandpass', 1500, 600, 2);
    this.playTone(170, 'square', 0.08, 0.2, 80);
  }

  /** Lốp xe rít dài khi trượt ngang */
  playScreech(): void {
    if (this.playFile('screech')) return;
    this.playNoise(1.4, 0.22, 'bandpass', 3000, 1900, 8);
    this.playTone(1500, 'sine', 1.1, 0.05, 1150);
  }

  playRamTap(): void {
    if (this.playFile('ram_tap')) return;
    this.playTone(320, 'square', 0.07, 0.14, 580);
  }

  playWin(): void {
    if (this.playFile('win')) return;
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
    gain.connect(this.sfxBus ?? this.masterGain);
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
      this.skidGain.connect(this.sfxBus ?? this.masterGain);
      this.skidSource.start();
    }
    this.skidGain?.gain.setTargetAtTime(this.muted ? 0 : amount * 0.09, this.ctx.currentTime, 0.04);
  }

  // ===== NHẠC NỀN THEO NGỮ CẢNH (menu, cảnh mở đầu, phase 1/2/3, té xe, thắng, thua) =====
  private readonly tracks = new Map<string, { el: HTMLAudioElement; gain: GainNode }>();
  private currentKey: string | null = null;

  private ensureTrack(key: string): { el: HTMLAudioElement; gain: GainNode } | null {
    if (!this.ctx || !this.masterGain) return null;
    const url = AudioLibrary.musicUrl(key);
    if (!url) return null;
    // Các khoá dùng chung 1 file (vd phase1 = bg) thì dùng chung 1 phần tử audio
    let t = this.tracks.get(url);
    if (!t) {
      const el = new Audio(url);
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      this.ctx.createMediaElementSource(el).connect(gain);
      gain.connect(this.musicBus ?? this.masterGain);
      t = { el, gain };
      this.tracks.set(url, t);
    }
    return t;
  }

  private get current(): { el: HTMLAudioElement; gain: GainNode } | null {
    if (!this.currentKey) return null;
    const url = AudioLibrary.musicUrl(this.currentKey);
    return url ? (this.tracks.get(url) ?? null) : null;
  }

  private fadeGain(gain: GainNode, target: number, seconds: number): void {
    if (!this.ctx) return;
    const g = gain.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(target, now + seconds);
  }

  private fadeMusic(target: number, seconds: number): void {
    const t = this.current;
    if (t) this.fadeGain(t.gain, target, seconds);
  }

  /**
   * Chuyển sang bài `key` (fade bài cũ ra, bài mới vào). Không có file cho khoá đó → tắt nhạc, trả về false.
   * loop = false cho đoạn nhạc ngắn (té xe, thắng, thua).
   */
  playTrack(key: string, loop = true, fadeSec = 1.0): boolean {
    if (!this.ctx) {
      // Trình duyệt chưa cho phát (chưa chạm lần nào): nhớ lại, phát ngay khi unlock
      this.pendingTrack = AudioLibrary.musicUrl(key) ? { key, loop, fadeSec } : null;
      return false;
    }
    const next = this.ensureTrack(key);
    const prev = this.current;
    if (next && prev === next && this.musicPlaying) {
      this.currentKey = key;
      next.el.loop = loop;
      return true;
    }
    if (prev) {
      this.fadeGain(prev.gain, 0, Math.min(0.8, fadeSec));
      const el = prev.el;
      setTimeout(() => {
        if (this.current?.el !== el) el.pause();
      }, Math.min(0.8, fadeSec) * 1000 + 60);
    }
    this.currentKey = next ? key : null;
    this.musicPlaying = !!next;
    if (!next) return false;
    next.el.loop = loop;
    next.el.currentTime = 0;
    void next.el.play().catch(() => undefined);
    this.fadeGain(next.gain, this.musicVolume, fadeSec);
    return true;
  }

  /** Tải trước nhạc phase 1 (trong lúc chiếu cảnh mở đầu) */
  preloadMusic(): void {
    this.ensureTrack('phase1')?.el.load();
  }

  /** Bắt đầu nhạc chơi (mặc định phase 1) */
  startMusic(key = 'phase1'): void {
    this.playTrack(key, true, 1.2);
  }

  /** Tiếp tục sau khi tạm dừng / hết cutscene (về âm lượng đầy đủ) */
  resumeMusic(): void {
    const t = this.current;
    if (!t || !this.musicPlaying) return;
    if (t.el.paused) void t.el.play().catch(() => undefined);
    this.fadeMusic(this.musicVolume, 0.5);
  }

  /** Vặn nhỏ nhạc (cutscene / thoại) */
  duckMusic(): void {
    if (!this.musicPlaying) return;
    this.fadeMusic(this.musicVolume * 0.35, 0.4);
  }

  pauseMusic(): void {
    const t = this.current;
    if (!t || !this.musicPlaying) return;
    this.fadeMusic(0, 0.15);
    const el = t.el;
    setTimeout(() => {
      if (this.musicPlaying) el.pause();
    }, 160);
  }

  /** Tắt hẳn nhạc */
  stopMusic(fadeSec = 1.0): void {
    this.pendingTrack = null;
    const t = this.current;
    if (!t || !this.musicPlaying) return;
    this.musicPlaying = false;
    this.currentKey = null;
    this.fadeGain(t.gain, 0, fadeSec);
    const el = t.el;
    setTimeout(() => {
      if (!this.musicPlaying || this.current?.el !== el) el.pause();
    }, fadeSec * 1000 + 50);
  }

  /** Đoạn nhạc thua (không có file thì 3 nốt buồn tổng hợp) */
  playLose(): void {
    if (this.playTrack('lose', false, 0.4)) return;
    this.stopMusic(0.6);
    [392, 349.23, 293.66].forEach((f, i) => setTimeout(() => this.playTone(f, 'triangle', 0.45, 0.16, f * 0.97), i * 260));
  }

  /**
   * Nhạc cảnh kết khi thắng (music/ending.*, lặp suốt cutscene). Trả về false nếu chưa có file
   * → dùng nhạc thắng như cũ.
   */
  playEndingMusic(): boolean {
    return this.playTrack('ending', true, 0.5);
  }

  /** Nhạc thắng (không có file thì hợp âm tổng hợp) */
  playWinMusic(): void {
    if (this.playTrack('win', false, 0.3)) return;
    this.stopMusic(0.8);
    this.playWin();
  }

  /** Nhạc slow-motion lúc té xe (không có file thì tạm dừng nhạc) */
  playCrashMusic(): void {
    if (this.playTrack('crash_slowmo', false, 0.2)) return;
    this.pauseMusic();
  }

  playWhoosh(): void {
    if (this.playFile('whoosh')) return;
    this.playNoise(0.35, 0.35, 'bandpass', 600, 3200, 2);
  }

  playRev(): void {
    if (this.playFile('rev')) return;
    this.playTone(70, 'sawtooth', 0.7, 0.22, 240);
    setTimeout(() => this.playTone(120, 'sawtooth', 0.5, 0.16, 300), 180);
  }

  playImpact(): void {
    if (this.playFile('impact')) return;
    this.playTone(90, 'sine', 0.45, 0.4, 30);
    this.playNoise(0.25, 0.3, 'lowpass', 1800, 200);
  }

  playSiren(): void {
    if (this.playFile('siren')) return;
    this.playTone(700, 'square', 0.35, 0.07, 1100);
    setTimeout(() => this.playTone(1100, 'square', 0.35, 0.07, 700), 350);
  }

  playLaugh(): void {
    if (this.playFile('laugh')) return;
    // "Ha-ha-ha" giả lập bằng 3 nhịp formant
    [0, 140, 280].forEach((d, i) => {
      setTimeout(() => this.playTone(230 - i * 15, 'sawtooth', 0.11, 0.1, 180 - i * 10), d);
    });
  }

  playLand(impact: number): void {
    if (this.playFile('land', Math.min(1, 0.4 + impact * 0.05))) return;
    const v = Math.min(0.35, 0.08 + impact * 0.02);
    this.playTone(110, 'sine', 0.16, v, 45);
    this.playNoise(0.12, v * 0.6, 'lowpass', 900, 200);
  }

  playPoleCrash(): void {
    if (this.playFile('pole_crash')) return;
    this.playNoise(0.5, 0.4, 'lowpass', 900, 120);
    this.playTone(60, 'sine', 0.6, 0.45, 28);
    // Tia điện xẹt xẹt
    for (let i = 0; i < 5; i++) {
      setTimeout(() => this.playNoise(0.05, 0.22, 'highpass', 4000), 60 + i * 70);
    }
  }

  /** Xe ngã tư lao ra: bóp còi + phanh rít */
  playHornBrake(): void {
    if (this.playFile('horn_brake')) return;
    // Còi ô tô 2 nhịp + phanh rít dài
    this.playTone(392, 'square', 0.28, 0.16, 380);
    this.playTone(494, 'square', 0.28, 0.13, 480);
    setTimeout(() => {
      this.playTone(392, 'square', 0.35, 0.16, 380);
      this.playTone(494, 'square', 0.35, 0.13, 480);
    }, 300);
    setTimeout(() => this.playNoise(0.9, 0.45, 'bandpass', 2600, 1500, 7), 150);
  }

  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFile: HTMLAudioElement | null = null;

  /** Tiếng mưa lặp (0 = tắt); có file sfx/rain.* thì dùng file */
  setRain(amount: number): void {
    if (!this.ctx || !this.masterGain) return;
    const url = AudioLibrary.sfxUrl('rain');
    if (url) {
      if (!this.rainFile) {
        this.rainFile = new Audio(url);
        this.rainFile.loop = true;
      }
      this.rainFile.volume = Math.min(1, amount * 0.6);
      if (amount > 0 && !this.muted) void this.rainFile.play().catch(() => undefined);
      else this.rainFile.pause();
      return;
    }
    const buf = this.getNoise();
    if (!buf) return;
    if (!this.rainSource) {
      this.rainSource = this.ctx.createBufferSource();
      this.rainSource.buffer = buf;
      this.rainSource.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      this.rainSource.connect(lp);
      lp.connect(this.rainGain);
      this.rainGain.connect(this.sfxBus ?? this.masterGain);
      this.rainSource.start();
    }
    this.rainGain?.gain.setTargetAtTime(this.muted ? 0 : amount * 0.12, this.ctx.currentTime, 0.5);
  }

  playThunder(): void {
    if (this.playFile('thunder')) return;
    this.playNoise(2.2, 0.5, 'lowpass', 400, 60);
    this.playTone(48, 'sine', 1.6, 0.35, 30);
  }

  /** Âm thanh giao diện */
  playUiClick(): void {
    if (this.playFile('ui_click', 0.6)) return;
    this.playTone(620, 'triangle', 0.06, 0.12, 880);
  }

  /** "Tích" nảy số ở màn kết quả */
  playTick(): void {
    if (this.playFile('tick', 0.4)) return;
    this.playTone(1500 + Math.random() * 200, 'square', 0.025, 0.035, 1300);
  }

  /** Đóng dấu "cộp" */
  playStamp(): void {
    if (this.playFile('stamp')) return;
    this.playTone(110, 'sine', 0.22, 0.4, 50);
    this.playNoise(0.12, 0.3, 'lowpass', 1500, 300);
  }

  playThrow(): void {
    if (this.playFile('throw')) return;
    // Vung tay (gió) + tiếng vật nặng bay vút
    this.playNoise(0.3, 0.42, 'bandpass', 700, 2600, 2.5);
    this.playTone(260, 'triangle', 0.25, 0.16, 120);
  }

  dispose(): void {
    try {
      for (const t of this.tracks.values()) t.el.pause();
      this.engineOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
  }
}
