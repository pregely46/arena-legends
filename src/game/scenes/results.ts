import Phaser from 'phaser';
import { audio } from '../audio';
import { Stats } from '../../sim/match';
import { FightData } from './fight';
import { Nav, btnRow } from '../nav';
import { Outcome } from '../profile';
import { CLASS_COL, button, menuBackdrop, panel, text, title } from '../ui';
import { applyViewport } from '../layout';

export interface ResultData { data: FightData; winner: number; reason: string; time: number; hp: [number, number]; stats: [Stats, Stats]; names: [string, string]; outcome: Outcome | null }

/** Observaciones que salen sólo de las cifras reales de la partida (nada inventado). */
export function observations(a: Stats, b: Stats, d: { winner: number; time: number }): string[] {
  const out: string[] = [];
  const pct = (n: number, den: number): number => Math.round((n / den) * 100);
  if (a.projFired >= 3) out.push(`Tus proyectiles acertaron ${a.projHit} de ${a.projFired} (${pct(a.projHit, a.projFired)} %).`);
  if (a.meleeThrown >= 4) out.push(`Tus golpes cuerpo a cuerpo dieron ${a.meleeHit} de ${a.meleeThrown} (${pct(a.meleeHit, a.meleeThrown)} %).`);
  if (a.interrupts > 0) out.push(`Interrumpiste ${a.interrupts} hechizo${a.interrupts > 1 ? 's' : ''} del rival.`);
  if (b.interrupts > 0) out.push(`El rival te interrumpió ${b.interrupts} ${b.interrupts > 1 ? 'veces' : 'vez'}: mirá su barra de lanzamiento antes de arriesgar.`);
  if (a.blocked > 0) out.push(`Redujiste o absorbiste ${Math.round(a.blocked)} de daño con tus defensas.`);
  if (b.blocked > 0 && out.length < 4) out.push(`El rival evitó ${Math.round(b.blocked)} de daño con sus defensas.`);
  const used = Object.values(a.abilitiesUsed).reduce((s, n) => s + (n ?? 0), 0);
  if (used === 0 && d.time > 20) out.push('No usaste habilidades: probá combinarlas con el ataque básico.');
  return out.slice(0, 4);
}

export class ResultsScene extends Phaser.Scene {
  constructor() { super('results'); }

