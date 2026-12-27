import Phaser from 'phaser';
import { ClassId, SlotId } from '../sim/config';
import { FighterView, ViewState } from './fighterView';
import { AtlasSkin } from './atlasSkin';
import type { ResolvedLook } from '../shop/looks';
import { equippedLook } from './looksRuntime';
import { packFor } from './spritePacks';

/**
 * Capa de "skins": lo único que el combate sabe de la parte gráfica de un luchador.
 * La simulación (src/sim) nunca importa nada de aquí; la escena de combate sólo habla con `CharacterSkin`
 * y le pasa un `ViewState` (datos puros). Así se puede reemplazar el dibujo procedural por sprites de un
 * paquete externo sin tocar el combate (ver assets/README.md).
 */
export interface CharacterSkin {
  /** Contador de apoyos de pie del ciclo de carrera (sólo máscaras con animación por cuadros): el sonido de pasos se dispara con cada incremento. */
  footsteps?: number;
  readonly cls: ClassId;
  /** Posición en pantalla de la cabeza (para barras, retratos, efectos). */
  headS: { x: number; y: number };
  update(s: ViewState, dt: number, reduceFlash: boolean): void;
  triggerAction(slot: SlotId, dur: number): void;
  triggerSwing(heavy: boolean, dur: number): void;
  triggerSpin(): void;
  triggerBlink(): void;
  /** Piloto: variante del ataque básico (gesto). Opcional: las máscaras sin atlas no hacen nada. */
  setBasicVariant?(v: 0 | 1 | 2 | null, dur?: number): void;
  flash(): void;
  tipWorld(): { x: number; y: number };
  handWorld(): { x: number; y: number };
  setPreviewScale(k: number): void;
  setVisible(v: boolean): void;
  /** Aplica el color de equipo (recoloreo selectivo de la tela propia de la clase). Las máscaras sin sprites no hacen nada. */
  setTeam?(hue: number): void;
  destroy(): void;
}

// ---------------------------------------------------------------- paquetes de sprites

export type AnimName = 'idle' | 'run' | 'basic' | 'heavy' | 'cast' | 'guard' | 'hurt' | 'death' | 'victory';
export interface AnimDef { row: number; frames: number; fps: number; loop: boolean; /** frame que coincide con el impacto (0..frames-1) */ hitFrame?: number }
/**
 * Descripción de una hoja de sprites de un personaje. Cada animación es una fila de la hoja; los personajes
 * miran a la derecha y se espejan para mirar a la izquierda (`flipLeft`). Si falta una animación se usa 'idle'.
 */
export interface SpriteManifest {
  /** clave de textura de Phaser que contiene la hoja */
  key: string;
  frameW: number; frameH: number;
  /** punto de los pies dentro del cuadro (0..1) */
  originX: number; originY: number;
  /** escala en pantalla (los sprites de 64 px se ven pequeños: típico 2 a 3) */
  scale: number;
  flipLeft: boolean;
  anims: Partial<Record<AnimName, AnimDef>>;
}

const registry = new Map<string, SpriteManifest>();
/** 'atlas' = sprites 3D de 8 direcciones (por defecto, si hay paquete); 'procedural' = dibujo por código; 'sprites' = hoja externa antigua. */
export const skinMode: { kind: 'atlas' | 'procedural' | 'sprites' } = { kind: 'atlas' };

export function registerSpritePack(cls: ClassId, m: SpriteManifest): void { registry.set(cls, m); }
export function hasSpritePack(cls: ClassId): boolean { return registry.has(cls); }
export function clearSpritePacks(): void { registry.clear(); }

/** Convierte la hoja de una textura ya cargada en cuadros de Phaser (si aún no lo están). */
export function prepareSheet(scene: Phaser.Scene, m: SpriteManifest): void {
  const tex = scene.textures.get(m.key);
  if (tex.frameTotal > 2) return;
  const src = tex.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  scene.textures.remove(m.key);
  scene.textures.addSpriteSheet(m.key, src as HTMLImageElement, { frameWidth: m.frameW, frameHeight: m.frameH });
}

/** Skin basada en sprites. Cuenta con los mismos eventos que la procedural; la lógica de poses es mínima y fiel a ViewState. */
export class SpriteSkin implements CharacterSkin {
  private spr: Phaser.GameObjects.Sprite;
  private shadow: Phaser.GameObjects.Ellipse;
  private cur: AnimName = 'idle'; private t = 0; private oneShot: { name: AnimName; t: number; dur: number } | null = null;
  private scaleK = 1; private flashT = 0; private face = 1;
  headS = { x: 0, y: 0 };
  /** Nombre y número de cuadro actuales: lo lee la prueba de navegador. */
  debug = { anim: 'idle' as AnimName, frame: 0 };

