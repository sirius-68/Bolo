-- A booking follows from how the work is done, and a cancelled one leaves nothing behind (0031).
begin;
create extension if not exists pgtap with schema extensions;
select plan(48);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000000a1', 'hira@test.getit', '{"name": "Hira"}'),
  ('b0000000-0000-0000-0000-0000000000b2', 'dez@test.getit', '{"name": "Dez"}'),
  ('c0000000-0000-0000-0000-0000000000c3', 'second@test.getit', '{"name": "Second"}'),
  ('d0000000-0000-0000-0000-0000000000d4', 'other@test.getit', '{"name": "Other"}');
update public.profiles set city = 'Lyon', country = 'FR';
update public.profiles set skills = '{Designer}', work_status = 'open', area = '{"ways": ["go", "come", "online"], "home": "Croix-Rousse", "radius": 50}'
 where id in ('b0000000-0000-0000-0000-0000000000b2', 'c0000000-0000-0000-0000-0000000000c3');
insert into public.profiles_private (id, location) values ('a0000000-0000-0000-0000-0000000000a1', st_setsrid(st_makepoint(4.8357, 45.7640), 4326)::geography)
  on conflict (id) do update set location = excluded.location;

create function pg_temp.as_user(u text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true), set_config('role', 'authenticated', true); $$;
create function pg_temp.hira() returns void language sql as $$ select pg_temp.as_user('a0000000-0000-0000-0000-0000000000a1') $$;
create function pg_temp.dez() returns void language sql as $$ select pg_temp.as_user('b0000000-0000-0000-0000-0000000000b2') $$;
create function pg_temp.second() returns void language sql as $$ select pg_temp.as_user('c0000000-0000-0000-0000-0000000000c3') $$;
grant execute on all functions in schema pg_temp to public;
create function pg_temp.bk(p text) returns uuid language sql security definer set search_path = public as $$ select id from bookings where post_id = p order by created_at desc, (state = 'cancelled') limit 1 $$;
/** the newest offer on a request */
create function pg_temp.ap(p text) returns uuid language sql security definer set search_path = public as $$ select id from applications where post_id = p order by created_at desc, (stage = 'withdrawn') limit 1 $$;

-- four requests: online, at the worker's shop, at the client's place, and one more at the client's place
select pg_temp.hira();
insert into public.posts (id, author_id, kind, title, cat, area, data, location) values
  ('net', auth.uid(), 'request', 'A logo', 'Designer', 'Online', '{"type": "online", "country": "FR", "cur": "EUR"}', null),
  ('shop', auth.uid(), 'request', 'Posters', 'Designer', 'Bellecour, Lyon', '{"type": "shop", "country": "FR", "cur": "EUR"}', st_setsrid(st_makepoint(4.83, 45.76), 4326)::geography),
  ('home', auth.uid(), 'request', 'Paint a sign', 'Designer', 'Bellecour, Lyon', '{"type": "place", "country": "FR", "cur": "EUR"}', st_setsrid(st_makepoint(4.83, 45.76), 4326)::geography),
  ('home2', auth.uid(), 'request', 'Another sign', 'Designer', 'Bellecour, Lyon', '{"type": "place", "country": "FR", "cur": "EUR"}', st_setsrid(st_makepoint(4.83, 45.76), 4326)::geography);
select pg_temp.dez();
insert into public.applications (post_id, price, when_text) values ('net', 'EUR 80', 'Today'), ('shop', 'EUR 40', 'Today'), ('home', 'EUR 60', 'Today'), ('home2', 'EUR 60', 'Today');
select pg_temp.hira();
select public.accept_application(pg_temp.ap('net'));
select public.accept_application(pg_temp.ap('shop'));
select public.accept_application(pg_temp.ap('home'));

