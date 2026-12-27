import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CLASSES, FIGHTER_IDS, SLOTS } from '../src/sim/config';
import { CATALOG } from '../src/shop/catalog';
import { RANKS } from '../src/meta/ranks';

/** Valida el arte externo (v0.10, `tools/assets/prepare_art.py`) contra el código: nombres, medidas, pesos y que no viajen los PNG fuente. */
function webpSize(b: Buffer): { w: number; h: number } {
  assert.equal(b.toString('ascii', 0, 4), 'RIFF'); assert.equal(b.toString('ascii', 8, 12), 'WEBP');
  const f = b.toString('ascii', 12, 16);
  if (f === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  if (f === 'VP8L') { const v = b.readUInt32LE(21); return { w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff) }; }
  assert.equal(f, 'VP8 '); return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
}
const A = (...p: string[]): string => join(__dirname, '..', 'assets', ...p);
const kb = (f: string): number => statSync(f).size / 1024;

test('fondos: 1720×720 y ≤ 300 KB', () => {
  const files = readdirSync(A('ui', 'bg')).filter(f => f.endsWith('.webp'));
  for (const id of ['bg_lobby', 'bg_roster', 'bg_missions', 'bg_ranking', 'bg_armory', 'bg_hall_dim', 'bg_versus', 'bg_online', 'bg_results_win', 'bg_results_lose', 'bg_loading'])
    assert.ok(files.includes(id + '.webp'), 'falta ' + id);
  for (const f of files) { const p = A('ui', 'bg', f), { w, h } = webpSize(readFileSync(p)); assert.deepEqual([w, h], [1720, 720], f); assert.ok(kb(p) <= 300, `${f} pesa ${kb(p).toFixed(0)} KB`); }
});

test('íconos de habilidad: hay uno por cada habilidad de las seis clases (más la esquiva) y el atlas cuadra', () => {
  const j = JSON.parse(readFileSync(A('ui', 'icons', 'icons.json'), 'utf8')) as { cell: number; w: number; h: number; icons: Record<string, [number, number]> };
  const ids = new Set<string>();
  for (const c of FIGHTER_IDS) for (const s of SLOTS) { const a = (CLASSES[c].abilities as Record<string, { id: string } | undefined>)[s]; if (a) ids.add(a.id); }
  for (const id of ids) assert.ok(j.icons[id], 'sin ícono: ' + id);
  assert.equal(Object.keys(j.icons).length, ids.size, 'íconos de más');
  const { w, h } = webpSize(readFileSync(A('ui', 'icons', 'icons.webp'))); assert.deepEqual([w, h], [j.w, j.h]);
  for (const [x, y] of Object.values(j.icons)) assert.ok(x + j.cell <= w && y + j.cell <= h);
});

test('insignias: una por rango más «sin clasificar», atlas de celdas de 256', () => {
  const j = JSON.parse(readFileSync(A('ui', 'ranks', 'ranks.json'), 'utf8')) as { cell: number; w: number; h: number; ranks: Record<string, [number, number]> };
  for (const r of RANKS) assert.ok(j.ranks[r.id], 'sin insignia: ' + r.id);
  assert.ok(j.ranks.unranked); assert.equal(j.cell, 256);
  const { w, h } = webpSize(readFileSync(A('ui', 'ranks', 'ranks.webp'))); assert.deepEqual([w, h], [j.w, j.h]);
});

test('retratos: seis clases y el muñeco, 192×192', () => {
  for (const c of [...FIGHTER_IDS, 'dummy']) { const p = A('ui', 'portraits', c + '.webp'); assert.ok(existsSync(p), c); assert.deepEqual(Object.values(webpSize(readFileSync(p))), [192, 192]); assert.ok(kb(p) <= 40); }
});

test('héroes y apariencias: 6 clásicos + 24 looks con ancla y recorte coherentes', () => {
  const m = JSON.parse(readFileSync(A('heroes', 'art', 'art.json'), 'utf8')) as Record<string, { w: number; h: number; ax: number; ay: number }>;
  for (const c of FIGHTER_IDS) assert.ok(m['hero_' + c], 'falta hero_' + c);
  const looks = CATALOG.filter(i => i.category === 'appearance' && !i.id.endsWith('_classic'));
  assert.equal(looks.length, 24);
  for (const l of looks) assert.ok(m[l.id], 'falta ' + l.id);
  for (const [id, e] of Object.entries(m)) {
    const p = A('heroes', 'art', id + '.webp'), s = webpSize(readFileSync(p));
    assert.deepEqual([s.w, s.h], [e.w, e.h], id);
    assert.ok(e.ax > 0 && e.ax < e.w && e.ay > 0 && e.ay <= e.h + 4, 'ancla fuera del recorte: ' + id);
    assert.ok(e.h >= 600 && e.h <= 700, `${id}: altura de personaje inesperada (${e.h})`);
    assert.ok(kb(p) <= 110, `${id} pesa ${kb(p).toFixed(0)} KB`);
  }
});

test('tienda: arte para todo ítem salvo los títulos (que son sólo texto)', () => {
  const m = JSON.parse(readFileSync(A('shop', 'shop.json'), 'utf8')) as Record<string, { w: number; h: number }>;
  const need = CATALOG.filter(i => i.category !== 'appearance' && i.category !== 'title');
  for (const i of need) assert.ok(m[i.id], 'falta arte de ' + i.id);
  assert.equal(Object.keys(m).length, need.length);
  for (const [id, e] of Object.entries(m)) { const p = A('shop', id + '.webp'); assert.deepEqual(Object.values(webpSize(readFileSync(p))), [e.w, e.h], id); assert.ok(kb(p) <= 70, `${id} pesa ${kb(p).toFixed(0)} KB`); }
});

