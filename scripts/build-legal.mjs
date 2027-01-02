// Turns legal/ (terms, privacy policy, account deletion; English and French) into web pages.
//   node scripts/build-legal.mjs <out folder>          the real pages: refuses while legal/details.json isn't ready
//   node scripts/build-legal.mjs <out folder> --draft  to read them first: gaps are highlighted, every page says DRAFT
// The pages expect config.js and fonts/ one folder up (the admin panel's build makes both).
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'legal');
const out = process.argv[2];
const draft = process.argv.includes('--draft');
if (!out) throw new Error('usage: build-legal.mjs <out folder> [--draft]');

const D = JSON.parse(readFileSync(join(root, 'details.json'), 'utf8'));
/** What each blank is called when it is still empty. The last three may stay empty: their line or word is left out. */
const NAMES = {
  company: ['company name', 'nom de l’entreprise'],
  address: ['address', 'adresse'],
  country: ['country', 'pays'],
  email: ['contact email', 'e-mail de contact'],
  phone: ['phone', 'téléphone'],
  server_region: ['where the servers are', 'emplacement des serveurs'],
  ai_service: ['AI service', 'service d’IA'],
  backup_days: ['number of', 'nombre de'],
  registration: ['company number', 'numéro d’entreprise'],
  eu_representative: ['name and address, if one is needed', 'nom et adresse, si nécessaire'],
  uk_representative: ['name and address, if one is needed', 'nom et adresse, si nécessaire'],
};
const OPTIONAL = ['registration', 'eu_representative', 'uk_representative'];
if (!draft) {
  const empty = [...Object.keys(NAMES).filter((k) => !OPTIONAL.includes(k)), 'effective'].filter((k) => !String(D[k] || '').trim());
  if (!D.ready) throw new Error('legal/details.json is not ready: these pages stay unpublished');
  if (empty.length) throw new Error('legal/details.json says ready, but these are empty: ' + empty.join(', '));
}

