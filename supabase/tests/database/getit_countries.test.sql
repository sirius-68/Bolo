-- More than one country: who sees whom, and money in each request's own currency.
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000000a1', 'lea@test.getit', '{"name": "Léa M"}'),
  ('a0000000-0000-0000-0000-0000000000a2', 'hira@test.getit', '{"name": "Hira B"}'),
  ('b0000000-0000-0000-0000-0000000000b1', 'paul@test.getit', '{"name": "Paul N"}'),
  ('b0000000-0000-0000-0000-0000000000b2', 'sam@test.getit', '{"name": "Sam K"}'),
  ('b0000000-0000-0000-0000-0000000000b3', 'mary@test.getit', '{"name": "Mary T"}'),
  ('b0000000-0000-0000-0000-0000000000b4', 'tom@test.getit', '{"name": "Tom A"}'),
  ('b0000000-0000-0000-0000-0000000000b5', 'uma@test.getit', '{"name": "Uma B"}');
select is((select city from public.profiles where id = 'a0000000-0000-0000-0000-0000000000a1'), '', 'a new account has no town yet');
select is((select country from public.profiles where id = 'a0000000-0000-0000-0000-0000000000a1'), null, 'and no country');

-- ---- the country
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-0000000000a1"}';
select lives_ok($$ select public.set_my_country('fr') $$, 'I say where I am');
select is((select country from public.profiles where id = auth.uid()), 'FR', 'kept as two capital letters');
select lives_ok($$ select public.set_my_country('Atlantis') $$, 'nonsense is ignored');
select is((select country from public.profiles where id = auth.uid()), 'FR', 'and changes nothing');
select throws_ok($$ update public.profiles set country = 'US' where id = auth.uid() $$, '42501', null, 'the column itself is not writable');
select throws_ok($$ update public.profiles set country = 'US' where id = 'b0000000-0000-0000-0000-0000000000b1' $$, '42501', null, 'mine or anyone else’s');
reset role;

-- Paul: Lyon. Sam: Paris (400 km away). Mary: Buea, Cameroon, works on site. Tom: Geneva, 110 km from Lyon.
-- Uma: Buea, works online for anyone.
update public.profiles set skills = '{Plumber}', work_status = 'open', area = '{"ways": ["go"], "radius": 10}' where id::text like 'b0000000%';
update public.profiles set country = 'FR', city = 'Lyon', location_approx = st_setsrid(st_makepoint(4.8357, 45.7640), 4326)::geography where id = 'b0000000-0000-0000-0000-0000000000b1';
update public.profiles set country = 'FR', city = 'Paris', location_approx = st_setsrid(st_makepoint(2.3522, 48.8566), 4326)::geography where id = 'b0000000-0000-0000-0000-0000000000b2';
update public.profiles set country = 'CM', city = 'Buea', location_approx = st_setsrid(st_makepoint(9.2411, 4.1531), 4326)::geography where id = 'b0000000-0000-0000-0000-0000000000b3';
update public.profiles set country = 'CH', city = 'Genève', location_approx = st_setsrid(st_makepoint(6.1432, 46.2044), 4326)::geography where id = 'b0000000-0000-0000-0000-0000000000b4';
update public.profiles set country = 'CM', city = 'Buea', area = '{"ways": ["online"], "reach": "anywhere"}' where id = 'b0000000-0000-0000-0000-0000000000b5';
update public.profiles set city = 'Lyon' where id = 'a0000000-0000-0000-0000-0000000000a1';
update public.profiles set city = 'Buea', country = 'CM' where id = 'a0000000-0000-0000-0000-0000000000a2';

