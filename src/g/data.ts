/* What the getit screens need from the data model: the mode (hiring or working), turning what someone
   typed into a trade, and finding workers for it. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { db, Person, Post } from '../data/db';
import { CATS, detectCat } from '../data/catalog';
import { serviceFor, servicesOf } from '../../supabase/functions/_shared/services';
import { supabase } from '../lib/supabase';
import { bump } from '../logic/live';
import { cityLabel, kmOf } from '../logic/core';
import { PROFILE_COLS, PROFILE_RAW, haversine, isBlocked, personFrom } from '../logic/server';
import { isFr, tr } from '../logic/lang';
import { whenKey, whenText } from '../logic/when';
import { amount, distText, leastOf, money, myCountry, myCur, readPrice } from '../logic/money';

/* ---------------- hiring or working ---------------- */
export const mode = (): 'hire' | 'work' => (db.user.mode === 'work' ? 'work' : 'hire');
export const working = () => mode() === 'work';
export function setMode(m: 'hire' | 'work') {
  db.user.mode = m;
  bump();
}

/* ---------------- first start ---------------- */
const STARTED = 'getit.started';
let started = false;
/** True once someone has gone past the opening screen on this phone (so it isn't shown on every start). */
export const hasStarted = () => started;
export function markStarted() {
  started = true;
  AsyncStorage.setItem(STARTED, '1').catch(() => {});
}
export async function loadStarted() {
  try {
    started = (await AsyncStorage.getItem(STARTED)) === '1';
  } catch {}
}
export function forgetStarted() {
  started = false;
  AsyncStorage.removeItem(STARTED).catch(() => {});
}

/** "Molyko, Buea" when both are known, the city alone, or a prompt to choose. */
export function areaLabel() {
  const home = (db.PR.area?.home || '').trim();
  const city = cityLabel();
  if (home && city && home.toLowerCase() !== city.toLowerCase()) return `${home}, ${city}`;
  return city || home || tr('Choose your area');
}
/** False until a city or neighbourhood is known (from location, or chosen by hand). */
export const hasArea = () => !!(cityLabel() || (db.PR.area?.home || '').trim());

/* ---------------- what do you need? ---------------- */
/** Everyday needs shown under "Or pick one": [what people say, the trade]. */
export const NEEDS: [string, string][] = [
  ['Leaking kitchen sink', 'Plumber'],
  ['Power cut in two rooms', 'Electrician'],
  ['Sew a dress for a wedding', 'Tailor'],
  ['Deep clean a 3-room house', 'Cleaner'],
  ['Car won’t start', 'Mechanic'],
  ['Braids at home', 'Hairdresser'],
];

