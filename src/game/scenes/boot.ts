import Phaser from 'phaser';
import { generateArt } from '../art';
import { makePortraits } from '../portraits';
import { makeBadges } from '../badges';
import { loadBundledPacks } from '../spritePacks';
import { loadCoreArt } from '../artpacks';
import { startWithPacks } from '../loader';
import { ArenaId } from '../../sim/config';
import { PILOT_BUILD, setChip, setPilotMode } from '../pilot';

export class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }
  create(): void {
    generateArt(this);
    makeBadges(this);
    // los retratos usan el busto renderizado del modelo 3D, por eso se generan después de cargar los paquetes de sprites
    // v0.10 (arte externo): íconos, insignias y retratos nuevos reemplazan a los procedurales si cargan; si algo falla se queda lo anterior
    Promise.all([loadBundledPacks(this).catch(e => console.warn('sprites', e)), loadCoreArt(this).catch(e => console.warn('arte', e))]).finally(() => { makePortraits(this); this.next(); });
  }
  private next(): void {
    document.getElementById('boot')?.remove();
    const q = new URLSearchParams(location.search);
    const go = q.get('scene');
    if (PILOT_BUILD && q.has('pilot')) setPilotMode(q.get('pilot') === 'piloto' ? 'piloto' : 'original');   // ?pilot=original|piloto (pruebas)
    if (PILOT_BUILD && go) setChip(true);
    if (go === 'fight') {
      const data = { player: q.get('p') ?? 'warrior', rival: q.get('r') ?? 'mage', difficulty: q.get('d') ?? 'normal', mode: q.get('mode') ?? 'duel', ranked: q.get('ranked') === '1', arena: (q.get('arena') ?? 'coliseum') as ArenaId };
      startWithPacks(this, 'fight', data, [data.player, data.rival]);
    }
    else if (PILOT_BUILD && !go) this.scene.start('pilot');   // compilación del piloto: el selector Original/Piloto es la puerta de entrada
    else this.scene.start(go ?? 'menu', { mode: q.get('mode') ?? 'casual' });
  }
}
