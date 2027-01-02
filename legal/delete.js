/* Deletes a getit account from the web: email → code → "are you sure" → the same server function the app uses.
   Nothing is kept in the browser. The words come from the page (data-…), so both languages share this file. */
(() => {
  const box = document.getElementById('del');
  const w = box.dataset;
  const $ = (id) => document.getElementById(id);
  const { url, key } = window.BOLO || {};
  const say = (t) => ($('say').textContent = t || '');
  const only = (id) => ['f1', 'f2', 'f3'].forEach((x) => ($(x).hidden = x !== id));
  let email = '';
  let token = '';

  const call = async (path, body, bearer) => {
    const r = await fetch(url + path, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json', ...(bearer ? { authorization: 'Bearer ' + bearer } : {}) }, body: JSON.stringify(body) });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  /** One thing at a time: the buttons rest while the server answers. */
  const busy = async (fn) => {
    const all = box.querySelectorAll('button');
    all.forEach((b) => (b.disabled = true));
    say('');
    try {
      await fn();
    } catch {
      say(w.fail);
    }
    all.forEach((b) => (b.disabled = false));
  };

  only('f1');
  if ('off' in w || !url) return box.querySelectorAll('button, input').forEach((b) => (b.disabled = true)); // a draft deletes nothing

  // the answer is the same whether or not the email has an account: this page mustn't tell who uses getit
  const send = () =>
    busy(async () => {
      const r = await call('/auth/v1/otp', { email, create_user: false });
      if (r.status === 429) return say(w.slow);
      if (r.status >= 500) return say(w.fail);
      only('f2');
      say(w.sent);
      $('code').focus();
    });
  $('f1').addEventListener('submit', (e) => {
    e.preventDefault();
    email = $('email').value.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return say(w.bad);
    void send();
  });
  $('again').addEventListener('click', () => (($('code').value = ''), void send()));
  $('f2').addEventListener('submit', (e) => {
    e.preventDefault();
    void busy(async () => {
      const r = await call('/auth/v1/verify', { type: 'email', email, token: $('code').value.replace(/\D/g, '') });
      if (r.status === 429) return say(w.slow);
      if (!r.data.access_token) return say(r.status >= 500 ? w.fail : w.wrong);
      token = r.data.access_token;
      $('sure').textContent = w.sure.replace('{email}', email);
      only('f3');
      $('no').focus();
    });
  });
  $('no').addEventListener('click', () => {
    void busy(async () => {
      await call('/auth/v1/logout?scope=local', {}, token).catch(() => {});
      token = '';
      $('code').value = '';
      only('f1');
      say(w.kept);
    });
  });
  $('yes').addEventListener('click', () => {
    void busy(async () => {
      const r = await call('/functions/v1/delete-account', {}, token);
      if (!r.data.ok) return say(w.fail);
      token = '';
      only('');
      say(w.done);
    });
  });
})();
