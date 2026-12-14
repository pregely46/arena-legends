import Phaser from 'phaser';

/**
 * Paquetes de sprites generados por tools/sprites/bake_char.py (modelos 3D KayKit renderizados en 8 direcciones).
 * El HTML final trae los atlas WebP en base64 (los inserta scripts/build.cjs); aquí se cargan como texturas de Phaser
 * y se registran los cuadros uno por uno. Si no hay datos (p. ej. build sin sprites) el juego usa el arte procedural.
 */
export const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export interface PackAnim { frames: number; loop: boolean; dur: number; hitFrame: number | null }
export interface PackManifest {
  id: string; cell: number; anchor: [number, number]; scale: number; pxPerUnit: number; elevation: number;
  atlases: string[];
  anims: Record<string, PackAnim>;
  /** "anim/dir/i" → [atlas, x, y, w, h, offsetX, offsetY] (recorte dentro de la celda) */
  frames: Record<string, [number, number, number, number, number, number, number]>;
  /** "anim" → [dir][i] → [puntaX, puntaY, manoX, manoY] relativos a los pies, en píxeles de celda sin escalar */
  tips: Record<string, number[][][]>;
  source: { model: string; attach: string[]; animations: string[] };
}
export interface PackData { manifest: PackManifest; atlases: string[]; portrait?: string }

export interface LoadedPack {
  id: string; m: PackManifest;
  /** anchor ya multiplicado por la escala de horneado */
  ax: number; ay: number;
  texKeys: string[];
  /** nombre de cuadro de Phaser → [índice de atlas] */
  texOf: Map<string, number>;
}

declare const __SPRITE_PACKS__: Record<string, PackData> | undefined;
const packs = new Map<string, LoadedPack>();

export function packFor(cls: string): LoadedPack | undefined { return packs.get(cls); }
export function loadedPackIds(): string[] { return [...packs.keys()]; }
export function frameName(anim: string, dir: number, i: number): string { return `${anim}/${dir}/${i}`; }

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('no se pudo decodificar un atlas')); im.src = src; });
}

/** Registra un paquete en las texturas de Phaser. Devuelve false si algo falla (el juego sigue con el arte procedural). */
export async function registerPack(scene: Phaser.Scene, cls: string, data: PackData): Promise<boolean> {
  try {
    const m = data.manifest;
    const texKeys: string[] = [];
    for (let i = 0; i < data.atlases.length; i++) {
      const key = `px_${cls}_${i}`;
      if (scene.textures.exists(key)) scene.textures.remove(key);
      const img = await loadImage(data.atlases[i]);
      const tex = scene.textures.addImage(key, img);
      if (!tex) return false;
      texKeys.push(key);
    }
    if (data.portrait) {
      const pk = `px_${cls}_portrait`; if (scene.textures.exists(pk)) scene.textures.remove(pk);
      scene.textures.addImage(pk, await loadImage(data.portrait));
    }
    const texOf = new Map<string, number>();
    for (const [name, f] of Object.entries(m.frames)) {
      scene.textures.get(texKeys[f[0]]).add(name, 0, f[1], f[2], f[3], f[4]);
      texOf.set(name, f[0]);
    }
    packs.set(cls, { id: cls, m, ax: m.anchor[0] * m.scale, ay: m.anchor[1] * m.scale, texKeys, texOf });
    return true;
  } catch (e) {
    console.warn('sprites no disponibles para', cls, e);
    return false;
  }
}

/** Carga todos los paquetes incluidos en el HTML. */
export async function loadBundledPacks(scene: Phaser.Scene): Promise<void> {
  const all = typeof __SPRITE_PACKS__ !== 'undefined' ? __SPRITE_PACKS__ : undefined;
  if (!all) return;
  for (const [cls, d] of Object.entries(all)) await registerPack(scene, cls, d);
}

/** Libera las texturas de un paquete (para las pruebas de estabilidad). */
export function unloadPack(scene: Phaser.Scene, cls: string): void {
  const p = packs.get(cls); if (!p) return;
  for (const k of p.texKeys) if (scene.textures.exists(k)) scene.textures.remove(k);
  packs.delete(cls);
}
