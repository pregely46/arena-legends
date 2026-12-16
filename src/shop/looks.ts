import type { ClassId } from '../meta/profile';

/**
 * Datos visuales de las apariencias (v0.7). Puros y sin Phaser.
 * Un luchador se dibuja como CUERPO (atlas base de la clase, con casco/gorro/capucha incluidos) + CAPAS (capa, carcaj, arma, mano
 * secundaria) horneadas aparte. Las variantes de color no son atlas nuevos: se logran con un recoloreo por GPU (TINTS) sobre
 * el cuerpo o sobre una capa. Sólo las variantes de FORMA (hacha, escudo redondo, varita…) tienen su propio atlas pequeño.
 */
export type LayerSlot = 'cape' | 'main' | 'off' | 'back';
export const LAYER_SLOTS: readonly LayerSlot[] = ['back', 'cape', 'main', 'off'];

/**
 * Regla de recoloreo HSV en la GPU: entra en el rango (matiz, saturación, valor) y sale con el matiz fijo o desplazado,
 * sat·satMul+satAdd y val·valMul. Sobre el cuerpo se aplica sólo fuera de la banda de color del equipo (teams.ts).
 */
export interface BodyRecolor { hue: [number, number]; sat: [number, number]; val: [number, number]; setHue?: number; shiftHue?: number; satMul?: number; satAdd?: number; valMul?: number }

const ANY: [number, number] = [0, 180];
const metal = (setHue: number, satAdd: number, valMul: number, satMul = 1): BodyRecolor => ({ hue: ANY, sat: [0, 0.22], val: [0.1, 1], setHue, satAdd, satMul, valMul });
const cloth = (setHue: number, satMul: number, valMul: number, satAdd = 0): BodyRecolor => ({ hue: ANY, sat: [0.18, 1], val: [0, 1], setHue, satMul, satAdd, valMul });
/** Recoloreo de un acento (adornos naranjas, gemas verdes, pelo/cuero marrón…) por matiz de origen. */
const accent = (from: number, hw: number, sat: [number, number], val: [number, number], r: Partial<BodyRecolor>): BodyRecolor => ({ hue: [from, hw], sat, val, ...r });
const orange = (r: Partial<BodyRecolor>): BodyRecolor => accent(25, 20, [0.62, 1], [0.5, 1], r);
const gem = (r: Partial<BodyRecolor>): BodyRecolor => accent(100, 50, [0.3, 1], [0.3, 1], r);
const brown = (r: Partial<BodyRecolor>): BodyRecolor => accent(22, 28, [0.2, 1], [0.15, 0.7], r);
/** Recoloreos con nombre (los referencian las apariencias y los objetos del catálogo). */
export const TINTS: Record<string, BodyRecolor> = {
  'metal-gold': metal(44, 0.62, 1.22),
  'metal-dark': metal(255, 0.06, 0.5),
  'metal-ice': metal(196, 0.3, 1.18),
  'metal-bronze': metal(28, 0.5, 0.95),
  'metal-ember': metal(14, 0.55, 0.9),
  'metal-jade': metal(150, 0.34, 0.95),
  'metal-royal': metal(268, 0.22, 1.05),
  'cloth-black': cloth(260, 0.12, 0.34),
  'cloth-gold': cloth(44, 0.9, 1.15),
  'cloth-cream': cloth(48, 0.3, 1.45),
  'cloth-violet': cloth(278, 0.8, 0.85),
  'cloth-ice': cloth(194, 0.7, 1.1),
  'cloth-ember': cloth(22, 1, 1.0),
  'cloth-green': cloth(120, 0.8, 0.8),
  'cloth-sand': cloth(38, 0.55, 1.15),
  'cloth-crimson': cloth(350, 1, 0.75),
  'cloth-white': cloth(210, 0.06, 1.6),
  'cloth-teal': cloth(172, 0.8, 0.85),
  // adornos naranjas (cinturones, hebillas, escudos)
  'orange-ice': orange({ setHue: 192 }), 'orange-gold': orange({ setHue: 48, valMul: 1.12 }), 'orange-crimson': orange({ setHue: 352 }),
  'orange-jade': orange({ setHue: 150, valMul: 0.9 }), 'orange-violet': orange({ setHue: 285 }), 'orange-white': orange({ satMul: 0.12, valMul: 1.45 }),
  // gemas y orbes verdes (báculo)
  'gem-ice': gem({ setHue: 192 }), 'gem-ember': gem({ setHue: 16, valMul: 1.05 }), 'gem-violet': gem({ setHue: 282 }), 'gem-gold': gem({ setHue: 46, valMul: 1.1 }),
  // pelo, gorro de oso, madera y cuero marrones (el rango de valor excluye la piel)
  'brown-black': brown({ satMul: 0.5, valMul: 0.45 }), 'brown-ash': brown({ satMul: 0.1, valMul: 1.65 }), 'brown-gold': brown({ setHue: 44, valMul: 1.55 }),
  'brown-ember': brown({ setHue: 8, satMul: 1.2, valMul: 1.1 }), 'brown-ice': brown({ setHue: 200, satMul: 0.55, valMul: 1.45 }),
};

