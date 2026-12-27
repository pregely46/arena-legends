/**
 * Prueba de carga y de red del servidor online (v0.8).
 *   npm run build:server && npx tsx tests/load.ts <jugadores> <segundos> [retardoMs] [jitterMs] [perdidaPct]
 * Arranca server/dist/index.cjs como proceso aparte (para medir CPU/memoria reales del servidor),
 * conecta N bots con el MISMO cliente de red y predictor del juego (parejas), y los hace pelear.
 * La «pérdida» se simula como en TCP/WebSocket: el paquete llega tarde (+250 ms de retransmisión), no se pierde.
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { Bot, sleep, until } from './helpers/onlineBot';
import { ClassId } from '../src/sim/config';
const CLASS_IDS: ClassId[] = ['warrior', 'mage', 'assassin', 'archer', 'barbarian', 'rogue'];

const N = Math.max(2, Number(process.argv[2] ?? 4) & ~1), SECS = Number(process.argv[3] ?? 20);
const DELAY = Number(process.argv[4] ?? 0), JITTER = Number(process.argv[5] ?? 0), LOSS = Number(process.argv[6] ?? 0);
// THROTTLE_PCT=10 emula la cuota de CPU de Render Free (≈0,1 CPU, ventanas de 100 ms de CFS): el servidor corre X ms y se detiene el resto de cada ventana
const THROTTLE = Number(process.env.THROTTLE_PCT ?? 0);
const PORT = 8900 + Math.floor(Math.random() * 90);

const cpuTicks = (pid: number): number => { const s = readFileSync(`/proc/${pid}/stat`, 'utf8'); const f = s.slice(s.lastIndexOf(')') + 2).split(' '); return Number(f[11]) + Number(f[12]); };
const pct = (a: number[], p: number): number => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]!; };

async function main(): Promise<void> {
  const child = spawn('node', ['server/dist/index.cjs'], { env: { ...process.env, PORT: String(PORT), NODE_ENV: 'development', LOG_LEVEL: 'silent', MAX_CONNECTIONS: '200', MAX_CONN_PER_IP: '100', MAX_CONCURRENT_MATCHES: '50', GUEST_COSMETICS: 'any' }, stdio: 'ignore' });
  const pid = child.pid!;
  let throttling = THROTTLE > 0 && THROTTLE < 100;
  const duty = (): void => {
    if (!throttling) return;
    try { process.kill(pid, 'SIGCONT'); } catch { return; }
    setTimeout(() => { if (!throttling) return; try { process.kill(pid, 'SIGSTOP'); } catch { return; } setTimeout(duty, 100 - THROTTLE); }, THROTTLE);
  };
  const base = `127.0.0.1:${PORT}`;
  for (let i = 0; i < 100; i++) { try { const r = await fetch(`http://${base}/health`); if (r.ok) break; } catch { /* aún arrancando */ } await sleep(100); }
  duty();
  const bots: Bot[] = [];
  const mk = (i: number): Bot => {
    const b = new Bot(`ws://${base}`, { name: `bot${i}`, seed: i + 1, delayMs: DELAY, jitterMs: JITTER });
    if (LOSS > 0) { const send = b.send.bind(b); b.send = m => { if (Math.random() * 100 < LOSS) setTimeout(() => send(m), 250); else send(m); }; }
    return b;
  };
  for (let i = 0; i < N; i++) { const b = mk(i); await b.connect(); bots.push(b); }
  for (let i = 0; i < N; i += 2) {
    const a = bots[i]!, b = bots[i + 1]!, ca = CLASS_IDS[i % 6]!, cb = CLASS_IDS[(i + 1) % 6]!;
    a.create(ca); await until(() => !!a.room); b.join(a.room!.code, cb); await until(() => b.room?.players.length === 2);
    a.ready(); b.ready();
  }
  const started = await until(() => bots.every(b => !!b.start), 15000);
  if (!started) { console.log('FALLO: no todas las partidas arrancaron'); child.kill(); process.exit(1); }
  await sleep(4000);                                   // cuenta atrás
  const c0 = cpuTicks(pid), t0 = Date.now(); const hz = 100;
  const tk0 = ((await (await fetch(`http://${base}/metrics`)).json()) as { ticks: number }).ticks;
  const rtts: number[] = []; let maxRss = 0; let mx: { avgTickUs: number; maxTickUs: number; maxLagMs: number; lagMs: number } | null = null;
  const samples = SECS; const asked = new Set<object>(); let rounds = 0; const done: { snaps: number; maxErr: number; sumErr: number; snapped: number }[] = [];
  for (let i = 0; i < samples; i++) {
    await sleep(1000);
    for (const b of bots) { if (b.net.rtt !== null) rtts.push(b.net.rtt); if (b.end && !asked.has(b.end)) { asked.add(b.end); rounds++; if (b.pred) done.push({ ...b.pred.stats }); b.send({ t: 'rematch', want: true }); } }   // sostiene la carga: cada partida terminada pide revancha
    const m = await (await fetch(`http://${base}/metrics`)).json() as { rssMb: number; avgTickUs: number; maxTickUs: number; maxLagMs: number; lagMs: number };
    maxRss = Math.max(maxRss, m.rssMb); mx = m;
  }
  const tkRate = (((await (await fetch(`http://${base}/metrics`)).json()) as { ticks: number }).ticks - tk0) / ((Date.now() - t0) / 1000);
  const cpu = (cpuTicks(pid) - c0) / hz / ((Date.now() - t0) / 1000) * 100;
  const hp = await (await fetch(`http://${base}/health`)).json() as { matches: number };
  const finished = Math.round(rounds / 2);
  const sec = (Date.now() - t0) / 1000;
  const bin = bots.reduce((s, b) => s + b.bytesIn, 0) / bots.length / sec / 1024, bout = bots.reduce((s, b) => s + b.bytesOut, 0) / bots.length / sec / 1024;
  const st = [...done, ...(bots.map(b => b.pred?.stats).filter(Boolean) as { snaps: number; maxErr: number; sumErr: number; snapped: number }[])];
  const errMed = st.reduce((a, x) => a + x.sumErr, 0) / Math.max(1, st.reduce((a, x) => a + x.snaps, 0));
  const err = bots.reduce((s, b) => s + b.errors.length, 0);
  console.log(JSON.stringify({ limiteCpuPct: THROTTLE || undefined, ticksPorSeg: Math.round(tkRate * 10) / 10, jugadores: N, partidas: N / 2, segundos: SECS, retardoMs: DELAY, jitterMs: JITTER, perdidaPct: LOSS,
    cpuServidorPct: Math.round(cpu * 10) / 10, rssMaxMb: maxRss, tickMedioUs: mx?.avgTickUs, tickMaxUs: mx?.maxTickUs, atrasoBucleMsMax: mx?.maxLagMs,
    rttMsP50: pct(rtts, 0.5), rttMsP95: pct(rtts, 0.95), rttEmuladoMs: pct(rtts, 0.5) + 2 * DELAY + JITTER / 2, snapsRecibidos: bots.reduce((a, b) => a + b.snaps, 0), errPosMedioPx: Math.round(errMed * 10) / 10, errPosMaxPx: Math.round(Math.max(0, ...st.map(x => x.maxErr))), correccionesBruscas: st.reduce((a, x) => a + x.snapped, 0), kbEntraPorJugador: Math.round(bin * 10) / 10, kbSalePorJugador: Math.round(bout * 10) / 10,
    partidasActivas: hp.matches, partidasTerminadasYReiniciadas: finished, errores: err }));
  throttling = false; try { process.kill(pid, 'SIGCONT'); } catch { /* */ }
  bots.forEach(b => b.close()); child.kill('SIGTERM'); await sleep(300); process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
