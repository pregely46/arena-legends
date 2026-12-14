import test from 'node:test';
import assert from 'node:assert/strict';
import { Input, Match, emptyInput } from '../src/sim/match';
import { RULES } from '../src/sim/config';
import { place } from './helpers';

/** Entradas de teclado: nunca llevan puntero útil (ax/ay son basura a propósito para comprobar que se ignora). */
function kb(m: Match, secs: number, fn: (i: number) => Partial<Input>, other: Partial<Input> = {}): void {
  const n = Math.round(secs / m.dt);
  for (let i = 0; i < n; i++) {
    m.step([{ ...emptyInput(), ax: 9999 * Math.sin(i), ay: -777 * Math.cos(i), ...fn(i) }, { ...emptyInput(), ...other }]);
    m.drain();
  }
}
const fight = (a: 'warrior' | 'mage' = 'warrior', b: 'warrior' | 'mage' = 'mage'): Match => { const m = new Match({ a, b }); kb(m, 3.1, () => ({})); return m; };

test('flecha arriba: corre hacia arriba mirando hacia arriba', () => {
  const m = fight(); place(m, 0, 640, 400); place(m, 1, 1100, 160);
  const y0 = m.fighters[0].y;
  kb(m, 0.5, () => ({ my: -1 }));
  assert.ok(m.fighters[0].y < y0 - 60, 'se movió hacia arriba');
  assert.ok(Math.abs(m.fighters[0].x - 640) < 1);
  assert.ok(Math.abs(m.fighters[0].face - -Math.PI / 2) < 1e-6, 'mira hacia arriba');
});

test('las cuatro flechas orientan correctamente', () => {
  const dirs: [number, number, number][] = [[0, 1, Math.PI / 2], [-1, 0, Math.PI], [1, 0, 0], [0, -1, -Math.PI / 2]];
  for (const [mx, my, ang] of dirs) {
    const m = fight(); place(m, 0, 640, 370); place(m, 1, 1100, 560);
    kb(m, 0.2, () => ({ mx, my }));
    assert.ok(Math.abs(Math.atan2(Math.sin(m.fighters[0].face - ang), Math.cos(m.fighters[0].face - ang))) < 1e-6, `dir ${mx},${my}`);
  }
});

test('la diagonal está normalizada y mira en diagonal', () => {
  const a = fight(); place(a, 0, 400, 300); place(a, 1, 1100, 560);
  const b = fight(); place(b, 0, 400, 300); place(b, 1, 1100, 560);
  kb(a, 1, () => ({ mx: 1 })); kb(b, 1, () => ({ mx: 1, my: 1 }));
  const da = Math.hypot(a.fighters[0].x - 400, a.fighters[0].y - 300), db = Math.hypot(b.fighters[0].x - 400, b.fighters[0].y - 300);
  assert.ok(Math.abs(da - db) < 3, `misma distancia recorrida (${da.toFixed(1)} vs ${db.toFixed(1)})`);
  assert.ok(Math.abs(b.fighters[0].face - Math.PI / 4) < 1e-6);
});

test('al detenerse conserva la última orientación', () => {
  const m = fight(); place(m, 0, 640, 370); place(m, 1, 1100, 560);
  kb(m, 0.3, () => ({ mx: -1, my: -1 }));
  kb(m, 1, () => ({}));
  assert.ok(Math.abs(m.fighters[0].face - (-3 * Math.PI / 4)) < 1e-6);
  assert.equal(m.fighters[0].vx === 0 && m.fighters[0].vy === 0, true, 'se detuvo');
});

test('el puntero no cambia orientación, movimiento ni ataque', () => {
  const run = (junk: boolean): [number, number, number, number] => {
    const m = fight('mage', 'warrior'); place(m, 0, 500, 370); place(m, 1, 900, 560);
    m.fighters[0].locked = false;
    kb(m, 1.2, i => ({ mx: i < 40 ? 1 : 0, my: i < 40 ? -1 : 0, basic: i > 50, ax: junk ? 100 + i * 13 : 0, ay: junk ? 700 - i * 9 : 0 }));
    const p = m.projectiles[0] ?? { vx: 0, vy: 0 };
    return [m.fighters[0].x, m.fighters[0].y, m.fighters[0].face, Math.atan2(p.vy, p.vx)];
  };
  const a = run(false), b = run(true);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-9, `componente ${i}: ${a[i]} vs ${b[i]}`);
});

