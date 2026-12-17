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
  bytesIn = 0; bytesOut = 0; since = Date.now();
  private lastSnapAt = 0;

  onSnapshot(bytes: number, now = Date.now()): void {
    if (this.lastSnapAt) this.snapGap.push(now - this.lastSnapAt);
    this.lastSnapAt = now; this.snapBytes.push(bytes);
  }
  /** Vuelve a contar desde cero (p. ej. tras la cuenta atrás). */
  reset(): void {
    for (const r of [this.snapGap, this.snapBytes, this.snapAge, this.frame, this.work, this.errSelf, this.errPeer, this.jump, this.replayMs]) r.clear();
    this.bytesIn = 0; this.bytesOut = 0; this.since = Date.now(); this.lastSnapAt = 0;
  }
  get lastSnap(): number { return this.lastSnapAt; }
  onFrame(dtMs: number, workMs: number, now = Date.now()): void {
    this.frame.push(dtMs); this.work.push(workMs);
    if (this.lastSnapAt) this.snapAge.push(now - this.lastSnapAt);
  }
  /** Línea corta para ver en pantalla con `?netdebug=1` (en un celular real, sin consola): estados/s · edad p95 · error del rival (media/p95) · salto máx · FPS. */
  brief(): string {
    const secs = Math.max(1, (Date.now() - this.since) / 1000), fps = this.frame.mean > 0 ? Math.round(1000 / this.frame.mean) : 0;
    return `${Math.round(this.snapBytes.n / secs)}/s · edad ${Math.round(this.snapAge.pct(0.95))} ms · err ${this.errPeer.mean.toFixed(0)}/${Math.round(this.errPeer.pct(0.95))} px · salto ${this.jump.max.toFixed(0)} · ${fps} fps · cuadro p95 ${Math.round(this.frame.pct(0.95))} ms · ${Math.round(this.bytesIn / secs / 100) / 10} KB/s`;
  }
  report(): Record<string, unknown> {
    const secs = Math.max(0.001, (Date.now() - this.since) / 1000);
    return {
      segundos: Math.round(secs), estadosPorSeg: Math.round((this.snapBytes.n / secs) * 10) / 10,
      intervaloEstadoMs: this.snapGap.summary(), bytesPorEstado: this.snapBytes.summary(0), bytesEntradaPorSeg: Math.round(this.bytesIn / secs), bytesSalidaPorSeg: Math.round(this.bytesOut / secs),
      edadEstadoAlDibujarMs: this.snapAge.summary(), cuadroMs: this.frame.summary(), trabajoCuadroMs: this.work.summary(2),
      errorPrediccionPropioPx: this.errSelf.summary(), errorPrediccionRivalPx: this.errPeer.summary(),
      saltoVisiblePorPasoPx: this.jump.summary(2), saltoVisiblePxPorSeg: Math.round((this.jump.sum / secs) * 10) / 10, rehacerPasosMs: this.replayMs.summary(3),
    };
  }
}
