/**
 * Tolerancia al soltar una diagonal con el teclado: al levantar dos flechas "a la vez" siempre se suelta una unos milisegundos
 * antes que la otra, y el personaje quedaba mirando a un lado cardinal en lugar de la diagonal que se pretendía.
 * Si la diagonal se rompe y, antes de GRACE segundos, se suelta también la otra flecha, el personaje se detiene de inmediato
 * conservando la orientación diagonal (nunca se mueve de más). Si en cambio la otra flecha se mantiene, el cambio deliberado
 * a un solo eje se retrasa como máximo GRACE segundos.
 */
export const GRACE = 0.07;
export interface GraceState { diag: { mx: number; my: number } | null; broken: number }
export const newGrace = (): GraceState => ({ diag: null, broken: -1 });

export function applyGrace(st: GraceState, mx: number, my: number, now: number): { mx: number; my: number } {
  if (mx !== 0 && my !== 0) { st.diag = { mx, my }; st.broken = -1; return { mx, my }; }
  if (mx === 0 && my === 0) { st.diag = null; st.broken = -1; return { mx: 0, my: 0 }; }
  if (st.diag) {
    if (st.broken < 0) st.broken = now;
    if (now - st.broken < GRACE) return st.diag;
    st.diag = null; st.broken = -1;
  }
  return { mx, my };
}
