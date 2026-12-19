/**
 * Banco de COMBATE REAL del modo online (v0.8.7): mide, con servidor y clientes reales bajo latencia simulada, cuánto mejora la suavidad el filtro visual
 * del rival (A actual · B 120 ms · C 200 ms, el MISMO `PeerViewFilter` del juego aplicado cuadro a cuadro) SIN perder precisión competitiva.
 *   npx tsx tests/netcombat.ts <claseA> <claseB> <arena> <msIdaA> <jitA> <msIdaB> <jitB> [segundos=30]
 * Variables: COLUMN=1 (pelean alrededor de la columna central), RECONNECT=1 (se corta la conexión de B a mitad de la partida), FRAMEJ=A|B|AB (cuadros irregulares),
 *            TAG, JSON=1.
 * Los jugadores no son un humano sino un conductor que cambia de dirección cada 0,2–0,6 s (8 direcciones), ataca sin parar, usa todas las habilidades
 * (cargas, saltos, teletransportes, esquivas, definitiva) y, con COLUMN, rodea una columna.
 *
 * Qué se mide (por cada jugador como espectador del otro, y por estrategia A/B/C):
 *   · SUAVIDAD: % de cuadros con «salto espurio» = el rival se dibuja a > 2× la velocidad de carrera (550 px/s) mientras en el servidor NO se movía así.
 *   · PRECISIÓN de los golpes cuerpo a cuerpo propios: cada golpe que predice el cliente (evento `swing`) se empareja con el del servidor (misma habilidad, ≈ +ida).
 *     «Percibido» = al resolverse el golpe el rival, DIBUJADO, estaba dentro del alcance (alcance + radio) y sin columna en medio. Se compara con lo que confirmó el servidor:
 *     falso positivo = se veía al alcance pero el servidor lo falló; falso negativo = se veía fuera de alcance pero el servidor lo acertó.
 *   · PROYECTILES propios: distancia entre el punto de impacto predicho y el rival DIBUJADO (≤ radio + 6 px = «se ve el contacto»), y % confirmado por el servidor.
 *   · ARRASTRE tras teletransporte / carga / salto / rodada / interrupción del rival: distancia máxima entre lo dibujado y lo predicho en los 300 ms siguientes.
 *   · Eventos que el cliente NO había predicho y llegaron después con el estado del servidor («sorpresas»: golpes recibidos/propios).
 * NO mide dibujado ni FPS (no hay GPU) ni percepción humana.
 */
import { startServer } from '../server/index';
import { loadConfig } from '../server/config';
import { startProxy } from './helpers/latproxy';
import { Bot, sleep, until } from './helpers/onlineBot';
import { OnlineRunner } from '../src/game/onlineRunner';
import { emptyInput, Input, SimEvent } from '../src/sim/match';
import { ARENA, ARENAS, ClassId, SlotId } from '../src/sim/config';
import { PeerViewFilter, SMOOTH_T, peerMode, SmoothMode, autoT } from '../src/net/viewfilter';
import { segmentBlocked } from '../src/sim/geometry';

const [CA, CB, ARENA_ID] = [process.argv[2] ?? 'warrior', process.argv[3] ?? 'warrior', process.argv[4] ?? 'coliseum'] as [ClassId, ClassId, keyof typeof ARENAS];
const [ONE_A, JIT_A, ONE_B, JIT_B, SECS] = [125, 12, 125, 12, 30].map((d, i) => Number(process.argv[5 + i] ?? d));
const mem = (): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void } => { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } }; };
const rngOf = (seed: number): (() => number) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const pct = (a: number[], p: number): number => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]!; };
const mean = (a: number[]): number => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const r1 = (v: number): number => Math.round(v * 10) / 10;
type Mode = SmoothMode | 'i' | 'j';
const FMODES: SmoothMode[] = ['a', 'b', 'c', 'd'];   // d = filtro automático por RTT (v0.8.8): aquí la constante es fija por escenario porque el RTT simulado es constante            // las tres del filtro visual del juego (v0.8.7)
const MODES: Mode[] = ['a', 'b', 'c', 'd', 'i', 'j'];         // + estrategias de INTERPOLACIÓN de estados autoritativos del servidor (v0.8.8, experimental): i = retraso 100 ms, j = 60 ms
const INTERP_D: Record<'i' | 'j', number> = { i: 100, j: 60 };
const [STALL_PCT, STALL_MS] = (process.env.STALL ?? '0,0').split(',').map(Number) as [number, number];   // STALL=pct,ms: detención por mensaje (ráfaga de retransmisión TCP) para emular pérdida de paquetes

