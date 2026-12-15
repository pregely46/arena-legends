import { initialWidth, refit } from './game/layout';
import * as SKIN from './game/skin';
import * as ATLAS from './game/atlasSkin';
import * as PACKS from './game/spritePacks';
import Phaser from 'phaser';
import { audio } from './game/audio';
import { FighterView } from './game/fighterView';
import { BootScene } from './game/scenes/boot';
import { FightScene } from './game/scenes/fight';
import { MenuScene } from './game/scenes/menu';
import { ResultsScene } from './game/scenes/results';
import { SelectScene } from './game/scenes/select';
import { SettingsScene } from './game/scenes/settings';
import { StatsScene } from './game/scenes/stats';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: initialWidth(),
  height: 720,
  backgroundColor: '#0b0806',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, roundPixels: false, powerPreference: 'high-performance' },
  input: { mouse: { preventDefaultWheel: true }, touch: true, activePointers: 5 },
  disableContextMenu: true,
  scene: [BootScene, MenuScene, SelectScene, FightScene, ResultsScene, SettingsScene, StatsScene],
});
(window as unknown as { __game: Phaser.Game }).__game = game;
if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __audio: unknown }).__audio = audio;
window.addEventListener('resize', () => refit(game));
window.addEventListener('orientationchange', () => setTimeout(() => refit(game), 200));
if (new URLSearchParams(location.search).has('debug')) { (window as unknown as { __FV: unknown }).__FV = FighterView; (window as unknown as { __SKIN: unknown }).__SKIN = SKIN; (window as unknown as { __ATLAS: unknown }).__ATLAS = { ...ATLAS, ...PACKS }; }

// iOS/Safari sólo habilita el audio dentro de un gesto (touchend/click): se desbloquea con el primer toque en cualquier lugar.
for (const ev of ['touchend', 'click', 'keydown']) window.addEventListener(ev, () => audio.unlock());
document.addEventListener('visibilitychange', () => audio.onVisibility());