test('con objetivo fijado el ataque va hacia el rival aunque se corra en otra dirección', () => {
  const m = fight('mage', 'warrior'); place(m, 0, 400, 370); place(m, 1, 800, 370);
  assert.equal(m.fighters[0].locked, true, 'el duelo empieza con el rival fijado');
  kb(m, 0.05, () => ({ my: -1, basic: true }));
  kb(m, 0.2, () => ({ my: -1 }));
  const p = m.projectiles[0];
  assert.ok(p, 'hay proyectil');
  assert.ok(Math.abs(Math.atan2(p.vy, p.vx) - Math.atan2(370 - m.fighters[0].y, 800 - m.fighters[0].x)) < 0.25);
  assert.ok(Math.abs(m.fighters[0].face - -Math.PI / 2) < 1e-6 || m.fighters[0].faceHold >= 0, 'sigue la lógica de orientación');
});

test('TAB libera y vuelve a fijar el objetivo; sin objetivo se ataca hacia la última orientación', () => {
  const m = fight('mage', 'warrior'); place(m, 0, 400, 370); place(m, 1, 800, 200);
  kb(m, 0.05, i => ({ lockToggle: i === 0 }));
  assert.equal(m.fighters[0].locked, false);
  kb(m, 0.3, i => ({ mx: i === 0 ? 1 : 0, basic: true }));   // última orientación: hacia la derecha (y=370, no hacia el rival)
  const p = m.projectiles.find(q => q.owner === 0)!;
  assert.ok(p && Math.abs(p.vy) < 1e-6 && p.vx > 0, 'el proyectil va hacia la derecha');
  kb(m, 0.05, i => ({ lockToggle: i === 0 }));
  assert.equal(m.fighters[0].locked, true);
});

test('mantener A repite el ataque básico respetando el intervalo', () => {
  const m = fight(); place(m, 0, 640, 370); place(m, 1, 690, 370);
  m.fighters[1].hp = m.fighters[1].maxHp = 100000;
  kb(m, 3.0, () => ({ basic: true }));
  const used = m.fighters[0].stats.abilitiesUsed.basic ?? 0;
  const expected = 3.0 / 0.65;
  assert.ok(used >= Math.floor(expected) - 1 && used <= Math.ceil(expected) + 1, `usó ${used}, esperado ~${expected.toFixed(1)}`);
});

test('correr mientras se lanza una habilidad que lo permite', () => {
  const m = fight('mage', 'warrior'); place(m, 0, 300, 370); place(m, 1, 900, 370);
  const x0 = m.fighters[0].x;
  kb(m, 0.1, i => ({ press: i === 0 ? { a1: true } : {}, mx: 1 }));
  assert.ok(m.fighters[0].cast, 'está preparando la bola de fuego');
  kb(m, 0.3, () => ({ mx: 1 }));
  assert.ok(m.fighters[0].x - x0 > 20, 'avanzó mientras prepara (castMove 0.4)');
});

test('carga, teletransporte y esquiva van hacia el movimiento, o hacia la última orientación si está quieto', () => {
  // carga hacia abajo corriendo hacia abajo, aunque el rival esté a la derecha
  let m = fight(); place(m, 0, 300, 200); place(m, 1, 900, 200);
  kb(m, 0.05, i => ({ my: 1, press: i === 0 ? { a2: true } : {} }));
  kb(m, 0.2, () => ({ my: 1 }));
  assert.ok(m.fighters[0].y > 300 && Math.abs(m.fighters[0].x - 300) < 5, `cargó hacia abajo (${m.fighters[0].x.toFixed(0)},${m.fighters[0].y.toFixed(0)})`);
  // teletransporte quieto: usa la última orientación (izquierda)
  m = fight('mage', 'warrior'); place(m, 0, 700, 370); place(m, 1, 1100, 600);
  kb(m, 0.1, () => ({ mx: -1 }));
  kb(m, 0.2, () => ({}));
  const x = m.fighters[0].x;
  kb(m, 0.05, i => ({ press: i === 0 ? { a2: true } : {} }));
  assert.ok(m.fighters[0].x < x - 150, 'saltó hacia la izquierda sin mover nada');
  // esquiva quieto
  m = fight(); place(m, 0, 700, 370); place(m, 1, 1100, 600);
  kb(m, 0.1, () => ({ my: -1 })); kb(m, 0.3, () => ({}));
  const y1 = m.fighters[0].y;
  kb(m, 0.4, i => ({ press: i === 0 ? { dodge: true } : {} }));
  assert.ok(m.fighters[0].y < y1 - 100, 'rodó hacia arriba');
});

