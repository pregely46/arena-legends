import { settings } from './settings';
import { LAYERS, SURFACE_STEP, dataUriBytes, groupSamples, pickVariant } from './audioPlan';
import { PilotSound } from './pilotSounds';

declare const __AUDIO_PACKS__: { music: Record<string, string>; sfx: Record<string, string> } | undefined;
/** Pista candidata del piloto (sólo existe en la compilación `--pilot`; en las demás es null y no viaja nada). */
declare const __PILOT_PACK__: { track: string; mime: string } | null;
export type MusicTrack = 'menu' | 'combat';
interface TrackState { el: HTMLAudioElement; gain: GainNode; url: string }

/**
 * Audio (Web Audio API). Base procedural (v0.3–v0.5) + capa de muestras reales (v0.5.2, ver `audioPlan.ts` y `docs/AUDIO.md`):
 *  - Efectos: muestras WAV cortas (Kenney CC0 + impacto de armadura) superpuestas a los sonidos sintetizados, con variantes, tono y volumen aleatorios.
 *    Se decodifican en segundo plano tras el primer gesto; hasta entonces (o si fallan) suena la síntesis completa.
 *  - Música: dos pistas MP3 en elementos <audio> (streaming, sin decodificar toda la pista en memoria: importante en iPhone) enrutadas por Web Audio
 *    para tener volumen independiente (iOS ignora `HTMLMediaElement.volume`). Se crea cada pista sólo cuando se pide por primera vez.
 *  - Música, efectos y general tienen volumen independiente. Si no hay pistas, la música de combate es la sintetizada.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  /** Compresor de salida; se expone para medir el nivel final con ?debug=1. */
  get outNode(): AudioNode { return this.comp; }
  private comp!: DynamicsCompressorNode;
  private master!: GainNode; private sfxBus!: GainNode; private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private musicTimer: number | null = null;
  // --- v0.5.2: muestras, pistas, ducking
  private curBus!: GainNode;
  private trackIn!: GainNode; private duckGain!: GainNode;
  private samples = new Map<string, AudioBuffer>();
  private groups = new Map<string, string[]>();
  private lastPick = new Map<string, string>();
  private surface = 'coliseum';
  private lastDuck = -1;
  private tracks: Partial<Record<MusicTrack, TrackState>> = {};
  private trackFailed: Partial<Record<MusicTrack, boolean>> = {};
  private want: MusicTrack | null = null;
  private wantTheme = 'coliseum';
  private pauseTimers: Partial<Record<MusicTrack, number>> = {};
  private samplesStarted = false;
  private ambBus!: GainNode;
  private ambNoise: AudioBuffer | null = null;
  private ambCrackle: AudioBuffer | null = null;
  private amb: { id: string; srcs: AudioScheduledSourceNode[]; out: GainNode } | null = null;
  /** Contadores para pruebas/diagnóstico (se exponen con ?debug=1). */
  readonly stats = { samplePlays: 0, sampleKeys: 0, tracksCreated: [] as string[], ducks: 0, ambStarts: 0, ambLive: 0 };
  // --- piloto (sólo con la compilación --pilot y el modo «Piloto» elegido)
  private pilotOn = false; private pilotBuf: AudioBuffer | null = null; private pilotDecoding = false; private pilotReqAt = 0;
  private pilotTr: { src: AudioBufferSourceNode; gain: GainNode; stopTimer: number } | null = null;
  private pilotSnd: PilotSound | null = null;
  readonly pilotStats = { starts: 0, live: 0, maxLive: 0, decodeMs: -1, startMs: -1, frames: 0, rate: 0, loopEnd: 0, failed: false };
  private step = 0;
  private nextTime = 0;
  musicOn = false;
  private lastPlay: Record<string, number> = {};

  /** Debe llamarse tras un gesto del usuario (los navegadores bloquean el audio antes). */
  unlock(): void {
    const needs = !this.ctx || this.ctx.state !== 'running' || (this.want !== null && !!this.tracks[this.want]?.el.paused);
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.9;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 6;
      this.master.connect(comp); comp.connect(this.ctx.destination); this.comp = comp;
      this.sfxBus = this.ctx.createGain(); this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain(); this.musicBus.connect(this.master);
      this.ambBus = this.ctx.createGain(); this.ambBus.connect(this.master);   // ambiente de la arena (v0.10.1): sigue el volumen de efectos
      this.curBus = this.sfxBus;
      // pistas: compuerta de ducking -> ecualizador suave (libera 2–4 kHz para los efectos) -> bus de música
      this.duckGain = this.ctx.createGain();
      const eq = this.ctx.createBiquadFilter(); eq.type = 'peaking'; eq.frequency.value = 3000; eq.Q.value = 0.7; eq.gain.value = -2.5;
      this.trackIn = this.ctx.createGain(); this.trackIn.connect(this.duckGain); this.duckGain.connect(eq); eq.connect(this.musicBus);
      this.ctx.onstatechange = () => { if (this.ctx && this.ctx.state === 'running') this.applyMusic(); };
      const len = this.ctx.sampleRate * 1.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
    }
    // en iOS el estado puede ser 'interrupted' (llamada, bloqueo): también hay que reanudar
    if (this.ctx.state !== 'running') void this.ctx.resume();
    this.loadSamples();
    if (AudioEngine.PILOT_AVAILABLE) this.decodePilot();   // piloto: la pista se decodifica con el primer toque (en el selector), no al entrar al combate
    if (needs) { this.applyMusic(); this.primeCombat(); }
  }

  /**
   * iOS sólo deja iniciar un <audio> dentro de un gesto del usuario. La pista de combate se crea y se "activa" (play+pausa, sin sonido) con el primer toque,
   * para que luego pueda arrancar sin gesto directo cuando empiece una partida. No se decodifica nada más hasta que suene.
   */
  private primed = false;
  private primeCombat(): void {
    if (this.primed || !this.hasTrack('combat')) return;
    this.primed = true;
    const tr = this.makeTrack('combat'); if (!tr) return;
    const pr = tr.el.play();
    if (pr) pr.then(() => { if (this.want !== 'combat' || this.pilotOn) tr.el.pause(); }).catch(() => { this.primed = false; });
  }
  applyVolumes(): void {
    if (!this.ctx) return;
    this.master.gain.value = settings.master;
    this.sfxBus.gain.value = settings.sfx;
    this.musicBus.gain.value = settings.music * 0.5;
    this.ambBus.gain.value = settings.sfx;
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
    o.connect(g); g.connect(opt.bus ?? this.curBus);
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
    s.connect(f); f.connect(g); g.connect(bus ?? this.curBus);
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
    const mix = this.playLayer(name, v);
    if (mix <= 0) return;
    if (mix < 1) { const g = this.ctx.createGain(); g.gain.value = mix; g.connect(this.sfxBus); this.curBus = g; }
    try { this.synth(name, power, v); } finally { this.curBus = this.sfxBus; }
  }

  /** Sonidos sintetizados (base de v0.3–v0.5). */
  private synth(name: string, power: number, v: number): void {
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
      case 'arcane': this.noise(0.28, 0.22, 500, 2200, 1.2, 'bandpass'); this.tone(150, 0.22, 'sine', 0.22, { slide: 0.6, attack: 0.04 }); break;
      case 'fireCharge': this.noise(0.65, 0.26, 260, 1300, 1.2, 'bandpass'); this.noise(0.65, 0.12, 90, 260, 0.8, 'lowpass'); break;
      case 'fireLaunch': this.noise(0.34, 0.5, 1300, 380, 0.8, 'bandpass'); this.tone(95, 0.22, 'sine', 0.35, { slide: 0.6 }); break;
      case 'explosion': this.noise(0.7, 0.9, 1800, 60, 0.6, 'lowpass'); this.tone(60, 0.6, 'sine', 0.9, { slide: 0.4 }); this.tone(120, 0.4, 'sawtooth', 0.2, { slide: 0.3 }); break;
      case 'shock': this.noise(0.55, 0.7, 1400, 50, 0.5, 'lowpass'); this.tone(55, 0.7, 'sine', 0.95, { slide: 0.5 }); this.tone(220, 0.5, 'square', 0.12, { slide: 0.3 }); break;
      case 'charge': this.noise(0.3, 0.5, 400, 2200, 0.9, 'bandpass'); this.tone(100, 0.3, 'sawtooth', 0.15, { slide: 2 }); break;
      case 'roll': this.noise(0.14, 0.22, 700, 2200, 0.7, 'bandpass'); break;
      case 'blink': this.noise(0.22, 0.3, 700, 3200, 1, 'bandpass'); this.tone(120, 0.18, 'sine', 0.2, { slide: 0.6 }); break;
      case 'nova': this.noise(0.5, 0.45, 4200, 1200, 0.8, 'bandpass'); this.noise(0.25, 0.3, 6000, 2500, 1, 'highpass', 0.02); this.tone(85, 0.35, 'sine', 0.4, { slide: 0.5 }); break;
      case 'shield': this.noise(0.3, 0.3, 900, 2200, 1.4, 'bandpass'); this.tone(140, 0.3, 'sine', 0.3, { slide: 0.8, attack: 0.03 }); break;
      case 'shieldBreak': this.noise(0.35, 0.5, 6000, 500, 1, 'highpass'); this.tone(110, 0.2, 'sine', 0.3, { slide: 0.5 }); break;
      case 'guard': this.tone(180, 0.35, 'square', 0.14, { slide: 1.4 }); this.noise(0.25, 0.35, 3500, 1500, 3, 'bandpass'); this.tone(1200, 0.4, 'triangle', 0.1); break;
      case 'stun': this.noise(0.12, 0.4, 2500, 900, 1.5, 'bandpass'); this.tone(130, 0.18, 'sine', 0.35, { slide: 0.5 }); break;
      case 'furyCharge': this.noise(0.75, 0.4, 150, 2000, 1.2, 'bandpass'); this.tone(70, 0.75, 'sawtooth', 0.2, { slide: 3.5, attack: 0.5 }); break;
      case 'stormMark': this.tone(220, 1.2, 'sawtooth', 0.1, { slide: 3, attack: 0.9 }); this.noise(1.2, 0.3, 200, 3500, 1, 'bandpass'); break;
      case 'interrupt': this.noise(0.14, 0.45, 3000, 400, 1, 'lowpass'); this.tone(120, 0.14, 'sine', 0.3, { slide: 0.4 }); break;
      case 'deny': this.noise(0.05, 0.12, 900, 400, 1, 'lowpass'); break;
      case 'ready': this.noise(0.04, 0.1, 2500, 1500, 1, 'bandpass'); break;
      case 'buy': this.noise(0.06, 0.25, 4000, 1500, 1.5, 'bandpass'); this.tone(100, 0.12, 'sine', 0.2, { slide: 0.6 }); break;
      case 'tickLast': case 'tick': this.tone(80, 0.3, 'sine', 0.8, { slide: 0.55 }); this.noise(0.18, 0.4, 700, 150, 0.8, 'lowpass'); break;
      case 'go': this.tone(70, 0.5, 'sine', 0.85, { slide: 0.6 }); this.noise(0.45, 0.45, 1800, 200, 0.7, 'lowpass'); this.tone(210, 0.6, 'triangle', 0.06, { slide: 0.98 }); break;
      case 'click': this.noise(0.04, 0.2, 1800, 700, 1, 'bandpass'); break;
      case 'hover': this.noise(0.02, 0.05, 1500, 900, 1, 'bandpass'); break;
      case 'win': this.tone(70, 0.7, 'sine', 0.8, { slide: 0.6 }); this.noise(0.6, 0.35, 1500, 200, 0.7, 'lowpass'); break;
      case 'lose': this.tone(55, 0.9, 'sine', 0.7, { slide: 0.6 }); this.noise(0.7, 0.25, 600, 120, 0.7, 'lowpass'); break;
      case 'draw': this.tone(65, 0.6, 'sine', 0.6, { slide: 0.7 }); break;
      case 'rankup': this.tone(90, 0.9, 'sine', 0.7, { slide: 0.7 }); this.noise(0.8, 0.25, 3000, 800, 1, 'bandpass'); break;
      case 'levelup': this.tone(100, 0.5, 'sine', 0.5, { slide: 0.7 }); this.noise(0.4, 0.2, 3000, 1000, 1, 'bandpass'); break;
      case 'unlock': this.tone(110, 0.35, 'sine', 0.4, { slide: 0.7 }); this.noise(0.25, 0.15, 3500, 1200, 1, 'bandpass'); break;
      case 'rankdown': this.tone(60, 0.6, 'sine', 0.55, { slide: 0.6 }); break;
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

  // ---------------------------------------------------------------- muestras reales (v0.5.2)
  /** Superficie de pisada según la arena (grupos `stepR/stepC/stepS`). */
  setSurface(arena: string): void { this.surface = arena; }

  /** Decodifica en segundo plano las muestras incluidas en el HTML (una sola vez, tras el primer gesto). */
  private loadSamples(): void {
    if (this.samplesStarted || !this.ctx) return;
    const pack = typeof __AUDIO_PACKS__ !== 'undefined' ? __AUDIO_PACKS__ : undefined;
    if (!pack) return;
    this.samplesStarted = true;
    const ctx = this.ctx;
    // decodeAudioData con promesas no existe en Safari < 14.1: se usa la forma con callbacks
    const decode = (buf: ArrayBuffer): Promise<AudioBuffer> => new Promise((res, rej) => { try { const r = ctx.decodeAudioData(buf, res, rej); if (r && typeof r.then === 'function') r.then(res, rej); } catch (e) { rej(e); } });
    // en tandas pequeñas: evita decodificar ~70 muestras a la vez (pico de memoria/CPU en móviles)
    const queue = Object.entries(pack.sfx);
    const worker = async (): Promise<void> => {
      for (let it = queue.shift(); it; it = queue.shift()) {
        try { this.samples.set(it[0], await decode(dataUriBytes(it[1]).buffer as ArrayBuffer)); } catch { /* una muestra rota no impide el resto */ }
      }
    };
    void Promise.all([worker(), worker(), worker()]).then(() => { this.groups = groupSamples([...this.samples.keys()]); this.stats.sampleKeys = this.samples.size; });
  }

  private sample(key: string, gain: number, rate?: [number, number], dest?: AudioNode): void {
    const buf = this.samples.get(key); if (!buf) return;
    const c = this.ctx!; const src = c.createBufferSource(); src.buffer = buf;
    src.playbackRate.value = rate ? rate[0] + Math.random() * (rate[1] - rate[0]) : 1 + (Math.random() - 0.5) * 0.08;
    const g = c.createGain(); g.gain.value = gain * (0.9 + Math.random() * 0.2);
    src.connect(g); g.connect(dest ?? this.sfxBus); src.start();
    this.stats.samplePlays++;
  }

  /** Reproduce las muestras de un sonido y devuelve cuánta síntesis conservar (1 = sólo síntesis, si no hay muestras). */
  private playLayer(name: string, v: number): number {
    const L = LAYERS[name];
    if (!L || !this.groups.size) return 1;
    let played = false;
    for (const ref of L.g) {
      let prefix = Array.isArray(ref) ? ref[Math.floor(Math.random() * ref.length)] : ref;
      if (prefix === '@step') prefix = SURFACE_STEP[this.surface] ?? 'stepR';
      const keys = this.groups.get(prefix); if (!keys) continue;
      const key = pickVariant(keys, this.lastPick.get(prefix), Math.random());
      if (!key) continue;
      this.lastPick.set(prefix, key);
      this.sample(key, L.gain * v, L.rate); played = true;
    }
    if (!played) return 1;
    if (L.duck) this.duck(L.duck);
    return L.synth;
  }

  /** Baja la música un instante (ataque rápido, regreso lento) para que los golpes fuertes no queden tapados. */
  private duck(depth: number): void {
    const c = this.ctx!; const now = c.currentTime;
    if (now - this.lastDuck < 0.12) return;
    this.lastDuck = now; this.stats.ducks++;
    const g = this.duckGain.gain;
    g.cancelScheduledValues(now); g.setTargetAtTime(1 - depth, now, 0.02); g.setTargetAtTime(1, now + 0.2, 0.25);
  }

  // ---------------------------------------------------------------- piloto de música y sonido de combate
  /** ¿Esta compilación incluye el piloto? */
  static readonly PILOT_AVAILABLE = typeof __PILOT_PACK__ !== 'undefined' && !!__PILOT_PACK__;
  get pilotMode(): boolean { return this.pilotOn; }
  /** Activa/desactiva el modo «Piloto» (música candidata + sonidos nuevos). Sólo cambia la presentación; «Original» deja todo como estaba. */
  setPilot(on: boolean): void {
    this.pilotOn = on && AudioEngine.PILOT_AVAILABLE;
    if (this.pilotOn) this.decodePilot(); else { this.pilotSnd?.stopAll(); }
    this.applyMusic();
  }
  /** Decodifica la pista una sola vez (FLAC → AudioBuffer). Al terminar vuelve a aplicar la música si el combate ya la pidió. */
  decodePilot(): void {
    if (this.pilotBuf || this.pilotDecoding || !this.ctx || typeof __PILOT_PACK__ === 'undefined' || !__PILOT_PACK__) return;
    this.pilotDecoding = true; const ctx = this.ctx, t0 = performance.now();
    const bytes = dataUriBytes(__PILOT_PACK__.track).buffer as ArrayBuffer;
    const ok = (b: AudioBuffer): void => {
      this.pilotBuf = b; this.pilotDecoding = false; this.pilotStats.decodeMs = Math.round(performance.now() - t0);
      this.pilotStats.frames = b.length; this.pilotStats.rate = b.sampleRate; this.applyMusic();
    };
    const bad = (): void => { this.pilotDecoding = false; this.pilotStats.failed = true; };
    try { const r = ctx.decodeAudioData(bytes, ok, bad); if (r && typeof r.then === 'function') r.then(ok, bad); } catch { bad(); }
  }
  private startPilotTrack(): void {
    const c = this.ctx; if (!c) return;
    const lvl = 1.0, now = c.currentTime;
    if (this.pilotTr) {   // ya hay una instancia (p. ej. revancha mientras se apagaba): se reutiliza, nunca se crea una segunda
      window.clearTimeout(this.pilotTr.stopTimer);
      this.pilotTr.gain.gain.cancelScheduledValues(now); this.pilotTr.gain.gain.setTargetAtTime(lvl, now, 0.3); return;
    }
    if (!this.pilotBuf) { this.decodePilot(); return; }
    const src = c.createBufferSource(); src.buffer = this.pilotBuf; src.loop = true; src.loopStart = 0; src.loopEnd = this.pilotBuf.duration;
    const gain = c.createGain(); gain.gain.value = 0; src.connect(gain); gain.connect(this.trackIn);
    src.start(); gain.gain.setTargetAtTime(lvl, now, 0.4);
    this.pilotTr = { src, gain, stopTimer: 0 };
    const S = this.pilotStats; S.starts++; S.live++; S.maxLive = Math.max(S.maxLive, S.live); S.loopEnd = src.loopEnd;
    S.startMs = this.pilotReqAt ? Math.round(performance.now() - this.pilotReqAt) : -1;
  }
  private stopPilotTrack(): void {
    const tr = this.pilotTr, c = this.ctx; if (!tr || !c) return;
    window.clearTimeout(tr.stopTimer);
    tr.gain.gain.cancelScheduledValues(c.currentTime); tr.gain.gain.setTargetAtTime(0, c.currentTime, 0.15);
    tr.stopTimer = window.setTimeout(() => {
      if (this.pilotTr !== tr) return; this.pilotTr = null;
      try { tr.src.stop(); } catch { /* ya parada */ } tr.src.disconnect(); tr.gain.disconnect(); this.pilotStats.live--;
    }, 700);
  }
  /** Sonidos del piloto (null si el modo Piloto no está activo o el audio aún no se desbloqueó). */
  pilot(): PilotSound | null {
    if (!this.pilotOn || !this.ctx || this.ctx.state !== 'running') return null;
    if (!this.pilotSnd) this.pilotSnd = new PilotSound({ ctx: this.ctx, out: this.sfxBus, noise: this.noiseBuf, group: (p, g, r, d) => this.playGroup(p, g, r, d) });
    return this.pilotSnd;
  }
  /** Reproduce una muestra del grupo (plateM, woodL…) con variante, tono y volumen aleatorios. */
  playGroup(prefix: string, gain: number, rate?: [number, number], dest?: AudioNode): void {
    const keys = this.groups.get(prefix); if (!keys || !this.ctx) return;
    const key = pickVariant(keys, this.lastPick.get(prefix), Math.random()); if (!key) return;
    this.lastPick.set(prefix, key); this.sample(key, gain, rate, dest);
  }
  /** Baja la música un instante (los golpes del piloto usan el mismo ducking que el resto). */
  duckMusic(depth: number): void { if (this.ctx) this.duck(depth); }

  // ---------------------------------------------------------------- ambiente de la arena (v0.10.1)
  /**
   * Cama sonora baja y continua por arena, SINTETIZADA con ruido filtrado y modulación lenta (sin tonos puros ni melodías):
   * Coliseo = público lejano + brasas, Ruinas = viento y hojas, Santuario = aire frío. Vive mientras se pide la música de combate
   * de esa arena y se corta con el resto de salidas (`music(null)`), con la pestaña oculta o con los efectos en 0. Sólo hay una cama a la vez.
   */
  ambiencePlaying(): string | null { return this.amb?.id ?? null; }
  private applyAmbience(): void {
    const id = this.want === 'combat' && !document.hidden ? this.wantTheme : null;
    if (!id || !this.ctx) { this.stopAmb(); return; }
    if (this.amb?.id === id) return;
    this.startAmb(id);
  }
  private makeAmbBuffers(): void {
    const c = this.ctx!; const sr = c.sampleRate;
    if (!this.ambNoise) {
      this.ambNoise = c.createBuffer(1, sr * 8, sr); const d = this.ambNoise.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;                                            // ruido rosado (Paul Kellet, 3 polos): menos «siseo» que el blanco
      for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    }
    if (!this.ambCrackle) {
      this.ambCrackle = c.createBuffer(1, sr * 6, sr); const d = this.ambCrackle.getChannelData(0);
      for (let n = 0; n < 34; n++) {                                         // ≈6 chasquidos por segundo, cada uno una ráfaga corta con caída exponencial
        const at = Math.floor(Math.random() * (d.length - sr * 0.05)); const len = Math.floor(sr * (0.002 + Math.random() * 0.006)); const a = 0.3 + Math.random() * 0.7;
        for (let i = 0; i < len; i++) d[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / (len * 0.35));
      }
    }
  }
  private startAmb(id: string): void {
    const c = this.ctx!; this.stopAmb(); this.makeAmbBuffers();
    const srcs: AudioScheduledSourceNode[] = []; const out = c.createGain(); out.gain.value = 0; out.connect(this.ambBus);
    const loop = (buf: AudioBuffer): AudioBufferSourceNode => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; srcs.push(s); s.start(0, Math.random() * (buf.duration - 0.5)); return s; };
    const filt = (type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    const lfo = (rate: number, depth: number, target: AudioParam): void => { const o = c.createOscillator(); o.frequency.value = rate; const g = c.createGain(); g.gain.value = depth; o.connect(g); g.connect(target); o.start(); srcs.push(o); };
    /** una capa de ruido: fuente -> filtros -> ganancia (con modulación lenta opcional del nivel y de la frecuencia del primer filtro) */
    const layer = (buf: AudioBuffer, fs: BiquadFilterNode[], level: number, mod?: { rate: number; depth: number }, sweep?: { rate: number; hz: number }): void => {
      const g = c.createGain(); g.gain.value = level; let n: AudioNode = loop(buf);
      for (const f of fs) { n.connect(f); n = f; }
      n.connect(g); g.connect(out);
      if (mod) lfo(mod.rate, mod.depth, g.gain);
      if (sweep) lfo(sweep.rate, sweep.hz, fs[0].frequency);
    };
    const N = this.ambNoise!, K = this.ambCrackle!;
    if (id === 'ruins') {
      layer(N, [filt('bandpass', 520, 1.1)], 0.075, { rate: 0.11, depth: 0.03 }, { rate: 0.07, hz: 240 });          // viento
      layer(N, [filt('highpass', 3200, 0.6), filt('lowpass', 7000, 0.6)], 0.016, { rate: 0.23, depth: 0.011 });       // hojas
      layer(N, [filt('lowpass', 160, 0.7)], 0.05, { rate: 0.05, depth: 0.02 });                                       // aire abierto
    } else if (id === 'sanctuary') {
      layer(N, [filt('lowpass', 520, 0.5)], 0.085, { rate: 0.06, depth: 0.03 });                                      // aire frío
      layer(N, [filt('bandpass', 2900, 2.2)], 0.012, { rate: 0.09, depth: 0.011 });                                   // soplo fino, casi siempre muy bajo
      layer(N, [filt('lowpass', 110, 0.7)], 0.05);                                                                    // grave de cámara amplia
    } else {
      layer(N, [filt('bandpass', 640, 0.6)], 0.075, { rate: 0.13, depth: 0.025 });                                    // público lejano
      layer(N, [filt('bandpass', 1500, 0.8)], 0.03, { rate: 0.21, depth: 0.014 });                                    // murmullo
      layer(N, [filt('lowpass', 140, 0.7)], 0.05);                                                                    // resonancia del recinto
      layer(K, [filt('highpass', 1800, 0.7)], 0.03);                                                                  // brasas
    }
    out.gain.setTargetAtTime(1, c.currentTime, 0.8);
    this.amb = { id, srcs, out }; this.stats.ambStarts++; this.stats.ambLive++;
  }
  private stopAmb(): void {
    const a = this.amb; if (!a) return; this.amb = null;
    const c = this.ctx; if (c) { a.out.gain.cancelScheduledValues(c.currentTime); a.out.gain.setTargetAtTime(0, c.currentTime, 0.2); }
    window.setTimeout(() => { for (const s of a.srcs) { try { s.stop(); } catch { /* ya detenida */ } s.disconnect(); } a.out.disconnect(); this.stats.ambLive--; }, 1400);
  }

  // ---------------------------------------------------------------- pistas de música (v0.5.2)
  /**
   * Pide la música de una escena: 'menu' (menú, selección, ajustes, estadísticas, resultados), 'combat' (partida) o null (silencio).
   * Cruza suavemente entre pistas (≈1,5 s). Antes del primer gesto sólo se recuerda la petición y se aplica en `unlock()`.
   */
  music(track: MusicTrack | null, fallbackTheme = 'coliseum'): void {
    this.want = track; this.wantTheme = fallbackTheme;
    if (track === 'combat') this.pilotReqAt = performance.now();
    this.applyMusic();
  }

  private hasTrack(t: MusicTrack): boolean {
    const pack = typeof __AUDIO_PACKS__ !== 'undefined' ? __AUDIO_PACKS__ : undefined;
    return !!pack?.music[t] && !this.trackFailed[t];
  }

  private makeTrack(t: MusicTrack): TrackState | null {
    if (this.tracks[t]) return this.tracks[t]!;
    const pack = typeof __AUDIO_PACKS__ !== 'undefined' ? __AUDIO_PACKS__ : undefined;
    if (!this.ctx || !pack?.music[t]) return null;
    try {
      const el = new Audio();
      // navegadores sin decodificador MP3 (p. ej. WebKit de Linux sin GStreamer): se evita cargar la pista (allí cuelga el proceso) y se usa el respaldo
      if (!el.canPlayType('audio/mpeg')) { this.trackFailed[t] = true; return null; }
      const url = URL.createObjectURL(new Blob([dataUriBytes(pack.music[t]).buffer as ArrayBuffer], { type: 'audio/mpeg' }));
      el.loop = true; el.preload = 'auto'; el.src = url;
      el.addEventListener('error', () => { this.trackFailed[t] = true; this.applyMusic(); });
      const gain = this.ctx.createGain(); gain.gain.value = 0;
      this.ctx.createMediaElementSource(el).connect(gain); gain.connect(this.trackIn);
      this.tracks[t] = { el, gain, url };
      this.stats.tracksCreated.push(t);
      return this.tracks[t]!;
    } catch (e) { console.warn('pista no disponible', t, e); this.trackFailed[t] = true; return null; }
  }

  private applyMusic(): void {
    if (!this.ctx) return;
    const want = this.want; const pilotWant = this.pilotOn && want === 'combat'; const real = want !== null && !pilotWant && this.hasTrack(want);
    for (const t of ['menu', 'combat'] as MusicTrack[]) {
      if (t === want && real) this.fadeIn(t); else this.fadeOut(t);
    }
    if (pilotWant) { this.stopMusic(); this.tracks.combat?.el.pause(); this.startPilotTrack(); }   // piloto: la pista candidata sustituye a la de combate (una sola instancia)
    else {
      this.stopPilotTrack();
      // sin pista real: la música de combate sigue siendo la sintetizada de v0.5; el menú, silencio
      if (want === 'combat' && !real) this.startMusic(this.wantTheme); else this.stopMusic();
    }
    this.applyAmbience();
  }

  private fadeIn(t: MusicTrack): void {
    const tr = this.makeTrack(t); if (!tr || !this.ctx) return;
    window.clearTimeout(this.pauseTimers[t]);
    const level = t === 'combat' ? 0.85 : 1; // el combate queda un poco por debajo para dejar espacio a los efectos
    tr.gain.gain.cancelScheduledValues(this.ctx.currentTime); tr.gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.5);
    if (tr.el.paused && !document.hidden) {
      if (t === 'combat' && tr.el.currentTime > 1) tr.el.currentTime = 0; // cada partida empieza la pista desde el principio
      const pr = tr.el.play(); if (pr) pr.catch(() => { /* sin gesto aún o interrumpida: se reintenta en el próximo unlock() */ });
    }
  }

  private fadeOut(t: MusicTrack): void {
    const tr = this.tracks[t]; if (!tr || !this.ctx) return;
    tr.gain.gain.cancelScheduledValues(this.ctx.currentTime); tr.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    window.clearTimeout(this.pauseTimers[t]);
    this.pauseTimers[t] = window.setTimeout(() => { if (this.want !== t) tr.el.pause(); }, 2500);
  }

  /** Al volver a la pestaña/app (iOS suspende el audio en segundo plano) se reanuda lo que corresponda. */
  onVisibility(): void {
    if (!this.ctx) return;
    if (document.hidden) { for (const t of ['menu', 'combat'] as MusicTrack[]) this.tracks[t]?.el.pause(); this.stopPilotTrack(); this.applyAmbience(); return; }
    if (this.ctx.state !== 'running') void this.ctx.resume();
    this.applyMusic();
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
