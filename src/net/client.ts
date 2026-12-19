/**
 * Cliente de red (navegador o Node ≥ 22: usa el WebSocket global). Sin Phaser.
 * Estados reales: waking (el servidor gratuito se está despertando) → connecting → open; si se cae: reconnecting (con la sesión
 * guardada, para volver a la misma partida) → failed.
 */
import { ClientMsg, ErrorCode, PROTOCOL_VERSION, ServerMsg } from './protocol';
import { NetMetrics } from './metrics';

export type NetState = 'idle' | 'waking' | 'connecting' | 'open' | 'reconnecting' | 'closed' | 'failed';
export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export interface NetOpts { url: string; name?: string; token?: string; lang?: string; kv?: KV | null; ws?: typeof WebSocket; fetchImpl?: typeof fetch; /** capacidades que se declaran al servidor (por defecto 3; sólo para pruebas) */ caps?: number }
export class NetError extends Error { constructor(readonly code: ErrorCode | 'unreachable' | 'cancelled' | 'timeout') { super(code); } }

type Welcome = Extract<ServerMsg, { t: 'welcome' }>;
const SESSION_KEY = 'arenaLegends.net.session';

export class NetClient {
  state: NetState = 'idle';
  welcome: Welcome | null = null;
  /** Latencia de ida y vuelta medida con mensajes reales (ms), suavizada. null hasta la primera medida. */
  rtt: number | null = null;
  rttMax = 0;
  wakeElapsed = 0;
  private ws: WebSocket | null = null;
  private msgCbs: ((m: ServerMsg) => void)[] = [];
  private stateCbs: ((s: NetState) => void)[] = [];
  private pingT: ReturnType<typeof setInterval> | null = null;
  private pingN = 0; private pingAt = new Map<number, number>();
  private wantOpen = false; private retry = 0; private lostAt = 0;
  private cancel: (() => void) | null = null;
  /** Tiempo máximo que se intenta volver a una partida tras una caída (el servidor da su propio plazo en `welcome.cfg.grace`). */
  graceMs = 25000;

  private lastRx = 0;
  constructor(private o: NetOpts) {
    // Safari iOS (y los móviles en general) pueden dejar el socket «medio muerto» al pasar a segundo plano o cambiar de red:
    // al volver se comprueba si llegó algo reciente y, si no, se reconecta ya (sin esperar al cierre tardío del sistema).
    try {
      const check = (): void => { this.revive(4000); };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      window.addEventListener('pageshow', check); window.addEventListener('online', check);
    } catch { /* sin DOM (pruebas en Node) */ }
  }

  /** Métricas de la partida en curso (estados por segundo, bytes, edad…). */
  readonly metrics = new NetMetrics();

  onMessage(cb: (m: ServerMsg) => void): () => void { this.msgCbs.push(cb); return () => { this.msgCbs = this.msgCbs.filter(x => x !== cb); }; }
  onState(cb: (s: NetState) => void): () => void { this.stateCbs.push(cb); return () => { this.stateCbs = this.stateCbs.filter(x => x !== cb); }; }
  private set(s: NetState): void { if (this.state !== s) { this.state = s; for (const cb of [...this.stateCbs]) cb(s); } }

  get httpUrl(): string { return this.o.url.replace(/^ws/, 'http').replace(/\/+$/, ''); }
  get isOpen(): boolean { return this.state === 'open'; }

