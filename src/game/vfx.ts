import Phaser from 'phaser';
import { Match } from '../sim/match';
import { settings } from './settings';
import { t } from '../i18n';
import { fxReady, fxTex } from './combatArt';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;
const BLEND_ADD = Phaser.BlendModes.ADD;

interface Pooled<T> { obj: T; busy: boolean }

/**
 * Efectos visuales: partículas con tope de cantidad, ondas de choque, estelas, textos de daño,
 * indicadores de suelo para habilidades con preparación y proyectiles dibujados.
 * Todo se crea una vez y se reutiliza (pool) para no generar basura ni saturar de partículas.
 */
export class Vfx {
  private sparks: Emitter; private fire: Emitter; private smoke: Emitter; private arcane: Emitter; private iceE: Emitter; private trail: Emitter; private dust: Emitter; private embers: Emitter;
  private rings: Pooled<Phaser.GameObjects.Image>[] = [];
  private slashes: Pooled<Phaser.GameObjects.Image>[] = [];
  private glows: Pooled<Phaser.GameObjects.Image>[] = [];
  private blasts: Pooled<Phaser.GameObjects.Image>[] = [];
  private texts: Pooled<Phaser.GameObjects.Text>[] = [];
  private ground: Phaser.GameObjects.Graphics;
  private overlay: Phaser.GameObjects.Rectangle;
  private projViews = new Map<number, { core: Phaser.GameObjects.Image; halo: Phaser.GameObjects.Image; body?: Phaser.GameObjects.Image; fx: string; t: number }>();
  private hitStop = 0;
  private time = 0;
  /** Escala del tiempo de animación (la pausa de impacto la baja un instante; no afecta a la simulación). */
  animScale = 1;

