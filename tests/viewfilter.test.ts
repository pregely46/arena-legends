import test from 'node:test';
import assert from 'node:assert/strict';
import { PeerViewFilter, SMOOTH_T, parseSmoothMode, DEFAULT_FILTER, effectiveSmooth, autoT, AUTO } from '../src/net/viewfilter';
import { ARENA, useArena } from '../src/sim/config';
import { insideFloor, overlapsColumn } from '../src/sim/geometry';

const R = 24;
/** Mueve el destino con velocidad (vx, vy) durante `secs` a `fps` y devuelve la serie de salidas. */
function run(f: PeerViewFilter, x0: number, y0: number, vx: number, vy: number, secs: number, fps = 60): { tx: number; ty: number; x: number; y: number }[] {
  const out = []; const dt = 1 / fps;
  for (let i = 0; i <= Math.round(secs * fps); i++) {
    const tx = x0 + vx * i * dt, ty = y0 + vy * i * dt;
    const p = f.update(tx, ty, dt, 'normal', R); out.push({ tx, ty, x: p.x, y: p.y });
  }
  return out;
}

test('selector de estrategia: A por defecto, ?suav=b|c, mayúsculas, valores inválidos → A', () => {
  assert.equal(parseSmoothMode(''), 'a');
  assert.equal(parseSmoothMode('?netdebug=1'), 'a');
  assert.equal(parseSmoothMode('?suav=b'), 'b');
  assert.equal(parseSmoothMode('?x=1&suav=C'), 'c');
  assert.equal(parseSmoothMode('?suav=z'), 'a');
  assert.equal(parseSmoothMode('?suav='), 'a');
  assert.deepEqual([SMOOTH_T.a, SMOOTH_T.b, SMOOTH_T.c], [0, 0.12, 0.2]);
});

test('constante 0 (estrategia A): el filtro no hace nada', () => {
  const f = new PeerViewFilter(0);
  for (let i = 0; i < 50; i++) { const p = f.update(100 + i * 7, 50 - i, 1 / 60, 'normal', R); assert.equal(p.x, 100 + i * 7); assert.equal(p.y, 50 - i); }
  assert.equal(f.active, false);
});

test('en reposo converge al destino y no rebota (crítico: sin sobreimpulso)', () => {
  useArena('coliseum');
  const f = new PeerViewFilter(0.12); f.reset(600, 360);
  let maxOver = 0; let p = { x: 600, y: 360 };
  for (let i = 0; i < 120; i++) { p = f.update(660, 360, 1 / 60, 'normal', R); maxOver = Math.max(maxOver, p.x - 660); }
  assert.ok(maxOver < 0.5, `sobreimpulso ${maxOver}`);
  assert.ok(Math.abs(p.x - 660) < 0.05, `no converge: ${p.x}`);
});

test('a velocidad constante el retraso en régimen es ≈ v·T (acotado por maxLag)', () => {
  useArena('coliseum');
  for (const [T, v] of [[0.12, 250], [0.2, 250]] as const) {
    const f = new PeerViewFilter(T, { ...DEFAULT_FILTER, maxLag: 500 }); f.reset(300, 360);
    const s = run(f, 300, 360, v, 0, 1.5), l = s[s.length - 1]!;
    const lag = l.tx - l.x;
    assert.ok(Math.abs(lag - v * T) < v * T * 0.12, `T=${T} retraso ${lag.toFixed(1)} esperado ≈ ${v * T}`);
  }
  // con el tope por defecto el retraso nunca lo supera
  const f = new PeerViewFilter(0.2); f.reset(300, 360);
  for (const q of run(f, 300, 360, 500, 0, 1)) assert.ok(Math.hypot(q.tx - q.x, q.ty - q.y) <= Math.max(DEFAULT_FILTER.maxLag, 420 * 0.2) + 1e-6);
});

test('un salto del destino (teletransporte / corrección real) o un bypass reinician el filtro: sin arrastre', () => {
  useArena('coliseum');
  const f = new PeerViewFilter(0.2); f.reset(300, 360); run(f, 300, 360, 250, 0, 0.5);
  const r0 = f.resets;
  const p = f.update(900, 200, 1 / 60, 'normal', R);     // salto de > 110 px entre dos actualizaciones
  assert.equal(p.x, 900); assert.equal(p.y, 200); assert.equal(f.resets, r0 + 1); assert.equal(f.vx, 0);
  const q = f.update(950, 200, 1 / 60, 'snap', R);      // embestida / rodada: bypass
  assert.equal(q.x, 950); assert.equal(f.resets, r0 + 2);
});

