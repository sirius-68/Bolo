-- getit · more than one country
--
-- 1. Where people are: profiles and requests carry a country (two letters). A new account no longer starts in
--    "Buea": it has no town until the person gives one.
-- 2. Who sees whom: find_workers gives the closest people for a skill first, wherever the person looking is, and
--    leaves out those in another country unless they are close by or work online. A town's name is only a match in
--    the same country, and "anyone in my country" (for online work) means just that.
-- 3. Money: a request has a currency (data.cur, "EUR"). Every offer on it is in that currency, the agent compares
--    in it, and a worker's own starting price counts only when it is in the same one. Requests and prices made
--    before this are in FCFA (XAF), and stay so.
-- 4. The agent's words: "an electrician", "security guards" (they were "a electrician", "securitys").
-- 5. For the admin panel: what was paid, per currency.
-- Safe to run more than once. Apps installed before this keep working: they send FCFA and are answered in FCFA.

set search_path = public, extensions;

-- ================================================================ 1. countries
alter table public.profiles alter column city set default '';
do $do$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'country') then return; end if;
  alter table public.profiles add column country text;
  alter table public.posts add column country text;
  -- people from before: the country they chose in the app; getit was only in Cameroon until now
  update public.profiles p set country = coalesce(
    (select upper(x.prefs ->> 'country') from public.profiles_private x where x.id = p.id and upper(x.prefs ->> 'country') ~ '^[A-Z]{2}$'), 'CM');
  update public.posts q set country = (select p.country from public.profiles p where p.id = q.author_id);
end $do$;
alter table public.profiles drop constraint if exists profiles_country_ok;
alter table public.profiles add constraint profiles_country_ok check (country is null or country ~ '^[A-Z]{2}$');
alter table public.posts drop constraint if exists posts_country_ok;
alter table public.posts add constraint posts_country_ok check (country is null or country ~ '^[A-Z]{2}$');
create index if not exists posts_country on public.posts (country, created_at desc) where kind = 'request';