  constructor(readonly scene: Phaser.Scene, readonly cls: ClassId, readonly side: number, private m: SpriteManifest) {
    prepareSheet(scene, m);
    this.shadow = scene.add.ellipse(0, 0, 40, 14, 0x000000, 0.35);
    this.spr = scene.add.sprite(0, 0, m.key, 0).setOrigin(m.originX, m.originY);
  }
  setPreviewScale(k: number): void { this.scaleK = k; }
  setVisible(v: boolean): void { this.spr.setVisible(v); this.shadow.setVisible(v); }
  destroy(): void { this.spr.destroy(); this.shadow.destroy(); }
  triggerAction(slot: SlotId, dur: number): void { this.oneShot = { name: slot === 'basic' ? 'basic' : slot === 'ult' || slot === 'a3' ? 'cast' : 'heavy', t: 0, dur }; }
  triggerSwing(heavy: boolean, dur: number): void { this.oneShot = { name: heavy ? 'heavy' : 'basic', t: 0, dur }; }
  triggerSpin(): void { /* sin giro especial en sprites */ }
  triggerBlink(): void { this.spr.setAlpha(0.2); }
  flash(): void { this.flashT = 0.07; }
  tipWorld(): { x: number; y: number } { return { x: this.spr.x + this.face * 30 * this.m.scale * this.scaleK, y: this.spr.y - 20 }; }
  handWorld(): { x: number; y: number } { return { x: this.spr.x + this.face * 14, y: this.spr.y - 24 }; }

  private choose(s: ViewState): AnimName {
    if (s.dead) return 'death';
    if (s.victory) return 'victory';
    if (this.oneShot) return this.oneShot.name;
    if (s.stun || s.lastHitAgo >= 0 && s.lastHitAgo < 0.25) return 'hurt';
    if (s.castSlot) return 'cast';
    if (s.guard) return 'guard';
    if (Math.hypot(s.vx, s.vy) > 25) return 'run';
    return 'idle';
  }

  update(s: ViewState, dt: number, reduceFlash: boolean): void {
    if (this.oneShot) { this.oneShot.t += dt; if (this.oneShot.t > this.oneShot.dur) this.oneShot = null; }
    const want = this.choose(s);
    if (want !== this.cur) { this.cur = want; this.t = 0; }
    this.t += dt;
    const def = this.m.anims[this.cur] ?? this.m.anims.idle;
    if (!def) return;
    let frame: number;
    if (this.oneShot && this.cur === this.oneShot.name) frame = Math.min(def.frames - 1, Math.floor(this.oneShot.t / this.oneShot.dur * def.frames));
    else if (def.loop) frame = Math.floor(this.t * def.fps) % def.frames;
    else frame = Math.min(def.frames - 1, Math.floor(this.t * def.fps));
    this.spr.setFrame(def.row * Math.floor(this.spr.texture.source[0].width / this.m.frameW) + frame);
    this.debug = { anim: this.cur, frame };
    if (Math.cos(s.face) > 0.2) this.face = 1; else if (Math.cos(s.face) < -0.2) this.face = -1;
    this.spr.setFlipX(this.m.flipLeft && this.face < 0);
    this.spr.setScale(this.m.scale * this.scaleK);
    this.flashT = Math.max(0, this.flashT - dt);
    if (this.flashT > 0 && !reduceFlash) this.spr.setTintFill(0xffffff); else this.spr.clearTint();
    this.spr.setAlpha(Math.min(1, this.spr.alpha + dt * 4));
    this.spr.setPosition(s.x, s.y); this.spr.setDepth(s.y + 0.1);
    this.shadow.setPosition(s.x, s.y + 2).setDepth(70);
    this.headS = { x: s.x, y: s.y - this.m.frameH * this.m.originY * this.m.scale * this.scaleK };
  }
}

/** Crea la skin de un luchador: sprites si el jugador lo eligió y hay paquete cargado; si no, la procedural. */
export function createSkin(scene: Phaser.Scene, cls: ClassId, side: number, look?: ResolvedLook | null): CharacterSkin {
  const pk = packFor(cls);
  // look === undefined: lo que el jugador tiene equipado (menús y vistas previas); null: la apariencia clásica de la clase
  if (skinMode.kind === 'atlas' && pk) return new AtlasSkin(scene, cls, side, pk, look === undefined ? equippedLook(cls as never) : look);
  const m = registry.get(cls);
  if (skinMode.kind === 'sprites' && m && scene.textures.exists(m.key)) return new SpriteSkin(scene, cls, side, m);
  return new FighterView(scene, cls, side);
}
