import Phaser from 'phaser';
import { ARENAS, ARENA_IDS, ArenaId, CLASSES, ClassId, Difficulty, FIGHTER_IDS, SLOTS } from '../../sim/config';
import { ensurePacks } from '../spritePacks';
import { startWithPacks } from '../loader';
import { audio } from '../audio';
import { CharacterSkin, createSkin } from '../skin';
import { Nav, Row, btnRow } from '../nav';
import { nextRank, previewDelta, rankOf } from '../profile';
import { ACTION_LABEL, keyLabel, profile, saveSettings, settings } from '../settings';
import { button, menuBackdrop, panel, text, title, CLASS_COL } from '../ui';
import { idleState } from './menu';
import { applyViewport } from '../layout';

export type PlayMode = 'casual' | 'ranked' | 'training';
type Playable = Exclude<ClassId, 'dummy'>;
const PLAYABLE: Playable[] = [...FIGHTER_IDS];
const DIFFS: { id: Difficulty; label: string; desc: string }[] = [
  { id: 'easy', label: 'FÁCIL', desc: 'Reacciona lento, apunta mal y duda al usar habilidades.' },
  { id: 'normal', label: 'NORMAL', desc: 'Esquiva, cubre sus golpes y combina habilidades.' },
  { id: 'hard', label: 'DIFÍCIL', desc: 'Reacciona rápido, usa las columnas y castiga errores.' },
];
const SIDE_X = [250, 1030];

export class SelectScene extends Phaser.Scene {
  private mode: PlayMode = 'casual';
  private pick: [Playable, Playable] = ['warrior', 'mage'];
  private diff: Difficulty = 'normal';
  private arena: ArenaId = 'coliseum';
  private tok = [0, 0];
  private views: (CharacterSkin | null)[] = [null, null];
  private info: Phaser.GameObjects.GameObject[][] = [[], []];
  private diffDesc!: Phaser.GameObjects.Text;
  private note!: Phaser.GameObjects.Text;
  private valueTexts: Phaser.GameObjects.Text[] = [];
  private arenaIdx = 0;
  constructor() { super('select'); }

  init(d: { mode?: PlayMode }): void { this.mode = d?.mode ?? 'casual'; this.views = [null, null]; this.info = [[], []]; this.valueTexts = []; this.tok = [0, 0]; }

  create(): void {
    audio.music('menu');
    applyViewport(this);
    this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.7);
    const training = this.mode === 'training';
    this.pick = [settings.playerClass as Playable, settings.rivalClass as Playable];
    this.diff = settings.difficulty;
    this.arena = settings.arena;
    title(this, 640, 44, this.mode === 'ranked' ? 'CLASIFICATORIA CONTRA IA' : this.mode === 'training' ? 'ENTRENAMIENTO' : 'ELEGÍ TU LUCHADOR', 42);
    for (let side = 0; side < 2; side++) {
      panel(this, SIDE_X[side], 372, 440, 570, 0.78);
      text(this, SIDE_X[side], 116, side === 0 ? 'TU PERSONAJE' : training ? 'OBJETIVO' : 'RIVAL (IA)', 20, '#ffe9a0', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5);
      this.fillSide(side);
    }