/** The app says which country I am in (from my area). Kept apart from the profile so an older server or app never breaks. */
create or replace function public.set_my_country(p_country text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if upper(trim(coalesce(p_country, ''))) !~ '^[A-Z]{2}$' then return; end if;
  update profiles set country = upper(trim(p_country)) where id = auth.uid() and country is distinct from upper(trim(p_country));
end $$;
revoke all on function public.set_my_country(text) from public, anon;
grant execute on function public.set_my_country(text) to authenticated;

/** A request's currency: "EUR"; FCFA when it says none (or nonsense). */
create or replace function private.cur_of(p_data jsonb) returns text language sql immutable as $$
  select case when coalesce(p_data ->> 'cur', '') ~ '^[A-Z]{3}$' then p_data ->> 'cur' else 'XAF' end;
$$;
revoke all on function private.cur_of(jsonb) from public, anon, authenticated;

/** A request's country comes with it, or from its author; its currency never changes once it is posted (the offers
    already made are in it, and an older app that edits it doesn't know about currencies). */
create or replace function public.post_place() returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if tg_op = 'INSERT' then
    new.country := case when upper(coalesce(new.data ->> 'country', '')) ~ '^[A-Z]{2}$' then upper(new.data ->> 'country')
                        else (select p.country from profiles p where p.id = new.author_id) end;
  else
    new.country := old.country;
    if new.kind = 'request' and jsonb_typeof(new.data) = 'object' then
      if old.data ? 'cur' then new.data := new.data || jsonb_build_object('cur', old.data -> 'cur');
      else new.data := new.data - 'cur'; end if;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.post_place() from public, anon, authenticated;
drop trigger if exists posts_place on public.posts;
create trigger posts_place before insert or update of data, country on public.posts for each row execute function public.post_place();

-- the lists the app reads: the same as before, with the country at the end
create or replace view public.profile_cards with (security_invoker = true) as
 SELECT p.id,
    p.name,
    p.avatar_url,
    p.city,
    p.bio,
    p.role,
    p.biz_only,
    p.intents,
    p.skills,
    p.skill_list,
    p.level,
    p.years,
    p.work_status,
    p.hire_status,
    p.area,
    p.experience,
    p.education,
    p.languages,
    p.services,
    p.verified,
    p.availability,
    p.created_at,
        CASE
            WHEN p.visible THEN st_x((p.location_approx)::geometry)
            ELSE NULL::double precision
        END AS lng,
        CASE
            WHEN p.visible THEN st_y((p.location_approx)::geometry)
            ELSE NULL::double precision
        END AS lat,
    COALESCE(s.followers, 0) AS followers,
    COALESCE(s.following, 0) AS following,
    COALESCE(s.jobs_done, 0) AS jobs_done,
    COALESCE(s.hires, 0) AS hires,
    s.rating,
    COALESCE(s.reviews, 0) AS reviews,
    (p.visible AND (p.suspended_at IS NULL)) AS visible,
    c.client_rating,
    COALESCE(c.client_reviews, 0) AS client_reviews,
    p.country
   FROM ((profiles p
     LEFT JOIN profile_stats s ON ((s.id = p.id)))
     LEFT JOIN profile_client_stats c ON ((c.id = p.id)))
  WHERE (p.deleted_at IS NULL);
create or replace view public.post_feed with (security_invoker = true) as
 SELECT p.id,
    p.author_id,
    p.business_id,
    p.kind,
    p.title,
    p.body,
    p.photos,
    p.cat,
    p.area,
    p.status,
    p.urgent,
    p.budget_num,
    p.data,
    p.created_at,
    st_x((p.location)::geometry) AS lng,
    st_y((p.location)::geometry) AS lat,
    COALESCE(s.likes, 0) AS likes,
    COALESCE(s.comments, 0) AS comments,
    COALESCE(s.offers, 0) AS offers,
    p.country
   FROM (posts p
     LEFT JOIN post_stats s ON ((s.post_id = p.id)))
  WHERE ((p.author_id = auth.uid()) OR ((NOT (EXISTS ( SELECT 1
           FROM profiles x
          WHERE ((x.id = p.author_id) AND (x.suspended_at IS NOT NULL))))) AND (NOT (EXISTS ( SELECT 1
           FROM businesses b
          WHERE ((b.id = p.business_id) AND (b.suspended_at IS NOT NULL)))))));

-- ================================================================ 2. who sees whom
/** People with a skill (each a line of profile_cards), the closest first. In my country, or within 60 km, or
    anywhere when they work online for anyone. */
create or replace function public.find_workers(p_trade text, p_lng double precision default null, p_lat double precision default null, p_country text default null, p_limit int default 80)
returns setof jsonb language sql stable security invoker set search_path = public, extensions as $$
  with me as (
    select case when p_lng between -180 and 180 and p_lat between -90 and 90 then st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography end as pt,
           case when upper(coalesce(p_country, '')) ~ '^[A-Z]{2}$' then upper(p_country) end as land
  )
  select to_jsonb(c) from profile_cards c join profiles p on p.id = c.id cross join me
   where c.visible and p.work_status <> 'off' and p.skills @> array[p_trade] and p.id is distinct from auth.uid()
     and (me.land is null or p.country is null or p.country = me.land
          or (jsonb_typeof(p.area -> 'ways') = 'array' and p.area -> 'ways' ? 'online' and coalesce(p.area ->> 'reach', '') = 'anywhere')
          or (me.pt is not null and p.location_approx is not null and st_dwithin(p.location_approx, me.pt, 60000)))
   order by case when me.pt is not null and p.location_approx is not null then st_distance(p.location_approx, me.pt) else 1e12 end,
            c.rating desc nulls last, c.jobs_done desc, p.created_at
   limit least(greatest(coalesce(p_limit, 80), 1), 100);
$$;
revoke all on function public.find_workers(text, double precision, double precision, text, int) from public;
grant execute on function public.find_workers(text, double precision, double precision, text, int) to anon, authenticated;

/** The workers a request could go to (see 0024), now also minding the country: see the top of this file. */
create or replace function private.getit_fit_workers(p_post text)
returns table (id uuid, n int, does_service boolean)
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  po posts;
  online boolean;
  town text;
  svc text;
  land text;
begin
  select * into po from posts p where p.id = p_post;
  if not found or coalesce(po.cat, '') = '' then return; end if;
  online := coalesce(po.data ->> 'type', '') = 'online';
  svc := lower(nullif(trim(coalesce(po.data ->> 'service', '')), ''));
  select lower(trim(city)) into town from profiles where profiles.id = po.author_id;
  land := po.country;
  return query
    select q.id, (row_number() over (order by q.does desc, q.far, q.joined))::int, q.does
    from (
      select p.id,
             (svc is not null and jsonb_typeof(p.services) = 'array' and exists (
                select 1 from jsonb_array_elements(p.services) e
                 where lower(e ->> 'skill') = svc and coalesce(e ->> 'pub', 'true') <> 'false' and coalesce(e ->> 'draft', 'false') <> 'true')) as does,
             case when po.location is not null and p.location_approx is not null then st_distance(p.location_approx, po.location) else 1e12 end as far,
             p.created_at as joined
        from profiles p
        cross join lateral (
          select case when jsonb_typeof(p.area -> 'ways') = 'array' then p.area -> 'ways' else '[]'::jsonb end as ways,
                 case when coalesce(p.area ->> 'radius', '') ~ '^[0-9]+(\.[0-9]+)?$'
                      then least(greatest((p.area ->> 'radius')::numeric, 2), 50) else 10 end as km
        ) a
        cross join lateral (select p.country is null or land is null or p.country = land as land) same
       where p.id <> po.author_id
         and coalesce(p.visible, true)
         and p.suspended_at is null
         and p.deleted_at is null
         and coalesce(p.work_status, 'open') <> 'off'
         and p.skills @> array[po.cat]
         -- someone who switched job alerts off is not counted as "asked" (they still see requests in the app)
         and not exists (select 1 from notification_prefs np where np.user_id = p.id and np.category = 'jobs' and not np.enabled)
         and not exists (
           select 1 from blocks b
            where (b.blocker_id = p.id and b.blocked_id = po.author_id)
               or (b.blocker_id = po.author_id and b.blocked_id = p.id))
         and case
           when online then
             (a.ways ? 'online' or jsonb_array_length(a.ways) = 0)
             and (coalesce(p.area ->> 'reach', '') not in ('city', 'country') or same.land)
             and (coalesce(p.area ->> 'reach', '') <> 'city' or lower(trim(p.city)) = town)
           else
             (a.ways ? 'go' or a.ways ? 'come' or jsonb_array_length(a.ways) = 0)
             and case
               when po.location is not null and p.location_approx is not null then
                 st_dwithin(p.location_approx, po.location,
                   1000 * case when a.ways ? 'go' or jsonb_array_length(a.ways) = 0 then a.km else 15 end)
               else same.land and lower(trim(p.city)) = town and town <> ''
             end
         end
    ) q;
end $$;
revoke all on function private.getit_fit_workers(text) from public, anon, authenticated;

-- ================================================================ 3. money
/** An amount in words the app and the pop-ups read back in anyone's language: "7,500 FCFA", "EUR 80". */
create or replace function private.money(p_amount integer, p_cur text) returns text language sql immutable as $$
  select case when p_cur = 'XAF' then private.fcfa(p_amount) else p_cur || ' ' || trim(to_char(coalesce(p_amount, 0), 'FM999,999,999,990')) end;
$$;
/** A worker's own listed price for a service in this currency (0 when they list none in it). */
create or replace function private.listed_price(p_services jsonb, p_service text, p_cur text) returns integer language sql immutable as $$
  select coalesce((
    select private.amount_of(e ->> 'price') from jsonb_array_elements(case when jsonb_typeof(p_services) = 'array' then p_services else '[]'::jsonb end) e
     where p_service is not null and lower(e ->> 'skill') = lower(p_service) and coalesce(e ->> 'pub', 'true') <> 'false'
       and coalesce(nullif(e ->> 'cur', ''), 'XAF') = p_cur limit 1), 0);
$$;
/** "plumber" / "plumbers", "security guard" / "security guards", "nanny" / "nannies". */
create or replace function private.trade_word(p_cat text, p_many boolean) returns text language sql immutable as $$
  select case lower(coalesce(p_cat, ''))
    when 'delivery' then case when p_many then 'delivery people' else 'delivery person' end
    when 'sales' then case when p_many then 'sales people' else 'sales person' end
    when 'admin' then case when p_many then 'admin assistants' else 'admin assistant' end
    when 'security' then case when p_many then 'security guards' else 'security guard' end
    when 'events' then case when p_many then 'event planners' else 'event planner' end
    when 'nanny' then case when p_many then 'nannies' else 'nanny' end
    when 'coach' then case when p_many then 'coaches' else 'coach' end
    else lower(coalesce(p_cat, 'worker')) || case when p_many then 's' else '' end end;
$$;
revoke all on function private.money(integer, text), private.listed_price(jsonb, text, text), private.trade_word(text, boolean) from public, anon, authenticated;

/** An offer is in the request's currency. (A price in another one comes from an app too old to know about currencies.) */
create or replace function public.offer_currency() returns trigger language plpgsql security definer set search_path = public, private as $$
declare said text := substring(coalesce(new.price, '') from '^\s*([A-Z]{3})\s*[0-9]'); cur text;
begin
  if said is null then return new; end if;
  select private.cur_of(p.data) into cur from posts p where p.id = new.post_id;
  if cur is not null and cur <> said then
    raise exception 'This request is priced in %. Update getit to answer it.', cur using errcode = 'P0001', hint = 'currency';
  end if;
  return new;
end $$;
revoke all on function public.offer_currency() from public, anon, authenticated;
drop trigger if exists applications_currency on public.applications;
create trigger applications_currency before insert or update of price on public.applications for each row execute function public.offer_currency();

-- ================================================================ 4. the agent, in the request's currency
create or replace function private.getit_ask(p_post text, p_count int)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare po posts; w record; told int := 0;
begin
  select * into po from posts p where p.id = p_post;
  if not found or po.kind <> 'request' or coalesce(po.status, 'open') <> 'open' or po.business_id is not null then return 0; end if;
  for w in
    select f.id from private.getit_fit_workers(p_post) f
     where not exists (select 1 from notifications x where x.recipient_id = f.id and x.event_key = 'newjob:' || p_post)
     order by f.n limit greatest(p_count, 0)
  loop
    perform bolo_notify(w.id, po.author_id, 'newjob', 'jobs',
      'needs ' || case when po.cat ~* '^[aeiou]' then 'an ' else 'a ' end || private.trade_word(po.cat, false) || ': “' || coalesce(nullif(po.title, ''), 'a job') || '”'
        || case when po.urgent then ' · as soon as possible' else '' end,
      jsonb_build_object('k', 'job', 'id', po.id), 'newjob:' || po.id);
    told := told + 1;
  end loop;
  return told;
end $$;
revoke all on function private.getit_ask(text, int) from public, anon, authenticated;

create or replace function private.agent_eval_do(p_post text) returns void
language plpgsql security definer set search_path = public, private, extensions as $$
declare
  r agent_runs;
  po posts;
  a record;
  best record;
  svc text;
  amt int;
  fl int;
  n_off int;
  n_wait int;
  n_told int;
  first_at timestamptz;
  told int;
  bid uuid;
  who text;
  tz int;
  cheapest int;
  cur text;
begin
  select * into r from agent_runs where post_id = p_post for update;
  if not found then return; end if;
  select * into po from posts where id = p_post;
  if not found then return; end if;

  -- the request was closed, or booked another way
  if r.state in ('asking', 'pick', 'nobody') and po.status = 'closed' then
    update agent_runs set state = 'stopped' where post_id = p_post;
    return;
  end if;
  -- the offer it picked is gone: look again
  if r.state = 'pick' and not exists (select 1 from applications x where x.id = r.pick and x.stage not in ('withdrawn', 'declined')) then
    update agent_runs set state = 'asking', pick = null where post_id = p_post;
    update agent_runs set log = log || jsonb_build_array(jsonb_build_object('k', 'gone:' || extract(epoch from now())::bigint, 'at', now(), 't', 'The offer I picked was withdrawn', 's', 'Looking at the others again.')) where post_id = p_post;
    r.state := 'asking';
  end if;
  if r.state <> 'asking' or po.status <> 'open' then return; end if;
  svc := nullif(trim(coalesce(po.data ->> 'service', '')), '');
  tz := private.tz_of(po.data);
  cur := private.cur_of(po.data);

  -- 1. offers: note each one; ask once about the budget when the price is above it
  for a in
    select x.id, x.applicant_id, x.price, x.when_text, x.counter, x.counter_state, x.created_at, pr.name, pr.services
      from applications x join profiles pr on pr.id = x.applicant_id
     where x.post_id = p_post and x.stage not in ('withdrawn', 'declined')
     order by x.created_at
  loop
    amt := private.amount_of(a.price);
    who := private.first_name(a.name);
    -- (written once, with the price they first gave)
    perform private.agent_log(p_post, 'offer:' || a.id, who || ' offered ' || private.money(amt, cur),
      private.when_words(a.when_text, a.created_at, tz));
    if r.budget is not null and amt > r.budget and a.counter_state is null then
      fl := private.listed_price(a.services, svc, cur);
      if r.budget >= greatest(fl, ceil(amt * 0.6)::int) then
        update applications set counter = r.budget, counter_state = 'asked', counter_at = now() where id = a.id;
        perform bolo_notify(a.applicant_id, r.client_id, 'counter', 'jobs',
          'has a budget of ' || private.money(r.budget, cur) || ' for “' || coalesce(nullif(po.title, ''), 'the job') || '”. Your price was ' || private.money(amt, cur) || '. Can you do it?',
          jsonb_build_object('k', 'job', 'id', po.id), 'counter:' || a.id);
        perform private.agent_log(p_post, 'ask:' || a.id, 'Asked ' || who || ' if ' || private.money(r.budget, cur) || ' works',
          who || '’s price is ' || private.money(amt, cur) || ', above your budget. Waiting for their answer.');
      else
        update applications set counter_state = 'skip' where id = a.id;
        perform private.agent_log(p_post, 'skip:' || a.id, who || '’s price is above your budget',
          case when fl > r.budget then who || ' starts at ' || private.money(fl, cur) || ' for this, so I didn’t ask for less.' else 'Too far from your budget to ask for less.' end);
      end if;
    elsif a.counter_state = 'yes' then
      perform private.agent_log(p_post, 'yes:' || a.id, who || ' agreed to ' || private.money(amt, cur), 'Within your budget now.');
    elsif a.counter_state = 'no' then
      perform private.agent_log(p_post, 'no:' || a.id, who || ' keeps ' || private.money(amt, cur), 'Above your budget. It stays on the list for you to see.');
    end if;
  end loop;

  select count(*), min(x.created_at), count(*) filter (where x.counter_state = 'asked' and x.counter_at > now() - interval '5 minutes')
    into n_off, first_at, n_wait
    from applications x where x.post_id = p_post and x.stage not in ('withdrawn', 'declined');
  select count(*) into n_told from notifications x where x.event_key = 'newjob:' || p_post;

  -- 2. nobody has answered: ask more workers, then say so
  if n_off = 0 then
    if r.round < 3 and r.asked_at < now() - interval '4 minutes' then
      told := private.getit_ask(p_post, 5);
      update agent_runs set round = round + 1, asked_at = now() where post_id = p_post;
      perform private.agent_log(p_post, 'round:' || (r.round + 1),
        case when told > 0 then 'No answer yet: asked ' || told || ' more' else 'No answer yet' end,
        case when told > 0 then 'A little further away this time.' else 'Nobody else nearby offers this. Still waiting for those I asked.' end);
    elsif r.round >= 3 and r.asked_at < now() - interval '6 minutes' then
      update agent_runs set state = 'nobody' where post_id = p_post;
      perform private.agent_log(p_post, 'nobody:' || r.round, 'Nobody has answered yet', 'Your request stays open. I can keep asking, or you can call a worker yourself.');
      perform bolo_notify(r.client_id, null, 'agent', 'jobs',
        'getit agent: nobody has answered “' || coalesce(nullif(po.title, ''), 'your request') || '” yet. Keep asking, or call a worker yourself.',
        jsonb_build_object('k', 'job', 'id', po.id), 'agent:nobody:' || p_post || ':' || r.round);
    end if;
    return;
  end if;

  -- 3. decide?
  if n_wait > 0 then return; end if;
  if not (n_off >= 3 or n_off >= n_told or first_at < now() - (case when r.want = 'now' then interval '3 minutes' else interval '6 minutes' end)) then
    return;
  end if;

  -- with no budget, the cheapest offer that is in time sets the scale: one that costs over half as much again
  -- is not "best" on its record alone
  select min(private.amount_of(x.price)) into cheapest
    from applications x
   where x.post_id = p_post and x.stage not in ('withdrawn', 'declined') and private.amount_of(x.price) > 0
     and private.when_rank(x.when_text, x.created_at, tz) <= private.want_rank(r.want);

  select x.id, x.applicant_id, x.price, x.when_text, pr.name,
         private.amount_of(x.price) as amount,
         ((r.budget is null or private.amount_of(x.price) <= r.budget) and private.when_rank(x.when_text, x.created_at, tz) <= private.want_rank(r.want)) as fit
    into best
    from applications x
    join profiles pr on pr.id = x.applicant_id
    left join lateral (
      -- their record for this service; their whole record when they have none for it (a prior of two 4★ jobs
      -- keeps one lucky rating from beating a long good record)
      select coalesce(
        (select (sum(v.stars) + 8.0) / (count(*) + 2) from reviews v where v.reviewee_id = x.applicant_id and v.as_worker and svc is not null and lower(v.service) = lower(svc) having count(*) > 0),
        (select (sum(v.stars) + 8.0) / (count(*) + 2) from reviews v where v.reviewee_id = x.applicant_id and v.as_worker having count(*) > 0),
        4.0) as score
    ) q on true
   where x.post_id = p_post and x.stage not in ('withdrawn', 'declined')
   order by ((r.budget is null or private.amount_of(x.price) <= r.budget) and private.when_rank(x.when_text, x.created_at, tz) <= private.want_rank(r.want)) desc,
            (r.budget is null or private.amount_of(x.price) <= r.budget) desc,
            -- how much later than wanted (everyone in time counts the same: "today" was asked, so 2 pm doesn't beat 4 pm)
            greatest(private.when_rank(x.when_text, x.created_at, tz), private.want_rank(r.want)),
            (r.budget is null and cheapest is not null and private.amount_of(x.price) > cheapest * 1.5),
            -- their record, in half stars: a 4.6 doesn't beat a 4.5 that costs half as much
            round(q.score * 2) desc,
            private.amount_of(x.price),
            private.when_rank(x.when_text, x.created_at, tz),
            x.created_at
   limit 1;
  if best.id is null then return; end if;
  who := private.first_name(best.name);

  if r.auto and best.fit then
    bid := private.accept_application_as(best.id, r.client_id);
    update agent_runs set state = 'booked', pick = best.id, booking = bid, counted = true where post_id = p_post;
    perform private.agent_log(p_post, 'booked', 'Booked ' || who || ' for ' || private.money(best.amount, cur),
      'Best of ' || n_off || case when n_off = 1 then ' offer' else ' offers' end || ', within your budget and in time. You can cancel free before work starts.');
    perform bolo_notify(r.client_id, best.applicant_id, 'agent', 'jobs',
      'was booked for you by the getit agent · “' || coalesce(nullif(po.title, ''), 'your request') || '” · ' || private.money(best.amount, cur),
      jsonb_build_object('k', 'track', 'id', bid), 'agent:booked:' || p_post);
  else
    update agent_runs set state = 'pick', pick = best.id, counted = true where post_id = p_post;
    perform private.agent_log(p_post, 'pick:' || best.id, 'Found your best offer',
      who || ' · ' || private.money(best.amount, cur) || case when best.fit then '' when r.budget is not null and best.amount > r.budget then ' · above your budget, so I didn’t book it' else ' · later than you wanted, so I didn’t book it' end);
    perform bolo_notify(r.client_id, best.applicant_id, 'agent', 'jobs',
      'is the getit agent’s pick for “' || coalesce(nullif(po.title, ''), 'your request') || '” · ' || private.money(best.amount, cur),
      jsonb_build_object('k', 'job', 'id', po.id), 'agent:pick:' || p_post || ':' || best.id);
  end if;
end $$;
revoke all on function private.agent_eval_do(text) from public, anon, authenticated;

create or replace function private.agent_view(p_post text) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare r agent_runs; po posts; svc text; tz int;
begin
  select * into r from agent_runs where post_id = p_post;
  if not found then return null; end if;
  select * into po from posts where id = p_post;
  svc := nullif(trim(coalesce(po.data ->> 'service', '')), '');
  tz := private.tz_of(po.data);
  return jsonb_build_object(
    'post', r.post_id, 'state', r.state, 'budget', r.budget, 'want', r.want, 'auto', r.auto, 'round', r.round,
    'cur', private.cur_of(po.data), 'pick', r.pick, 'booking', r.booking, 'log', r.log, 'service', svc, 'title', po.title, 'trade', po.cat,
    'told', (select count(*) from notifications x where x.event_key = 'newjob:' || p_post),
    'offers', (select coalesce(jsonb_agg(o order by o.created_at), '[]') from (
        select x.id, x.applicant_id as worker_id, pr.name, x.price, private.amount_of(x.price) as amount, x.when_text as "when", left(x.msg, 200) as note,
               x.counter, x.counter_state, x.created_at,
               ((r.budget is null or private.amount_of(x.price) <= r.budget) and private.when_rank(x.when_text, x.created_at, tz) <= private.want_rank(r.want)) as fit,
               (r.budget is not null and private.amount_of(x.price) > r.budget) as over,
               (select round(avg(v.stars)::numeric, 1) from reviews v where v.reviewee_id = x.applicant_id and v.as_worker) as rating,
               (select count(*) from reviews v where v.reviewee_id = x.applicant_id and v.as_worker) as reviews,
               (select round(avg(v.stars)::numeric, 1) from reviews v where v.reviewee_id = x.applicant_id and v.as_worker and svc is not null and lower(v.service) = lower(svc)) as service_rating,
               (select count(*) from reviews v where v.reviewee_id = x.applicant_id and v.as_worker and svc is not null and lower(v.service) = lower(svc)) as service_reviews,
               (select count(*) from bookings b where b.worker_id = x.applicant_id and b.state = 'confirmed') as jobs,
               ((svc is not null and exists (
                  select 1 from jsonb_array_elements(case when jsonb_typeof(pr.services) = 'array' then pr.services else '[]'::jsonb end) e where lower(e ->> 'skill') = lower(svc)))) as does_service,
               pr.verified
          from applications x join profiles pr on pr.id = x.applicant_id
         where x.post_id = p_post and x.stage not in ('withdrawn', 'declined')) o),
    'tries', jsonb_build_object(
      'used', (select count(*) from agent_runs where client_id = r.client_id and counted),
      'free', 3,
      'pro', coalesce((select pro_regular from profiles where id = r.client_id), false)));
end $$;
revoke all on function private.agent_view(text) from public, anon, authenticated;

/** Hand a request to the agent (or change what it was told). p_budget in the request's currency, null for no limit. */
create or replace function public.agent_start(p_post text, p_budget integer default null, p_want text default 'today', p_auto boolean default false)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare po posts; used int; told int; many text;
begin
  select * into po from posts where id = p_post for update;
  if not found or po.author_id <> auth.uid() then raise exception 'request not found'; end if;
  if po.kind <> 'request' or po.business_id is not null then raise exception 'the agent only handles requests for a worker'; end if;
  if po.status <> 'open' then raise exception 'this request is no longer open'; end if;
  if p_want not in ('now', 'today', 'tomorrow', 'week') then raise exception 'unknown time'; end if;
  if p_budget is not null and (p_budget < case when private.cur_of(po.data) = 'XAF' then 100 else 1 end or p_budget > 100000000) then raise exception 'the budget doesn’t look right'; end if;
  if not exists (select 1 from agent_runs where post_id = p_post) then
    select count(*) into used from agent_runs where client_id = auth.uid() and counted;
    if used >= 3 and not coalesce((select pro_regular from profiles where id = auth.uid()), false) then
      raise exception 'pro_needed' using hint = 'pro';
    end if;
    insert into agent_runs (post_id, client_id, budget, want, auto) values (p_post, auth.uid(), p_budget, p_want, coalesce(p_auto, false));
    select count(*) into told from notifications x where x.event_key = 'newjob:' || p_post;
    if told = 0 then told := private.getit_ask(p_post, 3); end if;
    many := private.trade_word(po.cat, told <> 1);
    perform private.agent_log(p_post, 'start',
      case when told > 0 then 'Asked the ' || case when told = 1 then 'closest ' else told || ' closest ' end || many else 'Looked for ' || private.trade_word(po.cat, true) || ' near you' end,
      case when told > 0 then 'Those who do this kind of job first. More if needed.' else 'Nobody nearby offers this yet. Your request stays open, and I’ll tell you when someone answers.' end);
  else
    -- told again (a new budget, a new time): it looks at the offers afresh
    update agent_runs set budget = p_budget, want = p_want, auto = coalesce(p_auto, false),
           state = case when state in ('pick', 'nobody', 'stopped') then 'asking' else state end, pick = null, asked_at = now()
     where post_id = p_post and state <> 'booked';
    update applications set counter = null, counter_state = null, counter_at = null where post_id = p_post and counter_state in ('asked', 'skip');
  end if;
  perform private.agent_eval(p_post);
  return private.agent_view(p_post);
end $$;
revoke all on function public.agent_start(text, integer, text, boolean) from public, anon;
grant execute on function public.agent_start(text, integer, text, boolean) to authenticated;

/** A worker answers "can you do it for the budget?": yes changes their price to it; no keeps their price. */
create or replace function public.agent_answer(p_application uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare a applications;
begin
  select * into a from applications where id = p_application for update;
  if not found or a.applicant_id <> auth.uid() then raise exception 'offer not found'; end if;
  if a.counter_state is distinct from 'asked' then raise exception 'there is nothing to answer here any more'; end if;
  if a.stage in ('withdrawn', 'declined', 'accepted', 'hired') then raise exception 'this offer is closed'; end if;
  if p_yes then
    update applications set price = private.cur_of((select data from posts where id = a.post_id)) || ' ' || trim(to_char(a.counter, 'FM999,999,999,990')), counter_state = 'yes', counter_at = now() where id = a.id;
  else
    update applications set counter_state = 'no', counter_at = now() where id = a.id;
  end if;
end $$;
revoke all on function public.agent_answer(uuid, boolean) from public, anon;
grant execute on function public.agent_answer(uuid, boolean) to authenticated;

-- ================================================================ 5. the admin panel: paid, per currency
/** What clients paid workers for finished jobs in the last p_days days, one line per currency, and people per country. */
create or replace function public.admin_countries(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365));
begin
  perform private.need_admin();
  return jsonb_build_object(
    'paid', (select coalesce(jsonb_agg(t), '[]') from (
        select coalesce(substring(price from '^\s*([A-Z]{3})\s*[0-9]'), 'XAF') as cur, sum(amount)::bigint as amount, count(*)::int as jobs
          from bookings where state = 'confirmed' and amount > 0 and updated_at >= since group by 1 order by jobs desc, cur) t),
    'countries', (select coalesce(jsonb_agg(t), '[]') from (
        select country, count(*)::int as people, count(*) filter (where coalesce(array_length(skills, 1), 0) > 0)::int as workers
          from profiles where deleted_at is null and country is not null group by country order by people desc, country limit 60) t));
end $$;
revoke all on function public.admin_countries(int) from public, anon;
grant execute on function public.admin_countries(int) to authenticated;

notify pgrst, 'reload schema';