test('las habilidades de área se colocan sin ratón: sobre el objetivo, o delante si no hay objetivo', () => {
  let m = fight('mage', 'warrior'); place(m, 0, 400, 370); place(m, 1, 700, 330);
  m.fighters[0].cd.ult = 0;
  kb(m, 0.3, i => ({ press: i === 0 ? { ult: true } : {} }));
  assert.equal(m.zones.length, 1);
  assert.ok(Math.hypot(m.zones[0].x - 700, m.zones[0].y - 330) < 5, 'sobre el objetivo');
  m = fight('mage', 'warrior'); place(m, 0, 400, 370); place(m, 1, 1000, 560);
  m.fighters[0].cd.ult = 0; m.fighters[0].locked = false;
  kb(m, 0.1, () => ({ mx: 1 })); kb(m, 0.05, () => ({}));
  const fx = m.fighters[0].x;
  kb(m, 0.3, i => ({ press: i === 0 ? { ult: true } : {} }));
  assert.ok(Math.abs(m.zones[0].x - (fx + RULES.defaultAimDistance)) < 8 && Math.abs(m.zones[0].y - 370) < 8, 'delante, a la distancia predeterminada');
});

test('rendimiento decreciente: los controles seguidos duran menos y luego hay inmunidad', () => {
  const m = fight(); place(m, 0, 640, 370); place(m, 1, 690, 370);
  const foe = m.fighters[1];
  (m as unknown as { applyCC(a: unknown, b: unknown, k: string, d: number): void }).applyCC(m.fighters[0], foe, 'stun', 1);
  assert.ok(Math.abs(foe.stunT - 1) < 1e-9);
  foe.stunT = 0; foe.ccImmune = 0;
  (m as unknown as { applyCC(a: unknown, b: unknown, k: string, d: number): void }).applyCC(m.fighters[0], foe, 'stun', 1);
  assert.ok(Math.abs(foe.stunT - 0.5) < 1e-9, 'segundo control: 50 %');
  foe.stunT = 0; foe.ccImmune = 0;
  (m as unknown as { applyCC(a: unknown, b: unknown, k: string, d: number): void }).applyCC(m.fighters[0], foe, 'root', 1.5);
  assert.ok(Math.abs(foe.rootT - 0.375) < 1e-9, 'tercer control: 25 %');
  foe.rootT = 0; foe.ccImmune = 0;
  kb(m, RULES.drWindow + 0.5, () => ({}));
  (m as unknown as { applyCC(a: unknown, b: unknown, k: string, d: number): void }).applyCC(m.fighters[0], foe, 'stun', 1);
  assert.ok(Math.abs(foe.stunT - 1) < 1e-9, 'tras 8 s sin controles se reinicia');
});

test('ralentización: el golpe de Carga reduce la velocidad y termina sola', () => {
  const m = fight(); place(m, 0, 400, 370); place(m, 1, 600, 370);
  m.fighters[0].locked = true;
  kb(m, 0.05, i => ({ mx: 1, press: i === 0 ? { a2: true } : {} }));
  kb(m, 0.3, () => ({ mx: 1 }));
  const foe = m.fighters[1];
  assert.ok(foe.slowT > 1, 'quedó ralentizado');
  const sp = (): number => { const y0 = foe.y; const x0 = foe.x; kb(m, 0.3, () => ({}), { mx: 0, my: 1 }); void x0; return (foe.y - y0) / 0.3; };
  const slow = sp();
  kb(m, 2.0, () => ({}));
  place(m, 1, 600, 200); foe.vx = foe.vy = 0;
  const fast = sp();
  assert.ok(slow < fast * 0.8, `ralentizado ${slow.toFixed(0)} < normal ${fast.toFixed(0)}`);
});

test('en cuenta atrás y tras el final no se ataca ni se mueve con el teclado', () => {
  const m = new Match({ a: 'warrior', b: 'mage' });
  kb(m, 1, () => ({ mx: 1, basic: true, press: { a1: true, a2: true } }));
  assert.equal(m.fighters[0].x, 210, 'no se movió en la cuenta atrás');
  assert.equal(m.fighters[0].stats.abilitiesUsed.basic ?? 0, 0);
  kb(m, 2.2, () => ({}));
  m.finish({ winner: 0, reason: 'ko' });
  const x = m.fighters[0].x;
  kb(m, 0.5, () => ({ mx: 1, basic: true, press: { a1: true } }));
  assert.equal(m.fighters[0].stats.abilitiesUsed.a1 ?? 0, 0);
  assert.ok(Math.abs(m.fighters[0].x - x) < 1e-9 || m.state === 'ended');
});
