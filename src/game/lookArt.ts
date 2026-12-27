import Phaser from 'phaser';
import type { ClassId } from '../meta/profile';
import { LAYER_SLOTS, ResolvedLook, TINTS } from '../shop/looks';
import { bundledPack, loadImage } from './spritePacks';
import { recolorImageData } from './recolor';
import { CLASS_COL, hexPoints } from './ui';

/**
 * Arte de vista previa del equipamiento (tienda, guardarropa, retratos del HUD y de resultados): se compone en un lienzo 2D a partir de
 * los mismos atlas que usa el combate (cuerpo + capas), con el mismo recoloreo (en CPU). No crea texturas de atlas en la GPU de Phaser:
 * las imágenes se decodifican de a una clase, se dibujan y se sueltan.
 */
const imgs = new Map<string, Promise<HTMLImageElement>>();
const img = (src: string): Promise<HTMLImageElement> => { let p = imgs.get(src); if (!p) { p = loadImage(src); imgs.set(src, p); } return p; };
/** Suelta las imágenes decodificadas (al salir de la tienda). */
export function clearArtCache(): void { imgs.clear(); }

type Frame = [number, number, number, number, number, number, number];
interface Piece { atlases: string[]; frames: Record<string, Frame>; order: number; tint?: string }
function cellCanvas(cell: number): HTMLCanvasElement { const c = document.createElement('canvas'); c.width = c.height = cell; return c; }
async function paint(cell: number, p: Piece, key: string): Promise<HTMLCanvasElement | null> {
  const f = p.frames[key]; if (!f) return null;
  const im = await img(p.atlases[f[0]]);
  const c = cellCanvas(cell), g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, f[1], f[2], f[3], f[4], f[5], f[6], f[3], f[4]);
  const rc = p.tint ? TINTS[p.tint] : undefined;
  if (rc) { const d = g.getImageData(0, 0, cell, cell); recolorImageData(d, rc); g.putImageData(d, 0, 0); }
  return c;
}
/** Un cuadro del luchador vestido con `look` (idle, dirección `dir`) como lienzo de la celda completa. */
export async function lookCell(look: ResolvedLook, dir = 4, anim = 'idle', frame = 0): Promise<HTMLCanvasElement | null> {
  const pk = bundledPack(look.cls); if (!pk) return null;
  const m = pk.manifest, cell = m.cell, key = `${anim}/${dir}/${frame}`;
  const body = await paint(cell, { atlases: pk.atlases, frames: m.frames, order: 0, tint: look.body }, key);
  if (!body) return null;
  const out = cellCanvas(cell), g = out.getContext('2d')!;
  g.drawImage(body, 0, 0);
  const back = dir === 0 || dir === 1 || dir === 7;
  const pieces = look.layers.map(l => ({ l, d: pk.layers?.[l.layer] })).filter(x => x.d).sort((a, b) => (back ? a.d!.manifest.backOrder - b.d!.manifest.backOrder : a.d!.manifest.order - b.d!.manifest.order));
  for (const { l, d } of pieces) { const c = await paint(cell, { atlases: d!.atlases, frames: d!.manifest.frames, order: 0, tint: l.tint }, key); if (c) g.drawImage(c, 0, 0); }
  return out;
}
/** Recorte alrededor del personaje (el mismo para todas las apariencias de una clase, para que midan lo mismo en las tarjetas). */
const cropCache = new Map<string, [number, number, number, number]>();
async function classCrop(cls: ClassId): Promise<[number, number, number, number]> {
  const hit = cropCache.get(cls); if (hit) return hit;
  const pk = bundledPack(cls)!, cell = pk.manifest.cell;
  const c = await paint(cell, { atlases: pk.atlases, frames: pk.manifest.frames, order: 0 }, 'idle/4/0');
  let x0 = cell, y0 = cell, x1 = 0, y1 = 0;
  if (c) { const d = c.getContext('2d')!.getImageData(0, 0, cell, cell).data; for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) if (d[(y * cell + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  const pad = 26, r: [number, number, number, number] = [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(cell, x1 + pad) - Math.max(0, x0 - pad), Math.min(cell, y1 + pad) - Math.max(0, y0 - pad)];
  cropCache.set(cls, r); return r;
}
/** Tarjeta de un aspecto/objeto: el luchador de cuerpo entero (de frente-diagonal) con ese equipamiento, recortado. */
export async function lookCard(look: ResolvedLook): Promise<HTMLCanvasElement | null> {
  const full = await lookCell(look, 3); if (!full) return null;
  const [x, y, w, h] = await classCrop(look.cls);
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.drawImage(full, x, y, w, h, 0, 0, w, h);
  return c;
}

/** Busto (192×192): cuerpo + recortes de las capas que aparecen en el retrato (p. ej. la capa), con el mismo recoloreo. */
async function bustCanvas(look: ResolvedLook): Promise<HTMLCanvasElement | null> {
  const pk = bundledPack(look.cls); if (!pk?.portrait) return null;
  const bi = await img(pk.portrait);
  const c = document.createElement('canvas'); c.width = bi.width; c.height = bi.height;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(bi, 0, 0);
  const rc = look.body ? TINTS[look.body] : undefined;
  if (rc) { const d = g.getImageData(0, 0, c.width, c.height); recolorImageData(d, rc); g.putImageData(d, 0, 0); }
  for (const slot of LAYER_SLOTS) {
    const l = look.layers.find(x => x.slot === slot); const d = l && pk.layers?.[l.layer]; const box = d && d.manifest.portrait;
    if (!d || !box || !d.portrait) continue;
    const li = await img(d.portrait);
    const t = document.createElement('canvas'); t.width = li.width; t.height = li.height; const tg = t.getContext('2d', { willReadFrequently: true })!; tg.drawImage(li, 0, 0);
    const lrc = l!.tint ? TINTS[l!.tint] : undefined;
    if (lrc) { const dd = tg.getImageData(0, 0, t.width, t.height); recolorImageData(dd, lrc); tg.putImageData(dd, 0, 0); }
    g.drawImage(t, box[0], box[1]);
  }
  return c;
}

export const lookPortraitKey = (look: ResolvedLook): string => `portL_${look.key}`;
/** Retrato hexagonal del luchador con su equipamiento (mismo marco que los retratos de clase). Devuelve la clave de la textura. */
const portraitJobs = new Map<string, Promise<string | null>>();
/** Un retrato por apariencia: si se pide dos veces a la vez (p. ej. un espejo online con el mismo aspecto) comparten el trabajo. */
export function makeLookPortrait(scene: Phaser.Scene, look: ResolvedLook): Promise<string | null> {
  const key = lookPortraitKey(look);
  if (scene.textures.exists(key)) return Promise.resolve(key);
  let job = portraitJobs.get(key);
  if (!job) { job = buildLookPortrait(scene, look).finally(() => portraitJobs.delete(key)); portraitJobs.set(key, job); }
  return job;
}
async function buildLookPortrait(scene: Phaser.Scene, look: ResolvedLook): Promise<string | null> {
  const key = lookPortraitKey(look); if (scene.textures.exists(key)) return key;
  const bust = await bustCanvas(look); if (!bust) return null;
  const src = `${key}_src`; if (scene.textures.exists(src)) scene.textures.remove(src);
  scene.textures.addCanvas(src, bust);
  const cls = look.cls, SIZE = 96, C = SIZE / 2, col = CLASS_COL[cls];
  const rt = scene.add.renderTexture(0, 0, SIZE, SIZE).setVisible(false);
  const bg = scene.add.graphics();
  const top = cls === 'warrior' ? 0xb23a2c : cls === 'mage' ? 0x4d4ad8 : col.main, bot = cls === 'warrior' ? 0x2a0c0a : cls === 'mage' ? 0x120e44 : col.dark;
  bg.fillGradientStyle(top, top, bot, bot, 1); bg.fillRect(0, 0, SIZE, SIZE); rt.draw(bg, 0, 0);
  const im = scene.add.image(0, 0, src).setOrigin(0.5, 0.5).setScale(SIZE / 192 * 1.12).setVisible(false); rt.draw(im, C, C + 4); im.destroy();
  const R = C - 2, er = scene.add.graphics(); er.fillStyle(0xffffff, 1);
  for (let y = 0; y < SIZE; y++) { const dy = Math.abs(y + 0.5 - C); const half = dy <= R / 2 ? R * 0.866 : dy >= R ? 0 : (R * 0.866 * (R - dy)) / (R / 2); er.fillRect(0, y, C - half, 1); er.fillRect(C + half, y, C - half, 1); }
  rt.erase(er, 0, 0);
  const fr = scene.add.graphics();
  fr.lineStyle(6, col.main, 1); fr.strokePoints(hexPoints(C, C, R - 2), true, true);
  fr.lineStyle(2, 0xe2b848, 1); fr.strokePoints(hexPoints(C, C, R - 6), true, true);
  fr.lineStyle(1.2, 0x000000, 0.55); fr.strokePoints(hexPoints(C, C, R - 8.5), true, true);
  rt.draw(fr, 0, 0);
  rt.saveTexture(key);
  bg.destroy(); er.destroy(); fr.destroy(); rt.destroy(); scene.textures.remove(src);
  return key;
}
