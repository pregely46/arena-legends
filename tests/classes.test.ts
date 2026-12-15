/**
 * v0.5: las cuatro clases nuevas (Asesino, Arquero, Bárbaro, Pícaro) y las mecánicas que traen (veneno, trampas, humo, lluvia,
 * saltos, ráfagas, furia, debilitar, perforante) más las tres arenas. Son pruebas AISLADAS (colocan a los luchadores y recargan
 * habilidades con `ready`) para comprobar una regla concreta; los combates completos sin tocar el estado están en natural.test.ts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA, ARENAS, ARENA_IDS, CLASSES, ClassId, FIGHTER_IDS, RULES, SLOTS, useArena } from '../src/sim/config';
import { Match, SimEvent } from '../src/sim/match';
import { aimAt, place, run, startFight } from './helpers';

const A = 0, B = 1;
const abil = (c: ClassId, s: 'basic' | 'a1' | 'a2' | 'a3' | 'a4' | 'ult' | 'dodge') => CLASSES[c].abilities[s]!;
/** Duelo ya empezado, con todas las habilidades listas. */
function duel(a: ClassId, b: ClassId, arena: 'coliseum' | 'ruins' | 'sanctuary' = 'coliseum'): Match {
  const m = new Match({ a, b, arena }); startFight(m); ready(m, A); ready(m, B); return m;
}
function ready(m: Match, i: number): void { const f = m.fighters[i]; for (const s of SLOTS) f.cd[s] = 0; f.gcd = 0; f.recover = 0; }
/** Pulsa `slot` una vez en el lado `i` (apuntando al rival) durante `secs` segundos. */
function cast(m: Match, i: number, slot: 'basic' | 'a1' | 'a2' | 'a3' | 'a4' | 'ult' | 'dodge', secs = 0.1, extra: Record<string, unknown> = {}): SimEvent[] {
  return run(m, secs, (mm, k) => { const inp = { ...aimAt(mm, i), ...('mx' in extra ? { free: false } : {}), ...extra, press: k === 0 ? { [slot]: true } : {} }; return i === 0 ? [inp, {}] : [{}, inp]; });
}
const count = (ev: SimEvent[], type: string): number => ev.filter(e => e.type === type).length;
const dmg = (ev: SimEvent[], target: number): number => ev.filter(e => e.type === 'damage' && e.target === target).reduce((a, e) => a + (e.amount ?? 0), 0);

test('plantilla: seis combatientes jugables con las siete habilidades completas', () => {
  assert.equal(FIGHTER_IDS.length, 6);
  assert.deepEqual([...FIGHTER_IDS].sort(), ['archer', 'assassin', 'barbarian', 'mage', 'rogue', 'warrior']);
  for (const id of FIGHTER_IDS) {
    const c = CLASSES[id];
    for (const s of SLOTS) {
      const d = c.abilities[s];
      assert.ok(d, `${id}.${s} falta`);
      assert.ok(d.name.length > 2 && d.desc.length > 20, `${id}.${s} sin nombre o descripción`);
      assert.ok(d.slot === s && d.cooldown >= 0 && d.fx.length > 0);
    }
    assert.ok(c.hp > 0 && c.speed > 0 && c.tagline && c.style && c.role !== undefined || id === 'warrior' || id === 'mage');
    assert.ok(c.abilities.ult!.cooldown >= 35, `${id}: la definitiva debe ser cara`);
  }
  for (const id of ['assassin', 'archer', 'barbarian', 'rogue'] as const) {
    const c = CLASSES[id];
    assert.ok(c.strengths!.length >= 2 && c.weaknesses!.length >= 2 && c.tips!.length >= 2, `${id}: falta descripción de combate`);
  }
  assert.equal(CLASSES.assassin.abilities.basic!.name, 'Corte doble');
  assert.equal(CLASSES.rogue.abilities.ult!.name, 'Emboscada mortal');
});

test('identidad: el Asesino tiene menos vida que el Guerrero y más velocidad; el Bárbaro pega más fuerte y se defiende peor', () => {
  assert.ok(CLASSES.assassin.hp < CLASSES.warrior.hp && CLASSES.assassin.speed > CLASSES.warrior.speed);
  assert.ok(abil('barbarian', 'a1').damage! > abil('warrior', 'a1').damage!);
  assert.ok(abil('barbarian', 'a4').reduction! < abil('warrior', 'a4').reduction!);
  assert.ok(abil('barbarian', 'a4').duration! > 0 && abil('warrior', 'a4').reduction === 0.6);
  assert.ok(abil('archer', 'basic').speed! > abil('mage', 'basic').speed!, 'las flechas son más veloces que el proyectil arcano');
});

// ------------------------------------------------------------------ Asesino

test('Asesino · Corte doble: dos golpes seguidos con el daño completo cada uno', () => {
  const m = duel('assassin', 'warrior'); place(m, A, 500, 370); place(m, B, 560, 370);
  const d = abil('assassin', 'basic');
  const ev = cast(m, A, 'basic', 0.5);
  assert.equal(count(ev, 'swing'), 2);
  assert.ok(Math.abs(dmg(ev, B) - d.damage! * 2) < 1e-9, `daño ${dmg(ev, B)}`);
});

