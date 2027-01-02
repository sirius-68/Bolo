-- ID photos go once the check is decided; a deleted account takes its messages and chat files with it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-0000000000c1', 'ada@test.getit', '{"name": "Ada M"}'),
  ('c0000000-0000-0000-0000-0000000000c2', 'ben@test.getit', '{"name": "Ben N"}'),
  ('c0000000-0000-0000-0000-0000000000c9', 'team@test.getit', '{"name": "Team T"}');
insert into public.admin_users (user_id, role) values ('c0000000-0000-0000-0000-0000000000c9', 'owner');

-- ---- ID photos (the real storage refuses deletes that don't come from its own API; here we stand in for it)
select set_config('storage.allow_delete_query', 'true', true) \gset
insert into storage.objects (bucket_id, name) values
  ('verifications', 'c0000000-0000-0000-0000-0000000000c1/card.jpg'), ('verifications', 'c0000000-0000-0000-0000-0000000000c2/card.jpg');
insert into public.verifications (user_id, kind, files, status) values
  ('c0000000-0000-0000-0000-0000000000c1', 'id', '{c0000000-0000-0000-0000-0000000000c1/card.jpg}', 'approved'),
  ('c0000000-0000-0000-0000-0000000000c2', 'id', '{c0000000-0000-0000-0000-0000000000c2/card.jpg}', 'pending');
set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-0000-0000-0000000000c1"}';
delete from storage.objects where bucket_id = 'verifications';
reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'verifications'), 2, 'nobody else can remove ID photos');
set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-0000-0000-0000000000c9", "aal": "aal2"}';
delete from storage.objects where bucket_id = 'verifications';
delete from storage.objects where bucket_id <> 'verifications';
reset role;
select results_eq($$ select name from storage.objects where bucket_id = 'verifications' $$, $$ values ('c0000000-0000-0000-0000-0000000000c2/card.jpg') $$, 'the team clears the decided one, the one still waiting stays');

-- ---- a deleted account
insert into public.conversations (id, kind) values ('cc000000-0000-0000-0000-0000000000c1', 'direct');
insert into public.conversation_members (conversation_id, user_id) values
  ('cc000000-0000-0000-0000-0000000000c1', 'c0000000-0000-0000-0000-0000000000c1'), ('cc000000-0000-0000-0000-0000000000c1', 'c0000000-0000-0000-0000-0000000000c2');
insert into storage.objects (bucket_id, name, owner) values
  ('chat', 'cc000000-0000-0000-0000-0000000000c1/ada.jpg', 'c0000000-0000-0000-0000-0000000000c1'),
  ('chat', 'cc000000-0000-0000-0000-0000000000c1/ben.jpg', 'c0000000-0000-0000-0000-0000000000c2');
-- Ada also names Ben's photo in a message of hers: that must not make it hers
insert into public.messages (conversation_id, sender_id, kind, body, data) values
  ('cc000000-0000-0000-0000-0000000000c1', 'c0000000-0000-0000-0000-0000000000c1', 'text', 'My gate code is 1234', '{}'),
  ('cc000000-0000-0000-0000-0000000000c1', 'c0000000-0000-0000-0000-0000000000c1', 'img', '', '{"path": "cc000000-0000-0000-0000-0000000000c1/ben.jpg"}'),
  ('cc000000-0000-0000-0000-0000000000c1', 'c0000000-0000-0000-0000-0000000000c2', 'text', 'On my way', '{}');
select cmp_ok((select count(*)::int from public.notifications where actor_id = 'c0000000-0000-0000-0000-0000000000c1'), '>', 0, 'Ben got pop-ups about Ada');

set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-0000-0000-0000000000c2"}';
select throws_ok($$ select public.account_erase('c0000000-0000-0000-0000-0000000000c1') $$, '42501', null, 'nobody can erase someone else');
select throws_ok($$ select public.account_erase('c0000000-0000-0000-0000-0000000000c2') $$, '42501', null, 'or call it for themselves');
select throws_ok($$ select * from public.account_chat_files('c0000000-0000-0000-0000-0000000000c1') $$, '42501', null, 'or list someone’s files');
reset role;
set local role anon;
select throws_ok($$ select public.account_erase('c0000000-0000-0000-0000-0000000000c1') $$, '42501', null, 'nor can a visitor');
reset role;

set local role service_role;
select results_eq($$ select * from public.account_chat_files('c0000000-0000-0000-0000-0000000000c1') $$, $$ values ('cc000000-0000-0000-0000-0000000000c1/ada.jpg') $$, 'only the files Ada uploaded are hers');
select lives_ok($$ select public.account_erase('c0000000-0000-0000-0000-0000000000c1') $$, 'the server erases');
reset role;
select is((select count(*)::int from public.messages where conversation_id = 'cc000000-0000-0000-0000-0000000000c1' and sender_id = 'c0000000-0000-0000-0000-0000000000c1'), 0, 'her messages are gone');
select is((select count(*)::int from public.messages where body like '%gate code%'), 0, 'and their text with them');
select is((select count(*)::int from public.messages where sender_id = 'c0000000-0000-0000-0000-0000000000c2' and body = 'On my way'), 1, 'Ben keeps his own');
select is((select count(*)::int from public.notifications where actor_id = 'c0000000-0000-0000-0000-0000000000c1'), 0, 'no pop-up about her is left');
select lives_ok($$ delete from auth.users where id = 'c0000000-0000-0000-0000-0000000000c1' $$, 'then the account goes');
select is((select count(*)::int from public.profiles where id = 'c0000000-0000-0000-0000-0000000000c1'), 0, 'with the profile');
select is((select count(*)::int from public.verifications where user_id = 'c0000000-0000-0000-0000-0000000000c1'), 0, 'and the ID check');
select is((select count(*)::int from public.conversation_members where user_id = 'c0000000-0000-0000-0000-0000000000c2'), 1, 'Ben still has his chat');

-- ---- a copy of my data
set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-0000-0000-0000000000c2"}';
select is((select public.export_my_data() -> 'profile' ->> 'name'), 'Ben N', 'my copy is mine');
select is((select jsonb_array_length(public.export_my_data() -> 'messages_sent')), 1, 'with my messages');
reset role;

select * from finish();
rollback;