test('ningún PNG/JPG «master» viaja en el repositorio de arte', () => {
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  const bad = [...walk(A('ui')), ...walk(A('shop')), ...walk(A('heroes', 'art')), ...walk(A('arenas')), ...walk(A('fx'))].filter(f => /\.(png|jpe?g)$/i.test(f));
  assert.deepEqual(bad, []);
});

// ---------------------------------------------------------------- combate (v0.10, paquetes 06 y 07)
import { ARENAS, ARENA_IDS } from '../src/sim/config';
import { PIECE_BY_RADIUS } from '../src/game/arenaPieces';
test('arenas: cada obstáculo de la simulación tiene su pieza de arte y el suelo coincide con ARENAS', () => {
  const m = JSON.parse(readFileSync(A('arenas', 'arenas.json'), 'utf8')) as { off: number; arenas: Record<string, { floor: number[]; pieces: Record<string, { w: number; h: number; ax: number; ay: number; foot: number }>; light?: { maxAlpha: number; scale: number }; decal?: { w: number; h: number } }> };
  assert.equal(m.off, 220);
  for (const id of ARENA_IDS) {
    const A_ = ARENAS[id], e = m.arenas[id];
    assert.deepEqual(e.floor, [A_.floor.x0, A_.floor.y0, A_.floor.x1, A_.floor.y1], id + ': el suelo del arte debe ser el de la simulación');
    for (const c of A_.columns) {
      const piece = PIECE_BY_RADIUS[id][c.r];
      assert.ok(piece, `${id}: sin pieza para el radio ${c.r}`);
      const p = e.pieces[piece]; assert.ok(p, `${id}: falta ${piece}`);
      assert.ok(p.ax > 0 && p.ax < p.w && p.ay > 0 && p.ay <= p.h, `${id}/${piece}: ancla fuera de la pieza`);
      assert.ok(Math.abs(p.foot / 2 - c.r) <= 8, `${id}/${piece}: la huella Ø${p.foot} no corresponde al radio físico ${c.r}`);
    }
    for (const piece of Object.values(PIECE_BY_RADIUS[id])) assert.ok(existsSync(A('arenas', id, piece + '.webp')), piece);
    const b = webpSize(readFileSync(A('arenas', id, 'base.webp'))); assert.deepEqual([b.w, b.h], [1720, 720]);
    assert.ok(kb(A('arenas', id, 'base.webp')) <= 320, id + ': base demasiado pesada');
    assert.ok(e.light && e.light.maxAlpha <= 40, id + ': la luz debe ser muy tenue');
  }
});
test('VFX: el atlas trae los 12 fotogramas esperados y respeta sus medidas', () => {
  const j = JSON.parse(readFileSync(A('fx', 'fx.json'), 'utf8')) as { w: number; h: number; frames: Record<string, number[]> };
  const want = ['fireball', 'arcane_orb', 'frost_nova', 'ring', 'crescent', 'smoke', 'glow', 'ember', 'spark', 'arrow', 'dagger', 'ice'];
  assert.deepEqual(Object.keys(j.frames).sort(), [...want].sort());
  const { w, h } = webpSize(readFileSync(A('fx', 'fx.webp'))); assert.deepEqual([w, h], [j.w, j.h]);
  for (const [n, [x, y, fw, fh]] of Object.entries(j.frames)) assert.ok(x >= 0 && y >= 0 && x + fw <= w && y + fh <= h, n);
  assert.deepEqual(j.frames.arrow.slice(2), [46, 12]); assert.deepEqual(j.frames.dagger.slice(2), [30, 12]); assert.deepEqual(j.frames.ice.slice(2), [20, 34]);
  assert.ok(kb(A('fx', 'fx.webp')) <= 150);
});
test('HUD de combate: marcos con las medidas del pack', () => {
  for (const [n, sz] of Object.entries({ hud_panel: [384, 384], hud_health_frame_gold: [320, 32], hud_health_frame_silver: [320, 32], hud_ability_frame: [88, 88] })) {
    const s = webpSize(readFileSync(A('ui', 'combat', n + '.webp'))); assert.deepEqual([s.w, s.h], sz, n);
  }
});

// ---------------------------------------------------------------- muñeco de entrenamiento (pack 08)
test('muñeco: atlas de 8 vistas de 224 px con el pivote del pack, liviano y sin PNG', () => {
  const j = JSON.parse(readFileSync(join(__dirname, '..', 'assets/dummy/dummy.json'), 'utf8'));
  assert.equal(j.cell, 224);
  assert.deepEqual(j.anchor, [112, 192.64]);
  assert.deepEqual(Object.keys(j.frames), ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);
  Object.values(j.frames as Record<string, number[]>).forEach(([x, y, w, h], i) => { assert.equal(x, i * 224); assert.equal(y, 0); assert.equal(w, 224); assert.equal(h, 224); });
  const f = statSync(join(__dirname, '..', 'assets/dummy/dummy.webp'));
  assert.ok(f.size < 80 * 1024, `muñeco ${f.size} B`);
});
