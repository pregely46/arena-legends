import Phaser from 'phaser';
import type { ClassId } from '../meta/profile';
import type { TeamId } from '../meta/types';
import type { BodyRecolor } from '../shop/looks';

/**
 * Identificación de equipos (v0.6). El jugador es AZUL y el rival ROJO, incluso en espejo (Guerrero contra Guerrero):
 *  · recoloreo selectivo en la GPU de la tela/armadura propia de cada clase (no un filtro sobre todo el sprite: piel, pelo,
 *    metal y armas conservan su color natural); sin duplicar atlas ni animaciones;
 *  · anillo bajo los pies con FORMA distinta (continuo y doble para el jugador; discontinuo con puntas para el rival);
 *  · marcador sobre la cabeza con forma distinta (▼ con «TÚ» / ◆ con «IA») y barra de vida con banda del color del equipo.
 * Nada depende sólo del color (accesibilidad). Los identificadores de equipo 2 y 3 están reservados para un futuro 2 contra 2.
 */
export interface TeamStyle { id: TeamId; key: 'blue' | 'red' | 'green' | 'gold'; hue: number; color: number; css: string; dark: number; ring: 'solid' | 'dashed' }
export const TEAMS: readonly TeamStyle[] = [
  { id: 0, key: 'blue', hue: 214, color: 0x3d8bff, css: '#7ab4ff', dark: 0x0c2450, ring: 'solid' },
  { id: 1, key: 'red', hue: 358, color: 0xff4a3a, css: '#ff8a7a', dark: 0x4a0e0a, ring: 'dashed' },
  { id: 2, key: 'green', hue: 130, color: 0x3ad66a, css: '#8ff0a8', dark: 0x0c3a1a, ring: 'solid' },
  { id: 3, key: 'gold', hue: 45, color: 0xffc83a, css: '#ffe08a', dark: 0x4a3606, ring: 'dashed' },
];
export const teamOf = (side: number): TeamStyle => TEAMS[side === 0 ? 0 : 1];

/**
 * Banda de color «propia del equipo» de cada clase: [tono central, semiancho, sat. mín., sat. máx., valor mín., sat. mínima de salida]
 * (tela de la capa, túnica o capucha). Se medió sobre los atlas reales de cada clase.
 */
export const TEAM_BANDS: Record<string, [number, number, number, number, number, number]> = {
  warrior: [350, 30, 0.45, 1, 0.18, 0],
  mage: [275, 52, 0.10, 1, 0.18, 0.55],
  assassin: [285, 32, 0.18, 1, 0.10, 0],
  archer: [205, 24, 0.35, 1, 0.18, 0],
  barbarian: [28, 22, 0.03, 0.30, 0.70, 0.55],
  rogue: [145, 34, 0.30, 1, 0.15, 0],
};