  create(d: ResultData): void {
    applyViewport(this);
    this.time.delayedCall(2800, () => audio.music('menu')); // la música del menú vuelve con fundido después del jingle de victoria/derrota
    this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.74);
    const win = d.winner === 0, draw = d.winner === -1;
    const head = d.reason === 'abandon' ? 'ABANDONO' : draw ? 'EMPATE' : win ? 'VICTORIA' : 'DERROTA';
    // banner de resultado: franja con el color del resultado y los retratos de ambos luchadores (el ganador, resaltado)
    const tone = draw ? 0x8aa0b8 : win ? 0xd9b45a : 0xc0392b;
    const band = this.add.graphics().setDepth(-20);
    band.fillGradientStyle(tone, tone, tone, tone, 0, 0.5, 0.5, 0); band.fillRect(-300, 34, 2700, 88);
    band.fillStyle(tone, 0.9); band.fillRect(-300, 33, 2700, 2); band.fillRect(-300, 121, 2700, 2);
    const ids = [d.data.player, d.data.rival] as const;
    ([[ids[0], 330, win], [ids[1], 950, !win && !draw]] as const).forEach(([cls, px, isWinner]) => {
      if (isWinner) {
        const gl = this.add.image(px, 78, 'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(1.7).setAlpha(0.55).setTint(CLASS_COL[cls].main);
        this.tweens.add({ targets: gl, alpha: { from: 0.25, to: 0.6 }, duration: 900, yoyo: true, repeat: -1 });
      }
      const pi = this.add.image(px, 78, `port_${cls}`).setScale(isWinner ? 0.95 : 0.78);
      if (!isWinner && !draw) pi.setTint(0x777777);
      if (isWinner) this.tweens.add({ targets: pi, scale: { from: 0.7, to: 0.95 }, duration: 420, ease: 'Back.easeOut' });
    });
    const t = title(this, 640, 70, head, 78);
    t.setColor(draw ? '#dfe6ee' : win ? '#f6d98a' : '#ff8a7a');
    this.tweens.add({ targets: t, scale: { from: 1.6, to: 1 }, alpha: { from: 0, to: 1 }, duration: 380, ease: 'Back.easeOut' });
    const why = d.reason === 'abandon' ? 'por abandono' : d.reason === 'ko' ? 'por K.O.' : d.reason === 'time' ? 'por vida restante al terminar el tiempo' : d.reason === 'double-ko' ? 'doble K.O.' : 'misma vida al terminar el tiempo';
    text(this, 640, 140, `${draw ? 'Nadie gana' : win ? `Ganó ${d.names[0]}` : `Ganó ${d.names[1]}`} ${draw ? '' : why}`.trim(), 18, '#e9d6a6', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5);

    // ---- estadísticas
    panel(this, 350, 372, 600, 400, 0.82);
    const mm = Math.floor(d.time / 60), ss = Math.floor(d.time % 60);
    const [a, b] = d.stats;
    const pct = (n: number, den: number): string => (den > 0 ? `${Math.round((n / den) * 100)} %` : '—');
    const rows: [string, string, string][] = [
      ['Vida restante', `${Math.round(d.hp[0] * 100)} %`, `${Math.round(d.hp[1] * 100)} %`],
      ['Daño infligido', String(Math.round(a.damageDealt)), String(Math.round(b.damageDealt))],
      ['Daño bloqueado o absorbido', String(Math.round(a.blocked)), String(Math.round(b.blocked))],
      ['Golpes cuerpo a cuerpo', `${a.meleeHit} de ${a.meleeThrown}`, `${b.meleeHit} de ${b.meleeThrown}`],
      ['Proyectiles que dieron', `${a.projHit} de ${a.projFired} (${pct(a.projHit, a.projFired)})`, `${b.projHit} de ${b.projFired} (${pct(b.projHit, b.projFired)})`],
      ['Hechizos interrumpidos', String(a.interrupts), String(b.interrupts)],
      ['Habilidades usadas', String(a.casts), String(b.casts)],
    ];
    text(this, 340, 214, 'TÚ · ' + d.names[0].toUpperCase(), 14, '#ffe9a0', { fontStyle: 'bold' }).setOrigin(0.5);
    text(this, 500, 214, 'RIVAL · ' + d.names[1].toUpperCase(), 14, '#ffe9a0', { fontStyle: 'bold' }).setOrigin(0.5);
    text(this, 350, 186, `Duración ${mm}:${String(ss).padStart(2, '0')}`, 14, '#c8b890').setOrigin(0.5);
    rows.forEach((r, i) => {
      const y = 250 + i * 34;
      if (i % 2 === 0) this.add.rectangle(350, y, 570, 30, 0xffffff, 0.05);
      text(this, 72, y, r[0], 15, '#f4ead6').setOrigin(0, 0.5);
      text(this, 340, y, r[1], 15, '#fff', { fontStyle: 'bold' }).setOrigin(0.5);
      text(this, 500, y, r[2], 15, '#fff', { fontStyle: 'bold' }).setOrigin(0.5);
    });
    const obs = observations(a, b, d);
    text(this, 72, 494, 'LO QUE MUESTRAN LAS CIFRAS', 13, '#d9b45a', { fontStyle: 'bold' });
    text(this, 72, 514, obs.length ? obs.map(o => '• ' + o).join('\n') : '• Partida corta: no hay datos suficientes para sacar conclusiones.', 13, '#f4ead6', { wordWrap: { width: 560 }, lineSpacing: 3 });

    // ---- ranking
    panel(this, 960, 372, 520, 400, 0.82);
    const oc = d.outcome;
    if (d.data.ranked && oc) {
      text(this, 960, 186, 'CLASIFICATORIA LOCAL', 14, '#d9b45a', { fontStyle: 'bold' }).setOrigin(0.5);
      const badge = this.add.image(960, 272, `rank_${oc.rankAfter.id}`).setDisplaySize(112, 112);
      text(this, 960, 345, oc.rankAfter.name.toUpperCase(), 26, oc.rankAfter.css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 5 }).setOrigin(0.5);
      const sign = oc.delta > 0 ? '+' : oc.delta < 0 ? '−' : '±';
      const col = oc.delta > 0 ? '#8ff090' : oc.delta < 0 ? '#ff9a8a' : '#dfe6ee';
      text(this, 960, 392, `${oc.before}  →  ${oc.after}`, 30, '#fff6df', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 5 }).setOrigin(0.5);
      text(this, 960, 428, `${sign}${Math.abs(oc.delta)} puntos`, 22, col, { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5);
      if (oc.promoted || oc.demoted) {
        const msg = oc.promoted ? `¡ASCENDISTE A ${oc.rankAfter.name.toUpperCase()}!` : `Bajaste a ${oc.rankAfter.name}`;
        const m = text(this, 960, 466, msg, oc.promoted ? 22 : 18, oc.promoted ? '#ffe36a' : '#ffb0a0', { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5);
        if (oc.promoted) {
          this.tweens.add({ targets: [badge, m], scale: { from: 0.4, to: 1 }, duration: 500, ease: 'Back.easeOut' });
          this.tweens.add({ targets: m, alpha: { from: 0.55, to: 1 }, duration: 380, yoyo: true, repeat: 5 });
          const em = this.add.particles(960, 272, 'star', { speed: { min: 90, max: 260 }, lifespan: 1100, scale: { start: 1.1, end: 0 }, quantity: 6, frequency: 70, blendMode: 'ADD', tint: [0xffe36a, 0xffffff, oc.rankAfter.color], emitting: true });
          this.time.delayedCall(1500, () => em.stop());
          this.time.delayedCall(400, () => audio.play('rankup'));
        } else this.time.delayedCall(400, () => audio.play('rankdown'));
      } else text(this, 960, 466, oc.duplicate ? 'Resultado ya registrado.' : `Mantenés el rango ${oc.rankAfter.name}.`, 15, '#c8b890').setOrigin(0.5);
      text(this, 960, 520, 'El rango no da ninguna ventaja en combate.\nRival: IA local, no una persona real.', 12, '#a89878', { align: 'center' }).setOrigin(0.5);
    } else {
      text(this, 960, 330, d.data.ranked ? 'Resultado guardado.' : 'PARTIDA AMISTOSA', 22, '#e9d6a6', { fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
      text(this, 960, 386, 'No cuenta para el ranking.\nSí suma a tus estadísticas locales.', 15, '#c8b890', { align: 'center' }).setOrigin(0.5);
      text(this, 960, 456, 'Para ganar puntos jugá la\nClasificatoria contra IA desde el menú.', 14, '#a89878', { align: 'center' }).setOrigin(0.5);
    }

    const next = (key: string, data?: object): void => { this.scene.start(key, data); };
    const again: FightData = { ...d.data, matchId: undefined };
    const b1 = button(this, 300, 628, 'REVANCHA', () => next('fight', again), { w: 300, h: 60, size: 26, primary: true });
    const b2 = button(this, 640, 628, 'CAMBIAR PERSONAJE', () => next('select', { mode: d.data.ranked ? 'ranked' : 'casual' }), { w: 300, h: 52, size: 17 });
    const b3 = button(this, 980, 628, 'MENÚ PRINCIPAL', () => next('menu'), { w: 300, h: 52, size: 17 });
    new Nav(this, [b1, b2, b3].map(btnRow), { axis: 'h', start: 0, back: () => next('menu') });
    text(this, 640, 700, '← → elegir     ENTER aceptar (REVANCHA)     ESC menú', 13, '#a89878').setOrigin(0.5, 1);
    this.time.delayedCall(250, () => audio.play(win ? 'win' : draw ? 'draw' : 'lose'));
  }
}
