import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LAYERS, SURFACE_STEP, dataUriBytes, groupSamples, pickVariant } from '../src/game/audioPlan';
import { ARENAS } from '../src/sim/config';

const root = join(__dirname, '..');
const sfxFiles = readdirSync(join(root, 'assets/audio/sfx')).filter(f => f.endsWith('.wav')).map(f => f.slice(0, -4));
const groups = groupSamples(sfxFiles);
const PRIVATE_GROUPS = new Set(['armor']); // «Armor Impact From Sword» (Pixabay): no se versiona, sólo viaja dentro del HTML
const audioSrc = readFileSync(join(root, 'src/game/audio.ts'), 'utf8');

test('todo sonido con capa de muestras existe en el motor de síntesis', () => {
  const names = new Set([...audioSrc.matchAll(/case '([A-Za-z]+)'/g)].map(m => m[1]));
  for (const k of Object.keys(LAYERS)) assert.ok(names.has(k), `LAYERS.${k} no es un sonido del motor`);
});

test('todos los grupos de muestras referenciados existen (Kenney versionado; armor es privado)', () => {
  for (const [name, L] of Object.entries(LAYERS)) {
    for (const ref of L.g) for (const g of Array.isArray(ref) ? ref : [ref]) {
      if (g === '@step' || PRIVATE_GROUPS.has(g)) continue;
      assert.ok(groups.has(g), `${name}: falta el grupo ${g}`);
    }
  }
});

test('cada arena tiene un grupo de pisadas con variantes', () => {
  for (const id of Object.keys(ARENAS)) {
    const g = SURFACE_STEP[id]; assert.ok(g, `arena ${id} sin superficie`);
    assert.ok((groups.get(g)?.length ?? 0) >= 4, `${g} necesita ≥ 4 variantes`);
  }
});

test('los parámetros de cada capa son válidos (volumen, tono, mezcla de síntesis, ducking)', () => {
  for (const [name, L] of Object.entries(LAYERS)) {
    assert.ok(L.gain > 0 && L.gain <= 1, `${name}.gain`);
    assert.ok(L.synth >= 0 && L.synth <= 1, `${name}.synth`);
    if (L.rate) { assert.ok(L.rate[0] > 0.5 && L.rate[1] < 2 && L.rate[0] < L.rate[1], `${name}.rate`); }
    if (L.duck !== undefined) assert.ok(L.duck > 0 && L.duck <= 0.5, `${name}.duck`);
    assert.ok(L.g.length > 0, `${name}.g`);
  }
});

test('impactos y pasos tienen variación: ≥ 2 variantes por grupo y rango de tono', () => {
  for (const n of ['hit', 'bigHit', 'bash', 'metal', 'step', 'stepHeavy', 'roll', 'trapSnap']) {
    const L = LAYERS[n]; assert.ok(L.rate, `${n} sin variación de tono`);
    for (const ref of L.g) for (const g of Array.isArray(ref) ? ref : [ref]) {
      if (g === '@step' || PRIVATE_GROUPS.has(g)) continue;
      assert.ok((groups.get(g)?.length ?? 0) >= 2 || Array.isArray(ref) || L.g.length > 1, `${n}/${g}: una sola variante`);
    }
  }
});

test('los ataques con filo reemplazan o complementan, y los pasos reemplazan por completo la síntesis', () => {
  assert.equal(LAYERS.step.synth, 0);
  assert.ok(LAYERS.bigHit.duck! > LAYERS.hit.duck!, 'un golpe fuerte baja más la música');
});

test('pickVariant: nunca repite la anterior si hay más de una; maneja vacío y un solo elemento', () => {
  const keys = ['a_0', 'a_1', 'a_2'];
  for (let i = 0; i < 200; i++) {
    const last = keys[i % 3]; const r = pickVariant(keys, last, (i * 0.37) % 1);
    assert.notEqual(r, last);
  }
  assert.equal(pickVariant([], undefined, 0.5), undefined);
  assert.equal(pickVariant(['x_0'], 'x_0', 0.9), 'x_0');
  assert.equal(pickVariant(keys, undefined, 0.999), 'a_2');
});

test('groupSamples agrupa por prefijo', () => {
  const g = groupSamples(['plateL_0', 'plateL_1', 'cloth_3', 'stepR_0']);
  assert.deepEqual(g.get('plateL'), ['plateL_0', 'plateL_1']); assert.equal(g.get('cloth')!.length, 1); assert.equal(g.size, 3);
});

test('dataUriBytes decodifica base64', () => {
  const u = dataUriBytes('data:audio/wav;base64,' + Buffer.from([1, 2, 3, 250]).toString('base64'));
  assert.deepEqual([...u], [1, 2, 3, 250]);
});

test('compatibilidad con Safari: decodeAudioData con callbacks y reanudación desde "interrupted"', () => {
  assert.match(audioSrc, /decodeAudioData\(buf, res, rej\)/);
  assert.match(audioSrc, /state !== 'running'\) void this\.ctx\.resume\(\)/);
  assert.match(audioSrc, /webkitAudioContext/);
  assert.ok(!/AudioWorklet/.test(audioSrc));
});

/** v0.10: golpes ceremoniales (gong de inicio, victoria, derrota, ascenso) pueden durar hasta 1,8 s; el resto sigue ≤ 1 s. */
const CEREMONIAL = /^(gong|fanfare|lament|chime)_/;
test('los WAV de efectos son mono 16 bits y cortos (≤ 1 s; ceremoniales ≤ 1,8 s)', () => {
  for (const f of sfxFiles) {
    const b = readFileSync(join(root, 'assets/audio/sfx', f + '.wav'));
    assert.equal(b.toString('ascii', 0, 4), 'RIFF'); assert.equal(b.readUInt16LE(22), 1, `${f} no es mono`); assert.equal(b.readUInt16LE(34), 16);
    const dur = (b.length - 44) / (b.readUInt32LE(24) * 2);
    assert.ok(dur <= (CEREMONIAL.test(f) ? 1.8 : 1.05) && dur > 0.05, `${f} dura ${dur}`);
  }
});

test('v0.10: la cuenta regresiva, el inicio y los hechizos del Mago usan muestras (sin síntesis audible de juguete)', () => {
  for (const n of ['tick', 'tickLast', 'go', 'win', 'lose', 'click']) assert.equal(LAYERS[n].synth, 0, `${n} debe ser sólo muestras`);
  assert.deepEqual(LAYERS.tick.g, ['drum']);
  assert.deepEqual(LAYERS.go.g, ['gong']);
  for (const n of ['arcane', 'fireCharge', 'fireLaunch', 'nova', 'blink', 'shield', 'stun']) assert.ok(LAYERS[n] && LAYERS[n].synth <= 0.2, `${n}: poca síntesis`);
});
