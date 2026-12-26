import Phaser from 'phaser';
import { loadImage } from './spritePacks';

declare const __BACKGROUNDS__: Record<string, { uri: string }> | undefined;

/**
 * Fondos de pantalla de arte externo (v0.10, `assets/ui/bg/<id>.webp`, 1720×720: franja central de 1280 px + bandas laterales de 220 px).
 * Se cargan bajo demanda; si el archivo no existe o falla la decodificación, la escena sigue con el fondo procedural (`hallArt.ts`).
 */
export const BG_W = 1720, BG_H = 720;
export const hasBackground = (id: string): boolean => typeof __BACKGROUNDS__ !== 'undefined' && !!__BACKGROUNDS__?.[id];

const loading = new Map<string, Promise<boolean>>();
export function ensureBackground(scene: Phaser.Scene, id: string): Promise<boolean> {
  if (scene.textures.exists(id)) return Promise.resolve(true);
  const d = typeof __BACKGROUNDS__ !== 'undefined' ? __BACKGROUNDS__?.[id] : undefined;
  if (!d) return Promise.resolve(false);
  let p = loading.get(id);
  if (!p) {
    p = loadImage(d.uri).then(img => { if (!scene.textures.exists(id)) scene.textures.addImage(id, img); return true; }).catch(() => false).finally(() => loading.delete(id));
    loading.set(id, p);
  }
  return p;
}