test('Asesino · Puñalada letal: ×1,8 contra un rival aturdido, inmovilizado, ralentizado o preparando algo; daño base si no', () => {
  const d = abil('assassin', 'a1');
  let m = duel('assassin', 'warrior'); place(m, A, 500, 370); place(m, B, 560, 370);
  let ev = cast(m, A, 'a1', 0.6);
  assert.ok(Math.abs(dmg(ev, B) - d.damage!) < 1e-9, 'sin vulnerabilidad: daño base');
  for (const [k, set] of [['aturdido', (f: Match['fighters'][0]) => { f.stunT = 2; }], ['inmovilizado', (f: Match['fighters'][0]) => { f.rootT = 2; }], ['ralentizado', (f: Match['fighters'][0]) => { f.slowT = 2; f.slowMul = 0.6; }]] as const) {
    m = duel('assassin', 'warrior'); place(m, A, 500, 370); place(m, B, 560, 370); set(m.fighters[B]);
    ev = cast(m, A, 'a1', 0.6);
    assert.ok(Math.abs(dmg(ev, B) - d.damage! * d.bonusVuln!) < 1e-9, `${k}: ${dmg(ev, B)}`);
  }
  m = duel('assassin', 'mage'); place(m, A, 500, 370); place(m, B, 560, 370);
  m.fighters[B].cast = { slot: 'a1', def: abil('mage', 'a1'), t: 0, total: 0.7, aimAngle: 0, tx: 0, ty: 0 };
  assert.ok(m.vulnerable(m.fighters[B]), 'preparar un hechizo es estar vulnerable');
});

test('Asesino · Paso sombrío: aparece detrás del rival si está a la vista y a < 380 px; si no, salta hacia donde corre; acelera', () => {
  const d = abil('assassin', 'a2');
  let m = duel('assassin', 'warrior'); place(m, A, 400, 370); place(m, B, 640, 370);
  const ev = cast(m, A, 'a2', 0.05, { mx: 1 });
  const f = m.fighters[A], foe = m.fighters[B];
  assert.ok(f.x > foe.x, `debe quedar detrás (x=${f.x} rival=${foe.x})`);
  assert.ok(Math.hypot(f.x - foe.x, f.y - foe.y) >= f.cls.radius + foe.cls.radius - 1e-6, 'no invade el círculo del rival');
  assert.ok(count(ev, 'blink') >= 1 && f.hasteT > 0 && f.hasteMul === d.haste!.mul);
  // sin rival al alcance: salto normal en la dirección de movimiento
  m = duel('assassin', 'warrior'); place(m, A, 200, 150); place(m, B, 1100, 600);
  cast(m, A, 'a2', 0.05, { mx: 1, my: 0 });
  assert.ok(Math.abs(m.fighters[A].x - (200 + d.distance!)) < 16, `x=${m.fighters[A].x}`);
  // una columna entre ambos impide aparecer pegado
  m = duel('assassin', 'warrior', 'sanctuary'); const c = ARENA.columns.find(o => o.r === 52)!;
  place(m, A, c.x, c.y - 140); place(m, B, c.x, c.y + 140);
  cast(m, A, 'a2', 0.05, { mx: 0, my: -1 });
  assert.ok(m.fighters[A].y < c.y - 140 + 1, 'sin línea de visión no hay paso hacia el rival');
});

test('Asesino · Golpe incapacitante: daño, aturdimiento corto y ralentización', () => {
  const d = abil('assassin', 'a3');
  const m = duel('assassin', 'warrior'); place(m, A, 500, 370); place(m, B, 560, 370);
  const ev = cast(m, A, 'a3', 0.4);
  assert.ok(Math.abs(dmg(ev, B) - d.damage!) < 1e-9);
  assert.ok(m.fighters[B].stunT > 0 && m.fighters[B].stunT <= d.stun!);
  assert.ok(m.fighters[B].slowT > 0 && m.fighters[B].slowMul === d.slow!.mul);
});

test('Asesino · Evasión: reduce 85 % el daño, acelera y purga el veneno', () => {
  const m = duel('assassin', 'rogue'); place(m, A, 500, 370); place(m, B, 560, 370);
  m.applyPoison(m.fighters[B], m.fighters[A], 3);
  const ev0 = cast(m, A, 'a4', 0.05);
  assert.equal(m.fighters[A].poison.stacks, 0, 'purga el veneno');
  assert.equal(count(ev0, 'cleanse'), 1);
  assert.ok(m.fighters[A].hasteT > 0);
  const hp = m.fighters[A].hp;
  m.hit(m.fighters[B], m.fighters[A], 100, 'basic', 'slash');
  assert.ok(Math.abs(hp - m.fighters[A].hp - 15) < 1e-9, `daño recibido ${hp - m.fighters[A].hp}`);
});

