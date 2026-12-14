import Phaser from 'phaser';
import { generateArt } from '../art';
import { makePortraits } from '../portraits';
import { makeBadges } from '../badges';
import { loadBundledPacks } from '../spritePacks';

export class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }
  create(): void {
    generateArt(this);
    makeBadges(this);
    // los retratos usan el busto renderizado del modelo 3D, por eso se generan después de cargar los paquetes de sprites
    loadBundledPacks(this).catch(e => console.warn('sprites', e)).finally(() => { makePortraits(this); this.next(); });
  }
  private next(): void {
    document.getElementById('boot')?.remove();
    const q = new URLSearchParams(location.search);
    const go = q.get('scene');
    if (go === 'fight') this.scene.start('fight', { player: q.get('p') ?? 'warrior', rival: q.get('r') ?? 'mage', difficulty: q.get('d') ?? 'normal', mode: q.get('mode') ?? 'duel', ranked: q.get('ranked') === '1' });
    else this.scene.start(go ?? 'menu', { mode: q.get('mode') ?? 'casual' });
  }
}
