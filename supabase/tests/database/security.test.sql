-- The security review (0028): each attack that used to work, and the ordinary use next to it that must keep working.
-- Ana (client), Ben (worker), Carl (a stranger), Sue (support), Olu (owner of the panel).
begin;
create extension if not exists pgtap with schema extensions;
select plan(42);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'ana@test.getit', '{"name": "Ana"}'),
  ('b0000000-0000-0000-0000-000000000002', 'ben@test.getit', '{"name": "Ben"}'),
  ('c0000000-0000-0000-0000-000000000003', 'carl@test.getit', '{"name": "Carl"}'),
  ('d0000000-0000-0000-0000-000000000004', 'sue@test.getit', '{"name": "Sue"}'),
  ('e0000000-0000-0000-0000-000000000005', 'olu@test.getit', '{"name": "Olu"}');
insert into public.admin_users (user_id, role) values ('d0000000-0000-0000-0000-000000000004', 'support'), ('e0000000-0000-0000-0000-000000000005', 'owner');
insert into storage.objects (bucket_id, name) values ('avatars', 'a0000000-0000-0000-0000-000000000001/a.jpg'), ('job-photos', 'a0000000-0000-0000-0000-000000000001/b.jpg');
insert into private.push_config (id, url, secret) values (1, 'https://ourproject.supabase.co/functions/v1/push', repeat('x', 32))
  on conflict (id) do update set url = excluded.url;
create temp table v (k text primary key, id uuid) on commit drop;
grant all on v to public;

