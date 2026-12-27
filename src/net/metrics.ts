/**
 * Métricas de calidad de la partida en línea (v0.8.4). Pura: sin Phaser, sin DOM, sin red. Liviana: anillos de tamaño fijo y contadores.
 * Se lee con `report()` (pruebas, `?debug=1` → `window.__ONLINE`/`__netReport`) para MEDIR la sensación de traba, no para adivinarla.
 */
const RING = 600;

export class Ring {
  private a: number[] = []; private i = 0; n = 0; sum = 0; max = 0;
  push(v: number): void {
    this.n++; this.sum += v; if (v > this.max) this.max = v;
    if (this.a.length < RING) this.a.push(v); else { this.a[this.i] = v; this.i = (this.i + 1) % RING; }
  }
  pct(p: number): number { if (!this.a.length) return 0; const s = [...this.a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]!; }
  clear(): void { this.a = []; this.i = 0; this.n = 0; this.sum = 0; this.max = 0; }
  /** Media de la ventana reciente (≈ últimos 600 valores), no de toda la partida. */
  get wmean(): number { return this.a.length ? this.a.reduce((s, v) => s + v, 0) / this.a.length : 0; }
  get mean(): number { return this.n ? this.sum / this.n : 0; }
  summary(d = 1): { n: number; mean: number; p50: number; p95: number; p99: number; max: number } {
    const r = (v: number): number => Math.round(v * 10 ** d) / 10 ** d;
    return { n: this.n, mean: r(this.mean), p50: r(this.pct(0.5)), p95: r(this.pct(0.95)), p99: r(this.pct(0.99)), max: r(this.max) };
  }
}

export class NetMetrics {
  /** Intervalo entre estados recibidos (ms), tamaño de cada estado (bytes) y edad del último estado al dibujar cada cuadro (ms). */
  snapGap = new Ring(); snapBytes = new Ring(); snapAge = new Ring();
  /** Duración de cada cuadro (ms) y coste de JavaScript de la lógica de cada cuadro (ms). */
  frame = new Ring(); work = new Ring();
  /** Error de predicción justo antes de corregir (px) para MI luchador y para el RIVAL. */
  errSelf = new Ring(); errPeer = new Ring();
  /** Corrección visible aplicada en cada paso (px, sólo pasos con corrección) y coste de rehacer los pasos (ms por estado). */
  jump = new Ring(); replayMs = new Ring();
  /** Saltos secos (el error pasó el umbral de teletransporte y se corrigió de golpe): tamaño en px, por separado de las correcciones continuas. `selfSnaps` = los de MI luchador. */
  snaps = new Ring(); selfSnaps = 0; lastJump: { err: number; who: string; k: number; cause: string } | null = null;
  bytesIn = 0; bytesOut = 0; since = Date.now();
  private lastSnapAt = 0; private firstSnapAt = 0;
  /** Jitter de llegada de estados (ms): media móvil de |intervalo − intervalo medio|. Lo usa el suavizado para adaptar su ventana a la red real. */
  gapMean = 0; gapJitter = 0;
  /** Jitter del RTT (ms), lo alimenta NetClient con cada pong. */
  rttJitter = 0; private rttMean = 0;
  onRtt(r: number): void { if (!this.rttMean) this.rttMean = r; this.rttJitter += (Math.abs(r - this.rttMean) - this.rttJitter) * 0.15; this.rttMean += (r - this.rttMean) * 0.15; }

