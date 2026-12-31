# Terms, privacy policy and account-deletion page

Drafts, in English (`en/`) and French (`fr/`). **Nobody sees them yet:** they aren't on the web, and the app doesn't link to them.

To put them in force:
1. Have a lawyer read `terms.md` and `privacy.md`. They describe what the app really does; if the app changes, change them.
2. Fill in `details.json`. `registration`, `eu_representative` and `uk_representative` may stay empty if you don't need them; the rest can't. `effective` is a date like `2027-02-01`. `backup_days` is how long Supabase keeps backups (Dashboard → Database → Backups).
3. Set `"ready": true` and merge. The admin panel's workflow then puts the pages next to the panel, and the next app release links to them (sign-in screen and You).

To read them as pages first: `node scripts/build-legal.mjs out/legal --draft`, then open `out/legal/terms.html`.

A company outside the European Union that offers getit there usually needs a representative in it, and another in the United Kingdom.