    // ---- filas de la columna central
    const rows: Row[] = [];
    const sel = (y: number, label: string, getText: () => string, left: () => void, right: () => void): Row => {
      const g = this.add.graphics();
      text(this, 640, y - 22, label, 14, '#d9b45a', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
      const v = text(this, 640, y + 6, getText(), label === 'ARENA' ? 19 : 24, '#fff6df', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5);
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
    rows.push(sel(y, 'TU LUCHADOR', () => CLASSES[this.pick[0]].name.toUpperCase(), () => this.step(0, -1), () => this.step(0, 1)));
    if (!training) {
      y += SP; rows.push(sel(y, 'RIVAL', () => CLASSES[this.pick[1]].name.toUpperCase(), () => this.step(1, -1), () => this.step(1, 1)));
      y += SP; rows.push(sel(y, 'DIFICULTAD DE LA IA', () => DIFFS.find(d => d.id === this.diff)!.label, () => this.stepDiff(-1), () => this.stepDiff(1)));
    }
    y += SP; rows.push(sel(y, 'ARENA', () => ARENAS[this.arena].name.toUpperCase(), () => this.stepArena(-1), () => this.stepArena(1)));
    this.arenaIdx = rows.length - 1;
    this.diffDesc = text(this, 640, y + 42, '', 13, '#f4ead6', { align: 'center', wordWrap: { width: 310 } }).setOrigin(0.5, 0);
    this.note = text(this, 640, y + 104, '', 13, '#ffe9a0', { align: 'center', wordWrap: { width: 310 }, fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 0);
    const start = (): void => {
      settings.playerClass = this.pick[0]; settings.rivalClass = this.pick[1]; settings.difficulty = this.diff; saveSettings();
      audio.unlock();
      settings.arena = this.arena; saveSettings();
      startWithPacks(this, 'fight', { player: this.pick[0], rival: training ? 'dummy' : this.pick[1], difficulty: this.diff, mode: training ? 'training' : 'duel', ranked: this.mode === 'ranked', arena: this.arena }, [this.pick[0], this.pick[1]]);
    };
    const fightBtn = button(this, 640, 598, this.mode === 'training' ? 'ENTRENAR' : 'COMBATIR', start, { w: 300, h: 54, size: 26, primary: true });
    const backBtn = button(this, 640, 656, 'VOLVER', () => this.scene.start('menu'), { w: 220, h: 40, size: 18 });
    rows.push(btnRow(fightBtn), btnRow(backBtn));
    // ENTER en cualquier fila de selección empieza el combate (inicio rápido); en las filas de botones, hace lo suyo
    const nav = new Nav(this, rows, { back: () => this.scene.start('menu'), start: rows.length - 2 });
    for (let i = 0; i < rows.length - 2; i++) rows[i].enter = start;
    void nav;
    this.refreshCenter();
    text(this, 640, 704, '↑ ↓ cambiar de fila     ← → cambiar valor     ENTER combatir     ESC volver', 14, '#d8c9a2', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1);
  }

  private step(side: number, dir: number): void {
    const i = PLAYABLE.indexOf(this.pick[side]);
    this.pick[side] = PLAYABLE[(i + dir + PLAYABLE.length) % PLAYABLE.length];
    audio.play('click'); this.valueTexts[side]?.setText(CLASSES[this.pick[side]].name.toUpperCase());
    this.fillSide(side);
  }
  private stepDiff(dir: number): void {
    const i = DIFFS.findIndex(d => d.id === this.diff);
    this.diff = DIFFS[(i + dir + DIFFS.length) % DIFFS.length].id;
    audio.play('click'); this.valueTexts[2]?.setText(DIFFS.find(d => d.id === this.diff)!.label);
    this.refreshCenter();
  }
  private stepArena(dir: number): void {
    const i = ARENA_IDS.indexOf(this.arena);
    this.arena = ARENA_IDS[(i + dir + ARENA_IDS.length) % ARENA_IDS.length];
    audio.play('click'); this.valueTexts[this.arenaIdx]?.setText(ARENAS[this.arena].name.toUpperCase());
    this.refreshCenter();
  }
  private refreshCenter(): void {
    const A = ARENAS[this.arena];
    const arenaLine = `Arena: ${A.tagline}.`;
    if (this.mode === 'training') { this.diffDesc.setText(`Un muñeco inmóvil con mucha vida.\nProbá movimiento, orientación, objetivo, alcances y reutilizaciones.\n${arenaLine}`); this.note.setText('El entrenamiento no cuenta para el ranking ni las estadísticas.'); return; }
    this.diffDesc.setText(DIFFS.find(d => d.id === this.diff)!.desc + ' Misma vida, daño y reutilizaciones en todas.\n' + arenaLine);
    if (this.mode === 'ranked') {
      const [w, l] = previewDelta(profile.rating, this.diff);
      const r = rankOf(profile.rating), nx = nextRank(profile.rating);
      this.note.setText(`${r.name} · ${profile.rating} pts\nVictoria ${w >= 0 ? '+' : ''}${w} · Derrota ${l >= 0 ? '+' : ''}${l}${nx ? `\nFaltan ${nx.min - profile.rating} pts para ${nx.name}` : ''}\nAbandonar o cerrar la página cuenta como derrota.`);
    } else this.note.setText('Partida amistosa: cuenta en tus estadísticas, no en el ranking.');
  }

  private fillSide(side: number): void {
    for (const o of this.info[side]) o.destroy();
    this.info[side] = [];
    this.views[side]?.destroy(); this.views[side] = null;
    const training = this.mode === 'training';
    const id: ClassId = side === 1 && training ? 'dummy' : this.pick[side];
    const cx = SIDE_X[side];
    // el sprite animado se crea cuando el paquete está cargado (los no residentes se cargan a demanda)
    const my = ++this.tok[side];
    void ensurePacks(this, [this.pick[0], this.pick[1]]).catch(() => false).then(() => {
      if (!this.sys.isActive() || my !== this.tok[side]) return;
      const v = createSkin(this, id, side); v.setPreviewScale(0.95);
      this.views[side] = v;
    });
    const d = CLASSES[id];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.info[side].push(o); return o; };
    const cc = CLASS_COL[id] ?? CLASS_COL.dummy;
    add(this.add.image(cx, 250, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(cc.main).setAlpha(0.5).setScale(2.4).setDepth(-1));
    add(this.add.image(cx - 168, 196, `port_${id}`).setScale(0.66));
    add(text(this, cx, 298, d.name.toUpperCase() + (id === 'dummy' ? '' : ' · ' + (d.role ?? d.tagline).toUpperCase()), 19, cc.css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5));
    add(text(this, cx, 322, id === 'dummy' ? 'Vida: 3000 (se recupera)' : `Vida ${d.hp} · velocidad ${d.speed}`, 14, '#c8b890').setOrigin(0.5));
    add(text(this, cx, 340, d.style, 13, '#f4ead6', { align: 'center', wordWrap: { width: 400 } }).setOrigin(0.5, 0));
    if (id === 'dummy') return;
    const rate = (label: string, val: number, yy: number): void => {
      add(text(this, cx - 190, yy, label, 13, '#e9d6a6', { fontStyle: 'bold' }).setOrigin(0, 0.5));
      const g = add(this.add.graphics());
      for (let i = 0; i < 5; i++) { g.fillStyle(i < val ? cc.main : 0x3a2a1e, 1); g.fillRoundedRect(cx - 70 + i * 44, yy - 6, 40, 12, 4); }
      add(text(this, cx + 190, yy, `${val}/5`, 12, '#c8b890').setOrigin(1, 0.5));
    };
    rate('MOVILIDAD', d.ratings.movilidad, 412); rate('DAÑO', d.ratings.dano, 432); rate('DEFENSA', d.ratings.defensa, 452);
    add(text(this, cx - 190, 470, '+ ' + (d.strengths?.[0] ?? ''), 12, '#a8e8a0', { wordWrap: { width: 385 } }).setOrigin(0, 0));
    add(text(this, cx - 190, 502, '− ' + (d.weaknesses?.[0] ?? ''), 12, '#f0a090', { wordWrap: { width: 385 } }).setOrigin(0, 0));
    add(text(this, cx - 190, 528, 'Consejo: ' + (d.tips?.[0] ?? ''), 11, '#d8c9a2', { wordWrap: { width: 385 } }).setOrigin(0, 0));
    const keys: Record<string, string> = { basic: keyLabel(settings.keys.basic), a1: keyLabel(settings.keys.a1), a2: keyLabel(settings.keys.a2), a3: keyLabel(settings.keys.a3), a4: keyLabel(settings.keys.a4), ult: keyLabel(settings.keys.ult) };
    void ACTION_LABEL;
    SLOTS.filter(s => s !== 'dodge').forEach((s, i) => {
      const ab = d.abilities[s]!;
      const ix = cx - 175 + i * 70;
      add(this.add.image(ix, 584, `icon_${ab.id}`).setDisplaySize(46, 46));
      add(text(this, ix, 614, ab.name.split(' ')[0], 11, '#c8b890').setOrigin(0.5));
      if (side === 0) add(text(this, ix - 21, 604, keys[s] ?? '', 12, '#fff', { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0, 1));
    });
  }

  override update(_t: number, dtMs: number): void {
    const dt = Math.min(0.05, dtMs / 1000);
    for (let side = 0; side < 2; side++) this.views[side]?.update(idleState(SIDE_X[side], 262, side === 0 ? 0.12 : Math.PI - 0.12), dt, false);
  }
}
