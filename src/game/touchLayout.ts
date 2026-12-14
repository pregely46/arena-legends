import { SlotId } from '../sim/config';

/** Geometría pura de los controles táctiles (sin Phaser): se prueba en Node y se mide el espacio que ocupan. */
export type TouchKey = SlotId | 'lock' | 'pause';
export interface TouchButton { key: TouchKey; x: number; y: number; r: number }
export type LayoutId = 'arc' | 'compact';
export const LAYOUT_NAMES: Record<LayoutId, string> = { arc: 'Arco (grande)', compact: 'Compacta' };

/** Alto lógico del juego: el ancho cambia con la proporción de la pantalla (1280 a 1720). */
export const VIEW_H = 720;
export const BASE_W = 1280;
export const MAX_W = 1720;
export const viewWidth = (aspect: number): number => Math.round(Math.min(MAX_W, Math.max(BASE_W, VIEW_H * (Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9))));

/**
 * Botones de acción, medidos desde la esquina inferior derecha de la pantalla (dx a la izquierda del borde,
 * dy hacia arriba del borde inferior). El pulgar derecho llega a todos sin tapar el centro de la arena.
 */
const ARC: Record<Exclude<TouchKey, 'lock' | 'pause'>, [number, number, number]> = {
  basic: [118, 128, 66],
  dodge: [250, 62, 42],
  a1: [262, 170, 44],
  a2: [200, 264, 44],
  a3: [92, 272, 44],
  ult: [172, 360, 50],
  a4: [60, 372, 44],
};

export interface TouchLayout { buttons: TouchButton[]; joystick: { zoneX1: number; zoneY0: number; restX: number; restY: number; baseR: number; knobR: number; travel: number } }

/** Calcula la disposición para un ancho de pantalla lógico `w`, una escala de usuario y la distribución elegida. */
export function computeLayout(w: number, layout: LayoutId, userScale = 1): TouchLayout {
  const k = (layout === 'compact' ? 0.76 : 1) * userScale;
  const buttons: TouchButton[] = [];
  for (const key of Object.keys(ARC) as (keyof typeof ARC)[]) {
    const [dx, dy, r] = ARC[key];
    buttons.push({ key, x: w - 12 - dx * k, y: VIEW_H - 8 - dy * k, r: r * k });
  }
  // fijar objetivo y pausa: pequeños, arriba a la derecha de la zona de combate
  buttons.push(layout === 'compact'
    ? { key: 'lock', x: w - 12 - 352 * k, y: VIEW_H - 8 - 108 * k, r: 34 * Math.max(0.9, k) }
    : { key: 'lock', x: w - 12 - 40 * k, y: VIEW_H - 8 - 470 * k, r: 34 * Math.max(0.9, k) });
  buttons.push({ key: 'pause', x: 0, y: 0, r: 30 }); // la posición de la pausa la fija quien dibuja (depende del encuadre del HUD)
  return { buttons, joystick: { zoneX1: w * 0.44, zoneY0: 150, restX: 150, restY: VIEW_H - 150, baseR: 100 * Math.max(0.85, k), knobR: 46 * Math.max(0.85, k), travel: 84 * Math.max(0.85, k) } };
}

/** Vector del joystick (desplazamiento del dedo desde el centro) → movimiento de -1 a 1 con zona muerta. */
export function stickVector(dx: number, dy: number, travel: number, dead = 0.16): { mx: number; my: number; mag: number } {
  const l = Math.hypot(dx, dy);
  if (!(l > 0) || !Number.isFinite(l)) return { mx: 0, my: 0, mag: 0 };
  const m = Math.min(1, l / travel);
  if (m < dead) return { mx: 0, my: 0, mag: 0 };
  const mag = Math.min(1, (m - dead) / (1 - dead) * 1.15);
  return { mx: (dx / l) * mag, my: (dy / l) * mag, mag };
}

/** ¿Algún par de botones se superpone? (devuelve el primero que choca). */
export function overlap(bs: TouchButton[]): [TouchKey, TouchKey] | null {
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    if (bs[i].key === 'pause' || bs[j].key === 'pause') continue;
    if (Math.hypot(bs[i].x - bs[j].x, bs[i].y - bs[j].y) < bs[i].r + bs[j].r + 1) return [bs[i].key, bs[j].key];
  }
  return null;
}
/** Porción de la pantalla que cubren los botones (suma de áreas) y la de su caja envolvente. */
export function coverage(bs: TouchButton[], w: number): { buttons: number; box: number } {
  const real = bs.filter(b => b.key !== 'pause');
  const area = real.reduce((s, b) => s + Math.PI * b.r * b.r, 0);
  const x0 = Math.min(...real.map(b => b.x - b.r)), x1 = Math.max(...real.map(b => b.x + b.r)), y0 = Math.min(...real.map(b => b.y - b.r)), y1 = Math.max(...real.map(b => b.y + b.r));
  return { buttons: area / (w * VIEW_H), box: ((x1 - x0) * (y1 - y0)) / (w * VIEW_H) };
}
/** Tamaño físico aproximado de un botón en píxeles CSS para una pantalla de `cssH` píxeles de alto (el juego se escala a 720). */
export const cssSize = (r: number, cssH: number): number => (2 * r * cssH) / VIEW_H;
