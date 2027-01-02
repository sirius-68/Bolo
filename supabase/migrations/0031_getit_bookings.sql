-- getit · a booking knows how the work is done, and a cancelled one leaves nothing behind
--
-- 1. Where the work happens is part of the booking ("place": the worker comes to the client, "shop": the client
--    goes to the worker, "online"). Until now only the request knew, and a booking made in a chat knew nothing, so
--    every job went through "on the way": a designer working from home was asked for their position, and the client
--    saw it on a map. Now the steps, the destination and the shared position all follow from the booking itself:
--    a job where nobody travels to the client can't be "on the way" (the table refuses it), has no destination,
--    and so can never share a position.
-- 2. "Booked" was written in three places (the request, the offer, the booking). Accepting wrote all three;
--    cancelling forgot the offer. It stayed "accepted", so the app believed someone was still booked and hid the
--    open request from the person who made it. Cancelling is now one function that puts all three right, tells the
--    other person, and looks for someone else when it was the worker who left. The person who asked can also say
--    the request is not needed any more: then it closes instead of collecting offers nobody wants.
-- 3. A person has one standing offer on a request, but may send a new one after taking theirs back (the table
--    refused a second one for ever).
-- Apps from before this keep working: see booking_step.
-- Safe to run more than once.

set search_path = public, extensions;

-- ================================================================ 1. where the work happens
/** How a job is done: what was agreed, or (a chat booking that doesn't say) the only way this worker works. */
create or replace function private.work_mode(p_type text, p_worker uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p_type in ('place', 'shop', 'online') then p_type
    else coalesce((
      select case p.area -> 'ways' ->> 0 when 'online' then 'online' when 'come' then 'shop' end
        from profiles p
       where p.id = p_worker and jsonb_typeof(p.area -> 'ways') = 'array' and jsonb_array_length(p.area -> 'ways') = 1), 'place')
  end
$$;
revoke all on function private.work_mode(text, uuid) from public, anon, authenticated;

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'bookings' and column_name = 'mode') then
    alter table public.bookings add column mode text not null default 'place';
    -- bookings made before: what their request said. (Chat bookings never said; they stay "place", as they were shown.)
    update public.bookings b set mode = p.data ->> 'type'
      from public.posts p where p.id = b.post_id and p.data ->> 'type' in ('shop', 'online');
    -- where nobody travels, "on the way" was only ever a detour to "working"
    update public.bookings set state = 'working', eta_min = null, log = log || jsonb_build_object('working', now()) where state = 'onway' and mode <> 'place';
    delete from public.booking_locations l using public.bookings b where b.id = l.booking_id and b.mode <> 'place';
    update public.bookings set dest = null where mode <> 'place' and dest is not null;
  end if;
end $$;
alter table public.bookings drop constraint if exists bookings_mode_ok;
alter table public.bookings add constraint bookings_mode_ok check (mode in ('place', 'shop', 'online'));
alter table public.bookings drop constraint if exists bookings_travel_ok;
alter table public.bookings add constraint bookings_travel_ok check (mode = 'place' or (state <> 'onway' and dest is null));

-- (a view keeps the columns it was made with)
drop view if exists public.booking_cards;
create view public.booking_cards with (security_invoker = true) as
  select b.*, st_x(b.dest::geometry) as dest_lng, st_y(b.dest::geometry) as dest_lat
  from public.bookings b;
grant select on public.booking_cards to anon, authenticated;

/** Make a booking, its line in the chat and the worker's notification. `p_type`: how the work is done, when it
    doesn't come from a request. */
drop function if exists public.make_booking(uuid, uuid, uuid, text, text, text, text, text, uuid, uuid, geography);
create or replace function public.make_booking(p_worker uuid, p_client uuid, p_business uuid, p_title text, p_when text, p_price text, p_area text, p_post text, p_application uuid, p_conversation uuid, p_dest geography, p_type text default null)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare bid uuid; m text; d geography; ar text;
begin
  m := private.work_mode(coalesce(p_type, (select data ->> 'type' from posts where id = p_post)), p_worker);
  -- a destination only when the worker goes there
  if m = 'place' then d := coalesce(p_dest, (select location from profiles_private where id = p_client)); end if;
  ar := case m
    when 'online' then 'Online'
    when 'shop' then coalesce((select nullif(concat_ws(', ', nullif(trim(p.area ->> 'home'), ''), nullif(trim(p.city), '')), '') from profiles p where p.id = p_worker), '')
    else coalesce(p_area, '') end;
  insert into bookings (worker_id, client_id, business_id, title, when_text, price, amount, area, post_id, application_id, conversation_id, dest, mode, log)
  values (p_worker, p_client, p_business, left(coalesce(nullif(p_title, ''), 'Job'), 140), coalesce(p_when, ''), coalesce(p_price, ''),
          least(coalesce(nullif(replace((regexp_match(coalesce(p_price, ''), '[0-9][0-9,]*'))[1], ',', ''), '')::bigint, 0), 2000000000)::int,
          ar, p_post, p_application, p_conversation, d, m, jsonb_build_object('booked', now()))
  returning id into bid;
  if p_conversation is not null then
    insert into messages (conversation_id, sender_id, kind, body, data)
    values (p_conversation, null, 'sys', 'Job booked · ' || left(coalesce(p_title, 'Job'), 80) || coalesce(' · ' || nullif(p_when, ''), '') || coalesce(' · ' || nullif(p_price, ''), ''), jsonb_build_object('booking', bid));
    update conversations set topic = left(coalesce(p_title, 'Job'), 80) || coalesce(' · ' || nullif(p_when, ''), '') where id = p_conversation;
  end if;
  perform bolo_notify(p_worker, p_client, 'booked', 'jobs', 'booked you for “' || coalesce(p_title, 'a job') || '”' || coalesce(' · ' || nullif(p_when, ''), ''),
                      jsonb_build_object('k', 'track', 'id', bid), 'bk:' || bid || ':booked');
  return bid;
