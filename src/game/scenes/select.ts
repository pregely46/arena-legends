import Phaser from 'phaser';
import { ARENA_IDS, ArenaId, CLASSES, ClassId, Difficulty, FIGHTER_IDS } from '../../sim/config';
import { ensurePacks } from '../spritePacks';
import { ensureArt, hasArt } from '../artpacks';
import { heroArtImage, heroArtKey } from '../heroes';
import { startWithPacks } from '../loader';
import { audio } from '../audio';
import { CharacterSkin, createSkin } from '../skin';
import { Nav, Row, btnRow } from '../nav';
import { profile, saveSettings, settings } from '../settings';
import { button, menuBackdrop, panel, text, title, CLASS_COL, fit } from '../ui';
import { idleState } from './menu';
import { applyViewport } from '../layout';
import { classPanel, ClassPanel } from '../classPanel';
import { previewDelta, rankInfo, recommendedDiff } from '../../meta/ranks';
import { t } from '../../i18n';
import { arenaName, arenaTag, className, diffName, rankLabel } from '../../i18n/game';

export type PlayMode = 'casual' | 'ranked' | 'training';
type Playable = Exclude<ClassId, 'dummy'>;
const PLAYABLE: Playable[] = [...FIGHTER_IDS];
const DIFFS: Difficulty[] = ['easy', 'normal', 'hard'];
const SIDE_X = [250, 1030];

export class SelectScene extends Phaser.Scene {
  private mode: PlayMode = 'casual';
  private pick: [Playable, Playable] = ['warrior', 'mage'];
  private diff: Difficulty = 'normal';
  private arena: ArenaId = 'coliseum';
  private tok = [0, 0];
  private views: (CharacterSkin | null)[] = [null, null];
  private arts: (Phaser.GameObjects.Image | null)[] = [null, null];
  private panels: (ClassPanel | null)[] = [null, null];
  private diffDesc!: Phaser.GameObjects.Text;
  private note!: Phaser.GameObjects.Text;
  private valueTexts: Phaser.GameObjects.Text[] = [];
  private arenaIdx = 0;
  constructor() { super('select'); }

  init(d: { mode?: PlayMode }): void { this.mode = d?.mode ?? 'casual'; this.views = [null, null]; this.arts = [null, null]; this.panels = [null, null]; this.valueTexts = []; this.tok = [0, 0]; }

  create(): void {
    audio.music('menu');
    applyViewport(this);
    this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.7, 'hall', 'bg_versus');
    const training = this.mode === 'training', ranked = this.mode === 'ranked';
    this.pick = [settings.playerClass as Playable, settings.rivalClass as Playable];
    this.diff = ranked ? recommendedDiff(profile.points) : settings.difficulty;
    this.arena = settings.arena;
    title(this, 640, 44, t(ranked ? 'sel.title.ranked' : training ? 'sel.title.training' : 'sel.title.casual'), 42);
    for (let side = 0; side < 2; side++) {
      panel(this, SIDE_X[side], 372, 440, 570, 0.78);
      text(this, SIDE_X[side], 116, t(side === 0 ? 'sel.you' : training ? 'sel.target' : 'sel.rivalAi'), 20, side === 0 ? '#8ec8ff' : '#ff9a8a', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5);
      this.fillSide(side);
    }

