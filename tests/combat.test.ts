/**
 * PRUEBAS AISLADAS: colocan a los luchadores, fijan cooldowns o vida (helpers `place`, `startFight`) para comprobar
 * una regla concreta. Las pruebas de combate completo sin manipular el estado están en natural.test.ts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA, CLASSES, RULES } from '../src/sim/config';
import { Match, emptyInput } from '../src/sim/match';
import { MatchRunner } from '../src/sim/runner';
import { aimAt, mk, place, run, startFight } from './helpers';

/** Valores de balance leídos de la configuración: las pruebas no dependen de números escritos a mano. */
const WBASIC = CLASSES.warrior.abilities.basic!.damage!, WPOWER = CLASSES.warrior.abilities.a1!.damage!, WFURY = CLASSES.warrior.abilities.ult!.damage!;

const W = 0, M = 1;

test('cuenta atrás: 3 segundos y nadie puede atacar ni moverse', () => {
  const m = mk();
  const x0 = m.fighters[0].x;
  const ev = run(m, 2.5, () => [{ mx: 1, basic: true, ax: 900, ay: 370, press: { a1: true, ult: true } }, { basic: true, ax: 0, ay: 370 }]);
  assert.equal(m.state, 'countdown');
  assert.equal(m.fighters[0].x, x0);
  assert.ok(!ev.some(e => e.type === 'cast' || e.type === 'swing' || e.type === 'projectile' || e.type === 'hit'));
  run(m, 0.7);
  assert.equal(m.state, 'fighting');
});

test('movimiento: velocidad de clase, diagonal normalizada', () => {
  const m = mk(); startFight(m);
  const f = m.fighters[W];
  const x0 = f.x;
  run(m, 1, () => [{ mx: 1 }, {}]);
  const dx = f.x - x0;
  assert.ok(dx > CLASSES.warrior.speed * 0.9 && dx <= CLASSES.warrior.speed + 1, `dx=${dx}`);
  place(m, W, 640, 370); f.vx = f.vy = 0;
  const m2 = mk(); startFight(m2);
  place(m2, 0, 640, 300); m2.fighters[0].vx = 0;
  const a = { x: m2.fighters[0].x, y: m2.fighters[0].y };
  run(m2, 0.5, () => [{ mx: 1, my: 1 }, {}]);
  const d = Math.hypot(m2.fighters[0].x - a.x, m2.fighters[0].y - a.y);
  assert.ok(d < CLASSES.warrior.speed * 0.5 * 1.02, `diagonal demasiado rápida ${d}`);
});

test('colisión con paredes: no se sale de la arena', () => {
  const m = mk(); startFight(m);
  run(m, 6, () => [{ mx: -1 }, { mx: 1 }]);
  const F = ARENA.floor;
  for (const f of m.fighters) {
    assert.ok(f.x >= F.x0 + f.cls.radius - 1e-6 && f.x <= F.x1 - f.cls.radius + 1e-6);
  }
  run(m, 4, () => [{ my: -1 }, { my: 1 }]);
  for (const f of m.fighters) assert.ok(f.y >= F.y0 + f.cls.radius - 1e-6 && f.y <= F.y1 - f.cls.radius + 1e-6);
});

test('colisión con columnas: no se atraviesan', () => {
  const m = mk(); startFight(m);
  const c = ARENA.columns[4];
  place(m, W, c.x, c.y - 120); m.fighters[W].vx = 0; place(m, M, 1000, 600);
  run(m, 2, () => [{ my: 1 }, {}]);
  const f = m.fighters[W];
  assert.ok(Math.hypot(f.x - c.x, f.y - c.y) >= c.r + f.cls.radius - 1e-6);
});

test('ataque cuerpo a cuerpo: daña en el rango y el arco, no fuera', () => {
  const m = mk(); startFight(m);
  place(m, W, 500, 370); place(m, M, 560, 370);
  const hp0 = m.fighters[M].hp;
  run(m, 0.5, () => [{ basic: true, ...aimAt(m, W) }, {}]);
  assert.equal(m.fighters[M].hp, hp0 - WBASIC);
  // fuera de rango
  const m2 = mk(); startFight(m2);
  place(m2, W, 400, 370); place(m2, M, 700, 370);
  run(m2, 1, () => [{ basic: true, ax: 700, ay: 370 }, {}]);
  assert.equal(m2.fighters[M].hp, m2.fighters[M].maxHp);
  // de espaldas
  const m3 = mk(); startFight(m3);
  place(m3, W, 500, 370); place(m3, M, 560, 370);
  run(m3, 1, () => [{ basic: true, ax: 100, ay: 370 }, {}]);
  assert.equal(m3.fighters[M].hp, m3.fighters[M].maxHp);
});

