import Phaser from 'phaser';
import { ARENAS, ArenaId } from '../sim/config';
import { artEntry, artTex, ensureArt } from './artpacks';
import { arenaKeys, arenaReady, fxReady } from './combatArt';
import { PIECE_BY_RADIUS, arenaKey, sharedKey } from './arenaPieces';
import { settings } from './settings';
import type { Scenery } from './arenaScene';

/**
 * Escenarios 1 contra 1 con el arte de ChatGPT (v0.10, paquete 06), montados por capas SOBRE la geometría de la simulación (que no se toca):
 *   base opaca (suelo + entorno) → emblema → sombras elípticas → obstáculos por profundidad (y) → braseros/antorchas/estandartes con llama animada
 *   → ambientación propia de cada arena (partículas) → pozos de luz (ADD, muy suaves) → viñeta.
 * La imagen es de 1720×720 y se centra en (640,360): el lienzo lógico de 1280 queda en las columnas 220..1500 de la imagen (desplazamiento OFF).
 * La ambientación se escala con la calidad gráfica (alta/media/baja) y con «reducir efectos»: nunca depende del arte para jugar.
 */
const OFF = 220;
const T = (id: ArenaId, part: string): string => artTex(arenaKey(id, part));
const S = (name: string): string => artTex(sharedKey(name));
interface Piece { w: number; h: number; ax: number; ay: number; foot?: number }
const meta = (key: string): Piece | undefined => artEntry(key) as unknown as Piece | undefined;

/** Nivel de ambientación: 0 sin partículas ni luces, 1 reducida, 2 completa. */
export const ambienceLevel = (): number => (settings.reduceEffects || settings.quality === 'low' ? 0 : settings.quality === 'medium' ? 1 : 2);