-- ---- looking for a worker
set local role anon;
set local request.jwt.claims = '{}';
select results_eq($$ select w ->> 'name' from public.find_workers('Plumber', 4.83, 45.76, 'FR') w $$, $$ values ('Paul N'), ('Sam K'), ('Uma B') $$, 'in Lyon: the closest first, my country, and those who work online for anyone');
select results_eq($$ select w ->> 'name' from public.find_workers('Plumber', 6.10, 46.10, 'FR') w $$, $$ values ('Tom A'), ('Paul N'), ('Sam K'), ('Uma B') $$, 'near the border the closest may be across it');
select ok((select array_agg(w ->> 'name' order by w ->> 'name') from public.find_workers('Plumber', 9.24, 4.15, 'CM') w) = array['Mary T', 'Uma B'], 'in Buea: nobody from France');
select is((select count(*)::int from public.find_workers('Plumber')), 5, 'without a place or a country: everyone with the skill');
select is((select count(*)::int from public.find_workers('Tailor', 4.83, 45.76, 'FR')), 0, 'only the skill asked for');
select is((select count(*)::int from public.find_workers('Plumber', 999, 45.76, 'FR')), 3, 'a place that isn’t on the map is ignored');
reset role;
update public.profiles set visible = false where id = 'b0000000-0000-0000-0000-0000000000b1';
set local role anon;
select is((select count(*)::int from public.find_workers('Plumber', 4.83, 45.76, 'FR') w where w ->> 'name' = 'Paul N'), 0, 'a hidden profile is not found');
reset role;
update public.profiles set visible = true where id = 'b0000000-0000-0000-0000-0000000000b1';

-- ---- a request in euros
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-0000000000a1"}';
insert into public.posts (id, author_id, kind, title, cat, data, location) values
  ('e1', auth.uid(), 'request', 'Leaking sink', 'Plumber', '{"type": "place", "agent": "1", "cur": "EUR", "country": "FR", "service": "Leak repair"}', st_setsrid(st_makepoint(4.8357, 45.7640), 4326)::geography),
  ('e2', auth.uid(), 'request', 'Leaking tap', 'Plumber', '{"type": "place", "cur": "EUR"}', null);
select is((select country from public.posts where id = 'e1'), 'FR', 'a request says its country');
select is((select country from public.posts where id = 'e2'), 'FR', 'or takes its author’s');
select is((select country from public.post_feed where id = 'e1'), 'FR', 'and the list shows it');
reset role;
select results_eq($$ select recipient_id::text from public.notifications where event_key = 'newjob:e1' $$, $$ values ('b0000000-0000-0000-0000-0000000000b1') $$, 'only the plumber in Lyon is asked');
select results_eq($$ select recipient_id::text from public.notifications where event_key = 'newjob:e2' $$, $$ values ('b0000000-0000-0000-0000-0000000000b1') $$, 'with no exact place: the same town, in the same country');
-- a town of the same name in another country is another town
update public.profiles set city = 'Lyon', location_approx = null where id = 'b0000000-0000-0000-0000-0000000000b3';
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-0000000000a1"}';
insert into public.posts (id, author_id, kind, title, cat, data) values ('e3', auth.uid(), 'request', 'No water', 'Plumber', '{"type": "place", "cur": "EUR"}');
reset role;
select is((select count(*)::int from public.notifications where event_key = 'newjob:e3' and recipient_id = 'b0000000-0000-0000-0000-0000000000b3'), 0, 'Lyon in another country is not my Lyon');
update public.profiles set city = 'Buea', location_approx = st_setsrid(st_makepoint(9.2411, 4.1531), 4326)::geography where id = 'b0000000-0000-0000-0000-0000000000b3';

-- ---- online work: "in my country" means that
update public.profiles set area = '{"ways": ["online"], "reach": "country"}' where id = 'b0000000-0000-0000-0000-0000000000b2';
update public.profiles set skills = '{Developer}' where id in ('b0000000-0000-0000-0000-0000000000b2', 'b0000000-0000-0000-0000-0000000000b5');
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-0000000000a2"}';
insert into public.posts (id, author_id, kind, title, cat, data) values ('o1', auth.uid(), 'request', 'A website', 'Developer', '{"type": "online"}');
reset role;
select results_eq($$ select recipient_id::text from public.notifications where event_key = 'newjob:o1' $$, $$ values ('b0000000-0000-0000-0000-0000000000b5') $$, 'a request from Cameroon goes to the one who works for anyone, not to the one who works for France');

