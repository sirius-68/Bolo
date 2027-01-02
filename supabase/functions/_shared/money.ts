// Prices in each country's own money. One list for the app, for notifications and for the server's AI.
// A price is kept as text with its currency first ("EUR 120", "XAF 7,500"); whole amounts only.
// Each currency: [sign, sign goes first in English, an ordinary price for a small job, the step for price ideas].
export const CUR: Record<string, [string, boolean, number, number]> = {
  EUR: ['€', true, 50, 5],
  GBP: ['£', true, 50, 5],
  USD: ['$', true, 60, 5],
  CHF: ['CHF', false, 80, 5],
  SEK: ['kr', false, 600, 50],
  NOK: ['kr', false, 600, 50],
  DKK: ['kr', false, 400, 25],
  ISK: ['kr', false, 8000, 500],
  PLN: ['zł', false, 200, 10],
  CZK: ['Kč', false, 1200, 50],
  HUF: ['Ft', false, 20000, 1000],
  RON: ['lei', false, 250, 10],
  RSD: ['RSD', false, 5000, 500],
  BAM: ['KM', false, 80, 5],
  MKD: ['MKD', false, 2500, 100],
  ALL: ['ALL', false, 4000, 100],
  MDL: ['MDL', false, 600, 50],
  UAH: ['UAH', false, 1200, 50],
  TRY: ['TL', false, 1500, 100],
  GEL: ['GEL', false, 100, 5],
  AMD: ['AMD', false, 15000, 1000],
  AZN: ['AZN', false, 60, 5],
  BYN: ['BYN', false, 100, 5],
  RUB: ['RUB', false, 3000, 100],
  CAD: ['$', true, 80, 5],
  AUD: ['$', true, 90, 5],
  XAF: ['FCFA', false, 5000, 500],
  XOF: ['FCFA', false, 5000, 500],
  NGN: ['NGN', false, 10000, 500],
  GHS: ['GHS', false, 150, 10],
  MAD: ['MAD', false, 200, 10],
  TND: ['TND', false, 50, 5],
};
/** Countries by currency (Bulgaria uses the euro since January 2026, Croatia since 2023). */
const BY: Record<string, string> = {
  EUR: 'AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK AD MC SM VA ME XK GP MQ GF RE YT PM BL MF AX',
  GBP: 'GB IM JE GG GI',
  USD: 'US PR VI GU AS MP',
  CHF: 'CH LI',
  SEK: 'SE',
  NOK: 'NO SJ',
  DKK: 'DK FO GL',
  ISK: 'IS',
  PLN: 'PL',
  CZK: 'CZ',
  HUF: 'HU',
  RON: 'RO',
  RSD: 'RS',
  BAM: 'BA',
  MKD: 'MK',
  ALL: 'AL',
  MDL: 'MD',
  UAH: 'UA',
  TRY: 'TR',
  GEL: 'GE',
  AMD: 'AM',
  AZN: 'AZ',
  BYN: 'BY',
  RUB: 'RU',
  CAD: 'CA',
  AUD: 'AU',
  XAF: 'CM GA CG TD CF GQ',
  XOF: 'SN CI ML BF NE TG BJ GW',
  NGN: 'NG',
  GHS: 'GH',
  MAD: 'MA',
  TND: 'TN',
};
const OF: Record<string, string> = {};
for (const [cur, list] of Object.entries(BY)) for (const iso of list.split(' ')) OF[iso] = cur;

/** The money of a country (US dollars where getit has no list for it). */
export const curOfCountry = (iso?: string | null): string => OF[String(iso || '').toUpperCase()] || 'USD';
export const known = (cur?: string | null): string => (cur && CUR[cur] ? cur : 'XAF');
/** The sign shown beside an amount ("€", "FCFA"). */
export const signOf = (cur: string) => CUR[known(cur)][0];
/** The lowest budget that makes sense (100 FCFA, 1 euro). */
export const leastOf = (cur: string) => Math.max(1, Math.round(CUR[known(cur)][2] / 50));

/** 1500 → "1,500" in English, "1 500" in French (with a space that never breaks). */
export const digits = (n: number, fr = false) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, fr ? '\u00a0' : ',');
/** 1500, EUR → "€1,500" in English, "1 500 €" in French. */
export function say(n: number, cur: string, fr = false): string {
  const [sign, first] = CUR[known(cur)];
  return first && !fr ? sign + digits(n) : `${digits(n, fr)}\u00a0${sign}`;
}
/** How a price is kept: "EUR 1,500". */
export const keep = (n: number, cur: string) => `${known(cur)} ${digits(n)}`;
/** "EUR 1,500 / month" → its parts; null when the text isn't a price. */
export function readPrice(s?: string | null): { n: number; cur: string; rest: string } | null {
  const m = String(s || '').match(/^\s*([A-Z]{3})\s*(\d[\d,. ]*)(.*)$/s);
  if (!m || !CUR[m[1]]) return null;
  const num = m[2].replace(/[,. ]+$/, '');
  return { n: +num.replace(/[^\d]/g, '') || 0, cur: m[1], rest: m[2].slice(num.length) + m[3] };
}
const CODES = Object.keys(CUR).join('|');
/** Every price inside a sentence the server wrote ("… for EUR 80", "… for 5,500 FCFA"), said the way people do. */
export function sayAll(s: string, fr = false): string {
  return s
    .replace(new RegExp(`\\b(${CODES}) (\\d+(?:,\\d{3})*)`, 'g'), (_, cur, n) => say(+n.replace(/,/g, ''), cur, fr))
    .replace(/\b(\d{1,3}(?:,\d{3})+|\d+) FCFA\b/g, (_, n) => say(+n.replace(/,/g, ''), 'XAF', fr));
}
