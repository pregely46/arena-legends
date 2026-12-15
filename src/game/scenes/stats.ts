import Phaser from 'phaser';
import { CLASSES, FIGHTER_IDS } from '../../sim/config';
import { audio } from '../audio';
import { Nav, btnRow } from '../nav';
import { accuracy, mostUsedClass, nextRank, rankOf, winPct } from '../profile';
import { profile, resetProfile } from '../settings';
import { CLASS_COL, button, menuBackdrop, panel, text, title } from '../ui';
import { applyViewport } from '../layout';

const fmt = (n: number): string => (n >= 60 ? `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}` : `${Math.floor(n)} s`);
const DIFF_LABEL = { easy: 'Fácil', normal: 'Normal', hard: 'Difícil' } as const;

export class StatsScene extends Phaser.Scene {
  constructor() { super('stats'); }

  create(): void {
    audio.music('menu');
    applyViewport(this);
    this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.72);
    title(this, 640, 48, 'RANKING Y ESTADÍSTICAS', 42);
    const p = profile;
    // ---- ranking
    panel(this, 190, 340, 330, 470, 0.82);
    const r = rankOf(p.rating), nx = nextRank(p.rating);
    text(this, 190, 134, 'CLASIFICATORIA LOCAL', 13, '#d9b45a', { fontStyle: 'bold' }).setOrigin(0.5);
    this.add.image(190, 204, `rank_${r.id}`).setDisplaySize(104, 104);
    text(this, 190, 268, r.name.toUpperCase(), 26, r.css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 5 }).setOrigin(0.5);
    text(this, 190, 304, `${p.rating} pts`, 24, '#fff6df', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5);
    const g = this.add.graphics();
    if (nx) {
      const frac = Math.min(1, (p.rating - r.min) / (nx.min - r.min));
      g.fillStyle(0x000000, 0.6); g.fillRoundedRect(60, 332, 260, 14, 7); g.fillStyle(r.color, 1); g.fillRoundedRect(60, 332, Math.max(8, 260 * frac), 14, 7);
      text(this, 190, 360, `${nx.min - p.rating} pts para ${nx.name}`, 13, '#c8b890').setOrigin(0.5);
    } else text(this, 190, 346, 'Rango máximo alcanzado', 13, '#c8b890').setOrigin(0.5);
    const rk: [string, string][] = [
      ['Mejor valoración', `${p.bestRating} (${rankOf(p.bestRating).name})`],
      ['Clasificatorias', `${p.rankedWins}V ${p.rankedLosses}D ${p.rankedDraws}E`],
      ['Racha actual', p.streak > 0 ? `${p.streak} victorias` : p.streak < 0 ? `${-p.streak} derrotas` : '—'],
      ['Mejor racha', p.bestStreak > 0 ? `${p.bestStreak} victorias` : '—'],
    ];
    rk.forEach((row, i) => { text(this, 50, 400 + i * 28, row[0], 14, '#f4ead6').setOrigin(0, 0.5); text(this, 330, 400 + i * 28, row[1], 14, '#fff', { fontStyle: 'bold' }).setOrigin(1, 0.5); });
    text(this, 190, 530, 'Contra IA local, sin conexión.\nEl rango no da ventajas en combate.', 12, '#a89878', { align: 'center' }).setOrigin(0.5);

    // ---- estadísticas generales
    panel(this, 530, 340, 330, 470, 0.82);
    text(this, 530, 134, 'GENERALES', 13, '#d9b45a', { fontStyle: 'bold' }).setOrigin(0.5);
    const mu = mostUsedClass(p), ac = accuracy(p);
    const rows: [string, string][] = p.played === 0 ? [] : [
      ['Partidas jugadas', String(p.played)], ['Victorias / Derrotas / Empates', `${p.wins} / ${p.losses} / ${p.draws}`],
      ['Porcentaje de victorias', `${winPct(p)} %`], ['Personaje más usado', mu ? CLASSES[mu].name : '—'],
      ['Daño medio por partida', String(Math.round(p.damageDealt / p.played))], ['Daño recibido medio', String(Math.round(p.damageTaken / p.played))],
      ['Hechizos interrumpidos', String(p.interrupts)], ['Precisión de ataques', ac === null ? '—' : `${ac} %`],
      ['Tiempo total de combate', fmt(p.totalTime)], ['Victoria más rápida', p.fastestWin > 0 ? fmt(p.fastestWin) : '—'],
    ];
    if (p.played === 0) text(this, 530, 320, 'Todavía no jugaste.\nLas estadísticas se guardan\nsólo en este navegador.', 16, '#e9d6a6', { align: 'center' }).setOrigin(0.5);
    rows.forEach((row, i) => {
      const y = 166 + i * 31;
      if (i % 2 === 0) this.add.rectangle(530, y, 308, 28, 0xffffff, 0.05);
      text(this, 380, y, row[0], 13, '#f4ead6').setOrigin(0, 0.5); text(this, 680, y, row[1], 13, '#fff', { fontStyle: 'bold' }).setOrigin(1, 0.5);
    });
    if (p.played > 0) {
      let y = 476;
      text(this, 380, y - 18, 'POR LUCHADOR', 12, '#d9b45a', { fontStyle: 'bold' }).setOrigin(0, 0.5);
      for (const id of FIGHTER_IDS) {
        const c = p.byClass[id];
        text(this, 380, y, `${CLASSES[id].name}`, 12, CLASS_COL[id].css, { fontStyle: 'bold' }).setOrigin(0, 0.5);
        text(this, 470, y, c.played ? `${c.played} · ${c.wins}V ${c.losses}D ${c.draws}E · ${Math.round((c.wins / c.played) * 100)}% · daño ${Math.round(c.damage / c.played)}` : 'sin partidas', 11, c.played ? '#c8b890' : '#8a7a60').setOrigin(0, 0.5);
        y += 23;
      }
    }

    // ---- historial
    panel(this, 970, 340, 540, 470, 0.82);
    text(this, 970, 134, 'ÚLTIMAS PARTIDAS', 13, '#d9b45a', { fontStyle: 'bold' }).setOrigin(0.5);
    if (p.history.length === 0) text(this, 970, 330, 'Sin partidas registradas.', 16, '#c8b890').setOrigin(0.5);
    p.history.slice(0, 12).forEach((h, i) => {
      const y = 162 + i * 35;
      if (i % 2 === 0) this.add.rectangle(970, y, 520, 32, 0xffffff, 0.05);
      const col = h.result === 'W' ? '#8ff090' : h.result === 'L' ? '#ff9a8a' : '#dfe6ee';
      text(this, 710, y, h.result === 'W' ? 'VICT' : h.result === 'L' ? 'DERR' : 'EMP', 13, col, { fontStyle: 'bold' }).setOrigin(0, 0.5);
      text(this, 762, y, `${CLASSES[h.player].name} vs ${CLASSES[h.rival].name}`, 13, '#f4ead6').setOrigin(0, 0.5);
      text(this, 905, y, `IA ${DIFF_LABEL[h.diff]}`, 12, '#c8b890').setOrigin(0, 0.5);
      text(this, 985, y, h.ranked ? `${h.after - h.before >= 0 ? '+' : '−'}${Math.abs(h.after - h.before)} pts` : 'amistosa', 12, h.ranked ? col : '#a89878').setOrigin(0, 0.5);
      text(this, 1062, y, `${Math.round(h.dealt)} dmg`, 12, '#c8b890').setOrigin(0, 0.5);
      text(this, 1224, y, fmt(h.time), 12, '#c8b890').setOrigin(1, 0.5);
    });

    // ---- botones
    let armed = false;
    const reset = button(this, 360, 652, 'BORRAR RANKING Y ESTADÍSTICAS', () => {
      if (!armed) { armed = true; reset.setLabel('¿SEGURO? ENTER BORRA · ESC CANCELA'); return; }
      resetProfile(); this.scene.restart();
    }, { w: 460, h: 48, size: 16 });
    const back = button(this, 900, 652, 'VOLVER', () => this.scene.start('menu'), { w: 260, h: 48, size: 20, primary: true });
    new Nav(this, [reset, back].map(btnRow), {
      axis: 'h', start: 1,
      back: () => { if (armed) { armed = false; reset.setLabel('BORRAR RANKING Y ESTADÍSTICAS'); } else this.scene.start('menu'); },
    });
    text(this, 640, 704, '← → elegir     ENTER aceptar     ESC volver', 13, '#a89878').setOrigin(0.5, 1);
  }
}
