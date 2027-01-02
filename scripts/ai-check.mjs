// After a deploy: does the AI behind "understand" really answer? Asks the deployed server a few things the word lists
// don't settle, and prints each answer with the model that gave it. The app works without it (people pick the kind of
// worker themselves), so a bad result is a warning, not a failed deploy.
//   node scripts/ai-check.mjs https://<project>.supabase.co
const ASK = [
  ['the kitchen bench needs resurfacing', ['Builder']],
  ['our cold room stopped cooling the meat', ['Electrician']],
  ['mes sols en marbre ont perdu leur éclat', ['Cleaner', 'Builder']],
  ['quelqu’un pour tenir la caisse de mon magasin samedi', ['Sales', 'Accountant', 'Admin']],
  ['my child refuses to eat when I am at work, I need somebody with him', ['Nanny']],
  ['water dey pass for my ceiling when rain fall', ['Builder', 'Plumber']],
  ['tell me a joke', [null]],
];
const url = process.argv[2];
let good = 0;
for (const [text, want] of ASK) {
  let line;
  try {
    const r = await fetch(`${url}/functions/v1/understand`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(40000) });
    const d = await r.json();
    const ok = r.ok && want.includes(d.trade);
    if (ok) good++;
    line = `${ok ? 'right' : 'WRONG'}  ${JSON.stringify(text)} → ${r.ok ? `${d.trade}${d.service ? ' / ' + d.service : ''} · “${d.title}” · ${d.by} ${d.model || ''}` : `${r.status} ${JSON.stringify(d).slice(0, 200)}`}`;
  } catch (e) {
    line = `WRONG  ${JSON.stringify(text)} → ${e.message}`;
  }
  console.log(line);
}
console.log(`${good} of ${ASK.length} understood`);
if (good < ASK.length - 2) console.log(`::warning::the AI answered ${good} of ${ASK.length} requests: people are asked to pick the kind of worker themselves`);
