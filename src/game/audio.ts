import { settings } from './settings';

/**
 * Audio 100 % procedural (Web Audio API): no hay archivos de sonido ni licencias externas.
 * Música y efectos tienen volumen independiente.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private sfxBus!: GainNode; private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private musicTimer: number | null = null;
  private step = 0;
  private nextTime = 0;
  musicOn = false;
  private lastPlay: Record<string, number> = {};

  /** Debe llamarse tras un gesto del usuario (los navegadores bloquean el audio antes). */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.9;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 6;
      this.master.connect(comp); comp.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain(); this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain(); this.musicBus.connect(this.master);
      const len = this.ctx.sampleRate * 1.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
  applyVolumes(): void {
    if (!this.ctx) return;
    this.master.gain.value = settings.master;
    this.sfxBus.gain.value = settings.sfx;
    this.musicBus.gain.value = settings.music * 0.5;
  }
  suspend(): void { if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend(); }
  resume(): void { if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume(); }

  // ---------------------------------------------------------------- bloques de síntesis
  private t(): number { return this.ctx!.currentTime; }
  private tone(freq: number, dur: number, type: OscillatorType, vol: number, opt: { slide?: number; delay?: number; attack?: number; bus?: GainNode } = {}): void {
    const c = this.ctx!; const t0 = this.t() + (opt.delay ?? 0);
    const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (opt.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * opt.slide), t0 + dur);
    const a = opt.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(opt.bus ?? this.sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  private noise(dur: number, vol: number, f0: number, f1: number, q = 1, type: BiquadFilterType = 'bandpass', delay = 0, bus?: GainNode): void {
    const c = this.ctx!; const t0 = this.t() + delay;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(bus ?? this.sfxBus);
    s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
  }

  /** Evita que el mismo sonido se dispare decenas de veces en pocos milisegundos. */
  private gate(name: string, ms: number): boolean {
    const now = performance.now();
    if (now - (this.lastPlay[name] ?? -1e9) < ms) return false;
    this.lastPlay[name] = now; return true;
  }

  // ---------------------------------------------------------------- efectos
  play(name: string, power = 1): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.gate(name, 35)) return;
    const v = Math.min(1, 0.5 + power * 0.5);
    switch (name) {
      case 'swing': this.noise(0.16, 0.35, 900, 3200, 0.8, 'bandpass'); this.tone(180, 0.1, 'sawtooth', 0.05, { slide: 0.5 }); break;
      case 'whoosh': this.noise(0.22, 0.28, 600, 1800, 0.7, 'bandpass'); break;
      case 'heavyMiss': this.noise(0.34, 0.36, 380, 1500, 0.6, 'bandpass'); this.tone(90, 0.25, 'sawtooth', 0.06, { slide: 0.5 }); break;
      case 'step': this.noise(0.05, 0.09 * power, 700, 400, 1, 'lowpass'); break;
      case 'stepHeavy': this.noise(0.07, 0.14 * power, 500, 220, 1, 'lowpass'); this.tone(95, 0.06, 'sine', 0.1 * power, { slide: 0.6 }); this.tone(2600, 0.03, 'square', 0.015 * power); break;
      case 'metal': this.tone(1750, 0.25, 'triangle', 0.14, { slide: 0.97 }); this.tone(2630, 0.18, 'sine', 0.08, { slide: 0.98 }); this.noise(0.08, 0.3, 5000, 1500, 2, 'highpass'); break;
      case 'heavy': this.noise(0.28, 0.45, 500, 2600, 0.7, 'bandpass'); this.tone(110, 0.2, 'sawtooth', 0.1, { slide: 0.4 }); break;
      case 'hit': this.noise(0.1, 0.5 * v, 2400, 300, 1, 'lowpass'); this.tone(150, 0.14, 'sine', 0.5 * v, { slide: 0.35 }); this.tone(900, 0.05, 'square', 0.07); break;
      case 'bigHit': this.noise(0.22, 0.65, 3000, 200, 1, 'lowpass'); this.tone(90, 0.3, 'sine', 0.7, { slide: 0.3 }); this.tone(1400, 0.08, 'square', 0.1); break;
      case 'magicHit': this.noise(0.2, 0.4, 2000, 400, 1.2, 'bandpass'); this.tone(500, 0.2, 'triangle', 0.25, { slide: 0.4 }); break;
      case 'bash': this.noise(0.14, 0.55, 1800, 250, 1, 'lowpass'); this.tone(75, 0.3, 'sine', 0.8, { slide: 0.5 }); this.tone(1100, 0.2, 'triangle', 0.18, { slide: 0.7 }); break;
      case 'arcane': this.tone(720, 0.16, 'triangle', 0.22, { slide: 1.8 }); this.tone(1080, 0.12, 'sine', 0.1, { slide: 1.5, delay: 0.02 }); break;
      case 'fireCharge': this.noise(0.65, 0.3, 300, 1800, 1.5, 'bandpass'); this.tone(160, 0.65, 'sawtooth', 0.08, { slide: 3, attack: 0.3 }); break;
      case 'fireLaunch': this.noise(0.3, 0.5, 1500, 400, 0.8, 'bandpass'); this.tone(240, 0.25, 'sawtooth', 0.14, { slide: 0.5 }); break;
      case 'explosion': this.noise(0.7, 0.9, 1800, 60, 0.6, 'lowpass'); this.tone(60, 0.6, 'sine', 0.9, { slide: 0.4 }); this.tone(120, 0.4, 'sawtooth', 0.2, { slide: 0.3 }); break;
      case 'shock': this.noise(0.55, 0.7, 1400, 50, 0.5, 'lowpass'); this.tone(55, 0.7, 'sine', 0.95, { slide: 0.5 }); this.tone(220, 0.5, 'square', 0.12, { slide: 0.3 }); break;
      case 'charge': this.noise(0.3, 0.5, 400, 2200, 0.9, 'bandpass'); this.tone(100, 0.3, 'sawtooth', 0.15, { slide: 2 }); break;
      case 'roll': this.noise(0.14, 0.22, 700, 2200, 0.7, 'bandpass'); break;
      case 'blink': this.tone(300, 0.22, 'sine', 0.3, { slide: 4 }); this.tone(1800, 0.2, 'triangle', 0.12, { slide: 0.3, delay: 0.05 }); this.noise(0.18, 0.2, 3000, 6000, 2, 'highpass'); break;
      case 'nova': [1320, 1760, 2093, 2637].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.16, { delay: i * 0.03, slide: 0.98 })); this.noise(0.4, 0.4, 6000, 900, 1, 'highpass'); this.tone(80, 0.35, 'sine', 0.5, { slide: 0.5 }); break;
      case 'shield': [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.16, { delay: i * 0.045 })); break;
      case 'shieldBreak': this.noise(0.35, 0.5, 6000, 500, 1, 'highpass'); [1568, 1175, 880].forEach((f, i) => this.tone(f, 0.25, 'square', 0.07, { delay: i * 0.04, slide: 0.5 })); break;
      case 'guard': this.tone(180, 0.35, 'square', 0.14, { slide: 1.4 }); this.noise(0.25, 0.35, 3500, 1500, 3, 'bandpass'); this.tone(1200, 0.4, 'triangle', 0.1); break;
      case 'stun': this.tone(1568, 0.5, 'sine', 0.16); this.tone(2093, 0.4, 'sine', 0.1, { delay: 0.09 }); this.tone(1175, 0.6, 'sine', 0.1, { delay: 0.18 }); break;
      case 'furyCharge': this.noise(0.75, 0.4, 150, 2000, 1.2, 'bandpass'); this.tone(70, 0.75, 'sawtooth', 0.2, { slide: 3.5, attack: 0.5 }); break;
      case 'stormMark': this.tone(220, 1.2, 'sawtooth', 0.1, { slide: 3, attack: 0.9 }); this.noise(1.2, 0.3, 200, 3500, 1, 'bandpass'); break;
      case 'interrupt': this.tone(900, 0.18, 'square', 0.12, { slide: 0.25 }); this.noise(0.12, 0.4, 3000, 400, 1, 'lowpass'); break;
      case 'deny': this.tone(130, 0.12, 'square', 0.07, { slide: 0.8 }); break;
      case 'ready': this.tone(1318, 0.12, 'sine', 0.08); this.tone(1760, 0.18, 'sine', 0.07, { delay: 0.06 }); break;
      case 'tick': this.tone(660, 0.12, 'square', 0.14); break;
      case 'go': this.tone(880, 0.35, 'square', 0.16); this.tone(1320, 0.45, 'square', 0.12, { delay: 0.02 }); this.noise(0.3, 0.3, 800, 3000, 1, 'bandpass'); break;
      case 'click': this.tone(520, 0.06, 'square', 0.1); this.tone(780, 0.07, 'triangle', 0.08, { delay: 0.02 }); break;
      case 'hover': this.tone(440, 0.04, 'triangle', 0.04); break;
      case 'win': [523, 659, 784, 1046, 1318].forEach((f, i) => { this.tone(f, 0.55, 'triangle', 0.2, { delay: i * 0.11 }); this.tone(f / 2, 0.55, 'sine', 0.14, { delay: i * 0.11 }); }); break;
      case 'lose': [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.6, 'sawtooth', 0.09, { delay: i * 0.2, slide: 0.9 })); break;
      case 'draw': [440, 440, 392].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.13, { delay: i * 0.18 })); break;
      case 'rankup': [392, 523, 659, 784, 1046, 1318, 1568].forEach((f, i) => { this.tone(f, 0.7, 'triangle', 0.2, { delay: i * 0.09 }); this.tone(f / 2, 0.7, 'sine', 0.12, { delay: i * 0.09 }); }); this.noise(0.9, 0.25, 3000, 9000, 1, 'highpass', 0.5); break;
      case 'rankdown': [392, 330, 262].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.14, { delay: i * 0.15, slide: 0.9 })); break;
      case 'ko': this.tone(70, 0.9, 'sine', 0.9, { slide: 0.3 }); this.noise(0.9, 0.6, 1500, 80, 0.7, 'lowpass'); break;
      // ---- v0.5: sonidos propios de cada clase (todo sintetizado)
      case 'daggerSwing': this.noise(0.1, 0.3, 2400, 6000, 1.2, 'bandpass'); this.tone(900, 0.07, 'triangle', 0.05, { slide: 1.8 }); break;
      case 'stab': this.noise(0.12, 0.4, 3000, 800, 1, 'bandpass'); this.tone(420, 0.1, 'sawtooth', 0.1, { slide: 0.4 }); this.tone(2200, 0.05, 'square', 0.05); break;
      case 'stabCharge': this.tone(500, 0.28, 'triangle', 0.08, { slide: 2.2, attack: 0.2 }); break;
      case 'shadow': this.tone(260, 0.25, 'sine', 0.3, { slide: 0.3 }); this.noise(0.3, 0.3, 4000, 300, 1.2, 'bandpass'); this.tone(90, 0.3, 'sine', 0.3, { slide: 0.5, delay: 0.05 }); break;
      case 'evade': this.noise(0.4, 0.3, 500, 4000, 1, 'bandpass'); this.tone(700, 0.35, 'sine', 0.12, { slide: 2 }); this.tone(1050, 0.3, 'sine', 0.08, { slide: 1.8, delay: 0.05 }); break;
      case 'shadowCharge': this.noise(0.3, 0.3, 300, 3000, 1.2, 'bandpass'); this.tone(140, 0.3, 'sawtooth', 0.08, { slide: 2.5, attack: 0.2 }); break;
      case 'flurryStart': this.noise(0.25, 0.4, 600, 5000, 1, 'bandpass'); this.tone(200, 0.25, 'sawtooth', 0.12, { slide: 2 }); break;
      case 'flurryHit': this.noise(0.06, 0.45, 4200, 900, 1.5, 'bandpass'); this.tone(1300 + Math.random() * 500, 0.06, 'square', 0.08); break;
      case 'bowShot': this.tone(180, 0.09, 'triangle', 0.3, { slide: 0.4 }); this.noise(0.12, 0.25, 2500, 5000, 1, 'bandpass'); this.tone(1400, 0.1, 'sine', 0.06, { slide: 0.5 }); break;
      case 'bowHeavy': this.tone(120, 0.18, 'triangle', 0.5, { slide: 0.35 }); this.noise(0.25, 0.4, 1800, 6000, 0.8, 'bandpass'); this.tone(900, 0.2, 'sawtooth', 0.07, { slide: 0.4 }); break;
      case 'bowSnare': this.tone(150, 0.12, 'triangle', 0.35, { slide: 0.4 }); this.noise(0.18, 0.28, 2000, 7000, 1, 'bandpass'); this.tone(1800, 0.2, 'sine', 0.08, { slide: 0.6, delay: 0.04 }); break;
      case 'bowDraw': this.noise(0.4, 0.14, 400, 1400, 3, 'bandpass'); this.tone(110, 0.45, 'triangle', 0.08, { slide: 1.6, attack: 0.3 }); break;
      case 'arrowStick': this.tone(260, 0.05, 'square', 0.12, { slide: 0.6 }); this.noise(0.05, 0.2, 1500, 400, 1, 'lowpass'); break;
      case 'snare': this.tone(1568, 0.25, 'sine', 0.14, { slide: 0.6 }); this.tone(2093, 0.3, 'triangle', 0.1, { slide: 0.5, delay: 0.05 }); this.noise(0.2, 0.3, 5000, 1500, 2, 'highpass'); break;
      case 'leapHop': this.noise(0.14, 0.22, 800, 2600, 0.8, 'bandpass'); this.tone(320, 0.14, 'sine', 0.12, { slide: 1.8 }); break;
      case 'leapLand': this.noise(0.08, 0.18, 600, 200, 1, 'lowpass'); this.tone(110, 0.1, 'sine', 0.2, { slide: 0.6 }); break;
      case 'smokePuff': this.noise(0.5, 0.4, 1800, 300, 0.6, 'lowpass'); this.tone(130, 0.3, 'sine', 0.15, { slide: 0.5 }); this.noise(0.25, 0.25, 4000, 1500, 1, 'highpass', 0.02); break;
      case 'smokeHit': this.noise(0.14, 0.25, 900, 250, 1, 'lowpass'); break;
      case 'rainWarn': this.tone(520, 0.9, 'triangle', 0.1, { slide: 1.8, attack: 0.5 }); this.noise(0.9, 0.2, 800, 4000, 1.5, 'bandpass'); break;
      case 'rainHit': this.noise(0.3, 0.5, 4500, 800, 0.8, 'bandpass'); for (let i = 0; i < 4; i++) this.tone(300 + i * 90, 0.06, 'square', 0.06, { delay: i * 0.04 }); this.tone(80, 0.2, 'sine', 0.3, { slide: 0.5 }); break;
      case 'axeSwing': this.noise(0.22, 0.4, 500, 2200, 0.7, 'bandpass'); this.tone(130, 0.18, 'sawtooth', 0.09, { slide: 0.5 }); break;
      case 'axeHeavy': this.noise(0.34, 0.55, 350, 2400, 0.6, 'bandpass'); this.tone(80, 0.3, 'sawtooth', 0.16, { slide: 0.4 }); this.tone(60, 0.25, 'sine', 0.4, { slide: 0.6 }); break;
      case 'axeCharge': this.noise(0.55, 0.3, 200, 1600, 1.2, 'bandpass'); this.tone(75, 0.55, 'sawtooth', 0.12, { slide: 2.5, attack: 0.4 }); break;
      case 'warLeap': this.noise(0.3, 0.45, 300, 2000, 0.8, 'bandpass'); this.tone(90, 0.3, 'sawtooth', 0.2, { slide: 2.2 }); break;
      case 'warLand': this.noise(0.5, 0.8, 1500, 80, 0.6, 'lowpass'); this.tone(52, 0.5, 'sine', 0.95, { slide: 0.5 }); this.tone(130, 0.3, 'square', 0.1, { slide: 0.4 }); break;
      case 'roarCharge': this.tone(80, 0.3, 'sawtooth', 0.1, { slide: 1.6, attack: 0.2 }); this.noise(0.3, 0.2, 200, 900, 2, 'bandpass'); break;
      case 'roar': this.tone(95, 0.7, 'sawtooth', 0.4, { slide: 0.55 }); this.tone(142, 0.7, 'square', 0.12, { slide: 0.5 }); this.noise(0.65, 0.5, 700, 150, 1.3, 'bandpass'); this.tone(48, 0.6, 'sine', 0.6, { slide: 0.6 }); break;
      case 'resist': this.tone(110, 0.4, 'sawtooth', 0.14, { slide: 1.3 }); this.noise(0.25, 0.3, 1800, 500, 2, 'bandpass'); this.tone(70, 0.4, 'sine', 0.35, { slide: 0.7 }); break;
      case 'frenzyCharge': this.noise(0.4, 0.35, 150, 2500, 1, 'bandpass'); this.tone(65, 0.4, 'sawtooth', 0.18, { slide: 3, attack: 0.3 }); break;
      case 'frenzy': this.tone(70, 0.8, 'sawtooth', 0.35, { slide: 0.5 }); this.noise(0.7, 0.6, 2500, 100, 0.7, 'lowpass'); [220, 330, 440].forEach((f, i) => this.tone(f, 0.5, 'square', 0.08, { delay: i * 0.05, slide: 0.7 })); break;
      case 'poisonApply': this.tone(240, 0.18, 'sine', 0.14, { slide: 0.5 }); this.noise(0.12, 0.14, 1200, 400, 2, 'bandpass'); break;
      case 'cleanse': [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.09, { delay: i * 0.05 })); break;
      case 'daggerThrow': this.noise(0.14, 0.3, 1500, 4500, 1, 'bandpass'); this.tone(600, 0.12, 'triangle', 0.1, { slide: 1.5 }); break;
      case 'trapPlace': this.tone(200, 0.08, 'square', 0.14, { slide: 0.5 }); this.tone(140, 0.12, 'square', 0.1, { delay: 0.06, slide: 0.6 }); this.noise(0.1, 0.15, 3000, 1000, 2, 'bandpass', 0.05); break;
      case 'trapSnap': this.tone(1400, 0.08, 'square', 0.2, { slide: 0.3 }); this.noise(0.18, 0.55, 5000, 600, 1, 'highpass'); this.tone(110, 0.25, 'sine', 0.4, { slide: 0.5 }); this.tone(700, 0.2, 'triangle', 0.1, { slide: 0.4, delay: 0.03 }); break;
      case 'ambushCharge': this.tone(200, 0.55, 'sine', 0.1, { slide: 3.5, attack: 0.4 }); this.noise(0.55, 0.18, 300, 2800, 1.5, 'bandpass'); break;
      case 'ambushHit': this.noise(0.25, 0.7, 3500, 300, 1, 'lowpass'); this.tone(100, 0.3, 'sine', 0.7, { slide: 0.3 }); this.tone(1700, 0.1, 'square', 0.14); this.tone(2200, 0.12, 'square', 0.08, { delay: 0.04 }); break;
      case 'ambushMiss': this.tone(300, 0.2, 'sine', 0.16, { slide: 0.4 }); this.noise(0.18, 0.2, 2000, 300, 1, 'bandpass'); break;
      case 'trapSet': this.tone(300, 0.2, 'triangle', 0.06, { slide: 1.5, attack: 0.1 }); break;
      default: break;
    }
  }

  // ---------------------------------------------------------------- música (generada, en bucle)
  /** Temas originales por escenario (todo sintetizado): tempo, progresión de acordes (raíces MIDI), timbre de la melodía y percusión. */
  private static readonly THEMES: Record<string, { bpm: number; roots: number[]; lead: OscillatorType; drums: number; leadVol: number }> = {
    coliseum: { bpm: 104, roots: [57, 53, 48, 55], lead: 'square', drums: 1, leadVol: 0.035 },       // Am F C G: épico y marcial
    ruins: { bpm: 94, roots: [50, 46, 41, 48], lead: 'triangle', drums: 0.8, leadVol: 0.07 },         // Dm Bb F C: sombrío y solemne
    sanctuary: { bpm: 82, roots: [52, 48, 43, 50], lead: 'sine', drums: 0.35, leadVol: 0.09 },        // Em C G D: etéreo, percusión suave
  };
  private theme = AudioEngine.THEMES.coliseum;
  private get bpm(): number { return this.theme.bpm; }
  private get roots(): number[] { return this.theme.roots; }
  private readonly midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

  startMusic(theme = 'coliseum'): void {
    if (!this.ctx || this.musicOn) return;
    this.theme = AudioEngine.THEMES[theme] ?? AudioEngine.THEMES.coliseum;
    this.musicOn = true; this.step = 0; this.nextTime = this.t() + 0.1;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 120);
  }
  stopMusic(): void {
    this.musicOn = false;
    if (this.musicTimer !== null) { clearInterval(this.musicTimer); this.musicTimer = null; }
  }
  private scheduleMusic(): void {
    if (!this.ctx || !this.musicOn || this.ctx.state !== 'running') { if (this.ctx) this.nextTime = Math.max(this.nextTime, this.t()); return; }
    const spb = 60 / this.bpm / 2; // corcheas
    while (this.nextTime < this.t() + 0.4) {
      this.musicStep(this.step, this.nextTime);
      this.nextTime += spb; this.step++;
    }
  }
  private mtone(freq: number, t0: number, dur: number, type: OscillatorType, vol: number, attack = 0.02): void {
    const c = this.ctx!; const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.musicBus); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  private mnoise(t0: number, dur: number, vol: number, f0: number, type: BiquadFilterType): void {
    const c = this.ctx!; const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = f0;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(this.musicBus); s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
  }
  private musicStep(i: number, t0: number): void {
    const bar = Math.floor(i / 8) % 8;
    const root = this.roots[Math.floor(bar / 2) % 4];
    const inBar = i % 8;
    const spb = 60 / this.bpm;
    // tambores: timbal grave en 1 y 3 + redoble
    const dk = this.theme.drums;
    if (inBar === 0 || inBar === 4) { this.mtone(this.midi(root - 24), t0, 0.5, 'sine', 0.9 * dk, 0.004); this.mnoise(t0, 0.18, 0.22 * dk, 220, 'lowpass'); }
    if (inBar === 2 || inBar === 6) this.mnoise(t0, 0.08, 0.09 * dk, 1800, 'highpass');
    if (inBar === 7 && bar % 2 === 1) { this.mnoise(t0, 0.07, 0.12 * dk, 1500, 'highpass'); this.mnoise(t0 + spb / 4, 0.07, 0.12 * dk, 1500, 'highpass'); }
    // acorde sostenido de cuerdas (cada 4 tiempos)
    if (inBar === 0) {
      for (const iv of [0, 7, 12, 15]) {
        this.mtone(this.midi(root - 12 + iv), t0, spb * 4.2, 'sawtooth', 0.045, 0.35);
        this.mtone(this.midi(root - 12 + iv) * 1.006, t0, spb * 4.2, 'sawtooth', 0.03, 0.45);
      }
      this.mtone(this.midi(root - 36), t0, spb * 4, 'triangle', 0.35, 0.05);
    }
    // melodía heroica (frases cortas con la escala menor natural)
    const phr = [
      [0, -1, 3, -1, 7, -1, 5, 3], [0, -1, 3, 5, 7, -1, 10, 7],
      [12, -1, 10, -1, 7, -1, 5, -1], [7, 5, 3, -1, 2, -1, 0, -1],
    ][bar % 4];
    const n = phr[inBar];
    if (n >= 0 && bar >= 2) this.mtone(this.midi(root + 12 + n), t0, spb * 0.9, this.theme.lead, this.theme.leadVol, 0.015);
  }
}

export const audio = new AudioEngine();