end $$;
revoke all on function public.make_booking(uuid, uuid, uuid, text, text, text, text, text, uuid, uuid, geography, text) from public, anon, authenticated;

/** Answer a quote or hire request sent in chat. Accepting books the job (with the service and the way of working named in it). */
create or replace function public.answer_offer(p_message uuid, p_accept boolean)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare m messages; c conversations; w uuid; cl uuid; biz uuid; bid uuid; dest geography; svc text;
begin
  select * into m from messages where id = p_message for update;
  if not found or m.kind <> 'offer' then raise exception 'offer not found'; end if;
  if not is_member(m.conversation_id) or m.sender_id = auth.uid() then raise exception 'only the other person can answer this'; end if;
  if m.data ? 'state' then raise exception 'this offer was already answered'; end if;
  select * into c from conversations where id = m.conversation_id;
  if not p_accept then
    update messages set data = data || '{"state": "dec"}' where id = m.id;
    return null;
  end if;
  -- data.worker = 'sender' (a quote from the worker) or 'recipient' (a hire request from the client)
  if coalesce(m.data->>'worker', 'sender') = 'sender' then w := m.sender_id; cl := auth.uid(); else w := auth.uid(); cl := m.sender_id; end if;
  biz := case when c.business_id is not null and exists (select 1 from businesses b where b.id = c.business_id and b.owner_id = cl) then c.business_id end;
  -- (only older apps put the client's place in the message; the server knows it)
  if (m.data ? 'lng') and (m.data ? 'lat') and cl = m.sender_id then
    dest := st_setsrid(st_makepoint((m.data->>'lng')::float8, (m.data->>'lat')::float8), 4326)::geography;
  end if;
  bid := make_booking(w, cl, biz, m.data->>'job', m.data->>'when', m.data->>'price', coalesce(m.data->>'area', ''), null, null, m.conversation_id, dest, m.data->>'type');
  svc := nullif(left(trim(coalesce(m.data->>'service', '')), 60), '');
  if svc is not null and char_length(svc) >= 2 then update bookings set service = svc where id = bid; end if;
  update messages set data = data || jsonb_build_object('state', 'acc', 'booking', bid) where id = m.id;
  return bid;
end $$;
revoke all on function public.answer_offer(uuid, boolean) from public, anon;
grant execute on function public.answer_offer(uuid, boolean) to authenticated;

-- ================================================================ 2. cancelling
/** Cancel a booking and everything that said "booked". The request opens again, unless the person who asked says
    they don't need it any more. */
create or replace function private.cancel_booking_as(p_booking uuid, p_by uuid, p_reopen boolean) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; by_worker boolean; opened boolean := false; t text;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or p_by is null or p_by not in (b.worker_id, b.client_id) then raise exception 'booking not found'; end if;
  if b.state not in ('booked', 'onway') then raise exception 'this step isn’t possible now'; end if;
  by_worker := p_by = b.worker_id;
  -- the request, the offer and the booking change together
  if b.post_id is not null then
    update posts set status = case when by_worker or coalesce(p_reopen, true) then 'open' else 'closed' end
     where id = b.post_id and status = 'booked' returning status = 'open' into opened;
    opened := coalesce(opened, false);
  end if;
  update applications set stage = 'withdrawn' where id = b.application_id and stage in ('accepted', 'hired');
  update bookings set state = 'cancelled', eta_min = null, log = log || jsonb_build_object('cancelled', now()), cancelled_by = p_by where id = b.id;
  delete from booking_locations where booking_id = b.id;

  t := coalesce(b.title, 'the job');
  perform bolo_notify(case when by_worker then b.client_id else b.worker_id end, p_by, 'cancelled', 'jobs',
    'cancelled “' || t || '”' || case when by_worker and opened then '. Your request is open again.' else '' end,
    case when by_worker and opened then jsonb_build_object('k', 'job', 'id', b.post_id) else jsonb_build_object('k', 'track', 'id', b.id) end,
    'bk:' || b.id || ':cancelled');
  -- the worker left and nobody else has answered: ask the next ones at once
  if by_worker and opened and not exists (select 1 from applications a where a.post_id = b.post_id and a.stage not in ('withdrawn', 'declined')) then
    perform private.getit_ask(b.post_id, 8);
  end if;
end $$;
revoke all on function private.cancel_booking_as(uuid, uuid, boolean) from public, anon, authenticated;

/** Cancel a booked job (either side, before the work starts). `p_reopen` false: the client doesn't need the request any more. */
create or replace function public.cancel_booking(p_booking uuid, p_reopen boolean default true) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform private.cancel_booking_as(p_booking, auth.uid(), p_reopen);
end $$;
revoke all on function public.cancel_booking(uuid, boolean) from public, anon;
grant execute on function public.cancel_booking(uuid, boolean) to authenticated;

/** Move a booking one step on.
    place:         booked → on the way → working → done → confirmed
    shop, online:  booked → working → done → confirmed
    Apps from before bookings knew how the work is done send "on the way" for every job. Where nobody travels that
    means "I'm starting", and the "I've arrived" they send next finds the job already working. */
create or replace function public.booking_step(p_booking uuid, p_state text, p_eta integer default null)
returns void language plpgsql security definer set search_path = public as $$
declare b bookings; me uuid := auth.uid(); is_worker boolean; ok boolean; t text; goes boolean;
begin
  if p_state = 'cancelled' then
    perform private.cancel_booking_as(p_booking, me, true);
    return;
  end if;
  select * into b from bookings where id = p_booking for update;
  if not found or me is null or me not in (b.worker_id, b.client_id) then raise exception 'booking not found'; end if;
  is_worker := me = b.worker_id;
  goes := b.mode = 'place';
  if p_state = 'onway' and not goes then p_state := 'working'; end if;
  if is_worker and not goes and p_state = 'working' and b.state = 'working' then return; end if;
  ok := case
    when is_worker and goes and b.state = 'booked' and p_state = 'onway' then true
    when is_worker and b.state = (case when goes then 'onway' else 'booked' end) and p_state = 'working' then true
    when is_worker and b.state = 'working' and p_state = 'done' then true
    when not is_worker and b.state = 'done' and p_state in ('confirmed', 'working') then true
    else false end;
  if not ok then raise exception 'this step isn’t possible now'; end if;
  update bookings set state = p_state, eta_min = case when p_state = 'onway' then p_eta else null end, log = log || jsonb_build_object(p_state, now())
   where id = b.id;
  if p_state <> 'onway' then delete from booking_locations where booking_id = b.id; end if;
  t := coalesce(b.title, 'the job');
  perform bolo_notify(case when is_worker then b.client_id else b.worker_id end, me,
    case p_state when 'onway' then 'onway' when 'working' then case when is_worker then 'arrived' else 'issue' end when 'done' then 'jobdone' else 'confirmed' end,
    'jobs',
    case p_state
      when 'onway' then 'is on the way for “' || t || '”' || coalesce(' · ' || p_eta || ' min', '')
      when 'working' then case when not is_worker then 'says something isn’t right with “' || t || '”' when goes then 'has arrived and started “' || t || '”' else 'has started “' || t || '”' end
      when 'done' then 'marked “' || t || '” as done. Please confirm.'
      else 'confirmed “' || t || '” is done' end,
    jsonb_build_object('k', 'track', 'id', b.id), 'bk:' || b.id || ':' || p_state || ':' || extract(epoch from now())::bigint);
end $$;
revoke all on function public.booking_step(uuid, text, integer) from public, anon;
grant execute on function public.booking_step(uuid, text, integer) to authenticated;

/** The agent's notes when a booking it led to is made or cancelled. */
create or replace function public.agent_on_booking() returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if new.post_id is null then return null; end if;
  if tg_op = 'INSERT' then
    update agent_runs set state = 'booked', booking = new.id, counted = true where post_id = new.post_id and state in ('asking', 'pick', 'nobody');
  elsif new.state = 'cancelled' and old.state <> 'cancelled' then
    update agent_runs set state = 'stopped', booking = null where post_id = new.post_id and booking = new.id;
    perform private.agent_log(new.post_id, 'cancelled:' || new.id, 'The booking was cancelled',
      case when exists (select 1 from posts p where p.id = new.post_id and p.status = 'closed') then 'Your request is closed too.'
           else 'Your request is open again, with the other offers. Choose one yourself, or start the agent again.' end);
  end if;
  return null;
end $$;

-- put right what earlier cancellations left behind: an accepted offer whose booking is gone
update public.applications a set stage = 'withdrawn'
 where a.stage in ('accepted', 'hired')
   and exists (select 1 from public.bookings b where b.application_id = a.id and b.state = 'cancelled')
   and not exists (select 1 from public.bookings b where b.application_id = a.id and b.state <> 'cancelled');

-- ================================================================ 3. one standing offer each
alter table public.applications drop constraint if exists applications_post_id_applicant_id_key;
create unique index if not exists applications_one_standing on public.applications (post_id, applicant_id) where stage <> 'withdrawn';

-- each offer has its own notification (a new offer after one taken back used to arrive in silence)
create or replace function public.on_application() returns trigger language plpgsql security definer set search_path = public as $$
declare p posts; who text;
begin
  select * into p from posts where id = new.post_id;
  if tg_op = 'INSERT' then
    perform bolo_hit('apply', 40, interval '1 hour');
    perform bolo_notify(p.author_id, new.applicant_id, 'newoffer', 'applicants',
      case when p.business_id is not null then 'applied for “' || coalesce(p.title, 'your job') || '”' else 'sent an offer on “' || coalesce(p.title, 'your job') || '”' end,
      jsonb_build_object('k', 'job', 'id', p.id), 'offer:' || new.id);
    update notifications set business_id = p.business_id where event_key = 'offer:' || new.id and recipient_id = p.author_id;
  elsif new.stage is distinct from old.stage and new.stage in ('short', 'interview', 'offer', 'hired', 'declined') then
    who := display_name(p.author_id, p.business_id);
    perform bolo_notify(new.applicant_id, p.author_id, 'stage', 'jobs',
      case new.stage
        when 'short' then 'shortlisted you for “' || coalesce(p.title, 'a job') || '”'
        when 'interview' then 'invited you to an interview for “' || coalesce(p.title, 'a job') || '”'
        when 'offer' then 'sent you a job offer for “' || coalesce(p.title, 'a job') || '”'
        when 'hired' then 'hired you for “' || coalesce(p.title, 'a job') || '”'
        else 'chose another candidate for “' || coalesce(p.title, 'a job') || '”' end,
      jsonb_build_object('k', 'job', 'id', p.id), 'stage:' || new.id || ':' || new.stage);
  end if;
  return new;
end $$;

/** Keep asking for requests nobody has a standing offer on (one taken back doesn't count as an answer). */
create or replace function private.request_widen_all() returns void language plpgsql security definer set search_path = public, private as $$
declare x record;
begin
  for x in select p.id from posts p
            where p.kind = 'request' and p.status = 'open' and p.business_id is null
              and p.created_at > now() - interval '3 hours' and p.created_at < now() - interval '6 minutes'
              and not exists (select 1 from applications a where a.post_id = p.id and a.stage not in ('withdrawn', 'declined')) loop
    begin
      perform private.request_widen(x.id);
    exception when others then
      raise warning 'request_widen(%) failed: %', x.id, sqlerrm;
    end;
  end loop;
end $$;

-- ================================================================ the admin panel sees how each job is done
create or replace function public.admin_jobs(p_state text default 'live', p_query text default null, p_limit int default 80)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare q text := nullif(trim(coalesce(p_query, '')), '');
begin
  perform private.need_admin();
  return (
    select coalesce(jsonb_agg(row_to_json(t)), '[]') from (
      select b.id, b.title, b.state, b.mode, b.price, b.amount, b.when_text, b.area, b.created_at, b.updated_at, b.log, b.post_id,
             b.worker_id, nullif(w.name, '') as worker, b.client_id, nullif(c.name, '') as client,
             case when b.cancelled_by = b.worker_id then 'worker' when b.cancelled_by = b.client_id then 'client' end as cancelled_by,
             (select jsonb_agg(jsonb_build_object('by', case when r.reviewer_id = b.client_id then 'client' else 'worker' end, 'stars', r.stars, 'body', left(r.body, 200)))
                from reviews r where r.booking_id = b.id) as reviews
      from bookings b left join profiles w on w.id = b.worker_id left join profiles c on c.id = b.client_id
      where (q is null or b.title ilike '%' || q || '%' or w.name ilike '%' || q || '%' or c.name ilike '%' || q || '%' or b.area ilike '%' || q || '%')
        and case p_state
              when 'live' then b.state in ('booked', 'onway', 'working', 'done')
              when 'done' then b.state = 'confirmed'
              when 'cancelled' then b.state = 'cancelled'
              else true end
      order by b.updated_at desc
      limit least(greatest(coalesce(p_limit, 80), 1), 200)
    ) t
  );
end $$;
revoke all on function public.admin_jobs(text, text, int) from public, anon;
grant execute on function public.admin_jobs(text, text, int) to authenticated;

notify pgrst, 'reload schema';