const FRAG = [
  '#define SHADER_NAME ARENA_TEAM_FS',
  '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
  'uniform sampler2D uMainSampler[%count%];',
  'uniform vec4 uBand; uniform vec4 uSV; uniform vec2 uOut; uniform vec4 uSkA; uniform vec4 uSkB; uniform vec4 uSkC;',
  'varying vec2 outTexCoord; varying float outTexId; varying float outTintEffect; varying vec4 outTint;',
  'vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1.0e-10; return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x); }',
  'vec3 hsv2rgb(vec3 c){ vec4 K=vec4(1.,2./3.,1./3.,3.); vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www); return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y); }',
  'void main () {',
  '    vec4 texture;',
  '    %forloop%',
  '    if (texture.a > 0.02) {',
  '        vec3 rgb = texture.rgb / texture.a;',
  '        vec3 hsv = rgb2hsv(rgb);',
  '        float h = hsv.x * 360.0;',
  '        float dh = abs(mod(h - uBand.x + 540.0, 360.0) - 180.0);',
  '        float w = (1.0 - smoothstep(uBand.y, uBand.y + 14.0, dh)) * smoothstep(uBand.z, uBand.z + 0.06, hsv.y) * (1.0 - smoothstep(uBand.w, uBand.w + 0.06, hsv.y)) * smoothstep(uSV.x, uSV.x + 0.06, hsv.z);',
  '        float ns = max(hsv.y, uOut.y);',
  '        vec3 nc = hsv2rgb(vec3(uOut.x / 360.0, ns, hsv.z));',
  '        vec3 base = rgb;',
  '        if (uSkC.w > 0.5) {',
  '            float dh2 = abs(mod(h - uSkA.x + 540.0, 360.0) - 180.0);',
  '            float w2 = (1.0 - smoothstep(uSkA.y, uSkA.y + 14.0, dh2)) * smoothstep(uSkA.z - 0.04, uSkA.z, hsv.y) * (1.0 - smoothstep(uSkA.w, uSkA.w + 0.04, hsv.y)) * smoothstep(uSkB.x - 0.05, uSkB.x, hsv.z) * (1.0 - smoothstep(uSkB.y, uSkB.y + 0.05, hsv.z));',
  '            float h2 = (uSkB.z >= 0.0 ? uSkB.z : h + uSkB.w) / 360.0;',
  '            vec3 sc = hsv2rgb(vec3(fract(h2), clamp(hsv.y * uSkC.x + uSkC.y, 0.0, 1.0), clamp(hsv.z * uSkC.z, 0.0, 1.0)));',
  '            base = mix(rgb, sc, w2 * (1.0 - w));',   // lo que ya es color de equipo no se toca: la identidad del equipo manda sobre la apariencia
  '        }',
  '        texture.rgb = mix(base, nc, w) * texture.a;',
  '    }',
  '    vec4 texel = vec4(outTint.bgr * outTint.a, outTint.a);',
  '    vec4 color = texture * texel;',
  '    if (outTintEffect == 1.0) { color.rgb = mix(texture.rgb, outTint.bgr * outTint.a, texture.a); }',
  '    else if (outTintEffect == 2.0) { color = texel; }',
  '    gl_FragColor = color;',
  '}',
].join('\n');

type MultiCtor = new (cfg: Record<string, unknown>) => Phaser.Renderer.WebGL.Pipelines.MultiPipeline;
export type { BodyRecolor };

let TeamPipelineClass: (new (game: Phaser.Game, band: number[], hue: number, rc?: BodyRecolor) => Phaser.Renderer.WebGL.Pipelines.MultiPipeline) | null = null;
function teamPipelineClass(): NonNullable<typeof TeamPipelineClass> {
  if (TeamPipelineClass) return TeamPipelineClass;
  const Base = Phaser.Renderer.WebGL.Pipelines.MultiPipeline as unknown as MultiCtor;
  class TeamPipeline extends Base {
    constructor(game: Phaser.Game, private band: number[], private hue: number, private rc?: BodyRecolor) { super({ game, fragShader: FRAG }); }
    override onActive(shader: Phaser.Renderer.WebGL.WebGLShader): void {
      super.onActive(shader);
      const b = this.band;
      this.set4f('uBand', b[0], b[1], b[2], b[3]);
      this.set4f('uSV', b[4], 0, 0, 0);
      this.set2f('uOut', this.hue, b[5]);
      const r = this.rc;
      this.set4f('uSkA', r ? r.hue[0] : 0, r ? r.hue[1] : 0, r ? r.sat[0] : 0, r ? r.sat[1] : 0);
      this.set4f('uSkB', r ? r.val[0] : 0, r ? r.val[1] : 0, r?.setHue ?? -1, r?.shiftHue ?? 0);
      this.set4f('uSkC', r?.satMul ?? 1, r?.satAdd ?? 0, r?.valMul ?? 1, r ? 1 : 0);
    }
  }
  TeamPipelineClass = TeamPipeline as unknown as typeof TeamPipelineClass;
  return TeamPipelineClass!;
}