    // ---- filas de la columna central
    const rows: Row[] = [];
    const sel = (y: number, label: string, getText: () => string, left: () => void, right: () => void, size = 24): Row => {
      const g = this.add.graphics();
      text(this, 640, y - 22, label, 14, '#d9b45a', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
      const v = fit(text(this, 640, y + 6, getText(), size, '#fff6df', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5), 270);
      this.valueTexts.push(v);
      const box = this.add.zone(640, y, 330, 70).setInteractive({ useHandCursor: true });
      const arrowL = text(this, 500, y + 6, '◀', 26, '#ffe9a0', { fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      const arrowR = text(this, 780, y + 6, '▶', 26, '#ffe9a0', { fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      arrowL.on('pointerdown', () => left()); arrowR.on('pointerdown', () => right());
      const draw = (f: boolean): void => {
        g.clear();
        g.fillStyle(f ? 0x5a3a14 : 0x2a1c12, 0.92); g.fillRoundedRect(475, y - 34, 330, 70, 12);
        g.lineStyle(f ? 4 : 2, f ? 0xffffff : 0xd9b45a, 1); g.strokeRoundedRect(475, y - 34, 330, 70, 12);
        arrowL.setColor(f ? '#ffffff' : '#ffe9a0'); arrowR.setColor(f ? '#ffffff' : '#ffe9a0');
      };
      draw(false);
      return { focus: draw, left, right, enter: right, hover: box };
    };
    let y = 134;
    const SP = 72;
    rows.push(sel(y, t('sel.row.you'), () => className(this.pick[0]).toUpperCase(), () => this.step(0, -1), () => this.step(0, 1)));
    if (!training) {
      y += SP; rows.push(sel(y, t('sel.row.rival'), () => className(this.pick[1]).toUpperCase(), () => this.step(1, -1), () => this.step(1, 1)));
      y += SP;
      if (ranked) rows.push(sel(y, t('sel.row.diffAuto'), () => diffName(this.diff).toUpperCase(), () => audio.play('hover'), () => audio.play('hover')));
      else rows.push(sel(y, t('sel.row.diff'), () => diffName(this.diff).toUpperCase(), () => this.stepDiff(-1), () => this.stepDiff(1)));
    }
    y += SP; rows.push(sel(y, t('sel.row.arena'), () => arenaName(this.arena).toUpperCase(), () => this.stepArena(-1), () => this.stepArena(1), 19));
    this.arenaIdx = this.valueTexts.length - 1;
    this.diffDesc = text(this, 640, y + 42, '', 13, '#f4ead6', { align: 'center', wordWrap: { width: 310 } }).setOrigin(0.5, 0);
    this.note = text(this, 640, y + 108, '', 13, '#ffe9a0', { align: 'center', wordWrap: { width: 310 }, fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 0);
    const start = (): void => {
      settings.playerClass = this.pick[0]; settings.rivalClass = this.pick[1]; if (!ranked) settings.difficulty = this.diff;
      settings.arena = this.arena; saveSettings();
      audio.unlock();
      startWithPacks(this, 'fight', { player: this.pick[0], rival: training ? 'dummy' : this.pick[1], difficulty: this.diff, mode: training ? 'training' : 'duel', ranked, arena: this.arena }, [this.pick[0], this.pick[1]]);
    };
    const fightBtn = button(this, 640, 598, t(training ? 'sel.train' : 'sel.fight'), start, { w: 300, h: 54, size: 26, primary: true });
    const backBtn = button(this, 640, 656, t('common.back'), () => this.scene.start('menu'), { w: 220, h: 40, size: 18 });
    rows.push(btnRow(fightBtn), btnRow(backBtn));
    // ENTER en cualquier fila de selección empieza el combate (inicio rápido); en las filas de botones, hace lo suyo
    const nav = new Nav(this, rows, { back: () => this.scene.start('menu'), start: rows.length - 2 });
    for (let i = 0; i < rows.length - 2; i++) rows[i].enter = start;
    void nav;
    this.refreshCenter();
    fit(text(this, 640, 704, t('sel.hint'), 14, '#d8c9a2', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1), 1100);
  }

  private step(side: number, dir: number): void {
    const i = PLAYABLE.indexOf(this.pick[side]);
    this.pick[side] = PLAYABLE[(i + dir + PLAYABLE.length) % PLAYABLE.length];
    audio.play('click'); this.valueTexts[side]?.setText(className(this.pick[side]).toUpperCase());
    this.fillSide(side);
  }
  private stepDiff(dir: number): void {
    const i = DIFFS.indexOf(this.diff);
    this.diff = DIFFS[(i + dir + DIFFS.length) % DIFFS.length];
    audio.play('click'); this.valueTexts[2]?.setText(diffName(this.diff).toUpperCase());
    this.refreshCenter();
  }
  private stepArena(dir: number): void {
    const i = ARENA_IDS.indexOf(this.arena);
    this.arena = ARENA_IDS[(i + dir + ARENA_IDS.length) % ARENA_IDS.length];
    audio.play('click'); this.valueTexts[this.arenaIdx]?.setText(arenaName(this.arena).toUpperCase());
    this.refreshCenter();
  }
  private refreshCenter(): void {
    const arenaLine = t('sel.arenaLine', { tag: arenaTag(this.arena) });
    if (this.mode === 'training') { this.diffDesc.setText(`${t('sel.trainDesc')}\n${arenaLine}`); this.note.setText(t('sel.trainNote')); return; }
    this.diffDesc.setText(`${t(`diff.${this.diff}.d` as 'diff.easy.d')} ${t('sel.sameStats')}\n${arenaLine}`);
    if (this.mode === 'ranked') {
      const [w, l] = previewDelta(profile.points, this.diff);
      const ri = rankInfo(profile.points), sg = (n: number): string => (n >= 0 ? '+' : '') + n;
      this.note.setText(`${t('sel.rankedNote', { rank: rankLabel(ri.rank.id, ri.division), pts: profile.points, w: sg(w), l: sg(l), d: diffName(this.diff) })}\n${t('sel.rankedAbandon')}`);
    } else this.note.setText(t('sel.casualNote'));
  }

  private fillSide(side: number): void {
    this.panels[side]?.destroy(); this.panels[side] = null;
    this.views[side]?.destroy(); this.views[side] = null; this.arts[side]?.destroy(); this.arts[side] = null;
    const training = this.mode === 'training';
    const id: ClassId = side === 1 && training ? 'dummy' : this.pick[side];
    const cx = SIDE_X[side];
    // el sprite animado se crea cuando el paquete está cargado (los no residentes se cargan a demanda)
    const my = ++this.tok[side];
    const live = (): void => {
      void ensurePacks(this, [this.pick[0], this.pick[1]]).catch(() => false).then(() => {
        if (!this.sys.isActive() || my !== this.tok[side]) return;
        const v = createSkin(this, id, side, side === 0 ? undefined : null); v.setPreviewScale(0.95);
        this.views[side] = v;
      });
    };
    // v0.10 (arte externo): ilustración del luchador (el jugador, con su apariencia equipada; el rival, clásico); respaldo: sprite vivo
    const artKey = id === 'dummy' ? null : side === 0 ? heroArtKey(id) : (hasArt(`hero:hero_${id}`) ? `hero:hero_${id}` : null);
    if (artKey) {
      void ensureArt(this, artKey).then(ok => {
        if (!this.sys.isActive() || my !== this.tok[side]) return;
        const im = ok ? heroArtImage(this, artKey, cx, 272, 146, side === 1) : null;
        if (im) this.arts[side] = im; else live();
      });
    } else live();
    const cc = CLASS_COL[id] ?? CLASS_COL.dummy;
    const pn = classPanel(this, cx, 298, id, { showKeys: side === 0 });
    pn.objs.push(this.add.image(cx, 250, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(cc.main).setAlpha(0.5).setScale(2.4).setDepth(-1));
    pn.objs.push(this.add.image(cx - 168, 196, `port_${id}`).setScale(0.66));
    this.panels[side] = pn;
  }

  override update(_t: number, dtMs: number): void {
    const dt = Math.min(0.05, dtMs / 1000);
    for (let side = 0; side < 2; side++) this.views[side]?.update(idleState(SIDE_X[side], 262, side === 0 ? 0.12 : Math.PI - 0.12), dt, false);
  }
}
void CLASSES;
