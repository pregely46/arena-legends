/**
 * Sonidos del piloto (v0.10.1-piloto): armas, flechas y reacciones de voz del Guerrero y el Cazador.
 * 100 % sintetizados aquí (ruido filtrado, tonos, parciales metálicos, formantes) con apoyo de las muestras CC0 ya incluidas
 * (grupos `plateM`, `metalL`, `woodL`…). Ningún archivo externo, ningún costo. Sólo presentación: lo dispara `FightScene` desde eventos
 * que la simulación ya emite. Todo pasa por un bus propio con filtro grave y limitador suave para no distorsionar en un altavoz de celular.
 */
import { VoicePool, type PilotClass, type Variant } from './pilotCore';

export interface PilotKit {
  ctx: AudioContext; out: AudioNode; noise: AudioBuffer;
  /** Reproduce una muestra de un grupo (plateM, metalL…) por el bus de efectos. */
  group(prefix: string, gain: number, rate?: [number, number], dest?: AudioNode): void;
}
export interface SoundOpts { vol?: number; pan?: number }
type NoiseSpec = { f0: number; f1: number; q: number; type: BiquadFilterType; peak: number; atk: number };
type ToneSpec = { f0: number; f1: number; type: OscillatorType; peak: number; atk: number };

const MAX_LIVE = 14;          // voces sostenidas a la vez (los sonidos de arma tienen prioridad; el resto se descarta si hay saturación)
const MAX_WHISTLES = 3;       // silbidos de flecha simultáneos

export class PilotSound {
  readonly stats = { oneShots: 0, dropped: 0, whistleStarts: 0, whistleLive: 0, maxLive: 0, reactions: 0, byKind: {} as Record<string, number> };
  private bus: AudioNode | null = null;
  private live = 0;
  private readonly flights = new Map<number, { stop: () => void }>();
  private readonly pool = new VoicePool<{ stop: () => void }>(MAX_WHISTLES, h => h.stop());
  constructor(private readonly k: PilotKit) {}

  private get out(): AudioNode {
    if (this.bus) return this.bus;
    const c = this.k.ctx;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90; hp.Q.value = 0.6;           // el altavoz del celular no reproduce <100 Hz: sólo gasta margen
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.12;
    const g = c.createGain(); g.gain.value = 0.9;
    hp.connect(comp); comp.connect(g); g.connect(this.k.out);
    this.bus = hp; return hp;
  }