/** Nombre de la canalización de color de equipo de una clase (la crea la primera vez). null si no hay WebGL o la clase no tiene banda. */
export function teamPipeline(game: Phaser.Game, cls: ClassId | string, hue: number, rc?: BodyRecolor, rcKey = '', noTeam = false): string | null {
  // noTeam: capa teñida por la apariencia (la banda de equipo se desactiva: su color lo decide la apariencia; el equipo se ve por anillo, marcador y barra)
  const band = noTeam ? [0, 0, 2, 3, 0, 0] : TEAM_BANDS[cls];
  const r = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  if (!band || !r || !r.pipelines || game.config.renderType === Phaser.CANVAS) return null;
  const key = `team_${cls}_${Math.round(hue)}${rc ? '_' + rcKey : ''}${noTeam ? '_nt' : ''}`;
  if (!r.pipelines.has(key)) {
    try { r.pipelines.add(key, new (teamPipelineClass())(game, band, hue, rc)); } catch { return null; }
  }
  return key;
}

// ------------------------------------------------------------------ marcas en el suelo y sobre la cabeza
export type RingStyle = 'plain' | 'runes' | 'embers' | 'crown' | 'frost' | 'thorns' | 'sun';
export interface MarkOpts { team: TeamStyle; label: string; ring?: RingStyle; big?: boolean; showLabel?: boolean }

