/**
 * Piloto de música, animación y sonido de combate (v0.10.1-piloto). SÓLO PRESENTACIÓN:
 *  - decide qué variante del ataque básico (A/B/C) y qué sonido corresponde, a partir de eventos que la simulación YA emite;
 *  - no cambia daño, alcance, tiempos de lanzamiento/recuperación, velocidad de proyectiles, reglas, red ni datos del jugador;
 *  - sólo existe en la compilación `--pilot` (`__PILOT__`); en las demás no se instancia nada y la pista candidata no viaja en el HTML.
 */
import Phaser from 'phaser';
import { audio } from './audio';
import { DedupeWindow, ReactionGate, isPilotClass, mulberry32, nextVariant, reactionEligible, VARIANT_LETTER, type PilotClass, type Variant } from './pilotCore';
import type { CharacterSkin } from './skin';
import type { SimEvent } from '../sim/match';
import { t } from '../i18n';
import { TOK, button, menuBackdrop, text, title, panel } from './ui';
import { startWithPacks } from './loader';

declare const __PILOT__: boolean;
export const PILOT_BUILD = typeof __PILOT__ !== 'undefined' && __PILOT__;

export type PilotMode = 'original' | 'piloto';
let mode: PilotMode = 'original';
export const pilotMode = (): PilotMode => (PILOT_BUILD ? mode : 'original');
export const isPilot = (): boolean => PILOT_BUILD && mode === 'piloto';
export function setPilotMode(m: PilotMode): void { mode = PILOT_BUILD ? m : 'original'; audio.setPilot(mode === 'piloto'); }   // la etiqueta se refresca al mostrarse

export interface PilotLog { t: number; k: string; who?: number; v?: number; id?: number }

/** Controlador de presentación de un combate en modo Piloto. */
export class PilotFx {
  readonly log: PilotLog[] = [];
  private readonly last: [Variant | -1, Variant | -1] = [-1, -1];     // última variante usada por cada luchador (no repetir seguida)
  private readonly pend: [Variant | -1, Variant | -1] = [-1, -1];     // variante elegida en el cast, a la espera del swing/projectile
  private readonly cur: [Variant, Variant] = [0, 0];                  // variante del último ataque confirmado de cada luchador (para el impacto)
  private readonly lastReact: [Variant | -1, Variant | -1] = [-1, -1];
  private readonly rnd: () => number;
  readonly gate = new ReactionGate(0.2, 1.5);
  private readonly dedupe = new DedupeWindow(60);
  constructor(private readonly cls: readonly [string, string], private readonly views: readonly CharacterSkin[], seed: number, private readonly now: () => number) {
    this.rnd = mulberry32(seed);
  }
  private pc(i: number | undefined): PilotClass | null { return i !== undefined && isPilotClass(this.cls[i]) ? (this.cls[i] as PilotClass) : null; }
  private pan(x: number | undefined): number { return x === undefined ? 0 : Math.max(-0.6, Math.min(0.6, (x - 640) / 640 * 0.6)); }
  private push(k: string, who?: number, v?: number, id?: number): void { if (this.log.length < 4000) this.log.push({ t: this.now(), k, who, v, id }); }

  /** Elige la variante al empezar el lanzamiento (para que el gesto ya sea distinto durante la preparación). */
  cast(e: SimEvent): void {
    if (e.slot !== 'basic' || !this.pc(e.who)) return;
    this.choose(e.who!, e.windup ?? 0.12);
  }
  private choose(who: number, windup: number): Variant {
    const v = nextVariant(this.last[who], this.rnd());
    this.last[who] = v; this.pend[who] = v;
    this.views[who].setBasicVariant?.(v, windup + 0.32);
    this.push('pick', who, v);
    return v;
  }
  /** Un lanzamiento cancelado o corregido no deja variante colgada ni gesto a medias. */
  interrupted(e: SimEvent): void {
    const w = e.target; if (w === undefined || !this.pc(w)) return;
    this.pend[w] = -1; this.views[w].setBasicVariant?.(null); this.push('cancel', w);
  }
  /** Variante de este ataque básico (la pendiente o, si no hubo cast, una nueva); -1 si no es del piloto. Consume la pendiente. */
  take(e: SimEvent): Variant | -1 {
    if (e.slot !== 'basic' || !this.pc(e.who)) return -1;
    const w = e.who!; let v = this.pend[w];
    if (v < 0) v = this.choose(w, 0.02);
    this.pend[w] = -1; this.cur[w] = v as Variant;
    return v as Variant;
  }

  /** Sonido del tajo del Guerrero (movimiento: aire + acero). Devuelve false si el evento era repetido. */
  swing(e: SimEvent, v: Variant, landed: boolean): boolean {
    if (!this.dedupe.fresh(`s${e.who}:${Math.round(this.now() * 1000)}`, performance.now())) return false;
    this.push(landed ? 'swing+' : 'swing-', e.who, v);
    audio.pilot()?.warriorSwing(v, landed, { pan: this.pan(e.x) });
    return true;
  }
  /** Disparo del Cazador: suelta de la cuerda + silbido de la flecha en vuelo (sólo la flecha básica). */
  shot(e: SimEvent, v: Variant): boolean {
    if (!this.dedupe.fresh(`p${e.n}`, performance.now())) return false;
    this.push('shot', e.who, v, e.n);
    const s = audio.pilot(); if (!s) return true;
    s.archerRelease(v, { pan: this.pan(e.x) });
    if (e.n !== undefined) s.whistleStart(e.n, { pan: this.pan(e.x) });
    return true;
  }
  /** La flecha dejó de volar (acertó, chocó o expiró): se corta el silbido. */
  flightEnd(id: number | undefined): void { if (id !== undefined) { audio.pilot()?.whistleStop(id); this.push('flightEnd', undefined, undefined, id); } }
  /** Flecha contra columna/muro: sonido de material y nada más (la reacción del rival sólo nace de un `hit`). */
  arrowStone(e: SimEvent): void {
    if (!this.dedupe.fresh(`b${e.n}`, performance.now())) return;
    this.push('stone', undefined, undefined, e.n);
    audio.pilot()?.arrowStone({ pan: this.pan(e.x) });
  }