  // ---------------------------------------------------------------- bloques
  private slot(dur: number, pri: number, kind: string): boolean {
    if (this.live >= MAX_LIVE && pri < 2) { this.stats.dropped++; return false; }
    if (this.live >= MAX_LIVE + 6) { this.stats.dropped++; return false; }
    this.live++; this.stats.oneShots++; this.stats.maxLive = Math.max(this.stats.maxLive, this.live);
    this.stats.byKind[kind] = (this.stats.byKind[kind] ?? 0) + 1;
    window.setTimeout(() => { this.live = Math.max(0, this.live - 1); }, dur * 1000 + 80);
    return true;
  }
  /** Nodo de entrada de un sonido: volumen y panorama; cuelga del bus del piloto. */
  private dest(o: SoundOpts | undefined): GainNode {
    const c = this.k.ctx, g = c.createGain(); g.gain.value = o?.vol ?? 1;
    if (o?.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); p.connect(this.out); } else g.connect(this.out);
    return g;
  }
  private env(g: GainNode, t0: number, peak: number, atk: number, dur: number): void {
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(peak, t0 + atk); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }
  private noiseV(d: AudioNode, t0: number, dur: number, s: NoiseSpec): void {
    const c = this.k.ctx, src = c.createBufferSource(); src.buffer = this.k.noise;
    const f = c.createBiquadFilter(); f.type = s.type; f.Q.value = s.q;
    f.frequency.setValueAtTime(s.f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(20, s.f1), t0 + dur);
    const g = c.createGain(); this.env(g, t0, s.peak, s.atk, dur);
    src.connect(f); f.connect(g); g.connect(d); src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.03);
  }
  private toneV(d: AudioNode, t0: number, dur: number, s: ToneSpec): OscillatorNode {
    const c = this.k.ctx, o = c.createOscillator(); o.type = s.type;
    o.frequency.setValueAtTime(s.f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, s.f1), t0 + dur);
    const g = c.createGain(); this.env(g, t0, s.peak, s.atk, dur);
    o.connect(g); g.connect(d); o.start(t0); o.stop(t0 + dur + 0.03); return o;
  }
  /** Parciales inarmónicos con decaimiento exponencial: el «tañido» del acero. */
  private ring(d: AudioNode, t0: number, freqs: number[], decay: number, peak: number): void {
    const c = this.k.ctx;
    freqs.forEach((f, i) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.01);
      const g = c.createGain(); this.env(g, t0, peak / (1 + i * 0.7), 0.002, decay / (1 + i * 0.35));
      o.connect(g); g.connect(d); o.start(t0); o.stop(t0 + decay + 0.03);
    });
  }

  // ---------------------------------------------------------------- Guerrero
  /** El tajo en el aire (sonido del movimiento): aire + acero; si no acierta, algo más bajo. */
  warriorSwing(v: Variant, landed: boolean, o?: SoundOpts): void {
    const dur = v === 2 ? 0.4 : 0.26;
    if (!this.slot(dur, 1, 'wSwing' + v)) return;
    const c = this.k.ctx, t0 = c.currentTime + 0.005, d = this.dest({ ...o, vol: (o?.vol ?? 1) * (landed ? 1.7 : 1.3) });
    if (v === 0) { this.noiseV(d, t0, 0.22, { f0: 700, f1: 2800, q: 1.1, type: 'bandpass', peak: 0.32, atk: 0.05 }); this.ring(d, t0 + 0.02, [2870, 4310, 6130], 0.16, 0.05); }
    else if (v === 1) { this.noiseV(d, t0, 0.12, { f0: 1400, f1: 3600, q: 1.6, type: 'bandpass', peak: 0.3, atk: 0.02 }); this.ring(d, t0 + 0.01, [1900, 3300, 5200], 0.06, 0.09); }
    else { this.noiseV(d, t0, 0.32, { f0: 420, f1: 1900, q: 0.9, type: 'bandpass', peak: 0.38, atk: 0.09 }); this.ring(d, t0 + 0.05, [640, 1480, 2210], 0.38, 0.07); this.toneV(d, t0, 0.2, { f0: 120, f1: 70, type: 'sine', peak: 0.1, atk: 0.04 }); }
  }
  /** El impacto confirmado del arma: cuerpo (muestras CC0) + cola propia de cada variante. */
  warriorHit(v: Variant, o?: SoundOpts): void {
    if (!this.slot(0.6, 2, 'wHit' + v)) return;
    const c = this.k.ctx, t0 = c.currentTime + 0.002, d = this.dest(o);
    if (v === 0) { this.k.group('armor', 0.8, [0.96, 1.06], d); this.k.group('plateM', 0.5, [0.96, 1.06], d); this.ring(d, t0, [1650, 2480, 3900], 0.22, 0.08); }
    else if (v === 1) { this.k.group('metalL', 0.75, [1.0, 1.12], d); this.noiseV(d, t0, 0.03, { f0: 3400, f1: 3000, q: 0.8, type: 'highpass', peak: 0.25, atk: 0.001 }); }
    else { this.k.group('metalH', 0.9, [0.9, 1.0], d); this.k.group('plateH', 0.6, [0.9, 1.0], d); this.ring(d, t0, [520, 1190, 1800], 0.5, 0.1); this.toneV(d, t0, 0.18, { f0: 90, f1: 55, type: 'sine', peak: 0.22, atk: 0.003 }); }
  }
  /** Golpe contenido por una guardia: señal propia (tañido grave y largo), distinta de cualquier impacto de daño. */
  block(o?: SoundOpts): void {
    if (!this.slot(0.7, 2, 'block')) return;
    const c = this.k.ctx, t0 = c.currentTime + 0.002, d = this.dest(o);
    this.ring(d, t0, [430, 980, 1620, 2400], 0.55, 0.2); this.k.group('plateH', 0.5, [0.8, 0.9], d);
    this.noiseV(d, t0, 0.04, { f0: 2200, f1: 1800, q: 1.2, type: 'bandpass', peak: 0.15, atk: 0.001 });
  }

  // ---------------------------------------------------------------- Cazador
  /** La suelta de la cuerda. */
  archerRelease(v: Variant, o?: SoundOpts): void {
    if (!this.slot(0.4, 1, 'aRel' + v)) return;
    const c = this.k.ctx, t0 = c.currentTime + 0.003, d = this.dest(o);
    this.noiseV(d, t0, 0.025, { f0: 2800, f1: 2200, q: 0.9, type: 'highpass', peak: v === 1 ? 0.3 : 0.34, atk: 0.001 });          // el chasquido
    if (v === 0) {
      const o1 = this.toneV(d, t0, 0.3, { f0: 300, f1: 240, type: 'triangle', peak: 0.22, atk: 0.002 });
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 38; lg.gain.value = 7; lfo.connect(lg); lg.connect(o1.frequency); lfo.start(t0); lfo.stop(t0 + 0.33);
      this.toneV(d, t0, 0.09, { f0: 190, f1: 90, type: 'sine', peak: 0.26, atk: 0.002 });
    } else if (v === 1) {
      this.noiseV(d, t0 + 0.01, 0.2, { f0: 3600, f1: 2300, q: 14, type: 'bandpass', peak: 0.34, atk: 0.02 });
      this.toneV(d, t0, 0.12, { f0: 420, f1: 380, type: 'triangle', peak: 0.08, atk: 0.002 });
    } else {
      this.toneV(d, t0, 0.05, { f0: 520, f1: 300, type: 'triangle', peak: 0.3, atk: 0.001 });
      this.k.group('woodL', 0.5, [0.9, 1.1], d);
      this.toneV(d, t0, 0.32, { f0: 150, f1: 140, type: 'sine', peak: 0.2, atk: 0.003 });
    }
  }
  /** La flecha en el aire: silbido fino hasta que acierta, choca o expira. `id` = id del proyectil de la simulación. */
  whistleStart(id: number, o?: SoundOpts): void {
    if (this.flights.has(id)) return;
    const c = this.k.ctx, t0 = c.currentTime, d = this.dest({ ...o, vol: (o?.vol ?? 1) * 1.6 });
    const src = c.createBufferSource(); src.buffer = this.k.noise; src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 9; f.frequency.setValueAtTime(2900, t0); f.frequency.exponentialRampToValueAtTime(1900, t0 + 1.4);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.1, t0 + 0.05);
    src.connect(f); f.connect(g); g.connect(d); src.start(t0, Math.random() * 0.5);
    let done = false;
    const h = { stop: () => {
      if (done) return; done = true; this.flights.delete(id); this.pool.remove(h); this.stats.whistleLive--;
      const n = c.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, 0.015);
      window.setTimeout(() => { try { src.stop(); } catch { /* ya parado */ } src.disconnect(); d.disconnect(); }, 120);
    } };
    this.flights.set(id, h); this.stats.whistleStarts++; this.stats.whistleLive++;
    this.pool.add(h, t0);
    window.setTimeout(h.stop, 1700);                                                          // seguro: la flecha vive 1,3 s como máximo
  }
  whistleStop(id: number): void { this.flights.get(id)?.stop(); }
  /** Flecha que acierta: golpe seco con un «tic» de la punta. */
  arrowHit(o?: SoundOpts): void {
    if (!this.slot(0.3, 2, 'aHit')) return;
    const t0 = this.k.ctx.currentTime + 0.002, d = this.dest(o);
    this.k.group('punchM', 0.55, [1.2, 1.4], d); this.k.group('tap', 0.5, [1.1, 1.3], d);
    this.noiseV(d, t0, 0.03, { f0: 2600, f1: 2200, q: 1.1, type: 'bandpass', peak: 0.16, atk: 0.001 });
  }
  /** Flecha contra una columna o un muro: sonido de material (piedra), sin ninguna reacción de rival. */
  arrowStone(o?: SoundOpts): void {
    if (!this.slot(0.3, 1, 'aStone')) return;
    const t0 = this.k.ctx.currentTime + 0.002, d = this.dest(o);
    this.k.group('stepC', 0.7, [0.8, 0.95], d);
    this.noiseV(d, t0, 0.05, { f0: 1800, f1: 1300, q: 1.0, type: 'bandpass', peak: 0.2, atk: 0.001 });
    this.toneV(d, t0, 0.04, { f0: 700, f1: 400, type: 'triangle', peak: 0.1, atk: 0.001 });
  }

  // ---------------------------------------------------------------- reacciones de voz (sin palabras)
  /** Queja breve del luchador golpeado: fuente de diente de sierra + formantes (vocal) + aliento. Guerrero grave y áspero, Cazador más agudo y liviano. */
  reaction(cls: PilotClass, v: Variant, o?: SoundOpts): void {
    const P = cls === 'warrior'
      ? [{ f0: 128, f1: 88, dur: 0.26, F: [520, 920], br: 0.5 }, { f0: 110, f1: 78, dur: 0.32, F: [380, 760], br: 0.7 }, { f0: 140, f1: 100, dur: 0.2, F: [680, 1100], br: 0.4 }][v]
      : [{ f0: 215, f1: 170, dur: 0.2, F: [560, 1650], br: 0.5 }, { f0: 250, f1: 200, dur: 0.16, F: [440, 2000], br: 0.6 }, { f0: 190, f1: 150, dur: 0.26, F: [360, 1400], br: 0.9 }][v];
    if (!this.slot(P.dur + 0.1, 0, 'react')) return;
    this.stats.reactions++;
    const c = this.k.ctx, t0 = c.currentTime + 0.004, d = this.dest({ ...o, vol: (o?.vol ?? 1) * 2.0 });
    const mix = c.createGain(); this.env(mix, t0, 0.2, 0.025, P.dur); mix.connect(d);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.connect(mix);
    P.F.forEach((fq, i) => {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = i === 0 ? 5 : 7;
      const fg = c.createGain(); fg.gain.value = i === 0 ? 1 : 0.55;
      bp.connect(fg); fg.connect(lp);
      const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.setValueAtTime(P.f0, t0); o1.frequency.exponentialRampToValueAtTime(P.f1, t0 + P.dur);
      const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 22; vg.gain.value = P.f0 * 0.015; vib.connect(vg); vg.connect(o1.frequency);
      o1.connect(bp); o1.start(t0); o1.stop(t0 + P.dur + 0.03); vib.start(t0); vib.stop(t0 + P.dur + 0.03);
      const nz = c.createBufferSource(); nz.buffer = this.k.noise; const ng = c.createGain(); ng.gain.value = 0.22 * P.br;
      nz.connect(ng); ng.connect(bp); nz.start(t0, Math.random() * 0.5); nz.stop(t0 + P.dur + 0.03);
    });
  }

  stopAll(): void { this.pool.clear(); for (const h of [...this.flights.values()]) h.stop(); }
}
