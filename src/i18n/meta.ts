import { ACH_BY_ID } from '../meta/achievements';
import { CHALLENGE_BY_ID, ChallengeInst } from '../meta/challenges';
import { COS_BY_ID, Unlock } from '../meta/cosmetics';
import { tk, getLang, num } from './index';
import { className } from './game';
import { t } from './index';

/** Textos de los datos de progresión (retos, logros, cosméticos) con sus parámetros. */
export const challengeText = (c: ChallengeInst): string => tk(`ch.${c.id}`, { n: num(CHALLENGE_BY_ID[c.id]?.target ?? 1), cls: c.cls ? className(c.cls) : '' });
export const achName = (id: string): string => tk(`ach.${id}.n`);
export function achDesc(id: string): string {
  const a = ACH_BY_ID[id];
  if (a?.cls) return tk('ach.master_class.d', { n: num(a.target), cls: className(a.cls) });
  return tk(`ach.${id}.d`, { n: num(a?.target ?? 1), cls: '' });
}
export const cosName = (id: string): string => tk(`cos.${id}`);
export function unlockText(u: Unlock): string {
  switch (u.t) {
    case 'default': return t('unlock.default');
    case 'shop': return t('unlock.shop');
    case 'level': return tk('unlock.level', { n: u.n });
    case 'ach': return tk('unlock.ach', { name: achName(u.id) });
    case 'rank': return tk('unlock.rank', { rank: tk(`rank.${['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master', 'legend'][u.idx]}`) });
    case 'mastery': return tk('unlock.mastery', { cls: className(u.cls), n: u.n });
    case 'wins': return tk('unlock.wins', { n: u.n });
    case 'streak': return tk('unlock.streak', { n: u.n });
  }
}
export const cosDef = (id: string): typeof COS_BY_ID[string] | undefined => COS_BY_ID[id];
/** Duración corta: «1 h 05 min», «4 min» o «35 s». */
export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s >= 3600) return tk('time.hm', { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60) });
  if (s >= 60) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return tk('time.sec', { n: s });
}
/** Tiempo hasta la renovación («5 h 20 min», «2 d 3 h»). */
export function fmtRemaining(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m >= 1440) return `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`;
  if (m >= 60) return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
  return `${m} min`;
}
export const fmtDate = (ms: number): string => new Date(ms).toLocaleDateString(getLang() === 'pt' ? 'pt-BR' : getLang(), { day: 'numeric', month: 'short', year: 'numeric' });
