/**
 * Experimentos de balance: aplica variantes de números en memoria (sin tocar config.ts) y mide duración/victorias.
 *   npx tsx tests/balance_experiment.ts [partidas] [filtro]
 */
import { CLASSES, ClassId, Difficulty, SlotId } from '../src/sim/config';
import { diag } from './balance_diag';
import { matchup } from './balance';

type Patch = { name: string; hp?: Partial<Record<ClassId, number>>; dmg?: Partial<Record<ClassId, Partial<Record<SlotId, number>>>>; cd?: Partial<Record<ClassId, Partial<Record<SlotId, number>>>> };
const orig = JSON.stringify(CLASSES);
function apply(p: Patch): void {
  const base = JSON.parse(orig);
  for (const c of ['warrior', 'mage'] as ClassId[]) {
    const def = CLASSES[c], b = base[c];
    def.hp = p.hp?.[c] ?? b.hp;
    for (const s of Object.keys(def.abilities) as SlotId[]) {
      const a = def.abilities[s]!, ba = b.abilities[s];
      if (ba.damage !== undefined) a.damage = Math.round((p.dmg?.[c]?.[s] !== undefined ? p.dmg[c]![s]! : ba.damage));
      if (ba.damageMin !== undefined && a.damage !== undefined) a.damageMin = Math.round(ba.damageMin * (a.damage / ba.damage));
      a.cooldown = p.cd?.[c]?.[s] ?? ba.cooldown;
    }
  }
}
export const PATCHES: Patch[] = [
  { name: 'base' },
  { name: 'C: G hp1600 básico28 poderoso100', hp: { warrior: 1600 }, dmg: { warrior: { basic: 28, a1: 100 } } },
  { name: 'D: G hp1500 básico30, M hp1000', hp: { warrior: 1500, mage: 1000 }, dmg: { warrior: { basic: 30 } } },
  { name: 'E: G hp1700 básico26 poderoso95 furia180, M hp1000', hp: { warrior: 1700, mage: 1000 }, dmg: { warrior: { basic: 26, a1: 95, ult: 180 } } },
];
if (process.argv[1]?.endsWith('balance_experiment.ts')) {
  const n = Number(process.argv[2] ?? 40), filter = process.argv[3];
  const diffs: Difficulty[] = ['normal', 'hard'];
  for (const p of PATCHES) {
    if (filter && !p.name.includes(filter)) continue;
    apply(p);
    console.log(`\n=== ${p.name}`);
    for (const [a, b] of [['warrior', 'warrior'], ['mage', 'mage'], ['warrior', 'mage']] as [ClassId, ClassId][]) for (const d of diffs) {
      const r = diag(a, d, b, d, n), m = matchup(a, d, b, d, n);
      console.log(`  ${(a.slice(0, 3) + '-' + b.slice(0, 3)).padEnd(8)} ${d.padEnd(6)} dur=${(r.time / n).toFixed(1).padStart(5)}s mel=${(r.melee / n * 100).toFixed(0).padStart(3)}% idle=${(r.idle / Math.max(1, r.windows) * 100).toFixed(0).padStart(3)}% timeouts=${Math.round(r.timeouts / n * 100)}%  gana A=${Math.round(m.winsA / n * 100)}%`);
    }
  }
}