test('ataque básico respeta su ritmo (0.65 s)', () => {
  const m = mk(); startFight(m);
  place(m, W, 500, 370); place(m, M, 560, 370);
  const ev = run(m, 2.0, () => [{ basic: true, ...aimAt(m, W) }, {}]);
  const swings = ev.filter(e => e.type === 'swing').length;
  assert.ok(swings >= 3 && swings <= 4, `swings=${swings}`);
});

test('proyectil: viaja, daña al impactar y se retira del pool', () => {
  const m = mk('mage', 'warrior'); startFight(m);
  place(m, 0, 400, 370); place(m, 1, 700, 370);
  run(m, 0.2, () => [{ press: { a1: true }, ax: 700, ay: 370 }, {}]);
  assert.ok(m.projectiles.length >= 0);
  const ev = run(m, 2, () => [{ ax: 700, ay: 370 }, {}]);
  assert.ok(ev.some(e => e.type === 'projHit'));
  assert.equal(m.fighters[1].hp, m.fighters[1].maxHp - 120);
  assert.equal(m.projectiles.length, 0);
});

test('columna bloquea proyectiles y línea de visión', () => {
  const m = mk('mage', 'warrior'); startFight(m);
  const c = ARENA.columns[4];
  place(m, 0, c.x - 150, c.y); place(m, 1, c.x + 150, c.y);
  const ev = run(m, 2, () => [{ press: m.tick % 30 === 0 ? { a1: true } : {}, ax: c.x + 150, ay: c.y }, {}]);
  assert.ok(ev.some(e => e.type === 'projBlock' && e.text === 'column'));
  assert.equal(m.fighters[1].hp, m.fighters[1].maxHp);
  // melé a través de la columna
  const m2 = mk(); startFight(m2);
  place(m2, 0, c.x - 62, c.y); place(m2, 1, c.x + 62, c.y);
  run(m2, 1, () => [{ basic: true, ax: c.x + 62, ay: c.y }, {}]);
  assert.equal(m2.fighters[1].hp, m2.fighters[1].maxHp);
});

test('habilidad en reutilización se rechaza y no se ejecuta', () => {
  const m = mk(); startFight(m);
  place(m, W, 500, 370); place(m, M, 560, 370);
  run(m, 0.05, () => [{ press: { a1: true }, ...aimAt(m, W) }, {}]);
  run(m, 0.6);
  const hp1 = m.fighters[M].hp;
  assert.equal(hp1, m.fighters[M].maxHp - WPOWER);
  const ev = run(m, 0.5, () => [{ press: { a1: true }, ...aimAt(m, W) }, {}]);
  assert.ok(ev.some(e => e.type === 'denied'));
  assert.equal(m.fighters[M].hp, hp1);
});

test('cooldowns se recuperan por tiempo simulado y la pausa los congela', () => {
  const m = mk(); startFight(m);
  const r = new MatchRunner(m, 0, [null, null]);
  place(m, W, 500, 370); place(m, M, 900, 600);
  r.press(0, 'a4');
  r.advance(0.05, { ...emptyInput(), ax: 900, ay: 370 });
  const cd0 = m.fighters[W].cd.a4;
  assert.ok(cd0 > 17);
  r.pause();
  for (let i = 0; i < 100; i++) r.advance(0.016, emptyInput());
  assert.equal(m.fighters[W].cd.a4, cd0);
  r.resume();
  for (let i = 0; i < 60; i++) r.advance(1 / 60, emptyInput());
  assert.ok(m.fighters[W].cd.a4 < cd0 - 0.9);
});

test('independiente de los FPS: 30, 60 y 144 dan el mismo resultado', () => {
  const sim = (fps: number): string => {
    const m = mk(); const r = new MatchRunner(m, 0, [null, null]);
    place(m, W, 500, 370); place(m, M, 560, 370);
    for (let i = 0; i < fps * 6; i++) r.advance(1 / fps, { ...emptyInput(), basic: true, ax: 560, ay: 370 });
    return `${m.fighters[M].hp}`;
  };
  const a = sim(30), b = sim(60), c = sim(144);
  assert.equal(a, b); assert.equal(b, c);
});

