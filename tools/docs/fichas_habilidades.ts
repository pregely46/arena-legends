/** Genera docs/FICHAS_HABILIDADES_V0101.md desde la configuración REAL de la simulación (`src/sim/config.ts`): una ficha por habilidad con
 *  tiempos, alcance, efectos y la etiqueta `fx` que usa la presentación. Sólo lectura: no modifica nada de la simulación.
 *  Uso: npx tsx tools/docs/fichas_habilidades.ts > docs/FICHAS_HABILIDADES_V0101.md */
import { CLASSES, FIGHTER_IDS, SLOTS } from '../../src/sim/config';
const f = (v: unknown): string => v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
const rows: string[] = [];
rows.push('# Fichas de habilidades (generadas desde `src/sim/config.ts`)\n');
rows.push('Fuente de verdad: la simulación. La presentación (`fight.ts`, `vfx.ts`, `hud.ts`, `atlasSkin.ts`) sólo reacciona a sus eventos (`cast`, `swing`, `hit`, `dash`, `stun`, …) y a la etiqueta `fx`. Tiempos en segundos; distancias en unidades de la arena (1280×720).\n');
rows.push('Los atajos de teclado y táctiles se definen en `src/game/settings.ts`/`touchLayout.ts`, no en la simulación; esta tabla usa los slots de la simulación.\n');
for (const id of FIGHTER_IDS) {
  const c = CLASSES[id as keyof typeof CLASSES]; if (!c) continue;
  rows.push(`## ${id}\n`);
  rows.push(`Vida ${c.hp} · velocidad ${c.speed}\n`);
  rows.push('| Slot | id | tipo | recarga | preparación | movimiento al preparar | alcance/radio | velocidad | daño | efectos | fx |');
  rows.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const s of SLOTS) {
    const a = (c.abilities as Record<string, Record<string, unknown>>)[s]; if (!a) continue;
    const eff = ['stun', 'root', 'slow', 'reduction', 'absorb', 'duration', 'distance', 'combo', 'poison', 'pierce', 'recover', 'life', 'bonusVuln'].filter(k => a[k] !== undefined).map(k => `${k}=${f(a[k])}`).join(' ');
    const rng = [a.range !== undefined ? `r${a.range}` : '', a.radius !== undefined ? `⌀${a.radius}` : '', a.arcDeg !== undefined ? `${a.arcDeg}°` : ''].filter(Boolean).join(' ');
    rows.push(`| ${s} | ${f(a.id)} | ${f(a.kind)} | ${f(a.cooldown)} | ${f(a.windup)} | ${f(a.castMove)} | ${rng} | ${f(a.speed)} | ${f(a.damage ?? a.damageMin)} | ${eff} | ${f(a.fx)} |`);
  }
  rows.push('');
}
console.log(rows.join('\n'));