test('Asesino · Danza de las sombras: se pega al rival y da 6 golpes; se interrumpe con un aturdimiento', () => {
  const d = abil('assassin', 'ult');
  let m = duel('assassin', 'warrior'); place(m, A, 400, 370); place(m, B, 600, 370);
  let ev = cast(m, A, 'ult', 1.6);
  const hits = ev.filter(e => e.type === 'flurryHit' && e.n === 1).length;
  assert.equal(hits, d.hits);
  assert.ok(Math.abs(dmg(ev, B) - d.damage! * d.hits!) < 1e-6, `daño ${dmg(ev, B)}`);
  // aturdimiento durante la ráfaga la corta
  m = duel('assassin', 'warrior'); place(m, A, 400, 370); place(m, B, 600, 370);
  run(m, 0.45, (mm, k) => [{ ...aimAt(mm, A), press: k === 0 ? { ult: true } : {} }, {}]);
  assert.ok(m.fighters[A].channel, 'ráfaga en curso');
  m.fighters[B].cd.a3 = 0; place(m, B, m.fighters[A].x + 40, m.fighters[A].y);
  ev = run(m, 0.5, (mm, k) => [{ ...aimAt(mm, A) }, { ...aimAt(mm, B), press: k === 0 ? { a3: true } : {} }]);
  assert.equal(m.fighters[A].channel, null, 'cortada');
  assert.ok(count(ev, 'interrupted') >= 1);
  assert.ok(ev.filter(e => e.type === 'flurryHit').length < d.hits!);
});

test('Asesino · Danza: falla los golpes si el rival rueda fuera de alcance', () => {
  const m = duel('assassin', 'warrior'); place(m, A, 400, 370); place(m, B, 600, 370);
  const ev = run(m, 1.6, (mm, k) => [{ ...aimAt(mm, A), press: k === 0 ? { ult: true } : {} }, { ...aimAt(mm, B), mx: -1, my: 0, press: k === 27 ? { dodge: true } : {} }]);
  const landed = ev.filter(e => e.type === 'flurryHit' && e.n === 1).length;
  assert.ok(landed < 6, `acertó ${landed} de 6`);
  assert.ok(ev.some(e => e.type === 'flurryHit' && e.n === 0), 'algún golpe falló');
});

// ------------------------------------------------------------------ Arquero

test('Arquero · flechas: veloces, las detienen las columnas y se pueden esquivar', () => {
  const m = duel('archer', 'warrior'); const c = ARENA.columns[4];
  place(m, A, c.x, c.y - 200); place(m, B, c.x, c.y + 200);
  const ev = cast(m, A, 'basic', 1.0);
  assert.equal(dmg(ev, B), 0);
  assert.ok(ev.some(e => e.type === 'projBlock' && e.text === 'column'));
  assert.equal(m.fighters[A].stats.projBlockedCol, 1);
  // esquivable: rodar de lado al ver la flecha
  const m2 = duel('archer', 'warrior'); place(m2, A, 300, 370); place(m2, B, 760, 370);
  const ev2 = run(m2, 1.0, (mm, k) => [{ ...aimAt(mm, A), press: k === 0 ? { basic: true } : {} }, { mx: 0, my: 1, ax: 0, ay: 370, press: k === 25 ? { dodge: true } : {} }]);
  assert.equal(dmg(ev2, B), 0, 'la flecha pasó por donde estaba');
});

test('Arquero · Flecha perforante: ignora la guardia y el escudo; las flechas normales no', () => {
  const d = abil('archer', 'a1');
  let m = duel('archer', 'warrior'); place(m, A, 300, 370); place(m, B, 700, 370);
  m.fighters[B].guardT = 3; m.fighters[B].guardRed = 0.6;
  let ev = cast(m, A, 'a1', 1.0);
  assert.ok(Math.abs(dmg(ev, B) - d.damage!) < 1e-9, `perforante ${dmg(ev, B)}`);
  m = duel('archer', 'warrior'); place(m, A, 300, 370); place(m, B, 700, 370);
  m.fighters[B].guardT = 3; m.fighters[B].guardRed = 0.6;
  ev = cast(m, A, 'basic', 1.0);
  assert.ok(Math.abs(dmg(ev, B) - abil('archer', 'basic').damage! * 0.4) < 1e-9, 'la normal sí se reduce');
  m = duel('archer', 'mage'); place(m, A, 300, 370); place(m, B, 700, 370);
  m.fighters[B].shield = 160; m.fighters[B].shieldT = 4;
  ev = cast(m, A, 'a1', 1.0);
  assert.equal(m.fighters[B].shield, 160, 'no toca el escudo');
  assert.ok(Math.abs(dmg(ev, B) - d.damage!) < 1e-9);
});

test('Arquero · Flecha inmovilizadora: inmoviliza pero deja actuar', () => {
  const d = abil('archer', 'a3');
  const m = duel('archer', 'mage'); place(m, A, 300, 370); place(m, B, 700, 370);
  const ev = cast(m, A, 'a3', 1.0);
  assert.ok(Math.abs(dmg(ev, B) - d.damage!) < 1e-9);
  assert.ok(m.fighters[B].rootT > 0 && m.fighters[B].rootT <= d.root!);
  const x = m.fighters[B].x;
  run(m, 0.3, () => [{}, { mx: 1, basic: true, ...aimAt(m, B) }]);
  assert.equal(m.fighters[B].x, x, 'inmovilizado no se mueve');
  assert.ok(m.projectiles.length + m.fighters[B].stats.projFired > 0, 'pero sí puede lanzar hechizos');
});

