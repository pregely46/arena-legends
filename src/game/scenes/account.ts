import Phaser from 'phaser';
import { FIGHTER_IDS, ClassId } from '../../sim/config';
import { Loadout } from '../../net/protocol';
import { AuthErr } from '../../net/auth';
import { audio } from '../audio';
import { online, AccountData } from '../netSession';
import { applyViewport } from '../layout';
import { settings } from '../settings';
import { button, fit, menuBackdrop, panel, text, title } from '../ui';
import { openDialog, DialogHandle } from '../domDialog';
import { onKeys } from '../widgets';
import { t } from '../../i18n';
import { className } from '../../i18n/game';
import { itemName } from '../../i18n/shop';
import { CATALOG } from '../../shop/catalog';
import type { Item } from '../../shop/types';
import type { UiKey } from '../../i18n/ui';

type Playable = Exclude<ClassId, 'dummy'>;
type Tab = 'profile' | 'ranking' | 'friends' | 'history' | 'shop';
const TABS: Tab[] = ['profile', 'ranking', 'friends', 'history', 'shop'];
const RARITY_COL: Record<string, string> = { common: '#cfc6b0', uncommon: '#7fe08a', rare: '#6ab4ff', epic: '#c58cff', legendary: '#ffb347' };

const authMsg = (c: AuthErr): string => t(`acc.err.${c}` as UiKey);
export const apiMsg = (c: string): string => t(`err.${c}` as UiKey);

/** Diálogo de inicio de sesión / registro / recuperación (Supabase Auth). Llama a `done(true)` si quedó con sesión iniciada. */
export function authDialog(mode: 'login' | 'register' | 'recover', done: (signed: boolean) => void, close: () => void): DialogHandle {
  const auth = online.getAuth()!;
  const swap = (m: 'login' | 'register' | 'recover'): void => { h.close(); h = authDialog(m, done, close); };
  const common = { cancel: t('acc.cancel'), onCancel: () => { h.close(); close(); } };
  let h: DialogHandle;
  if (mode === 'recover') {
    h = openDialog({ title: t('acc.recoverTitle'), intro: t('acc.recoverIntro'), fields: [{ id: 'email', label: t('acc.email'), type: 'email', auto: 'email', max: 120 }], ok: t('acc.send'),
      links: [{ label: t('acc.backLogin'), fn: () => swap('login') }], ...common,
      onOk: async v => { const r = await auth.recover(String(v.email).trim()); if (!r.ok) return authMsg(r.code); h.setMsg(t('acc.recoverSent'), 'ok'); return null; } });
  } else if (mode === 'register') {
    h = openDialog({ title: t('acc.registerTitle'), intro: t('acc.registerIntro'), fields: [
      { id: 'email', label: t('acc.email'), type: 'email', auto: 'email', max: 120 },
      { id: 'pass', label: t('acc.password'), type: 'password', auto: 'new-password', max: 72, hint: t('acc.passHint') },
      { id: 'pass2', label: t('acc.password2'), type: 'password', auto: 'new-password', max: 72 }], ok: t('acc.register'),
      links: [{ label: t('acc.haveAccount'), fn: () => swap('login') }], ...common,
      onOk: async v => {
        if (v.pass !== v.pass2) return t('acc.err.mismatch');
        const r = await auth.signUp(String(v.email).trim(), String(v.pass));
        if (!r.ok) return authMsg(r.code);
        if (r.d) { h.close(); done(true); return null; }
        h.setMsg(t('acc.confirmSent'), 'ok'); return null;      // el proyecto exige confirmar el correo
      } });
  } else {
    h = openDialog({ title: t('acc.loginTitle'), intro: t('acc.loginIntro'), fields: [
      { id: 'email', label: t('acc.email'), type: 'email', auto: 'email', max: 120 },
      { id: 'pass', label: t('acc.password'), type: 'password', auto: 'current-password', max: 72 }], ok: t('acc.login'),
      links: [{ label: t('acc.noAccount'), fn: () => swap('register') }, { label: t('acc.forgot'), fn: () => swap('recover') }], ...common,
      onOk: async v => { const r = await auth.signIn(String(v.email).trim(), String(v.pass)); if (!r.ok) return authMsg(r.code); h.close(); done(true); return null; } });
  }
  return h;
}