/** Words that point to a trade. Checked in order; the first trade with a match wins. */
const HINTS: [string, RegExp][] = [
  ['Plumber', /plumb|leak|sink|tap\b|faucet|pipe|toilet|drain|water heater|shower/],
  ['Electrician', /electric|power|light|socket|wiring|wire\b|fuse|breaker|generator|bulb|switch/],
  ['Tailor', /tailor|sew|dress|kaba|cloth|trouser|hem\b|alter|zip/],
  ['Cleaner', /clean|laundry|wash|tidy|mop|dust/],
  ['Mechanic', /mechanic|car\b|engine|brake|tyre|tire|oil change|motor|bike/],
  ['Hairdresser', /hair|braid|barber|wig|cornrow|weave|shave/],
  ['Builder', /build|brick|wall|roof|tile|cement|paint|mason|carpent|door|window/],
  ['Driver', /driver|drive me|ride|pick ?up|drop/],
  ['Delivery', /deliver|parcel|package|courier|send .* to/],
  ['Cook', /cook|chef|cater|food for|meal/],
  ['Nanny', /nanny|babysit|child ?care|look after my (child|kid|baby)/],
  ['Teacher', /teach|tutor|lesson|homework|math|english class/],
  ['Designer', /design|logo|flyer|poster|banner/],
  ['Developer', /develop|website|web ?site|app\b|software|program/],
  ['Security', /security|guard|watchman/],
  ['Nurse', /nurse|injection|care for (my )?(mother|father|parent)|elderly/],
  ['Farmer', /farm|harvest|plant\b|weeding/],
  ['Events', /event|wedding plan|decorat|dj\b|mc\b|party/],
  ['Writer', /write|cv\b|letter|translate|proofread/],
  ['Accountant', /account|tax|bookkeep|payroll/],
];
/** The same in French, for words without their accents (see plain). Whole-sentence cases come first. */
const HINTS_FR: [string, RegExp][] = [
  ['Builder', /fuite.*(toit|plafond)|toit.*fuite/],
  ['Nurse', /prise de sang|infirm|piqure|pansement|personne agee|soins\b|kine(si)?\b|massage/],
  ['Electrician', /machine a laver|lave-?(linge|vaisselle)|electri|courant|\bprises?\b|lumiere|ampoule|disjonct|cabl|interrupteur|lustre|compteur|solaire|\bclim|frigo|refrigerateur|groupe electrogene/],
  ['Plumber', /plomb|fuite|evier|robinet|tuyau|toilette|\bwc\b|lavabo|douche|baignoire|chauffe-?eau|canalisation|bouche|siphon/],
  ['Tailor', /couture|couturi|coudre|cousu|robe\b|retouche|ourlet|pantalon|costume|rideau|fermeture eclair|vetement/],
  ['Hairdresser', /coiff|tresse|cheveu|barbier|\bbarbe\b|perruque|tissage|maquill|ongle|manucure/],
  ['Mechanic', /mecan|voiture|moteur|frein|pneu|vidange|batterie|\bmoto\b|scooter|embrayage|carross|garagiste/],
  ['Cleaner', /\bmenag|nettoy|lessive|repass|laver|vitre/],
  ['Delivery', /livr(er|aison|eur)|colis|coursier|paquet/],
  ['Driver', /chauffeur|conduire|conducteur|conduite|aeroport|demenag|camion|\btaxi/],
  ['Nanny', /nounou|baby|garde d.?enfant|garder (mes|mon|ma|les|nos) (enfant|fils|fille|bebe|petit)/],
  ['Cook', /cuisinier|cuisiner|traiteur|repas|gateau|patiss|\bchef\b|\bbuffet/],
  ['Teacher', /\bcours\b|\bprof\b|professeur|devoirs|soutien scolaire|\bmaths?\b|lecon|examen|\bbac\b/],
  ['Builder', /macon|carrel|peint|peindre|\btoit|toiture|\bmurs?\b|plafond|menuis|charpent|\bporte\b|fenetre|soud(er|eur|ure)|beton|renov|travaux|platre|parquet|bricol|monter un meuble/],
  ['Designer', /graphi|\blogo|affiche|carte de visite/],
  ['Developer', /site (web|internet)|application|\bappli\b|logiciel|developpeur|informaticien/],
  ['Security', /gardien|vigile|securite|videosurveillance/],
  ['Farmer', /agricul|recolte|jardin|pelouse|gazon|\bhaie|elevage/],
  ['Events', /mariage|\bfete|evenement|\bsono\b|animateur|anniversaire|bapteme/],
  ['Writer', /\bcv\b|lettre|redact|tradu(ire|ct)|relecture|discours/],
  ['Accountant', /comptab|impot|fiche de paie|bilan comptable/],
  ['Coach', /coach|musculation|entraineur|\byoga/],
  ['Sales', /vendeur|commercial\b|publicite|reseaux sociaux/],
  ['Admin', /secretaire|saisie|assistant/],
];
/** Lower case, without accents, with plain apostrophes. */
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'");
/** The trade for what someone typed ("my sink is leaking" → Plumber), or null when nothing fits. */
export function tradeFor(text: string): string | null {
  const q = text.toLowerCase().trim();
  if (!q) return null;
  const exact = CATS.find(([c]) => q === c.toLowerCase() || q === pluralEn(c) || q === tr(c).toLowerCase() || q === plural(c));
  if (exact) return exact[0];
  // both languages are read whatever the app is in; its own comes first
  const en = () => HINTS.find(([, re]) => re.test(q))?.[0];
  const fr = () => HINTS_FR.find(([, re]) => re.test(plain(q)))?.[0];
  const hint = isFr() ? fr() || en() : en() || fr();
  if (hint) return hint;
  const named = CATS.find(([c]) => q.includes(c.toLowerCase()) || q.includes(tr(c).toLowerCase()));
  if (named) return named[0];
  // the longer keyword lists used when a job is posted
  const guess = detectCat(q);
  return guess && CATS.some(([c]) => c === guess) ? guess : null;
}
/** What was understood from someone's words: the skill, the service under it (when the words say), a title,
    and, when the person said them, when they want it and what they can pay. */