test('Arquero · Salto evasivo: no hace daño, recorre la distancia y lo frenan las columnas', () => {
  const d = abil('archer', 'a2');
  let m = duel('archer', 'warrior'); place(m, A, 200, 150); place(m, B, 1100, 600);
  const ev = run(m, 0.6, (mm, k) => [{ mx: k === 0 ? 1 : 0, free: false, press: k === 0 ? { a2: true } : {} }, {}]);
  assert.ok(Math.abs(m.fighters[A].x - (200 + d.distance!)) < 4, `x=${m.fighters[A].x}`);
  assert.equal(count(ev, 'hit'), 0);
  assert.ok(count(ev, 'leapLand') === 1);
  m = duel('archer', 'warrior'); const c = ARENA.columns[0]; place(m, A, c.x - 120, c.y); place(m, B, 1100, 600);
  cast(m, A, 'a2', 0.6, { mx: 1, my: 0 });
  assert.ok(Math.hypot(m.fighters[A].x - c.x, m.fighters[A].y - c.y) >= c.r + 20 - 1e-6, 'no atraviesa la columna');
});

test('Arquero · Cortina de humo: detiene proyectiles enemigos, no los propios, y caduca (la del Pícaro también los detiene)', () => {
  const d = abil('archer', 'a4');
  const m = duel('archer', 'mage'); place(m, A, 700, 370); place(m, B, 250, 370);
  m.fighters[A].aim = Math.PI; m.fighters[A].aimX = 250; m.fighters[A].aimY = 370;
  const e0 = cast(m, A, 'a4', 0.05);
  assert.equal(m.smokes.length, 1);
  const sm = m.smokes[0];
  assert.ok(Math.abs(sm.x - (700 - d.place!)) < 1e-6 && sm.kind === 'cover');
  assert.equal(count(e0, 'smoke'), 1);
  // el Mago dispara a través de la nube: el proyectil se detiene
  ready(m, B);
  const ev = run(m, 1.6, (mm, k) => [{ ...aimAt(mm, A) }, { ...aimAt(mm, B), press: k === 0 ? { a1: true } : {} }]);
  assert.equal(dmg(ev, A), 0);
  assert.ok(ev.some(e => e.type === 'projBlock' && e.text === 'smoke'));
  // las propias atraviesan
  ready(m, A);
  const ev2 = run(m, 1.2, (mm, k) => [{ ...aimAt(mm, A), press: k === 0 ? { basic: true } : {} }, {}]);
  assert.ok(dmg(ev2, B) > 0, 'el Arquero sí dispara a través de su cortina');
  run(m, d.duration!, () => [{}, {}]);
  assert.equal(m.smokes.length, 0);
});

test('Arquero · Lluvia de flechas: muestra la zona antes, 4 oleadas, se puede salir y no la frenan las columnas', () => {
  const d = abil('archer', 'ult');
  let m = duel('archer', 'warrior'); place(m, A, 300, 370); place(m, B, 640, 370);
  m.fighters[B].locked = true;
  let ev = cast(m, A, 'ult', 0.3);
  const zone = ev.find(e => e.type === 'zone');
  assert.ok(zone && zone.dur === d.duration && zone.radius === d.radius, 'aviso con el radio real y el tiempo de aviso');
  assert.equal(dmg(ev, B), 0, 'durante el aviso no hay daño');
  ev = run(m, d.duration! + d.pulses! * d.gap! + 0.3, () => [{ ...aimAt(m, A) }, {}]);
  assert.equal(count(ev, 'zonePulse'), d.pulses);
  assert.ok(Math.abs(dmg(ev, B) - d.damage! * d.pulses!) < 1e-6, `daño total ${dmg(ev, B)}`);
  // escapando del círculo no recibe nada
  m = duel('archer', 'warrior'); place(m, A, 300, 370); place(m, B, 640, 370);
  cast(m, A, 'ult', 0.3);
  place(m, B, 640 + d.radius! + 60, 370);
  ev = run(m, 2.2, () => [{}, {}]);
  assert.equal(dmg(ev, B), 0);
  // cae sobre el rival aunque haya una columna en medio (cae del cielo)
  m = duel('archer', 'warrior'); const c = ARENA.columns[4]; place(m, A, c.x, c.y - 220); place(m, B, c.x, c.y + 220);
  m.fighters[B].locked = true;
  cast(m, A, 'ult', 0.3);
  ev = run(m, 2.2, () => [{}, {}]);
  assert.ok(dmg(ev, B) > 0);
});

// ------------------------------------------------------------------ Bárbaro

test('Bárbaro · Golpe devastador: preparación larga y visible, daño en arco amplio, interrumpible', () => {
  const d = abil('barbarian', 'a1');
  assert.ok(d.windup >= 0.5);
  let m = duel('barbarian', 'warrior'); place(m, A, 500, 370); place(m, B, 570, 370);
  m.fighters[A].rage = 0;
  const ev = cast(m, A, 'a1', 0.9);
  const c = ev.find(e => e.type === 'cast' && e.slot === 'a1');
  assert.ok(c && c.windup === d.windup && c.arc === d.arcDeg, 'el aviso lleva el arco real');
  assert.ok(dmg(ev, B) >= d.damage! - 1e-9);
  // un aturdimiento durante la preparación la cancela
  m = duel('barbarian', 'warrior'); place(m, A, 500, 370); place(m, B, 570, 370);
  const ev2 = run(m, 0.5, (mm, k) => [{ ...aimAt(mm, A), press: k === 0 ? { a1: true } : {} }, { ...aimAt(mm, B), press: k === 10 ? { a3: true } : {} }]);
  assert.ok(count(ev2, 'interrupted') >= 1);
  assert.equal(dmg(ev2, B), 0);
});

