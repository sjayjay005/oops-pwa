-- One number, several teams.
--
-- Three things hard-coded "one team per person", and all three are here.
--
-- 1. member.user_id was UNIQUE, so one signed-in person could hold exactly one
--    member row anywhere. That was not only blocking this: adding someone who
--    already belonged to another team would have failed on that constraint,
--    quietly, inside the link trigger. The right rule is one row per person
--    per team, which is what replaces it.
--
-- 2. create_team refused outright if you were already on a team.
--
-- 3. private.my_team_id() took `limit 1` with no ordering, so with two
--    memberships it returned whichever row Postgres happened to hand back.
--
-- Every RLS policy in the app is written in terms of my_team_id(), so the
-- switch happens inside that one function and the thirteen policies that call
-- it keep working untouched. That is the whole reason it was a function.

alter table member drop constraint if exists member_user_id_key;

-- One row per person per team. Nulls are not equal in Postgres, so members who
-- have not signed in yet do not collide with one another.
alter table member add constraint member_team_user_unique unique (team_id, user_id);

create table active_team (
  user_id uuid primary key references auth.users (id) on delete cascade,
  team_id uuid not null references team (id) on delete cascade,
  set_at timestamptz not null default now()
);

alter table active_team enable row level security;
create policy active_team_own on active_team for select using (user_id = auth.uid());

-- The team being looked at: the chosen one while it is still a real
-- membership, otherwise the oldest, so the answer is stable rather than
-- whatever the planner returns first. A stale choice -- a team left since --
-- falls back instead of returning nothing.
create or replace function private.my_team_id() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select a.team_id from active_team a
       join member m on m.team_id = a.team_id and m.user_id = a.user_id and m.active
      where a.user_id = auth.uid()),
    (select m.team_id from member m
      where m.user_id = auth.uid() and m.active
      order by m.created_at, m.id limit 1)
  )
$$;

create or replace function private.my_member_id() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select id from member
   where user_id = auth.uid() and active and team_id = private.my_team_id()
   limit 1
$$;

-- Switching is a write, so it is a function: a policy would have to let someone
-- write a row naming a team they do not belong to, and then catch it after.
create function public.set_active_team(p_team_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (
    select 1 from member where user_id = auth.uid() and team_id = p_team_id and active
  ) then
    raise exception 'You are not on that team';
  end if;

  insert into active_team (user_id, team_id, set_at)
  values (auth.uid(), p_team_id, now())
  on conflict (user_id) do update set team_id = excluded.team_id, set_at = now();
end $$;

-- Every team this person belongs to, and which one they are looking at.
create function public.my_teams()
returns table (team_id uuid, name text, role member_role, theme text, is_active boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select t.id, t.name, m.role, t.theme, t.id = private.my_team_id()
    from member m join team t on t.id = m.team_id
   where m.user_id = auth.uid() and m.active
   order by t.name
$$;

-- A second team is allowed now. The new one becomes the one you are looking
-- at, because having just made it you are almost certainly about to use it.
create or replace function public.create_team(p_team_name text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid; v_phone text; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if length(btrim(coalesce(p_team_name, ''))) = 0 then raise exception 'Your team needs a name'; end if;
  if length(btrim(coalesce(p_display_name, ''))) = 0 then raise exception 'Tell us your name'; end if;

  select phone into v_phone from auth.users where id = v_uid;
  if v_phone is null then raise exception 'Your account has no phone number'; end if;

  insert into team (name, theme, second_window_hours, monthly_cap_cents)
  values (btrim(p_team_name), 'zebra', 48, 10000)
  returning id into v_team;

  insert into fine_type (team_id, name, amount_cents, min_cents, max_cents, is_mellon, sort)
  values
    (v_team, 'Eish',   500,       null,      null,       false, 1),
    (v_team, 'Aikona', 1000,      null,      null,       false, 2),
    (v_team, 'Haibo',  1500,      null,      null,       false, 3),
    (v_team, 'Yoh',    2000,      null,      null,       false, 4),
    (v_team, 'Mellon', 5000,      null,      null,       true,  5),
    (v_team, 'WTF',    null::int, 500::int,  10000::int, false, 6);

  insert into common_fine (team_id, fine_type_id, reason, sort)
  select v_team, ft.id, v.reason, v.sort
  from fine_type ft
  cross join (values
    ('Eish',   'Late for the stand-up',                1),
    ('Eish',   'Phone off silent',                     2),
    ('Aikona', 'Missed a deadline without saying so',  3),
    ('Haibo',  'Reply-all to the entire mailing list', 4),
    ('Yoh',    'No-show, no message',                  5),
    ('Mellon', 'Finished the coffee, made no more',    6)
  ) as v(type_name, reason, sort)
  where ft.team_id = v_team and ft.name = v.type_name;

  insert into member (team_id, user_id, phone, display_name, role, rulebook_accepted_at)
  values (v_team, v_uid, private.normalise_phone(v_phone), btrim(p_display_name), 'admin', now());

  insert into active_team (user_id, team_id, set_at)
  values (v_uid, v_team, now())
  on conflict (user_id) do update set team_id = excluded.team_id, set_at = now();

  return v_team;
end $$;

-- Leaving the team you were looking at should not leave you looking at nothing.
create or replace function public.leave_team() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := private.my_member_id(); v_uid uuid := auth.uid(); v_next uuid;
begin
  if v_me is null then raise exception 'You are not on a team'; end if;

  update fine_offender set state = 'withdrawn'
   where member_id = v_me and state <> 'paid';
  update fine f set state = 'withdrawn'
   where f.issuer_id = v_me and f.state in ('proposed', 'valid');

  delete from consent_log where member_id = v_me;

  update member set
    display_name = 'Former member',
    phone = 'removed:' || id::text,
    email = null,
    mug_shot_path = null,
    user_id = null,
    active = false,
    left_at = now()
  where id = v_me;

  -- Point them at whatever else they are on, or clear the choice entirely.
  select m.team_id into v_next from member m
   where m.user_id = v_uid and m.active order by m.created_at, m.id limit 1;
  if v_next is null then
    delete from active_team where user_id = v_uid;
  else
    insert into active_team (user_id, team_id, set_at) values (v_uid, v_next, now())
    on conflict (user_id) do update set team_id = excluded.team_id, set_at = now();
  end if;
end $$;
