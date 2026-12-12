-- "Something is broken" from inside the app.
--
-- The report is kept here and only a pointer goes to the issue tracker. A
-- report is written in a hurry by someone annoyed, and it will contain a name,
-- a fine's reason, or a number, whatever the form says. The database is where
-- that can live; a tracker is somewhere else, run by somebody else, and what
-- reaches it should carry none of it.
--
-- So the tracker gets the area, the reference, and the technical details that
-- make a bug reproducible. The sentence the person typed stays in this table,
-- where the same row-level security as everything else applies.
--
-- The revoke is in 0042, apart from the create (0008, repaired by 0009).

create table problem_report (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  team_id uuid references team (id) on delete set null,
  member_id uuid references member (id) on delete set null,
  area text not null,
  description text not null,
  app_version text,
  user_agent text,
  created_at timestamptz not null default now(),
  issue_number int,
  issue_url text,
  sent_at timestamptz,
  send_error text
);

create index problem_report_unsent_idx on problem_report (created_at) where sent_at is null;

-- Nobody reads this through the API. A member can file one and hears the
-- reference back; reading other people's reports is not a member's business,
-- and the function that files them returns everything the app needs.
alter table problem_report enable row level security;

create function public.report_problem(
  p_area text,
  p_description text,
  p_app_version text default null,
  p_user_agent text default null
) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid; v_team uuid; v_ref text; v_recent int;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_area not in ('fines', 'payments', 'notifications', 'signing in', 'something else') then
    raise exception 'Unknown area';
  end if;
  if length(btrim(coalesce(p_description, ''))) < 10 then
    raise exception 'Tell us a little more about what went wrong';
  end if;

  select id, team_id into v_me, v_team
    from member
   where user_id = auth.uid() and active and team_id = private.my_team_id()
   limit 1;

  -- A jammed button, or someone annoyed, should not become fifty tickets.
  select count(*) into v_recent from problem_report
   where member_id is not distinct from v_me
     and created_at >= now() - interval '1 hour';
  if v_recent >= 5 then
    raise exception 'That is five reports in an hour. Give us a chance to read them.';
  end if;

  insert into problem_report (team_id, member_id, area, description, app_version, user_agent)
  values (
    v_team,
    v_me,
    p_area,
    left(btrim(p_description), 2000),
    left(coalesce(p_app_version, ''), 40),
    left(coalesce(p_user_agent, ''), 300)
  )
  returning ref into v_ref;

  return v_ref;
end $$;
