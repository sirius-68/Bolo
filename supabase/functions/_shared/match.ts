// What someone needs, in their own words, to the skill and the service it is.
//
// Every word list getit has is in services.ts, once, in all its languages together (people mix them, and speech
// recognition does too). Here the words of a request are weighed against all of them at the same time:
//   - a phrase counts for more than its words ("washing machine" is not about washing, "driving lessons" not about lessons);
//   - what comes after "for", "in", "on"… says where or why, not what ("a cake for a birthday party");
//   - the best skill is only believed when it is clearly ahead. Otherwise the answer is "not sure", with the likely
//     ones: the AI is asked, or the person picks. A wrong worker is worse than a question.
// Used by the app and by the server's "understand" function.
import { NOT_OURS, SERVICE_LIST, SKILL_WORDS } from './services.ts';

/** Lower case, no accents, "l’évier" → "evier", only words and numbers ("à" is kept apart from the English "a"). */
const plain = (s: string) =>
  s.toLowerCase().replace(/(^|\s)à(?=\s)/g, '$1_at ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/[’‘`]/g, "'").replace(/\b(l|d|j|m|t|s|n|c|qu)'(?=[a-z])/g, '$1 ').replace(/'/g, '').replace(/[^a-z0-9_]+/g, ' ').replace(/\bt shirt/g, 'tshirt').replace(/\ba c\b/g, 'ac').replace(/\bnouveau ne\b/g, 'nouveaune').trim();
/** Words that carry no meaning of their own here. */
const EMPTY = new Set(
  ('a an the my our your his her their its me i im ive we us you he she they it to of is are was were be been am and or so that this these those some any something someone somebody anyone need needs needed want wants looking get got getting have has had having do does did dey di don be can could would should like please hello hi just very really good best cheap ' +
    'le la les l un une des du de d ne j je tu il elle on nous vous ils elles me m t s n c ce cet cette ces c est sont suis etre ai as avons avez ont mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs et ou que qu qui quelqu quelquun quelque besoin cherche recherche veux voudrais souhaite faut y svp merci bonjour salut tout toute tous toutes tres bien bon bonne').split(' '),
);
/** After one of these comes where, when or what for. */
const ABOUT = new Set('for in on at under near with from by during after before inside behind pour dans sur sous chez avec en au aux pendant apres avant derriere _at'.split(' '));

type Word = {
  w: string;
  /** it comes after "for", "in"…: where or why, not what */
  aside: boolean;
  /** the thing asked for it belongs to (a second one starts after "and") */
  part: number;
  /** a small word kept only because phrases use it ("after an operation") */
  light?: boolean;
};
/** A word without its plural. */
const stem = (w: string) => (w.length > 3 && /[sx]$/.test(w) && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w);
function read(text: string): Word[] {
  const out: Word[] = [];
  let aside = false;
  let part = 0;
  for (const raw of plain(text).split(' ')) {
    if (!raw) continue;
    // a second thing to do is as much asked for as the first
    if (out.length && /^(and|then|also|et|puis|aussi)$/.test(raw)) {
      aside = false;
      part++;
    }
    if (ABOUT.has(raw)) {
      aside = true;
      if (raw.length > 2) out.push({ w: raw, aside, part, light: true });
      continue;
    }
    if (EMPTY.has(raw)) continue;
    out.push({ w: stem(raw), aside, part });
  }
  return out;
}

type Term = { trade: string; service: string | null; words: string[]; /** "paint*": any word that begins so */ open: boolean[]; weight: number };
const OURS_NOT = '-';
let terms: Term[] | null = null;
/** first word → the terms that have it, so a request is only compared with what could fit */
let byWord = new Map<string, Term[]>();
let openOnes: Term[] = [];
let single = new Set<string>();
/** Phrases that lose all but one word because the others mean nothing here ("my accounts"): left out, and named by the test. */
export const unusable: string[] = [];
function load() {
  if (terms) return;
  terms = [];
  const add = (trade: string, service: string | null, list: string) => {
    for (const part of list.split(',')) {
      const [text, w] = part.trim().split('=');
      if (!text) continue;
      const open: boolean[] = [];
      const words: string[] = [];
      for (const x of text.trim().split(/\s+/)) {
        const star = x.endsWith('*');
        const p = plain(x.replace(/\*$/, ''));
        for (const y of p.split(' ')) {
          if (!y || (EMPTY.has(y) && text.includes(' ') && !star)) continue;
          words.push(star ? y : stem(y));
          open.push(star);
        }
      }
      if (!words.length || (words.length === 1 && /\s/.test(text.trim()))) {
        unusable.push(`${trade}: ${text}`);
        continue;
      }
      terms!.push({ trade, service, words, open, weight: w ? +w : words.length > 1 ? 6 : 3 });
    }
  };
  for (const [trade, list] of Object.entries(SKILL_WORDS)) add(trade, null, list);
  for (const [trade, list] of Object.entries(SERVICE_LIST)) for (const [name, words] of list) add(trade, name, words);
  add(OURS_NOT, null, NOT_OURS);
  byWord = new Map();
  openOnes = [];
  single = new Set();
  for (const t of terms) {
    const i = t.open.indexOf(false);
    if (i < 0) openOnes.push(t);
    else byWord.set(t.words[i], [...(byWord.get(t.words[i]) || []), t]);
    // (only the words that say it all, like the name of a trade: a slip in an ordinary word proves nothing)
    if (t.words.length === 1 && t.weight >= 6 && t.words[0].length >= 6) single.add(t.words[0]);
  }
}
const same = (have: string, want: string, open: boolean) => (open ? have.startsWith(want) : have === want);
/** One letter wrong, missing or too many, in a long word ("plumer", "electricain"). */
function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const ra = a.slice(i);
  const rb = b.slice(i);
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1) || (ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
}

