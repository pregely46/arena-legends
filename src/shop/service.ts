import type { ClassId } from '../meta/profile';
import { BuyResult, equipItem, purchase, restoreClass, unequipSlot } from './economy';
import type { ShopState } from './state';
import type { EquipSlot, Item } from './types';

/**
 * Capa de servicio de la tienda. La interfaz es lo único que usa la presentación: hoy la implementa `LocalShopService`
 * (estado local, editable por el jugador: NO es seguro) y mañana puede implementarla un cliente de servidor que valide compras,
 * saldos y recompensas. Por eso las operaciones llevan un id de operación y devuelven resultados tipados, y el catálogo y el
 * estado se piden por métodos (nunca se tocan campos directamente desde la interfaz).
 */
export interface ShopService {
  state(): Readonly<ShopState>;
  catalog(): readonly Item[];
  item(id: string): Item | undefined;
  /** Compra permanente. Idempotente por `opId`: repetir la misma operación no cobra dos veces. */
  buy(itemId: string, opId: string): BuyResult | { ok: false; error: 'storage' };
  equip(cls: ClassId, itemId: string): { ok: boolean; error?: string };
  unequip(cls: ClassId, slot: EquipSlot): void;
  restore(cls: ClassId): void;
}

export interface LocalDeps {
  state: ShopState; items: readonly Item[];
  /** Guarda el estado (true = guardado). Si falla, la operación se deshace. */
  persist: () => boolean;
  /** Se llama tras una compra confirmada y guardada (p. ej. para añadir el cosmético de v0.6 a la progresión). */
  onOwned?: (item: Item) => void;
}

export class LocalShopService implements ShopService {
  private readonly byId: Map<string, Item>;
  constructor(private d: LocalDeps) { this.byId = new Map(d.items.map(i => [i.id, i])); }
  state(): Readonly<ShopState> { return this.d.state; }
  catalog(): readonly Item[] { return this.d.items; }
  item(id: string): Item | undefined { return this.byId.get(id); }

  /** Aplica la compra sobre una copia; sólo se conserva si se guardó. Así un fallo de almacenamiento nunca deja monedas sin objeto. */
  buy(itemId: string, opId: string): BuyResult | { ok: false; error: 'storage' } {
    const s = this.d.state; const snap = JSON.stringify(s);
    const r = purchase(s, this.byId.get(itemId), opId);
    if (!r.ok) return r;
    if (!this.d.persist()) { this.replace(JSON.parse(snap) as ShopState); return { ok: false, error: 'storage' }; }
    const it = this.byId.get(itemId); if (it) this.d.onOwned?.(it);
    return r;
  }
  equip(cls: ClassId, itemId: string): { ok: boolean; error?: string } {
    const r = equipItem(this.d.state, this.byId.get(itemId), cls);
    if (r.ok) this.d.persist();
    return r.ok ? { ok: true } : { ok: false, error: r.error };
  }
  unequip(cls: ClassId, slot: EquipSlot): void { unequipSlot(this.d.state, cls, slot); this.d.persist(); }
  restore(cls: ClassId): void { restoreClass(this.d.state, cls); this.d.persist(); }
  private replace(next: ShopState): void { const s = this.d.state as unknown as Record<string, unknown>; for (const k of Object.keys(s)) delete s[k]; Object.assign(s, next); }
}
