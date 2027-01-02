// How well do people's words find the right kind of worker? Runs the app's own matching (supabase/functions/_shared/
// match.ts) over two sets of requests:
//   tests/search/known.txt    everyday requests it must get right
//   tests/search/unseen.txt   requests it was never tuned on: how well it does with words nobody thought of
// Fails when a request of the first set goes wrong, or the second set drops below the marks at the bottom.
//   node scripts/search-test.mjs          summary and mistakes
//   node scripts/search-test.mjs --all    every line
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ts = createRequire(path.join(process.env.NODE_LIBS || root, 'x.js'))('typescript');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'search-'));
for (const f of ['services', 'match']) {
  const src = fs.readFileSync(path.join(root, 'supabase/functions/_shared', f + '.ts'), 'utf8');
  fs.writeFileSync(path.join(tmp, f + '.mjs'), ts.transpileModule(src, { compilerOptions: { module: 'ESNext', target: 'ESNext' } }).outputText.replace(/'\.\/(\w+)\.ts'/g, "'./$1.mjs'"));
}
const { jobsIn, match, unusable } = await import(pathToFileURL(path.join(tmp, 'match.mjs')).href);
const { SERVICE_LIST } = await import(pathToFileURL(path.join(tmp, 'services.mjs')).href);

function read(file) {
  const out = [];
  let want = null;
  for (const line of fs.readFileSync(path.join(root, 'tests/search', file), 'utf8').split('\n')) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const m = s.match(/^(en|fr|pcm) (.+)$/);
    if (m) out.push({ lang: m[1], text: m[2], ...want });
    else {
      const [trades, services = '*'] = s.split(' / ');
      want = { trades: trades.split(' | '), services: services.split(' | ') };
      for (const t of want.trades) if (t !== '-' && !SERVICE_LIST[t]) throw new Error(`${file}: no skill "${t}"`);
      for (const v of want.services) if (v !== '*' && !want.trades.some((t) => (SERVICE_LIST[t] || []).some((x) => x[0] === v))) throw new Error(`${file}: no service "${v}"`);
    }
  }
  return out;
}
const marks = {};
for (const file of ['known.txt', 'unseen.txt']) {
  const n = { all: 0, right: 0, asks: 0, offered: 0, wrong: 0, svcAll: 0, svcRight: 0 };
  const by = {};
  console.log(`\n${file}`);
  for (const r of read(file)) {
    const m = match(r.text);
    const none = r.trades[0] === '-';
    // right: the skill (or, for a need no skill covers, no skill) · asks: not sure, so the AI or the person decides · wrong: a wrong worker
    const right = none ? !m.trade : r.trades.includes(m.trade);
    const state = right ? 'right' : !m.trade ? 'asks' : 'wrong';
    n.all++;
    n[state]++;
    if (state === 'asks' && m.likely.some((t) => r.trades.includes(t))) n.offered++;
    const l = (by[r.lang] ||= { all: 0, right: 0, asks: 0, wrong: 0 });
    l.all++;
    l[state]++;
    const service = m.trade ? m.service : null;
    let svc = true;
    if (right && !none && r.services[0] !== '*') {
      n.svcAll++;
      svc = r.services.includes(service);
      if (svc) n.svcRight++;
    }
    if (process.argv.includes('--all') || state !== 'right' || (!svc && file === 'known.txt'))
      console.log(`  ${state === 'right' ? (svc ? 'right  ' : 'service') : state === 'asks' ? 'asks   ' : 'WRONG  '} ${r.lang.padEnd(3)} ${JSON.stringify(r.text)} → ${m.trade || (m.outside ? 'not ours' : 'not sure') + (m.likely.length ? ' (' + m.likely.join(', ') + ')' : '')}${service ? ' / ' + service : ''}   [${r.trades.join(' | ')}${r.services[0] === '*' ? '' : ' / ' + r.services.join(' | ')}]`);
  }
  marks[file] = n;
  const pc = (a, b) => `${a} of ${b} (${Math.round((100 * a) / (b || 1))}%)`;
  console.log(`  ${file}: right ${pc(n.right, n.all)} · not sure, asks ${n.asks} (the right one is offered ${n.offered} times) · wrong worker ${n.wrong} · service right ${pc(n.svcRight, n.svcAll)}`);
  console.log('  ' + Object.entries(by).map(([l, x]) => `${l}: ${x.right} of ${x.all} right, ${x.asks} asked, ${x.wrong} wrong`).join(' · '));
}
fs.rmSync(tmp, { recursive: true, force: true });
// two jobs in one sentence: both are found, neither is dropped
const TWO = [
  ['fix my sink and paint the living room', 'Plumber, Builder', 'fix my sink'],
  ['réparer l’évier et repeindre le salon', 'Plumber, Builder', 'réparer l’évier'],
  ['I need a cleaner on Friday and someone to fix the gate', 'Cleaner, Builder', 'I need a cleaner on Friday'],
  ['nettoyer la maison vendredi et tondre la pelouse', 'Cleaner, Farmer', 'nettoyer la maison vendredi'],
  ['a dj, a photographer and a cake for our wedding', 'Events, Cook', 'a dj'],
];
const lost = TWO.filter(([q, want, first]) => match(q).trade || match(q).likely.join(', ') !== want || jobsIn(q)[0]?.text !== first);
const ONE = ['wash and iron my shirts', 'ménage et garde d’enfants', 'scanner et imprimer des documents', 'tables and chairs to rent'];
const split = ONE.filter((q) => !match(q).trade);
console.log(`\ntwo jobs in one sentence: ${TWO.length - lost.length} of ${TWO.length} found · one job with an "and" in it: ${ONE.length - split.length} of ${ONE.length} kept whole`);
[...lost.map((x) => x[0]), ...split].forEach((q) => console.log('  WRONG   ' + q + ' → ' + JSON.stringify(match(q))));
const k = marks['known.txt'];
const u = marks['unseen.txt'];
const bad = [];
if (lost.length || split.length) bad.push('a sentence with "and" is read wrongly');
if (unusable.length) bad.push('phrases with only one word that means something: ' + unusable.join(', '));
if (k.right < k.all) bad.push(`${k.all - k.right} known requests don't find their skill`);
if (k.svcRight < k.svcAll) bad.push(`${k.svcAll - k.svcRight} known requests find the wrong service`);
if (u.right / u.all < 0.95) bad.push('fewer than 95% of the unseen requests find their skill');
if (u.wrong / u.all > 0.02) bad.push('more than 2% of the unseen requests go to a wrong worker');
if (bad.length) {
  console.log('\nFAILED: ' + bad.join('; '));
  process.exit(1);
}
console.log('\nAll marks met.');
