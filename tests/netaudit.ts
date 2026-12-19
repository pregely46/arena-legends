/**
 * Auditoría del modo online (v0.8.6): mide por SEPARADO (1) la tasa de datos que llega del servidor, (2) la suavidad con que se ve al rival y
 * (3) cuánto se aleja lo mostrado de la VERDAD del servidor, para varias estrategias de dibujar al rival, con el MISMO cliente de red y predictor del juego.
 *   npx tsx tests/netaudit.ts <msIdaUnaVía> <jitterMs> [segundos=25] [stallPct=0] [stallMs=0]      (RTT ≈ 2 × msIda)
 * Variables: FRAMEJ=A|B|AB (cuadros irregulares como un Chrome lento), INPUT=normal|wobble (B mueve con stick que tiembla), INPUT_A=keys|stick, ASIM="idaA,jitA,idaB,jitB" (enlaces distintos: A = PC, B = celular), FPS=60 (cuadros por segundo del cliente: separa dibujado de datos), SNAPSHOT_EVERY, TAG, JSON=1.
 * El servidor corre en el mismo proceso (la «verdad» se lee de su Match en cada paso) y entre cada cliente y el servidor hay un proxy con latencia/jitter sin reordenar (como TCP).
 * NO mide dibujado ni FPS (no hay GPU): eso es tests/browser/netperf.py y el panel ?netdebug=1.
 * Se mide la vista de AMBOS jugadores (A_ve_a_B y B_ve_a_A). Estrategias para el rival:
 *   actual   — la del juego: predicción con la última entrada + corrección continua (extrapola ≈ RTT hacia adelante).
 *   interp100 — experimento: sólo estados del servidor, interpolados con 100 ms de retraso fijo (sin predecir nada).
 *   interpAd — experimento: igual, con retraso adaptativo al jitter de llegada (70–180 ms).
 * Métricas: velocidad visible entre cuadros (una carrera pareja ≈ 250–275 px/s; los «saltos» son cuadros mucho más rápidos) y distancia a la verdad
 * del servidor AHORA y cuando llegue mi acción (ahora + ida).
 */
import { startServer } from '../server/index';
import { loadConfig } from '../server/config';
import { startProxy } from './helpers/latproxy';
import { Bot, sleep, until } from './helpers/onlineBot';
import { OnlineRunner } from '../src/game/onlineRunner';
import { emptyInput, Input } from '../src/sim/match';
import { RULES } from '../src/sim/config';
import { expandState } from '../src/net/snapshot';
import type { ServerMsg } from '../src/net/protocol';

const [ONE, JIT, SECS, STALLP, STALLMS] = [110, 25, 25, 0, 0].map((d, i) => Number(process.argv[2 + i] ?? d));
// ASIM="idaA,jitA,idaB,jitB": enlaces DISTINTOS para cada jugador (A = PC con cable/wifi; B = celular con 4G); sin ASIM los dos usan msIda/jitter
const ASIM = process.env.ASIM ? process.env.ASIM.split(',').map(Number) : null;
const ONE_A = ASIM ? ASIM[0]! : ONE, JIT_A = ASIM ? ASIM[1]! : JIT, ONE_B = ASIM ? ASIM[2]! : ONE, JIT_B = ASIM ? ASIM[3]! : JIT;
const DT_MS = RULES.fixedDt * 1000;
const mem = (): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void } => { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } }; };
const rngOf = (seed: number): (() => number) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

/** Humano con stick analógico: cambia de dirección cada 0,3–1,0 s. */
function human(seed: number): () => Input {
  const rnd = rngOf(seed); let until = 0, mx = 0, my = 0; const t0 = Date.now();
  return () => {
    const t = (Date.now() - t0) / 1000;
    if (t >= until) { until = t + 0.3 + rnd() * 0.7; const a = rnd() < 0.2 ? null : rnd() * Math.PI * 2; const mag = 0.6 + rnd() * 0.4; mx = a === null ? 0 : Math.cos(a) * mag; my = a === null ? 0 : Math.sin(a) * mag; }
    const i = emptyInput(); i.mx = mx; i.my = my; return i;
  };
}
/** Teclado: ocho direcciones exactas. */
function keys(seed: number): () => Input { const h = human(seed); return () => { const i = h(); i.mx = Math.abs(i.mx) < 0.4 ? 0 : Math.sign(i.mx); i.my = Math.abs(i.my) < 0.4 ? 0 : Math.sign(i.my); return i; }; }
/** Stick que tiembla sobre el límite entre dos direcciones (≈ 9–10 cruces por segundo). */
function wobble(seed: number): () => Input {
  const rnd = rngOf(seed); let until = 0, base = 0, hold = 0, a = 0; const t0 = Date.now(), amp = 14 * Math.PI / 180;
  return () => {
    const t = (Date.now() - t0) / 1000;
    if (t >= until) { until = t + 0.6 + rnd() * 0.8; base = (Math.floor(rnd() * 8) + 0.5) * Math.PI / 4 + 0.07; }
    if (t >= hold) { hold = t + 0.1 + rnd() * 0.02; a = base + (rnd() - 0.5) * 2 * amp; }
    const i = emptyInput(); i.mx = Math.cos(a) * 0.9; i.my = Math.sin(a) * 0.9; return i;
  };
}

