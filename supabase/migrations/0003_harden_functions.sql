-- Hardening, from the Supabase database linter.
--
-- 1. Pin search_path on the three functions that lacked it. Without a fixed
--    search_path a caller can prepend a schema and shadow the tables and
--    operators a function resolves, which matters most for bury_expired_fines
--    because pg_cron runs it unattended.
-- 2. Move my_team_id() out of the API-exposed public schema. It only ever
--    returns the caller's own team, so nothing leaked, but PostgREST published
--    it at /rest/v1/rpc/my_team_id and it has no business being callable there.

create schema if not exists private;
grant usage on schema private to anon, authenticated;

create function private.my_team_id() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select team_id from member where user_id = auth.uid() and active limit 1
$$;

-- RLS policy expressions run as the querying role, so both roles still need
-- EXECUTE. The lint is fixed by the schema move, not by revoking this.
grant execute on function private.my_team_id() to anon, authenticated;

-- Point every read policy at the new function before dropping the old one.
drop policy team_read on team;
drop policy member_read on member;
drop policy fine_type_read on fine_type;
drop policy common_fine_read on common_fine;
drop policy fine_read on fine;
drop policy fine_offender_read on fine_offender;
drop policy fine_second_read on fine_second;
drop policy fine_comment_read on fine_comment;

create policy team_read on team for select using (id = private.my_team_id());
create policy member_read on member for select using (team_id = private.my_team_id());
create policy fine_type_read on fine_type for select using (team_id = private.my_team_id());
create policy common_fine_read on common_fine for select using (team_id = private.my_team_id());
create policy fine_read on fine for select using (team_id = private.my_team_id());
create policy fine_offender_read on fine_offender for select
  using (exists (select 1 from fine f where f.id = fine_id and f.team_id = private.my_team_id()));
create policy fine_second_read on fine_second for select
  using (exists (select 1 from fine f where f.id = fine_id and f.team_id = private.my_team_id()));
create policy fine_comment_read on fine_comment for select
  using (exists (select 1 from fine f where f.id = fine_id and f.team_id = private.my_team_id()));

drop function public.my_team_id();

-- Same bodies as 0001, with search_path pinned.
create or replace function check_second() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare f fine;
begin
  select * into f from fine where id = new.fine_id for update;
  if f.state not in ('proposed', 'valid') then raise exception 'This fine can no longer be seconded'; end if;
  if f.issuer_id = new.member_id then raise exception 'You cannot second your own fine'; end if;
  if exists (select 1 from fine_offender o where o.fine_id = new.fine_id and o.member_id = new.member_id) then
    raise exception 'You cannot second a fine against yourself';
  end if;
  return new;
end $$;

create or replace function validate_on_second() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if (select count(*) from fine_second where fine_id = new.fine_id) >= 2 then
    update fine set state = 'valid', validated_at = now() where id = new.fine_id and state = 'proposed';
    update fine_offender set state = 'valid' where fine_id = new.fine_id and state = 'proposed';
  end if;
  return new;
end $$;

create or replace function bury_expired_fines() returns int
language plpgsql set search_path = public, pg_temp as $$
declare n int;
begin
  with buried as (
    update fine set state = 'buried' where state = 'proposed' and expires_at < now() returning id
  ), _ as (
    update fine_offender set state = 'buried' where fine_id in (select id from buried)
  )
  select count(*) into n from buried;
  return n;
end $$;