type Hit = { t: Term; at: number[]; score: number };
function hits(words: Word[]): Hit[] {
  load();
  const out: Hit[] = [];
  const try1 = (t: Term) => {
    const n = t.words.length;
    if (n > words.length) return;
    // all its words, in any order, close together ("fuite dans le toit", "toit qui fuit")
    for (let from = 0; from < words.length; from++) {
      const room = words.slice(from, from + n + (n > 1 ? 2 : 0));
      const at: number[] = [];
      for (let j = 0; j < n; j++) {
        const i = room.findIndex((x, ix) => !at.includes(from + ix) && same(x.w, t.words[j], t.open[j]));
        if (i < 0) break;
        at.push(from + i);
      }
      if (at.length === n && at.includes(from)) {
        out.push({ t, at, score: t.weight });
        return;
      }
    }
  };
  const seen = new Set<Term>();
  for (const { w } of words) for (const t of byWord.get(w) || []) if (!seen.has(t)) seen.add(t), try1(t);
  openOnes.forEach(try1);
  // a long word nothing knows: one typing mistake away from one we do
  words.forEach((x, i) => {
    if (x.w.length < 7 || out.some((h) => h.at.includes(i))) return;
    for (const s of single) {
      if (near(x.w, s)) {
        for (const t of [...(byWord.get(s) || []), ...openOnes.filter((o) => o.words[0] === s)]) if (t.words.length === 1) out.push({ t, at: [i], score: t.weight * 0.8 });
        return;
      }
    }
  });
  // "a cake for a birthday party": once it is said what, the rest is where or why. ("Someone for my taxes" has only the rest.)
  const main = (h: Hit) => h.at.some((i) => !words[i].aside);
  const said = new Set(out.filter((h) => main(h) && h.t.weight >= 3).map((h) => words[h.at[0]].part));
  return out.map((h) => (main(h) || !said.has(words[h.at[0]].part) ? h : { ...h, score: h.score * 0.4 }));
}

