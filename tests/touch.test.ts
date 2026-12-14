import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLayout, stickVector, overlap, coverage, viewWidth, cssSize, BASE_W, MAX_W, VIEW_H, LayoutId } from '../src/game/touchLayout';

const WIDTHS = [1280, 1400, 1558, 1600, MAX_W];
const LAYOUTS: LayoutId[] = ['arc', 'compact'];

test('encuadre: el ancho lógico queda entre 1280 y 1720 y sigue la proporción', () => {
  assert.equal(viewWidth(16 / 9), 1280);
  assert.equal(viewWidth(4 / 3), BASE_W);
  assert.equal(viewWidth(20 / 9), 1600);
  assert.equal(viewWidth(5), MAX_W);
  assert.equal(viewWidth(NaN), 1280);
});

for (const layout of LAYOUTS) for (const w of WIDTHS) for (const scale of [0.8, 1, 1.3]) {
  test(`distribución ${layout}, ancho ${w}, escala ${scale}: sin superposición y dentro de la pantalla`, () => {
    const L = computeLayout(w, layout, scale);
    const gameplay = L.buttons.filter(b => b.key !== 'pause');
    assert.equal(overlap(gameplay), null, `se superponen ${overlap(gameplay)}`);
    for (const b of gameplay) {
      assert.ok(b.x - b.r >= 0 && b.x + b.r <= w, `${b.key} se sale a los lados`);
      assert.ok(b.y - b.r >= 0 && b.y + b.r <= VIEW_H, `${b.key} se sale arriba o abajo`);
    }
    // la zona del joystick no pisa los botones
    for (const b of gameplay) assert.ok(b.x - b.r > L.joystick.zoneX1, `${b.key} invade la zona del joystick`);
    // están los 7 botones de combate + objetivo + pausa
    assert.deepEqual(L.buttons.map(b => b.key).sort(), ['a1', 'a2', 'a3', 'a4', 'basic', 'dodge', 'lock', 'pause', 'ult'].sort());
  });
}

test('la distribución compacta ocupa menos pantalla que el arco', () => {
  const a = coverage(computeLayout(1600, 'arc').buttons, 1600), c = coverage(computeLayout(1600, 'compact').buttons, 1600);
  assert.ok(c.box < a.box && c.buttons < a.buttons, `${JSON.stringify(c)} vs ${JSON.stringify(a)}`);
});

test('tamaño táctil: en un celular de 390 px de alto, ningún botón de acción baja de 30 px CSS en arco', () => {
  const L = computeLayout(1558, 'arc');
  for (const b of L.buttons.filter(b => b.key !== 'pause')) assert.ok(cssSize(b.r, 390) >= 30, `${b.key}: ${cssSize(b.r, 390).toFixed(0)} px`);
});

test('joystick: zona muerta, proporcional y limitado', () => {
  assert.deepEqual([stickVector(0, 0, 84).mx, stickVector(0, 0, 84).my], [0, 0]);
  assert.equal(stickVector(5, 5, 84).mag, 0, 'dentro de la zona muerta no se mueve');
  const half = stickVector(42, 0, 84);
  assert.ok(half.mx > 0.3 && half.mx < 0.7 && half.my === 0, `medio recorrido = ${half.mx}`);
  const full = stickVector(500, 0, 84);
  assert.ok(Math.abs(full.mx - 1) < 1e-9, 'más allá del recorrido se limita a 1');
  const diag = stickVector(300, -300, 84);
  assert.ok(Math.hypot(diag.mx, diag.my) <= 1 + 1e-9);
  assert.ok(diag.mx > 0 && diag.my < 0);
});