/** Conductor de combate: 8 direcciones, ataque continuo, todas las habilidades, opcionalmente alrededor de una columna. */
function driver(seed: number, who: () => OnlineRunner, melee: boolean): (dt: number) => Input {
  const rnd = rngOf(seed); let until = 0, mode = 'close', sgn = 1, first = true; const t0 = Date.now();
  const q = (x: number, y: number): [number, number] => { const m = Math.hypot(x, y) || 1; const nx = x / m, ny = y / m; return [Math.abs(nx) > 0.38 ? Math.sign(nx) : 0, Math.abs(ny) > 0.38 ? Math.sign(ny) : 0]; };
  const rate: Partial<Record<SlotId, number>> = { a1: 1.0, a2: 1.0, a3: 0.8, a4: 0.5, dodge: 0.9, ult: 0.25 };
  return dt => {
    const run = who(), p = run.pred, me = p.core.fighters[p.side]!, foe = p.core.fighters[1 - p.side]!;
    const t = (Date.now() - t0) / 1000, i = emptyInput();
    if (t >= until) {
      until = t + 0.2 + rnd() * 0.4; sgn = rnd() < 0.5 ? 1 : -1;
      const r = rnd(); mode = melee ? (r < 0.5 ? 'close' : r < 0.8 ? 'strafe' : 'back') : (r < 0.25 ? 'close' : r < 0.65 ? 'strafe' : 'back');
    }
    const dx = foe.x - me.x, dy = foe.y - me.y, d = Math.hypot(dx, dy);
    let vx = dx, vy = dy;
    if (process.env.COLUMN && ARENA.columns.length) {   // se pelea alrededor de la columna más cercana al centro
      const c = [...ARENA.columns].sort((a, b) => Math.hypot(a.x - 640, a.y - 360) - Math.hypot(b.x - 640, b.y - 360))[0]!;
      if (Math.hypot(me.x - c.x, me.y - c.y) > 190) { vx = c.x - me.x; vy = c.y - me.y; mode = 'close'; }
    }
    if (mode === 'strafe') { vx = -dy * sgn; vy = dx * sgn; } else if (mode === 'back' || (!melee && d < 190 && mode !== 'strafe')) { vx = -vx; vy = -vy; }
    const [mx, my] = q(vx, vy); i.mx = mx; i.my = my; i.basic = process.env.ABIL ? rnd() < 0.25 : true;   // ABIL=1: menos ataque básico sostenido para que las habilidades de desplazamiento (cargas, teletransportes, rodadas) se ejecuten de verdad
    if (first) { i.lockToggle = true; first = false; }
    const boost = process.env.ABIL ? 2.5 : 1;
    for (const k of Object.keys(rate) as SlotId[]) if (rnd() < (rate[k] ?? 0) * boost * dt) i.press[k] = true;
    return i;
  };
}

interface P { t: number; x: number; y: number }
interface Ev { t: number; e: SimEvent }
interface Sample { t: number; raw: P; disp: Record<Mode, P>; me: P }
interface Snap { ta: number; tk: number; x: number; y: number }   // estado autoritativo del rival: llegada (ms), tiempo del servidor (ms) y posición

