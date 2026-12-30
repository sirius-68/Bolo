-- getit · security review
--
-- Each point below was possible for an ordinary account (or with no account at all) and is now refused here, on
-- the server, so it holds for every version of the app that is already installed.
--   1. Private chats stay private: only GROUPS can get new members. Before, whoever started a 1-to-1 chat could
--      add a stranger to it, who then read everything written in it.
--   2. Links in chat: a photo or file names its place in our storage, never an address of its own (the app opened
--      whatever address the message carried).
--   3. Pictures (profile, business logo, posts) come from our own storage and the person's own folder. An address
--      elsewhere told its owner the network address of everyone who looked.
--   4. Exact places: a booking and a hire request carry the area (about 500 m), not the client's exact position,
--      and a hidden profile has no position at all (it was only hidden in the list, not in the table behind it).
--   5. The team's private note on a suspension is no longer on the public profile.
--   6. Files: nobody can list the public photo folders; profile photos are limited to pictures of 10 MB.
--   7. ID checks: the documents must be the person's own uploads.
--   8. The free tries of the agent stay used when the request is deleted.
--   9. Admins remove content only through admin_remove_content, which checks the role and writes the audit log.
--  10. Only the two people concerned can ask whether one blocked the other.
--  11. Very large profiles, offers and chats' settings are refused.
-- Safe to run more than once.

set search_path = public, extensions;

-- ================================================================ 1. new members: groups only
/** Group owner adds people (at most 50 at a time). A 1-to-1 chat never gets a third person. */
create or replace function public.add_group_members(p_conversation uuid, p_members uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from conversations c join conversation_members m on m.conversation_id = c.id
                  where c.id = p_conversation and c.kind = 'group' and m.user_id = auth.uid() and m.role = 'owner') then
    raise exception 'only the group owner can add people';
  end if;
  if coalesce(cardinality(p_members), 0) > 50 then raise exception 'add at most 50 people at a time'; end if;
  perform bolo_hit('group_add', 20, interval '1 hour');
  insert into conversation_members (conversation_id, user_id)
    select p_conversation, u from unnest(p_members) u where exists (select 1 from profiles where id = u and deleted_at is null) and not is_blocked(auth.uid(), u)
    on conflict do nothing;
end $$;
revoke all on function public.add_group_members(uuid, uuid[]) from public, anon;
grant execute on function public.add_group_members(uuid, uuid[]) to authenticated;