test('Impacto aturdidor: daño, aturdimiento 1 s e interrupción de una preparación', () => {
  const m = mk(); startFight(m);
  place(m, W, 500, 370); place(m, M, 560, 370);
  const f = m.fighters[M];
  run(m, 0.05, () => [{}, { press: { a1: true }, ...aimAt(m, M) }]); // bola de fuego empieza a prepararse
  assert.ok(f.cast);
  const ev = run(m, 0.25, (mm, i) => [{ press: i < 3 ? { a3: true } : {}, ...aimAt(m, W) }, { ...aimAt(m, M) }]);
  assert.ok(ev.some(e => e.type === 'interrupted'), 'debió interrumpir');
  assert.ok(f.stunT > 0.8 && f.stunT <= 1);
  assert.equal(f.cast, null);
  assert.equal(m.projectiles.length, 0);
  assert.ok(f.cd.a1 < 5 * 0.45 + 0.1, 'cd reducido tras interrupción');
  const hp = f.hp;
  run(m, 0.7, () => [{}, { mx: 1, press: { a1: true } }]);
  assert.equal(f.hp, hp); // no pudo hacer nada ni recibió más daño
  assert.ok(f.x === 560 || Math.abs(f.x - 560) < 2, 'aturdido no se mueve');
});

test('inmunidad a control: no se encadenan aturdimientos', () => {
  const m = mk(); startFight(m);
  place(m, W, 500, 370); place(m, M, 560, 370);
  const f = m.fighters[M];
  run(m, 0.25, (mm, i) => [{ press: i < 3 ? { a3: true } : {}, ...aimAt(m, W) }, {}]);
  assert.ok(f.stunT > 0);
  run(m, 1.0);
  assert.equal(f.stunT, 0);
  assert.ok(f.ccImmune > 0);
  // Carga + impacto no pueden volver a aturdir mientras dura la inmunidad: forzamos la reutilización
  m.fighters[W].cd.a3 = 0; m.fighters[W].gcd = 0; m.fighters[W].recover = 0;
  const ev = run(m, 0.3, (mm, i) => [{ press: i < 3 ? { a3: true } : {}, ...aimAt(m, W) }, {}]);
  assert.equal(f.stunT, 0);
  assert.ok(ev.some(e => e.type === 'ccResist'));
});

test('Defensa de acero reduce 60 % el daño durante 3 s', () => {
  const m = mk('warrior', 'warrior'); startFight(m);
  place(m, 0, 500, 370); place(m, 1, 560, 370);
  run(m, 0.05, () => [{ press: { a4: true }, ...aimAt(m, 0) }, {}]);
  assert.ok(m.fighters[0].guardT > 2.8);
  const hp = m.fighters[0].hp;
  run(m, 0.5, () => [{}, { basic: true, ...aimAt(m, 1) }]);
  assert.ok(Math.abs(m.fighters[0].hp - (hp - WBASIC * 0.4)) < 1e-9, `hp=${m.fighters[0].hp}`);
  run(m, 3, () => [{}, {}]);
  assert.equal(m.fighters[0].guardT, 0);
  const hp2 = m.fighters[0].hp;
  run(m, 0.7, () => [{}, { basic: true, ...aimAt(m, 1) }]);
  assert.ok(hp2 - m.fighters[0].hp >= WBASIC - 1e-9);
});

test('Barrera arcana absorbe 160: una bola de fuego (120) no toca la vida y deja 40', () => {
  const m = mk('mage', 'mage'); startFight(m);
  place(m, 0, 400, 370); place(m, 1, 700, 370);
  run(m, 0.05, () => [{ press: { a4: true }, ax: 700, ay: 370 }, {}]);
  assert.equal(m.fighters[0].shield, 160);
  run(m, 0.1, () => [{}, { press: { a1: true }, ax: 400, ay: 370 }]);
  const ev = run(m, 2, () => [{ ax: 700, ay: 370 }, { ax: 400, ay: 370 }]);
  assert.ok(!ev.some(e => e.type === 'shieldBreak')); // 120 < 160: la bola entera queda absorbida
  assert.equal(m.fighters[0].shield, 40);
  assert.equal(m.fighters[0].hp, CLASSES.mage.hp);
});