-- ---- an online job: nobody travels, nobody is followed
select is((select mode from public.booking_cards where post_id = 'net'), 'online', 'the booking keeps how the work is done');
select is((select dest from public.booking_cards where post_id = 'net'), null, 'an online job has no destination');
select is((select area from public.booking_cards where post_id = 'net'), 'Online', 'and no area');
select pg_temp.dez();
select lives_ok($$ select public.booking_step(pg_temp.bk('net'), 'working') $$, 'the worker starts it straight away');
select is((select state from public.bookings where post_id = 'net'), 'working', 'it is being worked on');
select throws_ok($$ insert into public.booking_locations (booking_id, lat, lng) values (pg_temp.bk('net'), 45.7, 4.8) $$, '42501', null, 'the worker’s position can’t be shared for it');
reset role;
select is((select body from public.notifications where event_key like 'bk:' || pg_temp.bk('net') || ':working%'), 'has started “A logo”', 'the client reads "has started", not "has arrived"');
select throws_ok($$ update public.bookings set state = 'onway' where post_id = 'net' $$, '23514', null, 'the table itself refuses "on the way" for an online job');
select throws_ok($$ update public.bookings set dest = st_setsrid(st_makepoint(4.8, 45.7), 4326)::geography where post_id = 'net' $$, '23514', null, 'and a destination');
select pg_temp.dez();
select lives_ok($$ select public.booking_step(pg_temp.bk('net'), 'done') $$, 'done');
select pg_temp.hira();
select lives_ok($$ select public.booking_step(pg_temp.bk('net'), 'confirmed') $$, 'confirmed by the client');

-- ---- at the worker's shop: an app from before this still sends "on the way" and "arrived"
select is((select mode from public.booking_cards where post_id = 'shop'), 'shop', 'a shop job is a shop job');
select is((select area from public.booking_cards where post_id = 'shop'), 'Croix-Rousse, Lyon', 'its area is the worker’s, where the client goes');
select pg_temp.dez();
select lives_ok($$ select public.booking_step(pg_temp.bk('shop'), 'onway', 9) $$, 'an older app''s "on the way" is understood');
select is((select state from public.bookings where post_id = 'shop'), 'working', 'as starting');
select is((select eta_min from public.bookings where post_id = 'shop'), null, 'with no arrival time');
select lives_ok($$ select public.booking_step(pg_temp.bk('shop'), 'working') $$, 'and its "arrived" changes nothing');
reset role;
select is((select count(*)::int from public.notifications where event_key like 'bk:' || pg_temp.bk('shop') || ':working%'), 1, 'the client is told once');

-- ---- at the client's place: as it always was
select ok((select dest is not null and mode = 'place' from public.bookings where post_id = 'home'), 'a job at the client’s place has a destination');
select pg_temp.dez();
select throws_ok($$ select public.booking_step(pg_temp.bk('home'), 'working') $$, null, null, 'the worker can’t have arrived before leaving');
select lives_ok($$ select public.booking_step(pg_temp.bk('home'), 'onway', 12) $$, 'sets off');
select lives_ok($$ insert into public.booking_locations (booking_id, lat, lng) values (pg_temp.bk('home'), 45.7, 4.8) $$, 'shares where they are');

-- ---- booked in a chat
reset role;
insert into public.conversations (id) values ('00000000-0000-0000-0000-0000000000c9');
insert into public.conversation_members (conversation_id, user_id) values
  ('00000000-0000-0000-0000-0000000000c9', 'a0000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000c9', 'b0000000-0000-0000-0000-0000000000b2');
select pg_temp.hira();
insert into public.messages (id, conversation_id, kind, body, data) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c9', 'offer', '', '{"job": "Flyer", "price": "EUR 30", "when": "Today", "worker": "recipient", "type": "online"}'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000c9', 'offer', '', '{"job": "Menu", "price": "EUR 30", "when": "Today", "worker": "recipient", "area": "Lyon"}'),
  ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000c9', 'offer', '', '{"job": "Card", "price": "EUR 30", "when": "Today", "worker": "recipient"}');
select pg_temp.dez();
select public.answer_offer('00000000-0000-0000-0000-0000000000e1', true);
select is((select mode from public.bookings where title = 'Flyer'), 'online', 'a chat booking keeps what was agreed in the chat');
select public.answer_offer('00000000-0000-0000-0000-0000000000e2', true);
select is((select mode from public.bookings where title = 'Menu'), 'place', 'one that doesn’t say is at the client’s place');
select ok((select dest is not null from public.bookings where title = 'Menu'), 'which the server knows, without the app sending it in the chat');
reset role;
update public.profiles set area = '{"ways": ["online"]}' where id = 'b0000000-0000-0000-0000-0000000000b2';
select pg_temp.dez();
select public.answer_offer('00000000-0000-0000-0000-0000000000e3', true);
select is((select mode from public.bookings where title = 'Card'), 'online', 'unless this worker only works online');
reset role;
update public.profiles set area = '{"ways": ["go", "come", "online"], "home": "Croix-Rousse", "radius": 50}' where id = 'b0000000-0000-0000-0000-0000000000b2';

