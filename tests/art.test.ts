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
  const bad = [...walk(A('ui')), ...walk(A('shop')), ...walk(A('heroes', 'art'))].filter(f => /\.(png|jpe?g)$/i.test(f));
  assert.deepEqual(bad, []);
});