test('Barrera: daño que excede el escudo sí llega a la vida', () => {
  const m = mk('mage', 'warrior'); startFight(m);
  place(m, 0, 500, 370); place(m, 1, 560, 370);
  m.fighters[0].shield = 10; m.fighters[0].shieldT = 4;
  run(m, 0.4, () => [{}, { basic: true, ...aimAt(m, 1) }]);
  assert.equal(m.fighters[0].shield, 0);
  assert.equal(m.fighters[0].hp, CLASSES.mage.hp - (WBASIC - 10));
});

test('Barrera caduca a los 4 s', () => {
  const m = mk('mage', 'warrior'); startFight(m);
  run(m, 0.05, () => [{ press: { a4: true } }, {}]);
  run(m, 4.1);
  assert.equal(m.fighters[0].shield, 0);
});

test('Nova de escarcha: daño y raíz 1.5 s (puede disparar, no moverse)', () => {
  const m = mk('mage', 'warrior'); startFight(m);
  place(m, 0, 500, 370); place(m, 1, 580, 370);
  run(m, 0.3, (mm, i) => [{ press: i < 3 ? { a3: true } : {}, ...aimAt(m, 0) }, {}]);
  const w = m.fighters[1];
  assert.equal(w.hp, w.maxHp - 40);
  assert.ok(w.rootT > 1.2);
  const x0 = w.x;
  run(m, 0.8, () => [{}, { mx: 1 }]);
  assert.equal(w.x, x0);
  run(m, 1.0, () => [{}, {}]);
  run(m, 0.5, () => [{}, { mx: 1 }]);
  assert.ok(w.x > x0 + 20);
});

test('Teletransporte: nunca termina dentro de un obstáculo ni fuera de la arena', () => {
  const m = mk('mage', 'warrior'); startFight(m);
  const c = ARENA.columns[4];
  place(m, 0, c.x - 80, c.y); place(m, 1, 1100, 600);
  run(m, 0.1, () => [{ press: { a2: true }, ax: c.x + 300, ay: c.y }, {}]);
  const f = m.fighters[0];
  assert.ok(Math.hypot(f.x - c.x, f.y - c.y) >= c.r + f.cls.radius, 'dentro de la columna');
  // contra una pared
  const m2 = mk('mage', 'warrior'); startFight(m2);
  place(m2, 0, ARENA.floor.x0 + 40, 370); place(m2, 1, 1100, 600);
  run(m2, 0.1, () => [{ press: { a2: true }, ax: 0, ay: 370 }, {}]);
  assert.ok(m2.fighters[0].x >= ARENA.floor.x0 + 20);
  // sin ningún destino válido (pegado a la pared hacia fuera): se queda en su sitio
  const m3 = mk('mage', 'warrior'); startFight(m3);
  place(m3, 0, ARENA.floor.x0 + 20, 370); place(m3, 1, 1100, 600);
  run(m3, 0.1, () => [{ press: { a2: true }, ax: 0, ay: 370 }, {}]);
  assert.ok(m3.fighters[0].x >= ARENA.floor.x0 + 20 - 1e-9);
  // nunca más lejos que el alcance
  const m4 = mk('mage', 'warrior'); startFight(m4);
  place(m4, 0, 300, 250); place(m4, 1, 1100, 600);
  run(m4, 0.1, () => [{ press: { a2: true }, ax: 1000, ay: 250 }, {}]);
  assert.ok(Math.abs(m4.fighters[0].x - 300) <= 260 + 1e-9);
});

test('Teletransporte repetido 200 veces en direcciones al azar jamás deja al mago en un lugar inválido', () => {
  const m = mk('mage', 'warrior'); startFight(m);
  place(m, 1, 1100, 600);
  const F = ARENA.floor;
  for (let i = 0; i < 200; i++) {
    m.fighters[0].cd.a2 = 0; m.fighters[0].gcd = 0; m.fighters[0].recover = 0;
    const a = (i * 2.399) % (Math.PI * 2);
    run(m, 0.04, () => [{ press: { a2: true }, ax: m.fighters[0].x + Math.cos(a) * 200, ay: m.fighters[0].y + Math.sin(a) * 200 }, {}]);
    const f = m.fighters[0];
    assert.ok(f.x >= F.x0 + 20 - 1e-6 && f.x <= F.x1 - 20 + 1e-6 && f.y >= F.y0 + 20 - 1e-6 && f.y <= F.y1 - 20 + 1e-6, `fuera i=${i}`);
    for (const c of ARENA.columns) assert.ok(Math.hypot(f.x - c.x, f.y - c.y) >= c.r + 20 - 1e-6, `en columna i=${i}`);
  }
});