let shadowMade = false;
function ensureShadow(scene: Phaser.Scene): void {
  if (shadowMade && scene.textures.exists('obs_shadow')) return;
  const c = scene.textures.createCanvas('obs_shadow', 128, 64); if (!c) return;
  const g = c.getContext(), gr = g.createRadialGradient(64, 32, 2, 64, 32, 62);
  gr.addColorStop(0, 'rgba(0,0,0,0.62)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.32)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.save(); g.scale(1, 0.5); g.translate(0, 32); g.fillStyle = gr; g.fillRect(0, -32, 128, 128); g.restore(); c.refresh(); shadowMade = true;
}

/** Llama animada: dos brillos aditivos (núcleo claro + halo naranja) que titilan con distinta fase, más una brasa que sube. Un solo tween por llama. */
function flame(scene: Phaser.Scene, x: number, y: number, size: number, depth: number, cold = false): void {
  const fx = fxReady(scene), tex = fx ? artTex('fx') : 'glow';
  const fr = (n: string): { frame?: string } => (fx ? { frame: n } : {});
  const halo = scene.add.image(x, y, tex, fx ? 'glow' : undefined).setBlendMode(Phaser.BlendModes.ADD).setTint(cold ? 0x6fcfff : 0xff7a1c).setScale(size * 1.9 / (fx ? 1.5 : 1)).setAlpha(0.32).setDepth(8940);
  const body = scene.add.image(x, y - 2, tex, fx ? 'fireball' : undefined).setBlendMode(Phaser.BlendModes.ADD).setScale(size * (fx ? 0.38 : 0.5)).setAlpha(0.95).setDepth(y + 4);
  if (cold) body.setTint(0x9fe0ff);
  void fr;
  const s0 = body.scaleX, h0 = halo.scaleX, ph = Math.random() * 400;
  scene.tweens.add({ targets: body, scaleX: { from: s0 * 0.88, to: s0 * 1.1 }, scaleY: { from: s0 * 1.12, to: s0 * 0.9 }, alpha: { from: 0.8, to: 1 }, angle: { from: -6, to: 6 }, duration: 190 + ph * 0.3, yoyo: true, repeat: -1, delay: ph, ease: 'Sine.easeInOut' });
  scene.tweens.add({ targets: halo, scale: { from: h0 * 0.92, to: h0 * 1.08 }, alpha: { from: 0.24, to: 0.4 }, duration: 260 + ph * 0.3, yoyo: true, repeat: -1, delay: ph, ease: 'Sine.easeInOut' });
}

/** Emisor ambiental con tope de partículas vivas. Usa el atlas de VFX si ya está; si no, las texturas procedurales equivalentes. */
function ambient(scene: Phaser.Scene, frame: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth: number): Phaser.GameObjects.Particles.ParticleEmitter {
  const fx = fxReady(scene), fb: Record<string, string> = { ember: 'spark', spark: 'spark', smoke: 'smoke', glow: 'glow' };
  const e = scene.add.particles(0, 0, fx ? artTex('fx') : fb[frame] ?? 'glow', { ...(fx ? { frame } : {}), ...cfg });
  return e.setDepth(depth);
}

/** Monta la arena con el arte nuevo. Devuelve null si falta algo (entonces se usa el escenario procedural). */
export function buildArtScenery(scene: Phaser.Scene, id: ArenaId): Scenery | null {
  if (!arenaReady(scene, id)) return null;
  const A = ARENAS[id], lvl = ambienceLevel(), pbr = PIECE_BY_RADIUS[id];
  // ata las texturas a la vida de ESTA escena (el caché LRU no puede descartarlas mientras se pelea); ya están cargadas, así que enlaza en el acto
  for (const k of arenaKeys(id)) void ensureArt(scene, k);
  if (fxReady(scene)) void ensureArt(scene, 'fx');
  scene.add.image(640, 360, T(id, 'base')).setDepth(-1000);
  const dm = meta(arenaKey(id, 'decal')) as unknown as { x: number; y: number } | undefined;
  if (dm && scene.textures.exists(T(id, 'decal'))) scene.add.image(dm.x - OFF, dm.y, T(id, 'decal')).setOrigin(0, 0).setDepth(-999).setAlpha(0.9);
  // obstáculos: dibujo anclado en la base visual, escalado por el radio REAL de la columna (la huella visual es aproximada; la física no cambia)
  ensureShadow(scene);
  const columns = A.columns.map(c => {
    const name = pbr[c.r], key = arenaKey(id, name), m = meta(key)!;
    const sc = 1; // las piezas están dibujadas a escala 1:1 con su radio (Ø = 2r); ver LEEME del paquete 06
    if (scene.textures.exists('obs_shadow')) scene.add.image(c.x + 3, c.y + 2, 'obs_shadow').setScale((c.r * 2.6) / 128, (c.r * 2.6) / 128 * 1.0).setDepth(-900 + c.y * 0.001).setAlpha(id === 'sanctuary' ? 0.5 : 0.8);
    return { c, img: scene.add.image(c.x, c.y, T(id, name)).setOrigin(m.ax / m.w, m.ay / m.h).setScale(sc).setDepth(c.y) };
  });
  const torches: { x: number; y: number }[] = [];
  const prop = (name: string, x: number, y: number, scale = 1): Phaser.GameObjects.Image | null => {
    const m = meta(sharedKey(name)); if (!m || !scene.textures.exists(S(name))) return null;
    scene.add.image(x, y + 2, 'obs_shadow').setScale(0.5 * scale, 0.4 * scale).setDepth(-899).setAlpha(0.6);
    return scene.add.image(x, y, S(name)).setOrigin(m.ax / m.w, m.ay / m.h).setScale(scale).setDepth(y);
  };
  const brazier = (x: number, y: number, scale: number): void => { if (prop('brazier', x, y, scale)) { flame(scene, x, y - 98 * scale, scale * 1.1, y); torches.push({ x, y: y - 90 * scale }); } };
  const torch = (x: number, y: number, scale: number): void => { if (prop('torch', x, y, scale)) { flame(scene, x, y - 80 * scale, scale * 0.7, y); torches.push({ x, y: y - 74 * scale }); } };
  const banner = (name: string, x: number, y: number, scale: number, delay: number): void => {
    const m = meta(sharedKey(name)); if (!m || !scene.textures.exists(S(name))) return;
    const b = scene.add.image(x, y, S(name)).setOrigin(0.5, 0).setScale(scale).setDepth(y + 160 * scale);
    scene.tweens.add({ targets: b, angle: { from: -1.6, to: 1.6 }, duration: 2100 + delay * 260, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  };
  let ambient0: number[] = [0xffd070, 0xff8a2a];
  if (id === 'coliseum') {
    // braseros sobre los pilonos de las esquinas y antorchas sobre los de los laterales de la puerta del león
    for (const [x, y] of [[80, 66], [1200, 66], [80, 660], [1200, 660]]) brazier(x, y, 0.62);
    for (const [x, y] of [[358, 58], [922, 58], [358, 676], [922, 676]]) torch(x, y, 0.62);
    banner('banner_red', 448, 20, 0.5, 0); banner('banner_blue', 832, 20, 0.5, 1);
  } else if (id === 'ruins') {
    // la base ya trae estandartes y torres pintados: sólo se agregan dos braseros sobre las torres de las esquinas inferiores (fuera de la barra de habilidades) y dos antorchas arriba
    for (const [x, y] of [[58, 632], [1222, 632]]) brazier(x, y, 0.55);
    for (const [x, y] of [[104, 205], [1176, 205]]) torch(x, y, 0.55);
    ambient0 = [0xffd890, 0xffa040];
  } else {
    ambient0 = [0xffffff, 0x9fe0ff];
    // santuario: sin fuego. Los dos emblemas laterales y el cristal central laten con luz fría
    for (const [x, y] of [[110, 370], [1170, 370]]) {
      const g = scene.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0x7fd8ff).setScale(1.9).setAlpha(0.25).setDepth(8940);
      scene.tweens.add({ targets: g, alpha: { from: 0.14, to: 0.34 }, scale: { from: 1.7, to: 2.1 }, duration: 2300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); torches.push({ x, y: y - 10 });
    }
    const cg = scene.add.image(640, 356, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0x8fe4ff).setScale(3.4).setAlpha(0.18).setDepth(369);
    scene.tweens.add({ targets: cg, alpha: { from: 0.1, to: 0.26 }, scale: { from: 3.1, to: 3.7 }, duration: 3200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  // luz de ambiente: pozos suaves (ADD) sobre el suelo; sólo con ambientación ≥ 1
  const lm = meta(arenaKey(id, 'light')) as unknown as { x: number; y: number; scale: number } | undefined;
  if (lvl >= 1 && lm && scene.textures.exists(T(id, 'light'))) scene.add.image(lm.x - OFF, lm.y, T(id, 'light')).setOrigin(0, 0).setScale(lm.scale).setBlendMode(Phaser.BlendModes.ADD).setAlpha(id === 'sanctuary' ? 1.6 : 1.4).setDepth(8930);
  // ambientación por arena (partículas con tope; la mitad en calidad media)
  if (lvl >= 1) {
    const k = lvl === 2 ? 1 : 0.5, fl = A.floor;
    const zone = { type: 'random', source: { getRandomPoint: (v: Phaser.Types.Math.Vector2Like) => { v.x = fl.x0 + Math.random() * (fl.x1 - fl.x0); v.y = fl.y0 + Math.random() * (fl.y1 - fl.y0); return v; } } } as Phaser.Types.GameObjects.Particles.EmitZoneData;
    if (id === 'coliseum') ambient(scene, 'glow', { emitZone: zone, lifespan: { min: 4200, max: 7000 }, speedX: { min: -6, max: 10 }, speedY: { min: -9, max: -2 }, scale: { start: 0.05, end: 0.02 }, alpha: { start: 0, end: 0.3, ease: 'Sine.easeOut' }, tint: 0xffe0a0, blendMode: 'ADD', frequency: 230 / k, maxAliveParticles: 26 }, 8920);
    else if (id === 'ruins') {
      ambient(scene, 'smoke', { emitZone: zone, lifespan: { min: 9000, max: 14000 }, speedX: { min: 5, max: 12 }, speedY: { min: -2, max: 2 }, scale: { start: 1.1, end: 1.8 }, alpha: { start: 0, end: 0.05, ease: 'Sine.easeOut' }, tint: 0xcfd8d0, frequency: 1400 / k, maxAliveParticles: 7 }, 8915);
      ambient(scene, 'glow', { emitZone: zone, lifespan: { min: 5000, max: 8000 }, speedX: { min: -4, max: 8 }, speedY: { min: -6, max: -1 }, scale: { start: 0.04, end: 0.02 }, alpha: { start: 0, end: 0.26 }, tint: 0xffe6b0, blendMode: 'ADD', frequency: 420 / k, maxAliveParticles: 14 }, 8920);
    } else {
      ambient(scene, 'spark', { emitZone: zone, lifespan: { min: 6000, max: 10000 }, speedX: { min: -8, max: 8 }, speedY: { min: 6, max: 18 }, scale: { start: 0.32, end: 0.12 }, alpha: { start: 0, end: 0.55, ease: 'Sine.easeOut' }, tint: [0xffffff, 0xbfeaff], blendMode: 'ADD', frequency: 230 / k, maxAliveParticles: 30 }, 8920);
      ambient(scene, 'glow', { emitZone: zone, lifespan: { min: 3000, max: 5000 }, scale: { start: 0.05, end: 0 }, alpha: { start: 0, end: 0.4 }, tint: 0x8fe4ff, blendMode: 'ADD', frequency: 520 / k, maxAliveParticles: 10 }, 8920);
    }
  }
  scene.add.image(640, 360, 'vignette').setDepth(8950).setAlpha(0.7);
  return { columns, torches, ambient: ambient0 };
}
