import Phaser from 'phaser';
import { CLASSES, ClassId, SLOTS, SlotId } from '../sim/config';
import { ALL_INDICATORS, USE_DIFFICULTY } from '../meta/classInfo';
import { masteryInfo } from '../meta/xp';
import { t, tk } from '../i18n';
import { abilityDesc, abilityName, className, classTag } from '../i18n/game';
import { keyLabel, profile, progress, settings } from './settings';
import { CLASS_COL, fit, text } from './ui';
import { bar } from './widgets';
import { audio } from './audio';

export interface ClassPanel { objs: Phaser.GameObjects.GameObject[]; pick(slot: SlotId): void; destroy(): void }
const INDS = ['damage', 'defense', 'mobility', 'control', 'range'] as const;

/**
 * Ficha de un luchador: especialidad, indicadores comparativos (calculados de los datos reales de combate),
 * dificultad de uso, maestría y rendimiento propio, fortalezas/debilidad y habilidades que se pueden tocar para leerlas.
 * `top` es la coordenada Y del nombre; ocupa unos 360 px de alto y 400 px de ancho centrados en `cx`.
 */
export function classPanel(scene: Phaser.Scene, cx: number, top: number, id: ClassId, o: { showKeys?: boolean; compact?: boolean } = {}): ClassPanel {
  const objs: Phaser.GameObjects.GameObject[] = [];
  const add = <T extends Phaser.GameObjects.GameObject>(g: T): T => { objs.push(g); return g; };
  const d = CLASSES[id], cc = CLASS_COL[id] ?? CLASS_COL.dummy;
  const L = cx - 195, R = cx + 195;
  add(fit(text(scene, cx, top, `${className(id).toUpperCase()} · ${tk(`cls.${id}.role`).toUpperCase()}`, 19, cc.css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5), 410));
  if (id === 'dummy') {
    add(text(scene, cx, top + 24, t('sel.dummyHp'), 14, '#c8b890').setOrigin(0.5));
    return { objs, pick: () => undefined, destroy: () => objs.forEach(g => g.destroy()) };
  }
  add(fit(text(scene, cx, top + 24, t('sel.hp', { hp: d.hp, sp: d.speed }), 14, '#c8b890').setOrigin(0.5), 400));
  // indicadores comparativos 0-5
  const ind = ALL_INDICATORS[id];
  INDS.forEach((k, i) => {
    const yy = top + 52 + i * 17;
    add(text(scene, L, yy, t(`ind.${k}`), 12, '#e9d6a6', { fontStyle: 'bold' }).setOrigin(0, 0.5));
    const g = add(scene.add.graphics());
    for (let p = 0; p < 5; p++) { g.fillStyle(p < ind[k] ? cc.main : 0x3a2a1e, 1); g.fillRoundedRect(cx - 40 + p * 44, yy - 5, 40, 10, 3); }
    add(text(scene, R, yy, `${ind[k]}/5`, 12, '#c8b890').setOrigin(1, 0.5));
  });
  // dificultad de uso
  const uy = top + 52 + 5 * 17 + 6, use = USE_DIFFICULTY[id] ?? 2;
  add(fit(text(scene, L, uy, t('use.label'), 12, '#e9d6a6', { fontStyle: 'bold' }).setOrigin(0, 0.5), 150));
  const ug = add(scene.add.graphics());
  for (let p = 0; p < 3; p++) { ug.fillStyle(p < use ? 0xe8b040 : 0x3a2a1e, 1); ug.fillCircle(cx - 22 + p * 22, uy, 7); }
  add(fit(text(scene, R, uy, t(`use.${use}` as 'use.1'), 12, '#fff6df', { fontStyle: 'bold' }).setOrigin(1, 0.5), 140));
  // maestría y rendimiento personal
  const m = masteryInfo(progress.mastery[id]?.xp ?? 0), rec = profile.byClass[id];
  const my = uy + 22;
  add(text(scene, L, my, t('cp.mastery', { n: m.level }), 12, '#c8e0ff', { fontStyle: 'bold' }).setOrigin(0, 0.5));
  const mb = bar(scene, cx - 40, my - 4, 160, 8, 0x4aa8ff, m.frac);
  add(mb.g);
  add(fit(text(scene, L, my + 17, rec && rec.played > 0 ? t('cp.record', { p: rec.played, w: Math.round(100 * rec.wins / rec.played) }) : t('cp.noGames'), 12, '#c8b890').setOrigin(0, 0.5), 390));
  // fortaleza y debilidad
  const sy = my + 40;
  add(fit(text(scene, L, sy, '+ ' + tk(`cls.${id}.s1`), 12, '#a8e8a0').setOrigin(0, 0.5), 395));
  add(fit(text(scene, L, sy + 18, '− ' + tk(`cls.${id}.w1`), 12, '#f0a090').setOrigin(0, 0.5), 395));
  // habilidades: se tocan para leerlas
  const ay = sy + 62, slots = SLOTS.filter(s => s !== 'dodge');
  const box = add(scene.add.graphics());
  const nameT = add(fit(text(scene, L, ay + 36, t('cp.tapAb'), 13, '#ffe9a0', { fontStyle: 'bold' }), 395));
  const descT = add(text(scene, L, ay + 54, '', 12, '#f4ead6', { wordWrap: { width: 392 }, lineSpacing: 2 }));
  let sel: SlotId | null = null;
  const drawBox = (): void => {
    box.clear();
    slots.forEach((s, i) => {
      const ix = cx - 175 + i * 70;
      box.lineStyle(sel === s ? 3 : 1, sel === s ? 0xffffff : 0x6a5028, 1); box.strokeRoundedRect(ix - 25, ay - 25, 50, 50, 8);
    });
  };
  const pick = (s: SlotId): void => {
    sel = s;
    const ab = d.abilities[s]; if (!ab) return;
    nameT.setText(`${abilityName(id as Exclude<ClassId, 'dummy'>, s)}  ·  ${ab.cooldown > 0 ? t('cp.cooldown', { s: String(ab.cooldown).replace('.', ',') }) : t('cp.cooldownNone')}`).setColor('#ffe9a0'); fit(nameT, 395);
    descT.setText(abilityDesc(id as Exclude<ClassId, 'dummy'>, s));
    drawBox(); audio.play('hover');
  };
  slots.forEach((s, i) => {
    const ab = d.abilities[s]!, ix = cx - 175 + i * 70;
    const ic = add(scene.add.image(ix, ay, `icon_${ab.id}`).setDisplaySize(44, 44).setInteractive({ useHandCursor: true }));
    ic.on('pointerdown', () => pick(s));
    if (o.showKeys) {
      const kk = s === 'basic' ? keyLabel(settings.keys.basic) : keyLabel(settings.keys[s as 'a1']);
      add(text(scene, ix - 22, ay + 22, kk ?? '', 11, '#fff', { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0, 1));
    }
  });
  drawBox();
  return { objs, pick, destroy: () => objs.forEach(g => g.destroy()) };
}
void classTag;