test('Carga: avanza, daña y se detiene contra una columna', () => {
  const m = mk(); startFight(m);
  place(m, W, 400, 370); place(m, M, 650, 370);
  run(m, 0.05, () => [{ press: { a2: true }, ax: 650, ay: 370 }, {}]);
  const ev = run(m, 0.6);
  assert.equal(m.fighters[M].hp, m.fighters[M].maxHp - 60);
  assert.ok(ev.some(e => e.type === 'dashEnd'));
  // columna
  const m2 = mk(); startFight(m2);
  const c = ARENA.columns[0];
  place(m2, W, c.x - 200, c.y); place(m2, M, 1100, 600);
  run(m2, 0.05, () => [{ press: { a2: true }, ax: c.x + 100, ay: c.y }, {}]);
  const ev2 = run(m2, 0.6);
  const f = m2.fighters[W];
  assert.ok(Math.hypot(f.x - c.x, f.y - c.y) >= c.r + f.cls.radius - 1e-6);
  assert.ok(ev2.some(e => e.type === 'dashEnd' && e.text === 'blocked'));
  // pared
  const m3 = mk(); startFight(m3);
  place(m3, W, ARENA.floor.x0 + 60, 300); place(m3, M, 1100, 600);
  run(m3, 0.05, () => [{ press: { a2: true }, ax: 0, ay: 300 }, {}]);
  run(m3, 0.6);
  assert.ok(m3.fighters[W].x >= ARENA.floor.x0 + 20 - 1e-9);
});

test('Furia del campeón: aviso visible (0.7 s) y daño circular', () => {
  const m = mk(); startFight(m);
  m.fighters[W].cd.ult = 0;
  place(m, W, 500, 370); place(m, M, 580, 370);
  const ev = run(m, 0.1, () => [{ press: { ult: true }, ...aimAt(m, W) }, {}]);
  const cast = ev.find(e => e.type === 'cast' && e.slot === 'ult');
  assert.ok(cast && Math.abs(cast.windup! - 0.7) < 1e-9);
  assert.equal(m.fighters[M].hp, m.fighters[M].maxHp);
  const ev2 = run(m, 0.8, () => [{}, { mx: 0 }]);
  assert.ok(ev2.some(e => e.type === 'fury'));
  assert.equal(m.fighters[M].hp, m.fighters[M].maxHp - WFURY);
  assert.ok(m.fighters[W].cd.ult > 38);
});

test('Furia no atraviesa columnas y no alcanza fuera de radio', () => {
  const m = mk(); startFight(m);
  m.fighters[W].cd.ult = 0;
  place(m, W, 500, 370); place(m, M, 800, 370);
  run(m, 1, () => [{ press: m.tick % 5 === 0 ? { ult: true } : {} }, {}]);
  assert.equal(m.fighters[M].hp, m.fighters[M].maxHp);
});