  constructor(private scene: Phaser.Scene) {
    // v0.10: texturas del atlas de VFX del paquete 07 (con respaldo a las procedurales). El humo nuevo mide 128 px (el anterior 96): se compensa la escala.
    const A = fxReady(scene), SK = A ? 0.75 : 1;
    const mk = (tex: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth = 9000): Emitter => {
      const f = fxTex(scene, tex);
      const e = scene.add.particles(0, 0, f.key, { emitting: false, ...(f.frame ? { frame: f.frame } : {}), ...cfg });
      e.setDepth(depth);
      return e;
    };
    this.sparks = mk('spark', { speed: { min: 140, max: 420 }, lifespan: { min: 220, max: 480 }, scale: { start: 0.9, end: 0 }, alpha: { start: 1, end: 0 }, rotate: { min: 0, max: 360 }, tint: [0xfff2a0, 0xffc040, 0xff8a2a], blendMode: 'ADD', maxAliveParticles: 260 });
    this.fire = mk('glow', { speed: { min: 20, max: 110 }, lifespan: { min: 380, max: 800 }, scale: { start: 0.3, end: 0 }, alpha: { start: 0.55, end: 0 }, gravityY: -90, tint: [0xfff0a0, 0xffa030, 0xff5a14], blendMode: 'ADD', maxAliveParticles: 260 });
    this.smoke = mk('smoke', { speed: { min: 10, max: 60 }, lifespan: { min: 700, max: 1300 }, scale: { start: 0.5 * SK, end: 1.5 * SK }, alpha: { start: 0.4, end: 0 }, rotate: { min: 0, max: 360 }, tint: 0x4a4038, maxAliveParticles: 90 }, 8900);
    this.arcane = mk('glow', { speed: { min: 60, max: 240 }, lifespan: { min: 260, max: 600 }, scale: { start: 0.32, end: 0 }, alpha: { start: 1, end: 0 }, tint: [0xffffff, 0x8fd6ff, 0xa99cff], blendMode: 'ADD', maxAliveParticles: 260 });
    this.iceE = mk('ice', { speed: { min: 120, max: 320 }, lifespan: { min: 450, max: 800 }, scale: { start: 0.9, end: 0.2 }, alpha: { start: 1, end: 0 }, rotate: { min: 0, max: 360 }, gravityY: 240, maxAliveParticles: 90 });
    this.dust = mk('smoke', { speed: { min: 20, max: 90 }, lifespan: { min: 320, max: 620 }, scale: { start: 0.22 * SK, end: 0.65 * SK }, alpha: { start: 0.36, end: 0 }, tint: 0x9c8056, maxAliveParticles: 90 }, 40);
    // estela de flechas y dagas: chispas pequeñas, cortas y casi quietas (no manchas de brillo)
    this.trail = mk('spark', { speed: { min: 8, max: 40 }, lifespan: { min: 160, max: 320 }, scale: { start: 0.3, end: 0 }, alpha: { start: 0.9, end: 0 }, rotate: { min: 0, max: 360 }, tint: [0xfff0c0, 0xffffff], blendMode: 'ADD', maxAliveParticles: 60 }, 9280);
    this.embers = mk('ember', { speed: { min: 6, max: 26 }, lifespan: { min: 1400, max: 2600 }, scale: { start: 0.3, end: 0 }, alpha: { start: 0.9, end: 0 }, gravityY: -26, tint: [0xffd070, 0xff8a2a], blendMode: 'ADD', frequency: 140, emitting: true, maxAliveParticles: 40 }, 9100);
    this.ground = scene.add.graphics().setDepth(60);
    this.overlay = scene.add.rectangle(640, 360, 2400, 720, 0xffffff, 0).setDepth(20000);
    for (let i = 0; i < 24; i++) this.rings.push({ obj: scene.add.image(0, 0, fxTex(scene, 'ring').key, fxTex(scene, 'ring').frame).setVisible(false).setBlendMode(BLEND_ADD).setDepth(55), busy: false });
    for (let i = 0; i < 12; i++) this.slashes.push({ obj: scene.add.image(0, 0, fxTex(scene, 'crescent').key, fxTex(scene, 'crescent').frame).setVisible(false).setBlendMode(BLEND_ADD).setDepth(9500), busy: false });
    for (let i = 0; i < 14; i++) this.glows.push({ obj: scene.add.image(0, 0, fxTex(scene, 'glow').key, fxTex(scene, 'glow').frame).setVisible(false).setBlendMode(BLEND_ADD).setDepth(9400), busy: false });
    for (let i = 0; i < 10; i++) this.blasts.push({ obj: scene.add.image(0, 0, fxTex(scene, 'glow').key, fxTex(scene, 'glow').frame).setVisible(false).setBlendMode(BLEND_ADD).setDepth(9450), busy: false });
    for (let i = 0; i < 28; i++) {
      const t = scene.add.text(0, 0, '', { fontFamily: 'Trebuchet MS, Verdana, sans-serif', fontSize: '24px', fontStyle: 'bold', color: '#fff', stroke: '#1a0c04', strokeThickness: 5, resolution: 2 }).setOrigin(0.5).setVisible(false).setDepth(15000);
      this.texts.push({ obj: t, busy: false });
    }
  }

  /** Color de las brasas / copos ambientales de la arena. */
  setEmberTint(cols: number[]): void { this.embers.setParticleTint(cols[cols.length - 1]); }

  setEmberSpots(points: { x: number; y: number }[]): void {
    this.embers.addEmitZone({ type: 'random', source: { getRandomPoint: (v: Phaser.Types.Math.Vector2Like) => { const p = points[Math.floor(Math.random() * points.length)]; v.x = p.x + (Math.random() - 0.5) * 8; v.y = p.y + (Math.random() - 0.5) * 6; return v; } } as Phaser.Types.GameObjects.Particles.RandomZoneSource });
  }

  private take<T>(pool: Pooled<T>[]): Pooled<T> | null {
    for (const p of pool) if (!p.busy) { p.busy = true; return p; }
    return null;
  }

  // ------------------------------------------------------------------ primitivas

  /** Ráfaga de partículas. `n` ya está limitado por el tope de cada emisor. */
  burst(kind: 'sparks' | 'fire' | 'smoke' | 'arcane' | 'ice' | 'dust' | 'trail', x: number, y: number, n: number, angleDeg?: number, spread = 360, tint?: number | number[]): void {
    const e = { sparks: this.sparks, fire: this.fire, smoke: this.smoke, arcane: this.arcane, ice: this.iceE, dust: this.dust, trail: this.trail }[kind];
    e.setEmitterAngle(angleDeg === undefined ? { min: 0, max: 360 } : { min: angleDeg - spread / 2, max: angleDeg + spread / 2 });
    if (tint !== undefined) e.setParticleTint(tint as number);
    const k = settings.particles * (settings.quality === 'low' ? 0.5 : settings.quality === 'medium' ? 0.8 : 1) * (settings.reduceEffects ? 0.4 : 1);
    e.explode(Math.max(1, Math.round(Math.min(n, 40) * k)), x, y);
  }