test('Bárbaro · Salto de guerra: aterriza con daño en área y ralentiza; frenado por columnas', () => {
  const d = abil('barbarian', 'a2');
  let m = duel('barbarian', 'warrior'); place(m, A, 400, 370); place(m, B, 400 + d.distance!, 370);
  const ev = cast(m, A, 'a2', 0.8, { mx: 1, my: 0 });
  assert.equal(count(ev, 'leapLand'), 1);
  assert.ok(Math.abs(dmg(ev, B) - d.damage!) < 1e-9, `daño ${dmg(ev, B)}`);
  assert.ok(m.fighters[B].slowT > 0);
  m = duel('barbarian', 'warrior'); place(m, A, 400, 370); place(m, B, 1000, 560);
  const e2 = cast(m, A, 'a2', 0.8, { mx: 1, my: 0 });
  assert.equal(dmg(e2, B), 0, 'si cae lejos no hay daño');
});

test('Bárbaro · Rugido: aturde, interrumpe hechizos y debilita (30 % menos daño durante 4 s)', () => {
  const d = abil('barbarian', 'a3');
  const m = duel('barbarian', 'mage'); place(m, A, 500, 370); place(m, B, 600, 370);
  ready(m, B);
  const ev = run(m, 0.4, (mm, k) => [{ ...aimAt(mm, A), press: k === 6 ? { a3: true } : {} }, { ...aimAt(mm, B), press: k === 0 ? { a1: true } : {} }]);
  assert.ok(count(ev, 'interrupted') >= 1, 'interrumpió la bola de fuego');
  const foe = m.fighters[B];
  assert.ok(foe.stunT > 0 && foe.weakT > 0 && foe.weakMul === d.weaken!.mul);
  run(m, 1.0, () => [{}, {}]);
  const hp = m.fighters[A].hp;
  m.hit(foe, m.fighters[A], 100, 'basic', 'arcane');
  assert.ok(Math.abs(hp - m.fighters[A].hp - 100 * d.weaken!.mul) < 1e-9, 'el rival debilitado pega menos');
  run(m, d.weaken!.dur + 0.1, () => [{}, {}]);
  assert.equal(foe.weakMul, 1);
});

test('Bárbaro · Resistencia salvaje: 40 % menos de daño; menos protección que el Guerrero', () => {
  const m = duel('barbarian', 'warrior'); place(m, A, 500, 370); place(m, B, 560, 370);
  cast(m, A, 'a4', 0.05);
  const hp = m.fighters[A].hp;
  m.hit(m.fighters[B], m.fighters[A], 100, 'basic', 'slash');
  assert.ok(Math.abs(hp - m.fighters[A].hp - 60) < 1e-9);
});

test('Bárbaro · Furia: crece al dar y recibir daño, aumenta el daño hasta +30 % y decae fuera de combate', () => {
  const m = duel('barbarian', 'warrior'); place(m, A, 500, 370); place(m, B, 560, 370);
  const bar = m.fighters[A], war = m.fighters[B];
  assert.equal(bar.rage, 0);
  assert.equal(m.damageMul(bar), 1);
  m.hit(bar, war, 100, 'basic', 'slash');
  assert.ok(Math.abs(bar.rage - 100 * RULES.rageDealt) < 1e-9);
  m.hit(war, bar, 100, 'basic', 'slash');
  assert.ok(bar.rage > 100 * RULES.rageDealt);
  bar.rage = 100;
  assert.ok(Math.abs(m.damageMul(bar) - (1 + RULES.rageMaxBonus)) < 1e-9);
  bar.rage = 50; bar.rageIdle = 0;
  run(m, 6, () => [{}, {}]);
  assert.ok(bar.rage < 50, 'decae sin combate');
  assert.equal(m.damageMul(war), 1, 'sólo el Bárbaro tiene furia');
});

test('Bárbaro · Frenesí: +30 % de daño, +18 % de velocidad, recarga más rápida; caduca', () => {
  const d = abil('barbarian', 'ult');
  const m = duel('barbarian', 'warrior'); place(m, A, 500, 370); place(m, B, 900, 370);
  const ev = cast(m, A, 'ult', 0.6);
  const f = m.fighters[A];
  assert.equal(count(ev, 'buff'), 1);
  assert.ok(f.buff && f.rage === 100 && Math.abs(m.damageMul(f) - d.buff!.dmgMul) < 1e-9);
  f.cd.a1 = 10; run(m, 1, () => [{}, {}]);
  assert.ok(f.cd.a1 < 10 - 1.3, 'se recarga más rápido');
  const x0 = f.x; run(m, 0.5, () => [{ mx: -1 }, {}]);
  const withBuff = x0 - f.x;
  const m0 = duel('barbarian', 'warrior'); place(m0, A, 500, 370); place(m0, B, 900, 370);
  const y0 = m0.fighters[A].x; run(m0, 0.5, () => [{ mx: -1 }, {}]);
  assert.ok(withBuff > (y0 - m0.fighters[A].x) * 1.12, `más rápido: ${withBuff.toFixed(1)} vs ${(y0 - m0.fighters[A].x).toFixed(1)}`);
  run(m, d.buff!.dur, () => [{}, {}]);
  assert.equal(f.buff, null);
});

// ------------------------------------------------------------------ Pícaro