interface P { t: number; x: number; y: number }
/** Interpolación de estados del servidor: reloj del servidor estimado con la llegada más temprana reciente (la menos afectada por el jitter). */
class Interp {
  private buf: { T: number; x: number; y: number }[] = []; private offs: number[] = []; private off = 0;
  push(arrival: number, k: number, x: number, y: number): void {
    const T = k * DT_MS; this.offs.push(arrival - T); if (this.offs.length > 120) this.offs.shift();
    this.off = Math.min(...this.offs);
    if (this.buf.length && T <= this.buf[this.buf.length - 1]!.T) return;
    this.buf.push({ T, x, y }); if (this.buf.length > 60) this.buf.shift();
  }
  at(now: number, delay: number): { x: number; y: number } | null {
    const b = this.buf; if (!b.length) return null;
    const srv = now - this.off - delay, last = b[b.length - 1]!;
    if (srv >= last.T) {   // sin estado más nuevo: se prolonga con la última velocidad hasta 100 ms y luego se detiene
      if (b.length < 2) return { x: last.x, y: last.y };
      const p = b[b.length - 2]!, k = Math.min(srv - last.T, 100) / Math.max(1, last.T - p.T);
      return { x: last.x + (last.x - p.x) * k, y: last.y + (last.y - p.y) * k };
    }
    if (srv <= b[0]!.T) return { x: b[0]!.x, y: b[0]!.y };
    for (let i = b.length - 1; i > 0; i--) if (b[i - 1]!.T <= srv) { const p = b[i - 1]!, q = b[i]!, k = (srv - p.T) / (q.T - p.T); return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k }; }
    return { x: b[0]!.x, y: b[0]!.y };
  }
}

const pct = (a: number[], p: number): number => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]!; };
const mean = (a: number[]): number => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const r1 = (v: number): number => Math.round(v * 10) / 10;

interface Viewer { name: string; bot: Bot; run: OnlineRunner; rival: number; one: number; I100: Interp; IAD: Interp; gaps: number[]; lastArr: number; lastG: number; gapMean: number; jit: number; vis: Record<string, P[]> }