-- ================================================================ 1. a private chat has two people
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001"}';
select public.set_my_location(4.0512345, 9.7012345);
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002"}';
insert into v select 'chat', public.start_direct('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.add_group_members((select id from v where k = 'chat'), array['c0000000-0000-0000-0000-000000000003'::uuid]) $$, 'P0001', 'only the group owner can add people', 'nobody can add a stranger to a 1-to-1 chat');
insert into v select 'group', public.create_group('Site team', '', '', '[]', array['a0000000-0000-0000-0000-000000000001'::uuid]);
select lives_ok($$ select public.add_group_members((select id from v where k = 'group'), array['c0000000-0000-0000-0000-000000000003'::uuid]) $$, 'a group owner still adds people');
select is((select count(*)::int from public.conversation_members where conversation_id = (select id from v where k = 'group')), 3, 'and they are in');
select throws_ok($$ select public.create_group('Spam', '', '', '[]', (select array_agg(gen_random_uuid()) from generate_series(1, 51))) $$, null, null, 'not hundreds of people at once');

-- ================================================================ 2. links in a chat
insert into public.messages (conversation_id, kind, data) select id, 'file', '{"path": "x/y.pdf", "name": "quote.pdf", "url": "https://evil.example/x"}' from v where k = 'chat';
select ok((select not data ? 'url' from public.messages where kind = 'file'), 'a file cannot carry an address of its own');
select is((select data ->> 'path' from public.messages where kind = 'file'), 'x/y.pdf', 'it keeps its place in our storage');

-- ================================================================ 3. exact places
insert into public.messages (id, conversation_id, kind, data) select '10000000-0000-0000-0000-000000000001', id, 'offer', '{"job": "Tap", "price": "XAF 5,000", "worker": "sender"}' from v where k = 'chat';
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001"}';
select lives_ok($$ select public.answer_offer('10000000-0000-0000-0000-000000000001', true) $$, 'Ana accepts a quote');
insert into public.messages (id, conversation_id, kind, data) select '10000000-0000-0000-0000-000000000002', id, 'offer', '{"job": "Sink", "worker": "recipient", "lat": 4.0512345, "lng": 9.7012345}' from v where k = 'chat';
insert into public.messages (id, conversation_id, kind, body, data) select '10000000-0000-0000-0000-000000000003', id, 'loc', 'here', '{"lat": 4.0512345, "lng": 9.7012345}' from v where k = 'chat';
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002"}';
select ok((select dest is not null and abs(dest_lat - 4.0512345) > 0.0005 from public.booking_cards limit 1), 'the worker gets the area, not her exact position');
select is((select (data ->> 'lat')::numeric from public.messages where id = '10000000-0000-0000-0000-000000000002'), 4.05, 'a hire request carries the area');
select is((select (data ->> 'lat')::numeric from public.messages where id = '10000000-0000-0000-0000-000000000003'), 4.0512345, 'a place she shares on purpose stays exact');
select lives_ok($$ select public.answer_offer('10000000-0000-0000-0000-000000000002', true) $$, 'a hire request can still be accepted');
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001"}';
select ok((select location_approx is not null from public.profiles where id = auth.uid()), 'a visible profile has its area');
update public.profiles set visible = false where id = auth.uid();
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002"}';
select ok((select location_approx is null from public.profiles where id = 'a0000000-0000-0000-0000-000000000001'), 'a hidden profile has no position anywhere');
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001"}';
select public.set_my_location(4.06, 9.71);
select ok((select location_approx is null from public.profiles where id = auth.uid()), 'moving around does not bring it back');
update public.profiles set visible = true where id = auth.uid();
select ok((select location_approx is not null from public.profiles where id = auth.uid()), 'showing the profile again does');

-- ================================================================ 4. pictures
update public.profiles set avatar_url = 'https://evil.example/track.gif' where id = auth.uid();
select is((select avatar_url from public.profiles where id = auth.uid()), null, 'a picture from another site is left out');
update public.profiles set avatar_url = 'https://otherproject.supabase.co/storage/v1/object/public/avatars/a0000000-0000-0000-0000-000000000001/a.jpg' where id = auth.uid();
select is((select avatar_url from public.profiles where id = auth.uid()), null, 'also from somebody else''s Supabase project');
update public.profiles set avatar_url = 'https://ourproject.supabase.co/storage/v1/object/public/avatars/a0000000-0000-0000-0000-000000000001/avatar-1764000000000.jpg' where id = auth.uid();
select ok((select avatar_url is not null from public.profiles where id = auth.uid()), 'her own upload is kept');
insert into public.posts (id, author_id, kind, photos, data) values ('sp1', auth.uid(), 'photo',
  array['https://evil.example/t.gif', 'https://ourproject.supabase.co/storage/v1/object/public/job-photos/a0000000-0000-0000-0000-000000000001/11111111-2222-3333-4444-555555555555.jpg'], '{"src": "https://evil.example/t.gif", "when": "Today"}');
select is((select cardinality(photos) from public.posts where id = 'sp1'), 1, 'a post keeps only photos uploaded here');
select is((select data from public.posts where id = 'sp1'), '{"when": "Today"}'::jsonb, 'and no picture address hidden in its details');

-- ================================================================ 5. ID checks and files
select throws_ok($$ insert into public.verifications (kind, files) values ('id', array['b0000000-0000-0000-0000-000000000002/id.jpg']) $$, '42501', null, 'someone else''s document cannot be sent as my ID');
select lives_ok($$ insert into public.verifications (kind, files) values ('id', array['a0000000-0000-0000-0000-000000000001/id.jpg']) $$, 'my own can');
select is((select count(*)::int from storage.objects where bucket_id in ('avatars', 'job-photos')), 2, 'I can see my own files (needed to replace and remove them)');
set local request.jwt.claims = '{"sub": "c0000000-0000-0000-0000-000000000003"}';
select is((select count(*)::int from storage.objects where bucket_id in ('avatars', 'job-photos')), 0, 'nobody else can list them');
set local role anon;
set local request.jwt.claims = '';
select is((select count(*)::int from storage.objects), 0, 'and nothing without an account');

-- ================================================================ 6. the team's note
set local role authenticated;
set local request.jwt.claims = '{"sub": "e0000000-0000-0000-0000-000000000005"}';
select lives_ok($$ select public.admin_suspend('c0000000-0000-0000-0000-000000000003', true, 'complaint from a client') $$, 'the owner suspends Carl');
select is(public.admin_person('c0000000-0000-0000-0000-000000000003') -> 'profile' ->> 'suspended_note', 'complaint from a client', 'the panel shows the reason');
set local role anon;
set local request.jwt.claims = '';
select is((select count(*)::int from public.profiles where suspended_note is not null), 0, 'the public profile does not');
set local role authenticated;
set local request.jwt.claims = '{"sub": "e0000000-0000-0000-0000-000000000005"}';
select public.admin_suspend('c0000000-0000-0000-0000-000000000003', false);
select is(public.admin_person('c0000000-0000-0000-0000-000000000003') -> 'profile' ->> 'suspended_note', null, 'restoring the account removes it');

-- ================================================================ 7. admins only through the audited functions
set local request.jwt.claims = '{"sub": "d0000000-0000-0000-0000-000000000004"}';
delete from public.posts where id = 'sp1';
select is((select count(*)::int from public.posts where id = 'sp1'), 1, 'support cannot delete a post behind the audit log''s back');
select throws_ok($$ select public.admin_remove_content('post', 'sp1') $$, null, null, 'nor through the panel');
set local request.jwt.claims = '{"sub": "e0000000-0000-0000-0000-000000000005"}';
select lives_ok($$ select public.admin_remove_content('post', 'sp1') $$, 'the owner removes it');
select is((select count(*)::int from public.audit_log where action = 'content.remove'), 1, 'and it is written down');

-- ================================================================ 8. free tries
reset role;
insert into public.posts (id, author_id, kind, title, cat) select 't' || i, 'a0000000-0000-0000-0000-000000000001', 'request', 'x', 'Plumber' from generate_series(1, 4) i;
insert into public.agent_runs (post_id, client_id) select 't' || i, 'a0000000-0000-0000-0000-000000000001' from generate_series(1, 3) i;
update public.agent_runs set counted = true;
update public.agent_runs set counted = true;
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001"}';
select is((public.agent_left() ->> 'used')::int, 3, 'three tries used, each counted once');
delete from public.posts where id in ('t1', 't2', 't3');
select is((public.agent_left() ->> 'used')::int, 3, 'deleting the requests does not give them back');
select throws_ok($$ select public.agent_start('t4', null, 'today', false) $$, 'P0001', 'pro_needed', 'a fourth needs Pro');
reset role;
update public.profiles set pro_regular = true where id = 'a0000000-0000-0000-0000-000000000001';
set local role authenticated;
select lives_ok($$ select public.agent_start('t4', null, 'today', false) $$, 'with Pro it starts');

-- ================================================================ 9. blocks and sizes
insert into public.blocks (blocked_id) values ('b0000000-0000-0000-0000-000000000002');
select is(public.is_blocked('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002'), true, 'Ana can ask about herself');
set local request.jwt.claims = '{"sub": "c0000000-0000-0000-0000-000000000003"}';
select throws_ok($$ select public.is_blocked('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002') $$, '42501', null, 'Carl cannot ask who blocked whom');
select throws_ok($$ update public.profiles set bio = repeat('a', 300000) where id = auth.uid() $$, null, null, 'a profile cannot be used to store huge texts');
select lives_ok($$ update public.profiles set bio = repeat('a', 5000), name = repeat('b', 500) where id = auth.uid() $$, 'a long but normal one is fine');
select is((select char_length(name) from public.profiles where id = auth.uid()), 120, 'a name is cut at 120 characters');

select * from finish();
rollback;