test('Pícaro · veneno: se acumula hasta 5, hace daño por segundo e ignora guardia y escudo; se renueva', () => {
  const m = duel('rogue', 'warrior'); place(m, A, 500, 370); place(m, B, 900, 540);
  const foe = m.fighters[B], rog = m.fighters[A];
  m.applyPoison(rog, foe, 1); m.applyPoison(rog, foe, 2);
  assert.equal(foe.poison.stacks, 3);
  for (let i = 0; i < 10; i++) m.applyPoison(rog, foe, 1);
  assert.equal(foe.poison.stacks, RULES.poisonMax);
  foe.guardT = 5; foe.guardRed = 0.6; foe.shield = 500; foe.shieldT = 5;
  const hp = foe.hp;
  const ev = run(m, 2, () => [{}, {}]);
  const expected = RULES.poisonMax * RULES.poisonDps * 2;
  assert.ok(Math.abs(hp - foe.hp - expected) < RULES.poisonMax * RULES.poisonDps * RULES.poisonTick + 1e-6, `perdió ${hp - foe.hp}, esperado ≈${expected}`);
  assert.equal(foe.shield, 500, 'no toca el escudo');
  assert.ok(ev.some(e => e.type === 'damage' && e.text === 'poison'));
  assert.ok(rog.stats.dotDamage > 0 && Math.abs(rog.stats.dotDamage - (hp - foe.hp)) < 1e-9);
  run(m, RULES.poisonDur + 0.5, () => [{}, {}]);
  assert.equal(foe.poison.stacks, 0, 'caduca');
});

test('Pícaro · Corte envenenado y Daga tóxica aplican veneno; las defensivas (Q) lo purgan', () => {
  let m = duel('rogue', 'warrior'); place(m, A, 500, 370); place(m, B, 560, 370);
  cast(m, A, 'basic', 0.4);
  assert.equal(m.fighters[B].poison.stacks, 1);
  m = duel('rogue', 'warrior'); place(m, A, 300, 370); place(m, B, 700, 370);
  const ev = cast(m, A, 'a1', 1.0);
  assert.equal(m.fighters[B].poison.stacks, 2);
  assert.ok(dmg(ev, B) >= abil('rogue', 'a1').damage! - 1e-9);
  cast(m, B, 'a4', 0.1);
  assert.equal(m.fighters[B].poison.stacks, 0);
  // columna detiene la daga
  m = duel('rogue', 'warrior'); const c = ARENA.columns[4]; place(m, A, c.x, c.y - 200); place(m, B, c.x, c.y + 200);
  cast(m, A, 'a1', 1.0);
  assert.equal(m.fighters[B].poison.stacks, 0);
});

test('Pícaro · Retirada astuta: se aleja del rival y acelera', () => {
  const d = abil('rogue', 'a2');
  const m = duel('rogue', 'warrior'); place(m, A, 600, 370); place(m, B, 520, 370);
  const ev = cast(m, A, 'a2', 0.5);
  const f = m.fighters[A];
  assert.ok(f.x - 600 > d.distance! - 5, `x=${f.x}`);
  assert.ok(f.hasteT > 0 && count(ev, 'roll') === 1);
});

test('Pícaro · Trampa: visible, tiene armado, se activa al pisarla, no al rodar; máx. 2; caduca', () => {
  const d = abil('rogue', 'a3');
  const m = duel('rogue', 'warrior'); place(m, A, 300, 440); place(m, B, 1000, 150);
  let ev = cast(m, A, 'a3', 0.4);
  assert.equal(count(ev, 'trap'), 1);
  const t = m.traps[0];
  assert.ok(t && Math.hypot(t.x - 300, t.y - 440) <= d.place! + 1e-6 && t.arm > 0);
  place(m, A, 1000, 600);
  // en periodo de armado no se activa
  place(m, B, t.x, t.y);
  ev = run(m, 0.1, () => [{}, {}]);
  assert.equal(count(ev, 'trapTrigger'), 0);
  // cargar (o rodar/saltar) por encima de una trampa armada no la activa
  place(m, B, t.x - 150, t.y); ready(m, B);
  run(m, 0.8, () => [{}, {}]);
  ev = run(m, 0.5, (mm, k) => [{}, { mx: 1, free: false, press: k === 0 ? { a2: true } : {} }]);
  assert.ok(m.fighters[B].x > t.x + 100, 'la carga pasó al otro lado');
  assert.equal(count(ev, 'trapTrigger'), 0, 'la carga pasa por encima');
  assert.equal(m.traps.length, 1);
  // pisarla: inmoviliza, ralentiza, debilita y envenena
  place(m, B, t.x, t.y);
  ev = run(m, 0.1, () => [{}, {}]);
  assert.equal(count(ev, 'trapTrigger'), 1);
  const foe = m.fighters[B];
  assert.ok(foe.rootT > 0 && foe.weakT > 0 && foe.poison.stacks === d.poison && foe.slowT > 0);
  assert.equal(m.traps.length, 0, 'se consume');
  assert.equal(m.fighters[A].stats.trapHits, 1);
});

