import Phaser from 'phaser';
import { FIGHTER_IDS } from '../../sim/config';
import type { ClassId } from '../../meta/profile';
import { COS_BY_ID } from '../../meta/cosmetics';
import { equip as equipCos } from '../../meta/progress';
import { CATALOG, ITEM_BY_ID, rarityRank, resolveEquipped } from '../../shop/catalog';
import { owns } from '../../shop/economy';
import type { ClassEquip } from '../../shop/state';
import { Category, EquipSlot, Item, RARITIES, Rarity } from '../../shop/types';
import { t, tk } from '../../i18n';
import { className } from '../../i18n/game';
import { unlockText } from '../../i18n/meta';
import { categoryName, forClassText, itemName, rarityName } from '../../i18n/shop';
import { audio } from '../audio';
import { applyViewport } from '../layout';
import { celebrate, CelebStyle } from '../celebrate';
import { clearArtCache, lookCard } from '../lookArt';
import { ensureLayers, ensurePacks, packFor } from '../spritePacks';
import { CharacterSkin, createSkin } from '../skin';
import { AtlasSkin } from '../atlasSkin';
import { progress, saveProgressNow, saveShopNow, settings, shop, shopSvc } from '../settings';
import { CLASS_COL, GOLD, button, fit, menuBackdrop, panel, text, Button } from '../ui';
import { avatar, dialog, glyph, header, scrollArea, Scroll, toast } from '../widgets';
import { idleState } from './menu';
import { artEntry, artTex, ensureArt, hasArt } from '../artpacks';
import { heroArtImage } from '../heroes';
import { ViewState } from '../fighterView';

/** Colores de rareza (sólo prestigio). Además del color, cada rareza lleva su número de rombos y un adorno de esquina distinto. */
export const RARITY_COL: Record<Rarity, number> = { common: 0x9aa3ad, uncommon: 0x5ac85a, rare: 0x4a8cff, epic: 0xa05aff, legendary: 0xffc040 };
const RARITY_CSS: Record<Rarity, string> = { common: '#c4cbd3', uncommon: '#8be88b', rare: '#8ab8ff', epic: '#c9a0ff', legendary: '#ffd878' };
const pips = (r: Rarity): string => '◆'.repeat(RARITIES.indexOf(r) + 1);

type Cat = Category | 'featured';
type Filter = 'all' | 'owned' | 'equipped';
type Anim = 'idle' | 'run' | 'attack' | 'victory';
const CATS_STORE: Cat[] = ['featured', 'appearance', 'weapon', 'equipment', 'effect', 'celebration', 'avatar', 'frame', 'title'];
const CATS_INV: Cat[] = ['appearance', 'weapon', 'equipment', 'effect', 'celebration', 'avatar', 'frame', 'title'];
const COLS = 3, CW = 184, CH = 240, GAP = 10, GX = 196, GY = 148, GW = 596, GH = 530;
const PX = 1036; // centro del panel de detalle

export interface ShopData { mode?: 'store' | 'inventory'; cls?: ClassId; cat?: Cat; item?: string }
type Playable = Exclude<ClassId, never>;
interface Card { item: Item; c: Phaser.GameObjects.Container; x: number; y: number }

/** Tienda y guardarropa (misma pantalla, dos entradas): catálogo con vista previa real del luchador, compra con confirmación y equipamiento. */
export class ShopScene extends Phaser.Scene {
  private mode: 'store' | 'inventory' = 'store';
  private cls: Playable = 'warrior';
  private cat: Cat = 'featured';
  private filter: Filter = 'all';
  private sel: Item | null = null;
  private cards: Card[] = [];
  private scroll!: Scroll;
  private dyn: Phaser.GameObjects.GameObject[] = [];
  private tabs: Button[] = [];
  private chips: Phaser.GameObjects.Container[] = [];
  private filters: Button[] = [];
  private coinTx!: Phaser.GameObjects.Text; private gemTx!: Phaser.GameObjects.Text;
  private view: CharacterSkin | null = null; private viewTok = 0; private viewCls: ClassId | '' = '';
  private anim: Anim = 'idle'; private face = Math.PI / 2 + 0.55; private animT = 0;
  private busy = false;
  /** Vista previa: false = ilustración de arte (si existe), true = vista real del juego (sprite vivo / widgets). */
  private pvLive = false; private artFailed = new Set<string>();
  private cardTex = new Set<string>();
  private artQueue: (() => Promise<void>)[] = []; private artRun = false;
  private fxObjs: Phaser.GameObjects.GameObject[] = [];
  constructor() { super('shop'); }

  init(d: ShopData): void {
    this.mode = d?.mode ?? 'store'; this.cls = (d?.cls ?? settings.playerClass) as Playable;
    this.cat = d?.cat ?? (this.mode === 'store' ? 'featured' : 'appearance');
    this.filter = this.mode === 'inventory' ? 'owned' : 'all';
    this.sel = d?.item ? ITEM_BY_ID[d.item] ?? null : null;
    this.cards = []; this.dyn = []; this.tabs = []; this.chips = []; this.filters = []; this.view = null; this.viewCls = ''; this.viewTok = 0;
    this.anim = 'idle'; this.busy = false; this.cardTex = new Set(); this.artQueue = []; this.artRun = false; this.fxObjs = [];
    this.pvLive = false; this.artFailed = new Set();
  }