/** Create a group chat (at most 50 people to start with). */
create or replace function public.create_group(p_title text, p_about text, p_color text, p_rules jsonb, p_members uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if char_length(coalesce(p_title, '')) not between 1 and 80 then raise exception 'give the group a name'; end if;
  if coalesce(cardinality(p_members), 0) > 50 then raise exception 'add at most 50 people at a time'; end if;
  perform bolo_hit('new_group', 10, interval '1 hour');
  insert into conversations (kind, title, about, color, rules, created_by) values ('group', p_title, coalesce(p_about, ''), coalesce(p_color, ''), coalesce(p_rules, '[]'), auth.uid()) returning id into cid;
  insert into conversation_members (conversation_id, user_id, role) values (cid, auth.uid(), 'owner');
  insert into conversation_members (conversation_id, user_id)
    select cid, u from unnest(coalesce(p_members, '{}')) u
     where u <> auth.uid() and exists (select 1 from profiles where id = u and deleted_at is null) and not is_blocked(auth.uid(), u)
    on conflict do nothing;
  insert into messages (conversation_id, sender_id, kind, body) values (cid, null, 'sys', 'Group created');
  return cid;
end $$;
revoke all on function public.create_group(text, text, text, jsonb, uuid[]) from public, anon;
grant execute on function public.create_group(text, text, text, jsonb, uuid[]) to authenticated;

-- ================================================================ 2 and 4. what a message may carry
create or replace function public.limit_messages() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind <> 'sys' then perform bolo_hit('message', 60, interval '1 minute'); end if;
  if jsonb_typeof(new.data) = 'object' then
    new.data := new.data - 'url';   -- each phone makes its own link from data.path, which only members can open
    if new.kind = 'offer' then
      new.data := new.data - 'state' - 'booking';   -- answered only by answer_offer()
      -- the area of the job (about 500 m), not the exact place. (A 'loc' message is a place shared on purpose.)
      if jsonb_typeof(new.data -> 'lat') = 'number' and jsonb_typeof(new.data -> 'lng') = 'number' then
        new.data := new.data || jsonb_build_object('lat', round((new.data ->> 'lat')::numeric / 0.005) * 0.005, 'lng', round((new.data ->> 'lng')::numeric / 0.005) * 0.005);
      else
        new.data := new.data - 'lat' - 'lng';
      end if;
    end if;
  end if;
  return new;
end $$;
-- messages already there: such a link never belonged in one
update public.messages set data = data - 'url' where jsonb_typeof(data) = 'object' and data ? 'url';

-- ================================================================ 3. pictures come from our own storage
/** Is this the address of a picture this person uploaded here? The server's own address is known from
    private.push_config (written at every deploy); until then any Supabase address is taken.
    (Moving to a domain of your own? Allow it here first.) */
create or replace function private.own_photo(p_url text, p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public, private as $$
declare host text; u text := regexp_replace(coalesce(p_url, ''), '^uri:', ''); m text[];
begin
  select substring(url from '^https://[^/]+') into host from private.push_config where id = 1;
  m := regexp_match(u, '^(https://[a-z0-9-]+\.supabase\.co)/storage/v1/object/public/(?:avatars|job-photos)/([0-9a-f-]{36})/[A-Za-z0-9_-]+\.[A-Za-z0-9]{2,5}$');
  return m is not null and m[2] = p_user::text and (host is null or host !~ '\.supabase\.co$' or m[1] = host);
end $$;
revoke all on function private.own_photo(text, uuid) from public, anon, authenticated;

/** A picture from anywhere else is left out (the rest of the change is kept). One that was already there may stay. */
create or replace function public.guard_photos() returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if auth.uid() is null then return new; end if;     -- server code
  if tg_table_name = 'profiles' then
    if new.avatar_url is not null and (tg_op = 'INSERT' or new.avatar_url is distinct from old.avatar_url) and not private.own_photo(new.avatar_url, new.id) then
      new.avatar_url := null;
    end if;
  elsif tg_table_name = 'businesses' then
    if new.logo_url is not null and (tg_op = 'INSERT' or new.logo_url is distinct from old.logo_url) and not private.own_photo(new.logo_url, new.owner_id) then
      new.logo_url := null;
    end if;
  else
    if jsonb_typeof(new.data) = 'object' then new.data := new.data - 'src'; end if;   -- the app shows photos[1]
    if tg_op = 'INSERT' or new.photos is distinct from old.photos then
      new.photos := coalesce((select array_agg(x order by n) from unnest(new.photos) with ordinality t(x, n)
                               where n <= 20 and (private.own_photo(x, new.author_id) or (tg_op = 'UPDATE' and x = any(old.photos)))), '{}');
    end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_photos() from public, anon, authenticated;
drop trigger if exists profiles_photo_ok on public.profiles;
create trigger profiles_photo_ok before insert or update of avatar_url on public.profiles for each row execute function public.guard_photos();
drop trigger if exists businesses_photo_ok on public.businesses;
create trigger businesses_photo_ok before insert or update of logo_url on public.businesses for each row execute function public.guard_photos();
drop trigger if exists posts_photo_ok on public.posts;
create trigger posts_photo_ok before insert or update of photos, data on public.posts for each row execute function public.guard_photos();

-- ================================================================ 4. exact places stay private
/** A booking carries the area of the job, on the same ~500 m grid as requests. The exact place is agreed in the chat. */
create or replace function public.snap_booking_dest() returns trigger language plpgsql set search_path = public, extensions as $$
begin
  if new.dest is not null then new.dest := st_snaptogrid(new.dest::geometry, 0.005)::geography; end if;
  return new;
end $$;
revoke all on function public.snap_booking_dest() from public, anon, authenticated;
drop trigger if exists bookings_snap on public.bookings;
create trigger bookings_snap before insert or update of dest on public.bookings for each row execute function public.snap_booking_dest();
-- the ones already made (without touching "last changed", which the admin panel's numbers use)
alter table public.bookings disable trigger bookings_touch;
update public.bookings set dest = st_snaptogrid(dest::geometry, 0.005)::geography
 where dest is not null and not st_dwithin(dest, st_snaptogrid(dest::geometry, 0.005)::geography, 1);
alter table public.bookings enable trigger bookings_touch;

create or replace function public.sync_location() returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  update public.profiles
     set location_approx = case when new.location is null or not visible then null
                                else st_snaptogrid(new.location::geometry, 0.01)::geography end
   where id = new.id;
  return new;
end $$;
/** Hiding the profile takes its position away; showing it again brings it back. */
create or replace function public.sync_visible() returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.visible is distinct from old.visible then
    new.location_approx := case when new.visible then
      (select st_snaptogrid(q.location::geometry, 0.01)::geography from profiles_private q where q.id = new.id and q.location is not null) end;
  end if;
  return new;
end $$;
revoke all on function public.sync_visible() from public, anon, authenticated;
drop trigger if exists profiles_visible_place on public.profiles;
create trigger profiles_visible_place before update of visible on public.profiles for each row execute function public.sync_visible();
update public.profiles set location_approx = null where not visible and location_approx is not null;

-- ================================================================ 5. the team's note on a suspension
create table if not exists private.suspension_notes (
  kind text not null check (kind in ('person', 'business')),
  id   uuid not null,
  note text not null,
  primary key (kind, id)
);
revoke all on private.suspension_notes from public, anon, authenticated;

/** The note is taken off the public row as it is written, and kept where only the admin functions read it. */
create or replace function public.hide_suspension_note() returns trigger language plpgsql security definer set search_path = public, private as $$
declare k text := case tg_table_name when 'profiles' then 'person' else 'business' end;
begin
  delete from private.suspension_notes where kind = k and id = new.id;
  if new.suspended_at is not null and new.suspended_note is not null then
    insert into private.suspension_notes (kind, id, note) values (k, new.id, new.suspended_note);
  end if;
  new.suspended_note := null;
  return new;
end $$;
revoke all on function public.hide_suspension_note() from public, anon, authenticated;
drop trigger if exists profiles_note_private on public.profiles;
create trigger profiles_note_private before update of suspended_note on public.profiles for each row execute function public.hide_suspension_note();
drop trigger if exists businesses_note_private on public.businesses;
create trigger businesses_note_private before update of suspended_note on public.businesses for each row execute function public.hide_suspension_note();
update public.profiles set suspended_note = suspended_note where suspended_note is not null;
update public.businesses set suspended_note = suspended_note where suspended_note is not null;

/** A deleted account or business leaves no note behind. */
create or replace function public.drop_suspension_note() returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  delete from private.suspension_notes where id = old.id;
  return old;
end $$;
revoke all on function public.drop_suspension_note() from public, anon, authenticated;
drop trigger if exists profiles_note_gone on public.profiles;
create trigger profiles_note_gone after delete on public.profiles for each row execute function public.drop_suspension_note();
drop trigger if exists businesses_note_gone on public.businesses;
create trigger businesses_note_gone after delete on public.businesses for each row execute function public.drop_suspension_note();

-- the panel still shows it: the two admin functions read it from its new place (the rest of them is unchanged)
do $$
declare def text; was text;
begin
  def := pg_get_functiondef('public.admin_person(uuid)'::regprocedure);
  if def !~ 'suspension_notes' then
    was := def;
    def := replace(def, $a$to_jsonb(p) - 'location' - 'location_approx'$a$,
      $a$to_jsonb(p) - 'location' - 'location_approx' || jsonb_build_object('suspended_note', (select s.note from private.suspension_notes s where s.kind = 'person' and s.id = p.id))$a$);
    if def = was then raise exception 'admin_person has changed: 0028 needs a look'; end if;
    execute def;
  end if;
  def := pg_get_functiondef('public.admin_businesses(text, text)'::regprocedure);
  if def !~ 'suspension_notes' then
    was := def;
    def := replace(def, 'b.suspended_note,', $a$(select s.note from private.suspension_notes s where s.kind = 'business' and s.id = b.id) as suspended_note,$a$);
    if def = was then raise exception 'admin_businesses has changed: 0028 needs a look'; end if;
    execute def;
  end if;
end $$;

-- ================================================================ 6. files
-- Public pictures open through their address without any rule here; these rules only let people LIST the folders.
drop policy if exists "avatars public read" on storage.objects;
drop policy if exists "avatars own read" on storage.objects;
create policy "avatars own read" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "job photos public read" on storage.objects;
drop policy if exists "job photos own read" on storage.objects;
create policy "job photos own read" on storage.objects for select to authenticated
  using (bucket_id = 'job-photos' and (storage.foldername(name))[1] = auth.uid()::text);
update storage.buckets set file_size_limit = 10485760, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'] where id = 'avatars';

-- ================================================================ 7. ID checks use the person's own documents
drop policy if exists "request own verification" on public.verifications;
create policy "request own verification" on public.verifications for insert to authenticated
  with check (user_id = auth.uid()
    and (business_id is null or exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()))
    and coalesce(cardinality(files), 0) <= 10
    and not exists (select 1 from unnest(files) f where f is null or split_part(f, '/', 1) <> auth.uid()::text or f ~ '\.\.'));

-- ================================================================ 8. free tries of the agent
create table if not exists private.agent_tries (
  client_id uuid primary key references auth.users(id) on delete cascade,
  used      int not null default 0
);
revoke all on private.agent_tries from public, anon, authenticated;
insert into private.agent_tries (client_id, used) select client_id, count(*) from public.agent_runs where counted group by client_id
on conflict (client_id) do update set used = greatest(private.agent_tries.used, excluded.used);

create or replace function public.agent_try_used() returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if new.counted and (tg_op = 'INSERT' or not old.counted) then
    insert into private.agent_tries as t (client_id, used) values (new.client_id, 1) on conflict (client_id) do update set used = t.used + 1;
  end if;
  return null;
end $$;
revoke all on function public.agent_try_used() from public, anon, authenticated;
drop trigger if exists agent_runs_tries on public.agent_runs;
create trigger agent_runs_tries after insert or update of counted on public.agent_runs for each row execute function public.agent_try_used();

create or replace function public.agent_try_left() returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if coalesce((select used from private.agent_tries where client_id = new.client_id), 0) >= 3
     and not coalesce((select pro_regular from profiles where id = new.client_id), false) then
    raise exception 'pro_needed' using hint = 'pro';
  end if;
  return new;
end $$;
revoke all on function public.agent_try_left() from public, anon, authenticated;
drop trigger if exists agent_runs_left on public.agent_runs;
create trigger agent_runs_left before insert on public.agent_runs for each row execute function public.agent_try_left();

create or replace function public.agent_left() returns jsonb
language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object(
    'used', coalesce((select used from private.agent_tries where client_id = auth.uid()), 0),
    'free', 3,
    'pro', coalesce((select pro_regular from profiles where id = auth.uid()), false));
$$;
revoke all on function public.agent_left() from public, anon;
grant execute on function public.agent_left() to authenticated;

-- ================================================================ 9. admins: only through the audited functions
drop policy if exists "admins remove posts" on public.posts;
drop policy if exists "admins remove comments" on public.comments;
drop policy if exists "admins manage listings" on public.course_listings;

-- ================================================================ 10. who blocked whom
/** True if either person blocked the other. Someone signed in can only ask about themselves; the server's own
    rules (which run inside a trigger, or with nobody signed in) can ask about anyone. */
create or replace function public.is_blocked(a uuid, b uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if a is null or b is null then return false; end if;
  if auth.uid() is not null and auth.uid() not in (a, b) and pg_trigger_depth() = 0 then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return exists (select 1 from blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
end $$;
revoke all on function public.is_blocked(uuid, uuid) from public, anon;
grant execute on function public.is_blocked(uuid, uuid) to authenticated;

-- ================================================================ 11. sizes
/** Refuses a row that is far larger than anything the app makes. tg_argv: the limit in bytes. A row that was
    already larger may still be changed, as long as it doesn't grow. */
create or replace function public.limit_row_size() returns trigger language plpgsql set search_path = public as $$
declare n int := octet_length(to_jsonb(new)::text);
begin
  if n > tg_argv[0]::int and (tg_op = 'INSERT' or n > octet_length(to_jsonb(old)::text)) then
    raise exception 'That is too much text to save. Please shorten it.';
  end if;
  return new;
end $$;
revoke all on function public.limit_row_size() from public, anon, authenticated;
drop trigger if exists zz_size on public.profiles;
create trigger zz_size before insert or update on public.profiles for each row execute function public.limit_row_size('200000');
drop trigger if exists zz_size on public.profiles_private;
create trigger zz_size before insert or update on public.profiles_private for each row execute function public.limit_row_size('400000');
drop trigger if exists zz_size on public.businesses;
create trigger zz_size before insert or update on public.businesses for each row execute function public.limit_row_size('200000');
drop trigger if exists zz_size on public.applications;
create trigger zz_size before insert or update on public.applications for each row execute function public.limit_row_size('200000');
drop trigger if exists zz_size on public.conversations;
create trigger zz_size before insert or update on public.conversations for each row execute function public.limit_row_size('250000');
drop trigger if exists zz_size on public.courses;
create trigger zz_size before insert or update on public.courses for each row execute function public.limit_row_size('20000');

/** A name is a name: 120 characters. (Cut, not refused: a sign-up must not fail over it.) */
create or replace function public.trim_name() returns trigger language plpgsql set search_path = public as $$
begin
  new.name := left(new.name, 120);
  return new;
end $$;
revoke all on function public.trim_name() from public, anon, authenticated;
drop trigger if exists profiles_name_len on public.profiles;
create trigger profiles_name_len before insert or update of name on public.profiles for each row execute function public.trim_name();
