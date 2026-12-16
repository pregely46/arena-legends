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
  /** true: cuerpo sin capa/arma/escudo (v0.7); esas piezas vienen como capas aparte */
  layered?: boolean;
  atlases: string[];
  anims: Record<string, PackAnim>;
  /** "anim/dir/i" → [atlas, x, y, w, h, offsetX, offsetY] (recorte dentro de la celda) */
  frames: Record<string, [number, number, number, number, number, number, number]>;
  /** "anim" → [dir][i] → [puntaX, puntaY, manoX, manoY] relativos a los pies, en píxeles de celda sin escalar */
  tips: Record<string, number[][][]>;
  source: { model: string; attach: string[]; animations: string[] };
}
/** Capa de equipamiento horneada aparte del cuerpo (v0.7): capa, arma, escudo… Mismo encuadre y ancla que el cuerpo; sólo trae los cuadros con píxeles. */
export interface LayerManifest {
  id: string; slot: string; order: number; backOrder: number; cell: number; anchor: [number, number]; scale: number;
  atlases: string[];
  frames: Record<string, [number, number, number, number, number, number, number]>;
  /** recorte del retrato dentro de la celda del retrato: [x, y, ancho, alto] (null: la capa no aparece en el busto) */
  portrait?: [number, number, number, number] | null;
}
export interface LayerData { manifest: LayerManifest; atlases: string[]; portrait?: string }
export interface PackData { manifest: PackManifest; atlases: string[]; portrait?: string; layers?: Record<string, LayerData> }

export interface LoadedLayer { id: string; slot: string; order: number; backOrder: number; m: LayerManifest; texKeys: string[] }

export interface LoadedPack {
  id: string; m: PackManifest;
  /** anchor ya multiplicado por la escala de horneado */
  ax: number; ay: number;
  texKeys: string[];
  /** nombre de cuadro de Phaser → [índice de atlas] */
  texOf: Map<string, number>;
  /** capas de equipamiento cargadas (sólo las que usan los luchadores en pantalla) */
  layers: Map<string, LoadedLayer>;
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
    packs.set(cls, { id: cls, m, ax: m.anchor[0] * m.scale, ay: m.anchor[1] * m.scale, texKeys, texOf, layers: new Map() });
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
    if (RESIDENT.includes(cls)) { await registerPack(scene, cls, d); await ensureLayers(scene, cls, []); }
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
    if (packs.has(id)) await ensureLayers(scene, id, []);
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
  for (const l of p.layers.values()) for (const k of l.texKeys) if (scene.textures.exists(k)) scene.textures.remove(k);
  for (const k of p.texKeys) if (scene.textures.exists(k)) scene.textures.remove(k);
  packs.delete(cls);
}

// ------------------------------------------------------------------ capas de equipamiento (v0.7)
/** ¿El paquete de la clase trae capas (cuerpo sin arma/capa) o es un atlas completo (legado)? */
export function isLayered(cls: string): boolean { return packs.get(cls)?.m.layered === true; }
export function bundledLayerIds(cls: string): string[] { const all = typeof __SPRITE_PACKS__ !== 'undefined' ? __SPRITE_PACKS__ : undefined; return Object.keys(all?.[cls]?.layers ?? {}); }
export function bundledLayerInfo(cls: string, id: string): { slot: string; order: number } | undefined {
  const all = typeof __SPRITE_PACKS__ !== 'undefined' ? __SPRITE_PACKS__ : undefined; const m = all?.[cls]?.layers?.[id]?.manifest; return m ? { slot: m.slot, order: m.order } : undefined;
}
export function layerOf(cls: string, id: string): LoadedLayer | undefined { return packs.get(cls)?.layers.get(id); }

async function registerLayer(scene: Phaser.Scene, cls: string, p: LoadedPack, id: string, d: LayerData): Promise<boolean> {
  try {
    const m = d.manifest; const texKeys: string[] = [];
    for (let i = 0; i < d.atlases.length; i++) {
      const key = `px_${cls}_L_${id}_${i}`;
      if (scene.textures.exists(key)) scene.textures.remove(key);
      const tex = scene.textures.addImage(key, await loadImage(d.atlases[i]));
      if (!tex) return false;
      texKeys.push(key);
    }
    for (const [name, f] of Object.entries(m.frames)) scene.textures.get(texKeys[f[0]]).add(name, 0, f[1], f[2], f[3], f[4]);
    p.layers.set(id, { id, slot: m.slot, order: m.order, backOrder: m.backOrder, m, texKeys });
    return true;
  } catch (e) { console.warn('capa no disponible', cls, id, e); return false; }
}

const layerJobs = new Map<string, Promise<boolean>>();
/** Capas que siempre deben estar cargadas para una clase (las del equipamiento actual del jugador); lo fija looksRuntime. */
let layerResolver: (cls: string) => readonly string[] = () => [];
export function setLayerResolver(fn: (cls: string) => readonly string[]): void { layerResolver = fn; }
/**
 * Garantiza que las capas `ids` de la clase estén cargadas y libera las demás de esa clase (la memoria de texturas sigue acotada:
 * sólo viven las capas de lo que se está mostrando). Las capas inexistentes se ignoran (la apariencia cae al cuerpo base).
 */
export async function ensureLayers(scene: Phaser.Scene, cls: string, ids: readonly string[]): Promise<boolean> {
  const p = packs.get(cls); const all = typeof __SPRITE_PACKS__ !== 'undefined' ? __SPRITE_PACKS__ : undefined; const ld = all?.[cls]?.layers;
  if (!p || !ld) return true;
  let ok = true;
  ids = [...new Set([...ids, ...layerResolver(cls)])];
  for (const id of ids) {
    if (p.layers.has(id) || !ld[id]) continue;
    const jk = `${cls}/${id}`; let job = layerJobs.get(jk);
    if (!job) { job = registerLayer(scene, cls, p, id, ld[id]).finally(() => layerJobs.delete(jk)); layerJobs.set(jk, job); }
    if (!(await job)) ok = false;
  }
  for (const [id, l] of [...p.layers]) if (!ids.includes(id)) { for (const k of l.texKeys) if (scene.textures.exists(k)) scene.textures.remove(k); p.layers.delete(id); }
  return ok;
}

/** Imagen (data URL) y recorte del retrato de una capa, para componer el busto del personaje equipado. */
export function layerPortrait(cls: string, id: string): { src: string; box: [number, number, number, number] } | undefined {
  const all = typeof __SPRITE_PACKS__ !== 'undefined' ? __SPRITE_PACKS__ : undefined; const d = all?.[cls]?.layers?.[id];
  return d?.portrait && d.manifest.portrait ? { src: d.portrait, box: d.manifest.portrait } : undefined;
}
export function bodyPortraitSrc(cls: string): string | undefined { const all = typeof __SPRITE_PACKS__ !== 'undefined' ? __SPRITE_PACKS__ : undefined; return all?.[cls]?.portrait; }
export { loadImage };
/** Datos incrustados de un paquete (para generar vistas previas sin pasar por las texturas de Phaser). */
export function bundledPack(cls: string): PackData | undefined { const all = typeof __SPRITE_PACKS__ !== 'undefined' ? __SPRITE_PACKS__ : undefined; return all?.[cls]; }

/** ¿Están cargadas todas las capas pedidas de la clase? (para decidir si hay que pasar por la carga a demanda) */
export function layersReady(cls: string, ids: readonly string[]): boolean { const p = packs.get(cls); return !p || !p.m.layered || ids.every(id => p.layers.has(id) || !bundledLayerIds(cls).includes(id)); }
