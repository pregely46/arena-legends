import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DISMISS_MS, detectPlatform, pickBanner, shouldRegisterSW, shouldWarmCache, type BannerState } from '../src/game/pwaCore';

const UA_IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const UA_IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.0.0 Mobile/15E148 Safari/604.1';
const UA_IPAD_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const UA_DESKTOP = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

test('detectPlatform: iPhone Safari, iPhone Chrome, iPad «escritorio», Android y PC', () => {
  assert.deepEqual(detectPlatform({ ua: UA_IPHONE_SAFARI }), { ios: true, android: false, standalone: false, safariIos: true, native: false });
  const c = detectPlatform({ ua: UA_IPHONE_CHROME }); assert.ok(c.ios && !c.safariIos);
  const pad = detectPlatform({ ua: UA_IPAD_DESKTOP, maxTouchPoints: 5 }); assert.ok(pad.ios && pad.safariIos);
  assert.ok(!detectPlatform({ ua: UA_IPAD_DESKTOP, maxTouchPoints: 0 }).ios, 'un Mac sin pantalla táctil no es iOS');
  const a = detectPlatform({ ua: UA_ANDROID }); assert.ok(a.android && !a.ios);
  const d = detectPlatform({ ua: UA_DESKTOP }); assert.ok(!d.android && !d.ios && !d.standalone);
});
test('detectPlatform: modo instalada (navigator.standalone o display-mode)', () => {
  assert.ok(detectPlatform({ ua: UA_IPHONE_SAFARI, standaloneFlag: true }).standalone);
  assert.ok(detectPlatform({ ua: UA_ANDROID, displayStandalone: true }).standalone);
  assert.ok(detectPlatform({ ua: UA_ANDROID, displayFullscreen: true }).standalone);
});
test('shouldRegisterSW: sólo PWA + soporte + https/localhost + fuera de la app nativa', () => {
  const base = { pwaBuild: true, hasSW: true, protocol: 'https:', hostname: 'pregely46.github.io', native: false };
  assert.equal(shouldRegisterSW(base), true);
  assert.equal(shouldRegisterSW({ ...base, protocol: 'http:', hostname: 'localhost' }), true);
  assert.equal(shouldRegisterSW({ ...base, protocol: 'http:', hostname: '127.0.0.1' }), true);
  assert.equal(shouldRegisterSW({ ...base, protocol: 'http:', hostname: '192.168.1.5' }), false, 'http en la red local no es contexto seguro');
  assert.equal(shouldRegisterSW({ ...base, protocol: 'file:', hostname: '' }), false, 'el HTML de doble clic no registra nada');
  assert.equal(shouldRegisterSW({ ...base, pwaBuild: false }), false, 'el build de un solo archivo no registra');
  assert.equal(shouldRegisterSW({ ...base, hasSW: false }), false);
  assert.equal(shouldRegisterSW({ ...base, native: true }), false, 'Capacitor ya trae los archivos dentro de la app');
});

const st = (o: Partial<BannerState> = {}): BannerState => ({ updateReady: false, canInstall: false, platform: detectPlatform({ ua: UA_ANDROID }), inFight: false, dismissedInstallAt: 0, dismissedIosAt: 0, offlineReadyPending: false, now: 1e12, ...o });
test('pickBanner: nunca durante un combate ni en la app nativa', () => {
  assert.equal(pickBanner(st({ inFight: true, updateReady: true, canInstall: true })), 'none');
  assert.equal(pickBanner(st({ updateReady: true, platform: detectPlatform({ ua: UA_ANDROID, native: true }) })), 'none');
});
test('pickBanner: prioridad actualización > listo sin conexión > instalar', () => {
  assert.equal(pickBanner(st({ updateReady: true, canInstall: true, offlineReadyPending: true })), 'update');
  assert.equal(pickBanner(st({ canInstall: true, offlineReadyPending: true })), 'offlineReady');
  assert.equal(pickBanner(st({ canInstall: true })), 'install');
  assert.equal(pickBanner(st()), 'none');
});
test('pickBanner: «ahora no» silencia la instalación 7 días; instalada no ofrece instalar', () => {
  const now = 1e12;
  assert.equal(pickBanner(st({ canInstall: true, dismissedInstallAt: now - 1000 })), 'none');
  assert.equal(pickBanner(st({ canInstall: true, dismissedInstallAt: now - DISMISS_MS - 1 })), 'install');
  assert.equal(pickBanner(st({ canInstall: true, platform: detectPlatform({ ua: UA_ANDROID, displayStandalone: true }) })), 'none');
});
test('pickBanner: pista de «Compartir» sólo en Safari de iPhone no instalada', () => {
  const sf = detectPlatform({ ua: UA_IPHONE_SAFARI });
  assert.equal(pickBanner(st({ platform: sf })), 'iosHint');
  assert.equal(pickBanner(st({ platform: sf, dismissedIosAt: 1e12 - 5 })), 'none');
  assert.equal(pickBanner(st({ platform: detectPlatform({ ua: UA_IPHONE_SAFARI, standaloneFlag: true }) })), 'none');
  assert.equal(pickBanner(st({ platform: detectPlatform({ ua: UA_IPHONE_CHROME }) })), 'none');
});
test('shouldWarmCache: no con ahorro de datos ni 2G', () => {
  assert.equal(shouldWarmCache(undefined), true);
  assert.equal(shouldWarmCache({ effectiveType: '4g' }), true);
  assert.equal(shouldWarmCache({ saveData: true, effectiveType: '4g' }), false);
  assert.equal(shouldWarmCache({ effectiveType: '2g' }), false);
});
test('plantilla del service worker: marcadores y reglas que no deben perderse', () => {
  const sw = readFileSync(new URL('../scripts/pwa/sw.template.js', import.meta.url), 'utf8');
  for (const m of ['__BUILD__', '__SHELL__', '__CORE__', '__LATER__']) assert.ok(sw.includes(m), m);
  const install = sw.split("addEventListener('install'")[1].split("addEventListener('activate'")[0];
  assert.ok(!install.includes('skipWaiting'), 'no debe saltar la espera sin que el jugador lo pida');
  assert.ok(sw.includes("url.origin !== self.location.origin") && sw.includes('return;'), 'no intercepta peticiones de otros orígenes (servidor de partidas, Supabase)');
});
