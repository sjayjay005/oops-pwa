-- The two link functions from 0004 were created in public, which PostgREST
-- exposes, so the linter flagged them as publicly executable SECURITY DEFINER
-- functions. Postgres refuses to call a `returns trigger` function over RPC, so
-- they were never reachable, but trigger plumbing has no business in the API
-- schema. Move them next to private.my_team_id().

drop trigger on_auth_user_created on auth.users;
drop trigger member_link_auth_user on member;
drop function public.link_member_to_auth_user();
drop function public.link_new_member_to_auth_user();

create function private.link_member_to_auth_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.phone is null then return new; end if;
  update member
     set user_id = new.id
   where user_id is null
     and regexp_replace(phone, '[^0-9]', '', 'g') = regexp_replace(new.phone, '[^0-9]', '', 'g');
  return new;
end $$;

create function private.link_new_member_to_auth_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid;
begin
  if new.user_id is not null or new.phone is null then return new; end if;
  select id into uid from auth.users
   where phone is not null
     and regexp_replace(phone, '[^0-9]', '', 'g') = regexp_replace(new.phone, '[^0-9]', '', 'g')
   limit 1;
  if uid is not null then new.user_id := uid; end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.link_member_to_auth_user();

create trigger member_link_auth_user before insert on member
  for each row execute function private.link_new_member_to_auth_user();
