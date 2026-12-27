import Phaser from 'phaser';
import { loadImage } from './spritePacks';

declare const __ART__: Record<string, ArtEntry> | undefined;

/**
 * Arte externo (v0.10, paquetes de ChatGPT optimizados por `tools/assets/prepare_art.py`): fondos, íconos de habilidad, insignias de rango,
 * retratos, héroes/apariencias e ítems de tienda. Claves: `bg:<id>`, `icons`, `ranks`, `portrait:<clase>`, `hero:<hero_clase|look_id>`, `item:<id>`.
 * Todo es OPCIONAL: si una entrada no existe o falla su decodificación, la escena sigue con el arte procedural anterior (respaldo).
 * Los fondos, héroes e ítems se cargan bajo demanda (la memoria de texturas es limitada en celulares) con un caché LRU que nunca descarta
 * lo que una escena activa está usando.
 */
export interface ArtEntry {
  src: string;
  w?: number; h?: number;
  /** héroes: punto de los pies dentro del recorte; ítems: desplazamiento del centro del recorte respecto del lienzo original */
  ax?: number; ay?: number; ox?: number; oy?: number;
  cell?: number; icons?: Record<string, [number, number]>; ranks?: Record<string, [number, number]>;
}
export const BG_W = 1720, BG_H = 720;
const table = (): Record<string, ArtEntry> => (typeof __ART__ !== 'undefined' && __ART__) || {};
export const artEntry = (key: string): ArtEntry | undefined => table()[key];
export const hasArt = (key: string): boolean => !!table()[key];
export const artTex = (key: string): string => 'art:' + key;
/** Clave de textura del fondo `bg:<id>`. */
export const bgTex = (id: string): string => artTex('bg:' + id);

const CAP: Record<string, number> = { bg: 3, hero: 5, item: 28, portrait: 8, arena: 16, fx: 2, hud: 8, dummy: 1 };
const kindOf = (key: string): string => key.split(':')[0];
const refs = new Map<string, number>();     // texKey → escenas que lo usan ahora
const lru: string[] = [];                   // texKey, el más reciente al final
const loading = new Map<string, Promise<boolean>>();

function evict(scene: Phaser.Scene, kind: string): void {
  const cap = CAP[kind] ?? 20;
  const mine = lru.filter(k => k.startsWith('art:' + kind + ':'));
  for (const k of mine) {
    if (mine.length <= cap) break;
    if ((refs.get(k) ?? 0) > 0) continue;
    if (scene.textures.exists(k)) scene.textures.remove(k);
    lru.splice(lru.indexOf(k), 1); mine.splice(mine.indexOf(k), 1);
  }
}

/** Carga (si hace falta) la textura `art:<key>` y la ata a la vida de la escena: mientras la escena esté activa no se descarta. */
export function ensureArt(scene: Phaser.Scene, key: string): Promise<boolean> {
  const tk = artTex(key), e = artEntry(key);
  if (!e) return Promise.resolve(false);
  const bind = (): void => {
    refs.set(tk, (refs.get(tk) ?? 0) + 1);
    const i = lru.indexOf(tk); if (i >= 0) lru.splice(i, 1); lru.push(tk);
    const rel = (): void => { refs.set(tk, Math.max(0, (refs.get(tk) ?? 1) - 1)); };
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, rel); scene.events.once(Phaser.Scenes.Events.DESTROY, rel);
    evict(scene, kindOf(key));
  };
  if (scene.textures.exists(tk)) { bind(); return Promise.resolve(true); }
  let p = loading.get(tk);
  if (!p) {
    p = loadImage(e.src).then(img => { if (!scene.textures.exists(tk)) scene.textures.addImage(tk, img); return true; }).catch(() => false).finally(() => loading.delete(tk));
    loading.set(tk, p);
  }
  return p.then(ok => { if (ok && scene.sys.settings.status < Phaser.Scenes.SHUTDOWN) bind(); return ok; });
}

/** ¿Ya está lista la textura (se puede usar de forma síncrona)? */
export const artReady = (scene: Phaser.Scene, key: string): boolean => scene.textures.exists(artTex(key));

/**
 * Pantalla de arranque: decodifica lo pequeño y común (atlas de íconos y de insignias, retratos) y reemplaza las texturas procedurales
 * `icon_<id>`, `rank_<id>` por el arte nuevo. Si algo falla se conserva lo procedural. Devuelve cuántas texturas se reemplazaron.
 */
export async function loadCoreArt(scene: Phaser.Scene): Promise<number> {
  let n = 0;
  const swap = (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): void => {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const t = scene.textures.createCanvas(key, w, h); if (!t) return;
    draw(t.getContext()); t.refresh(); n++;
  };
  try {
    const ic = artEntry('icons');
    if (ic?.icons && ic.cell) {
      const img = await loadImage(ic.src), c = ic.cell, r = Math.round(c * 0.17);
      for (const [id, [x, y]] of Object.entries(ic.icons)) swap(`icon_${id}`, c, c, g => {
        g.beginPath(); g.roundRect(0, 0, c, c, r); g.clip(); g.drawImage(img, x, y, c, c, 0, 0, c, c);
      });
    }
  } catch (e) { console.warn('íconos de habilidad: se conserva el arte procedural', e); }
  try {
    const rk = artEntry('ranks');
    if (rk?.ranks && rk.cell) {
      const img = await loadImage(rk.src), c = rk.cell;
      for (const [id, [x, y]] of Object.entries(rk.ranks)) swap(`rank_${id}`, c, c, g => g.drawImage(img, x, y, c, c, 0, 0, c, c));
    }
  } catch (e) { console.warn('insignias de rango: se conserva el arte procedural', e); }
  for (const cls of ['warrior', 'mage', 'assassin', 'archer', 'barbarian', 'rogue', 'dummy']) {
    const e = artEntry('portrait:' + cls); if (!e || scene.textures.exists(artTex('portrait:' + cls))) continue;
    try { scene.textures.addImage(artTex('portrait:' + cls), await loadImage(e.src)); n++; } catch { /* respaldo: busto del sprite */ }
  }
  return n;
}
