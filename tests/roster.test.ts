import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTER_IDS, CLASSES, ARENA_IDS, ARENAS, SLOTS } from '../src/sim/config';
import { MatchInput, applyResult, mostUsedClass, newProfile, sanitizeProfile } from '../src/game/profile';
import { dirAngle, dirIndex } from '../src/game/dirs';
import { NEW_ICON_IDS } from '../src/game/icons';

/** Pruebas v0.5 de la capa de datos de los seis luchadores (perfil, iconos, direcciones). Las de navegador están en tests/browser/roster.py. */

const mi = (o: Partial<MatchInput> = {}): MatchInput => ({ id: 'x' + Math.random(), ranked: true, player: 'assassin', rival: 'archer', diff: 'normal', winner: 0, time: 40, dealt: 800, taken: 300, interrupts: 1, projFired: 2, projHit: 1, meleeThrown: 9, meleeHit: 6, ...o });

test('el perfil nuevo tiene registro por cada uno de los seis luchadores', () => {
  const p = newProfile();
  assert.deepEqual(Object.keys(p.byClass).sort(), [...FIGHTER_IDS].sort());
  assert.equal(FIGHTER_IDS.length, 6);
});

test('un perfil guardado en v0.4 (sólo Guerrero y Mago) se carga sin perder datos y completa las clases nuevas', () => {
  const old = newProfile() as unknown as Record<string, unknown>;
  old.byClass = { warrior: { played: 5, wins: 3, losses: 2, draws: 0, damage: 900 }, mage: { played: 2, wins: 1, losses: 1, draws: 0, damage: 300 } };
  const p = sanitizeProfile(old);
  assert.equal(p.byClass.warrior.played, 5);
  assert.equal(p.byClass.rogue.played, 0);
  assert.equal(mostUsedClass(p), 'warrior');
});

test('las estadísticas por luchador se acumulan para cada clase nueva', () => {
  const p = newProfile();
  for (const cls of FIGHTER_IDS) { applyResult(p, mi({ player: cls, rival: 'warrior', winner: 0 })); applyResult(p, mi({ player: cls, rival: 'mage', winner: 1 })); }
  for (const cls of FIGHTER_IDS) { assert.equal(p.byClass[cls].played, 2); assert.equal(p.byClass[cls].wins, 1); assert.equal(p.byClass[cls].losses, 1); }
  assert.equal(p.history.length, 12);
});

test('el historial conserva las clases nuevas tras guardar y volver a validar', () => {
  const p = newProfile(); applyResult(p, mi({ player: 'barbarian', rival: 'rogue' }));
  const q = sanitizeProfile(JSON.parse(JSON.stringify(p)));
  assert.equal(q.history[0].player, 'barbarian'); assert.equal(q.history[0].rival, 'rogue');
});

test('una clase desconocida en el historial guardado se descarta en vez de romper la pantalla de estadísticas', () => {
  const p = newProfile(); applyResult(p, mi());
  const raw = JSON.parse(JSON.stringify(p)); raw.history[0].player = 'dragon';
  const q = sanitizeProfile(raw);
  assert.ok(q.history.every(h => (FIGHTER_IDS as string[]).includes(h.player)));
});

test('cada habilidad de cada luchador tiene icono propio registrado (o es uno de los 13 originales)', () => {
  const ORIGINAL = ['cut', 'power', 'charge', 'stun', 'guard', 'fury', 'missile', 'fireball', 'blink', 'nova', 'barrier', 'storm', 'dodge'];
  const known = new Set([...ORIGINAL, ...NEW_ICON_IDS]);
  for (const id of FIGHTER_IDS) for (const s of SLOTS) {
    const ab = CLASSES[id].abilities[s]; assert.ok(ab, `${id}.${s} existe`);
    assert.ok(known.has(ab!.id), `icono de ${id}.${s} (${ab!.id})`);
  }
  // ningún icono se repite entre luchadores distintos (identidad visual propia), salvo la esquiva común
  const seen = new Map<string, string>();
  for (const id of FIGHTER_IDS) for (const s of SLOTS) { const a = CLASSES[id].abilities[s]!.id; if (a === 'dodge') continue; assert.ok(!seen.has(a), `${a} repetido en ${id} y ${seen.get(a)}`); seen.set(a, id); }
});

test('cada luchador tiene descripción, consejos, fortalezas y debilidades para la pantalla de selección', () => {
  for (const id of FIGHTER_IDS) {
    const c = CLASSES[id];
    assert.ok(c.role && c.style.length > 20, id); assert.ok((c.strengths?.length ?? 0) >= 1, id); assert.ok((c.weaknesses?.length ?? 0) >= 1, id); assert.ok((c.tips?.length ?? 0) >= 1, id);
    assert.ok(c.ratings.movilidad >= 1 && c.ratings.dano >= 1 && c.ratings.defensa >= 1, id);
  }
});

test('las ocho direcciones de los sprites cubren los 360° y son coherentes con el ángulo de pantalla', () => {
  const seen = new Set<number>();
  for (let d = 0; d < 8; d++) { assert.equal(dirIndex(dirAngle(d)), d); seen.add(dirIndex(dirAngle(d) + 0.2)); }
  assert.equal(seen.size, 8);
  assert.equal(dirIndex(0), 2); // este
  assert.equal(dirIndex(Math.PI / 2), 4); // sur (hacia abajo en pantalla)
  assert.equal(dirIndex(-Math.PI / 2), 0); // norte
});

test('las tres arenas son distintas y simétricas por giro de 180° (mismas oportunidades para los dos lados)', () => {
  assert.equal(ARENA_IDS.length, 3);
  const sigs = new Set<string>();
  for (const id of ARENA_IDS) {
    const A = ARENAS[id];
    sigs.add(JSON.stringify(A.columns.map(c => [c.x, c.y, c.r]).sort()));
    const cx = (A.floor.x0 + A.floor.x1) / 2, cy = (A.floor.y0 + A.floor.y1) / 2;
    for (const c of A.columns) assert.ok(A.columns.some(o => Math.abs(o.x - (2 * cx - c.x)) < 1.5 && Math.abs(o.y - (2 * cy - c.y)) < 1.5 && o.r === c.r), `${id}: obstáculo sin pareja simétrica en (${c.x},${c.y})`);
    assert.ok(Math.abs(A.spawns[0].x + A.spawns[1].x - 2 * cx) < 1.5 && Math.abs(A.spawns[0].y + A.spawns[1].y - 2 * cy) < 1.5, `${id}: salidas simétricas`);
  }
  assert.equal(sigs.size, 3, 'ninguna arena es sólo un recoloreo de otra');
});