  create(): void {
    audio.music('menu');
    applyViewport(this);
    this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.5, 'armory', 'bg_armory');
    header(this, this.mode === 'store' ? t('shop.title') : t('wd.title'), () => this.scene.start('menu'));
    this.currencyChips();
    // categorías (columna izquierda)
    const cats = this.mode === 'store' ? CATS_STORE : CATS_INV;
    cats.forEach((c, i) => {
      const b = button(this, 100, 112 + i * 56, categoryName(c), () => this.setCat(c), { w: 176, h: 48, size: 15 });
      b.setData('cat', c); this.tabs.push(b);
    });
    // accesos secundarios bajo las categorías: cómo se ganan las monedas y cambio tienda ↔ colección
    button(this, 100, 112 + cats.length * 56 + 6, t('shop.how'), () => dialog(this, { title: t('shop.how'), msg: `${t('shop.earn')}\n\n${t('shop.earnGems')}`, yes: t('common.back'), info: true, onYes: () => undefined }), { w: 176, h: 38, size: 13 });
    button(this, 100, 112 + cats.length * 56 + 52, t(this.mode === 'store' ? 'shop.toColl' : 'shop.toStore'), () => this.scene.start('shop', { mode: this.mode === 'store' ? 'inventory' : 'store', cls: this.cls }), { w: 176, h: 38, size: 13 });
    // clase (fichas con retrato) y filtro
    panel(this, GX + GW / 2, 100, GW + 10, 64, 0.7);
    FIGHTER_IDS.forEach((id, i) => {
      const c = this.add.container(GX + 32 + i * 56, 100);
      const im = this.add.image(0, 0, `port_${id}`).setScale(0.5);
      const fr = this.add.graphics();
      c.add([im, fr]); c.setData({ id, fr, im }); c.setSize(56, 56).setInteractive({ useHandCursor: true }).setDepth(5);
      c.on('pointerup', () => { if (this.cls !== id) this.setClass(id as Playable); });
      this.chips.push(c);
    });
    this.filters = [];
    const fl: Filter[] = this.mode === 'store' ? ['all', 'owned'] : ['owned', 'equipped'];
    fl.forEach((f, i) => {
      const b = button(this, GX + GW - 108 + i * 0, 0, t(f === 'all' ? 'wd.filter.all' : f === 'owned' ? 'shopcat.owned' : 'wd.filter.equipped'), () => this.setFilter(f), { w: 100, h: 44, size: 13 });
      b.setPosition(GX + GW - 196 + i * 106, 100); b.setData('f', f); b.setDepth(5); this.filters.push(b);
    });
    this.scroll = scrollArea(this, GX, GY, GW, GH - 8);
    panel(this, PX, 392, 470, 590, 0.8);
    fit(text(this, 640, 706, t('shop.hint'), 12, '#d8c9a2', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1), 1200);
    text(this, 20, 706, t('shop.disclaimer'), 11, '#8a7a5c').setOrigin(0, 1).setVisible(false);
    // teclado
    const k = (e: KeyboardEvent): void => this.onKey(e);
    window.addEventListener('keydown', k, true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { window.removeEventListener('keydown', k, true); this.cleanup(); });
    this.rebuild(true);
  }

  private cleanup(): void {
    this.view?.destroy(); this.view = null; this.viewTok++;
    for (const k of this.cardTex) if (this.textures.exists(k)) this.textures.remove(k);
    this.cardTex.clear(); clearArtCache();
  }

  // ------------------------------------------------------------------ cabecera
  private currencyChips(): void {
    const mk = (x: number, kind: 'coin' | 'gem', col: number, css: string): Phaser.GameObjects.Text => {
      const g = this.add.graphics(); g.fillStyle(0x000000, 0.5); g.fillRoundedRect(x - 62, 22, 124, 36, 14); g.fillStyle(0x1c120a, 0.95); g.fillRoundedRect(x - 64, 20, 124, 36, 14); g.lineStyle(2, col, 1); g.strokeRoundedRect(x - 64, 20, 124, 36, 14);
      glyph(this, x - 44, 38, kind, 22, col);
      return text(this, x + 6, 38, '0', 18, css, { fontStyle: 'bold' }).setOrigin(0.5);
    };
    this.coinTx = mk(1118, 'coin', 0xffc84a, '#ffe9a0'); this.gemTx = mk(1236, 'gem', 0xc080ff, '#e6ccff');
    this.refreshCurrency();
    // las etiquetas completas (accesibilidad) se leen al pasar el cursor/tocar: nombre de la moneda
    for (const [x, key] of [[1118, 'cur.coins'], [1236, 'cur.gems']] as const) { const z = this.add.zone(x, 38, 124, 36).setInteractive(); z.on('pointerup', () => toast(this, tk(key), 'star', 0xffd25a, 100)); }
  }
  private refreshCurrency(): void {
    const s = shop; this.coinTx.setText(String(s.coins)); fit(this.coinTx, 74); this.gemTx.setText(String(s.gems)); fit(this.gemTx, 74);
  }

  // ------------------------------------------------------------------ estado
  private setCat(c: Cat): void { this.cat = c; audio.play('click'); this.rebuild(false); }
  private setClass(c: Playable): void { this.cls = c; audio.play('click'); this.sel = null; this.rebuild(true); }
  private setFilter(f: Filter): void { this.filter = f; audio.play('click'); this.rebuild(false); }

  private isEquipped(i: Item): boolean {
    if (i.cos) return progress.equipped[COS_BY_ID[i.cos].kind] === i.cos;
    const eq = shop.equip[this.cls]; if (!eq) return false;
    return i.category === 'appearance' ? eq.look === i.id : i.slot ? eq[i.slot] === i.id : false;
  }
  private has(i: Item): boolean { return i.cos ? progress.owned.includes(i.cos) && owns(shop, i.id) || owns(shop, i.id) : owns(shop, i.id); }
  private list(): Item[] {
    const base = CATALOG.filter(i => i.available && (!i.cls || i.cls === this.cls));
    let out: Item[];
    if (this.cat === 'featured') out = base.filter(i => i.acquire.how === 'shop' && rarityRank(i.rarity) >= 2 && !this.has(i)).sort((a, b) => rarityRank(b.rarity) - rarityRank(a.rarity)).slice(0, 12);
    else out = base.filter(i => i.category === this.cat);
    if (this.filter === 'owned') out = out.filter(i => this.has(i)); else if (this.filter === 'equipped') out = out.filter(i => this.isEquipped(i));
    const price = (i: Item): number => (i.acquire.how === 'shop' ? i.acquire.price * (i.acquire.currency === 'gems' ? 100 : 1) : 0);
    if (this.cat !== 'featured') out.sort((a, b) => rarityRank(a.rarity) - rarityRank(b.rarity) || price(a) - price(b));
    return out;
  }

  // ------------------------------------------------------------------ cuadrícula
  private rebuild(classChanged: boolean): void {
    this.tabs.forEach(b => b.setSelected(b.getData('cat') === this.cat));
    this.filters.forEach(b => b.setSelected(b.getData('f') === this.filter));
    this.chips.forEach(c => { const on = c.getData('id') === this.cls; const fr = c.getData('fr') as Phaser.GameObjects.Graphics; fr.clear(); if (on) { fr.lineStyle(3, 0xffffff, 1); fr.strokeRoundedRect(-29, -29, 58, 58, 9); } (c.getData('im') as Phaser.GameObjects.Image).setAlpha(on ? 1 : 0.5); });
    for (const c of this.cards) c.c.destroy();
    this.cards = []; this.scroll.reset();
    const items = this.list();
    items.forEach((it, i) => this.cards.push(this.makeCard(it, i)));
    const rows = Math.ceil(items.length / COLS);
    this.scroll.setHeight(Math.max(GH, rows * (CH + GAP) + 6));
    if (!items.length) {
      const e = text(this, GW / 2, 120, this.filter === 'all' ? t('shop.empty') : t('shop.emptyOwned'), 16, '#c8b890', { align: 'center', wordWrap: { width: 480 } }).setOrigin(0.5);
      this.scroll.content.add(e); this.cards.push({ item: null as never, c: e as never, x: 0, y: 0 });
    }
    if (!this.sel || !items.includes(this.sel)) this.sel = items[0] ?? null;
    this.select(this.sel, classChanged);
  }

  private makeCard(it: Item, i: number): Card {
    const col = i % COLS, row = Math.floor(i / COLS), x = col * (CW + GAP) + CW / 2, y = row * (CH + GAP) + CH / 2;
    const c = this.add.container(x, y); this.scroll.content.add(c);
    const rc = RARITY_COL[it.rarity], owned = this.has(it), eq = this.isEquipped(it), locked = it.acquire.how === 'reward' && !owned;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.5); g.fillRoundedRect(-CW / 2 + 2, -CH / 2 + 5, CW, CH, 14);
    g.fillGradientStyle(0x2a1c12, 0x2a1c12, 0x120a06, 0x120a06, 0.96); g.fillRoundedRect(-CW / 2, -CH / 2, CW, CH, 14);
    const lw = 2 + RARITIES.indexOf(it.rarity) * 0.6;
    g.lineStyle(lw, rc, 1); g.strokeRoundedRect(-CW / 2, -CH / 2, CW, CH, 14);
    // adorno de esquina: tantos «clavos» como rango de rareza (señal no basada sólo en el color)
    g.fillStyle(rc, 1); for (let k = 0; k <= RARITIES.indexOf(it.rarity); k++) g.fillCircle(-CW / 2 + 12 + k * 9, -CH / 2 + 12, 3);
    // zona de arte
    g.fillStyle(0x000000, 0.35); g.fillRoundedRect(-CW / 2 + 8, -CH / 2 + 22, CW - 16, 138, 10);
    c.add(g);
    this.cardArt(c, it, -CH / 2 + 91);
    const nm = fit(text(this, 0, 58, itemName(it), 14, '#fff6df', { fontStyle: 'bold', align: 'center' }).setOrigin(0.5), CW - 16);
    const rt = text(this, 0, 77, `${pips(it.rarity)} ${rarityName(it.rarity)}`, 11, RARITY_CSS[it.rarity], { fontStyle: 'bold' }).setOrigin(0.5);
    fit(rt, CW - 14);
    c.add([nm, rt]);
    // pie: precio / estado
    const foot = this.add.graphics(); c.add(foot);
    const fy = CH / 2 - 20;
    if (eq) this.badge(c, foot, fy, t('shop.equipped'), 0x2f8f3a, '#d8ffd8', 'check');
    else if (owned) this.badge(c, foot, fy, t('shop.owned'), 0x3a5a8a, '#d8e8ff', 'check');
    else if (locked) this.badge(c, foot, fy, t('shop.locked'), 0x5a4a3a, '#e8d8c0', 'lock');
    else if (it.acquire.how === 'shop') {
      const gem = it.acquire.currency === 'gems', afford = (gem ? shop.gems : shop.coins) >= it.acquire.price;
      c.add(glyph(this, -32, fy, gem ? 'gem' : 'coin', 20, gem ? 0xc080ff : 0xffc84a).setAlpha(afford ? 1 : 0.6));
      const pt = text(this, -14, fy, String(it.acquire.price), 17, afford ? '#ffe9a0' : '#e88a7a', { fontStyle: 'bold' }).setOrigin(0, 0.5); c.add(pt);
      if (!afford) { const lk = text(this, CW / 2 - 12, fy, '✕', 14, '#e88a7a', { fontStyle: 'bold' }).setOrigin(1, 0.5); c.add(lk); }
    }
    if (owned && !shop.seen.includes(it.id) && it.acquire.how !== 'starter') { const nb = text(this, CW / 2 - 8, -CH / 2 + 12, t('shop.new'), 11, '#ffffff', { fontStyle: 'bold', backgroundColor: '#c0392b', padding: { x: 4, y: 1 } }).setOrigin(1, 0.5); c.add(nb); }
    c.setSize(CW, CH).setInteractive({ useHandCursor: true });
    let downY = 0;
    c.on('pointerdown', (p: Phaser.Input.Pointer) => { downY = p.y; });
    c.on('pointerup', (p: Phaser.Input.Pointer) => { if (Math.abs(p.y - downY) > 10 || p.worldY < GY || p.worldY > GY + GH) return; if (this.sel === it) this.primary(); else { audio.play('click'); this.select(it, false); } });
    return { item: it, c, x, y };
  }
  private badge(c: Phaser.GameObjects.Container, g: Phaser.GameObjects.Graphics, y: number, label: string, bg: number, css: string, icon: string): void {
    g.fillStyle(bg, 1); g.fillRoundedRect(-CW / 2 + 12, y - 13, CW - 24, 26, 8);
    c.add(glyph(this, -CW / 2 + 28, y, icon, 16, 0xffffff));
    c.add(fit(text(this, 6, y, label, 12, css, { fontStyle: 'bold' }).setOrigin(0.5), CW - 70));
  }

  /** Clave del arte externo del producto: ilustración del héroe con la apariencia (apariencias) o de la pieza (resto). Null si no hay o falló. */
  private artKeyFor(it: Item): string | null {
    const k = it.category === 'appearance' ? (it.id === `look_${it.cls}_classic` ? `hero:hero_${it.cls}` : `hero:${it.id}`) : `item:${it.id}`;
    return hasArt(k) && !this.artFailed.has(k) ? k : null;
  }
  /** Coloca la ilustración `key` centrada en (x,y) dentro de una caja w×h (héroes: pies abajo). Devuelve la imagen o null. */
  private placeArt(key: string, x: number, y: number, w: number, h: number): Phaser.GameObjects.Image | null {
    const e = artEntry(key); if (!e?.w || !e.h || !this.textures.exists(artTex(key))) return null;
    if (key.startsWith('hero:')) return heroArtImage(this, key, x, y + h / 2, h * 1.02);
    return this.add.image(x, y, artTex(key)).setScale(Math.min(w / e.w, h / e.h, 1.15));
  }
  /** Arte de la tarjeta con ilustración de arte externo; si no carga se usa el arte anterior (`cardArtLegacy`). */
  private cardArt(c: Phaser.GameObjects.Container, it: Item, cy: number): void {
    const key = this.artKeyFor(it);
    if (!key) { this.cardArtLegacy(c, it, cy); return; }
    const glow = this.add.image(0, cy + 6, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(RARITY_COL[it.rarity]).setAlpha(0.3).setScale(1.25); c.add(glow);
    void ensureArt(this, key).then(ok => {
      if (!c.active) return;
      const im = ok ? this.placeArt(key, 0, cy, 164, 128) : null;
      if (!im) { this.artFailed.add(key); glow.destroy(); this.cardArtLegacy(c, it, cy); return; }
      c.add(im); im.setAlpha(0); this.tweens.add({ targets: im, alpha: 1, duration: 160 });
    });
  }

  /** Arte anterior de la tarjeta: el luchador vestido (objetos de clase) o el emblema (avatar, marco, título, anillo, celebración). */
  private cardArtLegacy(c: Phaser.GameObjects.Container, it: Item, cy: number): void {
    if (it.cls) {
      const key = `card_${it.cls}_${it.id}`;
      const ph = this.add.image(0, cy, 'glow').setTint(CLASS_COL[it.cls].main).setAlpha(0.18).setScale(1.1); c.add(ph);
      const show = (): void => { if (!c.active) return; const im = this.add.image(0, cy, key); const k = Math.min(118 / im.height, 164 / im.width); im.setScale(k); c.add(im); ph.destroy(); };
      if (this.textures.exists(key)) show();
      else this.artQueue.push(async () => {
        const eq: ClassEquip = { ...(shop.equip[it.cls!] ?? { look: '' }) };
        const slot: EquipSlot | undefined = it.category === 'appearance' ? 'look' : it.slot;
        // una apariencia se muestra sola (clásica + ese aspecto); un arma o accesorio, sobre la apariencia clásica
        const trial: ClassEquip = { look: `look_${it.cls}_classic` }; if (slot) trial[slot] = it.id;
        void eq;
        const cv = await lookCard(resolveEquipped(it.cls!, trial)); if (!cv || !this.sys.isActive()) return;
        if (!this.textures.exists(key)) { this.textures.addCanvas(key, cv); this.cardTex.add(key); }
        show();
      });
      this.pumpArt();
      return;
    }
    const cos = it.cos ? COS_BY_ID[it.cos] : undefined;
    if (!cos) return;
    switch (cos.kind) {
      case 'avatar': c.add(avatar(this, 0, cy, 96, cos.id, progress.equipped.frame)); break;
      case 'frame': c.add(avatar(this, 0, cy, 96, progress.equipped.avatar, cos.id)); break;
      case 'title': c.add(fit(text(this, 0, cy, itemName(it), 20, '#f6d98a', { fontFamily: 'Georgia, serif', fontStyle: 'italic bold', stroke: '#2a1204', strokeThickness: 4, align: 'center' }).setOrigin(0.5), CW - 36)); break;
      case 'ring': { const g = this.add.graphics(); this.ringSample(g, cos.art.c1 ?? 0xffffff, cos.art.c2 ?? 0xffffff, cos.art.style); g.setPosition(0, cy); c.add(g); break; }
      case 'fx': { c.add(glyph(this, 0, cy, 'star', 70, cos.art.c1 ?? 0xffe08a)); c.add(glyph(this, -34, cy + 22, 'star', 28, cos.art.c2 ?? 0xffffff)); c.add(glyph(this, 36, cy - 24, 'star', 24, cos.art.c2 ?? 0xffffff)); break; }
      default: c.add(glyph(this, 0, cy, cos.art.glyph ?? 'star', 64, cos.art.c1 ?? 0xffffff));
    }
  }
  private ringSample(g: Phaser.GameObjects.Graphics, c1: number, c2: number, style?: string): void {
    g.lineStyle(5, c1, 1); g.strokeEllipse(0, 0, 120, 44); g.lineStyle(2, c2, 1); g.strokeEllipse(0, 0, 98, 34);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, x = Math.cos(a) * 60, y = Math.sin(a) * 22;
      g.fillStyle(i % 2 ? c1 : c2, 1);
      if (style === 'thorns') g.fillTriangle(x - 4, y, x + 4, y, x * 1.18, y * 1.4 - 2);
      else if (style === 'sun') g.fillTriangle(x * 1.05 - 3, y * 1.05, x * 1.05 + 3, y * 1.05, x * 1.3, y * 1.3);
      else if (style === 'frost') g.fillRect(x - 2, y - 5, 4, 10);
      else g.fillCircle(x, y, 3);
    }
  }
  private pumpArt(): void {
    if (this.artRun) return; this.artRun = true;
    const step = (): void => {
      if (!this.sys.isActive()) { this.artRun = false; return; }
      const job = this.artQueue.shift();
      if (!job) { this.artRun = false; return; }
      job().catch(e => console.warn('vista previa de tarjeta no disponible', e)).finally(() => this.time.delayedCall(0, step));
    };
    this.time.delayedCall(30, step); // la escena aún se está creando: arranca cuando ya esté en marcha
  }

  // ------------------------------------------------------------------ detalle
  private select(it: Item | null, classChanged: boolean): void {
    this.sel = it;
    this.cards.forEach(cd => { if (cd.item) { cd.c.setScale(cd.item === it ? 1.02 : 1); cd.c.setAlpha(cd.item === it ? 1 : 0.94); } });
    this.detail(classChanged);
  }
  private clearDetail(): void { for (const o of this.dyn) o.destroy(); this.dyn = []; for (const o of this.fxObjs) o.destroy(); this.fxObjs = []; }
  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T { this.dyn.push(o); return o; }

  private trialEquip(it: Item | null): ClassEquip {
    const eq: ClassEquip = { ...(shop.equip[this.cls] ?? { look: `look_${this.cls}_classic` }) };
    if (it?.cls === this.cls) { const slot: EquipSlot | undefined = it.category === 'appearance' ? 'look' : it.slot; if (slot) eq[slot] = it.id; }
    return eq;
  }

  private detail(classChanged: boolean): void {
    this.clearDetail();
    const it = this.sel;
    if (!it) { this.keep(text(this, PX, 392, t('shop.empty'), 16, '#c8b890', { align: 'center', wordWrap: { width: 380 } }).setOrigin(0.5)); this.setView(null); return; }
    if (this.has(it) && !shop.seen.includes(it.id)) { shop.seen.push(it.id); saveShopNow(); }
    const owned = this.has(it), eq = this.isEquipped(it);
    this.keep(fit(text(this, PX, 128, itemName(it), 26, '#ffe9a0', { fontFamily: 'Georgia, serif', fontStyle: 'bold', stroke: '#2a1204', strokeThickness: 5 }).setOrigin(0.5), 440));
    this.keep(text(this, PX, 158, `${pips(it.rarity)}  ${rarityName(it.rarity).toUpperCase()}`, 15, RARITY_CSS[it.rarity], { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5));
    // vista previa
    let fighter = false;
    const g = this.add.graphics(); this.keep(g);
    g.fillStyle(0x000000, 0.35); g.fillRoundedRect(PX - 215, 174, 430, 228, 14); g.lineStyle(2, RARITY_COL[it.rarity], 0.9); g.strokeRoundedRect(PX - 215, 174, 430, 228, 14);
    const gl = this.add.image(PX, 300, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(RARITY_COL[it.rarity]).setAlpha(0.28).setScale(3).setDepth(-1); this.keep(gl);
    // v0.10 (arte externo): ilustración de la apariencia/pieza; el selector «Ilustración | En combate» permite ver la vista real del juego
    const aKey = this.artKeyFor(it), showArt = !!aKey && !this.pvLive;
    if (aKey) {
      const tg = (label: string, x: number, live: boolean): void => {
        const b = button(this, x, 190, label, () => { if (this.pvLive !== live) { audio.play('click'); this.pvLive = live; this.detail(false); } }, { w: 98, h: 26, size: 11 });
        b.setSelected(this.pvLive === live); b.setDepth(6); this.keep(b);
      };
      tg(t('shop.viewArt'), PX - 215 + 58, false); tg(t('shop.viewLive'), PX - 215 + 162, true);
    }
    if (showArt) {
      this.setView(null);
      const k = aKey!;
      void ensureArt(this, k).then(ok => {
        if (this.sys.settings.status >= Phaser.Scenes.SHUTDOWN || this.sel !== it) return;
        const im = ok ? this.placeArt(k, PX, k.startsWith('hero:') ? 292 : 296, k.startsWith('hero:') ? 226 : 380, k.startsWith('hero:') ? 226 : 196) : null;
        if (!im) { this.artFailed.add(k); this.detail(false); return; }
        this.keep(im); im.setAlpha(0); this.tweens.add({ targets: im, alpha: 1, duration: 180 });
      });
      this.keep(fit(text(this, PX, 420, t('shop.artNote'), 11, '#a89878', { fontStyle: 'italic', align: 'center' }).setOrigin(0.5), 430));
    } else if (it.cls || (it.cos && COS_BY_ID[it.cos]?.kind === 'ring')) {
      fighter = true;
      this.setView(this.cls, this.trialEquip(it), classChanged);
      if (it.cos && COS_BY_ID[it.cos].kind === 'ring') { const rg = this.add.graphics({ x: PX, y: 352 }).setDepth(-0.5); const a = COS_BY_ID[it.cos].art; this.ringSample(rg, a.c1 ?? 0xffffff, a.c2 ?? 0xffffff, a.style); this.keep(rg); }
    } else {
      this.setView(null);
      const cos = it.cos ? COS_BY_ID[it.cos] : undefined;
      if (cos?.kind === 'avatar') this.keep(avatar(this, PX, 290, 150, cos.id, progress.equipped.frame));
      else if (cos?.kind === 'frame') this.keep(avatar(this, PX, 290, 150, progress.equipped.avatar, cos.id));
      else if (cos?.kind === 'title') this.keep(fit(text(this, PX, 290, itemName(it), 34, '#f6d98a', { fontFamily: 'Georgia, serif', fontStyle: 'italic bold', stroke: '#2a1204', strokeThickness: 6 }).setOrigin(0.5), 400));
      else if (cos?.kind === 'fx') {
        fighter = true; this.setView(this.cls, this.trialEquip(null), classChanged); this.anim = 'victory';
        const run = (): void => { if (!this.sys.isActive() || this.sel !== it) return; for (const o of celebrate(this, cos.art.style as CelebStyle, cos.art.c1 ?? 0xffe08a, cos.art.c2 ?? 0xffffff, { x: PX - 200, y: 180, w: 400, h: 220 }, 50)) this.fxObjs.push(o); this.time.delayedCall(3200, run); };
        run();
      }
    }
    // controles de animación (sólo si hay luchador)
    if (fighter) this.animControls();
    // descripción
    let y = 456;
    const desc = it.cls || it.cos?.startsWith('rg_') ? `${t('shop.cosOnly')}\n${forClassText(it.cls)}` : t('shop.cosOnly');
    this.keep(text(this, PX, y, desc, 13, '#d8c9a2', { align: 'center', wordWrap: { width: 420 }, lineSpacing: 3 }).setOrigin(0.5, 0));
    y = 508;
    if (!owned && it.acquire.how === 'shop') this.keep(text(this, PX, y, t('shop.tryNote'), 13, '#9ad0ff', { fontStyle: 'italic' }).setOrigin(0.5));
    if (it.acquire.how === 'reward' && !owned) {
      const u = it.acquire.unlock; this.keep(fit(text(this, PX, y + 24, t('shop.reward', { how: unlockText(u as never) }), 14, '#f0d9a8', { align: 'center', wordWrap: { width: 420 } }).setOrigin(0.5), 420));
    }
    // precio y acciones
    if (it.acquire.how === 'shop' && !owned) {
      const gem = it.acquire.currency === 'gems', have = gem ? shop.gems : shop.coins, need = it.acquire.price - have;
      this.keep(glyph(this, PX - 74, 548, gem ? 'gem' : 'coin', 30, gem ? 0xc080ff : 0xffc84a));
      this.keep(text(this, PX - 50, 548, `${it.acquire.price}`, 28, need > 0 ? '#e88a7a' : '#ffe9a0', { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0, 0.5));
      this.keep(text(this, PX + 70, 548, tk(gem ? 'cur.gemsS' : 'cur.coinsS'), 14, '#c8b890').setOrigin(0, 0.5));
      if (need > 0) {
        this.keep(fit(text(this, PX, 580, t('shop.need', { n: need, cur: tk(gem ? 'cur.gemsS' : 'cur.coinsS') }), 14, '#ff9a8a', { fontStyle: 'bold' }).setOrigin(0.5), 440));
        this.keep(fit(text(this, PX, 596, gem ? t('shop.earnGems') : t('shop.earn'), 11, '#a89878', { align: 'center', wordWrap: { width: 430 } }).setOrigin(0.5, 0), 430));
      }
    }
    const act = !owned ? (it.acquire.how === 'shop' ? 'buy' : null) : eq ? (it.cos || it.acquire.how === 'starter' ? null : 'unequip') : 'equip';
    if (act) {
      const label = act === 'buy' ? t('shop.buy') : act === 'equip' ? t('shop.equip') : t('shop.unequip');
      const b = button(this, PX, owned ? 548 : 652, label, () => this.primary(), { w: 300, h: 50, size: 21, primary: act !== 'unequip' }); this.keep(b);
    } else if (eq) this.keep(text(this, PX, 548, '✓ ' + t('shop.equipped'), 20, '#8ff090', { fontStyle: 'bold' }).setOrigin(0.5));
    if (it.cls && owned) {
      const r = button(this, PX, 612, t('shop.restore'), () => this.restore(), { w: 280, h: 38, size: 14 }); this.keep(r);
    }
  }

  private animControls(): void {
    const y = 424, names: Anim[] = ['idle', 'run', 'attack', 'victory'];
    const mkBtn = (x: number, label: string, fn: () => void, w: number, sel = false): void => { const b = button(this, x, y, label, fn, { w, h: 34, size: 12 }); b.setSelected(sel); this.keep(b); };
    mkBtn(PX - 196, '◀', () => this.turn(-1), 40); mkBtn(PX + 196, '▶', () => this.turn(1), 40);
    names.forEach((n, i) => mkBtn(PX - 111 + i * 74, t(`wd.anim.${n}`), () => { this.anim = n; this.animT = 0; this.detail(false); }, 70, this.anim === n));
  }
  private turn(d: number): void { this.face += d * (Math.PI / 4); audio.play('hover'); }

  /** El luchador de la vista previa: se crea/actualiza con la clase y el equipamiento de prueba (carga a demanda las capas necesarias). */
  private setView(cls: ClassId | null, eq?: ClassEquip, rebuild = false): void {
    if (!cls) { this.view?.destroy(); this.view = null; this.viewCls = ''; this.viewTok++; return; }
    const my = ++this.viewTok, look = resolveEquipped(cls, eq);
    void ensurePacks(this, [cls]).catch(() => false)
      .then(() => ensureLayers(this, cls, look.layers.map(l => l.layer)).catch(() => false))
      .then(() => {
        if (!this.sys.isActive() || my !== this.viewTok) return;
        if (!this.view || this.viewCls !== cls || rebuild) { this.view?.destroy(); this.view = createSkin(this, cls, 0, look); this.view.setPreviewScale(1.3); this.viewCls = cls; }
        else (this.view as unknown as AtlasSkin).setLook?.(look);
      });
    void packFor;
  }

  override update(_t: number, dtMs: number): void {
    const v = this.view; if (!v) return;
    const dt = Math.min(0.05, dtMs / 1000); this.animT += dt;
    const s: ViewState = idleState(PX, 374, this.face);
    if (this.anim === 'run') { s.vx = Math.cos(this.face) * 200; s.vy = Math.sin(this.face) * 200; }
    else if (this.anim === 'victory') s.victory = true;
    else if (this.anim === 'attack' && this.animT > 1.1) { this.animT = 0; v.triggerSwing(false, 0.55); }
    v.update(s, dt, false);
  }

  // ------------------------------------------------------------------ acciones
  /** Acción principal del objeto seleccionado: comprar, equipar o quitar. */
  private primary(): void {
    const it = this.sel; if (!it || this.busy) return;
    if (!this.has(it)) { if (it.acquire.how === 'shop') this.askBuy(it); return; }
    if (this.isEquipped(it)) { if (!it.cos && it.acquire.how !== 'starter') this.unequip(it); return; }
    this.equip(it);
  }
  private askBuy(it: Item): void {
    if (it.acquire.how !== 'shop') return;
    const gem = it.acquire.currency === 'gems', have = gem ? shop.gems : shop.coins, cur = tk(gem ? 'cur.gemsS' : 'cur.coinsS');
    if (have < it.acquire.price) { audio.play('hover'); toast(this, t('shop.need', { n: it.acquire.price - have, cur }), 'lock', 0xe88a7a, 100); return; }
    this.busy = true;
    dialog(this, {
      title: t('shop.confirmTitle'), msg: t('shop.confirmMsg', { name: itemName(it), price: it.acquire.price, cur, left: have - it.acquire.price }), yes: t('shop.buy'),
      onYes: () => this.buy(it), onNo: () => { this.busy = false; },
    });
  }
  private buy(it: Item): void {
    const r = shopSvc.buy(it.id, `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
    if (!r.ok) {
      this.busy = false;
      toast(this, r.error === 'storage' ? t('shop.errStorage') : r.error === 'owned' ? t('shop.errOwned') : r.error === 'funds' ? t('shop.need', { n: r.missing ?? 0, cur: '' }) : t('shop.errGeneric'), 'lock', 0xe88a7a, 100);
      this.refreshCurrency(); return;
    }
    saveProgressNow(); this.refreshCurrency(); audio.play('buy');
    // animación de adquisición: destello y estallido en el panel de detalle
    const fl = this.add.image(PX, 330, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(RARITY_COL[it.rarity]).setScale(1).setAlpha(1).setDepth(70);
    this.tweens.add({ targets: fl, scale: 9, alpha: 0, duration: 700, onComplete: () => fl.destroy() });
    celebrate(this, 'fireworks', RARITY_COL[it.rarity], 0xffffff, { x: PX - 200, y: 180, w: 400, h: 220 }, 70);
    toast(this, t('shop.bought', { name: itemName(it) }), 'check', 0x8ff090, 100);
    this.rebuild(false);
    this.time.delayedCall(700, () => {
      dialog(this, { title: itemName(it), msg: t('shop.equipNow'), yes: t('shop.equipNowYes'), no: t('shop.later'), onYes: () => { this.equip(it); this.busy = false; }, onNo: () => { this.busy = false; } });
    });
  }
  private equip(it: Item): void {
    if (it.cos) { equipCos(progress, it.cos); saveProgressNow(); }
    else { const r = shopSvc.equip(this.cls, it.id); if (!r.ok) { toast(this, t('shop.errGeneric'), 'lock', 0xe88a7a, 100); return; } }
    audio.play('click'); toast(this, `${t('shop.equipped')}: ${itemName(it)}`, 'check', 0x8ff090, 100);
    this.rebuild(false);
  }
  private unequip(it: Item): void {
    const slot: EquipSlot | undefined = it.category === 'appearance' ? 'look' : it.slot; if (!slot) return;
    shopSvc.unequip(this.cls, slot); audio.play('click'); this.rebuild(false);
  }
  private restore(): void {
    this.busy = true;
    dialog(this, { title: t('shop.restore'), msg: t('wd.restoreAsk', { cls: className(this.cls) }), yes: t('shop.restore'), onYes: () => { shopSvc.restore(this.cls); this.busy = false; this.rebuild(false); }, onNo: () => { this.busy = false; } });
  }

  // ------------------------------------------------------------------ teclado
  private onKey(e: KeyboardEvent): void {
    if (!this.scene.isActive() || this.busy) return;
    const k = e.code, items = this.cards.filter(c => c.item), i = Math.max(0, items.findIndex(c => c.item === this.sel));
    const move = (n: number): void => { if (!items.length) return; const j = Phaser.Math.Clamp(i + n, 0, items.length - 1); audio.play('hover'); this.select(items[j].item, false); this.reveal(items[j]); };
    const cats = this.mode === 'store' ? CATS_STORE : CATS_INV;
    if (k === 'ArrowRight') move(1); else if (k === 'ArrowLeft') move(-1); else if (k === 'ArrowDown') move(COLS); else if (k === 'ArrowUp') move(-COLS);
    else if (k === 'KeyQ') this.setCat(cats[(cats.indexOf(this.cat) + cats.length - 1) % cats.length]);
    else if (k === 'KeyE') this.setCat(cats[(cats.indexOf(this.cat) + 1) % cats.length]);
    else if (k === 'Tab') this.setClass(FIGHTER_IDS[(FIGHTER_IDS.indexOf(this.cls as never) + (e.shiftKey ? 5 : 1)) % 6] as Playable);
    else if (k === 'KeyZ') this.turn(-1); else if (k === 'KeyX') this.turn(1);
    else if (k === 'Enter' || k === 'NumpadEnter') { if (e.repeat) return; audio.unlock(); this.primary(); }
    else if (k === 'Escape') { if (e.repeat) return; this.scene.start('menu'); }
    else return;
    e.preventDefault(); e.stopPropagation();
  }
  /** Desplaza la lista para que la tarjeta seleccionada quede a la vista. */
  private reveal(c: Card): void {
    const top = this.scroll.content.y - GY + c.y - CH / 2, bottom = top + CH; // posición relativa al área visible
    if (top < 0) this.scroll.scrollBy(top - 6); else if (bottom > GH - 8) this.scroll.scrollBy(bottom - (GH - 8) + 6);
  }
}
void GOLD;
