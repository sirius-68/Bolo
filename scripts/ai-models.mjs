// Which of the AI service's models can this key use, and which answer our question properly and fast?
// Reads the key from AI_KEY; prints model names, seconds and answers, never the key.
const key = process.env.AI_KEY;
const base = process.env.AI_BASE || 'https://api.bazaarlink.ai/v1';
const H = { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
const list = await fetch(`${base}/models`, { headers: H }).then((r) => r.json()).catch((e) => ({ error: e.message }));
const all = (list.data || []).map((m) => ({ id: String(m.id), price: m.pricing ? JSON.stringify(m.pricing).slice(0, 90) : '' }));
const free = all.filter((m) => /free/i.test(m.id) || /"prompt":"?0(\.0+)?"?[,}]/.test(m.price));
console.log(`${all.length} models, ${free.length} free`);
free.forEach((m) => console.log('free', m.id, m.price));
const small = all.filter((m) => /haiku|flash|mini|nano|lite|small/i.test(m.id) && !/image|audio|tts|embed|realtime|search|video|minimax|gemini-.*-pro/i.test(m.id));
small.forEach((m) => console.log('small', m.id, m.price));
const system = 'You match what a person needs to one kind of worker. Answer with one JSON object and nothing else: {"trade": <one of Plumber, Electrician, Cleaner, Builder, Nanny, Cook, Driver, or null>, "title": <2 to 6 words>}.';
for (const id of (process.env.TRY || small.map((m) => m.id).join(' ')).split(' ').filter(Boolean).slice(0, 24)) {
  const t = Date.now();
  try {
    const r = await fetch(`${base}/chat/completions`, { method: 'POST', headers: H, signal: AbortSignal.timeout(25000), body: JSON.stringify({ model: id, max_tokens: 700, temperature: 0, reasoning: { enabled: false }, messages: [{ role: 'system', content: system }, { role: 'user', content: 'water dey pass for my ceiling when rain fall' }] }) });
    const j = await r.json().catch(() => ({}));
    const c = j?.choices?.[0];
    console.log(`${r.status} ${((Date.now() - t) / 1000).toFixed(1)}s ${id} → ${j.model || ''} ${c?.finish_reason || ''} ${JSON.stringify(String(c?.message?.content ?? j?.error?.message ?? '').slice(0, 140))}`);
  } catch (e) {
    console.log(`-- ${((Date.now() - t) / 1000).toFixed(1)}s ${id} ${e.message}`);
  }
  await new Promise((r) => setTimeout(r, 1500));
}
