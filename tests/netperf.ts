/**
 * Medición de la «sensación de traba» del modo online (v0.8.4). Con el MISMO cliente de red, predictor y OnlineRunner del juego.
 *   npx tsx tests/netperf.ts [msIda=110] [jitterMs=25] [segundos=30] [stallPct=0] [stallMs=0]
 * Variables: SNAPSHOT_EVERY (servidor), TAG (etiqueta del informe), JSON=1 (sólo JSON).
 * Servidor en el mismo proceso + proxy con latencia/jitter entre cada cliente y el servidor (ida y vuelta = 2 × msIda).
 * Dos jugadores «humanos» sintéticos: stick analógico con cambios de dirección cada 0,3–1,0 s (lo que más desvía la predicción).
 * NO mide el dibujado (no hay GPU/navegador aquí): ver tests/browser/netperf.py.
 */
import { startServer } from '../server/index';
import { loadConfig } from '../server/config';
import { startProxy } from './helpers/latproxy';
import { Bot, sleep, until } from './helpers/onlineBot';
import { OnlineRunner } from '../src/game/onlineRunner';
import { emptyInput, Input } from '../src/sim/match';
import { STICK } from '../src/net/protocol';

const [ONE, JIT, SECS, STALLP, STALLMS] = [110, 25, 30, 0, 0].map((d, i) => Number(process.argv[2 + i] ?? d));
const mem = (): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void } => { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } }; };

function human(seed: number): () => Input {
  let s = seed >>> 0; const rnd = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  let until = 0, mx = 0, my = 0; const t0 = Date.now();
  return () => {
    const t = (Date.now() - t0) / 1000;
    if (t >= until) { until = t + 0.3 + rnd() * 0.7; const a = rnd() < 0.2 ? null : rnd() * Math.PI * 2; const mag = 0.6 + rnd() * 0.4; mx = a === null ? 0 : Math.cos(a) * mag; my = a === null ? 0 : Math.sin(a) * mag; }
    const i = emptyInput(); i.mx = mx; i.my = my; return i;
  };
}

/** Teclado: ocho direcciones exactas, cambios cada 0,3–1,0 s (lo que haría el Chrome de escritorio con las flechas). */
function keys(seed: number): () => Input {
  const h = human(seed);
  return () => { const i = h(); i.mx = Math.abs(i.mx) < 0.4 ? 0 : Math.sign(i.mx); i.my = Math.abs(i.my) < 0.4 ? 0 : Math.sign(i.my); return i; };
}
/** Stick táctil «tembloroso»: el dedo queda cerca del límite entre dos direcciones y la lectura cruza el umbral ~9 veces por segundo. */
function wobble(seed: number): () => Input {
  let s = seed >>> 0; const rnd = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  let until = 0, base = 0, hold = 0, a = 0; const t0 = Date.now(), amp = Number(process.env.WOBBLE_DEG ?? 14) * Math.PI / 180;
  return () => {
    const t = (Date.now() - t0) / 1000;
    if (t >= until) { until = t + 0.6 + rnd() * 0.8; base = (Math.floor(rnd() * 8) + 0.5) * Math.PI / 4 + 0.07; }   // cerca del límite entre dos direcciones (≈ 23°, 68°…)
    if (t >= hold) { hold = t + 0.1 + rnd() * 0.02; a = base + (rnd() - 0.5) * 2 * amp; }
    const i = emptyInput(); i.mx = Math.cos(a) * 0.9; i.my = Math.sin(a) * 0.9; return i;
  };
}