  /**
   * Golpe confirmado (evento `hit`): el sonido sigue SÓLO a lo que la simulación confirmó. Devuelve true si reemplaza el sonido de impacto original
   * (ataques básicos de los luchadores del piloto); si es false, la escena reproduce el sonido de siempre.
   */
  hit(e: SimEvent): boolean {
    const amount = e.amount ?? 0, who = e.who, tg = e.target;
    const key = `h${who}>${tg}:${e.slot}:${Math.round(this.now() * 1000)}:${Math.round(amount)}`;
    if (!this.dedupe.fresh(key, performance.now())) return true;         // repetido: no suena otra vez
    const s = audio.pilot(); if (!s) return false;
    if (amount > 0) this.push('hitev', who, undefined, tg);
    let handled = false;
    if (e.slot === 'basic' && this.pc(who)) {
      handled = true;
      if ((e.mitigated ?? 0) > 0) { s.block({ pan: this.pan(e.x) }); this.push('block', who); }
      else if (this.pc(who) === 'warrior') { s.warriorHit(this.cur[who!], { pan: this.pan(e.x) }); this.push('hit', who, this.cur[who!]); }
      else { s.arrowHit({ pan: this.pan(e.x) }); this.push('hit', who); }
      audio.duckMusic(0.14);
    }
    // reacción de voz del golpeado: 20 % de los golpes válidos, mínimo 1,5 s entre dos del mismo luchador; nunca por fallos, golpes sin daño ni daño periódico
    const pt = this.pc(tg);
    if (pt && tg !== undefined && reactionEligible(e) && this.gate.try(tg, this.now(), this.rnd())) {
      const v = nextVariant(this.lastReact[tg], this.rnd()); this.lastReact[tg] = v;
      s.reaction(pt, v, { pan: this.pan(e.x) }); this.push('react', tg, v);
    }
    return handled;
  }
  stop(): void { audio.pilot()?.stopAll(); }
}

// ------------------------------------------------------------------ selector temporal Original / Piloto
export const PILOT_FIGHT = { player: 'warrior', rival: 'archer', difficulty: 'normal', mode: 'duel', ranked: false, arena: 'coliseum' } as const;

export class PilotScene extends Phaser.Scene {
  constructor() { super('pilot'); }
  create(): void {
    menuBackdrop(this, 0.55, 'dim');
    setChip(false);
    audio.music(null);
    title(this, 640, 86, t('pilot.title'), 56).setOrigin(0.5);
    text(this, 640, 150, t('pilot.sub'), 20, TOK.muted).setOrigin(0.5);
    let sel: PilotMode = pilotMode();
    const cards: Record<PilotMode, ReturnType<typeof button>> = {} as never;
    const mk = (m: PilotMode, x: number, d: string): void => {
      panel(this, x, 340, 480, 280, 0.8);
      cards[m] = button(this, x, 250, t(m === 'original' ? 'pilot.original' : 'pilot.piloto'), () => { sel = m; for (const k of ['original', 'piloto'] as PilotMode[]) cards[k].setSelected(k === sel); }, { w: 400, h: 84, size: 40, primary: m === 'piloto' });
      cards[m].setSelected(m === sel);
      text(this, x, 360, d, 22, TOK.cream, { align: 'center', wordWrap: { width: 420 } }).setOrigin(0.5);
    };
    mk('original', 380, t('pilot.origDesc')); mk('piloto', 900, t('pilot.pilDesc'));
    button(this, 640, 570, t('pilot.go'), () => { audio.unlock(); setPilotMode(sel); startWithPacks(this, 'fight', { ...PILOT_FIGHT }, [PILOT_FIGHT.player, PILOT_FIGHT.rival]); }, { w: 420, h: 76, size: 34, primary: true });
    text(this, 640, 650, t('pilot.note'), 15, TOK.muted).setOrigin(0.5);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => setChip(true));
  }
}

let chipEl: HTMLElement | null = null;
/** Pequeña etiqueta fija (abajo a la izquierda) con el modo activo; al tocarla se vuelve al selector. */
export function initPilotChip(game: Phaser.Game): void {
  if (!PILOT_BUILD || chipEl) return;
  const el = document.createElement('button'); chipEl = el; el.id = 'pilotChip'; el.type = 'button';
  el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;font:700 12px/1 system-ui,sans-serif;color:#f3ebdd;background:rgba(16,18,24,.78);border:1px solid #a96c37;border-radius:6px;padding:7px 10px;opacity:.72;display:none;touch-action:manipulation';
  el.addEventListener('click', ev => { ev.stopPropagation(); for (const sc of game.scene.getScenes(true)) game.scene.stop(sc.scene.key); audio.music(null); game.scene.start('pilot'); });
  document.body.appendChild(el);
}
function refreshChip(): void { if (chipEl) chipEl.textContent = t('pilot.chip', { mode: t(mode === 'piloto' ? 'pilot.piloto' : 'pilot.original') }); }
export function setChip(show: boolean): void { if (!chipEl) return; refreshChip(); chipEl.style.display = show ? 'block' : 'none'; }
export { VARIANT_LETTER };
