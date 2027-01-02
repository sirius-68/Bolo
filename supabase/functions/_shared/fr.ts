// French for what the server writes: notifications, the agent's steps, lines in a chat. They are saved in English
// (one text for everyone) and put into French where they are read: in the app (src/logic/lang.ts) and on the
// phone's pop-ups (the "push" function). A text that isn't recognised is shown as it was written.
import { sayAll } from './money.ts';

/** The trades: [with its article, one, several]. */
export const TRADES_FR: Record<string, [string, string, string]> = {
  Delivery: ['un livreur', 'Livreur', 'livreurs'],
  Plumber: ['un plombier', 'Plombier', 'plombiers'],
  Electrician: ['un électricien', 'Électricien', 'électriciens'],
  Cleaner: ['un agent de ménage', 'Agent de ménage', 'agents de ménage'],
  Mechanic: ['un mécanicien', 'Mécanicien', 'mécaniciens'],
  Developer: ['un développeur', 'Développeur', 'développeurs'],
  Designer: ['un graphiste', 'Graphiste', 'graphistes'],
  Teacher: ['un professeur', 'Professeur', 'professeurs'],
  Driver: ['un chauffeur', 'Chauffeur', 'chauffeurs'],
  Accountant: ['un comptable', 'Comptable', 'comptables'],
  Sales: ['un commercial', 'Commercial', 'commerciaux'],
  Admin: ['un assistant administratif', 'Assistant administratif', 'assistants administratifs'],
  Cook: ['un cuisinier', 'Cuisinier', 'cuisiniers'],
  Nurse: ['un infirmier', 'Infirmier', 'infirmiers'],
  Builder: ['un artisan du bâtiment', 'Artisan du bâtiment', 'artisans du bâtiment'],
  Hairdresser: ['un coiffeur', 'Coiffeur', 'coiffeurs'],
  Tailor: ['un couturier', 'Couturier', 'couturiers'],
  Security: ['un agent de sécurité', 'Agent de sécurité', 'agents de sécurité'],
  Writer: ['un rédacteur', 'Rédacteur', 'rédacteurs'],
  Events: ['un pro de l’événementiel', 'Événementiel', 'pros de l’événementiel'],
  Nanny: ['une nounou', 'Nounou', 'nounous'],
  Farmer: ['un agriculteur', 'Agriculteur', 'agriculteurs'],
  Engineer: ['un ingénieur', 'Ingénieur', 'ingénieurs'],
  Coach: ['un coach', 'Coach', 'coachs'],
};
/** The trades whose word isn't their name: what the server calls one of them, and several. */
const ODD: Record<string, string> = {
  'delivery person': 'Delivery', 'delivery people': 'Delivery', 'sales person': 'Sales', 'sales people': 'Sales', 'admin assistant': 'Admin', 'admin assistants': 'Admin',
  'security guard': 'Security', 'security guards': 'Security', 'event planner': 'Events', 'event planners': 'Events', nannies: 'Nanny', coaches: 'Coach',
};
const keyOf = (t: string) => ODD[t.trim().toLowerCase()] || Object.keys(TRADES_FR).find((k) => k.toLowerCase() === t.trim().toLowerCase());
const a = (t: string) => { const k = keyOf(t); return k ? TRADES_FR[k][0] : `un pro (${t.trim()})`; };
/** "plumbers" (or the "securitys" older steps say) → "plombiers"; one → "plombier". */
const some = (t: string, one = false) => {
  const s = t.trim();
  const k = keyOf(s) || keyOf(s.replace(/s$/, ''));
  return k ? (one ? TRADES_FR[k][1].toLowerCase() : TRADES_FR[k][2]) : 'pros';
};