export interface LayerPick { layer: string; tint?: string }
export type LayerSet = Partial<Record<LayerSlot, LayerPick>>;
/** Capas por defecto de cada clase (el aspecto original). */
export const DEFAULT_LAYERS: Record<ClassId, LayerSet> = {
  warrior: { cape: { layer: 'cape.red' }, main: { layer: 'main.sword' }, off: { layer: 'off.badge' } },
  mage: { cape: { layer: 'cape.violet' }, main: { layer: 'main.staff' }, off: { layer: 'off.book' } },
  assassin: { cape: { layer: 'cape.dusk' }, main: { layer: 'main.dagger' }, off: { layer: 'off.dagger' } },
  archer: { cape: { layer: 'cape.azure' }, back: { layer: 'back.quiver' }, main: { layer: 'main.bow' } },
  barbarian: { main: { layer: 'main.axe2' } },
  rogue: { cape: { layer: 'cape.moss' }, main: { layer: 'main.dagger' }, off: { layer: 'off.bomb' } },
};

/** Una apariencia completa: capas (sobre las de la clase) + recoloreo del cuerpo. */
export interface LookDef { id: string; cls: ClassId; layers: LayerSet; body?: string }
export const LOOKS: Record<string, LookDef> = {};
export const defaultLookId = (c: ClassId): string => `look_${c}_classic`;
const reg = (l: LookDef): void => { LOOKS[l.id] = l; };
for (const c of Object.keys(DEFAULT_LAYERS) as ClassId[]) reg({ id: defaultLookId(c), cls: c, layers: {} });
export const addLook = reg;

/** Equipamiento elegido de una clase, ya reducido a datos visuales. */
export interface EquipPick { look: string; layers: LayerSet }
export interface ResolvedLook {
  cls: ClassId; look: string; layers: { slot: LayerSlot; layer: string; tint?: string }[]; body?: string;
  /** Clave estable de lo que se dibuja (para cachés y para saber si cambió). */
  key: string;
}
/**
 * Combina: capas de la clase → capas de la apariencia → objetos sueltos equipados (arma, mano secundaria, capa, carcaj).
 * `overrides` ya viene resuelto por el catálogo (qué capas pone cada objeto equipado).
 */
export function resolveLook(cls: ClassId, lookId: string | undefined, overrides: LayerSet = {}): ResolvedLook {
  const look = LOOKS[lookId ?? ''] && LOOKS[lookId ?? ''].cls === cls ? LOOKS[lookId!] : LOOKS[defaultLookId(cls)];
  const merged: LayerSet = { ...DEFAULT_LAYERS[cls], ...look.layers, ...overrides };
  const layers = LAYER_SLOTS.filter(s => merged[s]).map(s => ({ slot: s, layer: merged[s]!.layer, ...(merged[s]!.tint ? { tint: merged[s]!.tint } : {}) }));
  const key = `${cls}|${look.body ?? ''}|${layers.map(l => `${l.layer}:${l.tint ?? ''}`).join(',')}`;
  return { cls, look: look.id, layers, ...(look.body ? { body: look.body } : {}), key };
}