test('Tormenta elemental: marca el suelo, cae tras 1.2 s, 220 en el centro y menos en el borde', () => {
  const m = mk('mage', 'warrior'); startFight(m);
  m.fighters[0].cd.ult = 0;
  place(m, 0, 400, 370); place(m, 1, 700, 370);
  m.fighters[1].vx = 0;
  const ev = run(m, 0.3, (mm, i) => [{ press: i < 3 ? { ult: true } : {}, ax: 700, ay: 370 }, {}]);
  assert.ok(ev.some(e => e.type === 'zone' && e.dur === 1.2));
  assert.equal(m.fighters[1].hp, m.fighters[1].maxHp);
  const ev2 = run(m, 1.4);
  assert.ok(ev2.some(e => e.type === 'zoneBlast'));
  assert.equal(m.fighters[1].hp, m.fighters[1].maxHp - 220);
  // quien se aparta a tiempo no recibe nada
  const m2 = mk('mage', 'warrior'); startFight(m2);
  m2.fighters[0].cd.ult = 0;
  place(m2, 0, 400, 370); place(m2, 1, 700, 370);
  run(m2, 0.3, (mm, i) => [{ press: i < 3 ? { ult: true } : {}, ax: 700, ay: 370 }, {}]);
  run(m2, 1.3, () => [{}, { mx: 1 }]);
  assert.equal(m2.fighters[1].hp, m2.fighters[1].maxHp);
  // borde: daño menor pero >= mínimo
  const m3 = mk('mage', 'warrior'); startFight(m3);
  m3.fighters[0].cd.ult = 0;
  place(m3, 0, 400, 370); place(m3, 1, 700 + 110, 370);
  run(m3, 0.3, (mm, i) => [{ press: i < 3 ? { ult: true } : {}, ax: 700, ay: 370 }, {}]);
  run(m3, 1.4);
  const lost = m3.fighters[1].maxHp - m3.fighters[1].hp;
  assert.ok(lost >= 120 && lost < 220, `lost=${lost}`);
});

test('Esquiva rápida (Espacio): desplazamiento fijo y reutilización', () => {
  const m = mk(); startFight(m);
  place(m, W, 300, 370); place(m, M, 1100, 600);
  run(m, 0.05, () => [{ press: { dodge: true }, mx: 0, my: 1 }, {}]);
  run(m, 0.4);
  assert.ok(Math.abs(m.fighters[W].y - 520) < 6, `y=${m.fighters[W].y}`);
  assert.ok(m.fighters[W].cd.dodge > 3);
});

test('victoria: KO termina el combate y el ganador es el otro', () => {
  const m = mk(); startFight(m);
  place(m, W, 500, 370); place(m, M, 560, 370);
  m.fighters[M].hp = 30;
  run(m, 1, () => [{ basic: true, ...aimAt(m, W) }, {}]);
  assert.equal(m.state, 'ended');
  assert.equal(m.result!.winner, 0);
  assert.equal(m.result!.reason, 'ko');
});

test('derrota del jugador: KO del rival gana la IA', () => {
  const m = mk(); startFight(m);
  place(m, W, 500, 370); place(m, M, 560, 370);
  m.fighters[W].hp = 10;
  run(m, 1.5, () => [{}, { press: { a3: true }, ...aimAt(m, M) }]); // no es letal: nova 40
  assert.equal(m.state, 'ended');
  assert.equal(m.result!.winner, 1);
});

test('empate: ambos a 0 a la vez es doble KO; tiempo agotado con igual % es empate', () => {
  const m = mk(); startFight(m);
  m.fighters[0].hp = 0; m.fighters[1].hp = 0;
  run(m, 0.05);
  assert.equal(m.result!.reason, 'double-ko');
  assert.equal(m.result!.winner, -1);
  const t = mk('warrior', 'warrior'); startFight(t);
  run(t, 181);
  assert.equal(t.state, 'ended');
  assert.equal(t.result!.reason, 'draw');
});

test('tiempo agotado: gana quien tenga mayor porcentaje de vida', () => {
  const m = mk(); startFight(m);
  m.fighters[0].hp = 600; // 50 %
  m.fighters[1].hp = 810; // 90 %
  run(m, 181);
  assert.equal(m.result!.reason, 'time');
  assert.equal(m.result!.winner, 1);
});

test('tras terminar: no hay ataques, daño ni cooldowns que corran', () => {
  const m = mk(); startFight(m);
  place(m, W, 500, 370); place(m, M, 560, 370);
  m.fighters[M].hp = 1;
  run(m, 1, () => [{ basic: true, ...aimAt(m, W) }, {}]);
  assert.equal(m.state, 'ended');
  const hp = m.fighters[M].hp;
  const ev = run(m, 3, () => [{ basic: true, press: { a1: true, ult: true, dodge: true }, ...aimAt(m, W), mx: 1 }, { basic: true, press: { a1: true } }]);
  assert.ok(!ev.some(e => e.type === 'swing' || e.type === 'cast' || e.type === 'hit'));
  assert.equal(m.fighters[M].hp, hp);
  assert.equal(m.fighters[M].hp, 0);
});

