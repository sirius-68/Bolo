/* Money and distance the way people say them where they live.
   A request has a currency (data.cur, set from where the person asking is); every offer on it is in that currency.
   A worker's own starting prices carry theirs. Older ones have none: they were all made in FCFA. */
import { db } from '../data/db';
import { countryByIso, deviceCountry } from '../data/countries';
import { CUR, curOfCountry, digits, keep, known, leastOf, readPrice, say, sayAll, signOf } from '../../supabase/functions/_shared/money';
import { isFr, tr } from './lang';

export { keep, known, leastOf, readPrice };
/** The country I am in: where my area is, else my phone's. */
export const myCountry = () => countryByIso(db.user.country)?.iso || deviceCountry().iso;
export const myCur = () => curOfCountry(myCountry());
/** The currency of a request (or of anything that may carry one). */
export const curOf = (x?: { cur?: any; budget?: any } | null) => known(x?.cur || readPrice(x?.budget)?.cur);
export const sign = (cur: string) => signOf(cur);
/** An ordinary price for a small job, and the step between price ideas. */
export const usual = (cur: string) => ({ base: CUR[known(cur)][2], step: CUR[known(cur)][3] });
/** A number alone, with its thousands: "7,500", or "7 500" in French. */
export const num = (n: number) => digits(n, isFr());

/** A price as people read it. "EUR 120" (how the server keeps it) → "€120" or "120 €"; a number needs its currency.
    Words that aren't a price ("Agreed by call") are shown in the app's language. */
export function money(s?: string | number | null, cur = 'XAF'): string {
  if (s == null || s === '') return '';
  if (typeof s === 'number') return say(s, cur, isFr());
  const p = readPrice(s);
  if (p) return say(p.n, p.cur, isFr()) + p.rest;
  return /^\d[\d,]*$/.test(s.trim()) ? say(+s.replace(/,/g, ''), cur, isFr()) : tr(s);
}
/** The number in a price ("XAF 7,500" → 7500). */
export const amount = (s?: string | number | null) => (typeof s === 'number' ? s : readPrice(s)?.n ?? (+String(s || '').replace(/[^\d]/g, '') || 0));
/** Prices inside a sentence the server wrote. */
export const moneyIn = (s: string) => sayAll(s, isFr());

/** Where paying by phone is an everyday thing. Elsewhere people pay in cash or by bank transfer. */
const PHONE_MONEY = /^(CM|GA|CG|CF|TD|SN|CI|ML|BF|NE|TG|BJ|GH|KE|UG|TZ|RW|ZM|MG|MZ|GN|SL|LR|GM|CD)$/;
export const phoneMoney = () => PHONE_MONEY.test(myCountry());

/* ---------------- distance: miles in the US and the UK, kilometres elsewhere ---------------- */
const miles = () => /^(US|GB|PR|VI|GU|IM|JE|GG)$/.test(myCountry());
/** 1.4 → "1.4 km" or "0.9 mi". A round range (5 km) stays a round number (3 mi). */
export function distText(km: number, round = false): string {
  if (!km) return '';
  const n = miles() ? km * 0.6214 : km;
  const s = round || n >= 10 ? String(Math.max(1, Math.round(n))) : n.toFixed(1);
  return `${isFr() ? s.replace('.', ',') : s}\u00a0${miles() ? 'mi' : 'km'}`;
}

/** A town and a neighbourhood as examples, from the person's own country. */
const TOWNS: Record<string, [string, string]> = {
  CM: ['Buea', 'Molyko'], FR: ['Lyon', 'Croix-Rousse'], BE: ['Liège', 'Outremeuse'], CH: ['Lausanne', 'Ouchy'], LU: ['Esch-sur-Alzette', 'Belval'],
  GB: ['Leeds', 'Headingley'], IE: ['Cork', 'Douglas'], US: ['Austin', 'Hyde Park'], CA: ['Montréal', 'Rosemont'], DE: ['Köln', 'Ehrenfeld'], AT: ['Graz', 'Lend'],
  NL: ['Utrecht', 'Lombok'], ES: ['Valencia', 'Ruzafa'], PT: ['Porto', 'Cedofeita'], IT: ['Bologna', 'Navile'], PL: ['Kraków', 'Kazimierz'], SE: ['Göteborg', 'Majorna'],
  NO: ['Bergen', 'Sandviken'], DK: ['Aarhus', 'Trøjborg'], FI: ['Tampere', 'Kaleva'], CZ: ['Brno', 'Židenice'], HU: ['Szeged', 'Rókus'], RO: ['Cluj-Napoca', 'Mănăștur'],
  BG: ['Plovdiv', 'Kapana'], GR: ['Patra', 'Psila Alonia'], HR: ['Split', 'Varoš'], RU: ['Kazan', 'Vakhitovsky'], SN: ['Dakar', 'Yoff'], CI: ['Abidjan', 'Cocody'], NG: ['Ibadan', 'Bodija'], GH: ['Kumasi', 'Adum'],
};
export const townExample = () => TOWNS[myCountry()]?.[0] || 'Lyon';
export const homeExample = () => TOWNS[myCountry()]?.[1] || 'Croix-Rousse';
