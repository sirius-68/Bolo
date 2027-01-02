/* Days and times. They are saved in English ("Fri 20 Nov, 2 pm") so both people and the server read the same
   thing, and shown the way people say them, in the app's language. */
import { daysFr, hourFr } from '../../supabase/functions/_shared/fr';
import { isFr, locale, tr } from './lang';

const dayFmt = (x: Date) => x.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
/** A saved day ("Fri 20 Nov, 2 pm"), as today sees it ("Today, 2 pm"). Still English: for comparing. */
export function whenKey(when?: string | null): string {
  const w = (when || '').trim();
  if (!w) return '';
  const now = new Date();
  const tom = new Date(now.getTime() + 86400000);
  if (w.startsWith(dayFmt(now))) return 'Today' + w.slice(dayFmt(now).length);
  if (w.startsWith(dayFmt(tom))) return 'Tomorrow' + w.slice(dayFmt(tom).length);
  return w;
}
/** A saved day, said the way people say it ("Today, 2 pm", "Aujourd’hui, 14 h"). */
export function whenText(when?: string | null): string {
  const w = whenKey(when);
  if (!w || !isFr()) return w;
  const day = daysFr(w);
  if (day !== w) return day.charAt(0).toUpperCase() + day.slice(1);
  const i = w.indexOf(', ');
  return i < 0 ? tr(w) : `${tr(w.slice(0, i))}, ${hourFr(w.slice(i + 2))}`;
}
/** What a chat is about: "Kitchen tap", or "Kitchen tap · Today, 2 pm" once booked (the server writes it in English). */
export function topicText(s: string): string {
  const i = s.lastIndexOf(' · ');
  return i < 0 ? s : `${s.slice(0, i)} · ${whenText(s.slice(i + 3))}`;
}
/** "2:05 pm", or "14:05" in French. */
export function clock(ts: string | number | Date): string {
  const d = new Date(ts);
  if (isNaN(+d)) return '';
  return isFr() ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
}
export const weekday = (d: Date) => d.toLocaleDateString(locale(), { weekday: 'long' });
export const dayMonth = (d: Date) => d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