async function main(): Promise<void> {
  const { cfg } = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent' } as NodeJS.ProcessEnv);
  const s = await startServer({ ...cfg, port: 0, host: '127.0.0.1' });
  const target = `ws://127.0.0.1:${s.port}`;
  const pA = await startProxy(target, { oneWayMs: ONE_A, jitterMs: JIT_A, stallPct: STALL_PCT, stallMs: STALL_MS }), pB = await startProxy(target, { oneWayMs: ONE_B, jitterMs: JIT_B, stallPct: STALL_PCT, stallMs: STALL_MS });
  const a = new Bot(pA.url, { name: 'Ana', seed: 1, kv: mem() }), b = new Bot(pB.url, { name: 'Beto', seed: 2, kv: mem() });
  await a.connect(); await b.connect();
  a.create(CA, ARENA_ID); await until(() => !!a.room, 15000);
  b.join(a.room!.code, CB); await until(() => b.room?.players.length === 2, 15000);
  a.ready(); b.ready();
  if (!(await until(() => !!a.start && !!b.start, 20000))) throw new Error('la partida no arrancó');
  a.detach(); b.detach();   // el OnlineRunner se encarga de los mensajes (si no, cada estado se procesaría dos veces)
  // servidor: verdad de ambos luchadores en cada tick y eventos que resuelve
  const host = [...s.hub.hosts][0]!; const truth: [P[], P[]] = [[], []]; const srvEv: Ev[] = [];
  const hq = host as unknown as { match: { fighters: { x: number; y: number }[]; drain(): SimEvent[] } };
  const tick0 = host.tick.bind(host), drain0 = hq.match.drain.bind(hq.match);
  hq.match.drain = (): SimEvent[] => { const ev = drain0(); const t = performance.now(); for (const e of ev) srvEv.push({ t, e }); return ev; };
  host.tick = (now?: number): void => { tick0(now); const t = performance.now(); for (const k of [0, 1]) { const f = hq.match.fighters[k]!; truth[k]!.push({ t, x: f.x, y: f.y }); } };
  if (process.env.PUREREPLAY) for (const bot of [a, b]) (bot.pred as unknown as { smooth: { snapAt: number } }).smooth.snapAt = 0;   // snapAt 0: cada corrección se aplica entera y de golpe (el estado predictivo queda = replay puro del servidor)
  const ra = new OnlineRunner(a.pred!, a.net), rb = new OnlineRunner(b.pred!, b.net);
  type V = { name: string; bot: Bot; run: OnlineRunner; one: number; rival: number; filt: Record<SmoothMode, PeerViewFilter>; epoch: number; samples: Sample[]; step: Ev[]; late: Ev[]; reconn: number; snaps: Snap[] };
  const mk = (name: string, bot: Bot, run: OnlineRunner, one: number): V => ({ name, bot, run, one, rival: 1 - bot.pred!.side, filt: { a: new PeerViewFilter(0), b: new PeerViewFilter(SMOOTH_T.b), c: new PeerViewFilter(SMOOTH_T.c), d: new PeerViewFilter(autoT(2 * one)) }, epoch: 0, samples: [], step: [], late: [], reconn: 0, snaps: [] });
  const VS = [mk('A_ve_a_B', a, ra, ONE_A), mk('B_ve_a_A', b, rb, ONE_B)];
  for (const v of VS) {   // eventos PREDICHOS (los que salen de step) vs TARDÍOS (los que trae el estado del servidor y no se habían predicho)
    const p = v.bot.pred!, st0 = p.step.bind(p), sn0 = p.onSnapshot.bind(p);
    p.step = (i): SimEvent[] => { const ev = st0(i); const t = performance.now(); for (const e of ev) v.step.push({ t, e }); return ev; };
    p.onSnapshot = (m): SimEvent[] => { const ev = sn0(m); const t = performance.now(); for (const e of ev) v.late.push({ t, e }); return ev; };
    const imp0 = p.core.importState.bind(p.core);   // posición AUTORITATIVA del rival tal como llega (antes de rehacer los pasos pendientes): materia prima de la interpolación
    p.core.importState = (st): void => { imp0(st); const f = p.core.fighters[v.rival]!; v.snaps.push({ ta: performance.now(), tk: p.lastK * (1000 / 60), x: f.x, y: f.y }); if (v.snaps.length > 400) v.snaps.splice(0, 200); };
  }
  /** Posición del rival interpolada entre estados autoritativos con retraso `d` ms (sin extrapolar: si el estado se atrasa, se mantiene el último). Reloj del servidor = llegada − percentil 10 del desfase reciente. */
  const interpAt = (v: V, now: number, d: number): P | null => {
    const S = v.snaps; if (S.length < 2) return null;
    const recent = S.slice(-40).map(q => q.ta - q.tk).sort((x, y) => x - y); const off = recent[Math.floor(recent.length * 0.1)]!;
    const rt = now - off - d; if (rt <= S[0]!.tk) return { t: now, x: S[0]!.x, y: S[0]!.y };
    let hi = S.length - 1; if (rt >= S[hi]!.tk) return { t: now, x: S[hi]!.x, y: S[hi]!.y };
    let lo = 0; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m]!.tk <= rt) lo = m; else hi = m; }
    const a = S[lo]!, b = S[hi]!, k = b.tk === a.tk ? 0 : (rt - a.tk) / (b.tk - a.tk); return { t: now, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  };
  const drv = [driver(11, () => ra, !['mage', 'archer'].includes(CA)), driver(22, () => rb, !['mage', 'archer'].includes(CB))];
  const resetAt = performance.now() + 4000; let running = true;
  const rnd = rngOf(99), fj = process.env.FRAMEJ ?? '';
  const period = (irr: boolean): number => { if (!irr) return 1000 / 60; const r = rnd(); return r < 0.75 ? 20 + rnd() * 8 : r < 0.95 ? 30 + rnd() * 15 : 45 + rnd() * 15; };
  const loop = (v: V, k: number, irr: boolean): void => {
    let last = Date.now();
    const frame = (): void => {
      if (!running) return;
      const n = Date.now(), dt = (n - last) / 1000; last = n;
      v.run.advance(dt, drv[k]!(dt));
      for (const arr of [v.step, v.late]) { const from = arr === v.step ? 'ps' : 'pl'; const ptr = v as unknown as Record<string, number>; for (let n2 = ptr[from] ?? 0; n2 < arr.length; n2++) { const e = arr[n2]!.e; if (e.who === v.rival && (e.type === 'dash' || e.type === 'roll' || e.type === 'blink')) for (const m of FMODES) v.filt[m].notifyDisplacement(); } ptr[from] = arr.length; }
      const now = performance.now(), core = v.bot.pred!.core, rv = core.fighters[v.rival]!, me = core.fighters[v.bot.pred!.side]!;
      if (now >= resetAt) {
        const al = v.run.alpha, raw = { t: now, x: rv.px + (rv.x - rv.px) * al, y: rv.py + (rv.y - rv.py) * al };
        if (v.run.epoch !== v.epoch) { v.epoch = v.run.epoch; v.reconn++; v.snaps.length = 0; for (const m of FMODES) v.filt[m].reset(raw.x, raw.y); }
        const pm = peerMode(rv, core.state === 'ended', false);
        const disp = {} as Record<Mode, P>;
        for (const m of FMODES) { const o = v.filt[m].update(raw.x, raw.y, Math.max(0.001, dt), pm, rv.cls.radius); disp[m] = { t: now, x: o.x, y: o.y }; }
        for (const m of ['i', 'j'] as const) disp[m] = interpAt(v, now, INTERP_D[m]) ?? { t: now, x: raw.x, y: raw.y };
        v.samples.push({ t: now, raw, disp, me: { t: now, x: me.px + (me.x - me.px) * al, y: me.py + (me.y - me.py) * al } });
      }
      setTimeout(frame, period(irr));
    };
    setTimeout(frame, 5);
  };
  loop(VS[0]!, 0, fj.includes('A')); loop(VS[1]!, 1, fj.includes('B'));
  const t0 = performance.now();
  if (process.env.RECONNECT) setTimeout(() => { VS[1]!.bot.net.drop(); }, 4000 + (SECS * 1000) / 2);
  await sleep(4000 + SECS * 1000);
  running = false; await sleep(100);

  const lookup = (k: number, t: number): P | null => {
    const tr = truth[k]!; let lo = 0, hi = tr.length - 1; if (!hi || t < tr[0]!.t || t > tr[hi]!.t) return null;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr[m]!.t <= t) lo = m; else hi = m; }
    const p = tr[lo]!, q = tr[hi]!, kk = q.t === p.t ? 0 : (t - p.t) / (q.t - p.t); return { t, x: p.x + (q.x - p.x) * kk, y: p.y + (q.y - p.y) * kk };
  };
  const nearest = (v: V, t: number): Sample | null => { const S = v.samples; let lo = 0, hi = S.length - 1; if (hi < 0) return null; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m]!.t <= t) lo = m; else hi = m; } return Math.abs(S[lo]!.t - t) <= Math.abs(S[hi]!.t - t) ? S[lo]! : S[hi]!; };
  const truthSpeed = (k: number, t: number): number => { const p = lookup(k, t - 40), q = lookup(k, t + 40); return p && q ? Math.hypot(q.x - p.x, q.y - p.y) / 0.08 : 0; };

  const out: Record<string, unknown> = {};
  for (const v of VS) {
    const side = v.bot.pred!.side, rival = v.rival, res: Record<string, unknown> = {};
    const myDef = (slot: SlotId): { range: number } => ({ range: (v.bot.pred!.core.fighters[side]!.cls.abilities[slot] as { range?: number }).range ?? 0 });
    // eventos del servidor / predichos propios
    const swSrv = srvEv.filter(x => x.e.type === 'swing' && x.e.who === side), swCli = v.step.filter(x => x.e.type === 'swing' && x.e.who === side && x.t >= resetAt);
    const phSrv = srvEv.filter(x => x.e.type === 'projHit' && x.e.who === side), phCli = v.step.filter(x => x.e.type === 'projHit' && x.e.who === side && x.t >= resetAt);
    // emparejar por orden y habilidad, con la ida como diferencia de tiempo esperada
    const pair = <T extends Ev>(cli: T[], srv: T[], tol: number): [T, T | null][] => {
      const used = new Set<number>(); return cli.map(c => {
        let best = -1, bd = tol; srv.forEach((x, j) => { if (used.has(j) || x.e.slot !== c.e.slot || x.e.fx !== c.e.fx) return; const d = Math.abs(x.t - (c.t + v.one)); if (d < bd) { bd = d; best = j; } });
        if (best >= 0) used.add(best); return [c, best >= 0 ? srv[best]! : null];
      });
    };
    const prs = pair(swCli, swSrv, 450);
    for (const m of MODES) {
      const sm = v.samples; const spd: number[] = [], eArr: number[] = [], eSim: number[] = [];
      let spur = 0, nsp = 0;
      for (let i = 1; i < sm.length; i++) {
        const p = sm[i - 1]!, q = sm[i]!, dt = (q.t - p.t) / 1000; if (dt <= 0.005) continue;
        const sp = Math.hypot(q.disp[m].x - p.disp[m].x, q.disp[m].y - p.disp[m].y) / dt; spd.push(sp); nsp++;
        if (sp > 550 && truthSpeed(rival, q.t) < 350) spur++;
        const ta = lookup(rival, q.t + v.one); if (ta) eArr.push(Math.hypot(q.disp[m].x - ta.x, q.disp[m].y - ta.y));
        eSim.push(Math.hypot(q.disp[m].x - q.raw.x, q.disp[m].y - q.raw.y));
      }
      // golpes cuerpo a cuerpo
      let n = 0, srvHit = 0, perc = 0, fp = 0, fn = 0, simHit = 0, simVsSrv = 0; const gap: number[] = [];
      for (const [c, sv] of prs) {
        if (!sv) continue; n++;
        const smp = nearest(v, c.t); if (!smp) continue;
        const reach = (c.e.radius ?? myDef(c.e.slot as SlotId).range) + v.bot.pred!.core.fighters[rival]!.cls.radius;
        const d = Math.hypot(smp.disp[m].x - smp.me.x, smp.disp[m].y - smp.me.y);
        const seen = d <= reach && !segmentBlocked(smp.me.x, smp.me.y, smp.disp[m].x, smp.disp[m].y, 0);
        const srvL = sv.e.n === 1, cliL = c.e.n === 1;
        gap.push(Math.hypot(smp.disp[m].x - smp.raw.x, smp.disp[m].y - smp.raw.y));
        if (srvL) srvHit++; if (cliL) simHit++; if (cliL === srvL) simVsSrv++;
        if (seen) perc++; if (seen && !srvL) fp++; if (!seen && srvL) fn++;
      }
      // proyectiles propios que el cliente predijo que daban en el rival
      const pp = pair(phCli, phSrv, 600); const pgap: number[] = []; let pconf = 0, pcontact = 0;
      for (const [c, sv] of pp) {
        const smp = nearest(v, c.t); if (!smp) continue; const g = Math.hypot(smp.disp[m].x - c.e.x!, smp.disp[m].y - c.e.y!); pgap.push(g);
        if (sv) pconf++; if (g <= v.bot.pred!.core.fighters[rival]!.cls.radius + 6) pcontact++;
      }
      // arrastre tras eventos del rival que mueven de golpe
      const dragBy: Record<string, number[]> = {};
      // las habilidades del rival NO se predicen (el cliente solo predice su movimiento): llegan como eventos «tardíos» con el estado del servidor
      for (const x of [...v.step, ...v.late].filter(y => y.t >= resetAt && ((['blink', 'dash', 'roll'].includes(y.e.type) && y.e.who === rival) || (y.e.type === 'interrupted' && y.e.target === rival)))) {
        let mx = 0; for (const smp of v.samples) if (smp.t >= x.t && smp.t <= x.t + 300) mx = Math.max(mx, Math.hypot(smp.disp[m].x - smp.raw.x, smp.disp[m].y - smp.raw.y));
        (dragBy[x.e.type] ??= []).push(mx);
      }
      (res as Record<string, unknown>)[m] = {
        suavidad: { saltosEspuriosPct: r1(100 * spur / Math.max(1, nsp)), velP99: Math.round(pct(spd, 0.99)), velMax: Math.round(Math.max(0, ...spd)) },
        distancias: { alRivalPredichoMedia: r1(mean(eSim)), alRivalPredichoP95: r1(pct(eSim, 0.95)), aLaVerdadAlLlegarMiAccionMedia: r1(mean(eArr)), aLaVerdadAlLlegarMiAccionP95: r1(pct(eArr, 0.95)) },
        golpesCuerpoACuerpo: { emparejados: n, servidorAcierta: srvHit, clientePredice: simHit, clienteVsServidorCoincide: n ? r1(100 * simVsSrv / n) : null, seVeAlAlcance: perc, falsosPositivosVisuales: fp, falsosNegativosVisuales: fn, falsosPositivosPctDeLoQueSeVe: perc ? r1(100 * fp / perc) : null, falsosNegativosPctDeAciertosServidor: srvHit ? r1(100 * fn / srvHit) : null, separacionDibujadoVsHitTestMedia: r1(mean(gap)) },
        proyectiles: { predichosSobreRival: pp.length, confirmadosServidor: pconf, seVeContactoPct: pp.length ? r1(100 * pcontact / pp.length) : null, distanciaImpactoARivalDibujadoMedia: r1(mean(pgap)), p95: r1(pct(pgap, 0.95)) },
        arrastreTras300ms: Object.fromEntries(Object.entries(dragBy).map(([k, a]) => [k, { n: a.length, media: r1(mean(a)), max: r1(Math.max(...a)) }])),
        reiniciosDelFiltro: m === 'i' || m === 'j' ? 0 : v.filt[m].resets,
      };
    }
    const lateHits = v.late.filter(x => x.e.type === 'hit' && x.t >= resetAt);
    out[v.name] = {
      estrategias: res,
      sorpresas: { golpesTardiosRecibidos: lateHits.filter(x => x.e.target === side).length, golpesTardiosPropios: lateHits.filter(x => x.e.who === side).length, eventosTardiosTotal: v.late.filter(x => x.t >= resetAt).length },
      reconexiones: v.reconn, cuadros: v.samples.length,
    };
  }
  // CONTRAFACTUAL de compensación de latencia en el servidor (no implementada en el juego): si el servidor evaluara cada golpe contra la posición del objetivo
  // «rebobinada» L = min(RTT del atacante + retraso de interpolación 100 ms, tope), ¿cuántos golpes cambiarían y cuán lejos estaba el objetivo (de verdad, en ese instante)?
  const comp: Record<string, unknown> = {};
  const oneOf = [VS[0]!.bot.pred!.side === 0 ? ONE_A : ONE_B, VS[0]!.bot.pred!.side === 0 ? ONE_B : ONE_A];   // ida de cada lado
  for (const cap of [100, 200, 350]) {
    let n = 0, now = 0, cmp = 0, gained = 0, lost = 0; const phantom: number[] = [];
    for (const x of srvEv) {
      if (x.e.type !== 'swing' || x.t < resetAt || x.e.who === undefined || !x.e.slot) continue;
      const who = x.e.who, tg = 1 - who, f = hq.match.fighters[who]! as unknown as { cls: { radius: number; abilities: Record<string, { range?: number }> } };
      const rng = x.e.radius ?? f.cls.abilities[x.e.slot]?.range ?? 0; if (!rng) continue;
      const reach = rng + (hq.match.fighters[tg]! as unknown as { cls: { radius: number } }).cls.radius;
      const L = Math.min(2 * oneOf[who]! + 100, cap), at = lookup(who, x.t), tn = lookup(tg, x.t), tb = lookup(tg, x.t - L); if (!at || !tn || !tb) continue;
      n++; const hitNow = x.e.n === 1, hitComp = Math.hypot(tb.x - at.x, tb.y - at.y) <= reach && !segmentBlocked(at.x, at.y, tb.x, tb.y, 0);
      if (hitNow) now++; if (hitComp) cmp++; if (hitComp && !hitNow) { gained++; phantom.push(Math.max(0, Math.hypot(tn.x - at.x, tn.y - at.y) - reach)); } if (hitNow && !hitComp) lost++;
    }
    comp[`tope${cap}ms`] = { golpesEvaluados: n, aciertosReglaActual: now, aciertosConCompensacion: cmp, ganados: gained, perdidos: lost, victimaFueraDeAlcanceAlRecibirlo_px: { media: r1(mean(phantom)), p95: r1(pct(phantom, 0.95)) } };
  }
  const swAll = srvEv.filter(x => x.e.type === 'swing').length, hitAll = srvEv.filter(x => x.e.type === 'hit').length;
  const resu = {
    tag: process.env.TAG ?? '', escenario: { claseA: CA, claseB: CB, arena: ARENA_ID, idaA: ONE_A, jitA: JIT_A, idaB: ONE_B, jitB: JIT_B, segundos: SECS, columnas: !!process.env.COLUMN, habilidades: !!process.env.ABIL, replayPuro: !!process.env.PUREREPLAY, reconexion: !!process.env.RECONNECT, cuadrosIrregulares: fj || 'ninguno' },
    eventosServidorPorTipo: Object.fromEntries([...new Set(srvEv.map(x => x.e.type))].sort().map(k => [k, srvEv.filter(x => x.e.type === k).length])),
    servidor: { golpesCuerpoACuerpo: swAll, golpesConfirmados: hitAll, tickMedioUs: s.metrics().avgTickUs, tardias: s.metrics().clock.late, partidaTerminada: !!hq.match && host.match.state === 'ended' },
    compensacionDeLatenciaContrafactual: comp, vistas: out, duracionS: r1((performance.now() - t0) / 1000),
  };
  if (process.env.SERIES) {   // depuración: serie por cuadro (t ms, predicho x,y, dibujado B x,y, verdad x,y del rival, yo x,y) de cada espectador
    const fs = await import('node:fs');
    fs.writeFileSync(process.env.SERIES, JSON.stringify(VS.map(v => v.samples.map(q => { const tr = lookup(v.rival, q.t); return [Math.round(q.t - t0), Math.round(q.raw.x), Math.round(q.raw.y), Math.round(q.disp.b.x), Math.round(q.disp.b.y), tr ? Math.round(tr.x) : null, tr ? Math.round(tr.y) : null, Math.round(q.me.x), Math.round(q.me.y)]; }))));
  }
  console.log(JSON.stringify(resu, null, process.env.JSON ? 0 : 1));
  ra.destroy(); rb.destroy(); a.close(); b.close(); await pA.close(); await pB.close(); await s.close();
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
