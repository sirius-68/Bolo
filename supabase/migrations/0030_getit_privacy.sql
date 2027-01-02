-- getit · personal information doesn't outlive its use
--
-- 1. ID photos: the photo of an ID card and the selfie are only needed to compare the two. The admin panel now
--    deletes them as soon as the check is decided (they were kept until the account was deleted). This lets it: the
--    getit team may delete the photos of a check that was approved or rejected, never of one still waiting.
--    What stays is the result: verified or not, when, and the reason when it was refused.
-- 2. Deleted accounts: the messages someone sent, and the photos and files they put in chats, stayed on the server
--    without a name, although the app says "removed for good". The delete-account function now removes them too.
-- Safe to run more than once.

set search_path = public, extensions;

-- ================================================================ 1. ID photos
drop policy if exists "verification docs gone once decided" on storage.objects;
create policy "verification docs gone once decided" on storage.objects for delete to authenticated
  using (bucket_id = 'verifications' and public.is_admin()
         and not exists (select 1 from public.verifications v where v.status = 'pending' and v.files @> array[name]));

-- ================================================================ 2. what a deleted account leaves behind
-- Both are for the delete-account function only (it runs with the server's own key).

-- The files someone put in chats. Decided by who uploaded them, never by what a message says about a file.
create or replace function public.account_chat_files(p_user uuid) returns setof text
language sql stable security definer set search_path = public, storage as $$
  select o.name from storage.objects o
   where o.bucket_id = 'chat' and coalesce(to_jsonb(o) ->> 'owner_id', to_jsonb(o) ->> 'owner') = p_user::text
   order by o.name limit 1000
$$;

-- Their messages, and the pop-ups other people got about them. The other person keeps their own side of the chat.
create or replace function public.account_erase(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from messages where sender_id = p_user;
  delete from notifications where actor_id = p_user;
end $$;

revoke all on function public.account_chat_files(uuid), public.account_erase(uuid) from public, anon, authenticated;
grant execute on function public.account_chat_files(uuid), public.account_erase(uuid) to service_role;

notify pgrst, 'reload schema';