/** Anillo bajo los pies + marcador sobre la cabeza de un luchador. Se mueve con `update`. */
export class TeamMarks {
  private ring: Phaser.GameObjects.Image;
  private mark: Phaser.GameObjects.Container;
  private lab: Phaser.GameObjects.Text;
  private t = 0;
  constructor(scene: Phaser.Scene, private o: MarkOpts, private headY: number, private radius = 46) {
    this.ring = scene.add.image(0, 0, this.ringTexture(scene)).setDepth(68);
    this.mark = scene.add.container(0, 0).setDepth(9500);
    const g = scene.add.graphics();
    const c = o.team.color, s = o.big ? 1.35 : 1;
    // jugador: triángulo hacia abajo (▼); rival: rombo (◆) con borde claro. Contorno oscuro para verse sobre cualquier fondo.
    if (o.team.ring === 'solid') {
      g.fillStyle(0x000000, 0.85); g.fillTriangle(-11 * s, -9 * s, 11 * s, -9 * s, 0, 8 * s);
      g.fillStyle(c, 1); g.fillTriangle(-8 * s, -6 * s, 8 * s, -6 * s, 0, 5 * s);
    } else {
      g.fillStyle(0x000000, 0.85); g.fillPoints([new Phaser.Geom.Point(0, -11 * s), new Phaser.Geom.Point(10 * s, 0), new Phaser.Geom.Point(0, 11 * s), new Phaser.Geom.Point(-10 * s, 0)], true);
      g.fillStyle(c, 1); g.fillPoints([new Phaser.Geom.Point(0, -8 * s), new Phaser.Geom.Point(7 * s, 0), new Phaser.Geom.Point(0, 8 * s), new Phaser.Geom.Point(-7 * s, 0)], true);
    }
    this.lab = scene.add.text(0, -16 * s, o.label, { fontFamily: 'Trebuchet MS, Verdana, sans-serif', fontSize: `${o.big ? 17 : 13}px`, fontStyle: 'bold', color: o.team.css, stroke: '#000', strokeThickness: 4, resolution: 2 }).setOrigin(0.5, 1);
    this.lab.setVisible(o.showLabel !== false);
    this.mark.add([g, this.lab]);
  }
  /** El anillo no cambia nunca: se dibuja UNA vez en una textura (y se reutiliza entre partidas). Un Graphics con ~400 comandos se vuelve a teselar en cada cuadro, que en móvil era lo más caro de la escena. */
  private ringTexture(scene: Phaser.Scene): string {
    const { team, ring = 'plain' } = this.o, key = `ring_${team.color}_${team.ring}_${ring}_${this.radius}`;
    if (scene.textures.exists(key)) return key;
    const R = Math.ceil(this.radius * 1.12 + 16), g = scene.add.graphics();
    g.translateCanvas(R, R); this.drawRing(g); g.generateTexture(key, R * 2, R * 2); g.destroy();
    return key;
  }
  private drawRing(g: Phaser.GameObjects.Graphics): void {
    const { team, ring = 'plain' } = this.o, r = this.radius, c = team.color;
    g.fillStyle(c, 0.16); g.fillEllipse(0, 0, r * 2, r * 0.84);
    if (team.ring === 'solid') {
      g.lineStyle(5, 0x000000, 0.55); g.strokeEllipse(0, 0, r * 2, r * 0.84);
      g.lineStyle(3, c, 0.95); g.strokeEllipse(0, 0, r * 2, r * 0.84);
      g.lineStyle(1.5, 0xffffff, 0.55); g.strokeEllipse(0, 0, r * 1.7, r * 0.7);
    } else {
      // discontinuo con puntas hacia afuera: se distingue del anillo del jugador aun sin ver el color
      const n = 14;
      g.lineStyle(5, 0x000000, 0.55); g.strokeEllipse(0, 0, r * 2, r * 0.84);
      g.lineStyle(3, c, 0.95);
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = a0 + (Math.PI * 2) / n * 0.55;
        g.beginPath(); g.arc(0, 0, r, a0, a1); g.strokePath();
      }
      g.fillStyle(c, 1);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.2; const x = Math.cos(a) * r, y = Math.sin(a) * r; g.fillTriangle(x + Math.cos(a) * 9, y + Math.sin(a) * 9, x - Math.sin(a) * 4, y + Math.cos(a) * 4, x + Math.sin(a) * 4, y - Math.cos(a) * 4); }
    }
    // adornos cosméticos del anillo (sólo del jugador): no cambian el color del equipo
    if (ring !== 'plain' && team.ring === 'solid') {
      g.fillStyle(0xffffff, 0.8); g.lineStyle(2, 0xffffff, 0.8);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, x = Math.cos(a) * r * 1.12, y = Math.sin(a) * r * 1.12 * 0.42;
        if (ring === 'runes') g.strokeRect(x - 3, y - 3, 6, 6);
        else if (ring === 'embers') g.fillCircle(x, y, 3);
        else if (ring === 'sun') { g.fillCircle(x, y, 3.5); g.lineBetween(x, y, x * 1.12, y * 1.12 + (y >= 0 ? 3 : -3)); }
        else if (ring === 'frost') { g.lineBetween(x - 4, y, x + 4, y); g.lineBetween(x, y - 4, x, y + 4); g.lineBetween(x - 3, y - 3, x + 3, y + 3); g.lineBetween(x - 3, y + 3, x + 3, y - 3); }
        else if (ring === 'thorns') g.fillTriangle(x - 3, y + 4, x + 3, y + 4, x + Math.cos((i / 8) * Math.PI * 2) * 4, y - 8);
        else g.fillTriangle(x - 4, y + 3, x + 4, y + 3, x, y - 5);
      }
    }
  }
  update(x: number, y: number, dt: number, dead = false): void {
    this.t += dt;
    this.ring.setPosition(x, y + 4).setAlpha(dead ? 0.25 : 0.85 + Math.sin(this.t * 3) * 0.12);
    this.mark.setPosition(x, y - this.headY - 18 + Math.sin(this.t * 4) * 2).setAlpha(dead ? 0 : 1);
  }
  setVisible(v: boolean): void { this.ring.setVisible(v); this.mark.setVisible(v); }
  setLabel(s: string): void { this.lab.setText(s); }
  destroy(): void { this.ring.destroy(); this.mark.destroy(); }
}