const WORDS = {
  en: { terms: 'Terms of use', privacy: 'Privacy', 'delete-account': 'Delete my account', other: 'Français', from: 'In force from', draft: 'Draft, not in force. The highlighted parts are still to be filled in, and a lawyer needs to check it.', company: 'Company', use: 'For what' },
  fr: { terms: 'Conditions', privacy: 'Confidentialité', 'delete-account': 'Supprimer mon compte', other: 'English', from: 'En vigueur depuis le', draft: 'Projet, pas en vigueur. Les parties surlignées restent à compléter et un juriste doit relire le texte.' },
};
/** The words of the form. delete.js shows them; it holds no text of its own. */
const FORM = {
  en: {
    email: 'The email of your account', send: 'Send me a code', code: 'The 6-digit code we sent you', check: 'Continue', sent: 'If this email has a getit account, a code is on its way. It can take a minute.',
    sure: 'You are signed in as {email}. Delete this account and everything in it for good?', yes: 'Delete my account', no: 'Keep my account', done: 'Your account is deleted.', kept: 'Nothing was deleted.',
    wrong: 'That code doesn’t work. Check it, or ask for a new one.', slow: 'Too many tries. Wait a few minutes and try again.', fail: 'That didn’t go through. Try again in a moment.', bad: 'That email doesn’t look right.', again: 'Send a new code', noscript: 'This form needs JavaScript. You can also write to us.',
  },
  fr: {
    email: 'L’e-mail de votre compte', send: 'Envoyez-moi un code', code: 'Le code à 6 chiffres que nous vous avons envoyé', check: 'Continuer', sent: 'Si cet e-mail a un compte getit, un code arrive. Cela peut prendre une minute.',
    sure: 'Vous êtes connecté avec {email}. Supprimer ce compte et tout son contenu définitivement ?', yes: 'Supprimer mon compte', no: 'Garder mon compte', done: 'Votre compte est supprimé.', kept: 'Rien n’a été supprimé.',
    wrong: 'Ce code ne marche pas. Vérifiez-le ou demandez-en un nouveau.', slow: 'Trop d’essais. Attendez quelques minutes et réessayez.', fail: 'Cela n’est pas passé. Réessayez dans un instant.', bad: 'Cet e-mail ne semble pas correct.', again: 'Envoyer un nouveau code', noscript: 'Ce formulaire a besoin de JavaScript. Vous pouvez aussi nous écrire.',
  },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Proper quotes and apostrophes; in French, the space before ? ! : ; and inside « » never breaks. */
const spaces = (t, l) => {
  const s = t.replace(/'/g, '’').replace(/"([^"]+)"/g, '“$1”');
  return l === 'fr' ? s.replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : s;
};

/** The little Markdown these texts use: headings, lists, tables, bold, links and {{blanks}}. */
function html(md, l) {
  const blank = (k) => {
    if (!(k in NAMES)) throw new Error(`unknown blank {{${k}}}`);
    const v = String(D[k] || '').trim();
    if (v) return k === 'email' ? `<a href="mailto:${esc(v)}">${esc(v)}</a>` : esc(v);
    return `<mark>[${NAMES[k][l === 'fr' ? 1 : 0]}]</mark>`;
  };
  const inline = (s) =>
    esc(spaces(s, l))
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\[([^\]]+)\]\(([a-z-]+\.html)\)/g, '<a href="$2">$1</a>')
      .replace(/\{\{(\w+)\}\}/g, (_, k) => blank(k));
  if (!draft) {
    // what may stay empty leaves no trace: the whole line, or the word and its comma
    for (const k of OPTIONAL.filter((x) => !String(D[x] || '').trim())) md = md.replace(new RegExp(`^.*: \\{\\{${k}\\}\\}\\.$\\n?`, 'gm'), '').replaceAll(`{{${k}}}, `, '');
  }
  const res = [];
  for (const block of md.trim().split(/\n{2,}|\n(?=#)|(?<=^#.*)\n/m)) {
    const lines = block.split('\n').filter(Boolean);
    if (!lines.length) continue;
    let m;
    if ((m = /^(#{1,2}) (.+)$/.exec(lines[0]))) res.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
    else if (lines[0] === '[[form]]') res.push(form(l));
    else if (lines[0].startsWith('|')) {
      const cells = (x) => x.replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
      res.push(`<div class="scroll"><table><thead><tr>${cells(lines[0]).map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${lines.slice(2).map((r) => `<tr>${cells(r).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else {
      // text, then perhaps a list right under it
      let text = [];
      let list = null;
      const flush = () => {
        if (text.length) res.push(`<p>${text.map(inline).join('<br>')}</p>`);
        if (list) res.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`);
        text = [];
        list = null;
      };
      for (const x of lines) {
        const li = /^(-|\d+\.) (.+)$/.exec(x);
        if (!li) (list && flush(), text.push(x));
        else {
          if (!list) (flush(), (list = { tag: li[1] === '-' ? 'ul' : 'ol', items: [] }));
          list.items.push(li[2]);
        }
      }
      flush();
    }
  }
  return res.join('\n');
}

function form(l) {
  const w = FORM[l];
  const data = Object.entries(w).map(([k, v]) => ` data-${k}="${esc(spaces(v, l))}"`).join('');
  return `<div class="card" id="del"${draft ? ' data-off' : ''}${data}>
<noscript>${esc(w.noscript)}</noscript>
<form id="f1" hidden><label for="email">${esc(w.email)}</label><input id="email" type="email" autocomplete="email" maxlength="120" required><button type="submit">${esc(w.send)}</button></form>
<form id="f2" hidden><label for="code">${esc(w.code)}</label><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required><button type="submit">${esc(w.check)}</button><button type="button" class="plain" id="again">${esc(w.again)}</button></form>
<div id="f3" hidden><p id="sure"></p><button type="button" class="danger" id="yes">${esc(w.yes)}</button><button type="button" class="plain" id="no">${esc(w.no)}</button></div>
<p id="say" role="status" aria-live="polite"></p>
</div>`;
}

const PAGES = ['terms', 'privacy', 'delete-account'];
for (const l of ['en', 'fr']) {
  const dir = l === 'en' ? out : join(out, l);
  mkdirSync(dir, { recursive: true });
  const up = l === 'en' ? '' : '../';
  const w = WORDS[l];
  for (const p of PAGES) {
    const md = readFileSync(join(root, l, p + '.md'), 'utf8');
    const title = /^# (.+)$/m.exec(md)[1];
    const other = l === 'en' ? `fr/${p}.html` : `../${p}.html`;
    const when = D.effective ? `<p class="when">${w.from} ${new Date(D.effective + 'T12:00:00Z').toLocaleDateString(l === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>` : '';
    writeFileSync(
      join(dir, p + '.html'),
      `<!doctype html>
<html lang="${l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(spaces(title, l))}${/getit/.test(title) ? '' : ' · getit'}</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src https://*.supabase.co; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">${draft ? '\n<meta name="robots" content="noindex">' : ''}
<link rel="alternate" hreflang="${l === 'en' ? 'fr' : 'en'}" href="${other}">
<link rel="stylesheet" href="${up}legal.css">
</head>
<body>
<header><span class="logo">getit</span><nav>${PAGES.map((x) => `<a href="${x}.html"${x === p ? ' aria-current="page"' : ''}>${w[x]}</a>`).join('')}<a href="${other}" lang="${l === 'en' ? 'fr' : 'en'}">${w.other}</a></nav></header>
<main>
${draft ? `<p class="draft">${esc(w.draft)}</p>\n` : ''}${html(md, l).replace('</h1>', '</h1>' + when)}
</main>
${p === 'delete-account' ? `<script src="${up}../config.js"></script>\n<script src="${up}delete.js"></script>\n` : ''}</body>
</html>
`,
    );
  }
}
cpSync(join(root, 'legal.css'), join(out, 'legal.css'));
cpSync(join(root, 'delete.js'), join(out, 'delete.js'));
console.log(`legal pages${draft ? ' (draft)' : ''}: ${PAGES.length * 2} written to ${out}`);
