import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Lee el tamaño de un WebP (VP8, VP8L o VP8X) sin dependencias. */
function webpSize(b: Buffer): { w: number; h: number } {
  assert.equal(b.toString('ascii', 0, 4), 'RIFF'); assert.equal(b.toString('ascii', 8, 12), 'WEBP');
  const f = b.toString('ascii', 12, 16);
  if (f === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  if (f === 'VP8L') { const v = b.readUInt32LE(21); return { w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff) }; }
  assert.equal(f, 'VP8 '); return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
}

const DIR = join(__dirname, '..', 'assets', 'ui', 'bg');
const MAX_KB: Record<string, number> = { bg_lobby: 300 };

test('los fondos de arte externo miden 1720×720 y respetan el peso máximo del inventario', () => {
  assert.ok(existsSync(DIR));
  const files = readdirSync(DIR).filter(f => f.endsWith('.webp'));
  assert.ok(files.length >= 1);
  for (const f of files) {
    const p = join(DIR, f), { w, h } = webpSize(readFileSync(p));
    assert.deepEqual([w, h], [1720, 720], `${f}: debe medir 1720×720`);
    assert.ok(statSync(p).size <= (MAX_KB[f.slice(0, -5)] ?? 300) * 1024, `${f}: pesa de más`);
  }
});

test('ningún fondo original (PNG fuente) viaja en el repositorio', () => {
  assert.equal(readdirSync(DIR).filter(f => /\.(png|jpg|jpeg)$/i.test(f)).length, 0);
});