const DAYS: Record<string, string> = { Mon: 'lun.', Tue: 'mar.', Wed: 'mer.', Thu: 'jeu.', Fri: 'ven.', Sat: 'sam.', Sun: 'dim.' };
const MONTHS: Record<string, string> = { Jan: 'janv.', Feb: 'févr.', Mar: 'mars', Apr: 'avr.', May: 'mai', Jun: 'juin', Jul: 'juil.', Aug: 'août', Sep: 'sept.', Sept: 'sept.', Oct: 'oct.', Nov: 'nov.', Dec: 'déc.' };
/** "now", "in 1 hour", "2 pm", "2:30 pm". */
export function hourFr(s: string): string {
  if (/^now$/i.test(s)) return 'maintenant';
  if (/^in 1 hour$/i.test(s)) return 'dans 1 h';
  const m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
  if (!m) return s;
  const h = (+m[1] % 12) + (/pm/i.test(m[3]) ? 12 : 0);
  return `${h} h${m[2] && m[2] !== '00' ? ' ' + m[2] : ''}`;
}
const DATE = '([Bb]y )?\\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun),? (\\d{1,2}) (Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec)\\b(?:, (now|in 1 hour|\\d{1,2}(?::\\d{2})? ?[ap]m))?';
/** Saved days inside a text ("Fri 20 Nov, 2 pm" → "ven. 20 nov., 14 h"). */
export const daysFr = (s: string) =>
  s.replace(new RegExp(DATE, 'g'), (_, by, d, n, m, h) => `${by ? 'd’ici ' : ''}${DAYS[d]} ${n} ${MONTHS[m.slice(0, 3)]}${h ? ', ' + hourFr(h) : ''}`);
const WORDS: Record<string, string> = { now: 'maintenant', 'within the hour': 'dans l’heure', today: 'aujourd’hui', tomorrow: 'demain', later: 'plus tard', 'this week': 'cette semaine', flexible: 'quand vous voulez', 'as soon as possible': 'dès que possible', 'agreed by call': 'prix convenu par téléphone', 'agreed in chat': 'convenu par message' };
/** What follows a “ · ” (a day, a price, "12 min"): prices and days are already done, the few words are done here. */
const tail = (s = '') => s.split(' · ').map((x) => WORDS[x.trim().toLowerCase()] ?? x).join(' · ');
const Q = (t: string) => `« ${t} »`;
const TITLES: Record<string, string> = { 'the job': 'la mission', 'a job': 'une mission', 'your job': 'votre mission', 'your request': 'votre demande' };
const q = (t: string) => (TITLES[t] ? TITLES[t] : Q(t));

