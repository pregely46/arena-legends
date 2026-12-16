import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { FIGHTER_IDS } from '../src/sim/config';
import { KV, newProfile } from '../src/meta/profile';
import { Progress, applyMatch, newProgress } from '../src/meta/progress';
import type { MatchSummary } from '../src/meta/types';
import { levelInfo } from '../src/meta/xp';
import { CATALOG, ITEM_BY_ID, aiLook, itemExists, itemFits, resolveEquipped } from '../src/shop/catalog';
import { ECON } from '../src/shop/config';
import { awardItem, equipItem, fitsSlot, grant, grantStarter, purchase, restoreClass, unequipSlot } from '../src/shop/economy';
import { DEFAULT_LAYERS, LOOKS, TINTS, defaultLookId, resolveLook } from '../src/shop/looks';
import { achievementCoins, applyLines, matchCoins, planMatchRewards, retroactive, syncRewardItems, challengeCoins } from '../src/shop/rewards';
import { LocalShopService } from '../src/shop/service';
import { SHOP_KEY, ShopState, loadShop, newShop, sanitizeShop, saveShop } from '../src/shop/state';
import { PRICE_BAND } from '../src/shop/types';

const NOW = new Date(2026, 11, 15, 12, 0, 0).getTime();
let n = 0;
const ms = (o: Partial<MatchSummary> = {}): MatchSummary => ({ id: 's' + ++n, mode: 'casual', ranked: false, player: 'warrior', rival: 'mage', diff: 'normal', arena: 'coliseum', winner: 0, time: 60, dealt: 400, taken: 200, interrupts: 0, ultInterrupts: 0, dodges: 0, bigDodges: 0, projFired: 0, projHit: 0, meleeThrown: 8, meleeHit: 5, hpFrac: 0.6, ...o });
const mem = (): KV & { d: Record<string, string> } => { const d: Record<string, string> = {}; return { d, getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };
const fresh = (): { p: ReturnType<typeof newProfile>; g: Progress; s: ShopState } => ({ p: newProfile(), g: newProgress(NOW), s: newShop(NOW) });
const shopItems = CATALOG.filter(i => i.acquire.how === 'shop');
const cheap = (cls?: string) => shopItems.filter(i => i.acquire.how === 'shop' && i.acquire.currency === 'coins' && (!cls || i.cls === cls)).sort((a, b) => (a.acquire as { price: number }).price - (b.acquire as { price: number }).price)[0];

// ------------------------------------------------------------------ catálogo
test('catálogo: ids únicos, rarezas con precios dentro de su banda, compatibilidad y datos visuales completos', () => {
  const ids = CATALOG.map(i => i.id); assert.equal(new Set(ids).size, ids.length);
  for (const i of shopItems) {
    assert.ok(i.acquire.how === 'shop'); if (i.acquire.how !== 'shop') continue;
    if (i.acquire.currency === 'coins') { const [lo, hi] = PRICE_BAND[i.rarity]; assert.ok(i.acquire.price >= lo && i.acquire.price <= hi, `${i.id}: ${i.acquire.price} fuera de ${lo}-${hi}`); }
    assert.ok(i.acquire.price > 0);
  }
  for (const i of CATALOG) {
    if (i.category === 'appearance') { assert.ok(i.look && LOOKS[i.look], i.id); assert.equal(LOOKS[i.look!].cls, i.cls); }
    if (['weapon', 'equipment'].includes(i.category)) assert.ok(i.cls && i.slot && i.layers, i.id);
    assert.ok(['kaykit-cc0', 'original'].includes(i.license));
  }
  assert.ok(CATALOG.some(i => i.rarity === 'legendary') && CATALOG.some(i => i.rarity === 'epic'));
  for (const c of FIGHTER_IDS) assert.ok(CATALOG.filter(i => i.cls === c && i.category === 'appearance').length >= 3, `apariencias de ${c}`);
});
test('catálogo: toda capa y todo recoloreo que usa un objeto existe (atlas horneado y regla de color)', () => {
  const layerOk = (cls: string, layer: string): boolean => existsSync(join('assets/sprites', cls, 'layers', layer, 'manifest.json'));
  for (const [id, l] of Object.entries(LOOKS)) {
    if (l.body) assert.ok(TINTS[l.body], `${id}: recoloreo del cuerpo ${l.body}`);
    for (const p of Object.values(l.layers)) { assert.ok(layerOk(l.cls, p!.layer), `${id}: capa ${p!.layer}`); if (p!.tint) assert.ok(TINTS[p!.tint], `${id}: ${p!.tint}`); }
  }
  for (const i of CATALOG) for (const p of Object.values(i.layers ?? {})) { assert.ok(layerOk(i.cls!, p!.layer), `${i.id}: capa ${p!.layer}`); if (p!.tint) assert.ok(TINTS[p!.tint], `${i.id}: ${p!.tint}`); }
  for (const c of FIGHTER_IDS) for (const p of Object.values(DEFAULT_LAYERS[c])) assert.ok(layerOk(c, p!.layer), `${c}: ${p!.layer}`);
});
test('el cuerpo horneado trae las puntas y animaciones (la sincronía con la simulación no cambia) y las capas comparten encuadre', () => {
  for (const c of FIGHTER_IDS) {
    const m = JSON.parse(readFileSync(join('assets/sprites', c, 'manifest.json'), 'utf8'));
    assert.equal(m.layered, true); assert.ok(m.anims.idle && m.anims.basic && m.anims.victory && m.tips.basic);
    for (const f of readdirSync(join('assets/sprites', c, 'layers'))) {
      const lm = JSON.parse(readFileSync(join('assets/sprites', c, 'layers', f, 'manifest.json'), 'utf8'));
      assert.equal(lm.cell, m.cell); assert.deepEqual(lm.anchor, m.anchor); assert.equal(lm.scale, m.scale);
    }
  }
});
test('las apariencias no tocan el combate: ni la simulación ni la IA importan nada de la tienda', () => {
  const bad: string[] = [];
  const walk = (dir: string): void => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.ts') && /from '[^']*(shop|looks|catalog)/.test(readFileSync(p, 'utf8'))) bad.push(p); } };
  walk('src/sim'); assert.deepEqual(bad, []);
});

// ------------------------------------------------------------------ equipamiento visual
test('resolveLook: capas de la clase → apariencia → objetos equipados; una apariencia ajena se ignora', () => {
  const base = resolveLook('warrior', defaultLookId('warrior'));
  assert.deepEqual(base.layers.map(l => l.layer), ['cape.red', 'main.sword', 'off.badge']);
  const dark = resolveLook('warrior', 'look_warrior_dark'); assert.equal(dark.body, 'metal-dark');
  assert.equal(dark.layers.find(l => l.slot === 'off')!.layer, 'off.round');
  assert.equal(resolveLook('mage', 'look_warrior_dark').look, defaultLookId('mage'), 'apariencia de otra clase');
  assert.notEqual(dark.key, base.key);
  const eq = resolveEquipped('warrior', { look: 'look_warrior_dark', weapon: 'wp_warrior_axe' });
  assert.equal(eq.layers.find(l => l.slot === 'main')!.layer, 'main.axe');
});
test('IA: usa sólo apariencias compatibles de su clase y es configurable por azar', () => {
  for (const c of FIGHTER_IDS) {
    assert.equal(aiLook(c, () => 0.99), null);
    for (let i = 0; i < 12; i++) { const l = aiLook(c, () => (i + 1) / 13 * 0.49); assert.ok(l && l.cls === c && LOOKS[l.look].cls === c); }
  }
});

// ------------------------------------------------------------------ economía
test('regalo inicial: una sola vez, también tras recargar; sin saldo negativo', () => {
  const s = newShop(NOW); assert.equal(grantStarter(s), true); assert.equal(s.coins, ECON.starter.coins);
  assert.equal(grantStarter(s), false); assert.equal(s.coins, ECON.starter.coins);
  const k = mem(); saveShop(k, s); const again = loadShop(k, itemExists, itemFits); assert.equal(again.coins, 500); assert.equal(grantStarter(again), false);
});
test('compra: valida saldo, descuenta una vez, añade al inventario y rechaza repeticiones', () => {
  const s = newShop(NOW); grantStarter(s); const it = cheap()!;
  const price = (it.acquire as { price: number }).price;
  const r = purchase(s, it, 'op1'); assert.equal(r.ok, true); assert.equal(s.coins, 500 - price); assert.ok(s.owned.includes(it.id));
  assert.deepEqual(purchase(s, it, 'op2'), { ok: false, error: 'owned' });
  assert.deepEqual(purchase(s, ITEM_BY_ID[shopItems[3].id], 'op1'), { ok: false, error: 'duplicate' });
  assert.equal(s.coins, 500 - price, 'repetir no cobra');
  const big = shopItems.find(i => i.rarity === 'legendary' && i.acquire.how === 'shop' && i.acquire.currency === 'coins')!;
  const f = purchase(s, big, 'op3'); assert.equal(f.ok, false); if (!f.ok) { assert.equal(f.error, 'funds'); assert.equal(f.missing, (big.acquire as { price: number }).price - s.coins); }
  assert.ok(s.coins >= 0 && !s.owned.includes(big.id));
  assert.deepEqual(purchase(s, undefined, 'x'), { ok: false, error: 'unknown' });
  const reward = CATALOG.find(i => i.acquire.how === 'reward')!; assert.deepEqual(purchase(s, reward, 'op4'), { ok: false, error: 'notForSale' });
  assert.deepEqual(purchase(s, { ...it, id: 'zz', available: false }, 'op5'), { ok: false, error: 'unavailable' });
});
test('compra con gemas: se descuentan las gemas y no las monedas', () => {
  const s = newShop(NOW); s.gems = 70; s.coins = 10; const it = CATALOG.find(i => i.acquire.how === 'shop' && i.acquire.currency === 'gems')!;
  assert.equal(purchase(s, it, 'g1').ok, true); assert.equal(s.gems, 70 - (it.acquire as { price: number }).price); assert.equal(s.coins, 10);
});
test('servicio local: si el guardado falla, la compra se deshace (nunca se pierden monedas sin objeto)', () => {
  const s = newShop(NOW); grantStarter(s); let ok = false; const it = cheap()!;
  const svc = new LocalShopService({ state: s, items: CATALOG, persist: () => ok });
  const r = svc.buy(it.id, 'a'); assert.deepEqual(r, { ok: false, error: 'storage' }); assert.equal(s.coins, 500); assert.equal(s.owned.length, 0); assert.equal(s.ops.length, 0);
  ok = true; assert.equal(svc.buy(it.id, 'a').ok, true); assert.equal(svc.state().coins, 500 - (it.acquire as { price: number }).price);
});
test('servicio local: onOwned se llama tras comprar un cosmético de perfil', () => {
  const s = newShop(NOW); s.coins = 5000; let got = ''; const svc = new LocalShopService({ state: s, items: CATALOG, persist: () => true, onOwned: i => { got = i.cos ?? ''; } });
  const it = CATALOG.find(i => i.cos === 'fr_rose')!; assert.equal(svc.buy(it.id, 'c1').ok, true); assert.equal(got, 'fr_rose');
});
test('equipar: sólo lo poseído y compatible; quitar; restaurar el aspecto original', () => {
  const s = newShop(NOW); s.coins = 9000; const dark = ITEM_BY_ID.look_warrior_dark, axe = ITEM_BY_ID.wp_warrior_axe, wand = ITEM_BY_ID.wp_mage_wand;
  assert.deepEqual(equipItem(s, dark, 'warrior'), { ok: false, error: 'notOwned' });
  purchase(s, dark, 'e1'); purchase(s, axe, 'e2'); purchase(s, wand, 'e3');
  assert.deepEqual(equipItem(s, dark, 'warrior'), { ok: true }); assert.equal(s.equip.warrior.look, 'look_warrior_dark');
  assert.deepEqual(equipItem(s, dark, 'mage'), { ok: false, error: 'wrongClass' }); assert.deepEqual(equipItem(s, wand, 'warrior'), { ok: false, error: 'wrongClass' });
  assert.deepEqual(equipItem(s, axe, 'warrior'), { ok: true }); assert.equal(s.equip.warrior.weapon, 'wp_warrior_axe');
  unequipSlot(s, 'warrior', 'weapon'); assert.equal(s.equip.warrior.weapon, undefined);
  equipItem(s, axe, 'warrior'); restoreClass(s, 'warrior'); assert.deepEqual(s.equip.warrior, { look: defaultLookId('warrior') });
  assert.equal(fitsSlot(axe, 'warrior', 'weapon'), true); assert.equal(fitsSlot(axe, 'warrior', 'cape'), false);
  unequipSlot(s, 'warrior', 'look'); assert.equal(s.equip.warrior.look, defaultLookId('warrior'), 'quitar la apariencia vuelve a la clásica');
});
test('persistencia: inventario y equipamiento sobreviven a recargar; el estado dañado se sanea', () => {
  const s = newShop(NOW); s.coins = 9000; for (const id of ['look_warrior_dark', 'wp_warrior_axe', 'eq_warrior_cape_black']) purchase(s, ITEM_BY_ID[id], 'p' + id);
  for (const id of ['look_warrior_dark', 'wp_warrior_axe', 'eq_warrior_cape_black']) equipItem(s, ITEM_BY_ID[id], 'warrior');
  const k = mem(); assert.ok(saveShop(k, s)); const r = loadShop(k, itemExists, itemFits);
  assert.deepEqual(r.owned, s.owned); assert.deepEqual(r.equip.warrior, s.equip.warrior); assert.equal(r.coins, s.coins);
  // estructura dañada
  const bad = sanitizeShop({ v: 1, coins: -50, gems: 'x', owned: ['nope', 'wp_warrior_axe', 'wp_warrior_axe', 5], equip: { warrior: { look: 'look_mage_pyro', weapon: 'wp_warrior_axe' }, mage: { weapon: 'wp_warrior_axe' } }, claimed: [1, 'a'], tx: [{ id: 1 }, null], prefs: { favorite: 'zzz', banner: 'x' } }, itemExists, itemFits, NOW);
  assert.equal(bad.coins, 0); assert.equal(bad.gems, 0); assert.deepEqual(bad.owned, ['wp_warrior_axe']);
  assert.equal(bad.equip.warrior.look, defaultLookId('warrior'), 'apariencia ajena'); assert.equal(bad.equip.warrior.weapon, 'wp_warrior_axe'); assert.equal(bad.equip.mage.weapon, undefined, 'arma de otra clase');
  assert.deepEqual(bad.claimed, ['a']); assert.deepEqual(bad.tx, []); assert.equal(bad.prefs.favorite, '');
  assert.equal(sanitizeShop('basura', itemExists, itemFits).coins, 0);
  // principal dañado → copia de seguridad
  k.d[SHOP_KEY + '.bak'] = JSON.stringify(s); k.d[SHOP_KEY] = '{{{'; assert.equal(loadShop(k, itemExists, itemFits).coins, s.coins);
});
test('las recompensas no se cobran dos veces (mismo id)', () => {
  const s = newShop(NOW); assert.equal(grant(s, 'x', 100, 0, 'r'), true); assert.equal(grant(s, 'x', 100, 0, 'r'), false); assert.equal(s.coins, 100);
  assert.equal(grant(s, 'y', -50, -5, 'r'), true); assert.equal(s.coins, 100, 'nunca resta'); assert.equal(s.gems, 0);
  assert.equal(awardItem(s, ITEM_BY_ID.wp_warrior_mastery), true); assert.equal(awardItem(s, ITEM_BY_ID.wp_warrior_mastery), false);
});

// ------------------------------------------------------------------ monedas por partidas
test('monedas de partida: valores configurados, sin monedas por abandono ni partidas inválidas', () => {
  const b = { winner: 0, ranked: false, diff: 'normal' as const, time: 60, abandoned: false };
  assert.equal(matchCoins(b), 40); assert.equal(matchCoins({ ...b, winner: 1 }), 15); assert.equal(matchCoins({ ...b, ranked: true }), 60); assert.equal(matchCoins({ ...b, ranked: true, winner: 1 }), 20);
  assert.equal(matchCoins({ ...b, abandoned: true }), 0); assert.equal(matchCoins({ ...b, time: ECON.match.minSeconds - 1 }), 0, 'reiniciar sin jugar no da monedas');
  assert.ok(matchCoins({ ...b, diff: 'easy' }) < matchCoins(b) && matchCoins({ ...b, diff: 'hard' }) >= matchCoins(b));
  assert.equal(challengeCoins('daily', 40), 75); assert.equal(challengeCoins('daily', 60), 150); assert.equal(challengeCoins('weekly', 200), 300); assert.equal(challengeCoins('weekly', 400), 600);
  assert.ok(achievementCoins(40) >= 50 && achievementCoins(400) <= 500);
});
test('integración con la progresión: una partida paga monedas una sola vez; el abandono no paga; recargar no repite', () => {
  const { p, g, s } = fresh(); grantStarter(s, NOW);
  const m = ms({ time: 90 }); const r = applyMatch(p, g, m, NOW); const lines = planMatchRewards(m, r, g);
  assert.ok(lines.some(l => l.reason === 'match' && l.coins === 40)); assert.ok(lines.some(l => l.reason === 'ach'), 'el primer logro paga');
  const a = applyLines(s, lines, NOW); assert.ok(a.coins >= 40); assert.equal(s.coins, 500 + a.coins);
  const b = applyLines(s, lines, NOW); assert.equal(b.coins, 0, 'mismas líneas: nada');
  const dup = applyMatch(p, g, m, NOW); assert.deepEqual(planMatchRewards(m, dup, g), []);
  const ab = ms({ abandoned: true, winner: 1, time: 50 }); const ra = applyMatch(p, g, ab, NOW); assert.ok(!planMatchRewards(ab, ra, g).some(l => l.reason === 'match'));
  const short = ms({ time: 5 }); const rs = applyMatch(p, g, short, NOW); assert.ok(!planMatchRewards(short, rs, g).some(l => l.reason === 'match'));
});
test('subir de nivel, ascender de rango, hitos de maestría y logros pagan monedas (y gemas en los hitos grandes)', () => {
  const { p, g, s } = fresh(); let coins = 0, gems = 0, lv = 0, rk = false;
  for (let i = 0; i < 70; i++) { const m = ms({ ranked: true, time: 80 }); const r = applyMatch(p, g, m, NOW + i * 1000); const a = applyLines(s, planMatchRewards(m, r, g), NOW); coins += a.coins; gems += a.gems; lv += r.xp.levels.length; if (r.outcome.promoted) rk = true; }
  assert.ok(lv >= 5 && rk, `nivel ${levelInfo(g.xp).level}`); assert.ok(coins > 2000); assert.ok(gems > 0, 'hay gemas por hitos');
  assert.ok(s.tx.length <= ECON.historyMax && s.claimed.length <= ECON.claimedMax);
});
test('migración desde v0.6: regalo inicial + lo ya ganado, una sola vez; y las recompensas de progresión no se duplican después', () => {
  const p = newProfile(), g = newProgress(NOW); g.xp = 5000; g.ach.firstWin = NOW; g.ach.wins10 = NOW; p.bestPoints = 1200;
  const s = newShop(NOW); const before = retroactive(s, p, g, NOW);
  assert.ok(before > ECON.starter.coins); const c1 = s.coins; assert.equal(retroactive(s, p, g, NOW), 0); assert.equal(s.coins, c1);
  const lv = levelInfo(g.xp).level; assert.ok(s.claimed.includes(`level:${lv}`) && s.claimed.includes('ach:firstWin') && s.claimed.includes('rank:2'));
  // la misma partida que sube un nivel ya cobrado no paga otra vez
  assert.equal(grant(s, `level:${lv}`, 100, 0, 'level', NOW), false);
});
test('objetos de recompensa: se entregan al cumplir la condición y se conservan', () => {
  const { p, g, s } = fresh(); assert.deepEqual(syncRewardItems(s, p, g, CATALOG), []);
  g.mastery.warrior.xp = 1e6; const got = syncRewardItems(s, p, g, CATALOG); assert.ok(got.includes('wp_warrior_mastery') && got.includes('look_warrior_champion'));
  g.mastery.warrior.xp = 0; assert.deepEqual(syncRewardItems(s, p, g, CATALOG), []); assert.ok(s.owned.includes('look_warrior_champion'), 'no se pierde');
  assert.equal(equipItem(s, ITEM_BY_ID.look_warrior_champion, 'warrior').ok, true);
});
test('los títulos de prestigio competitivo no se pueden comprar', () => {
  for (const id of ['ti_champion', 'ti_legend', 'ti_guardian', 'ti_archmage']) assert.ok(!CATALOG.some(i => i.cos === id), id);
});
