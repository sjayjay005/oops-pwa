-- People can let themselves in.
--
-- Until now an admin had to type every phone number before anyone could sign
-- in, which is fifteen conversations to start a team of fifteen. A code, and a
-- link carrying that code, turn it into one message.
--
-- The code is eight characters from an alphabet with no 0/O/1/I, because it
-- gets read aloud across a table. That is 32^8, about a thousand billion, so
-- guessing is not the attack to worry about -- the attack is the code
-- outliving its purpose in a WhatsApp group someone leaves. Hence an expiry,
-- and an admin who can roll it.
--
-- Joining does not make anyone an admin and does not touch an existing
-- membership: someone already on the team who follows the link again lands
-- where they were.
--
-- The revoke is in 0048, apart from the create (0008, repaired by 0009).

alter table team add column join_code text unique;
alter table team add column join_code_expires_at timestamptz;

create function private.new_join_code() returns text
language sql volatile set search_path = public, pg_temp as $$
  select string_agg(
    substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), ''
  )
  from generate_series(1, 8)
$$;

create function public.rotate_join_code(p_days int default 14) returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_code text; v_until timestamptz;
begin
  if p_days is null or p_days < 1 or p_days > 90 then
    raise exception 'A code lasts between 1 and 90 days';
  end if;

  -- Unique across every team, so a code names one team without ambiguity.
  loop
    v_code := private.new_join_code();
    exit when not exists (select 1 from team where join_code = v_code);
  end loop;

  v_until := now() + make_interval(days => p_days);
  update team set join_code = v_code, join_code_expires_at = v_until where id = v_team;

  return query select v_code, v_until;
end $$;

create function public.revoke_join_code() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin();
begin
  update team set join_code = null, join_code_expires_at = null where id = v_team;
end $$;

-- What a joiner is shown before committing: the team's name, and nothing else
-- about it. A stranger holding a code should not learn who is on the team or
-- what they have been fined for.
create function public.team_for_code(p_code text)
returns table (team_name text, already_member boolean)
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid; v_name text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;

  select id, name into v_team, v_name
    from team
   where join_code = upper(btrim(p_code))
     and join_code_expires_at > now();

  if v_team is null then raise exception 'That code is not valid any more'; end if;

  return query
    select v_name,
           exists (select 1 from member m where m.team_id = v_team and m.user_id = auth.uid() and m.active);
end $$;

create function public.join_with_code(p_code text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid; v_uid uuid := auth.uid(); v_phone text; v_member uuid;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if length(btrim(coalesce(p_display_name, ''))) = 0 then raise exception 'Tell us your name'; end if;

  select id into v_team
    from team
   where join_code = upper(btrim(p_code))
     and join_code_expires_at > now();
  if v_team is null then raise exception 'That code is not valid any more'; end if;

  select id into v_member from member
   where team_id = v_team and user_id = v_uid and active;

  -- Already in. Switch to the team rather than refusing, because following the
  -- link again is a thing people do.
  if v_member is null then
    select phone into v_phone from auth.users where id = v_uid;
    if v_phone is null then raise exception 'Your account has no phone number'; end if;

    insert into member (team_id, user_id, phone, display_name, role)
    values (v_team, v_uid, private.normalise_phone(v_phone), btrim(p_display_name), 'member')
    returning id into v_member;
  end if;

  insert into active_team (user_id, team_id, set_at)
  values (v_uid, v_team, now())
  on conflict (user_id) do update set team_id = excluded.team_id, set_at = now();

  return v_team;
end $$;