async function main(): Promise<void> {
  const { cfg } = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', ...(process.env.SNAPSHOT_EVERY ? { SNAPSHOT_EVERY: process.env.SNAPSHOT_EVERY } : {}) } as NodeJS.ProcessEnv);
  const s = await startServer({ ...cfg, port: 0, host: '127.0.0.1' });
  const proxy = await startProxy(`ws://127.0.0.1:${s.port}`, { oneWayMs: ONE, jitterMs: JIT, stallPct: STALLP, stallMs: STALLMS });
  const a = new Bot(proxy.url, { name: 'Ana', seed: 1, kv: mem() }), b = new Bot(proxy.url, { name: 'Beto', seed: 2, kv: mem() });
  if (process.env.CAPS) for (const x of [a, b]) (x.net as unknown as { o: { caps?: number } }).o.caps = Number(process.env.CAPS);
  await a.connect(); await b.connect();
  a.create('warrior'); await until(() => !!a.room, 15000);
  b.join(a.room!.code, 'warrior'); await until(() => b.room?.players.length === 2, 15000);
  a.ready(); b.ready();
  if (!(await until(() => !!a.start && !!b.start, 20000))) throw new Error('la partida no arrancó');
  a.stop(); b.stop();
  if (process.env.SMOOTH) { const [tauMin, tauMax, tauPorMs, maxStep, snapAt] = process.env.SMOOTH.split(',').map(Number); for (const x of [a, b]) Object.assign((x.pred as unknown as { smooth: object }).smooth, { tauMin, tauMax, tauPorMs, maxStep, snapAt: snapAt ?? 220 }); }
  if (process.env.PEERSMOOTH === '0') for (const x of [a, b]) x.pred!.peerSmooth.minChanges = 1e9;
  if (process.env.HYST === '0') STICK.off = STICK.on;
  const ra = new OnlineRunner(a.pred!, a.net), rb = new OnlineRunner(b.pred!, b.net);
  const WOB = !!process.env.WOBBLE;
  const ia = WOB ? keys(11) : human(11), ib = WOB ? wobble(22) : human(22);
  let last = Date.now(), lastW = last, resetAt = Date.now() + 5000, done = false;
  // velocidad VISIBLE del rival en el cliente A (px/s entre cuadros): una carrera pareja da ≈ la velocidad del luchador; los «saltos» son cuadros con mucho más
  const vis: number[] = []; let pv: { x: number; y: number } | null = null;
  const timer = setInterval(() => {
    const n = Date.now(), dt = (n - last) / 1000; last = n;
    const w0 = performance.now();
    ra.advance(dt, ia()); rb.advance(dt, ib());
    const rv = a.pred!.core.fighters[1 - a.pred!.side]!, cx = rv.px + (rv.x - rv.px) * ra.alpha, cy = rv.py + (rv.y - rv.py) * ra.alpha;
    if (pv && n >= resetAt && dt > 0.005) vis.push(Math.hypot(cx - pv.x, cy - pv.y) / dt); pv = { x: cx, y: cy };
    const work = (performance.now() - w0) / 2;
    for (const net of [a.net, b.net]) net.metrics.onFrame(n - lastW, work, n);
    lastW = n;
    if (!done && n >= resetAt) { a.net.metrics.reset(); b.net.metrics.reset(); done = true; }
  }, 1000 / 60);
  await sleep(5000 + SECS * 1000);
  clearInterval(timer);
  const ended = a.pred!.core.state === 'ended';
  const out = { tag: process.env.TAG ?? '', cfg: { msIda: ONE, jitterMs: JIT, segundos: SECS, snapshotEvery: s.cfg.snapshotEvery, stallPct: STALLP, stallMs: STALLMS }, partidaTerminada: ended, rtt: a.net.rtt, clienteA: a.net.metrics.report(), velVisibleRival: (() => { const s = [...vis].sort((x, y) => x - y), q = (p: number): number => Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0); const sp = 275; return { n: s.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), sobre2x: Math.round(1000 * s.filter(v => v > 2 * sp).length / Math.max(1, s.length)) / 10 }; })(), clienteB: b.net.metrics.report(), servidor: s.metrics(), replays: a.pred!.stats };
  if (process.env.JSON) console.log(JSON.stringify(out)); else console.log(JSON.stringify(out, null, 1));
  ra.destroy(); rb.destroy(); a.close(); b.close(); await proxy.close(); await s.close();
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