test('no atraviesa columnas ni paredes aunque el recorrido real las rodee de cerca', () => {
  for (const id of ['coliseum', 'ruins', 'sanctuary'] as const) {
    useArena(id);
    for (const c of ARENA.columns) {
      const f = new PeerViewFilter(0.2), rr = c.r + R + 0.5;   // el destino rodea la columna pegado a ella (camino válido)
      f.reset(c.x + rr, c.y); let n = 0, worst = 0, pocket = false;
      for (let i = 0; i < 360; i++) {
        const a = (i / 60) * 2.2;        // ~2,2 rad/s: velocidad tangencial ≈ 250 px/s si rr ≈ 110
        const tx = c.x + Math.cos(a) * rr, ty = c.y + Math.sin(a) * rr;
        const p = f.update(tx, ty, 1 / 60, 'normal', R);
        if (!insideFloor(tx, ty, R) || overlapsColumn(tx, ty, R - 0.6)) { pocket = true; continue; }   // tramo inválido para un luchador real (bolsillo entre columna y pared)
        n++;
        const fl = ARENA.floor;
        let depth = Math.max(0, fl.x0 + R - p.x, p.x - (fl.x1 - R), fl.y0 + R - p.y, p.y - (fl.y1 - R));
        for (const k of ARENA.columns) depth = Math.max(depth, k.r + R - Math.hypot(p.x - k.x, p.y - k.y));
        worst = Math.max(worst, depth);
      }
      assert.ok(n > 60, 'el recorrido de prueba debe tener tramos válidos');
      // salvo en los bolsillos entre una columna y la pared (donde no cabe un luchador), la salida nunca penetra
      assert.ok(worst <= (pocket ? 8 : 0.01), `${id}: la salida penetró ${worst.toFixed(2)} px en una columna o pared`);
    }
    // paredes: destino pegado al borde
    const fl = ARENA.floor, f2 = new PeerViewFilter(0.2); f2.reset(fl.x0 + R + 1, 360);
    for (let i = 0; i < 60; i++) { const p = f2.update(fl.x0 + R + 1 - (i % 2), 360, 1 / 60, 'normal', R); assert.ok(p.x >= fl.x0 + R - 1e-6); }
  }
});

test('es estable con cuadros irregulares: mismo recorrido a 60 FPS y con cuadros de 16–60 ms (diferencia pequeña)', () => {
  useArena('coliseum');
  const path = (t: number): [number, number] => [400 + 200 * Math.sin(t * 1.3), 360 + 120 * Math.sin(t * 2.1)];
  const sim = (dts: number[]): { x: number; y: number } => {
    const f = new PeerViewFilter(0.12); let t = 0, p = { x: 0, y: 0 }; f.reset(...path(0));
    for (const dt of dts) { t += dt; const [tx, ty] = path(t); p = f.update(tx, ty, dt, 'normal', R); } return { x: p.x, y: p.y };
  };
  const reg = Array(180).fill(1 / 60) as number[], irr: number[] = []; let acc = 0, i = 0;
  while (acc < 3 - 1e-9) { const dt = [0.016, 0.024, 0.045, 0.02, 0.06, 0.03][i++ % 6]!; irr.push(Math.min(dt, 3 - acc)); acc += irr[irr.length - 1]!; }
  const a = sim(reg), b = sim(irr);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 25, `diferencia ${Math.hypot(a.x - b.x, a.y - b.y).toFixed(1)} px`);
});

test('dt inválido (0 o negativo) no rompe nada ni produce NaN', () => {
  const f = new PeerViewFilter(0.12); f.reset(10, 10);
  for (const dt of [0, -1, NaN]) { const p = f.update(20, 20, dt, 'normal', R); assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y)); }
});

test('habilidad de desplazamiento (modo fast): sin tirón al empezar ni arrastre al terminar', () => {
  useArena('coliseum');
  const f = new PeerViewFilter(0.2); f.reset(300, 360);
  for (let i = 0; i < 60; i++) f.update(300 + i * (250 / 60), 360, 1 / 60, 'normal', R);   // carrera previa: ya hay retraso ≈ v·T
  const lag0 = 300 + 59 * (250 / 60) - f.x; assert.ok(lag0 > 35, `retraso previo ${lag0}`);
  let x = 300 + 59 * (250 / 60), prevOut = f.x, maxStep = 0, lag = 0;
  for (let i = 0; i < 18; i++) {   // embestida de 0,3 s a 650 px/s
    x += 650 / 60; const o = f.update(x, 360, 1 / 60, 'fast', R); maxStep = Math.max(maxStep, o.x - prevOut); prevOut = o.x; lag = x - o.x;
  }
  assert.ok(maxStep < 650 / 60 * 1.6, `tirón de ${maxStep.toFixed(1)} px en un cuadro`);   // nunca más de ~1,6× lo que avanza el destino
  assert.ok(lag < lag0, `el retraso debe achicarse durante la embestida (${lag.toFixed(1)} < ${lag0.toFixed(1)})`);
  for (let i = 0; i < 60; i++) f.update(x, 360, 1 / 60, 'normal', R);                  // el rival se detiene
  assert.ok(Math.abs(x - f.x) < 0.5, 'tras detenerse converge sin arrastre');
});