-- ---- offers in euros, and the agent
update public.profiles set services = '[{"id": "s1", "skill": "Leak repair", "price": 5000, "pub": true}]' where id = 'b0000000-0000-0000-0000-0000000000b1';
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-0000000000a1"}';
select is(public.agent_start('e1', 60, 'today', false) ->> 'cur', 'EUR', 'the agent works in euros');
select throws_ok($$ select public.agent_start('e1', 0, 'today', false) $$, null, null, 'a budget of nothing is refused');
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-0000000000b1"}';
select throws_like($$ insert into public.applications (post_id, price, when_text) values ('e1', 'XAF 40,000', 'Today') $$, '%priced in EUR%', 'an offer in another currency is refused');
insert into public.applications (post_id, price, when_text) values ('e1', 'EUR 80', to_char((now() at time zone 'UTC') + interval '1 hour', 'Dy FMDD Mon') || ', now');
select throws_like($$ update public.applications set price = 'USD 70' where post_id = 'e1' $$, '%priced in EUR%', 'and can’t be changed into one');
reset role;
select is((select counter from public.applications where post_id = 'e1'), 60, 'his listed 5,000 is in FCFA: it doesn’t count as “from 5,000 euros”, so he is asked about 60');
select matches((select body from public.notifications where type = 'counter'), '^has a budget of EUR 60 for “Leaking sink”\. Your price was EUR 80\.', 'the question is in euros');
select ok((select log::text like '%Paul offered EUR 80%' and log::text like '%if EUR 60 works%' and log::text not like '%FCFA%' from public.agent_runs where post_id = 'e1'), 'and so are the agent’s steps');
set local role authenticated;
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-0000000000b1"}';
select lives_ok($$ select public.agent_answer((select id from public.applications where post_id = 'e1'), true) $$, 'he says yes');
select is((select price from public.applications where post_id = 'e1'), 'EUR 60', 'his price is now 60 euros');
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-0000000000a1"}';
select is((public.agent_tick('e1') -> 'offers' -> 0 ->> 'amount')::int, 60, 'the number stays a number');
select lives_ok($$ select public.accept_application((select id from public.applications where post_id = 'e1')) $$, 'she books him');
select is((select price from public.bookings where post_id = 'e1'), 'EUR 60', 'the booking is in euros');

-- ---- a request keeps its currency; an older app knows nothing of all this
update public.posts set data = '{"type": "place", "cur": "USD"}' where id = 'e2';
select is((select data ->> 'cur' from public.posts where id = 'e2'), 'EUR', 'the currency doesn’t change after posting');
update public.posts set data = '{"type": "place"}' where id = 'e2';
select is((select data ->> 'cur' from public.posts where id = 'e2'), 'EUR', 'nor does an older app take it away');
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-0000000000a2"}';
insert into public.posts (id, author_id, kind, title, cat, data) values ('x1', auth.uid(), 'request', 'Sink', 'Plumber', '{"type": "place"}');
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-0000000000b3"}';
select lives_ok($$ insert into public.applications (post_id, price, when_text) values ('x1', 'XAF 7,000', 'Today') $$, 'an older app’s request and offer are in FCFA, as before');
select throws_like($$ update public.applications set price = 'EUR 12' where post_id = 'x1' $$, '%priced in XAF%', 'and only in FCFA');

-- ---- the words
reset role;
select is(private.trade_word('Security', true) || ', ' || private.trade_word('Nanny', true) || ', ' || private.trade_word('Plumber', false), 'security guards, nannies, plumber', 'trades in plain words');
select matches((select body from public.notifications where event_key = 'newjob:e1'), '^needs a plumber: “Leaking sink”', '“needs a plumber”');

-- ---- the admin panel
update public.bookings set state = 'confirmed' where post_id = 'e1';
set local role authenticated;
select throws_ok($$ select public.admin_countries(30) $$, null, null, 'only the team sees the numbers');
reset role;
insert into public.admin_users (user_id, role) values ('a0000000-0000-0000-0000-0000000000a2', 'owner');
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-0000000000a2", "aal": "aal2"}';
select ok(public.admin_countries(30) -> 'paid' @> '[{"cur": "EUR", "amount": 60, "jobs": 1}]', 'what was paid, per currency');
select ok(public.admin_countries(30) -> 'countries' @> '[{"country": "FR", "people": 3}]', 'and people per country');

select * from finish();
rollback;