export type Understood = { trade: string | null; title: string; service?: string | null; when?: 'now' | 'today' | 'tomorrow' | 'week' | null; budget?: number | null };
/** An amount with what may stand around it: "€80", "80 euros", "5k", "10 mille", "5000 fcfa". */
const MONEY_SAID = /([€£$]\s?)?(\d[\d ,.]{0,9}\d|\d)\s*(k|mille|thousand)?\s*(fcfa|cfa|xaf|xof|frs?|francs?|euros?|eur|pounds?|quid|gbp|livres?|dollars?|bucks|usd|chf|kr|kronor|kroner|z[lł]|pln|kc|czk|ft|huf|lei|ron|€|£|\$)?(?![\w€£$])/g;
/** "today", "now", "5000", "5k", "10 mille": what the words say about when and how much (nothing when they don't). */
export function hintsOf(text: string): Pick<Understood, 'when' | 'budget'> {
  const q = ' ' + plain(text) + ' ';
  const when = /\b(now|right now|asap|urgent|urgence|immediately|tout de suite|maintenant|des que possible|au plus vite|now now|sharp sharp)\b/.test(q) ? 'now' : /\b(today|aujourd.?hui|this (morning|afternoon|evening)|tonight|ce soir|ce matin|cet apres-?midi)\b/.test(q) ? 'today' : /\b(tomorrow|demain)\b/.test(q) ? 'tomorrow' : /\b(this week|cette semaine|weekend|week-end|saturday|sunday|monday|tuesday|wednesday|thursday|friday|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/.test(q) ? 'week' : null;
  let budget: number | null = null;
  const least = leastOf(myCur());
  const m = q.match(MONEY_SAID) || [];
  for (const hit of m) {
    const p = hit.match(new RegExp(MONEY_SAID.source));
    if (!p) continue;
    // "49,99" and "49.99" are 50, "1,500" and "1 500" are 1500
    const n = Math.round(+p[2].replace(/[.,](\d{2})$/, '#$1').replace(/[ ,.]/g, '').replace('#', '.') * (p[3] ? 1000 : 1));
    // a price, not "2 rooms" or "3 children": an amount with a unit, or at least 500
    if ((p[1] || p[3] || p[4] || n >= 500) && n >= least && n <= 100000000) budget = n;
  }
  return { when, budget };
}
/** Understand a need: the word lists first (instant, works offline); when they find no skill, the server's AI,
    which also reads French and Pidgin. Gives up after a few seconds so nobody waits on a slow connection. */
export async function understand(text: string): Promise<Understood> {
  const said = text.trim();
  const local = tradeFor(said);
  const hints = hintsOf(said);
  if (local) return { trade: local, title: titleOf(said), service: serviceFor(local, said), ...hints };
  if (said.length < 3) return { trade: null, title: titleOf(said), ...hints };
  try {
    const ask = supabase.functions.invoke('understand', { body: { text: said.slice(0, 200) } });
    const r: any = await Promise.race([ask, new Promise((res) => setTimeout(() => res(null), 7000))]);
    const d = r?.data;
    if (d && typeof d.trade === 'string' && CATS.some(([c]) => c === d.trade))
      return {
        trade: d.trade,
        title: typeof d.title === 'string' && d.title.trim() ? titleOf(d.title) : titleOf(said),
        service: (typeof d.service === 'string' && servicesOf(d.trade).includes(d.service) ? d.service : null) || serviceFor(d.trade, said),
        when: hints.when || (['now', 'today', 'tomorrow', 'week'].includes(d.when) ? d.when : null),
        budget: hints.budget || (Number(d.budget) >= leastOf(myCur()) ? Math.round(Number(d.budget)) : null),
      };
  } catch {}
  return { trade: null, title: titleOf(said), ...hints };
}
const ODD: Record<string, string> = { delivery: 'delivery people', sales: 'sales people', admin: 'admin assistants', security: 'security guards', events: 'event planners', nanny: 'nannies', coach: 'coaches' };
const pluralEn = (trade: string) => ODD[trade.toLowerCase()] || trade.toLowerCase() + 's';
/** "Plumber" → "plumbers", "Delivery" → "delivery people", in the app's language. */
export function plural(trade: string) {
  const en = pluralEn(trade);
  const said = tr(en);
  // a skill in someone's own words has no translation: it is made plural as it is written
  return said === en && isFr() ? tr(trade).toLowerCase().replace(/([^sxz])$/, '$1s') : said;
}
/** A request title from typed words: first letter up, no trailing full stop. */
export const titleOf = (text: string) => {
  const s = text.trim().replace(/\s+/g, ' ').replace(/[.!]+$/, '');
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
};

/* ---------------- workers for a trade ---------------- */
export type Found = { ids: string[]; failed?: boolean };
/** Ask the server for people who offer this trade, add them to the local model, and return their ids:
    closest first, then best rated. In my country, just across a border, or working online for anyone.
    Works signed out too (profiles people chose to show are public). */
export async function findWorkers(trade: string): Promise<Found> {
  const me = db.user.coord;
  let { data, error }: { data: any; error: any } = await supabase.rpc('find_workers', { p_trade: trade, p_lng: me?.[0] ?? null, p_lat: me?.[1] ?? null, p_country: myCountry(), p_limit: 80 });
  if (error && /PGRST202|find_workers/.test(`${error.code} ${error.message}`)) {
    // a server without that question yet: the plain list
    let q = supabase.from('profile_cards').select(PROFILE_COLS).eq('visible', true).neq('work_status', 'off').contains('skills', [trade]).limit(60);
    if (db.uid) q = q.neq('id', db.uid);
    ({ data, error } = await q);
  }
  if (error) return { ids: localWorkers(trade), failed: true };
  (data || []).forEach((r: any) => {
    db.P[r.id] = personFrom(r);
    PROFILE_RAW[r.id] = r;
  });
  bump();
  return { ids: rank((data || []).map((r: any) => r.id as string)) };
}
/** The same list from what is already on the phone (shown at once, and when there is no connection). */
export function localWorkers(trade: string) {
  return rank(Object.keys(db.P).filter((id) => id !== 'me' && !db.P[id].group && !db.P[id].biz && db.P[id].name !== 'Deleted account' && (db.P[id].skills || []).includes(trade)));
}
function rank(ids: string[]) {
  const far = (p: Person) => kmOf(p.dist) || 999;
  return ids
    .filter((id) => db.P[id] && !isBlocked(id))
    .sort((a, b) => far(db.P[a]) - far(db.P[b]) || db.P[b].rate - db.P[a].rate || db.P[b].jobs - db.P[a].jobs);
}
/** Is this worker near me? Within 25 km when both places are known; otherwise in my town. null = can't tell
    (I haven't chosen an area). The list of a skill holds workers from everywhere: "near you" is only said of these. */
export function isNear(id: string): boolean | null {
  const p = db.P[id];
  const km = kmOf(p?.dist);
  if (km) return km <= 25;
  const town = (x: any) => String(x || '').replace(/ CM$/, '').trim().toLowerCase();
  const mine = town(cityLabel());
  if (!mine) return null;
  const theirs = town(PROFILE_RAW[id]?.city) || town(p?.area);
  return !!theirs && (theirs === mine || theirs.includes(mine) || mine.includes(theirs));
}
/** "1.2 km" (or miles) from the model's "1.2km away"; empty when the distance isn't known. */
export const kmText = (p: Person) => distText(kmOf(p.dist));

/* ---------------- money and dates, as people say them ---------------- */
export { amount, money };
export { whenKey, whenText };
/** The first letter lowered, for the middle of a sentence ("can come today, 2 pm"). */
export const low = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/* ---------------- requests (asking several workers for a price) ---------------- */
/** When should they come? The answer also says how urgent it is, so there is nothing more to ask. */
export const WHENS: [string, string][] = [
  ['As soon as possible', 'It rings on the phones of workers who take urgent jobs. Urgent jobs often cost more.'],
  ['Today', 'The best-fitting workers nearby are asked, and each offer comes to you as it arrives.'],
  ['Tomorrow', 'Workers answer when they can. We tell you about each offer.'],
  ['This week', 'More workers are asked if nobody answers. Offers show here as they arrive.'],
];
/** Where the job happens. */
export type Where = 'place' | 'shop' | 'online';
export const WHERES: [Where, string][] = [
  ['place', 'At my place'],
  ['shop', 'At their shop'],
  ['online', 'Online'],
];
/** The usual place for a trade (a tailor has a shop, a designer works online, a plumber comes to you). */
export function whereFor(trade: string): Where {
  if (/^(Developer|Designer|Writer|Accountant|Admin|Sales|Coach)$/.test(trade)) return 'online';
  if (/^(Tailor|Hairdresser|Mechanic)$/.test(trade)) return 'shop';
  return 'place';
}
/** My requests that are still looking for someone. */
export const myRequests = () => db.POSTS.filter((p) => p.mine && p.kind === 'request' && p.as !== 'business' && p.status !== 'closed' && p.status !== 'booked' && !p.booked);
/** Too far for work done on the spot (over 100 km, when both places are known). Jobs asked of me come as updates anyway. */
const tooFar = (p: Post) => {
  const me = db.user.coord;
  return p.type !== 'online' && !!me && !!p.coord && haversine(me, p.coord) > 100;
};
/** Requests from other people that fit what I do (my trades first). */
export const jobsForMe = () =>
  db.POSTS.filter((p) => p.kind === 'request' && !p.mine && p.client !== 'me' && p.status !== 'closed' && p.status !== 'booked' && !p.booked && !isBlocked(p.client || '') && !tooFar(p)).sort(
    (a, b) => +db.user.skills.includes(b.cat || '') - +db.user.skills.includes(a.cat || '') || (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0) || (b.at || 0) - (a.at || 0),
  );
/** What I earned from jobs both sides closed, since Monday. Money of one currency is added up: the one of my
    latest paid job (someone who moved doesn't see euros added to FCFA). */
export function earnedThisWeek(): { total: number; jobs: number; cur: string } {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).getTime();
  const mine = db.BOOKINGS.filter((b) => b.worker === 'me' && b.state === 'confirmed' && (b.stepAt || 0) >= monday);
  const cur = [...mine].sort((a, b) => (b.stepAt || 0) - (a.stepAt || 0)).map((b) => readPrice(b.price)?.cur).find(Boolean) || myCur();
  return { total: mine.filter((b) => (readPrice(b.price)?.cur || cur) === cur).reduce((n, b) => n + (b.amt || amount(b.price)), 0), jobs: mine.length, cur };
}