test('modo snap (muerto, fin de partida, pausa): se dibuja exactamente el destino y cuenta un solo reinicio', () => {
  const f = new PeerViewFilter(0.2); f.reset(100, 100); const r0 = f.resets;
  for (let i = 0; i < 10; i++) { const p = f.update(100 + i, 100, 1 / 60, 'snap', R); assert.equal(p.x, 100 + i); }
  assert.equal(f.resets, r0 + 1);
});

test('notifyDisplacement: tras un evento de desplazamiento del rival el filtro usa la constante corta unos instantes y luego vuelve a la normal', () => {
  useArena('coliseum');
  const lagAfter = (notify: boolean): number => {
    const f = new PeerViewFilter(0.2); f.reset(300, 360);
    for (let i = 0; i < 60; i++) f.update(300 + i * (250 / 60), 360, 1 / 60, 'normal', R);
    let x = 300 + 59 * (250 / 60); if (notify) f.notifyDisplacement(0.45);
    for (let i = 0; i < 12; i++) { x += 600 / 60; f.update(x, 360, 1 / 60, 'normal', R); }   // 0,2 s a 600 px/s, el estado del rival ya viene corrigiéndose
    return x - f.x;
  };
  assert.ok(lagAfter(true) < lagAfter(false) - 8, `con aviso ${lagAfter(true).toFixed(1)} px, sin aviso ${lagAfter(false).toFixed(1)} px`);
  const f = new PeerViewFilter(0.2); f.reset(100, 100); f.notifyDisplacement(0.1);
  for (let i = 0; i < 12; i++) f.update(100, 100, 1 / 60, 'normal', R);   // 0,2 s > 0,1 s: ya no está en modo corto
  assert.equal((f as unknown as { fastLeft: number }).fastLeft <= 0, true);
});

test('clasificatoria: la estrategia efectiva es SIEMPRE A, aunque la URL pida otra; en privadas/casuales se respeta', () => {
  for (const q of ['?suav=b', '?suav=c', '?suav=auto', '?suav=d', '?x=1&suav=B']) {
    assert.equal(effectiveSmooth(q, 'ranked'), 'a', q);
    assert.notEqual(effectiveSmooth(q, 'private'), 'a', q);
    assert.notEqual(effectiveSmooth(q, 'casual'), 'a', q);
  }
  assert.equal(effectiveSmooth('', 'private'), 'a');
  assert.equal(parseSmoothMode('?suav=auto'), 'd'); assert.equal(parseSmoothMode('?suav=autom'), 'a'); assert.equal(parseSmoothMode('?suav=zz'), 'a');
});

test('estrategia D: autoT es 0 con red buena, crece de forma continua y monótona y satura en 120 ms', () => {
  assert.equal(autoT(null), 0); assert.equal(autoT(0), 0); assert.equal(autoT(AUTO.rttOff), 0); assert.equal(autoT(60), 0);
  let prev = 0; for (let r = 80; r <= 400; r += 5) { const t = autoT(r); assert.ok(t >= prev - 1e-12 && t <= AUTO.tFull + 1e-12, `${r}: ${t}`); assert.ok(t - prev < 0.0056, 'continuidad'); prev = t; }
  assert.ok(Math.abs(autoT(AUTO.rttFull) - AUTO.tFull) < 1e-9); assert.ok(Math.abs(autoT(300) - AUTO.tFull) < 1e-9);
});

test('estrategia D: cambiar la constante en marcha no produce tirones ni pasa de la posición destino', () => {
  const f = new PeerViewFilter(0); f.reset(300, 300);
  let px = 300, py = 300, maxStep = 0;
  for (let i = 0; i < 600; i++) {
    const rtt = 40 + (i / 600) * 260;   // el RTT medido sube de 40 a 300 ms mientras el rival corre
    f.setT(autoT(rtt));
    const tx = 300 + 220 * (i / 60), ty = 300;   // 220 px/s
    const p = f.update(tx, ty, 1 / 60, 'normal', R);
    maxStep = Math.max(maxStep, Math.hypot(p.x - px, p.y - py)); px = p.x; py = p.y;
    if (i < 590 && i % 60 === 0 && i > 0) assert.ok(p.x <= tx + 1e-6, 'nunca adelante del destino');
  }
  assert.ok(maxStep < 220 / 60 * 1.6, `paso máximo ${maxStep.toFixed(2)} px (a 220 px/s son ${(220 / 60).toFixed(2)} px/cuadro)`);
});