export class AccountScene extends Phaser.Scene {
  private tab: Tab = 'profile';
  private content: Phaser.GameObjects.GameObject[] = [];
  private tabBtns: ReturnType<typeof button>[] = [];
  private head!: Phaser.GameObjects.Text;
  private note!: Phaser.GameObjects.Text;
  private dlg: DialogHandle | null = null;
  private offSub: (() => void) | null = null;
  private token = 0;
  // estado de cada pestaña
  private scope: 'world' | 'country' | 'friends' | 'class' = 'world';
  private lbCls: Playable = 'warrior';
  private lbOff = 0;
  private shopCat: 'appearance' | 'weapon' | 'equipment' | 'profile' = 'appearance';
  private shopPage = 0;
  private cls: Playable = 'warrior';
  constructor() { super('account'); }

  init(d?: { tab?: Tab }): void { this.tab = d?.tab ?? 'profile'; this.content = []; this.tabBtns = []; this.dlg = null; this.lbOff = 0; this.shopPage = 0; }

  create(): void {
    applyViewport(this); audio.music('menu'); this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.72, 'dim', 'bg_hall_dim');
    title(this, 640, 40, t('acc.title'), 40);
    panel(this, 640, 372, 1040, 560, 0.8);
    this.cls = (settings.playerClass as Playable) ?? 'warrior'; this.lbCls = this.cls;
    this.head = fit(text(this, 640, 82, '', 15, '#d8c9a2', { stroke: '#000', strokeThickness: 2 }).setOrigin(0.5), 980);
    this.note = fit(text(this, 640, 636, '', 15, '#ffd27a', { stroke: '#000', strokeThickness: 3, align: 'center' }).setOrigin(0.5), 980);
    button(this, 640, 682, t('acc.back'), () => this.scene.start('online'), { w: 300, h: 40, size: 18 });
    onKeys(this, e => { if (e.key === 'Escape' && !this.dlg) this.scene.start('online'); });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.offSub?.(); this.dlg?.close(); });
    this.offSub = online.subscribe(() => { if (this.sys.isActive() && online.invite) this.say(t('acc.invited', { n: online.invite.from, c: online.invite.code })); });
    if (!online.signedIn) { this.signedOutView(); return; }
    this.boot();
  }

  private say(msg: string): void { this.note.setText(msg); this.tweens.killTweensOf(this.note); this.note.setAlpha(1); this.tweens.add({ targets: this.note, alpha: 0, delay: 4000, duration: 600 }); }
  private clear(): void { for (const o of this.content) o.destroy(); this.content = []; }
  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T { this.content.push(o); return o; }
  private tx(x: number, y: number, s: string, size = 16, col = '#f4ead6', w = 940, origin = 0): Phaser.GameObjects.Text { return this.keep(fit(text(this, x, y, s, size, col, { stroke: '#000', strokeThickness: 2 }).setOrigin(origin, 0.5), w)); }
  private btn(x: number, y: number, label: string, fn: () => void, w = 200, h = 36, size = 15, primary = false): ReturnType<typeof button> { return this.keep(button(this, x, y, label, fn, { w, h, size, primary })); }

  // ------------------------------------------------------------------ sin sesión
  private signedOutView(): void {
    this.head.setText('');
    if (!online.accountsConfigured) {
      this.tx(640, 250, t('acc.unconfigured'), 22, '#ffd27a', 900, 0.5);
      this.tx(640, 300, t('acc.unconfiguredSub'), 16, '#d8c9a2', 900, 0.5);
      return;
    }
    this.tx(640, 220, t('acc.signedOut'), 24, '#fff6df', 900, 0.5);
    this.tx(640, 262, t('acc.signedOutSub'), 16, '#d8c9a2', 900, 0.5);
    this.btn(640, 350, t('acc.login'), () => this.openAuth('login'), 360, 54, 22, true);
    this.btn(640, 418, t('acc.register'), () => this.openAuth('register'), 360, 54, 22);
    this.tx(640, 490, t('acc.offlineOk'), 14, '#a89878', 900, 0.5);
  }
  private openAuth(mode: 'login' | 'register' | 'recover'): void {
    this.dlg?.close();
    this.dlg = authDialog(mode, signed => { this.dlg = null; if (signed) { online.disconnect(); this.clear(); this.boot(); } }, () => { this.dlg = null; });
  }

  // ------------------------------------------------------------------ con sesión
  private boot(): void {
    this.clear();
    TABS.forEach((k, i) => { const b = button(this, 640 + (i - 2) * 200, 124, t(`acc.tab.${k}` as UiKey), () => this.go(k), { w: 190, h: 38, size: 16 }); this.tabBtns.push(b); });
    this.head.setText(t('acc.connecting'));
    void online.connect().then(async ok => {
      if (!this.sys.isActive()) return;
      if (!ok) { this.head.setText(online.error === 'auth_invalid' ? t('acc.sessionExpired') : t('online.st.unreachable')); if (online.error === 'auth_invalid') { void online.signOut().then(() => { if (this.sys.isActive()) { this.tabBtns.forEach(b => b.destroy()); this.tabBtns = []; this.signedOutView(); } }); } return; }
      if (!online.isAccount) { this.head.setText(t('acc.sessionExpired')); return; }
      await online.refreshAccount();
      this.go(this.tab);
    });
  }

  private go(k: Tab): void {
    this.tab = k; this.clear(); this.token++;
    this.tabBtns.forEach((b, i) => b.setSelected(TABS[i] === k));
    const a = online.account;
    this.head.setText(a ? `${a.profile.display_name}${a.rating ? ` · ${t('acc.ratingN', { n: a.rating.rating })}` : ''} · 🪙 ${a.wallet.coins} · 💎 ${a.wallet.gems}` : '');
    ({ profile: () => this.vProfile(), ranking: () => void this.vRanking(), friends: () => void this.vFriends(), history: () => void this.vHistory(), shop: () => this.vShop() })[k]();
  }
  private fail(code: string): void { this.say(apiMsg(code)); }

  // ---- perfil
  private vProfile(): void {
    const a = online.account; if (!a) { this.tx(640, 300, t('err.unavailable'), 20, '#ff9a8a', 900, 0.5); return; }
    const p = a.progress, r = a.rating;
    this.tx(180, 200, a.profile.display_name, 30, '#ffe49a', 700);
    this.tx(180, 236, `${a.profile.country ? a.profile.country + ' · ' : ''}${a.profile.favorite_class ? className(a.profile.favorite_class) : t('acc.noFav')}`, 15, '#d8c9a2', 700);
    const L = [
      r ? t('acc.rankedLine', { r: r.rating, g: r.games, w: r.wins, l: r.losses, p: r.peak }) : t('acc.rankedNone'),
      t('acc.onlineLine', { m: p.matches, w: p.wins, l: p.losses, s: p.best_streak }),
      t('acc.walletLine', { c: a.wallet.coins, g: a.wallet.gems, i: a.inventory.length }),
      t('acc.xpLine', { n: p.xp }),
      t('acc.privacyLine', { pr: a.profile.show_presence ? t('acc.yes') : t('acc.no'), rq: a.profile.accept_friend_requests ? t('acc.yes') : t('acc.no') }),
    ];
    L.forEach((s, i) => this.tx(180, 290 + i * 34, s, 17, '#f4ead6', 780));
    this.btn(960, 220, t('acc.editProfile'), () => this.editProfile(), 260, 44, 17, true);
    if (!a.wallet.welcome_claimed) this.btn(960, 280, t('acc.welcomeGift'), () => void this.claim(), 260, 44, 17);
    this.btn(960, 340, t('acc.logout'), () => void this.logout(), 260, 44, 17);
    this.tx(180, 520, t('acc.separate'), 13, '#a89878', 940);
  }
  private async claim(): Promise<void> {
    const r = await online.api<{ coins: number }>('welcome.claim');
    if (!r.ok) { this.fail(r.code); return; }
    await online.refreshAccount(); this.say(t('acc.welcomeOk', { n: r.d.coins })); this.go('profile');
  }
  private async logout(): Promise<void> { await online.signOut(); this.scene.start('online'); }
  private editProfile(): void {
    const a = online.account!; this.dlg?.close();
    this.dlg = openDialog({ title: t('acc.editProfile'), intro: t('acc.nameRules'), fields: [
      { id: 'name', label: t('acc.name'), max: 16, value: a.profile.display_name },
      { id: 'country', label: t('acc.country'), max: 2, value: a.profile.country ?? '', hint: t('acc.countryHint') }],
      checks: [{ id: 'presence', label: t('acc.showPresence'), value: a.profile.show_presence }, { id: 'requests', label: t('acc.acceptRequests'), value: a.profile.accept_friend_requests }],
      ok: t('acc.save'), cancel: t('acc.cancel'), onCancel: () => { this.dlg?.close(); this.dlg = null; },
      onOk: async v => {
        const top = Object.entries(a.mastery).sort((x, y) => y[1].wins - x[1].wins || y[1].matches - x[1].matches)[0]?.[0] ?? a.profile.favorite_class;
        const r = await online.api('profile.set', { name: String(v.name), country: String(v.country).toUpperCase() || null, fav: top ?? null, presence: !!v.presence, requests: !!v.requests });
        if (!r.ok) return apiMsg(r.code);
        this.dlg?.close(); this.dlg = null; await online.refreshAccount(); this.go('profile'); this.say(t('acc.saved')); return null;
      } });
  }

  // ---- ranking
  private async vRanking(): Promise<void> {
    const tok = this.token;
    const scopes: ('world' | 'country' | 'friends' | 'class')[] = ['world', 'country', 'friends', 'class'];
    scopes.forEach((sc, i) => { const b = this.btn(300 + i * 215, 170, t(`acc.scope.${sc}` as UiKey) + (sc === 'class' ? ` · ${className(this.lbCls)}` : ''), () => { if (sc === 'class' && this.scope === 'class') { this.lbCls = FIGHTER_IDS[(FIGHTER_IDS.indexOf(this.lbCls) + 1) % FIGHTER_IDS.length] as Playable; } this.scope = sc; this.lbOff = 0; this.go('ranking'); }, 205, 34, 14); b.setSelected(this.scope === sc); });
    const loading = this.tx(640, 330, t('acc.loading'), 18, '#d8c9a2', 900, 0.5);
    const r = await online.api<{ rows: { pos: number; user_id: string; name: string; country: string | null; score: number; wins: number; games: number; winrate: number | null }[]; me: { pos: number; score?: number } | null }>('lb',
      { scope: this.scope, cls: this.scope === 'class' ? this.lbCls : undefined, offset: this.lbOff });
    if (tok !== this.token || !this.sys.isActive()) return;
    loading.destroy();
    if (!r.ok) { this.tx(640, 330, apiMsg(r.code), 18, '#ff9a8a', 900, 0.5); return; }
    const { rows, me } = r.d;
    if (!rows.length) { this.tx(640, 330, t('acc.rankEmpty'), 18, '#d8c9a2', 900, 0.5); return; }
    this.tx(190, 214, '#', 13, '#d9b45a'); this.tx(240, 214, t('acc.col.name'), 13, '#d9b45a'); this.tx(620, 214, this.scope === 'class' ? t('acc.col.wins') : t('acc.col.rating'), 13, '#d9b45a');
    this.tx(740, 214, t('acc.col.wins'), 13, '#d9b45a'); this.tx(840, 214, t('acc.col.games'), 13, '#d9b45a'); this.tx(940, 214, t('acc.col.wr'), 13, '#d9b45a');
    rows.forEach((x, i) => {
      const y = 244 + i * 26;
      const col = x.name === online.account?.profile.display_name ? '#ffe49a' : '#f4ead6';
      this.tx(190, y, String(x.pos), 15, col); this.tx(240, y, `${x.name}${x.country ? '  ' + x.country : ''}`, 15, col, 360);
      this.tx(620, y, String(this.scope === 'class' ? x.wins : x.score), 15, col); this.tx(740, y, String(x.wins), 15, col); this.tx(840, y, String(x.games), 15, col); this.tx(940, y, x.winrate === null ? '-' : `${x.winrate}%`, 15, col);
    });
    this.tx(190, 626 - 40, me ? t('acc.yourPos', { n: me.pos }) : t('acc.noPos'), 15, '#ffd27a', 500);
    if (this.lbOff > 0) this.btn(840, 586, '◀', () => { this.lbOff = Math.max(0, this.lbOff - 15); this.go('ranking'); }, 70, 34);
    if (rows.length >= 15) this.btn(930, 586, '▶', () => { this.lbOff += 15; this.go('ranking'); }, 70, 34);
  }

  // ---- amigos
  private async vFriends(): Promise<void> {
    const tok = this.token;
    this.btn(900, 170, t('acc.findPlayer'), () => this.findPlayer(), 260, 36, 15, true);
    const loading = this.tx(640, 330, t('acc.loading'), 18, '#d8c9a2', 900, 0.5);
    const r = await online.api<{ user_id: string; name: string; country: string | null; status: 'pending' | 'accepted'; incoming: boolean; presence: string | null; rating: number | null }[]>('friends');
    if (tok !== this.token || !this.sys.isActive()) return;
    loading.destroy();
    if (!r.ok) { this.tx(640, 330, apiMsg(r.code), 18, '#ff9a8a', 900, 0.5); return; }
    if (!r.d.length) { this.tx(640, 330, t('acc.friendsEmpty'), 18, '#d8c9a2', 900, 0.5); return; }
    const order = [...r.d].sort((a, b) => Number(b.incoming) - Number(a.incoming) || (a.status === 'pending' ? 1 : 0) - (b.status === 'pending' ? 1 : 0));
    order.slice(0, 9).forEach((f, i) => {
      const y = 216 + i * 40;
      const pres = f.status !== 'accepted' ? '' : f.presence === 'online' ? `● ${t('acc.pres.online')}` : f.presence === 'room' ? `● ${t('acc.pres.room')}` : f.presence === 'match' ? `● ${t('acc.pres.match')}` : f.presence === 'offline' ? `○ ${t('acc.pres.offline')}` : '';
      this.tx(190, y, `${f.name}${f.rating !== null ? `  ·  ${f.rating}` : ''}`, 17, '#f4ead6', 330);
      this.tx(530, y, f.status === 'pending' ? (f.incoming ? t('acc.pending.in') : t('acc.pending.out')) : pres, 14, f.presence === 'offline' ? '#a89878' : '#8fe08f', 230);
      if (f.status === 'pending' && f.incoming) { this.btn(840, y, t('acc.accept'), () => void this.respond(f.user_id, 'accept'), 130, 32, 14, true); this.btn(985, y, t('acc.reject'), () => void this.respond(f.user_id, 'reject'), 130, 32, 14); }
      else if (f.status === 'pending') this.btn(985, y, t('acc.cancelReq'), () => void this.respond(f.user_id, 'reject'), 130, 32, 14);
      else this.btn(985, y, t('acc.remove'), () => void this.respond(f.user_id, 'remove'), 130, 32, 14);
    });
  }
  private async respond(id: string, action: 'accept' | 'reject' | 'remove'): Promise<void> { const r = await online.api('friend.respond', { id, action }); if (!r.ok) this.fail(r.code); this.go('friends'); }
  private findPlayer(): void {
    this.dlg?.close();
    let results: { user_id: string; name: string; country: string | null }[] = [];
    const h = openDialog({ title: t('acc.findPlayer'), intro: t('acc.findIntro'), fields: [{ id: 'q', label: t('acc.name'), type: 'search', max: 16 }], ok: t('acc.search'), cancel: t('acc.close'),
      onCancel: () => { h.close(); this.dlg = null; this.go('friends'); },
      onOk: async v => {
        const r = await online.api<typeof results>('friend.search', { q: String(v.q) });
        if (!r.ok) return apiMsg(r.code);
        results = r.d; box.replaceChildren();
        if (!results.length) return t('acc.noResults');
        for (const p of results) {
          const b = document.createElement('button'); b.type = 'button'; b.textContent = `+ ${p.name}${p.country ? ' (' + p.country + ')' : ''}`; b.style.cssText = 'display:block;width:100%;margin:4px 0;padding:9px;text-align:left;font:15px Trebuchet MS;border-radius:7px;border:2px solid #6b5230;background:#3a2a1e;color:#fff6df;cursor:pointer';
          b.onclick = async () => { const q = await online.api<{ status: string }>('friend.add', { id: p.user_id }); h.setMsg(q.ok ? (q.d.status === 'accepted' ? t('acc.nowFriends') : t('acc.requestSent')) : apiMsg(q.code), q.ok ? 'ok' : 'err'); if (q.ok) b.disabled = true; };
          box.appendChild(b);
        }
        return null;
      } });
    const box = document.createElement('div'); h.el.querySelector('form')!.insertBefore(box, h.el.querySelector('.msg'));
    this.dlg = h;
  }

  // ---- historial
  private async vHistory(): Promise<void> {
    const tok = this.token;
    const loading = this.tx(640, 330, t('acc.loading'), 18, '#d8c9a2', 900, 0.5);
    const r = await online.api<{ match_id: string; t: string; mode: string; outcome: string; class: string; rival_class: string; rival: string; duration_ms: number; rating_delta: number | null; damage_dealt: number; damage_taken: number; counted: boolean; reason: string }[]>('history');
    if (tok !== this.token || !this.sys.isActive()) return;
    loading.destroy();
    if (!r.ok) { this.tx(640, 330, apiMsg(r.code), 18, '#ff9a8a', 900, 0.5); return; }
    if (!r.d.length) { this.tx(640, 330, t('acc.historyEmpty'), 18, '#d8c9a2', 900, 0.5); return; }
    r.d.slice(0, 12).forEach((m, i) => {
      const y = 190 + i * 34, col = m.outcome === 'win' ? '#8fe08f' : m.outcome === 'loss' ? '#ff9a8a' : '#d8c9a2';
      const d = new Date(m.t);
      this.tx(180, y, t(`acc.out.${m.outcome}` as UiKey), 16, col, 110);
      this.tx(300, y, `vs ${m.rival} · ${className(m.class)} ↔ ${className(m.rival_class)}`, 15, '#f4ead6', 430);
      this.tx(740, y, `${t(`acc.mode.${m.mode}` as UiKey)}${m.rating_delta !== null && m.mode === 'ranked' ? ` ${m.rating_delta >= 0 ? '+' : ''}${m.rating_delta}` : ''}${m.counted ? '' : ' · ' + t('acc.notCounted')}`, 14, '#d8c9a2', 250);
      this.tx(1000, y, `${Math.round(m.duration_ms / 1000)} s · ${d.toLocaleDateString()}`, 13, '#a89878', 150);
    });
  }

  // ---- tienda online
  private vShop(): void {
    const a = online.account; if (!a) return;
    const cats: ('appearance' | 'weapon' | 'equipment' | 'profile')[] = ['appearance', 'weapon', 'equipment', 'profile'];
    cats.forEach((c, i) => { const b = this.btn(270 + i * 190, 170, t(`acc.shopcat.${c}` as UiKey), () => { this.shopCat = c; this.shopPage = 0; this.go('shop'); }, 180, 34, 14); b.setSelected(this.shopCat === c); });
    // la clase para la que se compra/equipa
    this.btn(1040, 170, className(this.cls), () => { this.cls = FIGHTER_IDS[(FIGHTER_IDS.indexOf(this.cls) + 1) % FIGHTER_IDS.length] as Playable; settings.playerClass = this.cls; this.go('shop'); }, 130, 34, 14);
    const own = new Set(a.inventory);
    const list = CATALOG.filter(it => it.available && it.acquire.how === 'shop' && this.inCat(it));
    if (!list.length) { this.tx(640, 330, t('acc.shopEmpty'), 18, '#d8c9a2', 900, 0.5); return; }
    const per = 8, pages = Math.ceil(list.length / per); this.shopPage = Math.min(this.shopPage, pages - 1);
    const eq = this.equippedOf(a, this.cls);
    list.slice(this.shopPage * per, this.shopPage * per + per).forEach((it, i) => {
      const y = 216 + i * 42, acq = it.acquire as { currency: 'coins' | 'gems'; price: number }, has = own.has(it.id);
      this.tx(190, y, itemName(it), 17, RARITY_COL[it.rarity] ?? '#f4ead6', 400);
      this.tx(600, y, has ? t('acc.owned') : `${acq.currency === 'coins' ? '🪙' : '💎'} ${acq.price}`, 16, has ? '#8fe08f' : '#ffe49a', 150);
      if (!has) this.btn(960, y, t('acc.buy'), () => void this.buy(it), 160, 34, 15, true);
      else { const key = this.keyOf(it), on = key ? eq[key] === (it.cos ?? it.id) || eq[key] === it.id : false; this.btn(960, y, on ? t('acc.unequip') : t('acc.equip'), () => void this.equip(it, !on), 160, 34, 15); }
    });
    this.tx(190, 600, t('acc.pageN', { a: this.shopPage + 1, b: pages }), 14, '#a89878', 300);
    if (this.shopPage > 0) this.btn(840, 590, '◀', () => { this.shopPage--; this.go('shop'); }, 70, 34);
    if (this.shopPage < pages - 1) this.btn(930, 590, '▶', () => { this.shopPage++; this.go('shop'); }, 70, 34);
  }
  private inCat(it: Item): boolean {
    const mine = !it.cls || it.cls === this.cls;
    switch (this.shopCat) {
      case 'appearance': return mine && it.category === 'appearance';
      case 'weapon': return mine && it.category === 'weapon';
      case 'equipment': return mine && it.category === 'equipment';
      case 'profile': return ['avatar', 'frame', 'title', 'effect'].includes(it.category);
    }
  }
  private keyOf(it: Item): keyof Loadout | null {
    if (it.slot) return it.slot;
    if (it.category === 'appearance') return 'look';
    if (it.category === 'avatar') return 'avatar'; if (it.category === 'frame') return 'frame'; if (it.category === 'title') return 'title';
    return null;
  }
  private equippedOf(a: AccountData, cls: Playable): Loadout { return { ...(a.loadout.common ?? {}), ...(a.loadout[cls] ?? {}) }; }
  private async buy(it: Item): Promise<void> {
    const op = `buy-${it.id}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;       // id único por intento; reintentos de red reutilizan el mismo
    const r = await online.api<{ coins: number; gems: number }>('shop.buy', { item: it.id, op });
    if (!r.ok) { this.fail(r.code); return; }
    await online.refreshAccount(); this.say(t('acc.bought', { n: itemName(it) })); this.go('shop');
  }
  private async equip(it: Item, on: boolean): Promise<void> {
    const a = online.account!, key = this.keyOf(it); if (!key) return;
    const identity = key === 'avatar' || key === 'frame' || key === 'title' || key === 'ring';
    const slot = identity ? 'common' : this.cls;
    const cur: Loadout = { ...(a.loadout[slot] ?? {}) };
    const val = identity ? (it.cos ?? it.id) : it.id;
    if (on) (cur as Record<string, string>)[key] = val; else delete (cur as Record<string, string | undefined>)[key];
    const r = await online.api('loadout.save', { cls: slot, loadout: cur });
    if (!r.ok) { this.fail(r.code); return; }
    await online.refreshAccount(); this.go('shop');
  }
}
