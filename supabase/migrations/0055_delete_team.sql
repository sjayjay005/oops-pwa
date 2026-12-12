-- Closing a team down.
--
-- Flagged, not dropped. The fines, the ledger and the consent records are the
-- team's history and somebody may need them -- a dispute about who paid what
-- does not stop mattering because the team wound up. A delete that actually
-- deleted would also take other people's data with it on the say-so of whoever
-- happened to be admin.
--
-- Three gates, all in the database rather than the screen, because a screen is
-- not a safeguard:
--
--   1. Only an admin.
--   2. Nobody else is still actively using it. Every other member must be
--      paused or already gone. One admin cannot close a team out from under
--      people who are still fining each other.
--   3. The team's name has to be typed back exactly. Not a checkbox, not a
--      second tap -- the one confirmation that cannot be done by reflex.
--
-- The revoke is in 0056, apart from the create (0008, repaired by 0009).

alter table team add column deleted_at timestamptz;
alter table team add column deleted_by uuid references member (id);

-- A closed team is not one you are looking at. Memberships are deactivated
-- below too, so this is belt and braces -- but my_team_id is what every RLS
-- policy leans on, and it should not be able to name a dead team under any
-- circumstances.
create or replace function private.my_team_id() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select a.team_id from active_team a
       join member m on m.team_id = a.team_id and m.user_id = a.user_id and m.active
       join team t on t.id = a.team_id and t.deleted_at is null
      where a.user_id = auth.uid()),
    (select m.team_id from member m
       join team t on t.id = m.team_id and t.deleted_at is null
      where m.user_id = auth.uid() and m.active
      order by m.created_at, m.id limit 1)
  )
$$;

create or replace function public.my_teams()
returns table (team_id uuid, name text, role member_role, theme text, is_active boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select t.id, t.name, m.role, t.theme, t.id = private.my_team_id()
    from member m join team t on t.id = m.team_id
   where m.user_id = auth.uid() and m.active and t.deleted_at is null
   order by t.name
$$;

-- Who would still be inconvenienced. Shown before the button, so the admin is
-- told why it will refuse rather than finding out by being refused.
create function public.team_close_blockers()
returns table (display_name text)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.display_name
    from member m
   where m.team_id = private.my_team_id()
     and m.active
     and not m.paused
     and m.user_id is distinct from auth.uid()
   order by m.display_name
$$;

create function public.close_team(p_typed_name text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team uuid := private.require_admin(); v_name text; v_me uuid := private.my_member_id();
        v_busy int;
begin
  select name into v_name from team where id = v_team and deleted_at is null;
  if v_name is null then raise exception 'That team is already closed'; end if;

  if btrim(coalesce(p_typed_name, '')) <> v_name then
    raise exception 'Type the team name exactly to close it';
  end if;

  select count(*) into v_busy
    from member m
   where m.team_id = v_team and m.active and not m.paused
     and m.user_id is distinct from auth.uid();
  if v_busy > 0 then
    raise exception 'Pause everyone else first: % still active', v_busy;
  end if;

  update team set deleted_at = now(), deleted_by = v_me where id = v_team;

  -- Nobody is left on it, so nothing points at it.
  update member set active = false, left_at = coalesce(left_at, now())
   where team_id = v_team and active;
  delete from active_team where team_id = v_team;

  insert into moderation_log (team_id, actor_id, action, target_kind, target_id, reason)
  values (v_team, v_me, 'close', 'team', v_team, 'Team closed by an admin');
end $$;
