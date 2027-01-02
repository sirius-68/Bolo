// Every text of the app has its French line. Run: node scripts/check-lang.mjs   (add --list to print what is missing as JSON)
// It reads the code: each tr('…') and the lists of texts named in LISTS (shown with tr(value)).
// Fails when a French line is missing, when a French line uses a part {x} the English doesn't have, or when an
// English text is still shown without tr() in the lists it knows.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ts = createRequire(process.env.TS_FROM ? pathToFileURL(process.env.TS_FROM + '/x.js') : import.meta.url)('typescript');
// lists kept in English (stored, sent to the server, or compared) and translated where they are shown
const LISTS = ['NEEDS', 'WHENS', 'WHERES', 'STEPS', 'WAYS', 'REACH', 'POINTS', 'TAGS_WORKER', 'TAGS_CLIENT', 'WORDS', 'PROBLEMS', 'WHY_CLIENT', 'WHY_WORKER', 'NOTIF_SETS', 'REPORT_REASONS', 'WHATS_NEW', 'WANT_TEXT', 'ODD', 'CATS', 'SERVICE_LIST'];
const files = [];
const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) && !/^src\/lang\//.test(`${d}/${e.name}`) && files.push(`${d}/${e.name}`)));
['app', 'src'].forEach(walk);
files.push('supabase/functions/_shared/services.ts');

const need = new Map(); // English text → where
const add = (k, at) => k.trim() && !need.has(k) && need.set(k, at);
const human = (s) => /[A-Za-z]{2}/.test(s) && !/^(#|[a-z]+(-[a-z]+)*$)/.test(s);
for (const f of files) {
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const at = (n) => `${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const texts = (n) => { // the texts an argument can be: 'a', x ? 'a' : 'b', x || 'a'
    if (ts.isParenthesizedExpression(n)) return texts(n.expression);
    if (ts.isStringLiteralLike(n)) return [n];
    if (ts.isConditionalExpression(n)) return [...texts(n.whenTrue), ...texts(n.whenFalse)];
    if (ts.isBinaryExpression(n) && /^(\|\||\?\?)$/.test(n.operatorToken.getText())) return [...texts(n.left), ...texts(n.right)];
    return [];
  };
  const inList = (n) => ts.forEachChild(n, function w(m) {
    if (ts.isPropertyAssignment(m)) {
      if (/^(key|icon|colors)$/.test(m.name.getText())) return;
      return m.initializer && w(m.initializer);
    }
    if (ts.isStringLiteralLike(m) && human(m.text)) add(m.text, at(m));
    ts.forEachChild(m, w);
  });
  (function w(n) {
    if (ts.isVariableDeclaration(n) && LISTS.includes(n.name.getText()) && n.initializer) {
      if (n.name.getText() === 'SERVICE_LIST') n.initializer.properties.forEach((p) => p.initializer.elements.forEach((e) => add(e.elements[0].text, at(e))));
      else if (n.name.getText() === 'CATS') n.initializer.elements.forEach((e) => add(e.elements[0].text, at(e)));
      else if (n.name.getText() === 'ODD') n.initializer.properties.forEach((p) => add(p.initializer.text, at(p)));
      else if (n.name.getText() === 'WANT_TEXT') n.initializer.properties.forEach((p) => add(p.initializer.text, at(p)));
      else if (n.name.getText() === 'NEEDS') n.initializer.elements.forEach((e) => add(e.elements[0].text, at(e)));
      else inList(n.initializer);
    }
    if (ts.isCallExpression(n) && n.expression.getText() === 'tr' && n.arguments[0]) {
      texts(n.arguments[0]).forEach((x) => add(x.text, at(x)));
      const v = n.arguments[1];
      if (v && ts.isObjectLiteralExpression(v)) v.properties.forEach((p) => ts.isPropertyAssignment(p) && texts(p.initializer).forEach((x) => human(x.text + ' x') && add(x.text, at(x))));
    }
    ts.forEachChild(n, w);
  })(sf);
}

// src/lang/fr.ts, read as data
const js = (f) => ts.transpileModule(fs.readFileSync(path.join(root, f), 'utf8'), { compilerOptions: { module: 'ESNext', target: 'ESNext' } }).outputText;
const tmp = fs.mkdtempSync(path.join((await import('node:os')).tmpdir(), 'lang-'));
for (const f of ['src/lang/fr.ts', 'supabase/functions/_shared/fr.ts', 'supabase/functions/_shared/money.ts']) {
  const to = path.join(tmp, f.replace(/\.ts$/, '.mjs'));
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, js(f).replace(/from '((?:\.\.?\/)[^']+?)(?:\.ts)?'/g, "from '$1.mjs'"));
}
const { FR } = await import(pathToFileURL(path.join(tmp, 'src/lang/fr.mjs')).href);
const missing = [...need].filter(([k]) => FR[k] === undefined);
const parts = (s) => new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
const wrong = Object.entries(FR).filter(([k, v]) => [...parts(v)].some((x) => !parts(k).has(x)));
const unused = Object.keys(FR).filter((k) => !need.has(k));
if (process.argv.includes('--list')) console.log(JSON.stringify(Object.fromEntries(missing), null, 1));
else {
  missing.forEach(([k, at]) => console.log(`missing  ${at}  ${JSON.stringify(k)}`));
  wrong.forEach(([k, v]) => console.log(`part not in the English  ${JSON.stringify(k)} → ${JSON.stringify(v)}`));
  if (process.argv.includes('--unused')) unused.forEach((k) => console.log(`unused  ${JSON.stringify(k)}`));
  console.log(`${need.size} texts, ${Object.keys(FR).length} French lines, ${missing.length} missing, ${wrong.length} wrong parts`);
}
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(missing.length || wrong.length ? 1 : 0);