export type Match = {
  /** the skill, when it is clearly the one */
  trade: string | null;
  /** the service under it its words point to */
  service: string | null;
  /** the skills it could be, most likely first (also when one is clear) */
  likely: string[];
  /** it is about something getit has no skill for ("repair my phone") */
  outside: boolean;
};

/** The words of one skill that are in the request, longest phrase first, no word counted twice. */
function weigh(mine: Hit[], phrases: Hit[]): { score: number; used: Hit[] } {
  const taken = new Set<number>();
  const used: Hit[] = [];
  let score = 0;
  for (const h of [...mine].sort((a, b) => b.t.words.length - a.t.words.length || b.score - a.score)) {
    if (h.at.some((i) => taken.has(i))) continue;
    h.at.forEach((i) => taken.add(i));
    used.push(h);
    // a single word that is part of another skill's phrase means that phrase
    const owned = h.at.length === 1 && phrases.some((p) => p.t.trade !== h.t.trade && p.at.includes(h.at[0]));
    score += h.score * (owned ? 0.3 : 1);
  }
  return { score, used };
}
/** At least this much, and this far ahead of the next one. */
const ENOUGH = 3;
const AHEAD = 1.5;

/** "Fix my sink and paint the living room": each thing asked for that clearly is another skill's, in the order said.
    Empty when it is one job ("wash and iron my shirts"). */
export function jobsIn(text: string): { trade: string; text: string }[] {
  const parts = text.split(/\s*(?:,|;|\.\s|\b(?:and then|and also|and|then|et puis|et aussi|et|puis)\b)\s*/i).filter((x) => x && x.trim());
  if (parts.length < 2) return [];
  const found = parts.map((x) => ({ trade: judge(x).trade, text: x.trim() })).filter((x): x is { trade: string; text: string } => !!x.trade);
  const jobs = found.filter((x, i) => found.findIndex((y) => y.trade === x.trade) === i);
  return jobs.length > 1 ? jobs : [];
}

/** What a request is about. Two jobs for two skills are never turned into one: both come back as likely. */
export function match(text: string): Match {
  const m = judge(text);
  // (a phrase across the "and" means it is one thing: "ménage et garde d’enfants")
  if (m.trade && m.whole) return m;
  const jobs = jobsIn(text);
  return jobs.length ? { trade: null, service: null, likely: jobs.map((x) => x.trade).slice(0, 4), outside: false } : m;
}
function judge(text: string): Match & { whole: boolean } {
  const words = read(text);
  const all = hits(words);
  const phrases = all.filter((h) => h.at.length > 1);
  const by = new Map<string, Hit[]>();
  all.forEach((h) => by.set(h.t.trade, [...(by.get(h.t.trade) || []), h]));
  const ranked = [...by.entries()].map(([trade, mine]) => ({ trade, ...weigh(mine, phrases) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  const [first, second] = ranked;
  const likely = ranked.filter((x) => x.trade !== OURS_NOT && x.score >= Math.max(1, first.score * 0.3)).map((x) => x.trade).slice(0, 4);
  const outside = first?.trade === OURS_NOT;
  const clear = !!first && !outside && first.score >= ENOUGH && first.score - (second?.score || 0) >= AHEAD;
  const whole = clear && first.used.some((h) => new Set(h.at.filter((i) => !words[i].aside).map((i) => words[i].part)).size > 1);
  return { trade: clear ? first.trade : null, service: clear ? serviceFor(first.trade, text) : null, likely, outside, whole };
}

/** The service of this skill that the words point to, or null when none does. */
export function serviceFor(trade: string, text: string): string | null {
  const mine = hits(read(text)).filter((h) => h.t.trade === trade && h.t.service);
  const sum = new Map<string, number>();
  for (const name of new Set(mine.map((h) => h.t.service!))) sum.set(name, weigh(mine.filter((h) => h.t.service === name), []).score);
  // (the list's own order decides between equals)
  let best: string | null = null;
  for (const [name] of SERVICE_LIST[trade] || []) if ((sum.get(name) || 0) > (best ? sum.get(best)! : 0)) best = name;
  return best;
}
