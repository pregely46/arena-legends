/** Dirección de sprite (sin Phaser: se prueba en Node). */
/** Dirección (0..7: N, NE, E, SE, S, SO, O, NO) más cercana a un ángulo de pantalla (0 = este, +π/2 = sur). */
export function dirIndex(angle: number): number {
  return (((Math.round(angle / (Math.PI / 4)) + 2) % 8) + 8) % 8;
}
/** Centro angular de una dirección. */
export function dirAngle(d: number): number { return (d - 2) * (Math.PI / 4); }
