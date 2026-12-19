/**
 * Lógica pura de la PWA (v0.9): sin DOM ni Phaser, para poder probarla con node:test.
 * La parte con DOM (service worker, avisos, wake lock) vive en `pwa.ts`.
 */
export interface PlatformInfo { ios: boolean; android: boolean; standalone: boolean; safariIos: boolean; native: boolean }

/** Detecta plataforma a partir de datos del navegador (el iPad moderno se presenta como «Macintosh» con pantalla táctil). */
export function detectPlatform(i: { ua: string; maxTouchPoints?: number; standaloneFlag?: boolean; displayStandalone?: boolean; displayFullscreen?: boolean; native?: boolean }): PlatformInfo {
  const ua = i.ua || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (i.maxTouchPoints ?? 0) > 1);
  const android = /Android/i.test(ua);
  const standalone = !!(i.standaloneFlag || i.displayStandalone || i.displayFullscreen);
  // En iOS sólo Safari puede «Añadir a pantalla de inicio»: Chrome/Firefox/Edge/Opera para iOS llevan CriOS/FxiOS/EdgiOS/OPiOS (y desde iOS 16.4 también pueden, pero el menú es otro).
  const safariIos = ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\//.test(ua);
  return { ios, android, standalone, safariIos, native: !!i.native };
}

/** ¿Registrar el service worker? Sólo en la compilación PWA, con soporte, en https o localhost, y nunca dentro de la app nativa (Capacitor). */
export function shouldRegisterSW(i: { pwaBuild: boolean; hasSW: boolean; protocol: string; hostname: string; native: boolean }): boolean {
  if (!i.pwaBuild || !i.hasSW || i.native) return false;
  if (i.protocol === 'https:') return true;
  return i.protocol === 'http:' && (i.hostname === 'localhost' || i.hostname === '127.0.0.1' || i.hostname === '[::1]');
}

export type Banner = 'none' | 'install' | 'iosHint' | 'update' | 'offlineReady';

export interface BannerState {
  updateReady: boolean; canInstall: boolean; platform: PlatformInfo; inFight: boolean;
  /** marca de tiempo (ms) del último «ahora no» de instalación; 0 = nunca */
  dismissedInstallAt: number; dismissedIosAt: number; offlineReadyPending: boolean; now: number;
}
export const DISMISS_MS = 7 * 24 * 3600 * 1000;

/** Qué aviso corresponde mostrar ahora. Nunca durante un combate; la actualización tiene prioridad; nunca ya instalada ni en la app nativa. */
export function pickBanner(s: BannerState): Banner {
  if (s.inFight || s.platform.native) return 'none';
  if (s.updateReady) return 'update';
  if (s.offlineReadyPending) return 'offlineReady';
  if (s.platform.standalone) return 'none';
  if (s.canInstall && s.now - s.dismissedInstallAt > DISMISS_MS) return 'install';
  if (s.platform.safariIos && !s.canInstall && s.now - s.dismissedIosAt > DISMISS_MS) return 'iosHint';
  return 'none';
}

/** ¿Conviene precargar todo el contenido en segundo plano? No con «ahorro de datos» ni conexiones 2G/3G lentas. */
export function shouldWarmCache(c: { saveData?: boolean; effectiveType?: string } | undefined): boolean {
  if (!c) return true;
  if (c.saveData) return false;
  return !(c.effectiveType === 'slow-2g' || c.effectiveType === '2g');
}