/** [what the server writes, how it is said in French]. Checked in order; the whole text must match. */
const LINES: [RegExp, (...m: string[]) => string][] = [
  // offers and bookings
  [/^sent an offer on “(.*)”$/s, (t) => `a envoyé une offre pour ${q(t)}`],
  [/^applied for “(.*)”$/s, (t) => `a répondu à ${q(t)}`],
  [/^hired you for “(.*)”$/s, (t) => `a retenu votre offre pour ${q(t)}`],
  [/^chose another candidate for “(.*)”$/s, (t) => `a choisi quelqu’un d’autre pour ${q(t)}`],
  [/^shortlisted you for “(.*)”$/s, (t) => `a présélectionné votre offre pour ${q(t)}`],
  [/^changed “(.*)”\. Have another look at the details\.$/s, (t) => `a modifié ${q(t)}. Regardez à nouveau les détails.`],
  [/^booked you for “(.*)”(?: · (.*))?$/s, (t, w) => `a réservé vos services pour ${q(t)}${w ? ' · ' + tail(w) : ''}`],
  [/^is on the way for “(.*)”(?: · (.*))?$/s, (t, w) => `est en route pour ${q(t)}${w ? ' · ' + w : ''}`],
  [/^has arrived and started “(.*)”$/s, (t) => `est sur place et a commencé ${q(t)}`],
  [/^has started “(.*)”$/s, (t) => `a commencé ${q(t)}`],
  [/^says something isn’t right with “(.*)”$/s, (t) => `signale un problème avec ${q(t)}`],
  [/^marked “(.*)” as done\. Please confirm\.$/s, (t) => `a terminé ${q(t)}. Merci de confirmer.`],
  [/^confirmed “(.*)” is done$/s, (t) => `a confirmé que ${q(t)} est terminé`],
  [/^cancelled “(.*)”\. Your request is open again\.$/s, (t) => `a annulé ${q(t)}. Votre demande est à nouveau ouverte.`],
  [/^cancelled “(.*)”$/s, (t) => `a annulé ${q(t)}`],
  [/^left you a (\d)★ review$/, (n) => `vous a laissé un avis ${n} ★`],
  [/^needs an? (.*?): “(.*)”( · as soon as possible)?$/s, (c, t, u) => `cherche ${a(c)} : ${q(t)}${u ? ' · dès que possible' : ''}`],
  [/^Job booked · (.*)$/s, (r) => `Réservé · ${tail(r)}`],
  // calls and messages
  [/^sent you a message$/, () => 'vous a envoyé un message'],
  [/^is calling you \((voice|video)\)$/, (k) => (k === 'video' ? 'vous appelle en vidéo' : 'vous appelle')],
  [/^Incoming (voice|video) call$/, (k) => (k === 'video' ? 'Appel vidéo entrant' : 'Appel entrant')],
  [/^Missed (voice|video) call$/, (k) => (k === 'video' ? 'Appel vidéo manqué' : 'Appel manqué')],
  [/^(\d+) missed calls$/, (n) => `${n} appels manqués`],
  [/^(Voice|Video) call · (.*)$/, (k, n) => `${k === 'Video' ? 'Appel vidéo' : 'Appel'} · ${n}`],
  [/^(Voice|Video) call declined$/, (k) => (k === 'Video' ? 'Appel vidéo refusé' : 'Appel refusé')],
  [/^📷 Photo$/, () => '📷 Photo'],
  [/^📍 Location$/, () => '📍 Position'],
  [/^💼 Quote · (.*)$/s, (t) => `💼 Prix · ${t}`],
  // the agent: notifications
  [/^has a budget of (.*) for “(.*)”\. Your price was (.*)\. Can you do it\?$/s, (b, t, p) => `a un budget de ${b} pour ${q(t)}. Votre prix était de ${p}. Est-ce possible ?`],
  [/^getit agent: nobody has answered “(.*)” yet\. Keep asking, or call a worker yourself\.$/s, (t) => `Agent getit : personne n’a encore répondu à ${q(t)}. Continuez à demander, ou appelez un pro vous-même.`],
  [/^was booked for you by the getit agent · “(.*)” · (.*)$/s, (t, p) => `réservation faite pour vous par l’agent getit · ${q(t)} · ${p}`],
  [/^is the getit agent’s pick for “(.*)” · (.*)$/s, (t, p) => `est le choix de l’agent getit pour ${q(t)} · ${p}`],
  // the agent: "What getit did"
  [/^Asked the closest (.*)$/, (c) => `${some(c, true).replace(/^./, (x) => x.toUpperCase())} le plus proche contacté`],
  [/^Asked the (\d+) closest (.*)$/, (n, c) => `Les ${n} ${some(c)} les plus proches ont été contactés`],
  [/^Looked for (.*) near you$/, (c) => `Recherche de ${some(c)} près de chez vous`],
  [/^Those who do this kind of job first\. More if needed\.$/, () => 'D’abord ceux qui font ce type de travail. D’autres si besoin.'],
  [/^Nobody nearby offers this yet\. Your request stays open, and I’ll tell you when someone answers\.$/, () => 'Personne ne propose encore cela près de chez vous. Votre demande reste ouverte et je vous préviens dès que quelqu’un répond.'],
  [/^(.*) offered (.*)$/s, (w, p) => `${w} propose ${p}`],
  [/^Can come (on )?(.*?)\.?$/, (on, w) => `Peut venir ${on ? 'le ' : ''}${tail(w)}`],
  [/^Asked (.*) if (.*) works$/s, (w, p) => `J’ai demandé à ${w} si ${p} convient`],
  [/^(.*)’s price is (.*), above your budget\. Waiting for their answer\.$/s, (w, p) => `Le prix de ${w} est de ${p}, au-dessus de votre budget. J’attends sa réponse.`],
  [/^(.*)’s price is above your budget$/s, (w) => `Le prix de ${w} dépasse votre budget`],
  [/^(.*) starts at (.*) for this, so I didn’t ask for less\.$/s, (w, p) => `${w} commence à ${p} pour cela : je n’ai donc pas demandé moins.`],
  [/^Too far from your budget to ask for less\.$/, () => 'Trop loin de votre budget pour demander moins.'],
  [/^(.*) agreed to (.*)$/s, (w, p) => `${w} accepte ${p}`],
  [/^Within your budget now\.$/, () => 'C’est maintenant dans votre budget.'],
  [/^(.*) keeps (.*)$/s, (w, p) => `${w} garde son prix : ${p}`],
  [/^Above your budget\. It stays on the list for you to see\.$/, () => 'Au-dessus de votre budget. L’offre reste dans la liste.'],
  [/^No answer yet: asked (\d+) more$/, (n) => `Pas encore de réponse : ${n} de plus contactés`],
  [/^No answer yet$/, () => 'Pas encore de réponse'],
  [/^A little further away this time\.$/, () => 'Un peu plus loin cette fois.'],
  [/^Nobody else nearby offers this\. Still waiting for those I asked\.$/, () => 'Personne d’autre ne propose cela à proximité. J’attends encore ceux que j’ai contactés.'],
  [/^Nobody has answered yet$/, () => 'Personne n’a encore répondu'],
  [/^Your request stays open\. I can keep asking, or you can call a worker yourself\.$/, () => 'Votre demande reste ouverte. Je peux continuer à demander, ou vous pouvez appeler un pro vous-même.'],
  [/^Booked (.*) for (.*)$/s, (w, p) => `Réservé : ${w}, ${p}`],
  [/^Best of (\d+) offers?, within your budget and in time\. You can cancel free before work starts\.$/, (n) => (n === '1' ? 'Une offre, dans votre budget et à temps. Annulation gratuite avant le début du travail.' : `La meilleure de ${n} offres, dans votre budget et à temps. Annulation gratuite avant le début du travail.`)],
  [/^Found your best offer$/, () => 'Votre meilleure offre est trouvée'],
  [/^(.*) · above your budget, so I didn’t book it$/s, (w) => `${w} · au-dessus de votre budget, donc je n’ai pas réservé`],
  [/^(.*) · later than you wanted, so I didn’t book it$/s, (w) => `${w} · plus tard que souhaité, donc je n’ai pas réservé`],
  [/^The offer I picked was withdrawn$/, () => 'L’offre que j’avais choisie a été retirée'],
  [/^Looking at the others again\.$/, () => 'Je regarde à nouveau les autres.'],
  [/^Looking at the offers again\.$/, () => 'Je regarde à nouveau les offres.'],
  [/^(.*) changed (?:their|the) (.*)$/s, (w) => `${w} a modifié son offre`],
  [/^The booking was cancelled$/, () => 'La réservation a été annulée'],
  [/^Your request is open again, with the other offers\. Choose one yourself, or start the agent again\.$/, () => 'Votre demande est à nouveau ouverte, avec les autres offres. Choisissez-en une, ou relancez l’agent.'],
  [/^Your request is closed too\.$/, () => 'Votre demande est fermée aussi.'],
  [/^You took over$/, () => 'Vous avez repris la main'],
  [/^The offers so far are yours to choose from\.$/, () => 'À vous de choisir parmi les offres reçues.'],
  [/^Asked (\d+) more$/, (n) => `${n} de plus contactés`],
  [/^Still asking$/, () => 'Je continue à demander'],
  [/^I’ll come back when they answer\.$/, () => 'Je reviens vers vous dès qu’ils répondent.'],
  [/^Nobody new to ask nearby\. Waiting for those who have your request\.$/, () => 'Personne de nouveau à contacter à proximité. J’attends ceux qui ont votre demande.'],
  // getit's team
  [/^getit Pro is on for your account\. .*$/s, () => 'getit Pro est activé sur votre compte. L’agent getit peut trouver et comparer des offres pour vous aussi souvent que vous le voulez.'],
  [/^getit Pro is off for your account\. .*$/s, () => 'getit Pro est désactivé sur votre compte. Demander des prix vous-même reste gratuit.'],
  [/^Your ID is verified\.$/, () => 'Votre pièce d’identité est vérifiée.'],
  [/^Your identity is verified\. You now have the verified badge\.$/, () => 'Votre identité est vérifiée. Vous avez maintenant le badge vérifié.'],
  [/^Your verification needs another look(?:: (.*))?\. You can send new documents\.$/s, (n) => `Votre vérification doit être revue${n ? ' : ' + n : ''}. Vous pouvez envoyer de nouveaux documents.`],
  [/^Your verified badge was removed(?:: (.*))?\. You can verify again from your profile\.$/s, (n) => `Votre badge vérifié a été retiré${n ? ' : ' + n : ''}. Vous pouvez refaire la vérification depuis votre profil.`],
  [/^Please verify your identity: it takes two minutes with your ID and a selfie\.? ?(.*)$/s, (n) => `Merci de vérifier votre identité : cela prend deux minutes, avec votre pièce d’identité et un selfie.${n ? ' ' + n : ''}`],
  [/^We removed your (?:request|post|comment|listing) “(.*)” because it breaks getit’s rules(?:: (.*))?\.$/s, (t, n) => `Nous avons retiré ${Q(t)} car cela ne respecte pas les règles de getit${n ? ' : ' + n : ''}.`],
];

/** A text the server wrote, in French ("sent an offer on “Leaking sink”" → "a envoyé une offre pour « Leaking sink »"). */
export function serverFr(text: string): string {
  const s = daysFr(sayAll(text, true));
  for (const [re, f] of LINES) {
    const m = s.match(re);
    if (m) return f(...m.slice(1)).replace(/ ([?!:;»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
  }
  return s;
}