import type Phaser from 'phaser';
import { t } from '../i18n';
import { detectPlatform, pickBanner, shouldRegisterSW, shouldWarmCache, type Banner, type PlatformInfo } from './pwaCore';

/**
 * PWA (v0.9): service worker (caché de recursos, actualizaciones), instalación, aviso para iPhone, pantalla encendida en combate.
 * Sólo se activa en la compilación `--pwa` (`__PWA__`); el HTML de un solo archivo y la app nativa (Capacitor) no registran nada.
 */
declare const __PWA__: boolean;

const K_INSTALL = 'arenaLegends.pwa.dismissInstall';
const K_IOS = 'arenaLegends.pwa.dismissIos';
const K_READY = 'arenaLegends.pwa.offlineReadySeen';
const num = (k: string): number => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const setNum = (k: string, v: number): void => { try { localStorage.setItem(k, String(v)); } catch { /* almacenamiento bloqueado */ } };

interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
interface WakeSentinel { release(): Promise<void> }

export interface PwaApi { state(): { banner: Banner; updateReady: boolean; canInstall: boolean; registered: boolean; controlled: boolean; platform: PlatformInfo }; checkUpdate(): Promise<void>; applyUpdate(): void }

export function initPwa(game: Phaser.Game): void {
  if (typeof __PWA__ === 'undefined' || !__PWA__) return;
  const nav = navigator as Navigator & { standalone?: boolean; connection?: { saveData?: boolean; effectiveType?: string }; wakeLock?: { request(t: 'screen'): Promise<WakeSentinel> }; storage?: { persist?: () => Promise<boolean> } };
  const native = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
  const platform = detectPlatform({ ua: nav.userAgent, maxTouchPoints: nav.maxTouchPoints, standaloneFlag: nav.standalone, displayStandalone: matchMedia('(display-mode: standalone)').matches, displayFullscreen: matchMedia('(display-mode: fullscreen)').matches, native });
  const st = { updateReady: false, canInstall: false, offlineReadyPending: false, registered: false, controlled: false };
  let reg: ServiceWorkerRegistration | undefined;
  let installEv: InstallEvent | undefined;
  let reloading = false; let updateRequested = false;
  const inFight = (): boolean => game.scene.isActive('fight');

  // ---- aviso (un solo elemento DOM, fuera del lienzo: no toca el diseño de las escenas) ----
  const box = document.createElement('div');
  box.id = 'pwa-toast'; box.setAttribute('role', 'status'); box.hidden = true;
  box.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom));z-index:50;max-width:min(92vw,560px);display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center;padding:10px 14px;border-radius:12px;background:rgba(18,12,7,.94);border:1px solid #d9b45a;color:#f1e3bd;font:600 13px/1.35 Georgia,serif;box-shadow:0 6px 24px rgba(0,0,0,.6);text-align:center';
  document.body.appendChild(box);
  const btn = (label: string, id: string, primary: boolean, fn: () => void): HTMLButtonElement => {
    const b = document.createElement('button'); b.textContent = label; b.id = id;
    b.style.cssText = `font:700 12px Georgia,serif;letter-spacing:1px;padding:8px 14px;border-radius:8px;cursor:pointer;min-height:36px;border:1px solid #d9b45a;${primary ? 'background:#d9b45a;color:#1a1008' : 'background:transparent;color:#d9b45a'}`;
    b.addEventListener('click', e => { e.stopPropagation(); fn(); }); return b;
  };
  let shown: Banner = 'none';
  const render = (): void => {
    const next = pickBanner({ ...st, platform, inFight: inFight(), dismissedInstallAt: num(K_INSTALL), dismissedIosAt: num(K_IOS), now: Date.now() });
    if (next === shown) return;
    shown = next; box.replaceChildren();
    if (next === 'none') { box.hidden = true; return; }
    const msg = document.createElement('span');
    msg.textContent = t(next === 'install' ? 'pwa.install' : next === 'iosHint' ? 'pwa.iosHint' : next === 'update' ? 'pwa.update' : 'pwa.offlineReady');
    box.appendChild(msg);
    if (next === 'install') { box.appendChild(btn(t('pwa.installBtn'), 'pwa-install', true, () => void doInstall())); box.appendChild(btn(t('pwa.later'), 'pwa-later', false, () => { setNum(K_INSTALL, Date.now()); render(); })); }
    else if (next === 'iosHint') box.appendChild(btn(t('pwa.ok'), 'pwa-ios-ok', false, () => { setNum(K_IOS, Date.now()); render(); }));
    else if (next === 'update') { box.appendChild(btn(t('pwa.updateBtn'), 'pwa-update', true, () => applyUpdate())); box.appendChild(btn(t('pwa.later'), 'pwa-update-later', false, () => { st.updateReady = false; render(); })); }
    else {
      const done = (): void => { st.offlineReadyPending = false; setNum(K_READY, 1); render(); };
      box.appendChild(btn(t('pwa.ok'), 'pwa-ready-ok', false, done));
      setTimeout(done, 8000);   // aviso informativo: se retira solo para no tapar el de instalación
    }
    box.hidden = false;
  };
  async function doInstall(): Promise<void> {
    if (!installEv) return;
    const ev = installEv; installEv = undefined; st.canInstall = false; render();
    try { await ev.prompt(); const r = await ev.userChoice; if (r.outcome !== 'accepted') setNum(K_INSTALL, Date.now()); } catch { /* el usuario cerró el diálogo */ }
  }
  function applyUpdate(): void {
    const w = reg?.waiting; if (!w) { location.reload(); return; }
    updateRequested = true;
    w.postMessage({ type: 'SKIP_WAITING' });   // al activarse llega «controllerchange» y se recarga una sola vez
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e as InstallEvent; st.canInstall = true; render(); });
  window.addEventListener('appinstalled', () => { st.canInstall = false; installEv = undefined; render(); });

  // ---- service worker ----
  if (shouldRegisterSW({ pwaBuild: true, hasSW: 'serviceWorker' in navigator, protocol: location.protocol, hostname: location.hostname, native })) {
    const sw = navigator.serviceWorker;
    const track = (r: ServiceWorkerRegistration): void => {
      const check = (): void => { if (r.waiting && sw.controller) { st.updateReady = true; render(); } };
      check();
      r.addEventListener('updatefound', () => { const n = r.installing; n?.addEventListener('statechange', () => { if (n.state === 'installed') check(); }); });
    };
    sw.addEventListener('controllerchange', () => { st.controlled = !!sw.controller; if (reloading || !updateRequested) return; reloading = true; location.reload(); });
    sw.addEventListener('message', (e: MessageEvent) => {
      if (e.data?.type === 'WARM_DONE' && !num(K_READY)) { st.offlineReadyPending = true; render(); }
    });
    sw.register('sw.js', { scope: './', updateViaCache: 'none' }).then(async r => {
      reg = r; st.registered = true; st.controlled = !!sw.controller; track(r);
      // al abrir la app con una versión nueva ya descargada y sin haber empezado a jugar: se aplica directamente
      if (r.waiting && sw.controller && performance.now() < 8000) { updateRequested = true; r.waiting.postMessage({ type: 'SKIP_WAITING' }); }
      const ready = await sw.ready;
      if (shouldWarmCache(nav.connection)) ready.active?.postMessage({ type: 'WARM' });
      nav.storage?.persist?.().catch(() => undefined);   // pide que el navegador no borre los recursos guardados
    }).catch(() => undefined);
    const poll = (): void => { reg?.update().catch(() => undefined); };
    setInterval(poll, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poll(); });
    window.addEventListener('online', poll);
  }

  // ---- pantalla encendida durante el combate ----
  let lock: WakeSentinel | undefined; let wantLock = false;
  const syncLock = async (): Promise<void> => {
    if (wantLock && !lock && document.visibilityState === 'visible' && nav.wakeLock) {
      try { lock = await nav.wakeLock.request('screen'); (lock as unknown as EventTarget).addEventListener('release', () => { lock = undefined; }); } catch { /* sin permiso o sin batería */ }
    } else if (!wantLock && lock) { const l = lock; lock = undefined; l.release().catch(() => undefined); }
  };
  document.addEventListener('visibilitychange', () => { void syncLock(); });
  setInterval(() => { const f = inFight(); if (f !== wantLock) { wantLock = f; void syncLock(); } render(); }, 1000);

  // ---- horizontal en el celular instalado (Android lo respeta; en iOS se ignora sin error) ----
  if ((platform.standalone || native) && (platform.android || platform.ios)) {
    const so = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    so.lock?.('landscape').catch(() => undefined);
  }
  render();
  (window as unknown as { __pwa: PwaApi }).__pwa = {
    state: () => ({ banner: shown, updateReady: st.updateReady, canInstall: st.canInstall, registered: st.registered, controlled: st.controlled, platform }),
    checkUpdate: async () => { await reg?.update(); },
    applyUpdate,
  };
}
