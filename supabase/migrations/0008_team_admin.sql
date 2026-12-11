-- Starting a team, and running it, without opening the SQL editor.
--
-- Until now a team could only exist by running seed.sql by hand, which meant a
-- new signer-in landed on a dead end. create_team does the same work from the
-- app: the team, its six fine types, its six common fines, and the caller as
-- admin, in one transaction.
--
-- Like the issue flow, these are SECURITY DEFINER functions rather than INSERT
-- policies. Who may add a member, change a role or rename a team is a rule, and
-- rules belong next to the data.

-- Admin-only guard, written once.
create function private.require_admin() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_team uuid; v_role member_role;
begin
  select team_id, role into v_team, v_role
    from member where user_id = auth.uid() and active limit 1;
  if v_team is null then raise exception 'You are not on a team'; end if;
  if v_role <> 'admin' then raise exception 'Only an admin can do that'; end if;
  return v_team;
end $$;
grant execute on function private.require_admin() to authenticated;

-- Phone numbers arrive typed by a person. auth.users stores digits with no
-- plus; member.phone keeps E.164. Normalise once, here, so the link triggers in
-- 0004 keep matching on digits.
create function private.normalise_phone(p text) returns text
language sql immutable set search_path = pg_temp as $$
  select '+' || regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g')
$$;

create function public.create_team(p_team_name text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid; v_phone text; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if length(btrim(coalesce(p_team_name, ''))) = 0 then raise exception 'Your team needs a name'; end if;
  if length(btrim(coalesce(p_display_name, ''))) = 0 then raise exception 'Tell us your name'; end if;

  -- One team each: a second would make my_team_id() ambiguous.
  if exists (select 1 from member where user_id = v_uid) then
    raise exception 'You are already on a team';
  end if;

  select phone into v_phone from auth.users where id = v_uid;
  if v_phone is null then raise exception 'Your account has no phone number'; end if;

  insert into team (name, theme, second_window_hours, monthly_cap_cents)
  values (btrim(p_team_name), 'zebra', 48, 10000)
  returning id into v_team;

  -- The six. The WTF carries no fixed amount; the issuer picks one inside
  -- min_cents..max_cents, which issue_fine enforces.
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

  -- user_id is set directly rather than left to the link trigger: the caller is
  -- the auth user, so there is nothing to match on.
  insert into member (team_id, user_id, phone, display_name, role, rulebook_accepted_at)
  values (v_team, v_uid, private.normalise_phone(v_phone), btrim(p_display_name), 'admin', now());

  return v_team;
end $$;

create function public.add_member(p_display_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_phone text; v_id uuid;
begin
  if length(btrim(coalesce(p_display_name, ''))) = 0 then raise exception 'They need a name'; end if;
  v_phone := private.normalise_phone(p_phone);
  -- '+' plus at least nine digits; shorter is a typo, not a number.
  if length(v_phone) < 10 then raise exception 'That is not a phone number'; end if;

  if exists (select 1 from member where team_id = v_team and phone = v_phone) then
    raise exception 'That number is already on the team';
  end if;

  -- The member_link_auth_user trigger attaches them if they have already signed
  -- in; otherwise on_auth_user_created does it when they first do.
  insert into member (team_id, phone, display_name, role)
  values (v_team, v_phone, btrim(p_display_name), 'member')
  returning id into v_id;
  return v_id;
end $$;

create function public.set_member_role(p_member_id uuid, p_role member_role) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  if not exists (select 1 from member where id = p_member_id and team_id = v_team) then
    raise exception 'They are not on your team';
  end if;
  -- A team with no admin cannot be administered back into having one.
  if p_role <> 'admin' and not exists (
    select 1 from member
     where team_id = v_team and role = 'admin' and active and id <> p_member_id
  ) then
    raise exception 'Someone has to stay admin';
  end if;
  update member set role = p_role where id = p_member_id;
end $$;

create function public.set_member_active(p_member_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  if not exists (select 1 from member where id = p_member_id and team_id = v_team) then
    raise exception 'They are not on your team';
  end if;
  if not p_active and not exists (
    select 1 from member
     where team_id = v_team and role = 'admin' and active and id <> p_member_id
  ) then
    raise exception 'Someone has to stay admin';
  end if;
  update member set active = p_active where id = p_member_id;
end $$;

create function public.update_team(
  p_name text default null,
  p_theme text default null,
  p_second_window_hours int default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  if p_theme is not null and p_theme not in
     ('zebra', 'lion', 'leopard', 'elephant', 'rhino', 'buffalo') then
    raise exception 'There is no % theme', p_theme;
  end if;
  -- An hour is the shortest window anyone could act within; a fortnight is
  -- longer than any fine stays interesting.
  if p_second_window_hours is not null
     and (p_second_window_hours < 1 or p_second_window_hours > 336) then
    raise exception 'The window has to be between 1 and 336 hours';
  end if;

  update team set
    name = coalesce(nullif(btrim(coalesce(p_name, '')), ''), name),
    theme = coalesce(p_theme, theme),
    second_window_hours = coalesce(p_second_window_hours, second_window_hours)
  where id = v_team;
end $$;

-- Postgres grants EXECUTE to PUBLIC on every new function, which is how the
-- revoke in 0006 came to do nothing. Revoke from PUBLIC, then grant.
revoke execute on function public.create_team(text, text) from public;
revoke execute on function public.add_member(text, text) from public;
revoke execute on function public.set_member_role(uuid, member_role) from public;
revoke execute on function public.set_member_active(uuid, boolean) from public;
revoke execute on function public.update_team(text, text, int) from public;

grant execute on function public.create_team(text, text) to authenticated;
grant execute on function public.add_member(text, text) to authenticated;
grant execute on function public.set_member_role(uuid, member_role) to authenticated;
grant execute on function public.set_member_active(uuid, boolean) to authenticated;
grant execute on function public.update_team(text, text, int) to authenticated;