  /** Consulta /health hasta que el servidor responde (Render gratuito tarda ~1 min en despertar). Cancelable. */
  async wake(maxMs = 100000): Promise<boolean> {
    const f = this.o.fetchImpl ?? fetch;
    this.set('waking');
    const t0 = Date.now(); let stop = false;
    this.cancel = () => { stop = true; };
    while (!stop && Date.now() - t0 < maxMs) {
      this.wakeElapsed = Math.round((Date.now() - t0) / 1000);
      for (const cb of [...this.stateCbs]) cb('waking');
      try {
        const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 12000);
        const r = await f(this.httpUrl + '/health', { signal: ac.signal, cache: 'no-store' }); clearTimeout(to);
        if (r.ok) { const j = await r.json() as { ok?: boolean }; if (j.ok) { this.cancel = null; return true; } }
      } catch { /* sigue despertando */ }
      await new Promise(r => setTimeout(r, 2000));
    }
    this.cancel = null;
    if (stop) throw new NetError('cancelled');
    return false;
  }

  /** Cancela una espera o una conexión en curso. */
  abort(): void { this.cancel?.(); }

  /** Abre el WebSocket y espera el `welcome`. Si hay una sesión guardada, intenta reanudarla. */
  connect(timeoutMs = 15000): Promise<Welcome> {
    this.wantOpen = true;
    return new Promise((resolve, reject) => {
      this.open(false, w => resolve(w), e => reject(e), timeoutMs);
    });
  }

  private open(resume: boolean, ok: (w: Welcome) => void, fail: (e: NetError) => void, timeoutMs: number): void {
    this.set(resume ? 'reconnecting' : 'connecting');
    const WS = this.o.ws ?? WebSocket;
    let ws: WebSocket;
    try { ws = new WS(this.o.url.replace(/\/+$/, '')); } catch { fail(new NetError('unreachable')); return; }
    this.ws = ws;
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; try { ws.close(); } catch { /* */ } fail(new NetError('timeout')); } }, timeoutMs);
    this.cancel = () => { if (!done) { done = true; clearTimeout(timer); this.wantOpen = false; try { ws.close(); } catch { /* */ } this.set('closed'); fail(new NetError('cancelled')); } };
    ws.onopen = () => {
      const saved = this.o.kv?.getItem(SESSION_KEY) ?? null;
      const m: ClientMsg = { t: 'hello', v: PROTOCOL_VERSION, name: this.o.name, token: this.o.token, lang: this.o.lang, caps: this.o.caps ?? 3, ...(saved && /^[A-Za-z0-9_-]{16,64}$/.test(saved) ? { resume: saved } : {}) };
      ws.send(JSON.stringify(m));
    };
    ws.onmessage = ev => {
      this.lastRx = Date.now();
      let m: ServerMsg;
      const raw = String(ev.data);
      this.metrics.bytesIn += raw.length;
      try { m = JSON.parse(raw) as ServerMsg; } catch { return; }
      if (m.t === 'snap') this.metrics.onSnapshot(raw.length);
      if (m.t === 'welcome') {
        this.welcome = m; this.graceMs = m.cfg.grace * 1000; this.retry = 0;
        try { this.o.kv?.setItem(SESSION_KEY, m.session); } catch { /* almacenamiento no disponible */ }
        this.set('open'); this.startPing();
        if (!done) { done = true; clearTimeout(timer); this.cancel = null; ok(m); }
      } else if (m.t === 'err' && m.code === 'resume_failed') {
        try { this.o.kv?.removeItem(SESSION_KEY); } catch { /* */ }
      } else if (m.t === 'pong') {
        const t0 = this.pingAt.get(m.c); this.pingAt.delete(m.c);
        if (t0 !== undefined) { const r = Date.now() - t0; this.metrics.onRtt(r); this.rtt = this.rtt === null ? r : Math.round(this.rtt * 0.7 + r * 0.3); this.rttMax = Math.max(this.rttMax, r); }
        return;
      }
      for (const cb of [...this.msgCbs]) cb(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.stopPing();
      if (!done) { done = true; clearTimeout(timer); fail(new NetError('unreachable')); }
      if (!this.wantOpen) { this.set('closed'); return; }
      this.lostAt = this.lostAt || Date.now();
      this.scheduleRetry();
    };
    ws.onerror = () => { /* onclose se ocupa */ };
  }

  private scheduleRetry(): void {
    if (!this.wantOpen) return;
    if (Date.now() - this.lostAt > this.graceMs + 5000) { this.wantOpen = false; this.lostAt = 0; this.set('failed'); return; }
    this.set('reconnecting');
    const delay = Math.min(3000, 400 * Math.pow(1.6, this.retry++));
    setTimeout(() => {
      if (!this.wantOpen) return;
      this.open(true, () => { this.lostAt = 0; }, () => { if (this.wantOpen) this.scheduleRetry(); }, 8000);
    }, delay);
  }

  send(m: ClientMsg): boolean {
    // sólo con la sesión ya aceptada (welcome): antes de eso el servidor aún no sabe quién es y todo lo que llegue sería un mensaje inválido
    if (!this.ws || this.ws.readyState !== 1 || this.state !== 'open') return false;
    const s = JSON.stringify(m); this.metrics.bytesOut += s.length;
    this.ws.send(s); return true;
  }

  private startPing(): void {
    this.stopPing();
    const tick = (): void => { const c = ++this.pingN; this.pingAt.set(c, Date.now()); if (this.pingAt.size > 10) this.pingAt.delete(c - 10); this.send({ t: 'ping', c }); };
    this.lastRx = Date.now();
    tick(); this.pingT = setInterval(() => { if (!this.revive(12000)) tick(); }, 2000);
  }

  /** Si la conexión figura abierta pero no llegó NADA en `silenceMs` (en partida llegan ~15 estados por segundo), se da por muerta y se reanuda la sesión. */
  private revive(silenceMs: number): boolean {
    if (!this.wantOpen || this.state !== 'open' || !this.ws || Date.now() - this.lastRx <= silenceMs) return false;
    const old = this.ws; this.ws = null; this.stopPing();
    old.onmessage = null; old.onclose = null;
    try { old.close(); } catch { /* */ }
    this.lostAt = this.lostAt || Date.now();
    this.scheduleRetry();
    return true;
  }
  private stopPing(): void { if (this.pingT) { clearInterval(this.pingT); this.pingT = null; } }

  /** Cierra y olvida la sesión (cierre voluntario). */
  close(forget = true): void {
    this.wantOpen = false; this.stopPing();
    if (forget) { try { this.o.kv?.removeItem(SESSION_KEY); } catch { /* */ } }
    try { this.ws?.close(1000); } catch { /* */ }
    this.ws = null; this.set('closed');
  }
  /** Corta la conexión sin cerrar la sesión (simula una caída de red; se usa en pruebas). */
  drop(): void { try { this.ws?.close(4000); } catch { /* */ } }
}
