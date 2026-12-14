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

/** Identificadores de los paquetes incluidos en el HTML. */
export function bundledIds(): string[] { return typeof __SPRITE_PACKS__ !== 'undefined' && __SPRITE_PACKS__ ? Object.keys(__SPRITE_PACKS__) : []; }

/** Siempre residentes: el menú y el arte de respaldo los usan (los demás se cargan a demanda). */
export const RESIDENT: readonly string[] = ['warrior', 'mage'];
/** Máximo de paquetes no residentes cargados a la vez: acota la memoria de texturas (≈16–20 MB cada uno). */
const MAX_EXTRA = 2;

/** Registra sólo el retrato de un paquete (barato: una imagen pequeña). */
async function registerPortrait(scene: Phaser.Scene, cls: string, src: string): Promise<void> {
  const pk = `px_${cls}_portrait`; if (scene.textures.exists(pk)) return;
  try { scene.textures.addImage(pk, await loadImage(src)); } catch (e) { console.warn('retrato no disponible', cls, e); }
}

/** Arranque: paquetes residentes completos y retratos de todos. */
export async function loadBundledPacks(scene: Phaser.Scene): Promise<void> {
  const all = typeof __SPRITE_PACKS__ !== 'undefined' ? __SPRITE_PACKS__ : undefined;
  if (!all) return;
  for (const [cls, d] of Object.entries(all)) {
    if (RESIDENT.includes(cls)) await registerPack(scene, cls, d);
    else if (d.portrait) await registerPortrait(scene, cls, d.portrait);
  }
}

/** Orden de uso (el más reciente al final) de los paquetes no residentes cargados. */
const lru: string[] = [];
const inflight = new Map<string, Promise<boolean>>();

/**
 * Garantiza que los paquetes de `ids` estén cargados (los carga a demanda desde los datos incrustados) y descarta
 * los no residentes sobrantes, dejando como máximo MAX_EXTRA además de los residentes. Los de `ids` nunca se descartan.
 * Devuelve false si algún paquete pedido no se pudo cargar (el juego cae al arte procedural).
 */
export async function ensurePacks(scene: Phaser.Scene, ids: readonly string[]): Promise<boolean> {
  const all = typeof __SPRITE_PACKS__ !== 'undefined' ? __SPRITE_PACKS__ : undefined;
  let ok = true;
  for (const id of ids) {
    if (packs.has(id)) { const k = lru.indexOf(id); if (k >= 0) { lru.splice(k, 1); lru.push(id); } continue; }
    const d = all?.[id];
    if (!d) continue; // sin datos: arte procedural, no es un error
    // dos pedidos simultáneos del mismo paquete comparten la misma carga (evita registrar la textura dos veces)
    let job = inflight.get(id);
    if (!job) { job = registerPack(scene, id, d).finally(() => inflight.delete(id)); inflight.set(id, job); }
    if (await job) { if (!RESIDENT.includes(id) && !lru.includes(id)) lru.push(id); } else ok = false;
  }
  // descarta los menos recientes que no se piden ahora
  while (lru.length > MAX_EXTRA) {
    const victim = lru.find(id => !ids.includes(id));
    if (!victim) break;
    lru.splice(lru.indexOf(victim), 1); unloadPack(scene, victim);
  }
  return ok;
}

/** Libera las texturas de un paquete (para las pruebas de estabilidad). */
export function unloadPack(scene: Phaser.Scene, cls: string): void {
  const p = packs.get(cls); if (!p) return;
  for (const k of p.texKeys) if (scene.textures.exists(k)) scene.textures.remove(k);
  packs.delete(cls);
}
