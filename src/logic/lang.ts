/* The app's language: English or French. It follows the phone until someone picks one (You → Language).
   Text in the code is written in English inside tr('…'); src/lang/fr.ts holds the French for each one.
   A text with changing parts names them: tr('{f} is on the way', { f }).
   Lists the app also stores or sends to the server (when, services, reasons) stay in English there and are
   translated where they are shown: tr(value). scripts/check-lang.mjs fails when a French line is missing. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FR } from '../lang/fr';
import { serverFr } from '../../supabase/functions/_shared/fr';
import { sayAll } from '../../supabase/functions/_shared/money';

export type Lang = 'en' | 'fr';
export const LANGS: [Lang, string][] = [
  ['en', 'English'],
  ['fr', 'Français'],
];
const KEY = 'getit.lang';
let chosen: Lang | null = null;
let phone: Lang | null = null;

/** The phone's own language, when the app has it (English otherwise). */
function phoneLang(): Lang {
  if (phone) return phone;
  try {
    const code = String(require('expo-localization').getLocales?.()[0]?.languageCode || '').toLowerCase();
    phone = code === 'fr' ? 'fr' : 'en';
  } catch {
    phone = 'en';
  }
  return phone;
}
export const lang = (): Lang => chosen || phoneLang();
export const isFr = () => lang() === 'fr';
/** For dates and numbers ("22 nov.", "1 500"). */
export const locale = () => (isFr() ? 'fr-FR' : 'en-GB');

const subs = new Set<() => void>();
/** Told when the language changes (the whole app is drawn again: see app/_layout.tsx). */
export function onLang(f: () => void) {
  subs.add(f);
  return () => void subs.delete(f);
}
export async function loadLang() {
  try {
    const v = await AsyncStorage.getItem(KEY);
    if (v === 'en' || v === 'fr') chosen = v;
  } catch {}
}
export function setLang(l: Lang) {
  if (l === lang() && chosen) return;
  chosen = l;
  AsyncStorage.setItem(KEY, l).catch(() => {});
  subs.forEach((f) => f());
}

type Vars = Record<string, string | number | null | undefined>;
/* A few names are said more plainly than they are stored. */
const EN: Record<string, string> = {
  'Payroll and CNPS': 'Payroll and social security',
  'Haircut and barbing': 'Haircuts and barbering',
  'Makeup and gele': 'Makeup and head ties',
  'Snacks and small chops': 'Snacks and finger food',
};
const lowFirst = (s: string) => (/^.[A-ZÀ-Ý0-9]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
let small: Record<string, string> | null = null;
/** "house wiring", said in the middle of a sentence, is found under "House wiring". */
function inside(v: string): string | undefined {
  if (v !== v.toLowerCase()) return undefined;
  if (!small) {
    small = {};
    for (const [k, x] of Object.entries(FR)) if (k.length < 48 && !k.includes('{') && /^[A-Z]/.test(k)) small[k.toLowerCase()] = lowFirst(x);
  }
  return small[v];
}
/** Parts that are people, places and people's own words: never translated. */
const OWN = /^(f|f2|name|first|who|title|need|place|city|area|country|typed|contact|msg|note|p|me|r)$/;
/** One part of a sentence: a trade, a service or a word like "offers" is translated; anything else stays as it is. */
function part(k: string, v: string, fr: boolean): string {
  if (OWN.test(k)) return v;
  if (!fr) return EN[v] || (EN_SMALL[v] ?? v);
  const hit = FR[v] ?? inside(v);
  return hit === undefined ? v : frSpaces(hit);
}
const EN_SMALL: Record<string, string> = Object.fromEntries(Object.entries(EN).map(([k, v]) => [k.toLowerCase(), lowFirst(v)]));
/** Put the parts in. In French, "de" and "que" lose their e before a vowel: "le profil d’Amina". */
export function fill(text: string, vars: Vars | undefined, fr: boolean): string {
  if (!vars) return text;
  return text.replace(/(\b(?:[dD]e|[qQ]ue) )?\{(\w+)\}/g, (all, pre: string | undefined, k: string) => {
    if (!(k in vars)) return all;
    const v = vars[k] == null ? '' : typeof vars[k] === 'string' ? part(k, vars[k] as string, fr) : String(vars[k]);
    if (pre && fr && /^[aeiouàâäéèêëîïôöùûü]/i.test(v)) return pre.slice(0, -2) + '’' + v;
    return (pre || '') + v;
  });
}
/** French puts a space that never breaks before ? ! : ; and inside « ». */
export const frSpaces = (s: string) => s.replace(/ ([?!:;»%€])/g, '\u00a0$1').replace(/« /g, '«\u00a0');

/** A text in the app's language. What isn't in the French list is shown as written. */
export function tr(text: string, vars?: Vars): string {
  if (isFr()) {
    const hit = FR[text] ?? (vars ? undefined : inside(text));
    if (hit !== undefined) return fill(frSpaces(hit), vars, true);
    return fill(text, vars, true);
  }
  return fill(EN[text] || text, vars, false);
}
/** A text the server wrote (a notification, a step of the agent, a line in a chat): prices said the way people say
    them, and French when the app is in French. Never for what a person typed. */
export const said = (text: string): string => (isFr() ? serverFr(text) : sayAll(text));