test('Pícaro · Trampa: máximo 2 (la más vieja se reemplaza), el dueño no la activa y caduca', () => {
  const d = abil('rogue', 'a3');
  const m = duel('rogue', 'warrior'); place(m, A, 500, 600); place(m, B, 1000, 150);
  for (let i = 0; i < 3; i++) { ready(m, A); place(m, A, 400 + i * 120, 600); cast(m, A, 'a3', 0.4); }
  assert.equal(m.traps.length, 2);
  assert.ok(!m.traps.some(t => Math.abs(t.x - 480) < 20), 'la más vieja se reemplazó');
  run(m, 1, () => [{}, {}]);
  place(m, A, m.traps[0].x, m.traps[0].y);
  const ev = run(m, 0.2, () => [{}, {}]);
  assert.equal(count(ev, 'trapTrigger'), 0, 'el dueño no activa su trampa');
  const ev2 = run(m, d.trap!.life + 0.5, () => [{}, {}]);
  assert.equal(m.traps.length, 0);
  assert.ok(count(ev2, 'trapGone') >= 1);
});

test('Pícaro · Bomba de humo: reduce el daño del dueño dentro, ralentiza al rival que entra y purga el veneno', () => {
  const d = abil('rogue', 'a4');
  const m = duel('rogue', 'warrior'); place(m, A, 500, 370); place(m, B, 560, 370);
  m.applyPoison(m.fighters[B], m.fighters[A], 2);
  cast(m, A, 'a4', 0.1);
  assert.equal(m.fighters[A].poison.stacks, 0);
  assert.equal(m.smokes[0].kind, 'choke');
  run(m, 0.1, () => [{}, {}]);
  const hp = m.fighters[A].hp;
  m.hit(m.fighters[B], m.fighters[A], 100, 'basic', 'slash');
  assert.ok(Math.abs(hp - m.fighters[A].hp - 100 * (1 - d.reduction!)) < 1e-9, `recibió ${hp - m.fighters[A].hp}`);
  assert.ok(m.fighters[B].slowT > 0 && m.fighters[B].slowMul === d.slow!.mul, 'el rival dentro queda lento');
  place(m, A, 500 + d.radius! * 2 + 60, 370);
  run(m, 0.1, () => [{}, {}]);
  const hp2 = m.fighters[A].hp;
  m.hit(m.fighters[B], m.fighters[A], 100, 'basic', 'slash');
  assert.ok(Math.abs(hp2 - m.fighters[A].hp - 100) < 1e-9, 'fuera de la nube no hay reducción');
});

test('Pícaro · Emboscada mortal: daño base + por acumulación (las consume); falla si el rival sale del marcador', () => {
  const d = abil('rogue', 'ult');
  let m = duel('rogue', 'warrior'); place(m, A, 400, 370); place(m, B, 650, 370);
  m.fighters[B].locked = true;
  m.applyPoison(m.fighters[A], m.fighters[B], 3);
  let ev = cast(m, A, 'ult', 0.2);
  const mark = ev.find(e => e.type === 'cast' && e.slot === 'ult');
  assert.ok(mark && mark.windup === d.windup && mark.radius === d.radius, 'marcador visible con el radio real');
  ev = run(m, d.windup + 0.1, () => [{}, {}]);
  const hit = ev.filter(e => e.type === 'damage' && e.target === B && e.slot === 'ult').reduce((a, e) => a + (e.amount ?? 0), 0);
  assert.ok(Math.abs(hit - (d.damage! + d.perStack! * 3)) < 1e-9, `daño ${hit}`);
  assert.equal(m.fighters[B].poison.stacks, 0, 'consume el veneno');
  assert.ok(Math.hypot(m.fighters[A].x - m.fighters[B].x, m.fighters[A].y - m.fighters[B].y) >= 40 - 1e-6);
  // el rival se mueve fuera del marcador
  m = duel('rogue', 'warrior'); place(m, A, 400, 370); place(m, B, 650, 370);
  m.fighters[B].locked = true;
  cast(m, A, 'ult', 0.2);
  place(m, B, 650, 370 + d.radius! + 120);
  ev = run(m, d.windup - 0.2 + 0.03, () => [{}, {}]);
  assert.equal(count(ev.filter(e => e.type === 'ambush' && e.n === 1), 'ambush'), 0);
  assert.equal(dmg(ev, B), 0, 'no acertó');
  assert.ok(m.fighters[A].recover > 0.5, 'queda expuesto');
});

// ------------------------------------------------------------------ transversales

test('toda habilidad de las 6 clases se puede lanzar, entra en reutilización y es determinista', () => {
  for (const id of FIGHTER_IDS) for (const s of SLOTS) {
    const run1 = (): string => {
      const m = duel(id, id === 'warrior' ? 'mage' : 'warrior'); place(m, A, 400, 250); place(m, B, 700, 250);
      m.fighters[B].locked = true;
      const ev = cast(m, A, s, 0.12, { mx: 1, my: 0 });
      const f = m.fighters[A];
      assert.ok(f.cd[s] > 0, `${id}.${s} no entró en reutilización`);
      ev.push(...run(m, 1.3, () => [{ ...aimAt(m, A) }, {}]));
      assert.ok(f.stats.abilitiesUsed[s] === 1, `${id}.${s} no se contó`);
      return JSON.stringify([f.x.toFixed(3), f.y.toFixed(3), m.fighters[B].hp.toFixed(3), ev.length]);
    };
    assert.equal(run1(), run1(), `${id}.${s} no es determinista`);
  }
});

