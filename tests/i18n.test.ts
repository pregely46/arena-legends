import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DICTS, LANGS, detectLang, getLang, isLang, num, setLang, t, tk } from '../src/i18n';
import { CLASSES, SLOTS, FIGHTER_IDS, ARENA_IDS } from '../src/sim/config';
import { ACHIEVEMENTS } from '../src/meta/achievements';
import { CHALLENGE_DEFS } from '../src/meta/challenges';
import { COSMETICS } from '../src/meta/cosmetics';

const langs = LANGS.map(l => l.id);
const es = DICTS.es as Record<string, string>;
const keys = Object.keys(es);
const PH = /\{(\w+)\}/g;
const ph = (s: string): string => [...s.matchAll(PH)].map(m => m[1]).sort().join(',');
const digits = (s: string): string => (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map(x => x.replace(',', '.')).sort().join('|');

test('los seis idiomas existen y tienen nombre nativo', () => {
  assert.deepEqual(langs.slice().sort(), ['de', 'en', 'es', 'fr', 'it', 'pt']);
  assert.deepEqual(LANGS.map(l => l.native), ['Español', 'English', 'Português', 'Français', 'Italiano', 'Deutsch']);
  assert.ok(keys.length > 700, `claves: ${keys.length}`);
});
test('ningún idioma tiene claves faltantes, sobrantes ni textos vacíos', () => {
  for (const l of langs) {
    const d = DICTS[l] as Record<string, string>;
    assert.deepEqual(Object.keys(d).sort(), keys.slice().sort(), `claves distintas en ${l}`);
    for (const k of keys) assert.ok(typeof d[k] === 'string' && d[k].trim().length > 0, `${l}.${k} vacío`);
  }
});
test('los marcadores {nombre} coinciden en todos los idiomas', () => {
  for (const l of langs) for (const k of keys) assert.equal(ph((DICTS[l] as Record<string, string>)[k]), ph(es[k]), `${l}.${k}`);
});
test('las cifras de habilidades y clases son las mismas en todos los idiomas', () => {
  for (const l of langs) for (const k of keys.filter(x => x.startsWith('ab.') || x.startsWith('cls.'))) assert.equal(digits((DICTS[l] as Record<string, string>)[k]), digits(es[k]), `${l}.${k}`);
});
test('las cifras de las habilidades salen de config.ts (no se desfasan)', () => {
  for (const id of FIGHTER_IDS) for (const s of SLOTS) {
    const a = CLASSES[id].abilities[s]; if (!a || s === 'dodge' || a.damage === undefined || !/\d/.test(es[`ab.${id}.${s}.d`])) continue;
    assert.ok(es[`ab.${id}.${s}.d`].includes(String(a.damage)), `${id}.${s}: el daño ${a.damage} no figura en el texto`);
  }
});
test('no quedan textos en español sin traducir en los otros idiomas (salvo nombres propios)', () => {
  const ok = new Set(['chs.reward', 'sel.dummyHp', 'pause.forfeit', 'res.row.casts', 'set.hitPause', 'set.keysRestored', 'common.ok', 'menu.settings', 'set.cat.audio', 'ts.normal', 'ind.control', 'rk.rangeLast', 'rk.range', 'res.xpGain', 'acs.reward', 'tut.title', 'set.assigned', 'chs.progress', 'tut.page', 'pf.none', 'sel.row.rival', 'sel.row.arena', 'ind.range', 'res.rivalCol', 'hud.rival', 'common.no', 'rank.platinum', 'fx.poison', 'act.dodge', 'sel.title.training', 'rank.diamond', 'set.q.medium', 'mode.training', 'touch.auto', 'ind.mobility', 'ind.damage', 'ind.defense']);
  for (const l of langs.filter(x => x !== 'es')) {
    const same = keys.filter(k => es[k].length > 14 && (DICTS[l] as Record<string, string>)[k] === es[k] && !ok.has(k) && !/\.(n|role|tag)$/.test(k));
    assert.deepEqual(same, [], `${l} conserva texto en español: ${same.slice(0, 8).join(', ')}`);
  }
});
test('todas las claves usadas en el código existen', () => {
  const used = new Set<string>(); const dyn: RegExp[] = [];
  const walk = (dir: string): void => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.ts') && !p.includes('/i18n/')) { const src = readFileSync(p, 'utf8'); for (const m of src.matchAll(/\bt\('([a-zA-Z0-9_.]+)'/g)) used.add(m[1]); for (const m of src.matchAll(/\bt\(`([a-zA-Z0-9_.]+)\$\{/g)) dyn.push(new RegExp('^' + m[1].replace(/\./g, '\\.'))); } } };
  walk('src');
  const missing = [...used].filter(k => !(k in es));
  assert.deepEqual(missing, [], 'claves usadas pero no definidas');
  for (const r of dyn) assert.ok(keys.some(k => r.test(k)), `ninguna clave para ${r}`);
});
test('cada clase, habilidad, arena, logro, reto y cosmético tiene texto en cada idioma', () => {
  for (const l of langs) {
    setLang(l);
    for (const id of FIGHTER_IDS) { for (const s of SLOTS) if (CLASSES[id].abilities[s]) assert.notEqual(tk(s === 'dodge' ? 'ab.dodge.n' : `ab.${id}.${s}.n`), `ab.${id}.${s}.n`); assert.notEqual(tk(`cls.${id}.name`), `cls.${id}.name`); }
    for (const a of ARENA_IDS) assert.notEqual(tk(`arena.${a}.n`), `arena.${a}.n`);
    for (const a of ACHIEVEMENTS) assert.notEqual(tk(`ach.${a.id}.n`), `ach.${a.id}.n`);
    for (const c of CHALLENGE_DEFS) assert.notEqual(tk(`ch.${c.id}`), `ch.${c.id}`);
    for (const c of COSMETICS) if (c.kind !== 'avatar' || !c.id.startsWith('av_') || c.art.glyph?.startsWith('port_') === false) assert.notEqual(tk(`cos.${c.id}`), `cos.${c.id}`, c.id);
  }
  setLang('es');
});
test('el muñeco de entrenamiento (cls.dummy.*) tiene nombre, lema y rol en los seis idiomas (nunca se ve la clave cruda)', () => {
  for (const l of langs) {
    setLang(l);
    for (const id of Object.keys(CLASSES)) for (const k of ['name', 'tag', 'role']) {
      const v = tk(`cls.${id}.${k}`);
      assert.notEqual(v, `cls.${id}.${k}`, `${l}: falta cls.${id}.${k}`);
      assert.ok(v.length > 0 && !/^cls\./i.test(v));
    }
  }
  setLang('es');
});

test('detección automática: idioma del navegador, regiones y respaldo en inglés', () => {
  assert.equal(detectLang(['pt-BR']), 'pt'); assert.equal(detectLang(['fr-CA', 'en']), 'fr'); assert.equal(detectLang(['de']), 'de');
  assert.equal(detectLang(['it-IT']), 'it'); assert.equal(detectLang(['es-AR']), 'es'); assert.equal(detectLang(['ja', 'es']), 'es');
  assert.equal(detectLang(['ja', 'ko']), 'en'); assert.equal(detectLang([]), 'en'); assert.equal(detectLang(undefined), 'en');
  assert.ok(isLang('de') && !isLang('xx'));
});
test('cambio de idioma al instante, parámetros y respaldo ante una clave inexistente', () => {
  setLang('en'); assert.equal(getLang(), 'en'); assert.equal(t('menu.play'), 'PLAY');
  setLang('de'); assert.equal(t('menu.play'), 'SPIELEN'); assert.equal(t('lvl.short', { n: 7 }), 'Level 7'.replace('Level', t('lvl.short', { n: 7 }).split(' ')[0]));
  assert.equal(tk('no.existe.nunca'), 'no.existe.nunca');
  setLang('fr'); assert.equal(num(1234.5, 1).replace(/\s/g, ' ').includes('234'), true);
  setLang('es');
});
test('las etiquetas de botones y pestañas son cortas (sin desbordes en teléfonos)', () => {
  const short = keys.filter(x => /^(menu\.(play|ranked|training|characters|profile|challenges|achievements|ranking|settings)$|set\.cat\.|tut\.(next|prev|skip|done)|res\.(rematch|again|change|menu)|sel\.(fight|train)$|rk\.tab\.|pf\.tab\.|acs\.f\.|pause\.(resume|restart|quitMenu)|common\.(back|ok|cancel|confirm))/.test(x));
  assert.ok(short.length > 40);
  for (const l of langs) for (const k of short) { const s = (DICTS[l] as Record<string, string>)[k]; assert.ok(s.length <= 22, `${l}.${k} (${s.length}): ${s}`); }
});