async function main(): Promise<void> {
  const { cfg } = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', ...(process.env.SNAPSHOT_EVERY ? { SNAPSHOT_EVERY: process.env.SNAPSHOT_EVERY } : {}) } as NodeJS.ProcessEnv);
  const s = await startServer({ ...cfg, port: 0, host: '127.0.0.1' });
  const direct = ONE_A === 0 && JIT_A === 0 && ONE_B === 0 && JIT_B === 0 && !STALLP;
  const target = `ws://127.0.0.1:${s.port}`;
  const pA = direct ? null : await startProxy(target, { oneWayMs: ONE_A, jitterMs: JIT_A, stallPct: STALLP, stallMs: STALLMS });
  const pB = direct ? null : await startProxy(target, { oneWayMs: ONE_B, jitterMs: JIT_B, stallPct: STALLP, stallMs: STALLMS });
  const a = new Bot(pA ? pA.url : target, { name: 'Ana', seed: 1, kv: mem() }), b = new Bot(pB ? pB.url : target, { name: 'Beto', seed: 2, kv: mem() });
  await a.connect(); await b.connect();
  a.create('warrior'); await until(() => !!a.room, 15000);
  b.join(a.room!.code, 'warrior'); await until(() => b.room?.players.length === 2, 15000);
  a.ready(); b.ready();
  if (!(await until(() => !!a.start && !!b.start, 20000))) throw new Error('la partida no arrancó');
  // el Bot y el OnlineRunner NO pueden compartir el Predictor: el Bot se da de baja y se verifica que cada estado se procese UNA sola vez
  a.detach(); b.detach();
  const procesados = new Map<string, number>();
  for (const [nm, bot] of [['A', a], ['B', b]] as const) { const p = bot.pred!, f = p.onSnapshot.bind(p); p.onSnapshot = (m): ReturnType<typeof f> => { const key = `${nm}:${m.k}:${m.pausedFor ?? ''}`; procesados.set(key, (procesados.get(key) ?? 0) + 1); return f(m); }; }
  const base = (a.pred as unknown as { base: Parameters<typeof expandState>[1] }).base;
  // verdad del servidor: posición de AMBOS luchadores en cada paso del servidor, y la cola de entradas de cada jugador
  const host = [...s.hub.hosts][0]!; const truth: [P[], P[]] = [[], []]; const tick0 = host.tick.bind(host);
  const qlen: number[][] = [[], []]; const hq = host as unknown as { q: unknown[][]; stalls: number; merged: number; dropped: number; match: { fighters: { x: number; y: number }[] } };
  host.tick = (now?: number): void => { tick0(now); const t = performance.now(); for (const k of [0, 1]) { const f = hq.match.fighters[k]!; truth[k]!.push({ t, x: f.x, y: f.y }); qlen[k]!.push(hq.q[k]!.length); } };
  const ra = new OnlineRunner(a.pred!, a.net), rb = new OnlineRunner(b.pred!, b.net);
  const mk = (name: string, bot: Bot, run: OnlineRunner, one: number): Viewer => ({ name, bot, run, rival: 1 - bot.pred!.side, one, I100: new Interp(), IAD: new Interp(), gaps: [], lastArr: 0, lastG: 0, gapMean: 0, jit: 0, vis: { actual: [], interp100: [], interpAd: [] } });
  const V = [mk('A_ve_a_B', a, ra, ONE_A), mk('B_ve_a_A', b, rb, ONE_B)];
  for (const v of V) v.bot.net.onMessage((m: ServerMsg) => {
    if (m.t !== 'snap') return; const now = performance.now();
    if (v.lastArr) v.gaps.push(now - v.lastArr); v.lastArr = now;
    const st = m.c ? expandState(m.st, base) : m.st, f = st.f[v.rival]!;
    v.I100.push(now, m.k, f.x, f.y); v.IAD.push(now, m.k, f.x, f.y);
  });
  const WOB = process.env.INPUT === 'wobble';
  const ia = process.env.INPUT_A === 'stick' ? human(11) : keys(11), ib = WOB ? wobble(22) : human(22);   // A = PC (teclas; INPUT_A=stick usa stick); B = celular (stick)
  const resetAt = performance.now() + 5000; let running = true;
  // FRAMEJ=A|B|AB: ese jugador dibuja con cuadros IRREGULARES (como el Chrome por software del dueño: FPS ≈ 36, p50 ≈ 24 ms, p95 ≈ 45 ms); el otro, parejo a FPS (60 por defecto)
  const rnd = rngOf(99), fj = process.env.FRAMEJ ?? '';
  const period = (irregular: boolean): number => { if (!irregular) return 1000 / Number(process.env.FPS ?? 60); const r = rnd(); return r < 0.75 ? 20 + rnd() * 8 : r < 0.95 ? 30 + rnd() * 15 : 45 + rnd() * 15; };
  const loop = (v: Viewer, input: () => Input, irregular: boolean): void => {
    let last = Date.now();
    const frame = (): void => {
      if (!running) return;
      const n = Date.now(), dt = (n - last) / 1000; last = n;
      v.run.advance(dt, input());
      const now = performance.now(); v.bot.net.metrics.onFrame(dt * 1000, 0, Date.now());
      if (now >= resetAt) {
        const rv = v.bot.pred!.core.fighters[v.rival]!;
        v.vis.actual!.push({ t: now, x: rv.px + (rv.x - rv.px) * v.run.alpha, y: rv.py + (rv.y - rv.py) * v.run.alpha });
        const p1 = v.I100.at(now, 100); if (p1) v.vis.interp100!.push({ t: now, ...p1 });
        while (v.lastG < v.gaps.length) { const g = v.gaps[v.lastG++]!; if (g < 1000) { v.gapMean = v.gapMean ? v.gapMean + (g - v.gapMean) * 0.1 : g; v.jit += (Math.abs(g - v.gapMean) - v.jit) * 0.1; } }
        const p2 = v.IAD.at(now, Math.min(180, Math.max(70, 60 + 3 * v.jit))); if (p2) v.vis.interpAd!.push({ t: now, ...p2 });
      }
      setTimeout(frame, period(irregular));
    };
    setTimeout(frame, 5);
  };
  loop(V[0]!, ia, fj.includes('A')); loop(V[1]!, ib, fj.includes('B'));
  const t0 = performance.now();
  for (const v of V) v.bot.net.metrics.reset();
  await sleep(5000 + SECS * 1000);
  running = false;
  const lookup = (k: number, t: number): P | null => {
    const tr = truth[k]!; let lo = 0, hi = tr.length - 1; if (!hi || t < tr[0]!.t || t > tr[hi]!.t) return null;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr[m]!.t <= t) lo = m; else hi = m; }
    const p = tr[lo]!, q = tr[hi]!, kk = q.t === p.t ? 0 : (t - p.t) / (q.t - p.t); return { t, x: p.x + (q.x - p.x) * kk, y: p.y + (q.y - p.y) * kk };
  };
  // alternativa intermedia (experimento): el rival PREDICHO del juego, dibujado con un filtro crítico de 2.º orden (SmoothDamp) de constante T
  const damp = (src: P[], T: number): P[] => {
    const o: P[] = []; if (!src.length) return o; let x = src[0]!.x, y = src[0]!.y, vx = 0, vy = 0; o.push(src[0]!);
    for (let i = 1; i < src.length; i++) {
      const dt = (src[i]!.t - src[i - 1]!.t) / 1000, w = 2 / T, k = w * dt, e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
      const step = (c: number, tg: number, v: number): [number, number] => { const ch = c - tg, tmp = (v + w * ch) * dt; return [tg + (ch + tmp) * e, (v - w * tmp) * e]; };
      [x, vx] = step(x, src[i]!.x, vx); [y, vy] = step(y, src[i]!.y, vy); o.push({ t: src[i]!.t, x, y });
    }
    return o;
  };
  const views: Record<string, unknown> = {};
  for (const v of V) {
    v.vis.actualFiltro120 = damp(v.vis.actual!, 0.12); v.vis.actualFiltro200 = damp(v.vis.actual!, 0.2);
    const out: Record<string, unknown> = {};
    for (const [name, series] of Object.entries(v.vis)) {
      const spd: number[] = [], eNow: number[] = [], eArr: number[] = [];
      for (let i = 1; i < series.length; i++) {
        const p = series[i - 1]!, q = series[i]!, dt = (q.t - p.t) / 1000; if (dt > 0.005) spd.push(Math.hypot(q.x - p.x, q.y - p.y) / dt);
        const tn = lookup(v.rival, q.t), ta = lookup(v.rival, q.t + v.one);
        if (tn) eNow.push(Math.hypot(q.x - tn.x, q.y - tn.y)); if (ta) eArr.push(Math.hypot(q.x - ta.x, q.y - ta.y));
      }
      out[name] = {
        velVisible: { p50: Math.round(pct(spd, 0.5)), p95: Math.round(pct(spd, 0.95)), p99: Math.round(pct(spd, 0.99)), max: Math.round(Math.max(0, ...spd)), sobre2x: r1(100 * spd.filter(x => x > 550).length / Math.max(1, spd.length)) },
        distVerdadAhora: { media: r1(mean(eNow)), p95: r1(pct(eNow, 0.95)) },
        distVerdadAlLlegarMiAccion: { media: r1(mean(eArr)), p95: r1(pct(eArr, 0.95)) },
      };
    }
    const rep = v.bot.net.metrics.report() as Record<string, { p50?: number; p95?: number; p99?: number; max?: number } & Record<string, number>>;
    const gm = rep.intervaloEstadoMs!;
    views[v.name] = {
      rival: out,
      datos: { estadosPorSeg: rep.estadosPorSeg, intervaloMs: { p50: gm.p50, p95: gm.p95, p99: gm.p99, max: gm.max }, kbPorSeg: r1((rep.bytesEntradaPorSeg as unknown as number) / 1000), rttMedido: v.bot.net.rtt },
      correccionesActual: { saltosSecos: (rep.saltosSecosPx as unknown as { n: number }).n, pxPorSeg: rep.saltoVisiblePxPorSeg, errorPrediccionRivalPx: rep.errorPrediccionRivalPx },
    };
  }
  const res = {
    tag: process.env.TAG ?? '', escenario: { idaA: ONE_A, jitA: JIT_A, idaB: ONE_B, jitB: JIT_B, stallPct: STALLP, stallMs: STALLMS, entradaB: WOB ? 'stick tembloroso' : 'stick normal', snapshotEvery: s.cfg.snapshotEvery, segundos: SECS, fps: Number(process.env.FPS ?? 60), cuadrosIrregulares: process.env.FRAMEJ ?? 'ninguno' },
    colaEntradaServidor: { mediaCuadrosA: r1(mean(qlen[0]!)), mediaCuadrosB: r1(mean(qlen[1]!)), p95B: pct(qlen[1]!, 0.95), vaciaStalls: hq.stalls, fundidas: hq.merged, descartadas: hq.dropped },
    servidor: { tickMedioUs: s.metrics().avgTickUs, tickMaxUs: s.metrics().maxTickUs, relojP50Ms: s.metrics().clock.p50, relojP99Ms: s.metrics().clock.p99, tardias: s.metrics().clock.late },
    estadosProcesadosDuplicados: [...procesados.values()].filter(n => n > 1).length, estadosProcesados: procesados.size,
    vistas: views, duracionS: r1((performance.now() - t0) / 1000),
  };
  console.log(JSON.stringify(res, null, process.env.JSON ? 0 : 1));
  ra.destroy(); rb.destroy(); a.close(); b.close(); if (pA) await pA.close(); if (pB) await pB.close(); await s.close();
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