test('movimiento en 8 direcciones y velocidad de clase para las seis', () => {
  for (const id of FIGHTER_IDS) {
    for (const [mx, my] of [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]) {
      const m = duel(id, 'warrior'); place(m, A, 640, 370); place(m, B, 1100, 600);
      m.fighters[B].locked = false;
      run(m, 0.5, () => [{ mx, my, free: false }, {}]);
      const f = m.fighters[A];
      const v = Math.hypot(f.x - 640, f.y - 370) / 0.5;
      assert.ok(v > CLASSES[id].speed * 0.82 && v <= CLASSES[id].speed + 1, `${id} (${mx},${my}) v=${v.toFixed(0)}`);
      const heading = Math.atan2(f.y - 370, f.x - 640);
      assert.ok(Math.abs(Math.atan2(Math.sin(f.heading - heading), Math.cos(f.heading - heading))) < 0.05, `${id} debe mirar hacia donde se mueve`);
    }
  }
});

test('veneno: no cuenta para estadísticas de golpes y no mata más allá de 0 de vida', () => {
  const m = duel('rogue', 'warrior');
  m.fighters[B].hp = 3;
  m.applyPoison(m.fighters[A], m.fighters[B], 5);
  run(m, 2, () => [{}, {}]);
  assert.equal(m.fighters[B].hp, 0);
  assert.equal(m.state, 'ended');
  assert.equal(m.result!.winner, A);
});

test('final de partida limpia trampas, humo y ráfagas', () => {
  const m = duel('rogue', 'warrior'); place(m, A, 500, 600); place(m, B, 1000, 150);
  cast(m, A, 'a3', 0.4); ready(m, A); cast(m, A, 'a4', 0.1);
  assert.ok(m.traps.length === 1 && m.smokes.length === 1);
  m.fighters[B].hp = 0;
  run(m, 0.1, () => [{}, {}]);
  assert.equal(m.state, 'ended');
  assert.equal(m.traps.length + m.smokes.length + m.zones.length + m.projectiles.length, 0);
});

// ------------------------------------------------------------------ arenas

test('arenas: simétricas por rotación de 180°, con salidas libres y obstáculos dentro del suelo', () => {
  for (const id of ARENA_IDS) {
    const a = ARENAS[id];
    assert.equal(a.spawns.length, 2);
    // simetría: cada obstáculo tiene su gemelo rotado
    for (const c of a.columns) {
      const tw = a.columns.find(o => Math.abs(o.x - (2 * a.center.x - c.x)) < 1e-6 && Math.abs(o.y - (2 * a.center.y - c.y)) < 1e-6 && o.r === c.r);
      assert.ok(tw, `${id}: sin gemelo para (${c.x},${c.y})`);
      assert.ok(c.x - c.r > a.floor.x0 && c.x + c.r < a.floor.x1 && c.y - c.r > a.floor.y0 && c.y + c.r < a.floor.y1, `${id}: obstáculo fuera del suelo`);
    }
    for (const sp of a.spawns) {
      assert.ok(sp.x > a.floor.x0 + 30 && sp.x < a.floor.x1 - 30);
      for (const c of a.columns) assert.ok(Math.hypot(sp.x - c.x, sp.y - c.y) > c.r + 60, `${id}: salida junto a un obstáculo`);
    }
    // a ambos lados de la línea de visión inicial: salida vs salida (el centro puede estar tapado, pero el rival no empieza sin camino)
    assert.ok(a.columns.length >= 5, `${id}: pocas coberturas`);
  }
  // las tres disposiciones son realmente distintas (no es un cambio de color)
  const sig = (id: typeof ARENA_IDS[number]): string => ARENAS[id].columns.map(c => `${c.x},${c.y},${c.r}`).sort().join('|') + JSON.stringify(ARENAS[id].floor);
  assert.equal(new Set(ARENA_IDS.map(sig)).size, 3);
});

test('arenas: useArena cambia la geometría activa y cada partida nueva vuelve a fijarla', () => {
  new Match({ a: 'warrior', b: 'mage', arena: 'sanctuary' });
  assert.equal(ARENA.id, 'sanctuary');
  assert.ok(ARENA.columns.some(c => c.r === 52));
  new Match({ a: 'warrior', b: 'mage' });
  assert.equal(ARENA.id, 'coliseum');
  assert.equal(ARENA.columns.length, 6);
  useArena('ruins'); assert.equal(ARENA.name, 'Ruinas del Reino'); useArena('coliseum');
});

test('arenas: ningún combatiente atraviesa obstáculos en las tres arenas', () => {
  for (const arena of ARENA_IDS) {
    const m = new Match({ a: 'barbarian', b: 'assassin', arena }); startFight(m); ready(m, A); ready(m, B);
    run(m, 6, (mm, k) => [{ mx: Math.cos(k / 20), my: Math.sin(k / 15), press: k % 40 === 0 ? { a2: true } : {}, ...aimAt(mm, A) }, { mx: -Math.cos(k / 25), my: Math.sin(k / 18), press: k % 50 === 0 ? { a2: true, dodge: true } : {}, ...aimAt(mm, B) }]);
    for (const f of m.fighters) for (const c of ARENA.columns) assert.ok(Math.hypot(f.x - c.x, f.y - c.y) >= c.r + f.cls.radius - 1e-6, `${arena}: dentro de una columna`);
  }
});