  shockwave(x: number, y: number, radius: number, color: number, dur = 0.45, alpha = 0.9): void {
    const p = this.take(this.rings); if (!p) return;
    const im = p.obj.setVisible(true).setPosition(x, y).setTint(color).setAlpha(alpha).setScale(0.05);
    this.scene.tweens.add({ targets: im, scale: (radius * 2) / 256 * 1.1, alpha: 0, duration: dur * 1000, ease: 'Cubic.easeOut', onComplete: () => { im.setVisible(false); p.busy = false; } });
  }
  /** `shape` (piloto): `sy` = grosor relativo (negativo = arco invertido) y `rot` = giro extra en radianes; sin él, el comportamiento de siempre. */
  slash(x: number, y: number, angle: number, radius: number, color: number, dur = 0.22, shape?: { sy?: number; rot?: number }): void {
    const p = this.take(this.slashes); if (!p) return;
    if (shape) {
      const sy = shape.sy ?? 1, k0 = radius / 100 * 0.7, k1 = radius / 100 * 1.05;
      const im = p.obj.setVisible(true).setPosition(x, y).setRotation(angle + (shape.rot ?? 0)).setTint(color).setAlpha(0.95).setScale(k0, k0 * sy);
      this.scene.tweens.add({ targets: im, scaleX: k1, scaleY: k1 * sy, alpha: 0, duration: dur * 1000, ease: 'Quad.easeOut', onComplete: () => { im.setVisible(false); p.busy = false; } });
      return;
    }
    const im = p.obj.setVisible(true).setPosition(x, y).setRotation(angle).setTint(color).setAlpha(0.95).setScale(radius / 100 * 0.7);
    this.scene.tweens.add({ targets: im, scale: radius / 100 * 1.05, alpha: 0, duration: dur * 1000, ease: 'Quad.easeOut', onComplete: () => { im.setVisible(false); p.busy = false; } });
  }
  /**
   * Explosión de sprite (v0.10): fireball / arcane_orb / frost_nova / ring del atlas de VFX, de `size` px de diámetro; crece y se desvanece (ADD).
   * Es sólo presentación: no afecta a la simulación. Si el atlas no está cargado no hace nada (los efectos de partículas ya cubren el impacto).
   */
  blast(frame: 'fireball' | 'arcane_orb' | 'frost_nova' | 'ring', x: number, y: number, size: number, dur = 0.38, tint?: number, spin = 40): void {
    if (!fxReady(this.scene) || settings.reduceEffects) return;
    const p = this.take(this.blasts); if (!p) return;
    const base = frame === 'frost_nova' || frame === 'ring' ? 256 : 128;
    const im = p.obj.setTexture(fxTex(this.scene, frame).key, frame).setVisible(true).setPosition(x, y).setAlpha(0.95).setScale(size / base * 0.35).setAngle(Math.random() * 360);
    if (tint === undefined) im.clearTint(); else im.setTint(tint);
    this.scene.tweens.add({ targets: im, scale: size / base, alpha: 0, angle: im.angle + spin, duration: dur * 1000, ease: 'Cubic.easeOut', onComplete: () => { im.setVisible(false); p.busy = false; } });
  }
  flare(x: number, y: number, size: number, color: number, dur = 0.25, alpha = 0.55): void {
    const p = this.take(this.glows); if (!p) return;
    const im = p.obj.setVisible(true).setPosition(x, y).setTint(color).setAlpha(alpha).setScale(size / 128 * 0.4);
    this.scene.tweens.add({ targets: im, scale: size / 128, alpha: 0, duration: dur * 1000, ease: 'Quad.easeOut', onComplete: () => { im.setVisible(false); p.busy = false; } });
  }
  floatText(x: number, y: number, text: string, color: string, size = 22, rise = 46, dur = 0.9): void {
    const p = this.take(this.texts); if (!p) return;
    const t = p.obj.setVisible(true).setText(text).setColor(color).setFontSize(size).setPosition(x + (Math.random() - 0.5) * 18, y).setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 110, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: t, y: y - rise, alpha: 0, delay: dur * 380, duration: dur * 620, ease: 'Quad.easeIn', onComplete: () => { t.setVisible(false); p.busy = false; } });
  }
  damageNumber(x: number, y: number, amount: number, mitigated: number, absorbed: number): void {
    if (!settings.damageNumbers) return;
    if (amount <= 0 && absorbed > 0) { this.floatText(x, y - 30, t('fx.absorbed', { n: Math.round(absorbed) }), '#b8a8ff', 20); return; }
    const a = Math.round(amount);
    if (a <= 0) return;
    const big = a >= 100;
    this.floatText(x, y - 34, String(a), big ? '#ffb43a' : mitigated > 0 ? '#c8d4e6' : '#ffffff', big ? 36 : a >= 60 ? 28 : 23, big ? 62 : 46);
  }
  shake(intensity: number, ms: number): void { if (settings.shake && !settings.reduceEffects) this.scene.cameras.main.shake(ms, intensity, true); }
  flashScreen(color: number, alpha: number, ms: number): void {
    if (!settings.flashes || settings.reduceEffects) return;
    this.overlay.setFillStyle(color, 1).setAlpha(Math.min(alpha, 0.28));
    this.scene.tweens.killTweensOf(this.overlay);
    this.scene.tweens.add({ targets: this.overlay, alpha: 0, duration: ms });
  }
  /** Pausa de impacto: sólo ralentiza lo que se ve (animaciones y partículas), nunca la simulación. */
  hitPause(ms: number): void {
    if (!settings.hitPause || settings.reduceEffects) return;
    this.hitStop = Math.max(this.hitStop, ms / 1000);
  }

  // ------------------------------------------------------------------ por fotograma

  update(dt: number): number {
    this.time += dt;
    this.hitStop = Math.max(0, this.hitStop - dt);
    this.animScale = this.hitStop > 0 ? 0.12 : 1;
    for (const e of [this.sparks, this.fire, this.smoke, this.arcane, this.iceE, this.trail, this.dust]) e.timeScale = this.animScale;
    return dt * this.animScale;
  }

  /** Indicadores en el suelo: preparaciones largas y zonas marcadas. Se redibuja entero cada fotograma. */
  drawGround(m: Match): void {
    const g = this.ground; g.clear();
    for (const f of m.fighters) {
      const c = f.cast;
      if (!c || f.dead) continue;
      const def = c.def, p = Math.min(1, c.t / c.total);
      if (def.kind === 'fury') {
        const r = def.radius!;
        g.fillStyle(0xff2a1a, 0.08 + 0.2 * p); g.fillCircle(f.x, f.y, r);
        g.fillStyle(0xff7a2a, 0.22 + 0.25 * p); g.fillCircle(f.x, f.y, r * p);
        g.lineStyle(4, 0xffd36a, 0.9); g.strokeCircle(f.x, f.y, r);
        g.lineStyle(2, 0xffffff, 0.6 * p); g.strokeCircle(f.x, f.y, r * p);
      } else if (def.kind === 'nova') {
        g.lineStyle(3, 0x9ce4ff, 0.4 + 0.5 * p); g.strokeCircle(f.x, f.y, def.radius! * (0.4 + 0.6 * p));
      } else if (def.kind === 'melee' && def.windup >= 0.2) {
        const a0 = f.aim - (def.arcDeg! * Math.PI) / 360, a1 = f.aim + (def.arcDeg! * Math.PI) / 360;
        const r = def.range! + 18;
        g.fillStyle(def.stun ? 0xffe680 : 0xff7a3a, 0.1 + 0.22 * p);
        g.slice(f.x, f.y, r, a0, a1, false); g.fillPath();
        g.lineStyle(2, def.stun ? 0xffe680 : 0xffa060, 0.5 + 0.4 * p); g.beginPath(); g.arc(f.x, f.y, r, a0, a1, false); g.strokePath();
      } else if (def.kind === 'projectile' && def.windup >= 0.5) {
        // línea de puntería tenue de la bola de fuego
        g.lineStyle(2, 0xff8a2a, 0.25 + 0.3 * p);
        g.lineBetween(f.x, f.y, f.x + Math.cos(f.aim) * 160, f.y + Math.sin(f.aim) * 160);
      }
    }
    for (const z of m.zones) {
      const p = Math.min(1, z.t / z.delay), pulse = 0.5 + 0.5 * Math.sin(this.time * (8 + 12 * p));
      if (z.kind === 'rain') { this.drawRain(g, z, p, pulse); continue; }
      g.fillStyle(0x7a2aff, 0.1 + 0.12 * pulse); g.fillCircle(z.x, z.y, z.r);
      g.fillStyle(0xff7a2a, 0.12 + 0.3 * p); g.fillCircle(z.x, z.y, z.r * p);
      g.lineStyle(4, 0xffb35a, 0.5 + 0.5 * p); g.strokeCircle(z.x, z.y, z.r);
      g.lineStyle(2, 0xc9a4ff, 0.8); g.strokeCircle(z.x, z.y, z.r * 0.62);
      for (let i = 0; i < 6; i++) {
        const a = this.time * 1.6 + (i * Math.PI) / 3;
        g.lineStyle(2, 0xffe0a0, 0.55); g.lineBetween(z.x + Math.cos(a) * z.r * 0.7, z.y + Math.sin(a) * z.r * 0.7, z.x + Math.cos(a) * z.r * 0.98, z.y + Math.sin(a) * z.r * 0.98);
      }
      if (Math.random() < 0.35) this.burst('arcane', z.x + (Math.random() - 0.5) * z.r, z.y + (Math.random() - 0.5) * z.r, 1);
    }
    // marcador de la Emboscada mortal: se ve desde que empieza la preparación (se puede salir de él)
    for (const f of m.fighters) {
      const c = f.cast; if (!c || f.dead || c.def.kind !== 'ambush') continue;
      const p = Math.min(1, c.t / c.total), r = c.def.radius!;
      g.fillStyle(0x3aff3a, 0.08 + 0.14 * p); g.fillCircle(c.tx, c.ty, r);
      g.lineStyle(3, 0x9aff6a, 0.6 + 0.4 * p); g.strokeCircle(c.tx, c.ty, r);
      g.lineStyle(2, 0xffffff, 0.8 * p); g.strokeCircle(c.tx, c.ty, r * (1 - 0.8 * p));
      g.lineStyle(2, 0x9aff6a, 0.7); g.lineBetween(c.tx - r * 0.3, c.ty, c.tx + r * 0.3, c.ty); g.lineBetween(c.tx, c.ty - r * 0.3, c.tx, c.ty + r * 0.3);
    }
    this.drawTraps(g, m);
    this.drawSmokes(g, m);
  }

  /** Lluvia de flechas: aviso (círculo que se llena), luego oleadas con flechas cayendo dentro de la zona. */
  private drawRain(g: Phaser.GameObjects.Graphics, z: Match['zones'][number], p: number, pulse: number): void {
    const live = z.t >= z.delay;
    g.fillStyle(0xffc040, live ? 0.14 + 0.08 * pulse : 0.07 + 0.1 * pulse); g.fillCircle(z.x, z.y, z.r);
    if (!live) { g.fillStyle(0xffd860, 0.1 + 0.25 * p); g.fillCircle(z.x, z.y, z.r * p); }
    g.lineStyle(4, live ? 0xff9a3a : 0xffe080, 0.55 + 0.45 * p); g.strokeCircle(z.x, z.y, z.r);
    g.lineStyle(2, 0xffffff, 0.45); g.strokeCircle(z.x, z.y, z.r * 0.6);
    // puntas de flecha apuntando al centro
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + this.time * 0.6, rr = z.r * 0.9;
      const x = z.x + Math.cos(a) * rr, y = z.y + Math.sin(a) * rr;
      g.fillStyle(0xffe9a0, 0.7); g.fillTriangle(x + Math.cos(a + Math.PI) * 10, y + Math.sin(a + Math.PI) * 10, x + Math.cos(a + 1.9) * 6, y + Math.sin(a + 1.9) * 6, x + Math.cos(a - 1.9) * 6, y + Math.sin(a - 1.9) * 6);
    }
    if (live) {
      // flechas cayendo (posiciones pseudoaleatorias que cambian a ~20 Hz; sólo visual)
      const seed = Math.floor(this.time * 20);
      for (let i = 0; i < 12; i++) {
        const h = Math.sin((seed * 12.9898 + i * 78.233 + z.id * 3.7) * 43758.5453) * 0.5 + 0.5, h2 = Math.sin((seed * 4.1414 + i * 9.13 + z.id) * 24634.6345) * 0.5 + 0.5;
        const a = h * Math.PI * 2, d = Math.sqrt(h2) * z.r * 0.95, x = z.x + Math.cos(a) * d, y = z.y + Math.sin(a) * d * 0.9;
        g.lineStyle(2, 0xfff0b0, 0.8); g.lineBetween(x - 2, y - 46, x, y); g.fillStyle(0xffffff, 0.9); g.fillCircle(x, y, 2);
      }
    }
  }

  /** Trampas: disco con dientes. Mientras se arman están tenues; armadas, laten en el color del veneno. */
  private drawTraps(g: Phaser.GameObjects.Graphics, m: Match): void {
    for (const t of m.traps) {
      const armed = t.arm <= 0, a = armed ? 0.95 : 0.35 + 0.3 * Math.sin(this.time * 14), pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
      g.fillStyle(0x1a2210, 0.55 * a); g.fillEllipse(t.x, t.y, t.r * 2, t.r * 1.5);
      g.lineStyle(3, armed ? 0x7aff3a : 0xd8d8b8, a); g.strokeEllipse(t.x, t.y, t.r * 2, t.r * 1.5);
      for (let i = 0; i < 8; i++) {
        const an = (i / 8) * Math.PI * 2 + 0.2, x = t.x + Math.cos(an) * t.r * 0.95, y = t.y + Math.sin(an) * t.r * 0.72;
        g.fillStyle(armed ? 0xe8f0d0 : 0xb8b8a0, a); g.fillTriangle(x + Math.cos(an + 1.57) * 4, y + Math.sin(an + 1.57) * 3, x + Math.cos(an - 1.57) * 4, y + Math.sin(an - 1.57) * 3, x - Math.cos(an) * 7, y - Math.sin(an) * 5);
      }
      g.fillStyle(0x7aff3a, (armed ? 0.5 + 0.4 * pulse : 0.25) * a); g.fillCircle(t.x, t.y, 5 + 2 * pulse);
      if (t.life < 2.5) { g.lineStyle(2, 0xffe080, 0.5 + 0.4 * Math.sin(this.time * 20)); g.strokeEllipse(t.x, t.y, t.r * 2.3, t.r * 1.8); } // a punto de desaparecer
    }
  }

  /** Nubes de humo: cubren el suelo y se desvanecen en el último medio segundo. */
  private drawSmokes(g: Phaser.GameObjects.Graphics, m: Match): void {
    for (const sm of m.smokes) {
      const left = sm.dur - sm.t, fade = Math.min(1, left / 0.5, sm.t / 0.15 + 0.2), choke = sm.kind === 'choke';
      const col = choke ? 0x6a8a58 : 0x9aa8a0, edge = choke ? 0xb0e890 : 0xd8e4dc;
      g.fillStyle(col, 0.3 * fade); g.fillEllipse(sm.x, sm.y, sm.r * 2, sm.r * 1.7);
      for (let i = 0; i < 9; i++) {
        const an = this.time * (i % 2 ? 0.5 : -0.4) + (i * Math.PI * 2) / 9, rr = sm.r * (0.35 + 0.4 * ((i * 37) % 10) / 10);
        g.fillStyle(col, 0.34 * fade); g.fillCircle(sm.x + Math.cos(an) * rr, sm.y + Math.sin(an) * rr * 0.85 - 6, sm.r * 0.34);
      }
      g.lineStyle(2, edge, 0.4 * fade); g.strokeEllipse(sm.x, sm.y, sm.r * 2, sm.r * 1.7);
    }
  }

  /** Proyectiles: se crean y destruyen siguiendo la lista de la simulación. */
  syncProjectiles(m: Match, dt: number, alpha: number): void {
    const alive = new Set<number>();
    for (const p of m.projectiles) {
      alive.add(p.id);
      let v = this.projViews.get(p.id);
      const arrow = p.fx.startsWith('arrow'), dagger = p.fx === 'dagger';
      if (!v) {
        const G = fxTex(this.scene, 'glow'), BODY = fxTex(this.scene, arrow ? 'arrow' : 'dagger');
        // bola de fuego y proyectil arcano usan su sprite propio (el núcleo ya no es sólo un brillo); flechas y dagas, su imagen
        const CORE = p.fx === 'fire' ? fxTex(this.scene, 'fireball') : arrow || dagger ? G : fxTex(this.scene, 'arcane_orb');
        const core = this.scene.add.image(p.x, p.y, CORE.key, CORE.frame).setBlendMode(BLEND_ADD).setDepth(9300);
        const halo = this.scene.add.image(p.x, p.y, G.key, G.frame).setBlendMode(BLEND_ADD).setDepth(9290);
        const body = arrow || dagger ? this.scene.add.image(p.x, p.y, BODY.key, BODY.frame).setDepth(9310) : undefined;
        v = { core, halo, body, fx: p.fx, t: 0 };
        this.projViews.set(p.id, v);
      }
      v.t += dt;
      const x = p.x - p.vx * (1 / 60) * (1 - alpha), y = p.y - p.vy * (1 / 60) * (1 - alpha) - 34;
      if (v.body) {
        const col = p.fx === 'arrowPierce' ? 0xffd040 : p.fx === 'arrowSnare' ? 0x9ce4ff : p.fx === 'dagger' ? 0x9aff6a : 0xfff0c0;
        v.body.setPosition(x, y).setRotation(dagger ? v.t * 22 : Math.atan2(p.vy, p.vx)).setScale(p.fx === 'arrowPierce' ? 1.25 : 1);
        v.core.setPosition(x, y).setTint(0xffffff).setScale(0.12);
        v.halo.setPosition(x, y).setTint(col).setScale(p.fx === 'arrowPierce' ? 0.7 : 0.45).setAlpha(0.5);
        if (p.fx !== 'arrow' && Math.random() < 0.7) this.burst('trail', x - Math.cos(Math.atan2(p.vy, p.vx)) * 14, y - Math.sin(Math.atan2(p.vy, p.vx)) * 14, 1, undefined, 360, col);
        continue;
      }
      const fire = p.fx === 'fire', spr = fxReady(this.scene);
      if (spr) {
        // sprite animado: gira y «respira»; tamaño ligado al radio físico del proyectil (la bola de fuego mide ≈ 2,6 r; el orbe arcano ≈ 3 r)
        const px = p.r * (fire ? 2.7 : 3.2), k = px / 128 * (1 + Math.sin(v.t * 30) * 0.07);
        v.core.setPosition(x, y).clearTint(); v.core.setScale(k).setAngle(v.t * (fire ? 260 : 340));
      } else v.core.setPosition(x, y).setTint(fire ? 0xfff2b0 : 0xffffff).setScale((fire ? 0.34 : 0.22) * (1 + Math.sin(v.t * 30) * 0.08));
      v.halo.setPosition(x, y).setTint(fire ? 0xff6a14 : 0x7fb4ff).setScale(fire ? 0.95 : 0.6).setAlpha(fire ? 0.42 : 0.55);
      if (fire) { this.burst('fire', x, y, 1); if (Math.random() < 0.5) this.burst('smoke', x, y, 1); } else this.burst('arcane', x, y, 1);
    }
    for (const [id, v] of this.projViews) {
      if (!alive.has(id)) { v.core.destroy(); v.halo.destroy(); v.body?.destroy(); this.projViews.delete(id); }
    }
  }

  clear(): void {
    for (const v of this.projViews.values()) { v.core.destroy(); v.halo.destroy(); v.body?.destroy(); }
    this.projViews.clear();
    this.ground.clear();
    this.scene.tweens.killTweensOf(this.overlay); this.overlay.setAlpha(0);
  }
}