-- ---- the worker cancels: the request is really open again
delete from public.notifications where event_key = 'newjob:home' and recipient_id = 'c0000000-0000-0000-0000-0000000000c3';
select pg_temp.as_user('d0000000-0000-0000-0000-0000000000d4');
select throws_ok($$ select public.cancel_booking(pg_temp.bk('home')) $$, null, null, 'a stranger can’t cancel a job');
select pg_temp.dez();
select lives_ok($$ select public.booking_step(pg_temp.bk('home'), 'cancelled') $$, 'the worker cancels (as older apps do)');
reset role;
select is((select status from public.posts where id = 'home'), 'open', 'the request is open');
select is((select stage from public.applications where id = pg_temp.ap('home')), 'withdrawn', 'the offer that was accepted no longer stands');
select is((select count(*)::int from public.booking_locations where booking_id = pg_temp.bk('home')), 0, 'the shared position is gone');
select is((select body from public.notifications where event_key = 'bk:' || pg_temp.bk('home') || ':cancelled'), 'cancelled “Paint a sign”. Your request is open again.', 'the client is told both things');
select is((select target from public.notifications where event_key = 'bk:' || pg_temp.bk('home') || ':cancelled'), '{"k": "job", "id": "home"}'::jsonb, 'and the notification opens the request, not the job that is gone');
select is((select count(*)::int from public.notifications where event_key = 'newjob:home' and recipient_id = 'c0000000-0000-0000-0000-0000000000c3'), 1, 'the next worker is asked at once');
-- the same worker may offer again, and the client hears of it
select pg_temp.dez();
select lives_ok($$ insert into public.applications (post_id, price, when_text) values ('home', 'EUR 55', 'Tomorrow') $$, 'the same worker can send a new offer');
select throws_ok($$ insert into public.applications (post_id, price, when_text) values ('home', 'EUR 50', 'Tomorrow') $$, '23505', null, 'but only one at a time');
reset role;
select is((select count(*)::int from public.notifications where event_key = 'offer:' || pg_temp.ap('home')), 1, 'the client hears about the new offer');
select pg_temp.hira();
select lives_ok($$ select public.accept_application(pg_temp.ap('home')) $$, 'and can book it');
select is((select offers from public.post_feed where id = 'home'), 1, 'one offer is counted, not the one that is gone');

-- ---- the client cancels but still needs someone
select lives_ok($$ select public.cancel_booking(pg_temp.bk('home'), true) $$, 'the client cancels and keeps looking');
select is((select status from public.posts where id = 'home'), 'open', 'the request is open');
reset role;
select is((select body from public.notifications where event_key like 'bk:%:cancelled' and recipient_id = 'b0000000-0000-0000-0000-0000000000b2'), 'cancelled “Paint a sign”', 'the worker is told');

-- ---- the client doesn't need it any more
select pg_temp.hira();
select public.accept_application(pg_temp.ap('home2'));
select lives_ok($$ select public.cancel_booking(pg_temp.bk('home2'), false) $$, 'the client cancels for good');
reset role;
select is((select status from public.posts where id = 'home2'), 'closed', 'the request closes too');
select is((select stage from public.applications where id = pg_temp.ap('home2')), 'withdrawn', 'and nothing says booked any more');
select pg_temp.second();
select throws_ok($$ insert into public.applications (post_id, price, when_text) values ('home2', 'EUR 50', 'Tomorrow') $$, '42501', null, 'nobody can send an offer on it');

-- ---- too late
select pg_temp.hira();
select throws_ok($$ select public.cancel_booking(pg_temp.bk('shop')) $$, null, null, 'a job being worked on can’t be cancelled');
reset role;
select is((select count(*)::int from public.applications a join public.bookings b on b.application_id = a.id where b.state = 'cancelled' and a.stage in ('accepted', 'hired')), 0, 'no accepted offer is left behind by a cancelled booking');

select * from finish();
rollback;