  onSnapshot(bytes: number, now = Date.now()): void {
    if (this.lastSnapAt) {
      const g = now - this.lastSnapAt; this.snapGap.push(g);
      if (g < 1000) { if (!this.gapMean) this.gapMean = g; this.gapJitter += (Math.abs(g - this.gapMean) - this.gapJitter) * 0.1; this.gapMean += (g - this.gapMean) * 0.1; }   // un corte largo no cuenta como jitter
    }
    if (!this.firstSnapAt) { this.firstSnapAt = now; this.since = now; this.bytesIn = bytes; this.bytesOut = 0; }   // las tasas cuentan desde el primer estado de la partida, no desde que se abrió la conexión (sala de espera)
    this.lastSnapAt = now; this.snapBytes.push(bytes);
  }
  /** Vuelve a contar desde cero (p. ej. tras la cuenta atrás). */
  reset(): void {
    for (const r of [this.snapGap, this.snapBytes, this.snapAge, this.frame, this.work, this.errSelf, this.errPeer, this.jump, this.replayMs, this.snaps]) r.clear();
    this.selfSnaps = 0; this.firstSnapAt = 0; this.lastJump = null;
    this.bytesIn = 0; this.bytesOut = 0; this.since = Date.now(); this.lastSnapAt = 0; this.gapMean = 0; this.gapJitter = 0;   // el jitter del RTT se conserva: es de la conexión, no de la partida
  }
  get lastSnap(): number { return this.lastSnapAt; }
  onFrame(dtMs: number, workMs: number, now = Date.now()): void {
    this.frame.push(dtMs); this.work.push(workMs);
    if (this.lastSnapAt) this.snapAge.push(now - this.lastSnapAt);
  }
  /** Texto de diagnóstico para `?netdebug=1`: lo que hace falta para diagnosticar con UNA captura de pantalla (ventana reciente ≈ 10 s). */
  lines(build: string, rtt: number | null): string[] {
    const secs = Math.max(1, (Date.now() - this.since) / 1000), fm = this.frame.wmean, r = (v: number, d = 0): string => v.toFixed(d);
    return [
      `${build}`,
      `FPS ${fm > 0 ? r(1000 / fm) : '-'} · cuadro p50 ${r(this.frame.pct(0.5))} p95 ${r(this.frame.pct(0.95))} máx ${r(this.frame.pct(0.99))} ms · lógica ${r(this.work.wmean, 1)} ms`,
      `RTT ${rtt ?? '-'} ms · jitter RTT ${r(this.rttJitter)} ms · jitter estados ${r(this.gapJitter)} ms`,
      `estados ${r(this.snapBytes.n / secs)}/s · edad p95 ${r(this.snapAge.pct(0.95))} ms · ${r(this.bytesIn / secs / 1000, 1)} KB/s ↓`,
      `error rival ${r(this.errPeer.wmean)}/${r(this.errPeer.pct(0.95))} px · propio ${r(this.errSelf.wmean)}/${r(this.errSelf.pct(0.95))} px`,
      `correcciones ${r(this.jump.sum / secs)} px/s · mayor paso ${r(this.jump.max)} px · saltos secos ${this.snaps.n}${this.snaps.n ? ` (máx ${r(this.snaps.max)} px, míos ${this.selfSnaps})` : ''}`,
      ...(this.lastJump ? [`último salto seco: ${this.lastJump.who} ${this.lastJump.err} px en t=${this.lastJump.k} · ${this.lastJump.cause}`] : []),
    ];
  }
  report(): Record<string, unknown> {
    const secs = Math.max(0.001, (Date.now() - this.since) / 1000);
    return {
      segundos: Math.round(secs), estadosPorSeg: Math.round((this.snapBytes.n / secs) * 10) / 10,
      intervaloEstadoMs: this.snapGap.summary(), bytesPorEstado: this.snapBytes.summary(0), bytesEntradaPorSeg: Math.round(this.bytesIn / secs), bytesSalidaPorSeg: Math.round(this.bytesOut / secs),
      edadEstadoAlDibujarMs: this.snapAge.summary(), cuadroMs: this.frame.summary(), trabajoCuadroMs: this.work.summary(2),
      errorPrediccionPropioPx: this.errSelf.summary(), errorPrediccionRivalPx: this.errPeer.summary(),
      saltoVisiblePorPasoPx: this.jump.summary(2), saltosSecosPx: this.snaps.summary(1), saltosSecosMios: this.selfSnaps, ultimoSaltoSeco: this.lastJump, saltoVisiblePxPorSeg: Math.round((this.jump.sum / secs) * 10) / 10, rehacerPasosMs: this.replayMs.summary(3),
    };
  }
}
