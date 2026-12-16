import type { BackupBody } from '../meta/backup';
import type { Profile } from '../meta/profile';
import type { Progress } from '../meta/progress';

/** Arma el cuerpo de una copia de seguridad (sin teclas ni datos del sistema: sólo preferencias propias del juego). */
export const backupBodyOf = (profile: Profile, progress: Progress, settings: unknown, shop?: unknown): BackupBody => ({ profile, progress, settings, ...(shop !== undefined ? { shop } : {}) });

/** Descarga un texto como archivo (copia de seguridad). */
export function downloadText(name: string, text: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
/** Abre el selector de archivos y devuelve el texto del elegido (null si se cancela o falla). */
export function pickTextFile(): Promise<string | null> {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.style.display = 'none';
    let done = false; const fin = (v: string | null): void => { if (!done) { done = true; i.remove(); res(v); } };
    i.onchange = (): void => { const f = i.files?.[0]; if (!f || f.size > 2_000_000) return fin(null); const r = new FileReader(); r.onload = (): void => fin(String(r.result)); r.onerror = (): void => fin(null); r.readAsText(f); };
    i.addEventListener('cancel', () => fin(null));
    document.body.appendChild(i); i.click();
  });
}
