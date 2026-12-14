import { RULES } from './config';
import { AiController } from './ai';
import { Input, Match, SimEvent, emptyInput } from './match';

/**
 * Avanza la simulación a paso fijo a partir del tiempo real. Es lo que hace que el combate no dependa de
 * los fotogramas por segundo: con 30, 60 o 144 FPS pasa lo mismo. La pausa congela el tiempo de simulación
 * (cooldowns, estados, proyectiles) y un tirón grande de tiempo (cambio de ventana) nunca se acumula.
 */
export class MatchRunner {
  paused = false;
  private acc = 0;
  /** Máximo de tiempo real que se simula por fotograma. */
  static readonly MAX_FRAME = 0.1;
  private pendingPress: [Input['press'], Input['press']] = [{}, {}];
  private pendingLock: [boolean, boolean] = [false, false];

  constructor(readonly match: Match, public human: number | null, readonly ais: (AiController | null)[]) {}

  /** Registra una pulsación del jugador; se aplica en el próximo paso de simulación (no se pierde entre fotogramas). */
  press(side: number, slot: keyof Input['press']): void {
    this.pendingPress[side][slot] = true;
  }

  /** TAB: fijar o liberar el objetivo (se aplica en un único paso de simulación). */
  toggleLock(side: number): void { this.pendingLock[side] = true; }

  /** `humanInput` sólo se usa para el jugador humano; la IA decide sola. Devuelve los eventos producidos. */
  advance(realDt: number, humanInput: Input | null): SimEvent[] {
    if (this.paused) return [];
    this.acc += Math.min(Math.max(realDt, 0), MatchRunner.MAX_FRAME);
    const events: SimEvent[] = [];
    let steps = 0;
    while (this.acc >= RULES.fixedDt && steps < 8) {
      this.acc -= RULES.fixedDt;
      steps++;
      const inputs: [Input, Input] = [emptyInput(), emptyInput()];
      for (const side of [0, 1] as const) {
        const ai = this.ais[side];
        if (ai) inputs[side] = ai.think(this.match);
        else if (this.human === side && humanInput) {
          inputs[side] = { ...humanInput, press: { ...humanInput.press } };
        }
        // pulsaciones registradas entre fotogramas (una sola vez)
        const pp = this.pendingPress[side];
        for (const k of Object.keys(pp) as (keyof Input['press'])[]) inputs[side].press[k] = true;
        this.pendingPress[side] = {};
        if (this.pendingLock[side]) { inputs[side].lockToggle = true; this.pendingLock[side] = false; }
      }
      this.match.step(inputs);
      events.push(...this.match.drain());
    }
    if (steps === 8) this.acc = 0;
    return events;
  }

  /** Fracción de paso ya acumulada (0 a 1): sirve para dibujar entre dos pasos de simulación. */
  get alpha(): number { return this.acc / RULES.fixedDt; }

  pause(): void { this.paused = true; this.acc = 0; }
  resume(): void { this.paused = false; this.acc = 0; }
}