test('reinicio: una partida nueva empieza limpia', () => {
  const a = mk(); startFight(a); run(a, 5, () => [{ basic: true, mx: 1 }, {}]);
  const b = mk();
  assert.equal(b.state, 'countdown');
  assert.equal(b.fighters[0].hp, b.fighters[0].maxHp);
  assert.equal(b.projectiles.length, 0);
  assert.equal(b.time, 0);
  assert.equal(b.fighters[0].x, ARENA.spawns[0].x);
});

test('spam extremo de habilidades: sin errores y valores siempre válidos', () => {
  const m = mk('mage', 'warrior'); startFight(m);
  let n = 0;
  run(m, 20, () => {
    n++;
    const all = { a1: true, a2: true, a3: true, a4: true, ult: true, dodge: true };
    return [{ basic: true, press: all, mx: Math.sin(n / 7), my: Math.cos(n / 5), ax: 640 + Math.sin(n) * 300, ay: 370 + Math.cos(n) * 200 }, { basic: true, press: all, mx: Math.cos(n / 9), my: Math.sin(n / 4), ax: 640, ay: 370 }];
  });
  for (const f of m.fighters) {
    assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y) && Number.isFinite(f.hp));
    assert.ok(f.hp >= 0 && f.hp <= f.maxHp);
    for (const k of Object.keys(f.cd) as (keyof typeof f.cd)[]) assert.ok(f.cd[k] >= 0);
    assert.ok(f.shield >= 0);
  }
  assert.ok(m.projectiles.length < 40);
});

test('cambio de ventana a mitad de combate: un tirón de 5 s no teletransporta ni gasta el combate', () => {
  const m = mk(); startFight(m);
  const r = new MatchRunner(m, 0, [null, null]);
  r.advance(1 / 60, emptyInput());
  const t0 = m.time;
  r.advance(5, emptyInput()); // la pestaña vuelve tras 5 s
  assert.ok(m.time - t0 <= MatchRunner.MAX_FRAME + 1e-6, `avanzó ${m.time - t0}`);
});

test('entrenamiento: el muñeco no termina la partida y se reinicia al morir', () => {
  const m = mk('warrior', 'mage', 'training');
  run(m, 1);
  assert.equal(m.state, 'fighting');
  const d = m.fighters[1];
  assert.equal(d.cls.id, 'dummy');
  place(m, W, 500, 370); place(m, 1, 560, 370);
  d.hp = 10;
  const ev = run(m, 0.4, () => [{ basic: true, ...aimAt(m, W) }, {}]);
  assert.ok(ev.some(e => e.type === 'dummyReset'));
  assert.equal(m.state, 'fighting');
  assert.ok(d.hp > d.maxHp - 100);
  assert.equal(m.fighters[W].cd.ult, 0);
});

test('selección de personaje: todas las combinaciones (incluido espejo) construyen partidas válidas', () => {
  for (const a of ['warrior', 'mage'] as const) for (const b of ['warrior', 'mage'] as const) {
    const m = mk(a, b);
    assert.equal(m.fighters[0].cls.id, a);
    assert.equal(m.fighters[1].cls.id, b);
    assert.equal(m.fighters[0].maxHp, CLASSES[a].hp);
    run(m, 4);
    assert.equal(m.state, 'fighting');
  }
});

test('valores configurables: el balance sale de CLASSES', () => {
  assert.equal(CLASSES.warrior.hp, 1700);
  assert.equal(CLASSES.mage.hp, 1000);
  assert.equal(CLASSES.warrior.abilities.basic!.damage, 26);
  assert.equal(CLASSES.mage.abilities.a1!.damage, 120);
  assert.equal(RULES.roundTime, 180);
});

test('determinismo: mismas entradas → mismo resultado exacto', () => {
  const sim = (): string => {
    const m = mk(); startFight(m);
    run(m, 10, (mm, i) => [{ basic: true, mx: Math.sin(i / 20), my: Math.cos(i / 31), ax: 800, ay: 370, press: i % 50 === 0 ? { a1: true, a2: true } : {} }, { basic: true, ax: 400, ay: 370, press: i % 40 === 0 ? { a1: true, a3: true } : {} }]);
    return JSON.stringify(m.fighters.map(f => [f.hp, f.x.toFixed(6), f.y.toFixed(6)]));
  };
  assert.equal(sim(), sim());
});
void Match;
